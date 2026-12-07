import {forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState} from 'react';

/** Cloudflare Turnstile (SPT-167). No npm package: the script is loaded once, on first use. */
const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
// Cloudflare's published always-pass test key: only used by `vite` dev when no key is configured.
const DEV_SITE_KEY = '1x00000000000000000000AA';

type Api = {
    render: (el: HTMLElement, opts: Record<string, unknown>) => string;
    execute: (id: string) => void;
    reset: (id: string) => void;
    remove: (id: string) => void;
};
declare global { interface Window { turnstile?: Api } }

export function siteKey(): string {
    return (import.meta.env.VITE_TURNSTILE_SITE_KEY || (import.meta.env.DEV ? DEV_SITE_KEY : '')).trim();
}

let loading: Promise<Api> | null = null;
function load(): Promise<Api> {
    if (window.turnstile) return Promise.resolve(window.turnstile);
    loading ??= new Promise<Api>((resolve, reject) => {
        const s = document.createElement('script');
        s.src = SCRIPT_SRC; s.async = true;
        s.onload = () => window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile'));
        s.onerror = () => { loading = null; s.remove(); reject(new Error('turnstile')); };
        document.head.appendChild(s);
    });
    return loading;
}

export type TurnstileHandle = {
    /** A fresh single-use token (runs the check; the box only shows when Cloudflare needs the user). */
    getToken: () => Promise<string>;
    /** Throw the used token away. Call after EVERY start/resend request, even a failed one. */
    reset: () => void;
};

/** Thrown by getToken: `unavailable` = script blocked / offline / no site key, `failed` = the check itself failed. */
export class TurnstileError extends Error {
    constructor(readonly kind: 'unavailable' | 'failed') { super(kind); }
}

/**
 * Managed mode, `interaction-only`: invisible unless Cloudflare asks the user to tick. The box (300×65) sits
 * where this component is rendered (above the send button) and takes no room while hidden.
 */
export const Turnstile = forwardRef<TurnstileHandle>(function Turnstile(_, ref) {
    const box = useRef<HTMLDivElement>(null);
    const widget = useRef<string | null>(null);
    const pending = useRef<{ok: (t: string) => void; fail: (e: TurnstileError) => void} | null>(null);
    const [shown, setShown] = useState(false);

    useEffect(() => {
        const key = siteKey();
        let gone = false;
        if (!key) return;
        load().then(api => {
            if (gone || !box.current) return;
            const settle = (f: (p: NonNullable<typeof pending.current>) => void) => { const p = pending.current; pending.current = null; setShown(false); if (p) f(p); };
            widget.current = api.render(box.current, {
                sitekey: key, appearance: 'interaction-only', execution: 'execute', language: 'vi',
                'before-interactive-callback': () => setShown(true),
                callback: (t: string) => settle(p => p.ok(t)),
                'error-callback': () => settle(p => p.fail(new TurnstileError('failed'))),
                'timeout-callback': () => settle(p => p.fail(new TurnstileError('failed'))),
            });
        }).catch(() => undefined);   // getToken reports it
        return () => {
            gone = true;
            if (widget.current) window.turnstile?.remove(widget.current);
            widget.current = null;
        };
    }, []);

    const reset = useCallback(() => { if (widget.current) window.turnstile?.reset(widget.current); setShown(false); }, []);
    const getToken = useCallback(async () => {
        if (!siteKey()) throw new TurnstileError('unavailable');
        try { await load(); } catch { throw new TurnstileError('unavailable'); }
        // the widget renders in an effect after load(); wait a tick if we got here first
        for (let i = 0; i < 20 && !widget.current; i++) await new Promise(r => setTimeout(r, 50));
        const id = widget.current;
        if (!id || !window.turnstile) throw new TurnstileError('unavailable');
        return new Promise<string>((ok, fail) => { pending.current = {ok, fail}; window.turnstile!.execute(id); });
    }, []);
    useImperativeHandle(ref, () => ({getToken, reset}), [getToken, reset]);

    return <div ref={box} className={'otp-turnstile' + (shown ? ' is-shown' : '')}/>;
});
