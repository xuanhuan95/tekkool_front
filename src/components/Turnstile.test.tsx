import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {createRef} from 'react';
import {act, render} from '@testing-library/react';

import {TOKEN_RETRY_WAIT_MS, TOKEN_WAIT_MS, Turnstile, TurnstileError} from './Turnstile';
import type {TurnstileHandle} from './Turnstile';

const api = {render: vi.fn(), execute: vi.fn(), reset: vi.fn(), remove: vi.fn()};
let opts: Record<string, (t?: string) => void>[] = [];

beforeEach(() => {
    vi.useFakeTimers();
    opts = [];
    Object.values(api).forEach(f => f.mockReset());
    api.render.mockImplementation((_el: HTMLElement, o: Record<string, (t?: string) => void>) => { opts.push(o); return 'w' + opts.length; });
    window.turnstile = api;
});
afterEach(() => { vi.useRealTimers(); delete window.turnstile; });

async function mount() {
    const ref = createRef<TurnstileHandle>();
    render(<Turnstile ref={ref}/>);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    return ref;
}

describe('Turnstile getToken wait limit (SPT-167)', () => {
    it('no token in 20 s, then 10 s on the retry: removes the dead widget, retries once on a new one, then rejects "unavailable" (SPT-194)', async () => {
        const ref = await mount();
        const out = ref.current!.getToken().catch((e: unknown) => e);
        await act(async () => { await vi.advanceTimersByTimeAsync(TOKEN_WAIT_MS - 1); });
        expect(api.remove).not.toHaveBeenCalled();
        await act(async () => { await vi.advanceTimersByTimeAsync(1); });
        expect(api.remove).toHaveBeenCalledWith('w1');
        expect(api.execute).toHaveBeenLastCalledWith('w2');   // the automatic retry
        await act(async () => { await vi.advanceTimersByTimeAsync(TOKEN_RETRY_WAIT_MS - 1); });
        expect(api.remove).toHaveBeenCalledTimes(1);
        await act(async () => { await vi.advanceTimersByTimeAsync(1); });
        const err = await out;
        expect(err).toBeInstanceOf(TurnstileError);
        expect((err as TurnstileError).kind).toBe('unavailable');
        expect(api.execute).toHaveBeenCalledTimes(2);
        expect(api.render).toHaveBeenCalledTimes(3);
    });

    it('the retry can still win', async () => {
        const ref = await mount();
        const p = ref.current!.getToken();
        await act(async () => { await vi.advanceTimersByTimeAsync(TOKEN_WAIT_MS); });
        act(() => opts[1].callback('late'));
        await expect(p).resolves.toBe('late');
    });

    it('Cloudflare "failed" is not retried', async () => {
        const ref = await mount();
        const out = ref.current!.getToken().catch((e: unknown) => e);
        await act(async () => { await vi.advanceTimersByTimeAsync(0); });
        act(() => opts[0]['error-callback']());
        expect(((await out) as TurnstileError).kind).toBe('failed');
        expect(api.execute).toHaveBeenCalledTimes(1);
    });

    it('a token that arrives in time resolves and the clock is gone', async () => {
        const ref = await mount();
        const p = ref.current!.getToken();
        await act(async () => { await vi.advanceTimersByTimeAsync(0); });
        opts[0].callback('tok');
        await expect(p).resolves.toBe('tok');
        await act(async () => { await vi.advanceTimersByTimeAsync(TOKEN_WAIT_MS * 2); });
        expect(api.remove).not.toHaveBeenCalled();
    });

    it('while the user is ticking the box (interactive) the clock is stopped', async () => {
        const ref = await mount();
        const p = ref.current!.getToken();
        await act(async () => { await vi.advanceTimersByTimeAsync(0); });
        act(() => opts[0]['before-interactive-callback']());
        await act(async () => { await vi.advanceTimersByTimeAsync(TOKEN_WAIT_MS * 3); });
        expect(api.remove).not.toHaveBeenCalled();
        act(() => opts[0].callback('slow'));
        await expect(p).resolves.toBe('slow');
    });

    it('asks the caller to stop spinning while the box waits for a person, and spin again once the token is in', async () => {
        const ref = await mount();
        const wait = vi.fn();
        const p = ref.current!.getToken(wait);
        await act(async () => { await vi.advanceTimersByTimeAsync(0); });
        act(() => opts[0]['before-interactive-callback']());
        expect(wait.mock.calls).toEqual([[true]]);
        act(() => opts[0].callback('tok'));
        await expect(p).resolves.toBe('tok');
        expect(wait.mock.calls).toEqual([[true], [false]]);
    });

    it('Cloudflare script failed to load once: the next getToken reloads it and builds the widget (F-OTP1b)', async () => {
        delete window.turnstile;
        const scriptEvent = (type: 'error' | 'load') => {
            const s = document.head.querySelector('script[src*="turnstile"]')!;
            act(() => { s.dispatchEvent(new Event(type)); });
        };
        const ref = createRef<TurnstileHandle>();
        render(<Turnstile ref={ref}/>);
        scriptEvent('error');
        await act(async () => { await vi.advanceTimersByTimeAsync(0); });
        expect(api.render).not.toHaveBeenCalled();

        const p = ref.current!.getToken();
        const out = p.catch((e: unknown) => e);
        window.turnstile = api;                 // network is back: the retry's script loads
        scriptEvent('load');
        await act(async () => { await vi.advanceTimersByTimeAsync(0); });
        expect(api.render).toHaveBeenCalledTimes(1);
        expect(api.execute).toHaveBeenCalledWith('w1');
        act(() => opts[0].callback('tok'));
        await expect(p).resolves.toBe('tok');
        void out;
    });
});
