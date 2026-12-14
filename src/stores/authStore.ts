import {create} from 'zustand';

import Api, {isSessionReplaced, setSessionErrorHandler, setSessionRenewer, setToken} from '../services/api';
import type {Auth, User} from '../types/user';

type AuthState = {
    /** Session token. Empty until initialization finishes. */
    token: string;
    user: User | null;
    /** false until `session/init` returns — App waits for this flag before rendering. */
    ready: boolean;

    init: () => Promise<void>;
    signIn: (token: string, user: User) => void;
    setUser: (user: User) => void;
    signOut: () => Promise<void>;
};

/**
 * Login session.
 *
 * Only the session lives here. Server data (exam list, submissions…) goes through
 * react-query — putting it in the store too would create two sources of truth to sync by hand.
 */
const isNetworkError = (e: unknown) => typeof (e as {code?: unknown} | null)?.code !== 'number';

export const useAuthStore = create<AuthState>((set) => ({
    token: '',
    user: null,
    ready: false,

    /**
     * Request a session when the page opens. With no token BE issues a new `visitor`
     * session, so this can be called every time — even when `localStorage` is empty.
     */
    init: async () => {
        const saved = window.localStorage.getItem('sessionToken') || '';
        try {
            const auth = await Api.get<Auth>('session/init?token=' + saved);
            setToken(auth.id);
            set({token: auth.id, user: auth.user, ready: true});
        } catch (e) {
            // Page opened with a token another device replaced: leave the notice, then take a fresh visitor session.
            if (isSessionReplaced(e)) {
                leaveNotice((e as {error?: string}).error);
                setToken(null);
                try {
                    const auth = await Api.get<Auth>('session/init');
                    setToken(auth.id);
                    return set({token: auth.id, user: auth.user, ready: true});
                } catch (e2) { /* fall through to the offline branch */ }
            }
            // Offline or BE down: the app must still render, otherwise the screen
            // hangs on <Loading/> forever and the user has no idea what is going on.
            // SPT-188: no HTTP response at all (network blip) = we learned nothing about the token, so KEEP it in
            // localStorage; only the in-memory token is emptied, and the next API call runs init() with the saved one.
            // A real BE answer (400/401/500…) carries `code` and still drops the token as before.
            if (isNetworkError(e)) window.token = '';
            else setToken(null);
            set({token: '', user: null, ready: true});
        }
    },

    /** BE rotates the token on every login (anti session fixation). */
    signIn: (token, user) => {
        setToken(token);
        set({token, user});
    },

    /** Profile change / turn deducted — token stays the same. */
    setUser: (user) => set({user}),

    signOut: async () => {
        try {
            await Api.get('session/logout');
        } catch (e) {
            // The session may already have expired on BE; FE must still clear its side.
        }
        setToken(null);
        // Reload the page instead of `set({user: null})`: every component is holding
        // the old user's data, and cleaning each one is easier to miss than dropping everything.
        window.location.href = '/';
    },
}));

export const SESSION_EXPIRED_KEY = 'sessionExpired';
export const SESSION_EXPIRED_MESSAGE = 'Phiên đăng nhập đã hết, vui lòng đăng nhập lại.';

// BE lost the session (restart, lock, login elsewhere) but FE still holds the token: every call
// fails with 400. Only for a logged-in user — an anonymous visitor's dead token is renewed by
// loginWithRetry. Reload at '/' like signOut: init() then finds no token, so no redirect loop.
// Do NOT clear `user` here: App would swap to <Login/> first, which reads and clears the notice flag
// before the reload, so the reloaded page shows nothing (QC). `expiring` stops later in-flight failures firing it twice.
let expiring = false;
function leaveNotice(message?: string): void {
    try { window.sessionStorage.setItem(SESSION_EXPIRED_KEY, message || SESSION_EXPIRED_MESSAGE); } catch (e) { /* private mode: message is lost, redirect still works */ }
}
// SPT-144: the same path handles `session_replaced` (message comes from BE). Several parallel 401s
// run it once (`expiring`); the reload drops the react-query cache and the old user's state.
export function watchSessionExpiry(): void {
    expiring = false;
    setSessionRenewer(() => useAuthStore.getState().init());   // SPT-188: a call found no token
    setSessionErrorHandler((e) => {
        if (expiring || !useAuthStore.getState().user) return;
        expiring = true;
        setToken(null);
        leaveNotice(isSessionReplaced(e) ? e.error : undefined);
        window.location.href = '/';
    });
}
