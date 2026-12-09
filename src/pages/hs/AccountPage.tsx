import {useEffect, useRef, useState} from 'react';
import type {FormEvent, ReactNode} from 'react';
import {Link, useLocation} from 'react-router-dom';
import {useQueryClient} from '@tanstack/react-query';

import Api from '../../services/api';
import {Avatar, Button, Card, Modal, PasswordField, TextField, TitleChip, notify, Loading} from '../../components/ui';
import {IconChevronRight, IconCrown, IconEdit} from '../../components/ui/icons';
import {useAuthStore} from '../../stores/authStore';
import {useWallet} from '../../queries/wallet';
import {MIN_PASSWORD} from '../auth/authLogic';
import {PROFILE_KEY, useMeProfile, useSubjects, useUpdateExamSubjects} from '../../queries/student';
import type {MeProfile} from '../../types/student';
import {LoadError, PageHead, hsPath, titleHint} from './common';
import {errorText} from '../../lib/format';
import {passwordApiError, validateName, validatePassword} from './account';
import type {PasswordErrors, PasswordForm} from './account';
import {SubjectIcon, SubjectPicker, sjClass} from './SubjectPicker';
import {pickStatus, sortSubjects} from './subjects';

function RenameDialog({open, current, onClose}: {open: boolean; current: string; onClose: () => void}) {
    const qc = useQueryClient();
    const setUser = useAuthStore(s => s.setUser);
    const user = useAuthStore(s => s.user);
    const [name, setName] = useState(current);
    const [err, setErr] = useState<string>();
    const [busy, setBusy] = useState(false);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const v = validateName(name);
        if (v) return setErr(v);
        setBusy(true);
        try {
            const r = await Api.post<{name: string}>('me/update', {name: name.trim()});
            qc.setQueryData<MeProfile>(PROFILE_KEY, p => p && {...p, name: r.name});
            if (user) setUser({...user, name: r.name});   // header avatar + greeting
            qc.invalidateQueries({queryKey: ['ranking']});
            notify.success('Đã đổi tên hiển thị');
            onClose();
        } catch (ex) {
            setErr(errorText(ex, 'Không đổi được tên. Thử lại sau.'));
        } finally {
            setBusy(false);
        }
    };

    return <Modal open={open} onClose={busy ? undefined : onClose} title='Đổi tên hiển thị'
                  footer={<>
                      <Button onClick={onClose} disabled={busy}>Huỷ</Button>
                      <Button variant='primary' type='submit' form='hs-rename' loading={busy}>Lưu</Button>
                  </>}>
        <form id='hs-rename' className='hs-form' onSubmit={submit} noValidate>
            <TextField label='Tên hiển thị' value={name} autoComplete='name' maxLength={60} error={err}
                       hint='Tên này hiện trên bảng xếp hạng.'
                       onChange={e => { setName(e.target.value); setErr(undefined); }}/>
        </form>
    </Modal>;
}

/** "Môn em thi" (SPT-135): chips → edit (combos + tiles, Huỷ / Lưu) · never chosen → one nudge button. */
function ExamSubjectsCard({saved, autoEdit}: {saved: string[]; autoEdit: boolean}) {
    const subjects = useSubjects();
    const save = useUpdateExamSubjects();
    const [editing, setEditing] = useState(autoEdit);
    const [picked, setPicked] = useState<string[] | null>(null); // null = chưa chạm → theo môn đã lưu
    const [err, setErr] = useState<string>();
    const ref = useRef<HTMLElement>(null);
    const list = subjects.data ?? [];
    // ids BE still lists (a subject Admin hid later is simply not shown)
    const mine = sortSubjects(list.filter(x => saved.includes(x.id)));
    const draft = picked ?? mine.map(x => x.id);

    useEffect(() => { if (autoEdit) ref.current?.scrollIntoView?.({block: 'start'}); }, [autoEdit]);
    const open = () => { setPicked(null); setErr(undefined); setEditing(true); };
    const close = () => { setPicked(null); setEditing(false); setErr(undefined); };
    const submit = () => {
        if (save.isPending || !pickStatus(draft.length).ok) return;
        setErr(undefined);
        save.mutate(draft, {
            onSuccess: () => { notify.success('Đã lưu môn em thi'); setEditing(false); },
            onError: ex => setErr(errorText(ex, 'Không lưu được. Thử lại sau.')),
        });
    };

    const head = (action?: ReactNode) => <div className='hs-row'>
        <div className='hs-col2'><h2 className='hs-h2' id='mon-em-thi'>Môn em thi</h2></div>{action}
    </div>;
    let body: ReactNode;
    if (subjects.isPending) body = <>{head()}<Loading variant='inline'/></>;
    else if (subjects.isError) body = <>{head()}<LoadError error={subjects.error} onRetry={() => subjects.refetch()} what='danh sách môn'/></>;
    else if (editing) body = <>
        <div className='hs-col2'><h2 className='hs-h2' id='mon-em-thi'>Môn em thi</h2></div>
        {err && <p role='alert' className='vt-field-error'>{err}</p>}
        <SubjectPicker subjects={list} selected={draft} onChange={ids => { setPicked(ids); setErr(undefined); }} gridClass='mon-edit-grid' eachLabel={false}>
            <div className='ch-bar'>
                <span className='sp'/>
                <a href='#mon-em-thi' className='vt-link' onClick={e => { e.preventDefault(); if (!save.isPending) close(); }}>Huỷ</a>
                <Button variant='primary' disabled={!pickStatus(draft.length).ok} loading={save.isPending} loadingText='Đang lưu…'
                        onClick={submit}>Lưu</Button>
            </div>
        </SubjectPicker>
    </>;
    else if (mine.length === 0) body = <>
        <div className='mon-nudge'><h2 className='hs-h2' id='mon-em-thi'>Môn em thi</h2><b>Chưa chọn môn thi</b></div>
        <span><Button variant='primary' onClick={open}>Chọn môn em thi</Button></span>
    </>;
    else body = <>
        {head(<a href='#mon-em-thi' className='vt-link' onClick={e => { e.preventDefault(); open(); }}>Sửa</a>)}
        <div className='mon-chips'>
            {mine.map(x => <span key={x.id} className={'mon-chip ' + sjClass(x.name)}>
                <SubjectIcon name={x.name} small/>{x.name}
            </span>)}
        </div>
    </>;
    return <section ref={ref} aria-labelledby='mon-em-thi' className='vt-card mon-card'>{body}</section>;
}

const EMPTY_PW: PasswordForm = {old: '', next: '', confirm: ''};

/** `first` = Google-only account setting its first password (SPT-166): no old-password field, BE takes just `new_password`. */
export function PasswordDialog({open, onClose, first}: {open: boolean; onClose: () => void; first?: boolean}) {
    const qc = useQueryClient();
    const [f, setF] = useState<PasswordForm>(EMPTY_PW);
    const [errs, setErrs] = useState<PasswordErrors>({});
    const [err, setErr] = useState<string>();
    const [busy, setBusy] = useState(false);
    const set = (k: keyof PasswordForm, v: string) => {
        setF(x => ({...x, [k]: v}));
        setErrs(x => ({...x, [k]: undefined}));
        setErr(undefined);
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const v = validatePassword(f, !first);
        setErrs(v);
        if (Object.values(v).some(Boolean)) return;
        setBusy(true);
        try {
            await Api.post('me/change_password', first ? {new_password: f.next} : {old_password: f.old, new_password: f.next});
            if (first) qc.invalidateQueries({queryKey: PROFILE_KEY});   // the row turns into "Đổi mật khẩu"
            notify.success(first ? 'Đã đặt mật khẩu' : 'Đã đổi mật khẩu',
                first ? 'Lần sau đăng nhập được cả bằng email và mật khẩu.' : 'Lần sau đăng nhập bằng mật khẩu mới.');
            setF(EMPTY_PW);
            onClose();
        } catch (ex) {
            const m = passwordApiError(ex);
            if (m.field) setErrs({[m.field]: m.message});
            else setErr(m.message);
        } finally {
            setBusy(false);
        }
    };

    return <Modal open={open} onClose={busy ? undefined : onClose} title={first ? 'Đặt mật khẩu' : 'Đổi mật khẩu'}
                  footer={<>
                      <Button onClick={onClose} disabled={busy}>Huỷ</Button>
                      <Button variant='primary' type='submit' form='hs-password' loading={busy}>{first ? 'Đặt mật khẩu' : 'Đổi mật khẩu'}</Button>
                  </>}>
        <form id='hs-password' className='hs-form' onSubmit={submit} noValidate>
            {err && <p role='alert' className='vt-field-error'>{err}</p>}
            {!first && <PasswordField label='Mật khẩu hiện tại' autoComplete='current-password' value={f.old} error={errs.old}
                                      onChange={e => set('old', e.target.value)}/>}
            <PasswordField label='Mật khẩu mới' autoComplete='new-password' value={f.next} error={errs.next}
                           hint={'Ít nhất ' + MIN_PASSWORD + ' ký tự.'} onChange={e => set('next', e.target.value)}/>
            <PasswordField label='Nhập lại mật khẩu mới' autoComplete='new-password' value={f.confirm} error={errs.confirm}
                           onChange={e => set('confirm', e.target.value)}/>
        </form>
    </Modal>;
}

/** HS-TaiKhoan: profile, title, turns, links, rename, change password, sign out (sign-out lives here, not in the header). */
export default function AccountPage() {
    const authUser = useAuthStore(s => s.user);
    const signOut = useAuthStore(s => s.signOut);
    const profile = useMeProfile();
    const wallet = useWallet();
    const [dialog, setDialog] = useState<'rename' | 'password' | null>(null);
    const [leaving, setLeaving] = useState(false);
    const autoEdit = useLocation().hash === '#mon-em-thi';

    const title = profile.data?.title ?? null;
    const next = titleHint(profile.data);
    const name = profile.data?.name || authUser?.name || '';
    const email = profile.data?.email || authUser?.email || '';
    const noPassword = profile.data?.has_password === false;

    return <div className='hs-page'>
        <PageHead title='Tài khoản'/>

        <Card as='section' className='hs-card-pad' aria-label='Thông tin của bạn'>
            <div className='hs-row' style={{justifyContent: 'flex-start', flexWrap: 'nowrap', gap: 14}}>
                <Avatar name={name}/>
                <div className='hs-col2'>
                    <span className='hs-h2' style={{overflowWrap: 'anywhere'}}>{name || 'Học sinh'}</span>
                    <span className='hs-meta' style={{overflowWrap: 'anywhere'}}>{email}</span>
                    {title && <span><TitleChip title={title}/></span>}
                </div>
            </div>
            {next && <div className='hs-row' style={{justifyContent: 'flex-start', flexWrap: 'nowrap', gap: 8}}>
                <IconCrown size={16}/>
                <span className='hs-meta'>{next.hint}.</span>
            </div>}
        </Card>

        <Card as='section' className='hs-card-pad' aria-label='Lượt thi'>
            <div className='hs-row'>
                <div className='hs-col2'>
                    <span className='hs-meta'>Lượt thi còn lại</span>
                    <span className='hs-big vt-num'>{wallet.data ? wallet.data.remaining + ' lượt' : wallet.isError ? '—' : '…'}</span>
                </div>
            </div>
            <nav aria-label='Gói và lịch sử' className='hs-row' style={{justifyContent: 'flex-start', gap: 16}}>
                <Link to={hsPath.packages} className='vt-link'>Gói thi</Link>
                <Link to='/billing' className='vt-link'>Lịch sử mua gói</Link>
                <Link to={hsPath.history} className='vt-link'>Lịch sử làm bài</Link>
            </nav>
        </Card>

        {profile.data && profile.data.group === 'student' && <ExamSubjectsCard saved={profile.data.exam_subjects ?? []} autoEdit={autoEdit}/>}

        <section className='hs-sec' aria-labelledby='hs-settings'>
            <h2 id='hs-settings' className='hs-h2'>Cài đặt</h2>
            {profile.isPending ? <Loading variant='inline'/>
                : profile.isError ? <LoadError error={profile.error} onRetry={() => profile.refetch()} what='cài đặt tài khoản'/>
                : <Card flush className='hs-settings'>
                    <button type='button' className='hs-setting' onClick={() => setDialog('rename')}>
                        <span className='hs-setting-main'><span>Đổi tên hiển thị</span><span className='hs-meta'>{name}</span></span>
                        <IconEdit/>
                    </button>
                    <button type='button' className='hs-setting' onClick={() => setDialog('password')}>
                        <span className='hs-setting-main'>
                            <span>{noPassword ? 'Đặt mật khẩu' : 'Đổi mật khẩu'}</span>
                            {noPassword && <span className='hs-meta'>Để đăng nhập được cả bằng email và mật khẩu</span>}
                        </span>
                        <IconEdit/>
                    </button>
                </Card>}
        </section>

        <section className='hs-sec' aria-labelledby='hs-help'>
            <h2 id='hs-help' className='hs-h2'>Hỗ trợ</h2>
            <Card flush className='hs-settings'>
                {[['/contact', 'Liên hệ hỗ trợ'], ['/terms', 'Điều khoản sử dụng'], ['/privacy', 'Chính sách bảo mật']].map(([to, label]) =>
                    <Link key={to} to={to} className='hs-setting'><span className='hs-setting-main'><span>{label}</span></span><IconChevronRight size={16}/></Link>)}
            </Card>
        </section>

        <Button variant='danger' block loading={leaving} loadingText='Đang đăng xuất…'
                onClick={() => { setLeaving(true); signOut(); }}>Đăng xuất</Button>

        {dialog === 'rename' && <RenameDialog open current={name} onClose={() => setDialog(null)}/>}
        {dialog === 'password' && <PasswordDialog open first={noPassword} onClose={() => setDialog(null)}/>}
    </div>;
}
