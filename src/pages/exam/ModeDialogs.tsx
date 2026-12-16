import {useRef} from 'react';

import {Button, Modal} from '../../components/ui';
import {IconAlert, IconLock} from '../../components/ui/icons';

type ChipRowsProps = {
    unanswered: number[];
    flagged: number[];
    disabled?: boolean;
    labelOf: (number: number) => number;
    onJump: (number: number) => void;
};

/** "Chưa làm" and "Xem lại sau" rows with tappable question chips (exam mode 2027 dialogs). A row with no question is not drawn. */
export function ChipRows({unanswered, flagged, disabled, labelOf, onJump}: ChipRowsProps) {
    const chips = (list: number[], flag: boolean) => list.map(n =>
        <button key={n} type='button' className='vt-submit-chip' disabled={disabled} onClick={() => onJump(n)}>
            {flag && <span className='chip-flag' aria-hidden='true'/>}Câu {labelOf(n)}</button>);
    return <>
        {unanswered.length > 0 && <div className='vt-submit-row'>
            <div className='vt-submit-line'><span>Chưa làm</span><b>{unanswered.length} câu</b></div>
            <nav aria-label='Quay lại câu chưa làm' className='vt-submit-chips'>{chips(unanswered, false)}</nav>
        </div>}
        {flagged.length > 0 && <div className='vt-submit-row'>
            <div className='vt-submit-line'><span>Xem lại sau</span><b>{flagged.length} câu</b></div>
            <nav aria-label='Quay lại câu đánh dấu xem lại sau' className='vt-submit-chips'>{chips(flagged, true)}</nav>
            <p className='vt-submit-hint'>Bấm vào câu để quay lại kiểm tra.</p>
        </div>}
    </>;
}

type PartConfirmProps = {
    open: boolean;
    /** "Phần IV" / "phần tự luận" and the objective block ("Phần I–III"). */
    essay: string;
    objective: string;
    answered: number;
    total: number;
    unanswered: number[];
    flagged: number[];
    loading: boolean;
    error?: string | null;
    labelOf: (number: number) => number;
    onJump: (number: number) => void;
    onCancel: () => void;
    onConfirm: () => void;
};

/**
 * "Sang Phần IV?" — the one-way move to the essay block. Focus starts on "Ở lại kiểm tra". The lock
 * is only applied once the server confirms (a network error keeps the dialog and the paper open).
 */
export function PartConfirmDialog({open, essay, objective, answered, total, unanswered, flagged, loading, error,
                                   labelOf, onJump, onCancel, onConfirm}: PartConfirmProps) {
    const stayRef = useRef<HTMLButtonElement>(null);
    const cancel = loading ? undefined : onCancel;
    const done = objective[0].toUpperCase() + objective.slice(1);
    return <Modal open={open} onClose={cancel} title={`Sang ${essay}?`} initialFocus={stayRef} className='vt-modal--mode'
                  footer={<>
                      <Button ref={stayRef} variant='secondary' onClick={cancel} disabled={loading}>Ở lại kiểm tra</Button>
                      <Button variant='primary' loading={loading} onClick={onConfirm}>{error ? 'Thử lại' : `Sang ${essay}`}</Button>
                  </>}>
        <p>Kiểm tra lại {objective} trước khi sang phần tự luận. Đồng hồ vẫn chạy chung cho cả bài.</p>
        <div className='vt-submit-rows'>
            <div className='vt-submit-row'>
                <div className='vt-submit-line'><span>Đã làm {done}</span><b>{answered} / {total}</b></div>
            </div>
            <ChipRows unanswered={unanswered} flagged={flagged} disabled={loading} labelOf={labelOf} onJump={onJump}/>
        </div>
        {error
            ? <div role='alert' className='vt-submit-warn'><IconAlert size={16}/>{error}</div>
            : <div className='vt-submit-warn'><IconLock size={16}/>Sang {essay} thì không xem lại hay sửa được {objective}.</div>}
    </Modal>;
}

/** Grey line under the submit dialog's rows: blank questions of the locked block (cannot be tapped). */
export function LockedNote({objective, blank, labelOf}: {objective: string; blank: number[]; labelOf: (n: number) => number}) {
    return <div className='vt-submit-row'>
        <p className='locked-note'><IconLock size={14}/>{objective[0].toUpperCase() + objective.slice(1)} đã khoá{blank.length
            ? `: còn ${blank.length} câu bỏ trống (câu ${blank.map(labelOf).join(', ')}).` : '.'}</p>
    </div>;
}
