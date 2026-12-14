import {describe, it, expect, vi, beforeEach, afterEach} from 'vitest';
import {act, fireEvent, render, screen} from '@testing-library/react';
import {MemoryRouter, Route, Routes} from 'react-router-dom';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';

const {go} = vi.hoisted(() => ({go: vi.fn()}));
vi.mock('../../services/api', () => ({default: {get: vi.fn(), post: vi.fn()}, setToken: vi.fn()}));
vi.mock('./inApp', async orig => ({...await orig<typeof import('./inApp')>(), go}));

import Login from './Login';
import Register from './Register';
import {resetOpened} from './InAppNotice';

const ZALO_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Zalo iOS/20.1.1';
const ZALO_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-S901B) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36 Zalo/20.1.1';
const FB_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 [FBAN/FBIOS;FBAV/450.0]';
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1';

let n = 0;   // the "already opened" memory lives per page load: every test visits its own address
function show(ua: string, path = '/') {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ua);
    window.history.pushState({}, '', path + '?t=' + ++n);
    return render(<QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={[path]}><Routes>
            <Route path='/' element={<Login/>}/><Route path='/register' element={<Register/>}/>
        </Routes></MemoryRouter></QueryClientProvider>);
}

describe('In-app browser block (SPT-189)', () => {
    beforeEach(() => {
        go.mockClear(); resetOpened();
        vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'cid');
        (window as unknown as {google: unknown}).google = {accounts: {id: {initialize: vi.fn(), renderButton: vi.fn()}}};
    });
    afterEach(() => {
        vi.useRealTimers(); vi.unstubAllEnvs(); vi.restoreAllMocks();
        delete (window as unknown as {google?: unknown}).google;
    });

    it('Zalo on iPhone: opens Safari once on arrival, keeping the query; block + greyed Google button as drawn', () => {
        show(ZALO_IPHONE);
        expect(go).toHaveBeenCalledTimes(1);
        expect(go).toHaveBeenCalledWith(expect.stringMatching(/^x-safari-https:\/\/localhost(:\d+)?\/\?t=\d+$/));
        expect(screen.getByText('Bạn đang mở trong Zalo.')).toBeInTheDocument();
        expect(screen.getByText(/Để đăng nhập bằng Google, hãy mở trang bằng Safari\./)).toBeInTheDocument();
        expect(screen.getByRole('link', {name: /Mở bằng Safari/})).toBeInTheDocument();
        expect(screen.getByText('Đang mở Safari…')).toBeInTheDocument();
        expect(screen.getByText('Mở bằng trình duyệt')).toBeInTheDocument();
        expect(screen.getByRole('button', {name: 'Sao chép link'})).toBeInTheDocument();
        expect(document.querySelector('.vt-gbtn-box.off')).toHaveAttribute('aria-disabled', 'true');
        expect(screen.getByRole('separator')).toHaveTextContent('hoặc');
        expect(screen.getByLabelText('Email')).toBeInTheDocument();   // email form stays
    });

    it('opens only once: re-render and a fresh mount of the same address do not open again', () => {
        const {rerender, unmount} = show(ZALO_IPHONE);
        rerender(<QueryClientProvider client={new QueryClient()}><MemoryRouter><Login/></MemoryRouter></QueryClientProvider>);
        unmount();
        render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><Login/></MemoryRouter></QueryClientProvider>);
        expect(go).toHaveBeenCalledTimes(1);
    });

    it('iPhone: still here after 1 s → second scheme with the full address; not if the page is hidden', () => {
        vi.useFakeTimers();
        show(ZALO_IPHONE, '/register');
        expect(go).toHaveBeenCalledTimes(1);
        act(() => { vi.advanceTimersByTime(1000); });
        expect(go).toHaveBeenCalledTimes(2);
        expect(go.mock.calls[1][0]).toBe('com-apple-mobilesafari-tab:' + window.location.href);

        go.mockClear(); resetOpened();   // a new page load
        show(ZALO_IPHONE, '/register');
        vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);   // Safari took over
        act(() => { vi.advanceTimersByTime(1000); });
        expect(go).toHaveBeenCalledTimes(1);
    });

    it('Login → Register inside the app does not open the browser a second time', () => {
        show(ZALO_IPHONE);
        expect(go).toHaveBeenCalledTimes(1);
        fireEvent.click(screen.getByRole('link', {name: 'Đăng ký'}));
        expect(screen.getByText(/Để đăng ký bằng Google/)).toBeInTheDocument();
        expect(go).toHaveBeenCalledTimes(1);
    });

    it('Android: intent to Chrome, no second scheme; Register says "đăng ký"', () => {
        vi.useFakeTimers();
        show(ZALO_ANDROID, '/register');
        expect(go).toHaveBeenCalledWith(expect.stringMatching(/^intent:\/\/localhost(:\d+)?\/register\?t=\d+#Intent;scheme=https;package=com\.android\.chrome;end$/));
        act(() => { vi.advanceTimersByTime(1500); });
        expect(go).toHaveBeenCalledTimes(1);
        expect(screen.getByText(/Để đăng ký bằng Google, hãy mở trang bằng Chrome\./)).toBeInTheDocument();
        expect(screen.getByText('Đang mở Chrome…')).toBeInTheDocument();
        expect(screen.getByRole('button', {name: /Đăng ký bằng Google/})).toBeInTheDocument();
    });

    it('after 2 s still on the page: the status line changes; the button runs the opening again', () => {
        vi.useFakeTimers();
        show(ZALO_ANDROID);
        act(() => { vi.advanceTimersByTime(1999); });
        expect(screen.getByText('Đang mở Chrome…')).toBeInTheDocument();
        act(() => { vi.advanceTimersByTime(1); });
        expect(screen.getByText('Chưa mở được? Bấm nút dưới.')).toBeInTheDocument();
        expect(screen.queryByText('Đang mở Chrome…')).toBeNull();
        fireEvent.click(screen.getByRole('link', {name: /Mở bằng Chrome/}));
        expect(go).toHaveBeenCalledTimes(2);
        expect(go.mock.calls[1][0]).toBe(go.mock.calls[0][0]);
    });

    it('Facebook: app name and the "Mở trong trình duyệt" fallback line', () => {
        show(FB_IPHONE);
        expect(screen.getByText('Bạn đang mở trong Facebook.')).toBeInTheDocument();
        expect(screen.getByText('Mở trong trình duyệt')).toBeInTheDocument();
    });

    it('copy link: copies the address, button turns to "Đã sao chép" with the paste hint', async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', {value: {writeText}, configurable: true});
        show(ZALO_IPHONE);
        await act(async () => { fireEvent.click(screen.getByRole('button', {name: 'Sao chép link'})); });
        expect(writeText).toHaveBeenCalledWith(window.location.href);
        expect(screen.getByRole('button', {name: 'Đã sao chép'})).toBeInTheDocument();
        expect(screen.getByText('Mở Safari hoặc Chrome, dán vào ô địa chỉ.')).toBeInTheDocument();
    });

    it('copy link: Clipboard API refused → old textarea way; both refused → no "copied" state', async () => {
        Object.defineProperty(navigator, 'clipboard', {value: {writeText: vi.fn().mockRejectedValue(new Error('no'))}, configurable: true});
        const exec = vi.fn().mockReturnValue(true);
        Object.defineProperty(document, 'execCommand', {value: exec, configurable: true});
        show(ZALO_IPHONE);
        await act(async () => { fireEvent.click(screen.getByRole('button', {name: 'Sao chép link'})); });
        expect(exec).toHaveBeenCalledWith('copy');
        expect(screen.getByRole('button', {name: 'Đã sao chép'})).toBeInTheDocument();
        expect(document.querySelector('textarea')).toBeNull();   // helper removed

        exec.mockReturnValue(false);
        show(ZALO_IPHONE);
        await act(async () => { fireEvent.click(screen.getAllByRole('button', {name: 'Sao chép link'})[0]); });
        expect(screen.getAllByRole('button', {name: 'Sao chép link'}).length).toBeGreaterThan(0);
    });

    it('normal Safari: no block, nothing opens, GIS button as before', () => {
        show(SAFARI);
        expect(go).not.toHaveBeenCalled();
        expect(screen.queryByText(/Bạn đang mở trong/)).toBeNull();
        expect(document.querySelector('.vt-gbtn-box.off')).toBeNull();
    });

    it('without VITE_GOOGLE_CLIENT_ID the screen is as before even in Zalo', () => {
        vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '');
        show(ZALO_IPHONE);
        expect(go).not.toHaveBeenCalled();
        expect(screen.queryByText(/Bạn đang mở trong/)).toBeNull();
    });
});
