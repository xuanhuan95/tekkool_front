/*
 * SPT-145 · pure rules of the student "Đề thi" subject grid (no React): which subjects are cards, which exam a card
 * shows, labels. Data comes from `exam/browse?folders=` (newest exam first).
 */
import {formatScore, minutesLeft, score10} from '../../lib/format';
import type {ExamSummary} from '../../types/exam';
import type {SubjectSummary} from '../../types/student';
import {sortSubjects} from './subjects';
import {durationLabel} from './examStatus';

export type ExamsBySubject = Record<string, ExamSummary[]>;

/**
 * Grid = the subjects the student picked in Hồ sơ; nobody picked yet → every subject that has exams
 * (`unset`). `more` = the rest, open subjects first, "Sắp có" last.
 */
export function splitGrid(subjects: SubjectSummary[], chosen: string[]) {
    const mine = subjects.filter(s => chosen.includes(s.id));
    const unset = mine.length === 0;
    const grid = unset ? subjects.filter(s => s.exams > 0) : mine;
    const ids = new Set(grid.map(s => s.id));
    const rest = subjects.filter(s => !ids.has(s.id));
    return {
        unset,
        grid: sortSubjects(grid),
        more: [...sortSubjects(rest.filter(s => s.exams > 0)), ...sortSubjects(rest.filter(s => s.exams === 0))],
    };
}

/** The exam a card shows: the one in progress, else the newest (first). */
export function mainExam(exams: ExamSummary[] | undefined): ExamSummary | undefined {
    return exams?.find(e => e.in_progress) ?? exams?.[0];
}

/** Card order: subject with an open attempt first, then subjects with exams, then "Sắp có" (stable inside each). */
export function orderCards(grid: SubjectSummary[], byId: ExamsBySubject): SubjectSummary[] {
    const rank = (s: SubjectSummary) => (byId[s.id]?.some(e => e.in_progress) ? 0 : s.exams > 0 ? 1 : 2);
    return grid.map((s, i) => ({s, i})).sort((a, b) => rank(a.s) - rank(b.s) || a.i - b.i).map(x => x.s);
}

/** Highest score (/10) over the subject's exams — the ring in the card head. */
export function subjectBest(exams: ExamSummary[]): number | null {
    const v = exams.map(e => score10(e.best_score, e.best_max)).filter((x): x is number => x != null);
    return v.length ? Math.max(...v) : null;
}

/** ["khoảng 22 câu", "90 phút"] — the count is dropped when BE has none. */
export function examFacts(e: ExamSummary): string[] {
    const n = e.question_count;
    return [...(n ? [(e.question_count_approx ? 'khoảng ' : '') + n + ' câu'] : []), durationLabel(e.duration)];
}

/** Best score of one exam as text ("7,5"), null when it has no scored attempt. */
export function bestText(e: ExamSummary): string | null {
    const best = score10(e.best_score, e.best_max);
    return best != null ? formatScore(best) : null;
}

/** "Đang làm dở · 6/22 câu · còn 52 phút" (no limit → no minutes). */
export function doingLabel(e: ExamSummary): string {
    const p = e.in_progress!;
    return 'Đang làm dở · ' + p.answered + '/' + p.total + ' câu' + (p.remaining_sec != null ? ' · ' + minutesLeft(p.remaining_sec) : '');
}

/** "7 môn, 1 môn có đề" */
export function moreSummary(more: SubjectSummary[]): string {
    const open = more.filter(s => s.exams > 0).length;
    return more.length + ' môn, ' + (open ? open + ' môn có đề' : 'chưa môn nào có đề');
}

/** Turns left after a restart; unknown wallet → null (the dialog then does not quote numbers). */
export function turnsAfter(remaining: number | undefined): number | null {
    return remaining == null ? null : Math.max(0, remaining - 1);
}
