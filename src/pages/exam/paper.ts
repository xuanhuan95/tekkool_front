import type {TestExam, TestQuestion, TestSection} from '../../types/exam';
import type {QuestionGridPart, QuestionStatus, TrueFalseValue} from '../../components/ui';
import {stripPoints} from '../../lib/format';
import {stripQuestionLabel, stripStatementLabel} from './stripLabel';

/*
 * Turns `exam/during_test` into the SPT paper the student sees, and maps answers both ways.
 *
 * The DB keeps the legacy shape: ONE Question per Đúng/Sai statement (core_docx splits the 4
 * statements, they share data.passageId = the stem). The paper shows them as ONE question
 * "Câu 13" with a)–d), exactly like BE grades them (core_grading.grade_items groups consecutive
 * TrueFalse with the same passageId). Answers stay keyed by the RAW question id — that is what
 * `exam/save_answer/<id>` stores and what `markedAnswer` gives back after F5.
 */

export type QuestionKind = 'choice' | 'truefalse' | 'short' | 'essay' | 'cluster';

export type PaperOption = {key: string; id: string; value: string};
export type PaperStatement = {key: string; questionId: string; html: string; /** Câu chùm: the ý's own label (data.label: "a)", "1)"). */ label?: string};

export type PaperQuestion = {
    /** Unique position in the paper (ids, flags, jump). */
    number: number;
    /** What the student reads: `number`, or the frame's numbering when a Phần restarts. */
    label: number;
    kind: QuestionKind;
    /** Raw ids this question saves to (4 for Đúng/Sai, 1 otherwise). */
    questionIds: string[];
    /** HTML of the question text (Đúng/Sai: the shared stem). */
    prompt: string;
    options: PaperOption[];
    statements: PaperStatement[];
    /** Max score when the paper says it (data.max_score); BE weights are not sent. */
    maxScore: number | null;
    /** The part's questions have different scores → show this one's points next to its number (not in the part heading). */
    showPoints?: boolean;
    /** Raw question + its predecessor in the section, for the shared reading text (Passage). */
    raw: TestQuestion;
    rawPrev?: TestQuestion;
    sectionIndex: number;
    /** Server section id (SPT-193 `section_lock.essay_section_ids` points at these). */
    sectionId: string;
};

export type PaperPart = {
    id: string;
    sectionId: string;
    /** Frame texts (exams drawn with a frame): heading of the Nhóm, lead of the Phần, title of the tiểu mục. */
    groupTitle?: string;
    lead?: string;
    subTitle?: string;
    /** Exam drawn with a frame: the part heading and its lead share one line ("Phần I (3 điểm). Thí sinh…"). */
    framed?: boolean;
    partScore?: number;
    /** "Phần I · Trắc nghiệm" */
    title: string;
    kind: QuestionKind;
    questions: PaperQuestion[];
    /** Raw questions of the section (Passage numbers its reading texts with them). */
    rawQuestions: TestQuestion[];
};

export type Paper = {
    parts: PaperPart[];
    questions: PaperQuestion[];
};

/** Raw answers as the server stores them: raw question id → string ('' = cleared). */
export type RawAnswers = Record<string, string>;

const KIND_LABEL: Record<QuestionKind, string> = {
    choice: 'Trắc nghiệm', truefalse: 'Đúng / Sai', short: 'Trả lời ngắn', essay: 'Tự luận', cluster: 'Câu chùm',
};
export function kindOf(type: string): QuestionKind {
    if (type === 'MultipleChoice' || type === 'ErrorIdentify') return 'choice';
    if (type === 'TrueFalse') return 'truefalse';
    if (type === 'FreeAnswer') return 'essay';
    return 'short';   // ShortAnswer, FillBlank, unknown → one-line answer
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
export const roman = (n: number) => ROMAN[n - 1] || String(n);

export function stripHtml(html?: string | null): string {
    return String(html || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

function toNumber(v: unknown): number | null {
    const n = typeof v === 'string' ? Number(v.replace(',', '.')) : typeof v === 'number' ? v : NaN;
    return Number.isFinite(n) && n > 0 ? n : null;
}

/** SPT-97: a short_answer_group ý (FillBlank sharing a passageId with the next ones). */
export const isCluster = (q: TestQuestion) => q.type === 'FillBlank' && q.data.block_type === 'short_answer_group' && !!q.data.passageId;
const sameCluster = (a: TestQuestion, b: TestQuestion) => isCluster(b) && b.data.passageId === a.data.passageId;

/** Old exams can have empty placeholder questions — the old screen skipped them, so do we. */
const isEmptyQuestion = (q: TestQuestion) => !q.data || !Object.keys(q.data).length;

function partTitle(section: TestSection, index: number, kind: QuestionKind): string {
    const name = stripHtml(section.name);
    // Teachers often already write "Phần I. Trắc nghiệm" — do not prefix it twice.
    if (/^phần(\s|$)/i.test(name)) return name;
    return `Phần ${roman(index + 1)} · ${name || KIND_LABEL[kind]}`;
}

/** Build the numbered paper. Numbering is continuous across parts (Câu 1…23). */
export function buildPaper(exam: TestExam): Paper {
    const parts: PaperPart[] = [];
    const seen: Record<string, string> = {};
    const all: PaperQuestion[] = [];

    (exam.sections || []).forEach((section, sectionIndex) => {
        const raws = (section.questions || []).filter(q => !isEmptyQuestion(q));
        const questions: PaperQuestion[] = [];
        let i = 0;
        while (i < raws.length) {
            const q = raws[i];
            const kind = kindOf(q.type);
            const base = {
                number: all.length + questions.length + 1,
                label: (section.first_no ?? all.length + 1) + questions.length,
                kind,
                raw: q,
                rawPrev: i > 0 ? raws[i - 1] : undefined,
                sectionIndex,
                sectionId: section.id,
            };
            if (isCluster(q)) {
                // SPT-97: Hoá Phần IV chùm = consecutive FillBlank ý of one passageId, ONE question (like BE grading).
                const group = [q];
                while (i + group.length < raws.length && sameCluster(q, raws[i + group.length])) group.push(raws[i + group.length]);
                const scores = group.map(x => toNumber(x.data.max_score));
                questions.push({
                    ...base,
                    kind: 'cluster',
                    questionIds: group.map(x => x.id),
                    prompt: '',   // the shared passage is printed by <Passage> before the question
                    options: [],
                    statements: group.map((x, k) => ({key: String.fromCharCode(97 + k), questionId: x.id, html: stripStatementLabel(x.data.question, String.fromCharCode(97 + k)),
                        label: String(x.data.label || String.fromCharCode(97 + k) + ')')})),
                    maxScore: scores.every(s => s !== null) ? scores.reduce((t, s) => t + (s as number), 0) : null,
                });
                i += group.length;
                continue;
            }
            if (kind === 'truefalse') {
                // Consecutive statements sharing a passageId = one SPT question (same rule as BE grading).
                const group = [q];
                const pid = q.data.passageId;
                if (pid) {
                    while (i + group.length < raws.length) {
                        const next = raws[i + group.length];
                        if (next.type !== 'TrueFalse' || next.data.passageId !== pid) break;
                        group.push(next);
                    }
                }
                const grouped = group.length > 1 || !!q.data.passage;
                const scores = group.map(x => toNumber(x.data.max_score));
                questions.push({
                    ...base,
                    questionIds: group.map(x => x.id),
                    prompt: grouped ? stripQuestionLabel(q.data.passage) : '',
                    options: [],
                    statements: group.map((x, k) => {
                        const key = String.fromCharCode(97 + k);
                        return {key, questionId: x.id, html: stripStatementLabel(x.data.question, key)};
                    }),
                    maxScore: scores.every(s => s !== null) ? scores.reduce((t, s) => t + (s as number), 0) : null,
                });
                i += group.length;
                continue;
            }
            questions.push({
                ...base,
                questionIds: [q.id],
                prompt: stripQuestionLabel(q.data.question),
                options: kind === 'choice'
                    ? (q.data.answers || []).map((a, k) => ({
                        key: String.fromCharCode(65 + k), id: String(a.id), value: String(a.value ?? ''),
                    }))
                    : [],
                statements: [],
                maxScore: toNumber(q.data.max_score),
            });
            i += 1;
        }
        if (!questions.length) return;
        const kind = questions[0].kind;
        // Teacher sets points per question (Q3): the part heading shows no points; only mixed scores show each question's own.
        const first = questions[0].maxScore;
        const same = first !== null && questions.every(q => q.maxScore === first);
        if (kind !== 'essay' && !same) questions.forEach(q => { q.showPoints = q.maxScore !== null; });
        // With a frame the BE sends the part title only on the first section of a Phần: later tiểu mục have no heading of their own.
        const framed = typeof section.first_no === 'number';
        // A heading shows only on the first section that carries it: a continuing section (2nd block of a tiểu mục / Phần) shows none.
        const fresh = (key: 'group' | 'part' | 'sub', v: string) => {
            if (!framed || !v || seen[key] === v) return '';
            seen[key] = v;
            return v;
        };
        const group = fresh('group', stripHtml(section.group_title));
        const partTitleText = fresh('part', stripPoints(stripHtml(section.part_title)));
        const subTitle = fresh('sub', stripHtml(section.sub_title));
        parts.push({
            id: 'phan-' + (parts.length + 1),
            sectionId: section.id,
            groupTitle: (framed ? group : stripHtml(section.group_title)) || undefined,
            lead: (framed && !partTitleText ? '' : stripHtml(section.description || section.part_lead)) || undefined,
            subTitle: (framed ? subTitle : stripHtml(section.sub_title)) || undefined,
            framed: framed || undefined,
            partScore: framed && partTitleText && typeof section.part_score === 'number' ? section.part_score : undefined,
            title: framed ? partTitleText || (parts.some(x => x.framed) || group || subTitle ? '' : partTitle(section, parts.length, kind)) : partTitle(section, parts.length, kind),
            kind,
            questions,
            rawQuestions: raws,
        });
        all.push(...questions);
    });

    return {parts, questions: all};
}

/**
 * "Đi tới câu" groups: one per Phần. An exam drawn with a frame comes as one section per bank block
 * and only the first section of a Phần has a title — untitled sections join the group before them.
 */
export function gridParts(parts: PaperPart[], status: QuestionStatus[]): QuestionGridPart[] {
    const out: QuestionGridPart[] = [];
    for (const p of parts) {
        const questions = status.filter(s => p.questions.some(q => q.number === s.number));
        const last = out[out.length - 1];
        if (last && !p.title) last.questions.push(...questions);
        else out.push({title: p.title || p.subTitle || p.groupTitle || `Phần ${roman(out.length + 1)}`, questions});
    }
    // SPT-193: a group whose cells all share one lock state says so ("Chưa mở" / "Đã khoá").
    for (const g of out) {
        const lock = g.questions[0]?.lock;
        if (lock && g.questions.every(q => q.lock === lock)) g.badge = lock === 'locked' ? 'Đã khoá' : 'Chưa mở';
    }
    return out;
}

/** Server state after F5: raw id → markedAnswer (null → absent). */
export function initialAnswers(exam: TestExam): RawAnswers {
    const out: RawAnswers = {};
    for (const s of exam.sections || []) for (const q of s.questions || []) {
        if (q.markedAnswer !== null && q.markedAnswer !== undefined) out[q.id] = String(q.markedAnswer);
    }
    return out;
}

const TRUE_WORDS = ['true', 't', '1', 'đ', 'đúng', 'dung', 'yes'];
const FALSE_WORDS = ['false', 'f', '0', 's', 'sai', 'no'];

function toBool(v: string | undefined): boolean | null {
    if (v === undefined) return null;
    const s = v.trim().toLowerCase();
    if (TRUE_WORDS.includes(s)) return true;
    if (FALSE_WORDS.includes(s)) return false;
    return null;
}

/** Option key the stored answer points at. The old screen saved the option VALUE, accept the id too. */
export function choiceKey(q: PaperQuestion, answers: RawAnswers): string | null {
    const raw = answers[q.questionIds[0]];
    if (!raw) return null;
    const hit = q.options.find(o => o.id === raw) || q.options.find(o => o.value === raw);
    return hit ? hit.key : null;
}

export function trueFalseValue(q: PaperQuestion, answers: RawAnswers): TrueFalseValue {
    const out: TrueFalseValue = {};
    for (const s of q.statements) out[s.key] = toBool(answers[s.questionId]);
    return out;
}

/** Text of a short/essay answer. Old FillBlank answers were editor HTML — show them as text. */
export function textValue(q: PaperQuestion, answers: RawAnswers): string {
    const raw = answers[q.questionIds[0]] || '';
    return q.kind === 'short' && raw.includes('<') ? stripHtml(raw) : raw;
}

/**
 * Raw writes for a UI change. Choice saves the option VALUE (what BE grading and the teacher's
 * review screens read today); Đúng/Sai writes only the statements that changed, '' = cleared.
 */
export function choiceWrites(q: PaperQuestion, key: string): RawAnswers {
    const opt = q.options.find(o => o.key === key);
    if (!opt) return {};
    return {[q.questionIds[0]]: opt.value || opt.id};
}

export function trueFalseWrites(q: PaperQuestion, prev: TrueFalseValue, next: TrueFalseValue): RawAnswers {
    const out: RawAnswers = {};
    for (const s of q.statements) {
        const a = prev[s.key] ?? null, b = next[s.key] ?? null;
        if (a !== b) out[s.questionId] = b === null ? '' : b ? 'true' : 'false';
    }
    return out;
}

/** One essay's photos of handwriting, with the upload/removal in flight and its last error. `cancel` aborts that upload. */
export type Photos = {ids: string[]; busy?: boolean; cancel?: () => void; removing?: string | null; err?: string | null};

export function initialPhotos(exam: TestExam): Record<string, Photos> {
    const out: Record<string, Photos> = {};
    for (const s of exam.sections || []) for (const q of s.questions || []) {
        if (q.markedImages?.length) out[q.id] = {ids: q.markedImages};
    }
    return out;
}

/** Answered = something the grader can read (any statement for Đúng/Sai, non-blank text, an essay photo). */
export function isAnswered(q: PaperQuestion, answers: RawAnswers, photos: Record<string, Photos> = {}): boolean {
    if (photos[q.questionIds[0]]?.ids.length) return true;
    if (q.kind === 'choice') return choiceKey(q, answers) !== null || !!answers[q.questionIds[0]];
    if (q.kind === 'truefalse') return Object.values(trueFalseValue(q, answers)).some(v => v !== null);
    if (q.kind === 'cluster') return q.questionIds.some(id => stripHtml(answers[id]) !== '');
    return stripHtml(answers[q.questionIds[0]]) !== '';
}
