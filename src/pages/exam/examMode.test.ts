import {describe, expect, it} from 'vitest';

import type {SectionLock, TestExam} from '../../types/exam';
import {lockBanner, lockOf, lockTexts, nextStep, partTag, passageRange, prevNumber, samePassage, startNumber, timeLeftText} from './examMode';
import {buildPaper, gridParts} from './paper';

const mc = (id: string, extra = {}) => ({id, type: 'MultipleChoice', data: {question: id, answers: [{id: id + 'a', value: 'x'}], ...extra}, markedAnswer: null});
const EXAM: TestExam = {
    id: 'E', sections: [
        {id: 'S1', name: 'Phần I. Trắc nghiệm', questions: [mc('Q1'), mc('Q2')]},
        {id: 'S2', name: 'Phần II. Trả lời ngắn', questions: [{id: 'Q3', type: 'ShortAnswer', data: {question: 'q3'}, markedAnswer: null}]},
        {id: 'S3', name: 'Phần III. Tự luận', questions: [{id: 'Q4', type: 'FreeAnswer', data: {question: 'q4'}, markedAnswer: null}, {id: 'Q5', type: 'FreeAnswer', data: {question: 'q5'}, markedAnswer: null}]},
    ],
};
const paper = buildPaper(EXAM);
const objective: SectionLock = {open_block: 'objective', essay_section_ids: ['S3']};
const essay: SectionLock = {open_block: 'essay', essay_section_ids: ['S3']};

describe('lock state per question', () => {
    it('no lock = everything open', () => {
        expect(paper.questions.map(q => lockOf(q, null))).toEqual([undefined, undefined, undefined, undefined, undefined]);
    });
    it('objective block open: essay questions are not open yet', () => {
        expect(paper.questions.map(q => lockOf(q, objective))).toEqual([undefined, undefined, undefined, 'not-open', 'not-open']);
    });
    it('essay block open: the earlier parts are locked', () => {
        expect(paper.questions.map(q => lockOf(q, essay))).toEqual(['locked', 'locked', 'locked', undefined, undefined]);
    });
});

describe('Câu trước / Câu sau', () => {
    it('inside the objective block it walks question by question', () => {
        expect(nextStep(paper, objective, 1)).toEqual({kind: 'go', number: 2});
        expect(prevNumber(paper, objective, 2)).toBe(1);
        expect(prevNumber(paper, objective, 1)).toBeNull();
    });
    it('the last objective question asks to move on instead of stepping into the essay', () => {
        expect(nextStep(paper, objective, 3)).toEqual({kind: 'open-essay'});
    });
    it('after moving on, "Câu trước" from the first essay question is disabled (the block before is locked)', () => {
        expect(prevNumber(paper, essay, 4)).toBeNull();
        expect(nextStep(paper, essay, 4)).toEqual({kind: 'go', number: 5});
    });
    it('the last question of the paper submits', () => {
        expect(nextStep(paper, essay, 5)).toEqual({kind: 'submit'});
        expect(nextStep(paper, null, 5)).toEqual({kind: 'submit'});
    });
    it('without a lock (no essay / mode off in the BE) every question is reachable', () => {
        expect(nextStep(paper, null, 3)).toEqual({kind: 'go', number: 4});
    });
});

describe('F5 start position', () => {
    it('reopens the saved question when it is still open', () => {
        expect(startNumber(paper, objective, 2)).toBe(2);
    });
    it('a saved position inside a locked block is ignored: the first open question', () => {
        expect(startNumber(paper, essay, 2)).toBe(4);
        expect(startNumber(paper, objective, 5)).toBe(1);
        expect(startNumber(paper, objective, null)).toBe(1);
    });
});

describe('texts', () => {
    it('part tags and the banner come from the real part titles', () => {
        expect(partTag('Phần IV · Tự luận')).toBe('Phần IV');
        expect(partTag('Trắc nghiệm')).toBeNull();
        const t = lockTexts(paper, objective, 'Toán');
        expect(t).toMatchObject({objective: 'Phần I–II', essay: 'Phần III', essayWord: 'tự luận'});
        expect(lockBanner(t, objective)).toBe('Làm Phần I–II trước. Đã sang Phần III (tự luận) thì không quay lại được.');
        expect(lockBanner(t, essay)).toBe('Đang làm Phần III (tự luận). Phần I–II đã khoá.');
        expect(lockTexts(paper, objective, 'Ngữ văn').essayWord).toBe('viết');
    });
    it('time left', () => {
        expect(timeLeftText(30)).toBe('dưới 1 phút');
        expect(timeLeftText(32 * 60)).toBe('32 phút');
        expect(timeLeftText(65 * 60)).toBe('1 giờ 5 phút');
    });
});

describe('palette badges', () => {
    it('a part whose cells are all locked / not open says so', () => {
        const status = (lock: SectionLock) => paper.questions.map(q => ({number: q.number, label: q.label, answered: false, lock: lockOf(q, lock)}));
        expect(gridParts(paper.parts, status(objective)).map(p => p.badge)).toEqual([undefined, undefined, 'Chưa mở']);
        expect(gridParts(paper.parts, status(essay)).map(p => p.badge)).toEqual(['Đã khoá', 'Đã khoá', undefined]);
    });
});

describe('shared reading text', () => {
    it('children of one passage share a label range, a lone question has none', () => {
        const ex: TestExam = {id: 'V', sections: [{id: 'S1', name: 'Đọc hiểu', questions: [
            mc('A', {passage: '<p>ngữ liệu</p>', passageId: 'P'}), mc('B', {passage: '<p>ngữ liệu</p>', passageId: 'P'}), mc('C')]}]};
        const p = buildPaper(ex);
        expect(passageRange(p.parts[0], p.questions[1])).toEqual([1, 2]);
        expect(passageRange(p.parts[0], p.questions[2])).toBeNull();
    });
    it('samePassage: same passageId yes; other text or no text no', () => {
        const ex: TestExam = {id: 'V', sections: [{id: 'S1', name: 'Đọc hiểu', questions: [
            mc('A', {passage: '<p>x</p>', passageId: 'P'}), mc('B', {passage: '<p>x</p>', passageId: 'P'}),
            mc('C', {passage: '<p>y</p>', passageId: 'Q'}), mc('D')]}]};
        const [a, b, c, d] = buildPaper(ex).questions;
        expect(samePassage(a, b)).toBe(true);
        expect(samePassage(b, c)).toBe(false);
        expect(samePassage(c, d)).toBe(false);
        expect(samePassage(d, d)).toBe(false);
    });
});
