import {memo} from 'react';

import {QuestionBlock} from '../../components/ui';
import renderHTML from '../../components/SafeHtml';
import {Editor} from '../../components/Editor';
import {formatDecimal, optionsAreShort} from '../../lib/format';
import AnswerImages from './AnswerImages';
import {choiceKey, choiceWrites, textValue, trueFalseValue, trueFalseWrites} from './paper';
import type {PaperQuestion, RawAnswers} from './paper';

type QuestionViewProps = {
    question: PaperQuestion;
    answers: RawAnswers;
    flagged: boolean;
    disabled: boolean;
    onToggleFlag: (number: number) => void;
    /** Raw writes + debounce for the autosave queue. */
    onWrite: (writes: RawAnswers, delayMs: number) => void;
    textDelayMs: number;
    /** Essay photos (owned by the room) and the report of a finished upload/removal. */
    images?: string[];
    onImages: (questionId: string, ids: string[]) => void;
    /** Exam mode 2027: score shown as "0,25 điểm", short answer labelled "Đáp án", images as one "Tải ảnh lên". */
    single?: boolean;
};

/** Plain text stays a string (QuestionBlock lays short options 4 in a row); HTML/KaTeX/images go through SafeHtml. */
const content = (html: string) => /[<&]/.test(html) ? renderHTML(html) : html;

/** Maps one paper question onto the kit's QuestionBlock (4 SPT kinds). */
function QuestionView({question: q, answers, flagged, disabled, onToggleFlag, onWrite, textDelayMs, images, onImages, single}: QuestionViewProps) {
    const common = {
        number: q.label,
        id: 'cau-' + q.number,
        flagged,
        disabled,
        onToggleFlag: () => onToggleFlag(q.number),
        prompt: <>{renderHTML(q.prompt)}</>,
        single,
        title: single
            ? q.maxScore !== null ? <>Câu {q.label} <small className='vt-q-pts'>{q.kind === 'truefalse' ? 'tối đa ' : ''}{formatDecimal(q.maxScore)} điểm</small></> : undefined
            : q.showPoints && q.maxScore !== null
                ? <>Câu {q.label} <small className='vt-q-pts'>{formatDecimal(q.maxScore)}đ</small></> : undefined,
    };
    const id = q.questionIds[0];

    if (q.kind === 'choice') {
        return <QuestionBlock kind='choice' {...common} short={optionsAreShort(q.options.map(o => o.value))}
                              options={q.options.map(o => ({key: o.key, content: content(o.value)}))}
                              value={choiceKey(q, answers)}
                              onChange={key => onWrite(choiceWrites(q, key), 0)}/>;
    }
    if (q.kind === 'truefalse') {
        const value = trueFalseValue(q, answers);
        return <QuestionBlock kind='truefalse' {...common}
                              statements={q.statements.map(s => ({key: s.key, content: renderHTML(s.html)}))}
                              value={value}
                              onChange={next => onWrite(trueFalseWrites(q, value, next), 0)}/>;
    }
    if (q.kind === 'cluster') {
        return <QuestionBlock kind='cluster' {...common}
                              items={q.statements.map(s => ({key: s.key, label: s.label || s.key + ')', content: renderHTML(s.html), value: textValue({...q, questionIds: [s.questionId]}, answers)}))}
                              onChange={(key, text) => {
                                  const st = q.statements.find(s => s.key === key);
                                  if (st) onWrite({[st.questionId]: text}, textDelayMs);
                              }}/>;
    }
    if (q.kind === 'short') {
        return <QuestionBlock kind='short' {...common} {...(single ? {label: 'Đáp án', placeholder: ''} : {})} value={textValue(q, answers)}
                              onChange={text => onWrite({[id]: text}, textDelayMs)}/>;
    }
    const raw = answers[id] || '';
    return <QuestionBlock kind='essay' {...common}
                          title={single ? common.title : q.maxScore !== null ? `Câu ${q.label} · ${formatDecimal(q.maxScore)} điểm` : undefined}
                          value={raw} onChange={() => {}}
                          editor={disabled
                              ? <div className='tt-editor'><div className='ProseMirror'>{renderHTML(raw)}</div></div>
                              : <Editor key={'text-' + id} text={raw} placeholder='Viết bài làm của bạn…' variant='student'
                                        onChange={html => onWrite({[id]: html}, textDelayMs)}/>}
                          // key (both): one-question mode reuses this slot; undo history, pending keystrokes, busy/error stay with their essay
                          extra={<AnswerImages key={id} questionId={id} ids={images || []} onChange={onImages}
                                               disabled={disabled} single={single}/>}/>;
}

export default memo(QuestionView);
