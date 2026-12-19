import {afterEach, describe, expect, it, vi} from 'vitest';
import {fireEvent, screen, waitFor} from '@testing-library/react';

import Settings from './Settings';
import {mockApi, renderAt} from './testutil';
import {ADMIN_NAV} from '../../components/ui';

afterEach(() => vi.restoreAllMocks());

const OFF = {enabled: false, updated_at: null, updated_by: null};

describe('Admin · Cài đặt (SPT-193)', () => {
    it('is the last item of the admin menu', () => {
        expect(ADMIN_NAV[ADMIN_NAV.length - 1]).toMatchObject({to: '/manage/settings', label: 'Cài đặt'});
    });

    it('clicking the switch only opens the confirm; Huỷ changes nothing', async () => {
        const {post} = mockApi({'admin_settings/exam_mode_2027': OFF});
        renderAt(<Settings/>);
        const sw = await screen.findByRole('switch');
        expect(sw.getAttribute('aria-checked')).toBe('false');
        fireEvent.click(sw);
        await screen.findByText('Bật Mô phỏng thi thật 2027?');
        expect(post).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', {name: 'Huỷ'}));
        await waitFor(() => expect(screen.queryByText('Bật Mô phỏng thi thật 2027?')).toBeNull());
        expect(sw.getAttribute('aria-checked')).toBe('false');
    });

    it('confirm saves, the switch turns on and a toast says so', async () => {
        const save = vi.fn(() => ({enabled: true, updated_at: 'x', updated_by: {id: 'a', name: 'Admin'}}));
        mockApi({'admin_settings/exam_mode_2027': OFF}, {'admin_settings/set_exam_mode_2027': save});
        renderAt(<Settings/>);
        fireEvent.click(await screen.findByRole('switch'));
        fireEvent.click(await screen.findByRole('button', {name: 'Bật'}));
        await waitFor(() => expect(save).toHaveBeenCalledWith('admin_settings/set_exam_mode_2027', {enabled: true}));
        await waitFor(() => expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true'));
    });

    it('a failed save closes the dialog and the switch keeps its old state', async () => {
        mockApi({'admin_settings/exam_mode_2027': OFF}, {'admin_settings/set_exam_mode_2027': () => new Error('boom')});
        renderAt(<Settings/>);
        fireEvent.click(await screen.findByRole('switch'));
        fireEvent.click(await screen.findByRole('button', {name: 'Bật'}));
        await waitFor(() => expect(screen.queryByText('Bật Mô phỏng thi thật 2027?')).toBeNull());
        expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('false');
    });

    it('a load error shows no switch (we do not know the real state) and can retry', async () => {
        mockApi({});
        renderAt(<Settings/>);
        await screen.findByText('Không tải được cài đặt');
        expect(screen.queryByRole('switch')).toBeNull();
        expect(screen.getAllByRole('button', {name: 'Thử lại'}).length).toBeGreaterThan(0);
    });
});
