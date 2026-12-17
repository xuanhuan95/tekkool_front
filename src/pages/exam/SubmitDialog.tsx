import {useRef} from 'react';

import {Button, Modal} from '../../components/ui';
import {IconAlert, IconWarn} from '../../components/ui/icons';
import {ChipRows, LockedNote} from './ModeDialogs';

type SubmitDialogProps = {
    open: boolean;
    answered: number;
    total: number;
    /** Numbers of questions not answered yet. */
    unanswered: number[];
    flagged: number;
    submitting: boolean;
    /** Why the last submit failed (network, unsaved answers, 409...). */
    error?: string | null;
    onJump: (number: number) => void;
    /** Number the student reads for a position (a Phần that restarts at "Câu 1"). */
    labelOf?: (number: number) => number;
    onCancel: () => void;
    onConfirm: () => void;
    /** Exam mode 2027 (SPT-193): same dialog with time left, flagged chips and the locked-block line. */
    mode?: {timeLeft: string | null; flaggedList: number[]; locked: {objective: string; blank: number[]} | null};
};

/**
 * "Nộp bài?" (HS-XacNhanNop): answered count, chips of the questions left (tap = back to that
 * question), flagged count, red "cannot edit after submitting". Focus starts on "Làm tiếp" so a
 * stray Enter never submits.
 */
export default function SubmitDialog({open, answered, total, unanswered, flagged, submitting, error,
                                      onJump, labelOf, onCancel, onConfirm, mode}: SubmitDialogProps) {
    const cancelRef = useRef<HTMLButtonElement>(null);
    const cancel = submitting ? undefined : onCancel;
    return <Modal open={open} onClose={cancel} title='Nộp bài?' initialFocus={cancelRef} className={mode ? 'vt-modal--mode' : undefined}
                  footer={<>
                      <Button ref={cancelRef} variant='secondary' onClick={cancel} disabled={submitting}>Làm tiếp</Button>
                      <Button variant='primary' loading={submitting} onClick={onConfirm}>
                          {error ? 'Nộp lại' : 'Nộp bài'}</Button>
                  </>}>
        <div className='vt-submit-rows'>
            <div className='vt-submit-row'>
                <div className='vt-submit-line'><span>Đã làm</span><b>{answered} / {total}</b></div>
            </div>
            {mode ? <>
                {mode.timeLeft && <div className='vt-submit-row'>
                    <div className='vt-submit-line'><span>Thời gian còn lại</span><b>{mode.timeLeft}</b></div>
                </div>}
                <ChipRows unanswered={unanswered} flagged={mode.flaggedList} disabled={submitting} labelOf={labelOf ?? (n => n)} onJump={onJump}/>
                {mode.locked && <LockedNote objective={mode.locked.objective} blank={mode.locked.blank} labelOf={labelOf ?? (n => n)}/>}
            </> : <>
            {unanswered.length > 0 && <div className='vt-submit-row'>
                <div className='vt-submit-line'><span>Chưa làm</span><b>{unanswered.length} câu</b></div>
                <nav aria-label='Quay lại câu chưa làm' className='vt-submit-chips'>
                    {unanswered.map(n => <button key={n} type='button' className='vt-submit-chip'
                                                 disabled={submitting} onClick={() => onJump(n)}>Câu {labelOf ? labelOf(n) : n} ›</button>)}
                </nav>
                <span className='vt-submit-hint'>Bấm để quay lại đúng câu trong đề</span>
            </div>}
            {flagged > 0 && <div className='vt-submit-row'>
                <div className='vt-submit-line'>
                    <span><span aria-hidden='true' className='vt-submit-flagdot'/>Đánh dấu xem lại</span>
                    <b>{flagged} câu</b>
                </div>
            </div>}
            </>}
        </div>
        {error
            ? <div role='alert' className='vt-submit-warn'><IconAlert size={16}/>{error}</div>
            : <div className='vt-submit-warn'>{mode ? <IconAlert size={16}/> : <IconWarn/>}Sau khi nộp không sửa được bài làm.</div>}
    </Modal>;
}
