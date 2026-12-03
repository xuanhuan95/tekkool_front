import {describe, expect, it} from 'vitest';
import {render} from '@testing-library/react';

import {SummaryBar} from './ImportIssues';
import type {ImportedExam, ImportQuestion} from './importRules';

const mc = (id: string, max?: number): ImportQuestion =>
    ({id, type: 'MultipleChoice', data: {question: id, answers: [{id: id + 'a', value: 'x'}], correctAnswerId: id + 'a', max_score: max}} as ImportQuestion);
const exam = (qs: ImportQuestion[], total: number): ImportedExam => ({
    id: 'E', name: 'Đề', sections: [{id: 'S', name: 'Phần I', questions: qs}],
    stats: {total_score: total, declared_questions: 4, sections: [{declared_questions: 4, read_score: total, declared_score: 10}]},
} as unknown as ImportedExam);
const foot = (e: ImportedExam, plain = false) => {
    const {container} = render(<SummaryBar exam={e} issues={[]} plain={plain} />);
    return container.querySelector('tfoot')!.textContent!.replace(/\s+/g, ' ');
};

describe('SPT-154 C1: "Cả đề" score is summed from the questions on screen', () => {
    it('a question added by hand lifts BE 9,75 to 10 đủ', () => {
        expect(foot(exam([mc('a', 2.5), mc('b', 2.5), mc('c', 2.5), mc('d', 2.5)], 7.5))).toContain('10 / 10 đủ');
        expect(foot(exam([mc('a', 2.5), mc('b', 2.5), mc('c', 2.5), mc('d', 2.5)], 7.5), true)).toContain('10 đủ');
    });
    it('over 10 says thừa; a question without max_score falls back to the BE number', () => {
        expect(foot(exam([mc('a', 6), mc('b', 5)], 10))).toContain('11 / 10 thừa 1');
        expect(foot(exam([mc('a', 6), mc('b')], 9))).toContain('9 / 10 thiếu 1');
    });
});
