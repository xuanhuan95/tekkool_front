import type {SectionLock} from '../../types/exam';
import type {Paper, PaperPart, PaperQuestion} from './paper';

/*
 * Mô phỏng thi thật 2027 (SPT-193): the rules of "which question can I open", kept apart from the
 * screen so they are testable. The SERVER decides the lock (`section_lock`); this only reads it.
 * Two blocks: objective (parts with no essay question) and essay. Objective → essay is one way.
 */

export type LockState = 'locked' | 'not-open' | undefined;

const inEssay = (q: {sectionId: string}, lock: SectionLock) => lock.essay_section_ids.includes(q.sectionId);

/** 'locked' = objective question after the student moved on; 'not-open' = essay question before. */
export function lockOf(q: {sectionId: string}, lock: SectionLock | null): LockState {
    if (!lock) return undefined;
    if (lock.open_block === 'essay') return inEssay(q, lock) ? undefined : 'locked';
    return inEssay(q, lock) ? 'not-open' : undefined;
}

export const reachable = (q: PaperQuestion, lock: SectionLock | null) => !lockOf(q, lock);

/** Previous question the student may open, or null (first one, or the one before is locked). */
export function prevNumber(paper: Paper, lock: SectionLock | null, current: number): number | null {
    const hit = [...paper.questions].reverse().find(q => q.number < current && reachable(q, lock));
    return hit ? hit.number : null;
}

export type NextStep = {kind: 'go'; number: number} | {kind: 'open-essay'} | {kind: 'submit'};

/** What "Câu sau" does: next open question; at the end of the objective block, the confirm to move on; at the very end, submit. */
export function nextStep(paper: Paper, lock: SectionLock | null, current: number): NextStep {
    const hit = paper.questions.find(q => q.number > current && reachable(q, lock));
    if (hit) return {kind: 'go', number: hit.number};
    return lock && lock.open_block === 'objective' ? {kind: 'open-essay'} : {kind: 'submit'};
}

/** Where to start: the saved position if the student may open it, else the first open question. */
export function startNumber(paper: Paper, lock: SectionLock | null, saved: number | null): number {
    const ok = (n: number | null) => paper.questions.find(q => q.number === n && reachable(q, lock));
    return (ok(saved) ?? paper.questions.find(q => reachable(q, lock)))?.number ?? 1;
}

/** Labels (what the student reads) of the questions sharing this one's reading text, e.g. [6, 10]; null = no shared text. */
export function passageRange(part: PaperPart, q: PaperQuestion): [number, number] | null {
    const id = q.raw.data?.passageId;
    if (q.kind === 'truefalse' || !q.raw.data?.passage) return null;
    const group = part.questions.filter(x => x.kind !== 'truefalse' && x.raw.data?.passage && x.raw.data.passageId === id);
    return group.length > 1 ? [group[0].label, group[group.length - 1].label] : null;
}

/** True when both questions are children of the same reading text (SPT-195: moving between them keeps the text and the scroll). */
export function samePassage(a: PaperQuestion | undefined, b: PaperQuestion | undefined): boolean {
    const id = a?.raw.data?.passageId;
    const has = (q?: PaperQuestion) => !!q && q.kind !== 'truefalse' && !!q.raw.data?.passage;
    return has(a) && has(b) && id === b!.raw.data?.passageId;
}

/** "Phần IV" out of "Phần IV · Tự luận" / "Phần IV. Tự luận"; null when the title has no number. */
export const partTag = (title: string): string | null => /^Phần\s+([IVXLC]+|\d+)/i.exec(title)?.[0].replace(/\s+/, ' ') ?? null;

export type LockTexts = {objective: string; essay: string; essayTag: string | null; essayWord: string};

/** Words for the banner and dialogs, taken from the real part titles ("Phần I–III", "Phần IV"). */
export function lockTexts(paper: Paper, lock: SectionLock, subject?: string | null): LockTexts {
    const essay = paper.parts.filter(p => inEssay(p, lock));
    const obj = paper.parts.filter(p => !inEssay(p, lock));
    const tags = obj.map(p => partTag(p.title));
    const first = tags[0], last = tags[tags.length - 1];
    const objective = !first || !last ? 'phần trắc nghiệm'
        : first === last ? first : `${first}–${last.replace(/^Phần\s+/i, '')}`;
    const essayTag = essay.length ? partTag(essay[0].title) : null;
    return {objective, essay: essayTag ?? 'phần tự luận', essayTag, essayWord: /văn/i.test(subject || '') ? 'viết' : 'tự luận'};
}

/** Sentence under the header while the lock exists. */
export function lockBanner(t: LockTexts, lock: SectionLock): string {
    const kind = t.essayTag ? ` (${t.essayWord})` : '';
    return lock.open_block === 'essay'
        ? `Đang làm ${t.essay}${kind}. ${t.objective[0].toUpperCase() + t.objective.slice(1)} đã khoá.`
        : `Làm ${t.objective} trước. Đã sang ${t.essay}${kind} thì không quay lại được.`;
}

/** "32 phút", "1 giờ 5 phút", "dưới 1 phút" — for the submit dialog. */
export function timeLeftText(seconds: number): string {
    if (seconds < 60) return 'dưới 1 phút';
    const m = Math.ceil(seconds / 60);
    return m < 60 ? `${m} phút` : `${Math.floor(m / 60)} giờ${m % 60 ? ` ${m % 60} phút` : ''}`;
}
