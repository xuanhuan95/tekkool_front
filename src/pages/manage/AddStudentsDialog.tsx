import {useRef, useState} from 'react';
import type {ReactNode} from 'react';

import {Badge, Button, Modal, TextArea, icons, notify} from '../../components/ui';
import {useAddStudents, useAddStudentsPreview} from '../../queries/manage';
import type {AddStudentsPreview, AddStudentsResult} from '../../queries/manage';
import {errorText} from '../../lib/format';
import {ROLE_LABEL} from './shared';

/** Emails per "Thêm học sinh" (BE refuses more, too). */
export const MAX_ADD = 100;

/**
 * Pasted text → unique lowercase emails (split on newline, space, tab, comma, semicolon) and how many repeats were merged.
 * Only for counting and the 100 limit: BE re-splits and re-checks everything.
 */
export function splitEmails(text: string): {emails: string[]; merged: number} {
    const all = text.split(/[\s,;]+/).map(s => s.trim().toLowerCase()).filter(Boolean);
    const emails = [...new Set(all)];
    return {emails, merged: all.length - emails.length};
}

/** BE reasons are wordier than the artboard's ("Đã có tài khoản học sinh", "Email không hợp lệ"): shorten them. */
const reasonText = (r: string) => r.startsWith('Đã có tài khoản') ? 'Đã có tài khoản' : r === 'Email không hợp lệ' ? 'Email sai' : r;

const List = ({children}: {children: ReactNode}) => <ul className='vt-mg-stack vt-add-list'>{children}</ul>;
const Row = ({email, note}: {email: string; note: string}) => <li className='vt-mg-row'><span>{email}<small>{note}</small></span></li>;

function Group({id, title, tone, count, skip, children}: {id: string; title: string; tone: 'ok' | 'sun' | 'err'; count: number; skip?: boolean; children: ReactNode}) {
    if (!count) return null;   // an empty group is hidden altogether
    return <section aria-labelledby={id} className='vt-mg-stack vt-add-group'>
        <div className='vt-mg-row vt-add-head'><h3 id={id} className='vt-mg-section-title'>{title}</h3>
            <Badge tone={tone} className='vt-num'>{count} email{skip && ' · bỏ qua'}</Badge></div>
        <List>{children}</List>
    </section>;
}

/** "Thêm học sinh" (SPT-183): one dialog, three steps — paste → preview in 3 groups → result. Render it only while open. */
export default function AddStudentsDialog({onClose}: {onClose: () => void}) {
    const [text, setText] = useState('');
    const [err, setErr] = useState<string | null>(null);
    const [preview, setPreview] = useState<AddStudentsPreview | null>(null);
    const [result, setResult] = useState<AddStudentsResult | null>(null);
    const previewing = useAddStudentsPreview();
    const adding = useAddStudents();
    const submitting = useRef(false);

    const {emails, merged} = splitEmails(text);
    const over = emails.length - MAX_ADD;
    const error = err ?? (over > 0 ? `Có ${emails.length} email, mỗi lần thêm tối đa ${MAX_ADD}. Bớt ${over} email rồi xem trước.` : undefined);

    const runPreview = () => {
        if (over > 0) return;   // aria-disabled: the error under the box already says why
        if (!emails.length) return setErr('Dán ít nhất một email.');
        previewing.mutate(text, {onSuccess: setPreview});
    };

    if (result) {
        const sent = result.created.length, failed = result.mail_failed.length;
        return <Modal open onClose={onClose} size='md' title='Kết quả thêm học sinh' footer={<Button variant='primary' onClick={onClose}>Đóng</Button>}>
            <div className='vt-mg-stack'>
                <p className='vt-add-sum vt-num'>Đã thêm <b>{sent + failed} học sinh</b>. Mail mời đã gửi cho <b>{sent} em</b>.</p>
                {failed > 0 && <div role='alert' className='vt-mg-alert vt-grant-alert'>
                    <icons.IconWarn/>
                    <div className='vt-add-alert'>
                        <b className='vt-num'>{failed} em chưa nhận được mail</b>
                        <ul>{result.mail_failed.map(f => <li key={f.user_id}>{f.email}</li>)}</ul>
                        <span>Tài khoản đã tạo. Mở chi tiết học sinh để gửi lại mail mời.</span>
                    </div>
                </div>}
                {result.skipped.length > 0 && <section aria-labelledby='add-skip' className='vt-mg-stack vt-add-group'>
                    <h3 id='add-skip' className='vt-mg-section-title vt-num'>Bỏ qua {result.skipped.length} email</h3>
                    <List>{result.skipped.map(s => <Row key={s.email} email={s.email} note={reasonText(s.reason)}/>)}</List>
                </section>}
            </div>
        </Modal>;
    }

    if (preview) {
        const n = preview.new.length, skipped = preview.existing.length + preview.invalid.length;
        const submit = () => {
            if (submitting.current) return;   // a second click in the same tick comes before `isPending` re-renders
            submitting.current = true;
            adding.mutate(text, {onSuccess: r => {
                if (r.mail_failed.length || !r.created.length) return setResult(r);
                onClose();   // all mails sent: the corner notice is enough, the admin has seen the skipped list in the preview
                notify.success(`Đã thêm ${r.created.length} học sinh`,
                    `Mail mời đã gửi cho ${r.created.length} em.` + (r.skipped.length ? ` Bỏ qua ${r.skipped.length} email.` : ''));
            }, onSettled: () => { submitting.current = false; }});
        };
        const close = adding.isPending ? undefined : onClose;
        return <Modal open onClose={close} size='md' title='Thêm học sinh'
                      footer={<>
                          <Button variant='secondary' disabled={adding.isPending} onClick={() => { adding.reset(); setPreview(null); }}>Sửa danh sách</Button>
                          <Button variant='primary' loading={adding.isPending} loadingText='Đang thêm…' aria-disabled={!n || undefined}
                                  aria-describedby={n ? undefined : 'add-none'} onClick={n ? submit : undefined}>Thêm {n} học sinh</Button>
                      </>}>
            <div className='vt-mg-stack'>
                <p className='vt-add-sum vt-num'>{n + skipped} email: <b>{n} sẽ thêm</b>, {skipped} bỏ qua.{merged > 0 && ` Đã gộp ${merged} email lặp.`}</p>
                <Group id='g-new' title='Sẽ thêm' tone='ok' count={n}>
                    {/* BE gives the part before @ when no name was pasted: show it as the name (Q7) */}
                    {preview.new.map(u => <Row key={u.email} email={u.email} note={u.name || u.email.split('@')[0]}/>)}
                </Group>
                <Group id='g-exist' title='Đã có tài khoản' tone='sun' count={preview.existing.length} skip>
                    {preview.existing.map(u => <Row key={u.email} email={u.email} note={'Tài khoản ' + (ROLE_LABEL[u.role] ?? '').toLowerCase()}/>)}
                </Group>
                <Group id='g-bad' title='Email sai hoặc bị chặn' tone='err' count={preview.invalid.length} skip>
                    {preview.invalid.map(u => <Row key={u.email} email={u.email} note={reasonText(u.reason)}/>)}
                </Group>
                {!n && <span id='add-none' className='vt-field-error'>Không có email mới để thêm.</span>}
                {adding.error && <div role='alert' className='vt-mg-alert'><icons.IconAlert size={18}/>
                    <span>{errorText(adding.error, 'Không thêm được. Thử lại sau.')}</span></div>}
            </div>
        </Modal>;
    }

    const close = previewing.isPending ? undefined : onClose;
    return <Modal open onClose={close} size='md' title='Thêm học sinh'
                  footer={<>
                      <Button variant='secondary' onClick={close} disabled={previewing.isPending}>Huỷ</Button>
                      <Button variant='primary' loading={previewing.isPending} loadingText='Đang kiểm tra…' aria-disabled={over > 0 || undefined}
                              aria-describedby={over > 0 ? 'add-text-err' : undefined} onClick={runPreview}>Xem trước</Button>
                  </>}>
        <div className='vt-mg-stack'>
            <p className='vt-add-sum'>Mỗi em nhận một mail để tự đặt mật khẩu. Thêm học sinh không kèm lượt thi.</p>
            <TextArea id='add-text' label='Email học sinh' rows={9} placeholder={'an.nguyen@gmail.com\nbinh.tran@gmail.com\n…'}
                      value={text} disabled={previewing.isPending} error={error} className={over > 0 ? 'vt-num' : undefined}
                      hint={`Mỗi dòng một email, tối đa ${MAX_ADD}.`}
                      onChange={e => { setText(e.target.value); setErr(null); }}/>
            {previewing.error && <div role='alert' className='vt-mg-alert'><icons.IconAlert size={18}/>
                <span>{errorText(previewing.error, 'Không xem trước được. Thử lại sau.')}</span></div>}
        </div>
    </Modal>;
}
