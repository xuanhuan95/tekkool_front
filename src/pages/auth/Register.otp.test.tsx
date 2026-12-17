import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {act, fireEvent, screen, waitFor} from '@testing-library/react';

const {get, post, getToken, reset} = vi.hoisted(() => ({get: vi.fn(), post: vi.fn(), getToken: vi.fn(), reset: vi.fn()}));
vi.mock('../../services/api', () => ({default: {get, post}, setToken: vi.fn()}));
// The real widget loads Cloudflare's script; here a stub hands out a new token on every getToken().
vi.mock('../../components/Turnstile', async () => {
    const {forwardRef, useImperativeHandle} = await import('react');
    class TurnstileError extends Error { constructor(readonly kind: 'unavailable' | 'failed') { super(kind); } }
    const Turnstile = forwardRef((_: object, ref) => { useImperativeHandle(ref, () => ({getToken, reset})); return null; });
    return {Turnstile, TurnstileError};
});

import {TurnstileError} from '../../components/Turnstile';
import Register from './Register';
import {useAuthStore} from '../../stores/authStore';
import {renderAt, routeApi} from '../hs/testUtils';

const fail = (code: number, reason: string, extra: object = {}) => ({code, reason, error: 'BE: ' + reason, ...extra});
const START_OK = {email: 'a@b.vn', expires_in: 300, resend_in: 60};
const VERIFIED = {id: 'u1', name: 'Minh Anh', email: 'a@b.vn', group: 'student', token: 'NEW-TOKEN'};

function mount() {
    return renderAt('/register', [['/register', <Register/>], ['/', <p>HOME</p>]]);
}
const typeCode = (v: string) => fireEvent.change(screen.getByLabelText('Mã xác nhận'), {target: {value: v}});

async function toStep2() {
    mount();
    fireEvent.change(screen.getByLabelText('Họ và tên'), {target: {value: 'Minh Anh'}});
    fireEvent.change(screen.getByLabelText('Email'), {target: {value: 'a@b.vn'}});
    fireEvent.change(screen.getByLabelText('Mật khẩu'), {target: {value: '12345678'}});
    fireEvent.change(screen.getByLabelText('Nhập lại mật khẩu'), {target: {value: '12345678'}});
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', {name: /Tiếp tục/}));
    for (const n of ['Toán', 'Vật lí', 'Hoá học']) fireEvent.click(await screen.findByRole('button', {name: new RegExp('^' + n + '$')}));
}
const send = () => fireEvent.click(screen.getByRole('button', {name: 'Gửi mã xác nhận →'}));
async function toStep3() {
    await toStep2();
    post.mockResolvedValueOnce(START_OK);
    send();
    await screen.findByText('Xác nhận email');
}

beforeEach(() => {
    get.mockReset(); post.mockReset(); reset.mockReset(); getToken.mockReset();
    let n = 0; getToken.mockImplementation(async () => 'tok' + ++n);
    window.sessionStorage.clear();
    useAuthStore.setState({token: '', user: null});
    get.mockImplementation(routeApi({
        'user/exam_subjects_options': [{id: 'a', name: 'Toán', exams: 3}, {id: 'b', name: 'Vật lí', exams: 1}, {id: 'c', name: 'Hoá học', exams: 1}],
    }));
});
afterEach(() => vi.unstubAllEnvs());

describe('Register by email code (SPT-167)', () => {
    it('step 2 sends the code with the subjects and a Turnstile token, then resets the widget', async () => {
        await toStep3();
        expect(post).toHaveBeenCalledWith('user/register_start', {
            email: 'a@b.vn', password: '12345678', name: 'Minh Anh', exam_subjects: ['a', 'b', 'c'], turnstile_token: 'tok1'});
        expect(reset).toHaveBeenCalledTimes(1);
        expect(screen.getByText('Bước 3/3')).toBeInTheDocument();
        expect(screen.getByText('a@b.vn')).toBeInTheDocument();
        expect(screen.getByText(/gửi lại sau/)).toHaveTextContent(/(1:00|0:59)/);
        expect(post).not.toHaveBeenCalledWith('user/register', expect.anything());
    });

    it('resets Turnstile even when the start request fails, and shows the BE sentence', async () => {
        await toStep2();
        post.mockRejectedValueOnce(fail(429, 'otp_busy'));
        send();
        expect(await screen.findByRole('alert')).toHaveTextContent('BE: otp_busy');
        expect(reset).toHaveBeenCalledTimes(1);
        expect(screen.getByText('Bước 2/3')).toBeInTheDocument();
    });

    it('email already blocked at start → blocked screen with support contacts from config', async () => {
        vi.stubEnv('VITE_SUPPORT_EMAIL', 'ho-tro@x.vn'); vi.stubEnv('VITE_SUPPORT_PHONE', '0900000000');
        await toStep2();
        post.mockRejectedValueOnce(fail(403, 'register_blocked', {email: 'a@b.vn'}));
        send();
        expect(await screen.findByText(/đã bị tạm chặn đăng ký/)).toBeInTheDocument();
        expect(screen.getByRole('link', {name: 'ho-tro@x.vn'})).toHaveAttribute('href', 'mailto:ho-tro@x.vn');
        expect(screen.getByRole('link', {name: '0900000000'})).toHaveAttribute('href', 'tel:0900000000');
        expect(screen.queryByLabelText('Mã xác nhận')).toBeNull();
    });

    it('wrong code: attempts left, then the last-try warning, then the 5th miss goes to the blocked screen', async () => {
        await toStep3();
        post.mockRejectedValueOnce(fail(400, 'otp_wrong', {attempts_left: 3}));
        typeCode('111111');
        expect(await screen.findByText('Mã chưa đúng. Còn 3 lần thử.')).toBeInTheDocument();
        expect(screen.getByLabelText('Mã xác nhận')).toHaveValue('111111');          // kept, red
        expect(screen.getByLabelText('Mã xác nhận')).toHaveAttribute('aria-invalid', 'true');
        post.mockRejectedValueOnce(fail(400, 'otp_wrong', {attempts_left: 1}));
        typeCode('11111'); typeCode('222222');
        expect(await screen.findByText(/Còn 1 lần thử. Sai thêm lần nữa, email này sẽ bị chặn đăng ký./)).toBeInTheDocument();
        post.mockRejectedValueOnce(fail(403, 'register_blocked', {email: 'a@b.vn'}));
        typeCode('22222'); typeCode('333333');
        expect(await screen.findByText(/đã bị tạm chặn đăng ký/)).toBeInTheDocument();
        expect(window.sessionStorage.getItem('registerOtp')).toBeNull();
    });

    it('right code: signs in with the NEW token and lands on the home page; pasted text keeps digits only', async () => {
        await toStep3();
        post.mockResolvedValueOnce(VERIFIED);
        typeCode('482 915');
        expect(await screen.findByText('HOME')).toBeInTheDocument();
        expect(post).toHaveBeenLastCalledWith('user/register_verify', {email: 'a@b.vn', code: '482915'});
        expect(useAuthStore.getState().token).toBe('NEW-TOKEN');
        expect(window.sessionStorage.getItem('registerOtp')).toBeNull();
    });

    it.each(['123456', ' 123456', '123456 ', '123 456', '12 34 56', '123456\n', '\u200b123456', 'Mã: 123456'])(
        'pasting %j gives 123456 and verifies once (SPT-171)', async pasted => {
            await toStep3();
            post.mockResolvedValueOnce(VERIFIED);
            const box = screen.getByLabelText('Mã xác nhận') as HTMLInputElement;
            expect(box.hasAttribute('maxlength')).toBe(false);   // maxLength cuts the paste before the digit filter runs
            typeCode(pasted);
            expect(await screen.findByText('HOME')).toBeInTheDocument();
            expect(post.mock.calls.filter(c => c[0] === 'user/register_verify')).toEqual([['user/register_verify', {email: 'a@b.vn', code: '123456'}]]);
        });

    it('no network while checking: message, code kept, nothing lost', async () => {
        await toStep3();
        post.mockRejectedValueOnce(new TypeError('Failed to fetch'));
        typeCode('482915');
        expect(await screen.findByText('Không kết nối được. Kiểm tra mạng rồi bấm Xác nhận lại.')).toBeInTheDocument();
        expect(screen.getByLabelText('Mã xác nhận')).toHaveValue('482915');
        post.mockResolvedValueOnce(VERIFIED);
        fireEvent.click(screen.getByRole('button', {name: 'Xác nhận →'}));
        expect(await screen.findByText('HOME')).toBeInTheDocument();
    });

    it('F5 on step 3: stays on step 3 and counts down from the stored time', async () => {
        window.sessionStorage.setItem('registerOtp', JSON.stringify({email: 'a@b.vn', resendAt: Date.now() + 42_000, expiresAt: Date.now() + 250_000}));
        mount();
        expect(await screen.findByText('Bước 3/3')).toBeInTheDocument();
        expect(screen.getByText(/gửi lại sau/)).toHaveTextContent(/0:4[12]/);
        expect(screen.queryByRole('button', {name: 'Gửi lại mã'})).toBeNull();
    });

    it('resend after 60 s: needs a fresh token, resets the widget, clears the box and says the old code is dead', async () => {
        window.sessionStorage.setItem('registerOtp', JSON.stringify({email: 'a@b.vn', resendAt: Date.now() - 1000, expiresAt: Date.now() + 200_000}));
        mount();
        post.mockResolvedValueOnce(START_OK);
        fireEvent.click(await screen.findByRole('button', {name: 'Gửi lại mã'}));
        expect(await screen.findByRole('status')).toHaveTextContent('Đã gửi mã mới. Mã cũ không dùng được nữa.');
        expect(post).toHaveBeenCalledWith('user/register_resend', {turnstile_token: 'tok1'});
        expect(reset).toHaveBeenCalledTimes(1);
        expect(screen.getByText(/gửi lại sau/)).toHaveTextContent(/(0:59|1:00)/);
    });

    it('resend too early (otp_wait) restarts the countdown with retry_after; limit shows an alert; reset every time', async () => {
        window.sessionStorage.setItem('registerOtp', JSON.stringify({email: 'a@b.vn', resendAt: Date.now() - 1000, expiresAt: Date.now() + 200_000}));
        mount();
        post.mockRejectedValueOnce(fail(429, 'otp_wait', {retry_after: 30}));
        fireEvent.click(await screen.findByRole('button', {name: 'Gửi lại mã'}));
        expect(await screen.findByText(/gửi lại sau/)).toHaveTextContent(/0:(29|30)/);
        expect(reset).toHaveBeenCalledTimes(1);
    });

    it('resend over the limit → alert (not a crash), widget reset', async () => {
        window.sessionStorage.setItem('registerOtp', JSON.stringify({email: 'a@b.vn', resendAt: Date.now() - 1000, expiresAt: Date.now() + 200_000}));
        mount();
        post.mockRejectedValueOnce(fail(429, 'otp_limit'));
        fireEvent.click(await screen.findByRole('button', {name: 'Gửi lại mã'}));
        expect(await screen.findByRole('alert')).toHaveTextContent('Bạn đã yêu cầu quá nhiều mã.');
        expect(reset).toHaveBeenCalledTimes(1);
    });

    it('SPT-194: no token in time → start is sent with turnstile_unavailable and no token, then step 3', async () => {
        getToken.mockRejectedValueOnce(new TurnstileError('unavailable'));
        await toStep3();
        expect(post).toHaveBeenCalledWith('user/register_start', {
            email: 'a@b.vn', password: '12345678', name: 'Minh Anh', exam_subjects: ['a', 'b', 'c'], turnstile_unavailable: true});
    });

    it('SPT-194: 429 otp_unverified_limit → BE text (points to Google) in the alert, no step change', async () => {
        getToken.mockRejectedValueOnce(new TurnstileError('unavailable'));
        await toStep2();
        post.mockRejectedValueOnce(fail(429, 'otp_unverified_limit'));
        send();
        expect(await screen.findByRole('alert')).toHaveTextContent('BE: otp_unverified_limit');
        expect(screen.queryByText('Xác nhận email')).toBeNull();
    });

    it('SPT-194: Cloudflare refused the token (failed) → alert, no request', async () => {
        getToken.mockRejectedValueOnce(new TurnstileError('failed'));
        await toStep2();
        send();
        expect(await screen.findByRole('alert')).toHaveTextContent('Xác minh không thành công');
        expect(post).not.toHaveBeenCalled();
    });

    it('SPT-194: resend with no token sends {turnstile_unavailable: true}', async () => {
        window.sessionStorage.setItem('registerOtp', JSON.stringify({email: 'a@b.vn', resendAt: Date.now() - 1000, expiresAt: Date.now() + 200_000}));
        mount();
        getToken.mockRejectedValueOnce(new TurnstileError('unavailable'));
        post.mockResolvedValueOnce(START_OK);
        fireEvent.click(await screen.findByRole('button', {name: 'Gửi lại mã'}));
        await waitFor(() => expect(post).toHaveBeenCalledWith('user/register_resend', {turnstile_unavailable: true}));
    });

    it('step 3 busy (mail cap) → alert and no "Gửi lại mã" line, like rate-limited', async () => {
        window.sessionStorage.setItem('registerOtp', JSON.stringify({email: 'a@b.vn', resendAt: Date.now() - 1000, expiresAt: Date.now() + 200_000}));
        mount();
        post.mockRejectedValueOnce(fail(429, 'otp_busy'));
        fireEvent.click(await screen.findByRole('button', {name: 'Gửi lại mã'}));
        expect(await screen.findByRole('alert')).toHaveTextContent('BE: otp_busy');
        expect(screen.queryByText(/Chưa nhận được/)).toBeNull();
    });

    it('resend: the button spins and stays locked while the token is awaited', async () => {
        window.sessionStorage.setItem('registerOtp', JSON.stringify({email: 'a@b.vn', resendAt: Date.now() - 1000, expiresAt: Date.now() + 200_000}));
        mount();
        let give: (t: string) => void = () => undefined;
        getToken.mockReturnValueOnce(new Promise<string>(r => { give = r; }));
        fireEvent.click(await screen.findByRole('button', {name: 'Gửi lại mã'}));
        expect(await screen.findByRole('button', {name: /Đang gửi mã/})).toHaveAttribute('aria-busy', 'true');
        post.mockResolvedValueOnce(START_OK);
        give('late');
        expect(await screen.findByRole('status')).toBeInTheDocument();
    });

    it('Cloudflare box shown (before-interactive): the button goes back to plain text, spins again with the token (F-OTP5)', async () => {
        await toStep2();
        let wait: (w: boolean) => void = () => undefined;
        let give: (t: string) => void = () => undefined;
        getToken.mockImplementationOnce((cb: (w: boolean) => void) => { wait = cb; return new Promise<string>(r => { give = r; }); });
        send();
        expect(await screen.findByRole('button', {name: /Đang gửi mã/})).toHaveAttribute('aria-busy', 'true');
        act(() => wait(true));
        expect(screen.getByRole('button', {name: 'Gửi mã xác nhận →'})).not.toHaveAttribute('aria-busy', 'true');
        post.mockResolvedValueOnce(START_OK);
        act(() => { wait(false); give('tok'); });
        await screen.findByText('Xác nhận email');
    });

    it('step 3: Cloudflare box shown → main button is "Xác nhận →" again until the token is in (F-OTP5)', async () => {
        window.sessionStorage.setItem('registerOtp', JSON.stringify({email: 'a@b.vn', resendAt: Date.now() - 1000, expiresAt: Date.now() + 200_000}));
        mount();
        let wait: (w: boolean) => void = () => undefined;
        getToken.mockImplementationOnce((cb: (w: boolean) => void) => { wait = cb; return new Promise<string>(() => undefined); });
        fireEvent.click(await screen.findByRole('button', {name: 'Gửi lại mã'}));
        expect(await screen.findByRole('button', {name: /Đang gửi mã/})).toBeInTheDocument();
        act(() => wait(true));
        expect(screen.getByRole('button', {name: 'Xác nhận →'})).not.toHaveAttribute('aria-busy', 'true');
        act(() => wait(false));
        expect(screen.getByRole('button', {name: /Đang gửi mã/})).toHaveAttribute('aria-busy', 'true');
    });

    it('expired code: box locked, main button becomes "Gửi mã mới" and sends a new code', async () => {
        await toStep3();
        post.mockRejectedValueOnce(fail(400, 'otp_expired'));
        typeCode('482915');
        expect(await screen.findByText('Mã đã hết hạn. Bấm "Gửi mã mới" để nhận mã khác.')).toBeInTheDocument();
        expect(screen.getByLabelText('Mã xác nhận')).toBeDisabled();
        post.mockResolvedValueOnce(START_OK);
        fireEvent.click(screen.getByRole('button', {name: 'Gửi mã mới'}));
        expect(await screen.findByRole('status')).toBeInTheDocument();
        expect(screen.getByLabelText('Mã xác nhận')).toBeEnabled();
        expect(post).toHaveBeenLastCalledWith('user/register_resend', {turnstile_token: 'tok2'});
    });

    it('pending sign-up gone on BE (otp_missing) → back to step 1 with the message', async () => {
        await toStep3();
        post.mockRejectedValueOnce(fail(400, 'otp_missing'));
        typeCode('482915');
        expect(await screen.findByText('Bước 1/3')).toBeInTheDocument();
        expect(screen.getByRole('alert')).toHaveTextContent('BE: otp_missing');
    });

    it('"Đổi email" returns to step 1 with the typed data and the chosen subjects', async () => {
        await toStep3();
        fireEvent.click(screen.getByRole('link', {name: 'Đổi email'}));
        expect(screen.getByLabelText('Email')).toHaveValue('a@b.vn');
        expect(screen.getByLabelText('Họ và tên')).toHaveValue('Minh Anh');
        expect(window.sessionStorage.getItem('registerOtp')).toBeNull();
        fireEvent.click(screen.getByRole('button', {name: /Tiếp tục/}));
        expect(await screen.findByRole('button', {name: /^Toán$/})).toHaveAttribute('aria-pressed', 'true');
        await waitFor(() => expect(screen.getByText('Bước 2/3')).toBeInTheDocument());
    });
});
