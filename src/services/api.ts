import {API_URL} from "../settings";

/** API errors always carry `code` — FE catches by code (402 = out of turns, 403 = no permission). */
export type ApiError = {
    code: number;
    error?: string;
    [key: string]: unknown;
};

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

declare global {
    interface Window {
        token?: string;
    }
}

const SESSION_ERRORS = ['Session does not exist', 'Token is not valid', 'Token is required'];

/** BE answers 401 `reason: session_replaced` when the account logged in on another device (SPT-144). */
export function isSessionReplaced(e: unknown): boolean {
    const o = e as ApiError | null | undefined;
    return !!o && o.code === 401 && o.reason === 'session_replaced';
}

/** BE answers 400 with one of these messages when the session is gone (see tekkool_back/docs/api.md). */
export function isSessionError(e: unknown): boolean {
    const o = e as ApiError | null | undefined;
    return isSessionReplaced(e) ||
        (!!o && o.code === 400 && typeof o.error === 'string' && SESSION_ERRORS.includes(o.error));
}

// authStore registers this (api.ts cannot import the store: it imports api.ts). The handler
// itself decides whether a session error matters (only for a logged-in user).
let onSessionError: ((e: ApiError) => void) | null = null;
export function setSessionErrorHandler(fn: (e: ApiError) => void): void { onSessionError = fn; }

const notifySession = (e: unknown) => { if (isSessionError(e)) onSessionError?.(e as ApiError); };

// SPT-188: when `session/init` fails at page load (network blip — seen in the Zalo in-app browser)
// the app still renders with NO token, and every call then gets 400 `Token is required` until a reload.
// So no request leaves without a token: get a session first (authStore registers `init`), one at a
// time for all parallel calls. Still no token after that (offline) → send anyway, the caller shows the error.
let renewSession: (() => Promise<void>) | null = null;
let renewing: Promise<void> | null = null;
export function setSessionRenewer(fn: () => Promise<void>): void { renewSession = fn; }

function ensureToken(url: string): Promise<void> {
    if (window.token || !renewSession || url.startsWith('session/init')) return Promise.resolve();
    if (!renewing) renewing = renewSession().catch(() => undefined).finally(() => { renewing = null; });
    return renewing;
}

class BaseApi {
    _call<T = any>(url: string, method: Method, data?: unknown): Promise<T> {
        return ensureToken(url).then(() => this.request<T>(url, method, data));
    }

    private request<T>(url: string, method: Method, data?: unknown): Promise<T> {
        const token = window.token;
        let apiUrl = API_URL + url;

        if (token) {
            const symbol = apiUrl.includes('?') ? '&' : '?';
            apiUrl += symbol + 'token=' + token;
        }

        return new Promise<T>((resolve, rejectRaw) => {
            const reject = (e: unknown) => { notifySession(e); rejectRaw(e); };
            fetch(apiUrl, {
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json'
                },

                method: method,
                body: JSON.stringify(data)
            })
                // On a severe failure (500) BE returns an HTML page, not JSON. res.json()
                // throws a SyntaxError with no .code -> every `e.code === 402` catch
                // misses, and an out-of-turns student sees "Unexpected token '<'"
                // instead of the buy-a-package popup.
                // Read text first, then parse: if that fails, build an error CARRYING code = HTTP status.
                .then(res => res.text().then(body => {
                    let json: any;
                    try {
                        json = JSON.parse(body);
                    } catch (e) {
                        return reject({code: res.status,
                                       error: 'Máy chủ lỗi (' + res.status + ')'} as ApiError);
                    }
                    // Without `return` here, reject is followed by resolve running anyway.
                    if (json.code && json.code !== 200) return reject(json as ApiError);
                    // BE has abort() paths -> JSON body without `code`; the status is
                    // the source of truth.
                    if (!res.ok) return reject({code: res.status, ...json} as ApiError);
                    return resolve(json as T);
                }))
                .catch(e => reject(e));
        });
    }

    // ponytail: _call always does JSON.stringify + sets Content-Type: application/json,
    // so it cannot send files. Upload must let the browser set Content-Type with
    // the multipart boundary -> do NOT set headers manually here.
    private async send(url: string, file: File | Blob, signal?: AbortSignal): Promise<Response> {
        await ensureToken(url);
        let apiUrl = API_URL + url;
        if (window.token) apiUrl += (apiUrl.includes('?') ? '&' : '?') + 'token=' + window.token;

        const body = new FormData();
        body.append('file', file);
        return fetch(apiUrl, {method: 'POST', body, signal});
    }

    // a proxy 413/502 may answer with HTML: keep the status as `code`, like _call
    private parse(res: Response): Promise<any> {
        return res.text().then(body => {
            let json: any;
            try { json = JSON.parse(body); } catch (e) {
                throw {code: res.status, error: 'Máy chủ lỗi (' + res.status + ')'} as ApiError;
            }
            if (json.code && json.code !== 200) throw json as ApiError;
            if (!res.ok) throw {code: res.status, ...json} as ApiError;
            return json;
        });
    }

    upload = <T = any>(url: string, file: File | Blob, signal?: AbortSignal): Promise<T> =>
        this.send(url, file, signal).then(res => this.parse(res) as Promise<T>)
            .catch(e => { notifySession(e); throw e; });

    /** Same request, but the answer is a file (import_docx/pdf): a JSON error body is still turned into an ApiError. */
    uploadBlob = (url: string, file: File | Blob): Promise<Blob> =>
        this.send(url, file).then(res => res.ok ? res.blob() : this.parse(res).then(() => {
            throw {code: res.status, error: 'Máy chủ lỗi (' + res.status + ')'} as ApiError;
        })).catch(e => { notifySession(e); throw e; });

    post = <T = any>(url: string, data?: unknown) => this._call<T>(url, 'POST', data);
    put = <T = any>(url: string, data?: unknown) => this._call<T>(url, 'PUT', data);
    get = <T = any>(url: string) => this._call<T>(url, 'GET');
    delete = <T = any>(url: string) => this._call<T>(url, 'DELETE');
}

const Api = new BaseApi();

// The session token lives in ONE place only: window.token (read by api.ts) + localStorage
// (kept across page loads). BE rotates the token on every login and deletes the session on
// logout, so everywhere that receives a new token must call this function — forget one
// place and the next request carries a deleted token, BE returns 400.
export function setToken(token?: string | null): void {
    window.token = token || '';
    if (token) window.localStorage.setItem('sessionToken', token);
    else window.localStorage.removeItem('sessionToken');
}

export default Api;
