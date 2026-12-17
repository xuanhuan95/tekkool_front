import {useEffect, useRef} from 'react';
import type {ReactNode} from 'react';

import Badge from '../Badge';
import Button from '../Button';
import {IconGrid} from '../icons';
import {cx} from '../cx';
import {questionCellLabel} from './types';
import type {QuestionStatus} from './types';

/** SPT-196: hover text (`hint`) and what a tap does (`press`) for a question the lock keeps shut. */
export interface LockUi {
    hint: (lock: 'locked' | 'not-open') => string;
    press: (lock: 'locked' | 'not-open') => void;
}

function Cell({q, current, onJump, lockUi}: {q: QuestionStatus; current: boolean; onJump: (n: number) => void; lockUi?: LockUi}) {
    return <button type='button' data-q={q.number}
                   className={cx('vt-qcell', q.answered && 'vt-qcell--done')}
                   aria-current={current ? 'true' : undefined}
                   aria-disabled={q.lock ? 'true' : undefined}
                   aria-label={questionCellLabel(q, current)}
                   title={q.lock ? lockUi?.hint(q.lock) : undefined}
                   onClick={() => { if (!q.lock) onJump(q.number); else lockUi?.press(q.lock); }}>
        {q.label ?? q.number}
        {q.flagged && <span aria-hidden='true' className='vt-qcell-flag'/>}
    </button>;
}

export interface QuestionNumberStripProps {
    questions: QuestionStatus[];
    /** Question in view (bold ink border). */
    current?: number;
    /** Jump to a question — the page scrolls to it (the strip does not scroll the page itself). */
    onJump: (number: number) => void;
    /** "Tất cả câu" — opens the "Đi tới câu" sheet. */
    onOpenAll?: () => void;
    lockUi?: LockUi;
    className?: string;
}

/**
 * Phone strip under the exam header: horizontally scrolling 36px cells (44px touch area) —
 * done = blue, not done = white, current = thick ink border, flagged = sun dot.
 * Keeps the current cell scrolled into view (strip only, never the page).
 * Hidden on web (≥1024px), where QuestionGrid sits in the sticky side column.
 */
export function QuestionNumberStrip({questions, current, onJump, onOpenAll, lockUi, className}: QuestionNumberStripProps) {
    const row = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const box = row.current;
        const cell = box?.querySelector<HTMLElement>(`[data-q="${current}"]`);
        if (!box || !cell) return;
        const left = cell.offsetLeft - box.offsetLeft;
        if (left < box.scrollLeft || left + cell.offsetWidth > box.scrollLeft + box.clientWidth) {
            box.scrollLeft = left - (box.clientWidth - cell.offsetWidth) / 2;
        }
    }, [current]);

    return <nav aria-label='Đi tới câu' className={cx('vt-strip', className)}>
        {/* Keyboard focus: scroll the cell fully clear of the strip edge and the "Tất cả câu" button (scroll-padding). */}
        <div ref={row} className='vt-strip-cells'
             onFocus={e => e.target.matches(':focus-visible') && e.target.scrollIntoView({block: 'nearest', inline: 'nearest'})}>
            {questions.map(q => <Cell key={q.number} q={q} current={q.number === current} onJump={onJump} lockUi={lockUi}/>)}
        </div>
        {onOpenAll && <Button variant='secondary' className='vt-strip-all' icon={<IconGrid/>}
                              aria-haspopup='dialog' onClick={onOpenAll}>Tất cả câu</Button>}
    </nav>;
}

export interface QuestionGridPart {
    title: string;
    questions: QuestionStatus[];
    /** "Chưa mở" / "Đã khoá" next to the part title (SPT-193). */
    badge?: string;
}

export interface QuestionGridProps {
    parts: QuestionGridPart[];
    current?: number;
    onJump: (number: number) => void;
    /** Show the "Đi tới câu" heading + count (web side column). The sheet has its own title. */
    showHeading?: boolean;
    /** Count without the words "đã làm" ("5 / 25", exam mode 2027 where the header already says it). */
    plainCount?: boolean;
    /** Under the legend: e.g. "Đã làm 11 / 23" + Nộp bài. */
    footer?: ReactNode;
    lockUi?: LockUi;
    className?: string;
}

/** Grid of question cells grouped by part, with the colour legend (web side column and phone sheet). */
export function QuestionGrid({parts, current, onJump, showHeading, plainCount, footer, lockUi, className}: QuestionGridProps) {
    const body = useRef<HTMLDivElement>(null);

    // Web side column: the body scrolls on its own — keep the current cell in view (body only, never the page).
    useEffect(() => {
        const box = body.current;
        const cell = box?.querySelector<HTMLElement>(`[data-q="${current}"]`);
        if (!box || !cell || box.scrollHeight <= box.clientHeight) return;
        const r = cell.getBoundingClientRect();
        const top = r.top - box.getBoundingClientRect().top + box.scrollTop;
        if (top < box.scrollTop || top + r.height > box.scrollTop + box.clientHeight) {
            box.scrollTop = top - (box.clientHeight - r.height) / 2;
        }
    }, [current]);

    const all = parts.flatMap(p => p.questions);
    const done = all.filter(q => q.answered).length;
    return <div className={cx('vt-qgrid', className)}>
        {showHeading && <div className='vt-qgrid-head'>
            <span className='vt-qgrid-title'>Đi tới câu</span>
            <span className='vt-qgrid-count'>{done} / {all.length}{!plainCount && ' đã làm'}</span>
        </div>}
        {/* Body scrolls on its own in the web side column, so the footer (Nộp bài) is always visible. */}
        <div ref={body} className='vt-qgrid-body'>
            {parts.map((p, i) => <div key={i} className='vt-qgrid-part' role='group' aria-label={p.title}>
                <span className='vt-qgrid-part-title' aria-hidden='true'>{p.title}{p.badge && <span title={lockUi?.hint(p.questions[0].lock!)}
                                                                                    onClick={() => lockUi?.press(p.questions[0].lock!)}><Badge tone='draft'>{p.badge}</Badge></span>}</span>
                <div className='vt-qgrid-cells'>
                    {p.questions.map(q => <Cell key={q.number} q={q} current={q.number === current} onJump={onJump} lockUi={lockUi}/>)}
                </div>
            </div>)}
            <div className='vt-qlegend' aria-hidden='true'>
                <span><i className='is-done'/>Đã làm</span>
                <span><i className='is-todo'/>Chưa làm</span>
                <span><i className='is-current'/>Đang xem</span>
                <span><i className='is-flag'/>Xem lại sau</span>
                {all.some(q => q.lock === 'locked') && <span><i className='is-locked'/>Đã khoá</span>}
            </div>
        </div>
        {footer && <div className='vt-qgrid-foot'>{footer}</div>}
    </div>;
}
