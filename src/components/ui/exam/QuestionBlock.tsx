import {isValidElement, useId, useRef} from 'react';
import type {KeyboardEvent, ReactNode} from 'react';

import Button from '../Button';
import IconButton from '../IconButton';
import {IconClip, IconFlag, IconFlagFilled} from '../icons';
import {cx} from '../cx';
import {countTrueFalse, countWords} from './types';
import type {TrueFalseValue} from './types';

interface BaseProps {
    number: number;
    /** Question text — caller renders it (SafeHtml / KaTeX / images). */
    prompt: ReactNode;
    /** Overrides "Câu N" (e.g. "Câu 23 · 1,5 điểm"). */
    title?: ReactNode;
    flagged?: boolean;
    /** Omit to hide the "Xem lại sau" button. */
    onToggleFlag?: () => void;
    /** Read-only (after submit / time up). */
    disabled?: boolean;
    /** DOM id used by the strip/grid to scroll here. Default `cau-<number>`. */
    id?: string;
    className?: string;
    /** Exam mode 2027 (one question per page): no "đã trả lời x / y ý" line and no "Bài làm của bạn" label. */
    single?: boolean;
}

export interface ChoiceOption { key: string; content: ReactNode }

export interface ChoiceQuestionProps extends BaseProps {
    kind: 'choice';
    options: ChoiceOption[];
    /** All answers short → 4 columns instead of one per line. */
    short?: boolean;
    value: string | null | undefined;
    onChange: (key: string) => void;
}

export interface TrueFalseStatement { key: string; content: ReactNode }

export interface TrueFalseQuestionProps extends BaseProps {
    kind: 'truefalse';
    statements: TrueFalseStatement[];
    value: TrueFalseValue | null | undefined;
    /** Called with the WHOLE new value. Pressing the chosen Đ/S again clears that statement. */
    onChange: (next: TrueFalseValue) => void;
}

export interface ShortQuestionProps extends BaseProps {
    kind: 'short';
    value: string;
    onChange: (text: string) => void;
    /** "Kết quả (đơn vị: giờ)". */
    label?: string;
    hint?: ReactNode;
    /** Default "Nhập kết quả". */
    placeholder?: string;
}

export interface EssayQuestionProps extends BaseProps {
    kind: 'essay';
    value: string;
    onChange: (text: string) => void;
    /** Rich editor to use instead of the plain textarea (e.g. the TipTap Editor); it brings its own toolbar. */
    editor?: ReactNode;
    /** "Đính kèm ảnh bài làm" button. Hidden when not given. */
    onAttach?: () => void;
    /** Anything under the answer box: the "Ảnh bài làm" area (SPT-83). */
    extra?: ReactNode;
}

/** SPT-97 câu chùm: one shared passage (in `prompt` / printed above) and n short-answer ý, each with its own box. */
export interface ClusterQuestionProps extends BaseProps {
    kind: 'cluster';
    items: Array<{key: string; label: string; content: ReactNode; value: string}>;
    onChange: (key: string, text: string) => void;
}

export type QuestionBlockProps = ChoiceQuestionProps | TrueFalseQuestionProps | ShortQuestionProps | EssayQuestionProps
    | ClusterQuestionProps;

function ChoiceAnswer({number, options, short, value, onChange, disabled}: ChoiceQuestionProps) {
    const refs = useRef<Array<HTMLButtonElement | null>>([]);
    const selected = options.findIndex(o => o.key === value);
    // Roving tabindex: one Tab stop for the group, arrows move + select (WAI-ARIA radio group).
    const onKeyDown = (e: KeyboardEvent) => {
        if (disabled) return;
        const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        const from = selected < 0 ? (step > 0 ? -1 : 0) : selected;
        const next = (from + step + options.length) % options.length;
        onChange(options[next].key);
        refs.current[next]?.focus();
    };
    return <div role='radiogroup' aria-label={'Đáp án câu ' + number} aria-disabled={disabled || undefined}
                className={'vt-options' + (short ? ' vt-options--compact' : '')} onKeyDown={onKeyDown}>
        {options.map((o, i) => {
            const on = o.key === value;
            return <button key={o.key} ref={el => { refs.current[i] = el; }} type='button' role='radio'
                           aria-checked={on} tabIndex={on || (selected < 0 && i === 0) ? 0 : -1}
                           disabled={disabled} className='vt-option'
                           onClick={() => { if (!on) onChange(o.key); }}>
                <span className='vt-option-letter' aria-hidden='true'>{o.key}</span>
                <span className='vt-option-body'><span className='vt-sr-only'>{o.key}. </span>{o.content}</span>
            </button>;
        })}
    </div>;
}

function TrueFalseAnswer({number, statements, value, onChange, disabled}: TrueFalseQuestionProps) {
    const v = value || {};
    const set = (key: string, pick: boolean) => {
        const next: TrueFalseValue = {...v};
        next[key] = v[key] === pick ? null : pick;
        onChange(next);
    };
    return <div className='vt-tf'>
        {statements.map(s => <div key={s.key} role='group' aria-label={`Câu ${number} ý ${s.key}`} className='vt-tf-row'>
            <div className='vt-tf-text'><b>{s.key})</b> {s.content}</div>
            <div className='vt-tf-btns'>
                <button type='button' className='vt-tf-btn' aria-pressed={v[s.key] === true}
                        aria-label={`Ý ${s.key} đúng`} disabled={disabled} onClick={() => set(s.key, true)}>Đ</button>
                <button type='button' className='vt-tf-btn' aria-pressed={v[s.key] === false}
                        aria-label={`Ý ${s.key} sai`} disabled={disabled} onClick={() => set(s.key, false)}>S</button>
            </div>
        </div>)}
    </div>;
}

function ShortAnswer({value, onChange, disabled, label = 'Kết quả', placeholder = 'Nhập kết quả',
                      hint = 'Chỉ ghi kết quả, ví dụ: 2,5 hoặc -3'}: ShortQuestionProps) {
    const id = useId();
    return <div className='vt-short'>
        <label htmlFor={id} className='vt-field-label'>{label}</label>
        <input id={id} type='text' inputMode='decimal' autoComplete='off' spellCheck={false}
               className='vt-input vt-input--lg' placeholder={placeholder}
               aria-describedby={hint ? id + '-hint' : undefined}
               value={value} disabled={disabled} onChange={e => onChange(e.target.value)}/>
        {hint && <span id={id + '-hint'} className='vt-field-hint'>{hint}</span>}
    </div>;
}

function ClusterAnswer({number, items, onChange, disabled}: ClusterQuestionProps) {
    const id = useId();
    return <div className='vt-cluster'>
        {items.map(it => <div key={it.key} role='group' aria-label={`Câu ${number} ý ${it.key}`} className='vt-cluster-row'>
            <div className='vt-cluster-text'><b>{it.label}</b> {it.content}</div>
            <input type='text' inputMode='decimal' autoComplete='off' spellCheck={false} className='vt-input'
                   id={id + it.key} aria-label={`Kết quả ý ${it.key}`} placeholder='Nhập kết quả'
                   value={it.value} disabled={disabled} onChange={e => onChange(it.key, e.target.value)}/>
        </div>)}
    </div>;
}

function EssayAnswer({value, onChange, disabled, editor, onAttach, extra, single}: EssayQuestionProps) {
    const id = useId();
    const words = countWords(value);
    return <div className='vt-essay'>
        {!single && <label htmlFor={editor ? undefined : id} className='vt-field-label'>Bài làm của bạn</label>}
        {editor ?? <div className='vt-essay-box'>
            <textarea id={id} className='vt-essay-text' value={value} disabled={disabled}
                      aria-describedby={id + '-count'} onChange={e => onChange(e.target.value)}/>
            <div id={id + '-count'} className='vt-essay-count'>{words} chữ</div>
        </div>}
        {extra}
        <div className='vt-essay-foot'>
            {onAttach && <Button variant='secondary' icon={<IconClip/>} disabled={disabled} onClick={onAttach}>
                Đính kèm ảnh bài làm</Button>}
        </div>
    </div>;
}

/**
 * One question on the single-scroll exam page (HS-LamBai*.dc.html). Presentation only: the caller owns
 * the answer state, autosave and submit. Four SPT kinds: choice (A–D), truefalse (a–d, Đ/S),
 * short (one-line result), essay (graded by the teacher).
 */
export default function QuestionBlock(props: QuestionBlockProps) {
    const {number, prompt, title, flagged, onToggleFlag, disabled, id, className, single} = props;
    const titleId = useId();

    const sub = single ? null : props.kind === 'truefalse'
        ? `đã trả lời ${countTrueFalse(props.value)} / ${props.statements.length} ý`
        : props.kind === 'cluster'
            ? `đã trả lời ${props.items.filter(it => it.value.trim()).length} / ${props.items.length} ý` : null;

    return <div id={id ?? 'cau-' + number} role='group' aria-labelledby={titleId} className={cx('vt-q', single && 'vt-q--one', className)}>
        <div className='vt-q-head'>
            <span className='vt-q-titlewrap'>
                <h3 id={titleId} className='vt-q-title'>{title ?? 'Câu ' + number}</h3>
                {sub && <span className='vt-q-sub'>{sub}</span>}
            </span>
            {onToggleFlag &&
                <IconButton variant='outline' tipEnd className='vt-flag' aria-pressed={!!flagged} disabled={disabled}
                            label={flagged ? 'Đã đánh dấu xem lại' : 'Xem lại sau'}
                            icon={flagged ? <IconFlagFilled size={14}/> : <IconFlag size={14}/>} onClick={onToggleFlag}/>}
        </div>
        {isValidElement(prompt) ? <div className='vt-q-prompt'>{prompt}</div> : <p className='vt-q-prompt'>{prompt}</p>}
        {props.kind === 'choice' && <ChoiceAnswer {...props}/>}
        {props.kind === 'truefalse' && <TrueFalseAnswer {...props}/>}
        {props.kind === 'short' && <ShortAnswer {...props}/>}
        {props.kind === 'essay' && <EssayAnswer {...props}/>}
        {props.kind === 'cluster' && <ClusterAnswer {...props}/>}
    </div>;
}
