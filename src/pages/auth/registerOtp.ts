import {TurnstileError} from '../../components/Turnstile';

/** What the sign-up-by-email-code screens show for one API failure (SPT-167). Branch on BE `reason`, show BE `error`. */
export type OtpIssue =
    | {kind: 'wrong'; text: string}                  // red under the code box
    | {kind: 'blocked'; email: string}               // → "blocked" screen
    | {kind: 'expired' | 'missing' | 'exists'; text: string}
    | {kind: 'wait'; seconds: number}                // resend too early: just restart the countdown
    | {kind: 'alert'; text: string; noResend?: boolean};   // red box: limit, busy (noResend), turnstile, offline, anything else

type Err = {code?: number; reason?: string; error?: string; attempts_left?: number; retry_after?: number; email?: string};

export const OFFLINE_TEXT = 'Không kết nối được. Kiểm tra mạng rồi bấm Xác nhận lại.';
export const EXPIRED_TEXT = 'Mã đã hết hạn. Bấm "Gửi mã mới" để nhận mã khác.';
export const LIMIT_TEXT = 'Bạn đã yêu cầu quá nhiều mã. Hãy thử gửi lại sau ít phút. Mã đã gửi trước đó vẫn dùng được nếu còn hạn.';

/**
 * SPT-194: the Turnstile part of a start/resend body. No token in time (script blocked, slow network) is not an
 * error: send `turnstile_unavailable` and BE applies its own small daily limit. `failed` still throws.
 */
export async function turnstileField(get: () => Promise<string>): Promise<{turnstile_token: string} | {turnstile_unavailable: true}> {
    try { return {turnstile_token: await get()}; } catch (e) {
        if (e instanceof TurnstileError && e.kind === 'unavailable') return {turnstile_unavailable: true};
        throw e;
    }
}

export function otpIssue(e: unknown, fallbackEmail = ''): OtpIssue {
    if (e instanceof TurnstileError) {
        return {kind: 'alert', text: e.kind === 'unavailable'
            ? 'Không kết nối được dịch vụ xác minh. Vui lòng thử lại sau ít phút.'
            : 'Xác minh không thành công, vui lòng thử lại.'};
    }
    const o = (e ?? {}) as Err;
    if (typeof o.code !== 'number') return {kind: 'alert', text: OFFLINE_TEXT};
    const text = typeof o.error === 'string' && o.error ? o.error : 'Không xử lý được. Thử lại sau.';
    switch (o.reason) {
        case 'register_blocked': return {kind: 'blocked', email: o.email || fallbackEmail};
        case 'otp_wrong': {
            const n = Number(o.attempts_left);
            return {kind: 'wrong', text: n === 1
                ? 'Mã chưa đúng. Còn 1 lần thử. Sai thêm lần nữa, email này sẽ bị chặn đăng ký.'
                : 'Mã chưa đúng.' + (n > 1 ? ` Còn ${n} lần thử.` : '')};
        }
        case 'otp_expired': return {kind: 'expired', text: EXPIRED_TEXT};
        case 'otp_missing': return {kind: 'missing', text};
        case 'otp_wait': return {kind: 'wait', seconds: Math.max(1, Math.ceil(Number(o.retry_after) || 60))};
        case 'otp_limit': return {kind: 'alert', text: LIMIT_TEXT, noResend: true};
        case 'otp_unverified_limit': return {kind: 'alert', text, noResend: true};   // BE text already points to "Đăng ký bằng Google"
        case 'otp_busy': return {kind: 'alert', text, noResend: true};
        default: break;   // turnstile_*: BE text is already the sentence we want
    }
    if (/exists/i.test(text)) return {kind: 'exists', text: 'Email này đã có tài khoản. Đăng nhập hoặc dùng email khác.'};
    return {kind: 'alert', text};
}

/** 42 → "0:42". */
export function clock(sec: number): string {
    const s = Math.max(0, Math.ceil(sec));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

/** Pasting "482 915" or "482-915" keeps only the digits; at most 6. */
export const digitsOnly = (v: string) => v.replace(/\D/g, '').slice(0, 6);

/**
 * Step 3 survives F5: the pending sign-up lives on the server, tied to the anonymous session token (already in
 * localStorage). We only remember the email (to show it and to send it to `register_verify`) and the moment
 * resend opens/the code expires. Never the password. Per tab, gone when the tab closes.
 */
const KEY = 'registerOtp';
export type OtpPending = {email: string; resendAt: number; expiresAt: number};

export function savePending(email: string, resendIn: number, expiresIn: number, now = Date.now()): OtpPending {
    const p = {email, resendAt: now + resendIn * 1000, expiresAt: now + expiresIn * 1000};
    try { window.sessionStorage.setItem(KEY, JSON.stringify(p)); } catch { /* private mode: F5 just starts over */ }
    return p;
}

export function loadPending(now = Date.now()): OtpPending | null {
    try {
        const p = JSON.parse(window.sessionStorage.getItem(KEY) || 'null') as OtpPending | null;
        // BE keeps the pending sign-up 30 minutes
        if (p && typeof p.email === 'string' && now - (p.expiresAt - 300_000) < 30 * 60_000) return p;
    } catch { /* corrupt → ignore */ }
    clearPending();
    return null;
}

export function clearPending(): void {
    try { window.sessionStorage.removeItem(KEY); } catch { /* ignore */ }
}
