import {useRef, useState} from 'react';
import type {ReactNode} from 'react';

import {Button, Modal, TextArea, TextField, icons} from '../../components/ui';

export const MAX_TURNS = 50;
export const MAX_NOTE = 200;

/** Outcome of a bulk grant that had at least one failure: replaces the form inside the same dialog. */
export interface GrantResult {
    turns: number;
    granted: number;
    total: number;
    failed: Array<{user_id: string; email: string | null; reason: string}>;
}

/** Whole number 1–50, or null. */
export function parseGrantTurns(text: string): number | null {
    const t = text.trim();
    if (!/^\d+$/.test(t)) return null;
    const n = Number(t);
    return n >= 1 && n <= MAX_TURNS ? n : null;
}

/**
 * "Tặng lượt" dialog (SPT-174), shared by one student (StudentDetail) and many (Users).
 * Render it only while it is open — the typed values start empty every time.
 * Checks on submit, not while typing; typing in a field clears that field's error. While `sending` the
 * fields and Huỷ are locked and Esc / overlay do not close it. `result` swaps the form for the outcome.
 */
export default function GrantTurnsDialog({title, intro, turnsLabel = 'Số lượt', submitLabel = 'Tặng', total, sending, error, result, onSubmit, onClose}: {
    title: string;
    intro: ReactNode;
    turnsLabel?: string;
    submitLabel?: ReactNode;
    /** Bulk only: "Tổng X lượt cho N học sinh." after a valid number. */
    total?: number;
    sending: boolean;
    /** Server / network message, kept above the buttons with the typed values untouched. */
    error?: string | null;
    result?: GrantResult | null;
    onSubmit: (v: {turns: number; note: string}) => void;
    onClose: () => void;
}) {
    const [turnsText, setTurnsText] = useState('');
    const [note, setNote] = useState('');
    const [errs, setErrs] = useState<{turns?: string; note?: string}>({});
    const turnsRef = useRef<HTMLInputElement>(null);
    const noteRef = useRef<HTMLTextAreaElement>(null);

    if (result) {
        return <Modal open onClose={onClose} title='Kết quả tặng lượt'
                      footer={<Button variant='primary' onClick={onClose}>Đóng</Button>}>
            <div className='vt-mg-stack'>
                <p className='vt-grant-intro vt-num'>Đã tặng <b>{result.turns} lượt</b> cho <b>{result.granted}/{result.total}</b> học sinh.</p>
                {result.failed.length > 0 && <div role='alert' className='vt-mg-alert vt-grant-alert'>
                    <icons.IconWarn/>
                    <div>
                        <b>{result.failed.length} học sinh không nhận được</b>
                        <ul className='vt-grant-failed'>
                            {result.failed.map(f => <li key={f.user_id}>{f.email ?? 'ID …' + f.user_id.slice(-6)} · {f.reason}</li>)}
                        </ul>
                    </div>
                </div>}
            </div>
        </Modal>;
    }

    const turns = parseGrantTurns(turnsText);
    const submit = () => {
        const next: typeof errs = {};
        if (turns === null) next.turns = `Số lượt phải là số nguyên từ 1 đến ${MAX_TURNS}.`;
        if (!note.trim()) next.note = 'Nhập ghi chú trước khi tặng.';
        setErrs(next);
        if (next.turns) turnsRef.current?.focus();
        else if (next.note) noteRef.current?.focus();
        else onSubmit({turns: turns!, note: note.trim()});
    };
    const close = sending ? undefined : onClose;

    return <Modal open onClose={close} title={title}
                  footer={<>
                      <Button variant='secondary' onClick={close} disabled={sending}>Huỷ</Button>
                      <Button variant='primary' loading={sending} loadingText='Đang tặng…' onClick={submit}>{submitLabel}</Button>
                  </>}>
        <div className='vt-mg-stack'>
            <p className='vt-grant-intro'>{intro}</p>
            <TextField ref={turnsRef} label={turnsLabel} type='number' inputMode='numeric' min={1} max={MAX_TURNS} className='vt-grant-turns'
                       value={turnsText} disabled={sending} error={errs.turns}
                       hint={<>Từ 1 đến {MAX_TURNS}.{total !== undefined && turns !== null && <> Tổng <b>{turns * total} lượt</b> cho {total} học sinh.</>}</>}
                       onChange={e => { setTurnsText(e.target.value); setErrs(v => ({...v, turns: undefined})); }}/>
            <TextArea ref={noteRef} label='Ghi chú' placeholder='Ví dụ: Tester đợt 1' maxLength={MAX_NOTE}
                      value={note} disabled={sending} error={errs.note} hint={`Bắt buộc, tối đa ${MAX_NOTE} ký tự.`}
                      onChange={e => { setNote(e.target.value); setErrs(v => ({...v, note: undefined})); }}/>
            {error && <div role='alert' className='vt-mg-alert'><icons.IconAlert size={18}/><span>{error}</span></div>}
        </div>
    </Modal>;
}
