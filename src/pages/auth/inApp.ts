/**
 * SPT-189: Google refuses to sign in inside the in-app browser of Zalo / Facebook / Instagram (request status 0).
 * On a phone we send the visitor to the real browser: iPhone → Safari (`x-safari-https:`), Android → Chrome (`intent:`).
 * No library: a few lines on the user agent.
 */
export type InApp = {app: 'Zalo' | 'Facebook' | 'Instagram'; os: 'ios' | 'android'};

/** Not an in-app browser, or not a phone (Zalo on a computer opens links in the default browser): null. */
export function detectInApp(ua: string): InApp | null {
    const os = /Android/i.test(ua) ? 'android' : /iPhone|iPod|iPad/i.test(ua) ? 'ios' : null;
    if (!os) return null;
    const app = /Zalo/i.test(ua) ? 'Zalo' : /FBAN|FBAV/.test(ua) ? 'Facebook' : /Instagram/i.test(ua) ? 'Instagram' : null;
    return app ? {app, os} : null;
}

export const browserName = (os: InApp['os']) => os === 'ios' ? 'Safari' : 'Chrome';

type Where = Pick<Location, 'host' | 'pathname' | 'search' | 'href'>;

/** Links that leave the in-app browser, keeping the current path and query (e.g. `/register?ref=…`). */
export function outsideLink(os: InApp['os'], at: Where): string {
    const rest = at.host + at.pathname + at.search;
    return os === 'ios'
        ? 'x-safari-https://' + rest
        : 'intent://' + rest + '#Intent;scheme=https;package=com.android.chrome;end';
}
/** iPhone second try when the first link left the visitor on the page. */
export const safariTabLink = (at: Where) => 'com-apple-mobilesafari-tab:' + at.href;

/** Thin wrapper so tests can watch navigation (jsdom cannot navigate). */
export const go = (url: string) => { window.location.href = url; };

/** Copy the page address: Clipboard API, then a hidden textarea. false = both failed. */
export async function copyText(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch { /* not allowed in this webview: try the old way */ }
    const t = document.createElement('textarea');
    t.value = text;
    t.setAttribute('readonly', '');
    t.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(t);
    t.select();
    try { return document.execCommand('copy'); } catch { return false; } finally { t.remove(); }
}
