import {afterEach, describe, expect, it, vi} from 'vitest';
import {fireEvent, screen, waitFor} from '@testing-library/react';

import Settings from './Settings';
import {mockApi, renderAt} from './testutil';
import {dmyHm, fmtCount, vnDmyHm, giftBody, needsConfirm, validateGift} from './giftForm';
import type {GiftForm} from './giftForm';

afterEach(() => vi.restoreAllMocks());

const F: GiftForm = {enabled: true, turns: '3', mode: 'window', from: '2026-12-20T08:00', to: '2026-12-31T23:59'};
const EXAM = {enabled: false, updated_at: null, updated_by: null};
const OFF = {enabled: false, turns: 1, mode: 'until_off', start: null, end: null, status: 'off', received_accounts: 0, granted_turns: 0, updated_at: null, updated_by: null};
const ON = {...OFF, enabled: true, turns: 3, mode: 'window', start: '2026-12-15T00:00:00+07:00', end: '2026-12-31T23:59:59+07:00', status: 'on',
    received_accounts: 1024, granted_turns: 384, updated_at: '2026-12-14T14:30:00', updated_by: {id: 'a', name: 'admin@viettestpro.vn'}};

describe('signup gift helpers (SPT-197)', () => {
    it('validates turns 1-50 integer', () => {
        for (const t of ['', '0', '51', '60', '1.5', 'abc', '-2']) expect(validateGift({...F, turns: t}).turns).toBe('Nhập số nguyên từ 1 đến 50.');
        for (const t of ['1', '50', '3']) expect(validateGift({...F, turns: t}).turns).toBeUndefined();
    });
    it('window needs both ends and Đến after Từ; until_off ignores them', () => {
        expect(validateGift({...F, from: ''}).from).toBe('Chọn ngày và giờ bắt đầu.');
        expect(validateGift({...F, to: ''}).to).toBe('Chọn ngày và giờ kết thúc.');
        expect(validateGift({...F, to: '2026-12-10T23:59'}).to).toBe('“Đến” phải sau “Từ”.');
        expect(validateGift({...F, to: F.from}).to).toBeDefined();
        expect(validateGift(F)).toEqual({});
        expect(validateGift({...F, mode: 'until_off', from: '', to: ''})).toEqual({});
    });
    it('sends Từ with :00 and Đến with :59; until_off sends null', () => {
        expect(giftBody(F)).toEqual({enabled: true, turns: 3, mode: 'window', start: '2026-12-20T08:00:00', end: '2026-12-31T23:59:59'});
        expect(giftBody({...F, mode: 'until_off'})).toMatchObject({start: null, end: null});
    });
    it('confirms only Tắt → Bật', () => {
        expect(needsConfirm(OFF as any, F)).toBe(true);
        expect(needsConfirm(OFF as any, {...F, enabled: false})).toBe(false);
        expect(needsConfirm(ON as any, F)).toBe(false);
    });
    it('formats', () => {
        expect(dmyHm('2026-12-15T00:00:00+07:00')).toBe('15/12/2026 00:00');
        expect(vnDmyHm('2026-12-14T14:30:00')).toBe('14/12/2026 21:30');
        expect(fmtCount(1024)).toBe('1.024');
        expect(fmtCount(128)).toBe('128');
    });
});

describe('Settings · Tặng lượt khi đăng ký (SPT-197)', () => {
    const gets = (gift: unknown) => ({'admin_settings/exam_mode_2027': EXAM, 'admin_settings/signup_gift': gift});

    it('shows status and numbers of the SAVED config', async () => {
        mockApi(gets(ON));
        renderAt(<Settings/>);
        await screen.findByText('Đang tặng');
        expect(screen.getByText('Kết thúc lúc 31/12/2026 23:59')).toBeTruthy();
        expect(screen.getByText('1.024')).toBeTruthy();
        expect(screen.getByText('admin@viettestpro.vn')).toBeTruthy();
        expect(screen.getByText(/14\/12\/2026 21:30/)).toBeTruthy();
    });

    it('invalid form: error under the field, nothing posted, no dialog', async () => {
        const {post} = mockApi(gets(OFF));
        renderAt(<Settings/>);
        await screen.findByText('Đang tắt');
        fireEvent.change(screen.getByLabelText('Số lượt tặng mỗi tài khoản'), {target: {value: '60'}});
        fireEvent.click(screen.getByRole('button', {name: 'Lưu'}));
        await screen.findByText('Nhập số nguyên từ 1 đến 50.');
        expect(post).not.toHaveBeenCalled();
    });

    it('Tắt → Bật asks first; Huỷ posts nothing, Bật posts the whole form', async () => {
        const save = vi.fn(() => ({...ON, status: 'on'}));
        const {post} = mockApi(gets(OFF), {'admin_settings/set_signup_gift': save});
        renderAt(<Settings/>);
        await screen.findByText('Đang tắt');
        fireEvent.click(screen.getAllByRole('switch')[1]);
        fireEvent.click(screen.getByRole('button', {name: 'Lưu'}));
        await screen.findByText('Bật tặng lượt khi đăng ký?');
        expect(post).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', {name: 'Huỷ'}));
        await waitFor(() => expect(screen.queryByText('Bật tặng lượt khi đăng ký?')).toBeNull());
        expect(post).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', {name: 'Lưu'}));
        fireEvent.click(await screen.findByRole('button', {name: 'Bật'}));
        await waitFor(() => expect(save).toHaveBeenCalledWith('admin_settings/set_signup_gift',
            {enabled: true, turns: 1, mode: 'until_off', start: null, end: null}));
        await screen.findByText('Đang tặng');
    });

    it('turning off saves straight away (no dialog)', async () => {
        const save = vi.fn(() => ({...ON, enabled: false, status: 'off'}));
        mockApi(gets(ON), {'admin_settings/set_signup_gift': save});
        renderAt(<Settings/>);
        await screen.findByText('Đang tặng');
        fireEvent.click(screen.getAllByRole('switch')[1]);
        fireEvent.click(screen.getByRole('button', {name: 'Lưu'}));
        await waitFor(() => expect(save).toHaveBeenCalledWith('admin_settings/set_signup_gift',
            {enabled: false, turns: 3, mode: 'window', start: '2026-12-15T00:00:00', end: '2026-12-31T23:59:59'}));
        expect(screen.queryByText('Bật tặng lượt khi đăng ký?')).toBeNull();
    });

    it('load error shows retry', async () => {
        mockApi({'admin_settings/exam_mode_2027': EXAM});
        renderAt(<Settings/>);
        await screen.findByText('Không tải được cài đặt tặng lượt');
    });
});
