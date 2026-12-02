import {describe, it, expect} from 'vitest';

import type {ExamSummary} from '../../types/exam';
import type {SubjectSummary} from '../../types/student';
import {doingLabel, examFacts, mainExam, moreSummary, orderCards, splitGrid, subjectBest, turnsAfter} from './examGrid';

const sj = (id: string, name: string, exams: number): SubjectSummary => ({id, name, exams, done: 0, last: null});
const ex = (id: string, extra: Partial<ExamSummary> = {}): ExamSummary => ({id, name: id, duration: 90, ...extra});
const doing = {attempt_id: 'a', remaining_sec: 3120, answered: 6, total: 22};
const subs = [sj('v', 'Ngữ văn', 1), sj('t', 'Toán', 3), sj('h', 'Hóa học', 1), sj('s', 'Sinh học', 0)];

describe('splitGrid', () => {
    it('chosen subjects are the grid (canonical order), the rest fold into "more": open first, "Sắp có" last', () => {
        const r = splitGrid(subs, ['v', 't']);
        expect(r.unset).toBe(false);
        expect(r.grid.map(s => s.id)).toEqual(['t', 'v']);
        expect(r.more.map(s => s.id)).toEqual(['h', 's']);
    });
    it('nothing chosen → every subject with exams, and the empty ones go to "more"', () => {
        const r = splitGrid(subs, []);
        expect(r.unset).toBe(true);
        expect(r.grid.map(s => s.id)).toEqual(['t', 'v', 'h']);
        expect(r.more.map(s => s.id)).toEqual(['s']);
    });
    it('chosen ids that no longer exist count as unset', () => {
        expect(splitGrid(subs, ['gone']).unset).toBe(true);
    });
});

describe('cards', () => {
    it('main exam = the one in progress, else the newest (first)', () => {
        expect(mainExam([ex('new'), ex('old', {in_progress: doing})])!.id).toBe('old');
        expect(mainExam([ex('new'), ex('old')])!.id).toBe('new');
        expect(mainExam([])).toBeUndefined();
    });
    it('the subject with an open attempt goes first, "Sắp có" last', () => {
        const grid = [sj('t', 'Toán', 1), sj('s', 'Sinh học', 0), sj('v', 'Ngữ văn', 1)];
        expect(orderCards(grid, {t: [ex('a')], v: [ex('b', {in_progress: doing})]}).map(s => s.id)).toEqual(['v', 't', 's']);
    });
    it('ring = highest score over the subject exams', () => {
        expect(subjectBest([ex('a', {best_score: 6, best_max: 10}), ex('b', {best_score: 9, best_max: 10}), ex('c')])).toBe(9);
        expect(subjectBest([ex('c')])).toBeNull();
    });
    it('labels', () => {
        expect(examFacts(ex('a', {question_count: 22, question_count_approx: true}))).toEqual(['khoảng 22 câu', '90 phút']);
        expect(examFacts(ex('a', {question_count: 28}))).toEqual(['28 câu', '90 phút']);
        expect(examFacts(ex('a'))).toEqual(['90 phút']);
        expect(doingLabel(ex('a', {in_progress: doing}))).toBe('Đang làm dở · 6/22 câu · còn 52 phút');
        expect(doingLabel(ex('a', {in_progress: {...doing, remaining_sec: null}}))).toBe('Đang làm dở · 6/22 câu');
        expect(moreSummary([sj('h', 'Hóa học', 1), sj('s', 'Sinh học', 0)])).toBe('2 môn, 1 môn có đề');
        expect(moreSummary([sj('s', 'Sinh học', 0), sj('d', 'Địa lý', 0)])).toBe('2 môn, đều sắp có');
        expect(turnsAfter(6)).toBe(5);
        expect(turnsAfter(0)).toBe(0);
        expect(turnsAfter(undefined)).toBeNull();
    });
});
