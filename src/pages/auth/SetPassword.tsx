import {useCallback, useEffect, useState} from 'react';
import type {FormEvent} from 'react';
import {Link, useNavigate, useSearchParams} from 'react-router-dom';

import Api, {setToken} from '../../services/api';
import {useAuthStore} from '../../stores/authStore';
import {Button, EmptyState, ErrorState, Loading, PasswordField, buttonClass} from '../../components/ui';
import {IconAlert, IconOk} from '../../components/ui/icons';
import {errorText} from '../../lib/format';
import {useExamSubjectOptions, useUpdateExamSubjects} from '../../queries/student';
import type {MeProfile} from '../../types/student';
import {LoadError} from '../hs/common';
import {SubjectPicker} from '../hs/SubjectPicker';
import {pickStatus} from '../hs/subjects';
import {MIN_PASSWORD, homeFor, inviteErrorMessage, isInviteInvalid, validatePasswords} from './authLogic';
import type {LoginResult, RegisterErrors} from './authLogic';
import AuthFrame from './AuthFrame';

const TAGLINE = 'Thi thử SPT – Đánh giá năng lực ĐH Sư phạm Hà Nội';
/** "Đang vào trang chủ…" stays this long before the redirect (design: success artboard). */
export const REDIRECT_MS = 1500;

type Phase =
    | {k: 'checking'}
    | {k: 'form'; email: string}
    | {k: 'expired'}
    | {k: 'retry'; message: string}   // network / rate limit while checking the link: the link itself may still be fine
    | {k: 'subjects'}
    | {k: 'done'};

/**
 * "Đặt mật khẩu" from the invite mail (SPT-183). Public route `/set-password?token=…`.
 * Opening the page calls `user/invite_check`; a dead link shows one screen for every cause. The token goes in the
 * BODY (query `token` is the session token). Another account still signed in is signed out first (without a
 * reload: the link would be lost). Success signs in with the returned token; a student with no exam subjects
 * picks 3–7 first (rule of SPT-135), then lands on the home page.
 */
export default function SetPassword() {
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const invite = params.get('token') || '';
    const signIn = useAuthStore(s => s.signIn);
    const init = useAuthStore(s => s.init);

    const [phase, setPhase] = useState<Phase>({k: 'checking'});
    const [password, setPassword] = useState('');
    const [password2, setPassword2] = useState('');
    const [errors, setErrors] = useState<RegisterErrors>({});
    const [err, setErr] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const check = useCallback(async () => {
        setPhase({k: 'checking'});
        if (!invite) return setPhase({k: 'expired'});
        try {
            // Someone else signed in on this browser: drop that session, take a fresh one, keep the page.
            const me = useAuthStore.getState().user;
            if (me && me.group !== 'visitor') {
                try { await Api.get('session/logout'); } catch (e) { /* already gone on BE: same result */ }
                setToken(null);
                await init();
            }
            const r = await Api.post<{email: string}>('user/invite_check', {invite_token: invite});
            setPhase({k: 'form', email: r.email});
        } catch (e) {
            setPhase(isInviteInvalid(e) ? {k: 'expired'} : {k: 'retry', message: inviteErrorMessage(e)});
        }
    }, [invite, init]);

    useEffect(() => { check(); }, [check]);

    // After the last step: the home of the role.
    const home = useCallback(() => navigate(homeFor(useAuthStore.getState().user?.group), {replace: true}), [navigate]);
    useEffect(() => {
        if (phase.k !== 'done') return;
        const t = window.setTimeout(home, REDIRECT_MS);
        return () => window.clearTimeout(t);
    }, [phase.k, home]);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (busy) return;
        const v = validatePasswords(password, password2);
        setErrors(v);
        if (v.password || v.password2) return;
        setBusy(true);
        setErr(null);
        try {
            const user = await Api.post<LoginResult>('user/invite_set_password', {invite_token: invite, password});
            signIn(user.token, user);
            // No exam subjects yet (Admin added the student): choose them before the home page.
            let needSubjects = false;
            if (user.group === 'student') {
                try { needSubjects = !((await Api.get<MeProfile>('me/profile')).exam_subjects?.length); } catch (ex) { /* home page copes */ }
            }
            setPhase({k: needSubjects ? 'subjects' : 'done'});
        } catch (ex) {
            if (isInviteInvalid(ex)) setPhase({k: 'expired'});
            else { setErr(inviteErrorMessage(ex)); setBusy(false); }
        }
    };

    const signInLink = <><span className='vt-muted'>Đã đặt mật khẩu rồi?</span><Link to='/' className='vt-link'>Đăng nhập</Link></>;

    if (phase.k === 'subjects') return <InviteSubjects onDone={() => setPhase({k: 'done'})}/>;

    if (phase.k === 'done') {
        return <AuthFrame noLegal tagline={TAGLINE} title={<span className='vt-auth-done'><IconOk size={28}/>Đã đặt mật khẩu</span>}>
            <p role='status'>Bạn đã đăng nhập. Đang vào trang chủ…</p>
            <Button variant='primary' block onClick={home}>Vào trang chủ</Button>
        </AuthFrame>;
    }

    if (phase.k === 'expired') {
        return <AuthFrame noLegal tagline={TAGLINE} title='Link đã hết hạn'>
            <p>Link đặt mật khẩu đã hết hạn hoặc đã được dùng. Nhờ quản trị viên gửi lại mail mời cho bạn.</p>
            <p className='vt-muted' style={{fontSize: 14}}>Email là Gmail? Bạn vẫn vào được bằng “Đăng nhập bằng Google”.</p>
            <Link to='/' className={buttonClass({variant: 'primary', block: true})}>Đến trang đăng nhập</Link>
        </AuthFrame>;
    }

    if (phase.k !== 'form') {
        return <AuthFrame noLegal tagline={TAGLINE} title='Đặt mật khẩu'>
            {phase.k === 'checking' ? <Loading variant='inline'/>
                : <ErrorState title='Chưa mở được link' description={phase.message} onRetry={check}/>}
        </AuthFrame>;
    }

    return <AuthFrame noLegal tagline={TAGLINE} title='Đặt mật khẩu' lead={<>Cho tài khoản <b>{phase.email}</b></>} footer={signInLink}>
        <form className='vt-auth-form' onSubmit={submit} noValidate>
            {err && <div role='alert' className='vt-auth-alert'><IconAlert size={18}/><span>{err}</span></div>}
            <PasswordField label='Mật khẩu mới' name='password' autoComplete='new-password' value={password} autoFocus
                           hint={'Ít nhất ' + MIN_PASSWORD + ' ký tự.'} error={errors.password}
                           onChange={e => { setPassword(e.target.value); setErrors(v => ({...v, password: undefined})); setErr(null); }}/>
            <PasswordField label='Nhập lại mật khẩu' name='password2' autoComplete='new-password' value={password2}
                           error={errors.password2}
                           onChange={e => { setPassword2(e.target.value); setErrors(v => ({...v, password2: undefined})); setErr(null); }}/>
            <Button type='submit' variant='primary' block loading={busy} loadingText='Đang đặt mật khẩu…'>Đặt mật khẩu</Button>
        </form>
    </AuthFrame>;
}

/** Step "Chọn môn em thi" after the password: the same picker as sign-up step 2, saved with `me/update_exam_subjects`. */
function InviteSubjects({onDone}: {onDone: () => void}) {
    const subjects = useExamSubjectOptions(true);
    const save = useUpdateExamSubjects();
    const [picked, setPicked] = useState<string[]>([]);
    const list = subjects.data ?? [];

    return <AuthFrame title='Chọn môn em thi' stepLabel='Đã đặt mật khẩu' wide>
        {save.error && <div role='alert' className='vt-auth-alert'><IconAlert size={18}/>
            <span>{errorText(save.error, 'Không lưu được. Thử lại sau.')}</span></div>}
        {subjects.isPending ? <Loading variant='inline'/>
            : subjects.isError ? <LoadError error={subjects.error} onRetry={() => subjects.refetch()} what='danh sách môn'/>
            : list.length === 0 ? <EmptyState bare title='Chưa có môn thi nào' description='Giáo viên đang soạn đề, bạn quay lại sau nhé.'/>
            : <SubjectPicker subjects={list} selected={picked} onChange={ids => { setPicked(ids); save.reset(); }}>
                <div className='ch-bar'>
                    <span className='sp'/>
                    <Button variant='primary' disabled={!pickStatus(picked.length).ok} loading={save.isPending} loadingText='Đang lưu…'
                            onClick={() => save.mutate(picked, {onSuccess: onDone})}>Vào trang chủ →</Button>
                </div>
            </SubjectPicker>}
    </AuthFrame>;
}
