import {describe, expect, it} from 'vitest';

import {TurnstileError} from '../../components/Turnstile';
import {clock, digitsOnly, loadPending, otpIssue, savePending, turnstileField} from './registerOtp';

const e = (code: number, reason: string, extra: object = {}) => ({code, reason, error: 'BE sentence', ...extra});

describe('otpIssue: BE reason → screen state (SPT-167)', () => {
    it.each([
        ['otp_wrong', {attempts_left: 4}, {kind: 'wrong', text: 'Mã chưa đúng. Còn 4 lần thử.'}],
        ['otp_wrong', {attempts_left: 1}, {kind: 'wrong', text: expect.stringContaining('sẽ bị chặn đăng ký')}],
        ['otp_expired', {}, {kind: 'expired', text: expect.stringContaining('Gửi mã mới')}],
        ['otp_missing', {}, {kind: 'missing', text: 'BE sentence'}],
        ['otp_wait', {retry_after: 17.2}, {kind: 'wait', seconds: 18}],
        ['otp_limit', {}, {kind: 'alert', text: expect.stringContaining('quá nhiều mã'), noResend: true}],
        ['otp_busy', {}, {kind: 'alert', text: 'BE sentence', noResend: true}],
        ['otp_unverified_limit', {}, {kind: 'alert', text: 'BE sentence', noResend: true}],
        ['turnstile_failed', {}, {kind: 'alert', text: 'BE sentence'}],
        ['turnstile_unavailable', {}, {kind: 'alert', text: 'BE sentence'}],
        ['turnstile_disabled', {}, {kind: 'alert', text: 'BE sentence'}],
        ['register_blocked', {email: 'x@y.vn'}, {kind: 'blocked', email: 'x@y.vn'}],
    ])('%s', (reason, extra, want) => {
        expect(otpIssue(e(400, reason, extra))).toEqual(want);
    });

    it('blocked without an email in the error falls back to the typed one', () => {
        expect(otpIssue(e(403, 'register_blocked'), 'me@x.vn')).toEqual({kind: 'blocked', email: 'me@x.vn'});
    });
    it('no code = network; "exists" = already registered; Turnstile widget errors are alerts', () => {
        expect(otpIssue(new TypeError('Failed to fetch'))).toEqual({kind: 'alert', text: expect.stringContaining('Kiểm tra mạng')});
        expect(otpIssue({code: 400, error: 'Email exists already'})).toMatchObject({kind: 'exists'});
        expect(otpIssue(new TurnstileError('unavailable'))).toMatchObject({kind: 'alert'});
    });
});

describe('turnstileField (SPT-194)', () => {
    it('token → {turnstile_token}; unavailable → flag only; failed → rethrown', async () => {
        expect(await turnstileField(async () => 'tok')).toEqual({turnstile_token: 'tok'});
        expect(await turnstileField(async () => { throw new TurnstileError('unavailable'); })).toEqual({turnstile_unavailable: true});
        await expect(turnstileField(async () => { throw new TurnstileError('failed'); })).rejects.toMatchObject({kind: 'failed'});
    });
});

describe('helpers', () => {
    it('clock / digitsOnly', () => {
        expect(clock(42)).toBe('0:42'); expect(clock(60)).toBe('1:00'); expect(clock(-3)).toBe('0:00');
        expect(digitsOnly('48 29-15x99')).toBe('482915');
    });
    it('pending survives F5 only while BE keeps it (30 min)', () => {
        window.sessionStorage.clear();
        const now = Date.now();
        savePending('a@b.vn', 60, 300, now);
        expect(loadPending(now + 1000)?.email).toBe('a@b.vn');
        expect(loadPending(now + 31 * 60_000)).toBeNull();
        expect(window.sessionStorage.getItem('registerOtp')).toBeNull();
    });
});
