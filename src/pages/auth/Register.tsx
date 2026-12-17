import {useRef, useState} from 'react';
import type {FormEvent} from 'react';
import {Link, useNavigate} from 'react-router-dom';

import Api from '../../services/api';
import {useAuthStore} from '../../stores/authStore';
import {Button, EmptyState, PasswordField, TextField, Loading} from '../../components/ui';
import {IconAlert} from '../../components/ui/icons';
import {Turnstile} from '../../components/Turnstile';
import type {TurnstileHandle} from '../../components/Turnstile';
import {useExamSubjectOptions} from '../../queries/student';
import {LoadError} from '../hs/common';
import {SubjectPicker} from '../hs/SubjectPicker';
import {pickStatus} from '../hs/subjects';
import {homeFor, MIN_PASSWORD, validateRegister} from './authLogic';
import type {LoginResult, RegisterErrors, RegisterForm} from './authLogic';
import {OFFLINE_TEXT, clearPending, loadPending, otpIssue, savePending, turnstileField} from './registerOtp';
import type {OtpPending} from './registerOtp';
import RegisterCode, {RegisterBlocked} from './RegisterCode';
import AuthFrame from './AuthFrame';
import GoogleLead from './GoogleLead';
import GoogleSignup from './GoogleSignup';
import type {NeedSignup} from './google';

const EMPTY: RegisterForm = {name: '', email: '', password: '', password2: '', agree: false};

/**
 * HS-DangKy, 3 steps (SPT-167): 1 = account, 2 = choose 3–7 exam subjects and send the code, 3 = type the 6-digit
 * code from the email (BE creates the account only then). Public sign-up is always a student.
 * F5 on step 3 keeps the step: the pending sign-up is on BE, we remember the email (registerOtp.ts).
 */
export default function Register() {
    const navigate = useNavigate();
    const signIn = useAuthStore(s => s.signIn);

    const [form, setForm] = useState<RegisterForm>(EMPTY);
    const [errors, setErrors] = useState<RegisterErrors>({});
    const [err, setErr] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [sending, setSending] = useState(false);
    const [pending, setPending] = useState<OtpPending | null>(loadPending);
    const [blocked, setBlocked] = useState<string | null>(null);
    const [step, setStep] = useState<1 | 2 | 3>(pending ? 3 : 1);
    const [picked, setPicked] = useState<string[]>([]);
    const [google, setGoogle] = useState<{credential: string; who: NeedSignup} | null>(null);
    const subjects = useExamSubjectOptions(step === 2);
    const turnstile = useRef<TurnstileHandle>(null);

    const set = <K extends keyof RegisterForm>(k: K, v: RegisterForm[K]) => {
        setForm(f => ({...f, [k]: v}));
        setErrors(e => ({...e, [k]: undefined}));
        setErr(null);
    };

    const next = (e: FormEvent) => {
        e.preventDefault();
        const v = validateRegister(form);
        setErrors(v);
        if (Object.values(v).some(Boolean)) return;
        setStep(2);
    };

    const submit = async () => {
        if (busy || !pickStatus(picked.length).ok) return;
        setBusy(true); setSending(true);   // spin from the click: the Cloudflare check can take a while
        setErr(null);
        const email = form.email.trim();
        try {
            const check = await turnstileField(() => turnstile.current!.getToken(waiting => setSending(!waiting)));   // box shown: plain button until the person ticks it
            const r = await Api.post<{email: string; expires_in: number; resend_in: number}>('user/register_start',
                {email, password: form.password, name: form.name.trim(), exam_subjects: picked, ...check});
            setPending(savePending(r.email, r.resend_in, r.expires_in));
            setStep(3);
        } catch (ex) {
            const i = otpIssue(ex, email);
            if (i.kind === 'blocked') { setBlocked(i.email); setStep(3); }
            else setErr('text' in i ? (i.text === OFFLINE_TEXT ? 'Không kết nối được. Kiểm tra mạng rồi bấm Gửi mã xác nhận lại.' : i.text) : 'Không gửi được mã. Thử lại sau.');
        } finally {
            turnstile.current?.reset();   // a Turnstile token is single-use, even when the request failed
            setBusy(false); setSending(false);
        }
    };

    // "Đổi email" / "Dùng email khác": back to step 1 with what was typed and the subjects already chosen.
    const backToAccount = (keepEmail: boolean, message: string | null = null) => {
        clearPending();
        setPending(null); setBlocked(null); setErr(message);
        if (!keepEmail) setForm(f => ({...f, email: ''}));
        else if (!form.email) setForm(f => ({...f, email: pending?.email ?? ''}));
        setStep(1);
    };

    const footer = <><span className='vt-muted'>Đã có tài khoản?</span><Link to='/' className='vt-link'>Đăng nhập</Link></>;

    if (google) return <GoogleSignup credential={google.credential} who={google.who}
                                     onBack={() => setGoogle(null)}
                                     onExpired={m => { setGoogle(null); setErr(m); }}/>;

    if (step === 3) {
        return <AuthFrame title='Xác nhận email' step={3} footer={footer}>
            {blocked ? <RegisterBlocked email={blocked} onOther={() => backToAccount(false)}/>
                : pending && <RegisterCode pending={pending} onPending={setPending} onChangeEmail={() => backToAccount(true)}
                                           onBlocked={setBlocked} onRestart={m => backToAccount(true, m)}
                                           onDone={(user: LoginResult) => { signIn(user.token, user); navigate(homeFor(user.group), {replace: true}); }}/>}
        </AuthFrame>;
    }

    if (step === 2) {
        const list = subjects.data ?? [];
        const ok = pickStatus(picked.length).ok;
        return <AuthFrame title='Chọn môn em thi' step={2} wide footer={footer}>
            {err && <div role='alert' className='vt-auth-alert'><IconAlert size={18}/><span>{err}</span></div>}
            {subjects.isPending ? <Loading variant='inline'/>
                : subjects.isError ? <LoadError error={subjects.error} onRetry={() => subjects.refetch()} what='danh sách môn'/>
                : list.length === 0 ? <EmptyState bare title='Chưa có môn thi nào' description='Giáo viên đang soạn đề, bạn quay lại sau nhé.'/>
                : <SubjectPicker subjects={list} selected={picked} onChange={ids => { setPicked(ids); setErr(null); }}>
                    <Turnstile ref={turnstile}/>
                    <div className='ch-bar'>
                        <span className='sp'/>
                        <Button variant='primary' disabled={!ok} loading={sending} loadingText='Đang gửi mã…' onClick={submit}>Gửi mã xác nhận →</Button>
                    </div>
                </SubjectPicker>}
            <div className='rg-acts'>
                {/* an <a href='#'> like the board: .vt-link only styles anchors */}
                <a href='#' className='vt-link rg-back' aria-disabled={busy || undefined}
                   onClick={e => { e.preventDefault(); if (!busy) { setStep(1); setErr(null); } }}>← Quay lại bước 1</a>
            </div>
        </AuthFrame>;
    }

    return <AuthFrame title='Tạo tài khoản' step={1} footer={footer}>
        <form className='vt-auth-form' onSubmit={next} noValidate>
            {err && <div role='alert' className='vt-auth-alert'><IconAlert size={18}/><span>{err}</span></div>}
            <GoogleLead text='signup_with' onError={setErr} onSignup={(credential, who) => setGoogle({credential, who})}/>
            <TextField label='Họ và tên' name='name' autoComplete='name' value={form.name} autoFocus
                       placeholder='Nguyễn Minh Anh' error={errors.name} onChange={e => set('name', e.target.value)}/>
            <TextField label='Email' type='email' name='email' autoComplete='email' value={form.email}
                       placeholder='ban@email.com' error={errors.email} onChange={e => set('email', e.target.value)}/>
            <PasswordField label='Mật khẩu' name='password' autoComplete='new-password' value={form.password}
                           hint={'Ít nhất ' + MIN_PASSWORD + ' ký tự.'} error={errors.password}
                           onChange={e => set('password', e.target.value)}/>
            <PasswordField label='Nhập lại mật khẩu' name='password2' autoComplete='new-password' value={form.password2}
                           error={errors.password2} onChange={e => set('password2', e.target.value)}/>
            <label className='vt-auth-check'>
                <input type='checkbox' name='agree' checked={form.agree} aria-invalid={errors.agree ? true : undefined}
                       onChange={e => set('agree', e.target.checked)}/>
                {/* Mở tab mới để không mất dữ liệu đang nhập; link nằm trong <label> nhưng không đổi ô tick. */}
                <span>Tôi đồng ý với <a className='vt-link' href='/terms' target='_blank' rel='noopener'>điều khoản sử dụng</a> và{' '}
                    <a className='vt-link' href='/privacy' target='_blank' rel='noopener'>chính sách bảo mật</a>.</span>
            </label>
            {errors.agree && <span className='vt-auth-check-err' role='alert'>{errors.agree}</span>}
            <Button type='submit' variant='primary' block>Tiếp tục →</Button>
        </form>
    </AuthFrame>;
}
