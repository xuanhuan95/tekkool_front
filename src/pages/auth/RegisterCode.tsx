import {useEffect, useRef, useState} from 'react';
import type {FormEvent} from 'react';

import Api from '../../services/api';
import {Button} from '../../components/ui';
import {IconAlert, IconOk} from '../../components/ui/icons';
import {Turnstile} from '../../components/Turnstile';
import type {TurnstileHandle} from '../../components/Turnstile';
import {supportContact} from '../legal/supportContact';
import {OFFLINE_TEXT, clearPending, clock, digitsOnly, otpIssue, savePending, turnstileField} from './registerOtp';
import type {OtpPending} from './registerOtp';
import type {LoginResult} from './authLogic';

type Resent = {resend_in: number; expires_in: number};

/**
 * Sign-up step 3/3 "Xác nhận email" (SPT-167): one code box (paste ok), 60 s resend countdown taken from the
 * moment BE allowed it (`pending.resendAt`, survives F5), expiry, and the "blocked" screen.
 */
export default function RegisterCode({pending, onPending, onChangeEmail, onBlocked, onRestart, onDone}: {
    pending: OtpPending;
    onPending: (p: OtpPending) => void;
    onChangeEmail: () => void;
    onBlocked: (email: string) => void;
    /** Pending sign-up is gone on BE (30 min / other session / email taken) → back to step 1 with this message. */
    onRestart: (message: string) => void;
    onDone: (user: LoginResult) => void;
}) {
    const {email} = pending;
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState<'check' | 'resend' | null>(null);
    const [fieldErr, setFieldErr] = useState<string | null>(null);
    const [alertText, setAlertText] = useState<string | null>(null);
    const [resent, setResent] = useState(false);
    const [noResend, setNoResend] = useState(false);   // limit / busy: no "Gửi lại mã" line, like the drawing
    const [expiredByBE, setExpiredByBE] = useState(false);
    const [now, setNow] = useState(Date.now());
    const working = useRef(false);
    const turnstile = useRef<TurnstileHandle>(null);

    useEffect(() => {
        const t = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(t);
    }, []);

    const wait = Math.ceil((pending.resendAt - now) / 1000);
    const expired = expiredByBE || now >= pending.expiresAt;

    const issueOf = (e: unknown, resend: boolean): 'stop' | void => {
        const i = otpIssue(e, email);
        if (i.kind === 'blocked') { clearPending(); onBlocked(i.email); return 'stop'; }
        if (i.kind === 'missing' || i.kind === 'exists') { clearPending(); onRestart(i.text); return 'stop'; }
        if (i.kind === 'wrong') setFieldErr(i.text);
        else if (i.kind === 'expired') { setExpiredByBE(true); setCode(''); }
        else if (i.kind === 'wait') { onPending(savePending(email, i.seconds, Math.max(0, (pending.expiresAt - Date.now()) / 1000))); setNow(Date.now()); }
        else { setNoResend('noResend' in i && !!i.noResend); setAlertText(resend && i.text === OFFLINE_TEXT ? 'Không kết nối được. Kiểm tra mạng rồi thử lại.' : i.text); }
    };

    const verify = async (value: string) => {
        if (working.current) return;
        working.current = true;
        setBusy('check'); setFieldErr(null); setAlertText(null); setResent(false); setNoResend(false);
        try {
            const user = await Api.post<LoginResult>('user/register_verify', {email, code: value});
            clearPending();
            onDone(user);
            return;
        } catch (e) {
            if (issueOf(e, false) === 'stop') return;
        }
        working.current = false;
        setBusy(null);
    };

    const resend = async () => {
        if (working.current) return;
        working.current = true;
        setBusy('resend'); setAlertText(null); setFieldErr(null); setNoResend(false);
        try {
            const check = await turnstileField(() => turnstile.current!.getToken(waiting => setBusy(waiting ? null : 'resend')));   // box shown: plain button until the person ticks it
            const r = await Api.post<Resent>('user/register_resend', check);
            onPending(savePending(email, r.resend_in, r.expires_in));
            setNow(Date.now());
            setCode(''); setExpiredByBE(false); setResent(true);
        } catch (e) {
            if (issueOf(e, true) === 'stop') return;
        } finally {
            turnstile.current?.reset();   // a token is single-use, even when the request failed
        }
        working.current = false;
        setBusy(null);
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (expired) return void resend();
        if (code.length < 6) { setFieldErr('Nhập đủ 6 số trong email.'); return; }
        void verify(code);
    };

    const change = (v: string) => {
        const next = digitsOnly(v);   // no maxLength on the input: the browser would cut " 123456" to 6 chars BEFORE this filter
        if (next === code && v !== next) return;   // a 7th typed digit: nothing new, don't re-verify
        setCode(next); setFieldErr(null); setResent(false);
        if (next.length === 6 && !busy) void verify(next);
    };

    const box = <Turnstile ref={turnstile}/>;
    return <>
        <p className='otp-sent'>Mã 6 số đã gửi tới <b>{email}</b>. Mã có hiệu lực 5 phút.
            <a className='vt-link' href='#' aria-disabled={!!busy || undefined}
               onClick={e => { e.preventDefault(); if (!busy) onChangeEmail(); }}>Đổi email</a></p>
        <form className='vt-auth-form' onSubmit={submit} noValidate>
            {resent && <div role='status' className='vt-auth-alert vt-auth-alert--ok'><IconOk size={18}/><span>Đã gửi mã mới. Mã cũ không dùng được nữa.</span></div>}
            {expired && !alertText && <div role='alert' className='vt-auth-alert'><IconAlert size={18}/><span>Mã đã hết hạn. Bấm "Gửi mã mới" để nhận mã khác.</span></div>}
            {alertText && <div role='alert' className='vt-auth-alert'><IconAlert size={18}/><span>{alertText}</span></div>}
            <div className='vt-field'>
                <label htmlFor='otp' className='vt-field-label'>Mã xác nhận</label>
                <input id='otp' name='code' className='vt-input otp-input' inputMode='numeric' autoComplete='one-time-code'
                       pattern='[0-9]*' placeholder='······' value={code} disabled={expired} autoFocus
                       readOnly={busy === 'check'} aria-invalid={fieldErr ? true : undefined} aria-describedby={fieldErr ? 'otp-err' : undefined}
                       onChange={e => change(e.target.value)}/>
                {fieldErr && <span id='otp-err' className='vt-field-error'>{fieldErr}</span>}
            </div>
            {expired && box}
            <Button type='submit' variant='primary' block loading={!!busy} loadingText={busy === 'resend' ? 'Đang gửi mã…' : 'Đang kiểm tra…'}>
                {expired ? 'Gửi mã mới' : 'Xác nhận →'}</Button>
            {!expired && box}
            {!expired && !noResend && <p className='otp-resend' aria-live='polite'>
                Chưa nhận được? Xem thư mục Spam, hoặc {wait > 0
                    ? <>gửi lại sau <time>{clock(wait)}</time>.</>
                    : <button type='button' onClick={() => void resend()} disabled={!!busy}>Gửi lại mã</button>}
            </p>}
        </form>
    </>;
}

/** "Email bị chặn" (SPT-167): no code box, no resend. Support contacts come from build config, like the Liên hệ page. */
export function RegisterBlocked({email, onOther}: {email: string; onOther: () => void}) {
    const {email: mail, phone} = supportContact();
    return <>
        <p className='otp-sent'>Email <b>{email}</b></p>
        <div role='alert' className='vt-auth-alert'><IconAlert size={18}/>
            <span>Email này đã bị tạm chặn đăng ký. Vui lòng liên hệ hỗ trợ để được mở.</span></div>
        {(mail || phone) && <dl className='otp-support'>
            {mail && <div><dt>Email hỗ trợ</dt><dd><a className='vt-link' href={'mailto:' + mail}>{mail}</a></dd></div>}
            {phone && <div><dt>Điện thoại / Zalo</dt><dd><a className='vt-link' href={'tel:' + phone.replace(/\s/g, '')}>{phone}</a></dd></div>}
        </dl>}
        <p className='otp-resend'><a className='vt-link' href='#' onClick={e => { e.preventDefault(); onOther(); }}>← Dùng email khác</a></p>
    </>;
}
