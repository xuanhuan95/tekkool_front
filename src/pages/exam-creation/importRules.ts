import {convertData, type QuestionData} from './convertData';
import {hasContent} from './questions/answerHtml';

/**
 * Exam as returned by `import_docx/preview` — NOT saved yet, and exactly the payload that will be
 * sent to `question_bank/save` / `exam/create`. Unlike the editor's `Exam` it carries `source`
 * (the original text of the Word file) for the right column.
 */
export type ImportQuestion = {id: string; type: string; data: QuestionData; /** Question number as printed in the Word file (BE, SPT-93). */ source_no?: number};

export type ImportSection = {
    id: string;
    name: string;
    question_type?: string;
    description?: string;
    questions: ImportQuestion[];
};

/** `stats` of `import_docx/preview`: what the file DECLARES vs what the reader found (SPT-93). */
export type ImportStats = {
    declared_questions?: number | null; read_questions?: number | null; total_score?: number | null;
    /** One entry per Phần, same order as `sections` (BE, SPT-99); absent on an older BE. `declared_*` null = the file says nothing. */
    sections?: Array<{label: string; declared_questions: number | null; declared_score: number | null; read_questions: number; read_score: number; shown?: number}>;
};

export type ImportedExam = {
    id: string;
    name: string;
    duration?: number;
    sections: ImportSection[];
    stats?: ImportStats;
    /** Each line of the original text, already escaped by the backend. */
    source?: string[];
    /** «Cho biết» boxes (HTML): shared by the whole exam, which a block bank cannot keep. */
    shared_info?: string[];
};

/** BE refuses it for a block bank (BF-04): text left after stripping tags and blanks. */
export const hasSharedInfo = (e: ImportedExam) => (e.shared_info || []).some(h => h.replace(/<[^>]*>|&nbsp;/g, ' ').trim() !== '');

/** Where the bank block came from (BE adds these; older replies lack them, then the card just omits the line). */
export type MatchSource = {source_name?: string | null; source_file?: string | null; imported_at?: string | null; source_item_id?: string | null};

/** Duplicate-check result for ONE question — `question_bank/check_duplicates`. */
export type DuplicateInfo = {
    score: number;
    matches: Array<{id?: string; block?: string; score: number; in_file?: boolean} & MatchSource>;
};

/** One coded warning of `import_docx/preview` (`issues`). `error` = Nặng (must be acknowledged before saving). */
export type ImportIssue = {
    code: string; level: 'error' | 'warning' | 'info'; exam_id: string | null; section_index: number | null;
    question_id: string | null; question_no: number | null; message: string;
    /** Question numbers the reader could not find (BE, COUNT_BELOW_STRUCTURE): `message` then starts "Không đọc được Câu 9: Phần I còn 15/16 câu." */
    missing?: number[];
};

/** An SPT exam asks exactly 4 ý (a–d) per Đúng/Sai question; grading depends on it. */
export const TRUE_FALSE_STATEMENTS = 4;

export const isChoice = (q: ImportQuestion) => q.type === 'MultipleChoice' || q.type === 'ErrorIdentify';

/** One question as the teacher and the student see it. A Đúng/Sai question is several stored questions (one per ý). */
export type QuestionUnit = {id: string; questions: ImportQuestion[]};

/** SPT-97: ý of a Hoá câu chùm = FillBlank with block_type short_answer_group; they group by passageId like Đúng/Sai ý. */
export const isClusterQuestion = (q: ImportQuestion) => q.type === 'FillBlank' && q.data.block_type === 'short_answer_group';
const sameGroup = (a: ImportQuestion, b: ImportQuestion) =>
    (a.type === 'TrueFalse' && b.type === 'TrueFalse') || (isClusterQuestion(a) && isClusterQuestion(b));

/**
 * Group consecutive TrueFalse (or short_answer_group) questions that share a passageId into one unit — the same rule the
 * backend grades by (core_grading.grade_items) and the student paper uses (exam/paper.ts).
 * Every other question is a unit of its own.
 */
export function toUnits(questions: ImportQuestion[]): QuestionUnit[] {
    const units: QuestionUnit[] = [];
    for (const q of questions) {
        const last = units[units.length - 1];
        const pid = q.data.passageId;
        if (last && pid && sameGroup(last.questions[0], q) && last.questions[0].data.passageId === pid) {
            last.questions.push(q);
        } else {
            units.push({id: q.id, questions: [q]});
        }
    }
    return units;
}

/** Q13: a Đúng/Sai question that does not have exactly 4 ý cannot be graded the SPT way. The editor will reuse this. */
export const isBadTrueFalse = (u: QuestionUnit) =>
    u.questions[0].type === 'TrueFalse' && u.questions.length !== TRUE_FALSE_STATEMENTS;

/** Q12: a pick-one question without a correct answer always scores 0 (the BE also refuses a key that points at no option). */
export const isMissingKey = (u: QuestionUnit) => {
    const d = u.questions[0].data;
    return isChoice(u.questions[0]) && (!d.correctAnswerId || !(d.answers || []).some(a => a.id === d.correctAnswerId));
};

/** ý a), b)… of a Đúng/Sai question that have no Đúng/Sai set — the BE refuses to save these (`true_false_missing_answer`). */
export const missingTfStatements = (u: QuestionUnit) =>
    u.questions[0].type === 'TrueFalse' ? u.questions.flatMap((q, i) => typeof q.data.answer === 'boolean' ? [] : [String.fromCharCode(97 + i)]) : [];

export const plain = (html?: string) => String(html || '').replace(/<[^>]*>/g, '').trim();

export type NumberedUnit = {unit: QuestionUnit; no: number};

/** Units of the whole exam numbered 1..N in paper order (a Đúng/Sai group counts once). */
export function numberedUnits(exam: ImportedExam): NumberedUnit[] {
    return exam.sections.flatMap(s => toUnits(s.questions)).map((unit, i) => ({unit, no: i + 1}));
}

/** Question numbers as printed in the file, "1–5, 7–27", and the numbers it jumps over (IV2 "Đánh số lại câu"). */
export function sourceNumbering(exam: ImportedExam): {ranges: string; skipped: number[]} {
    const nos = numberedUnits(exam).map(x => x.unit.questions[0].source_no).filter((n): n is number => n !== undefined);
    const runs: Array<[number, number]> = [];
    const skipped: number[] = [];
    for (const n of nos) {
        const last = runs[runs.length - 1];
        if (last && n === last[1] + 1) last[1] = n;
        else {
            if (last && n > last[1] + 1 && n - last[1] <= 10) for (let k = last[1] + 1; k < n; k++) skipped.push(k);
            runs.push([n, n]);
        }
    }
    return {ranges: runs.map(([a, b]) => a === b ? String(a) : `${a}–${b}`).join(', '), skipped};
}

export const countQuestions = (exam: ImportedExam) => numberedUnits(exam).length;

export const missingKeys = (exam: ImportedExam) => numberedUnits(exam).filter(x => isMissingKey(x.unit)).length;

export const missingTf = (exam: ImportedExam) => numberedUnits(exam).filter(x => missingTfStatements(x.unit).length).length;

export const badTrueFalse = (exam: ImportedExam) => numberedUnits(exam).filter(x => isBadTrueFalse(x.unit)).length;

/** SPT name of the kind of a question. */
export const kindOf = (q: ImportQuestion) =>
    isChoice(q) ? 'Trắc nghiệm' : q.type === 'TrueFalse' ? 'Đúng/Sai' : isClusterQuestion(q) ? 'Câu chùm' : q.type === 'FillBlank' ? 'Trả lời ngắn' : 'Tự luận';

/** At load: remember how many units each Phần showed, to follow later deletions on top of the BE's own count (which leaves a câu chùm out of "câu"). */
export const withShownCounts = (exam: ImportedExam): ImportedExam => exam.stats?.sections
    ? {...exam, stats: {...exam.stats, sections: exam.stats.sections.map((x, i) => ({...x, shown: toUnits(exam.sections[i]?.questions || []).length}))}}
    : exam;

export type PartRow = {
    name: string; kind: string; read: number; done: number; total: number; severe: number; light: number;
    /** From `stats.sections`; undefined = the BE sent none, null = the file declares none. */
    declared?: number | null; score?: number; declaredScore?: number | null;
};

/** The BE's `read_questions` (no câu chùm) minus what was deleted since; an older BE: the units on screen. */
const readOf = (exam: ImportedExam, i: number) => {
    const units = toUnits(exam.sections[i].questions).length, st = exam.stats?.sections?.[i];
    return st && typeof st.read_questions === 'number' && st.shown !== undefined ? Math.max(0, st.read_questions - (st.shown - units)) : units;
};

/** SPT-154 C1: points of a Phần as it is NOW (hand-typed questions and deletions included); undefined = some question has no `max_score`, then the BE's `read_score` stands. */
const liveScore = (s: ImportSection): number | undefined => {
    const all = s.questions.map(q => q.data.max_score);
    return all.every(v => v !== undefined && v !== null && String(v) !== '' && !isNaN(Number(v))) ? Math.round(all.reduce((t: number, v) => t + Number(v), 0) * 10000) / 10000 : undefined;
};

/** "Cả đề" points from the same source as the Phần rows; some question without `max_score` = the BE's `total_score` stands. */
export const examScore = (exam: ImportedExam): number | undefined => {
    const each = exam.sections.map(liveScore);
    return each.every(v => v !== undefined) ? Math.round(each.reduce((t: number, v) => t + (v as number), 0) * 10000) / 10000 : exam.stats?.total_score ?? undefined;
};

/** One row per Phần for the summary table: kinds and answers counted on screen, what the file declares from `stats.sections`. */
export function partRows(exam: ImportedExam, issues: ImportIssue[]): PartRow[] {
    return exam.sections.map((s, i) => {
        const mine = issues.filter(x => x.section_index === i || (x.question_id && s.questions.some(q => q.id === x.question_id)));
        return {
            name: plain(s.name).replace(/\s*\(.*$/, ''), kind: [...new Set(s.questions.map(kindOf))].join(' / ') || '—',
            read: readOf(exam, i), ...countAnswers(s.questions),
            ...(exam.stats?.sections?.[i] && {declared: exam.stats.sections[i].declared_questions, score: liveScore(s) ?? exam.stats.sections[i].read_score, declaredScore: exam.stats.sections[i].declared_score}),
            severe: mine.filter(isSevere).length, light: mine.filter(x => !isSevere(x)).length,
        };
    });
}

/** Rows of the "Thông tin đề" modal; rows with no question are left out. */
export function examStats(exam: ImportedExam) {
    const all = numberedUnits(exam);
    const choice = (x: NumberedUnit) => isChoice(x.unit.questions[0]);
    const rows: Array<[string, NumberedUnit[]]> = [
        ['Tổng số câu trắc nghiệm', all.filter(choice)],
        ['Tổng số câu khác (đúng/sai, trả lời ngắn, tự luận)', all.filter(x => !choice(x))],
        ['Câu trắc nghiệm chưa có đáp án đúng', all.filter(x => isMissingKey(x.unit))],
        ['Câu trắc nghiệm không đủ 4 lựa chọn',
            all.filter(x => choice(x) && (x.unit.questions[0].data.answers || []).length !== 4)],
        ['Câu Đúng/Sai không đủ 4 ý', all.filter(x => isBadTrueFalse(x.unit))],
        ['Câu Đúng/Sai có ý chưa đặt Đúng/Sai', all.filter(x => missingTfStatements(x.unit).length)],
        ['Câu nội dung rỗng', all.filter(x => !plain(x.unit.questions[0].data.question))],
    ];
    return {total: all.length, rows: rows.filter(r => r[1].length)};
}

/**
 * Q12 + Q13: why saving is blocked, over the ticked exams only. null = nothing blocks.
 * The teacher fixes the Word file and imports again (design Q13), or picks the answer here (Q12).
 */
export function saveBlocker(exams: ImportedExam[]): string | null {
    const keys = exams.reduce((n, e) => n + missingKeys(e), 0);
    const tf = exams.reduce((n, e) => n + badTrueFalse(e), 0);
    const tfKey = exams.reduce((n, e) => n + missingTf(e), 0);
    const parts = [
        keys && `Còn ${keys} câu chưa có đáp án`,
        tf && `Còn ${tf} câu Đúng/Sai chưa đủ 4 ý`,
        tfKey && `Còn ${tfKey} câu Đúng/Sai chưa đặt Đúng/Sai cho từng ý`,
    ].filter(Boolean);
    return parts.length ? parts.join(' · ') : null;
}

/** Backend upload messages (ASCII, no diacritics) → what a teacher can act on. */
export function importErrorText(raw: string): string {
    const t = raw.toLowerCase();
    if (t.includes('chi nhan file')) return 'Chỉ nhận file .docx. Nếu đề là .doc, mở trong Word rồi Lưu thành .docx.';
    if (t.includes('qua lon')) return 'File lớn hơn 10 MB. Tách mỗi file vài đề, hoặc nén ảnh trong Word.';
    if (t.includes('khong doc duoc file')) return 'Hệ thống không đọc được file này. Thử lưu lại bằng Word, hoặc xem lỗi thường gặp.';
    if (t.includes('khong tim thay de nao')) return "Không tìm thấy đề nào trong file — kiểm tra dòng mở câu dạng 'Câu 1.'";
    return 'Không đọc được file: ' + raw;
}

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** Checked in the browser before uploading; null = fine. */
export function fileProblem(file: {name: string; size: number}): string | null {
    if (!/\.docx$/i.test(file.name)) return importErrorText('Chi nhan file .docx');
    if (file.size > MAX_FILE_BYTES) return importErrorText('File qua lon');
    return null;
}

// ── pure edits, applied in place on the preview payload ────────────────────────────────

const mapQuestions = (exam: ImportedExam, fn: (q: ImportQuestion) => ImportQuestion): ImportedExam =>
    ({...exam, sections: exam.sections.map(s => ({...s, questions: s.questions.map(fn)}))});

export const patchQuestion = (exam: ImportedExam, qid: string, fn: (q: ImportQuestion) => ImportQuestion) =>
    mapQuestions(exam, q => q.id === qid ? fn(q) : q);

export const patchData = (exam: ImportedExam, qid: string, data: Partial<QuestionData>) =>
    patchQuestion(exam, qid, q => ({...q, data: {...q.data, ...data}}));

/**
 * Change the type of the questions in `ids` (all the ý of a Đúng/Sai group move together).
 * ponytail: section.question_type must follow — BE stores it from the section's first question.
 */
export function setType(exam: ImportedExam, ids: string[], type: string): ImportedExam {
    return {
        ...exam,
        sections: exam.sections.map(s => {
            if (!s.questions.some(q => ids.includes(q.id))) return s;
            const questions = s.questions.map(q => ids.includes(q.id) ? {...q, type, data: convertData(q.data, type)} : q);
            return {...s, questions, question_type: questions[0].type};
        }),
    };
}

/** The passage is a COPY inside every question of the group: write it back to the whole group by passageId. */
export const setPassage = (exam: ImportedExam, passageId: string | undefined, html: string) =>
    mapQuestions(exam, q => q.data.passageId === passageId ? {...q, data: {...q.data, passage: html}} : q);

export const setAnswer = (exam: ImportedExam, qid: string, answerId: string, value: string) =>
    patchQuestion(exam, qid, q => ({
        ...q, data: {...q.data, answers: (q.data.answers || []).map(a => a.id === answerId ? {...a, value} : a)},
    }));

/** `ids` (one unit) become `next` in place; a ý added in the dialog goes after the others, a removed one is dropped. */
export const replaceUnit = (exam: ImportedExam, ids: string[], next: ImportQuestion[]): ImportedExam => ({
    ...exam,
    sections: exam.sections.map(s => {
        if (!s.questions.some(q => ids.includes(q.id))) return s;
        const at = s.questions.findIndex(q => ids.includes(q.id));   // nothing before `at` is in `ids`
        const rest = s.questions.filter(q => !ids.includes(q.id));
        return {...s, questions: [...rest.slice(0, at), ...next, ...rest.slice(at)]};
    }),
});

/** Drop every question in `ids`; a section left empty goes too. */
export const removeQuestions = (exam: ImportedExam, ids: string[]): ImportedExam => ({
    ...exam,
    sections: exam.sections
        .map(s => ({...s, questions: s.questions.filter(q => !ids.includes(q.id))}))
        .filter(s => s.questions.length),
});

// ── coded warnings (SPT-93) ────────────────────────────────────────────────────────────

export const isSevere = (i: ImportIssue) => i.level === 'error';

/** Info is not shown to the teacher (the BE leaves it out of `warnings` too). */
const SHOWN = (i: ImportIssue) => i.level !== 'info';

/** The teacher renumbered the exam: the "number jumps" warnings no longer apply. */
const RENUMBERED = new Set(['NUMBER_GAP', 'NUMBER_DUPLICATE']);

export const issueKey = (i: ImportIssue) => [i.exam_id, i.code, i.section_index, i.question_id, i.message].join('|');

/** Warnings of ONE exam, in file order, without info and (after "Đánh số lại") without number-jump ones. */
export const examIssues = (issues: ImportIssue[], examId: string, renumbered = false) =>
    issues.filter(i => i.exam_id === examId && SHOWN(i) && !(renumbered && RENUMBERED.has(i.code)));

/** "Không đọc được Câu 9: Phần I còn 15/16" already says what COUNT_MISMATCH / NUMBER_GAP of the same Phần say: shown once (preview, file list). */
export function withoutRepeats(list: ImportIssue[]) {
    const lacking = list.filter(i => i.missing?.length).map(i => /Phần [IVX]+\b/.exec(i.message)?.[0]).filter(Boolean) as string[];
    return list.filter(i => i.missing?.length || !['COUNT_MISMATCH', 'NUMBER_GAP'].includes(i.code) || !lacking.some(part => new RegExp(part + '\\b').test(i.message)));
}

/** The one line shown under the exam name: a "missing question" warning is cut at its first sentence, the rest of the message stays in the tooltip. */
export const issueLine = (i: ImportIssue) => i.missing?.length ? /^.*?\.(?=\s|$)/.exec(i.message)?.[0] || i.message : i.message;

/** The Phần a "Không đọc được Câu n: Phần I còn…" warning is about, found by the Phần name in its message. */
const partOf = (i: ImportIssue) => /Phần [IVX]+\b/.exec(i.message)?.[0];
const sectionOfIssue = (exam: ImportedExam, i: ImportIssue) => {
    const part = partOf(i);
    return part ? exam.sections.find(s => new RegExp('^' + part + '\\b').test(plain(s.name))) : undefined;
};

/**
 * Numbers printed in the Word file that the reader skipped, as [id of the question that follows, missing number] — "Thiếu Câu 6".
 * Compared inside one section only: the file restarts at "Câu 1" in every Phần.
 */
export function missingNumbers(exam: ImportedExam, issues: ImportIssue[] = []): Array<{beforeId: string | null; sectionId: string; no: number}> {
    const out: Array<{beforeId: string | null; sectionId: string; no: number}> = [];
    exam.sections.forEach(s => {
        const units = toUnits(s.questions), nos = new Set<number>();
        let prev: number | undefined;
        for (const u of units) {
            const no = u.questions[0].source_no;
            if (no === undefined) { prev = undefined; continue; }
            // a gap this long is a numbering error in the file, not 40 lost questions
            if (prev !== undefined && no > prev + 1 && no - prev <= 10) for (let n = prev + 1; n < no; n++) nos.add(n);
            prev = no;
        }
        // N1: the BE also names numbers lost at the start or the end of a Phần (no neighbour to compare with)
        for (const i of issues) if (i.missing?.length && sectionOfIssue(exam, i) === s) i.missing.forEach(n => nos.add(n));
        for (const n of nos) {
            if (units.some(u => u.questions[0].source_no === n)) continue;
            const next = units.find(u => (u.questions[0].source_no ?? 0) > n);
            out.push({beforeId: next ? next.id : null, sectionId: s.id, no: n});
        }
    });
    return out;
}

/** SPT-154 "Thêm Câu n": the unit goes in front of the unit `beforeId` (the one that follows the gap), in the same Phần. */
export const insertUnit = (exam: ImportedExam, beforeId: string | null, next: ImportQuestion[], sectionId?: string): ImportedExam => ({
    ...exam,
    sections: exam.sections.map(s => {
        // beforeId null = the gap is at the end of the Phần `sectionId`
        const at = beforeId === null ? (s.id === sectionId ? s.questions.length : -1) : s.questions.findIndex(q => q.id === beforeId);
        return at < 0 ? s : {...s, questions: [...s.questions.slice(0, at), ...next, ...s.questions.slice(at)]};
    }),
});

/** SPT-154 B3: why a hand-typed question cannot be saved yet (null = fine): no question text, or an answer box left empty. */
export function emptyReason(draft: ImportQuestion[]): string | null {
    for (const q of draft) {
        if (!isClusterQuestion(q) && !hasContent(q.data.question)) return 'Chưa có nội dung câu hỏi.';
        if (isChoice(q) && (q.data.answers || []).some((a: {value?: string}) => !hasContent(a.value))) return 'Còn đáp án để trống — điền hoặc xoá đáp án đó.';
    }
    return null;
}

/** SPT-154 B1: a hand-typed question is worth what the others of its Phần are: `like` is one of them (a TrueFalse group = 4 × its ý). */
export function scoreLike(like: ImportQuestion, type: string): number | undefined {
    const one = Number(like.data.max_score);
    if (!like.data.max_score || !(one > 0)) return undefined;
    const whole = like.type === 'TrueFalse' ? one * TRUE_FALSE_STATEMENTS : one;
    return type === 'TrueFalse' ? whole / TRUE_FALSE_STATEMENTS : whole;
}

/**
 * SPT-154: after the teacher adds "Câu n", the BE warnings "Không đọc được Câu n" (and the count / number-jump ones of that Phần) are stale.
 * Numbers now present as `source_no` leave `missing` (the first sentence follows the new count); a Phần with none left loses its count warnings too.
 */
export function withoutFilled(issues: ImportIssue[], exams: ImportedExam[]): ImportIssue[] {
    const done = new Set<string>();
    const sectionOf = (i: ImportIssue) => { const e = exams.find(x => x.id === i.exam_id); return e && sectionOfIssue(e, i); };
    const out = issues.flatMap(i => {
        const sec = i.missing?.length ? sectionOf(i) : undefined;
        if (!sec) return [i];
        const left = i.missing!.filter(n => !sec.questions.some(q => q.source_no === n));
        if (left.length === i.missing!.length) return [i];
        if (!left.length) { done.add(i.exam_id + '|' + partOf(i)); return []; }
        const message = i.message.replace(/^Không đọc được [^:]*: (Phần [IVX]+) còn (\d+)\/(\d+)/,
            (_, part, n, total) => `Không đọc được ${left.map(x => 'Câu ' + x).join(', ')}: ${part} còn ${+n + i.missing!.length - left.length}/${total}`);
        return [{...i, missing: left, message}];
    });
    return out.filter(i => i.missing?.length || !['COUNT_MISMATCH', 'NUMBER_GAP'].includes(i.code) || !done.has(i.exam_id + '|' + partOf(i)));
}

/** Answered / answerable questions, counted live so "Dán đáp án" and picking an answer move the tile. */
export const answerCounts = (exam: ImportedExam) => countAnswers(exam.sections.flatMap(s => s.questions));

function countAnswers(questions: ImportQuestion[]) {
    let total = 0, done = 0;
    for (const q of questions) {
        if (isChoice(q)) { total++; if (q.data.correctAnswerId) done++; }
        else if (q.type === 'TrueFalse') { total++; if (typeof q.data.answer === 'boolean') done++; }
        else if (q.type === 'FillBlank') { total++; if (plain(String(q.data.answer ?? ''))) done++; }
    }
    return {total, done};
}

// ── "Dán đáp án nhanh" (`import_docx/answers`) ─────────────────────────────────────────

/** What `import_docx/answers` sends back: question id → the value to set. */
export type PastedAnswers = Record<string, {correctAnswerId?: string; answer?: boolean | string}>;

/** The frame the BE needs (no images — the whole exam would break the 2 MB nginx cap), in paper order. */
export function answerFrame(exam: ImportedExam) {
    const types = ['MultipleChoice', 'TrueFalse', 'FillBlank', 'FreeAnswer'];
    return exam.sections.flatMap(s => s.questions).map(q => ({
        id: q.id, type: types.includes(q.type) ? q.type : 'FreeAnswer',
        answer_ids: (q.data.answers || []).map(a => a.id), group: q.data.passageId || undefined,
    }));
}

export const applyPasted = (exam: ImportedExam, pasted: PastedAnswers): ImportedExam =>
    mapQuestions(exam, q => {
        const p = pasted[q.id];
        if (!p) return q;
        return {...q, data: {...q.data, ...('correctAnswerId' in p ? {correctAnswerId: p.correctAnswerId} : {answer: p.answer})}};
    });

export type PasteRow = {no: number; type: string; now: string; next: string; status: 'new' | 'change' | 'same'};

const TF_TEXT = (v: unknown) => v === true ? 'Đ' : v === false ? 'S' : '';

/** One row per question the paste would touch; Đúng/Sai ý of one question share a row. */
export function pasteRows(exam: ImportedExam, pasted: PastedAnswers): PasteRow[] {
    const rows: PasteRow[] = [];
    numberedUnits(exam).forEach(({unit, no}) => {
        const qs = unit.questions.filter(q => pasted[q.id]);
        if (!qs.length) return;
        const first = unit.questions[0];
        let now: string, next: string;
        if (isChoice(first)) {
            const letter = (id?: string) => { const i = (first.data.answers || []).findIndex(a => a.id === id); return i < 0 ? '' : String.fromCharCode(65 + i); };
            now = letter(first.data.correctAnswerId); next = letter(pasted[first.id].correctAnswerId);
        } else if (first.type === 'TrueFalse') {
            now = unit.questions.map(q => TF_TEXT(q.data.answer)).join(' ');
            next = unit.questions.map(q => TF_TEXT(q.id in pasted ? pasted[q.id].answer : q.data.answer)).join(' ');
        } else {
            now = plain(String(first.data.answer ?? '')); next = String(pasted[first.id].answer ?? '');
        }
        const blank = now.replace(/\s/g, '') === '';
        rows.push({no, type: first.type, now, next, status: blank ? 'new' : now === next ? 'same' : 'change'});
    });
    return rows;
}

// ── "Đổi sang Trắc nghiệm và tách A–D" ─────────────────────────────────────────────────

/**
 * Cut "stem … A. … B. … C. … D. …" (one paragraph or several) into the stem and 4–6 options. null unless A, B, C, D (then E, F if present) appear in order. Works on the HTML text so inline formulas and images stay inside their piece.
 */
export function splitOptions(html: string): {stem: string; options: string[]} | null {
    const text = html.split(/<\/p>\s*<p[^>]*>|<br\s*\/?>/i).map(x => x.replace(/^\s*<p[^>]*>|<\/p>\s*$/gi, '')).join('\n');
    // The LAST A that is followed by B, C, D in order: "Cho dung dịch A. Chọn A. một B. …" has two "A.".
    const find = (letter: string, from: number) => {
        const m = new RegExp('(?:^|\\n|\\s)' + letter + '\\.\\s*').exec(text.slice(from));
        return m ? {at: from + m.index, end: from + m.index + m[0].length} : null;
    };
    const as: Array<{at: number; end: number}> = [];
    for (let m = find('A', 0); m; m = find('A', m.end)) as.push(m);
    let marks: Array<{at: number; end: number}> | null = null;
    for (const first of as.reverse()) {
        const run = [first];
        for (const letter of 'BCDEF') {
            const m = find(letter, run[run.length - 1].end);
            if (!m) break;
            run.push(m);
        }
        if (run.length >= 4) { marks = run; break; }
    }
    if (!marks) return null;
    const mk = marks;
    const piece = (a: number, b: number) => text.slice(a, b).replace(/\n/g, '<br>').replace(/^(<br>)+|(<br>)+$/g, '').trim();
    return {
        stem: '<p>' + piece(0, mk[0].at) + '</p>',
        options: mk.map((m, i) => '<p>' + piece(m.end, i + 1 < mk.length ? mk[i + 1].at : text.length) + '</p>'),
    };
}

/** A question in its original type, kept when the teacher converts it so converting back brings everything back. */
export type Stash = Record<string, {type: string; data: QuestionData; /** stem written by "tách A–D": while it is unchanged, converting back puts the A–D text back */ split?: string}>;
