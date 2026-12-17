import type {ReactNode} from 'react';

import {Button} from '../../components/ui';
import Passage from '../../components/Passage';
import type {Question as LegacyQuestion} from '../exam-creation/Default';
import type {PaperPart, PaperQuestion} from './paper';
import {passageRange} from './examMode';

type OneQuestionProps = {
    part: PaperPart;
    question: PaperQuestion;
    total: number;
    /** The answer area (QuestionView). */
    children: ReactNode;
    /** AutosaveNote: shown under the question on phones, in the middle of the nav on web. */
    saved: ReactNode;
    canPrev: boolean;
    /** Label of "Câu sau": "Câu sau →", "Sang Phần IV →" or "Nộp bài". */
    nextLabel: string;
    onPrev: () => void;
    onNext: () => void;
};

/** Exam mode 2027: one question — position line, shared reading text (on EVERY child question), answer area, Câu trước / Câu sau. */
export default function OneQuestion({part, question: q, total, children, saved, canPrev, nextLabel, onPrev, onNext}: OneQuestionProps) {
    const range = passageRange(part, q);
    return <>
        <div className='qpos'>
            <h1 className='qpos-part'>{part.title || part.subTitle || part.groupTitle}</h1>
            <span className='qpos-n'>Câu {q.number} / {total}</span>
        </div>
        {range && <p className='passage-label'>Ngữ liệu dùng chung cho câu {range[0]}–{range[1]}</p>}
        {q.kind !== 'truefalse' && <Passage question={q.raw as unknown as LegacyQuestion}
                                            questions={part.rawQuestions as unknown as LegacyQuestion[]}/>}
        {children}
        <div className='qnav-saved'>{saved}</div>
        <nav aria-label='Chuyển câu' className='qnav'>
            <Button variant='secondary' disabled={!canPrev} onClick={onPrev}>← Câu trước</Button>
            <span className='qnav-mid' aria-hidden='true'>{saved}</span>
            <Button variant='primary' onClick={onNext}>{nextLabel}</Button>
        </nav>
    </>;
}
