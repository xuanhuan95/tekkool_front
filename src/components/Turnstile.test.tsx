import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {createRef} from 'react';
import {act, render} from '@testing-library/react';

import {TOKEN_WAIT_MS, Turnstile, TurnstileError} from './Turnstile';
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
    it('no token in 12 s: rejects "unavailable", removes the dead widget and renders a new one', async () => {
        const ref = await mount();
        const p = ref.current!.getToken();
        const out = p.catch((e: unknown) => e);
        await act(async () => { await vi.advanceTimersByTimeAsync(TOKEN_WAIT_MS - 1); });
        expect(api.remove).not.toHaveBeenCalled();
        await act(async () => { await vi.advanceTimersByTimeAsync(1); });
        const err = await out;
        expect(err).toBeInstanceOf(TurnstileError);
        expect((err as TurnstileError).kind).toBe('unavailable');
        expect(api.remove).toHaveBeenCalledWith('w1');
        expect(api.render).toHaveBeenCalledTimes(2);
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
});
