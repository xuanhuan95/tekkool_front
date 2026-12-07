import Api from '../../services/api';
import type {LoginResult} from './authLogic';
import {LOCKED_MESSAGE} from './authLogic';

/** Google Identity Services (SPT-166). Loaded from Google on demand: no npm package, no key in the repo. */
const GIS_SRC = 'https://accounts.google.com/gsi/client';

export type GisButtonOptions = {
    type: 'standard'; theme: 'outline'; size: 'large'; shape: 'rectangular'; logo_alignment: 'left';
    text: 'continue_with' | 'signup_with'; locale: 'vi'; width: number;
};
export type Gis = {accounts: {id: {
    initialize: (cfg: {client_id: string; callback: (r: {credential?: string}) => void; ux_mode?: 'popup'}) => void;
    renderButton: (el: HTMLElement, opts: GisButtonOptions) => void;
}}};

/** Empty = Google sign-in is off: the button and the "hoặc" rule are not rendered at all. */
export const googleClientId = (): string => import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

let loading: Promise<Gis> | null = null;

export function loadGis(): Promise<Gis> {
    const have = (window as unknown as {google?: Gis}).google;
    if (have?.accounts?.id) return Promise.resolve(have);
    if (!loading) {
        loading = new Promise<Gis>((resolve, reject) => {
            const s = document.createElement('script');
            s.src = GIS_SRC;
            s.async = true;
            s.onload = () => {
                const g = (window as unknown as {google?: Gis}).google;
                g?.accounts?.id ? resolve(g) : reject(new Error('gis'));
            };
            s.onerror = () => { s.remove(); reject(new Error('gis')); };
            document.head.appendChild(s);
        });
        loading.catch(() => { loading = null; });   // let the next click try again
    }
    return loading;
}

export type GoogleKind = 'unverified' | 'locked' | 'not_allowed' | 'invalid' | 'offline';

export const GOOGLE_MESSAGES: Record<GoogleKind, string> = {
    unverified: 'Tài khoản Google này chưa xác minh email, nên chưa dùng để đăng nhập được. Hãy xác minh email trong tài khoản Google, hoặc đăng ký bằng email và mật khẩu.',
    locked: LOCKED_MESSAGE,
    // PM: staff e-mail gets the generic frame, never says the role.
    not_allowed: 'Không đăng nhập được bằng Google. Hãy đăng nhập bằng email và mật khẩu.',
    invalid: 'Phiên đăng nhập Google đã hết hạn. Bấm lại nút Google để thử lại.',
    offline: 'Không kết nối được. Kiểm tra mạng rồi bấm lại nút Google.',
};

export const GOOGLE_CANCELLED = 'Bạn đã đóng cửa sổ Google. Bấm lại nút để thử lần nữa, hoặc đăng nhập bằng email.';

/** BE `reason` (session/google) → screen state. Unknown error: BE text if it has one, else the offline frame. */
export function googleError(e: unknown): {kind: GoogleKind | null; message: string} {
    const o = (e as {code?: unknown; reason?: unknown; error?: unknown} | null) || {};
    switch (o.reason) {
        case 'google_unverified': return {kind: 'unverified', message: GOOGLE_MESSAGES.unverified};
        case 'locked': return {kind: 'locked', message: GOOGLE_MESSAGES.locked};
        case 'google_not_allowed': return {kind: 'not_allowed', message: GOOGLE_MESSAGES.not_allowed};
        case 'google_invalid': return {kind: 'invalid', message: GOOGLE_MESSAGES.invalid};
        case 'google_unavailable':
        case 'google_disabled': return {kind: 'offline', message: GOOGLE_MESSAGES.offline};
    }
    if (typeof o.code !== 'number') return {kind: 'offline', message: GOOGLE_MESSAGES.offline};
    return {kind: null, message: typeof o.error === 'string' && o.error ? o.error : 'Không đăng nhập được. Thử lại sau.'};
}

export type NeedSignup = {need_signup: true; name: string; email: string};
export type GoogleResult = LoginResult | NeedSignup;
export const needsSignup = (r: GoogleResult): r is NeedSignup => (r as NeedSignup).need_signup === true;

/**
 * session/google. Step 1 = `{credential}`; step 2 re-sends the SAME credential with `exam_subjects` + `agree`.
 * A 400 with no `reason` is a dead anonymous token (like the password login): renew the session once and retry.
 */
export async function googleSession(
    credential: string,
    renewSession: () => Promise<void>,
    signup?: {exam_subjects: string[]},
): Promise<GoogleResult> {
    const body = signup ? {credential, exam_subjects: signup.exam_subjects, agree: true} : {credential};
    try {
        return await Api.post<GoogleResult>('session/google', body);
    } catch (e) {
        const o = e as {code?: unknown; reason?: unknown};
        if (o?.code !== 400 || o.reason) throw e;
        await renewSession();
        return Api.post<GoogleResult>('session/google', body);
    }
}
