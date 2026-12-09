import {describe, it, expect, vi, beforeEach} from 'vitest';

const post = vi.hoisted(() => vi.fn());
vi.mock('../../services/api', () => ({default: {post}, setToken: vi.fn()}));

import {GOOGLE_MESSAGES, googleClientId, googleError, googleSession, needsSignup} from './google';

describe('googleError: BE reason → screen state', () => {
    it.each([
        ['google_unverified', 'unverified'],
        ['locked', 'locked'],
        ['google_not_allowed', 'not_allowed'],
        ['google_invalid', 'invalid'],
        ['google_unavailable', 'offline'],
        ['google_disabled', 'offline'],
    ])('%s → %s', (reason, kind) => {
        const g = googleError({code: 403, reason, error: 'raw BE text'});
        expect(g.kind).toBe(kind);
        expect(g.message).toBe(GOOGLE_MESSAGES[kind as keyof typeof GOOGLE_MESSAGES]);
    });
    it('staff e-mail gets the generic frame, never a role', () => {
        expect(googleError({code: 403, reason: 'google_not_allowed'}).message)
            .toBe('Không đăng nhập được bằng Google. Hãy đăng nhập bằng email và mật khẩu.');
    });
    it('no code (network) → offline; coded error without reason → BE text', () => {
        expect(googleError(new TypeError('Failed to fetch')).kind).toBe('offline');
        expect(googleError({code: 400, error: 'Hãy đồng ý Điều khoản'})).toEqual({kind: null, message: 'Hãy đồng ý Điều khoản'});
    });
});

describe('googleSession', () => {
    beforeEach(() => post.mockReset());
    it('step 1 sends only the credential; step 2 re-sends the SAME one with subjects and agree:true', async () => {
        post.mockResolvedValueOnce({need_signup: true, name: 'A', email: 'a@gmail.com'}).mockResolvedValueOnce({id: 'u', token: 't'});
        const r = await googleSession('CRED', vi.fn());
        expect(needsSignup(r)).toBe(true);
        await googleSession('CRED', vi.fn(), {exam_subjects: ['a', 'b', 'c']});
        expect(post).toHaveBeenNthCalledWith(1, 'session/google', {credential: 'CRED'});
        expect(post).toHaveBeenNthCalledWith(2, 'session/google', {credential: 'CRED', exam_subjects: ['a', 'b', 'c'], agree: true});
    });
    it('renews a dead anonymous session once (400 without reason) and retries', async () => {
        const renew = vi.fn().mockResolvedValue(undefined);
        post.mockRejectedValueOnce({code: 400, error: 'Token is not valid'}).mockResolvedValueOnce({id: 'u', token: 't'});
        await googleSession('C', renew);
        expect(renew).toHaveBeenCalledTimes(1);
        expect(post).toHaveBeenCalledTimes(2);
    });
    it('google_invalid (400 with reason) is not retried', async () => {
        const renew = vi.fn();
        post.mockRejectedValueOnce({code: 400, reason: 'google_invalid'});
        await expect(googleSession('C', renew)).rejects.toEqual({code: 400, reason: 'google_invalid'});
        expect(renew).not.toHaveBeenCalled();
        expect(post).toHaveBeenCalledTimes(1);
    });
});

describe('googleClientId', () => {
    it('is empty when VITE_GOOGLE_CLIENT_ID is not set', () => {
        expect(googleClientId()).toBe('');
    });
});
