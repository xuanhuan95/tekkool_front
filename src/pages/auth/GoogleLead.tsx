import {useEffect, useRef, useState} from 'react';
import {useNavigate} from 'react-router-dom';

import {useAuthStore} from '../../stores/authStore';
import {homeFor} from './authLogic';
import {GOOGLE_CANCELLED, GOOGLE_MESSAGES, googleClientId, googleError, googleSession, loadGis, needsSignup} from './google';
import type {NeedSignup} from './google';
import {detectInApp} from './inApp';
import InAppNotice from './InAppNotice';

export const G_LOGO = <svg width='18' height='18' viewBox='0 0 48 48' aria-hidden='true' focusable='false'>
    <path fill='#EA4335' d='M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z'/>
    <path fill='#4285F4' d='M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z'/>
    <path fill='#FBBC05' d='M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z'/>
    <path fill='#34A853' d='M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z'/>
</svg>;

type Props = {
    text: 'continue_with' | 'signup_with';
    /** Message for the alert frame at the top of the form; null clears it. */
    onError: (message: string | null) => void;
    /** Email has no account yet: show the first-time screen. */
    onSignup: (credential: string, who: NeedSignup) => void;
};

/**
 * The Google sign-in block of Login / Register step 1 (SPT-166): button drawn by Google (GIS `renderButton`),
 * the grey note after a closed popup, and the "hoặc" rule. Renders nothing without VITE_GOOGLE_CLIENT_ID,
 * so the screens stay as they were. Inside a phone's Zalo/Facebook/Instagram browser: InAppNotice (SPT-189).
 */
export default function GoogleLead(props: Props) {
    if (!googleClientId()) return null;
    // SPT-189: Zalo / Facebook / Instagram on a phone: Google would fail, so send the visitor to the real browser.
    const inApp = detectInApp(navigator.userAgent);
    return inApp ? <>
        <InAppNotice inApp={inApp} text={props.text}/>
        <div className='vt-gbtn-box off' aria-disabled='true'>
            <button type='button' className='vt-gbtn' tabIndex={-1}>{G_LOGO}
                <span>{props.text === 'signup_with' ? 'Đăng ký bằng Google' : 'Tiếp tục với Google'}</span></button>
        </div>
        <div className='vt-auth-or' role='separator'>hoặc</div>
    </> : <Lead {...props}/>;
}

function Lead({text, onError, onSignup}: Props) {
    const navigate = useNavigate();
    const signIn = useAuthStore(s => s.signIn);
    const init = useAuthStore(s => s.init);
    const box = useRef<HTMLDivElement>(null);
    const got = useRef(false);
    const over = useRef(false);   // pointer is on the Google button (mouse); touch screens have no hover
    const [note, setNote] = useState(false);
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);   // script blocked / offline: plain retry button instead
    const [width, setWidth] = useState(0);

    const onCredential = async (credential: string) => {
        got.current = true;
        setNote(false);
        onError(null);
        setBusy(true);
        try {
            const r = await googleSession(credential, init);
            if (needsSignup(r)) return onSignup(credential, r);
            signIn(r.token, r);   // BE rotated the token; the home screen decides what the role sees
            navigate(homeFor(r.group), {replace: true});
        } catch (e) {
            onError(googleError(e).message);
        } finally {
            setBusy(false);
        }
    };
    // GIS keeps the callback given at initialize(): always call the newest closure.
    const cb = useRef(onCredential);
    cb.current = onCredential;

    useEffect(() => {
        const measure = () => { if (box.current) setWidth(Math.max(200, Math.min(400, Math.floor(box.current.clientWidth)))); };
        measure();
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
    }, []);

    useEffect(() => {
        const el = box.current;
        if (!el || !width || failed) return;
        let dead = false;
        loadGis().then(gis => {
            if (dead) return;
            gis.accounts.id.initialize({client_id: googleClientId(), ux_mode: 'popup', callback: r => { if (r.credential) cb.current(r.credential); }});
            el.innerHTML = '';
            gis.accounts.id.renderButton(el, {type: 'standard', theme: 'outline', size: 'large', shape: 'rectangular',
                logo_alignment: 'left', text, locale: 'vi', width});
        }).catch(() => { if (!dead) { setFailed(true); onError(GOOGLE_MESSAGES.offline); } });
        return () => { dead = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [width, failed, text]);

    // The GIS popup gives no "closed" event. Clicking the button iframe blurs our window; if the window gets
    // focus back and no credential followed, the popup was closed.
    useEffect(() => {
        let started = false;
        let timer: number | undefined;
        const onBlur = () => {
            // A blur from switching tabs/windows must not count: only a press on the button does.
            const pressed = over.current || !!window.matchMedia?.('(hover: none)').matches;
            if (!pressed || !box.current?.contains(document.activeElement)) return;
            started = true;
            got.current = false;
            setNote(false);
            onError(null);
        };
        const onFocus = () => {
            if (!started) return;
            started = false;
            window.clearTimeout(timer);
            timer = window.setTimeout(() => { if (!got.current) setNote(true); }, 1200);
        };
        window.addEventListener('blur', onBlur);
        window.addEventListener('focus', onFocus);
        return () => { window.removeEventListener('blur', onBlur); window.removeEventListener('focus', onFocus); window.clearTimeout(timer); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return <>
        {failed
            ? <button type='button' className='vt-gbtn' onClick={() => { setFailed(false); onError(null); }}>{G_LOGO}
                <span>{text === 'signup_with' ? 'Đăng ký bằng Google' : 'Tiếp tục với Google'}</span></button>
            : <div ref={box} className={'vt-gbtn-box' + (busy ? ' busy' : '')} aria-busy={busy || undefined}
                   onMouseEnter={() => { over.current = true; }} onMouseLeave={() => { over.current = false; }}/>}
        {note && <p className='vt-auth-note' role='status'>{GOOGLE_CANCELLED}</p>}
        <div className='vt-auth-or' role='separator'>hoặc</div>
    </>;
}
