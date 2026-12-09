import {afterEach, describe, expect, it, vi} from 'vitest';
import {fireEvent, screen, waitFor, within} from '@testing-library/react';

const {success, error} = vi.hoisted(() => ({success: vi.fn(), error: vi.fn()}));
vi.mock('../../components/ui/toast', async orig => ({...(await orig<object>()), notify: {success, error}}));

import Users from './Users';
import {mockApi, renderAt} from './testutil';

afterEach(() => vi.restoreAllMocks());

const ROW = (email: string, at = '2026-12-07T07:32:00') => ({email, blocked_at: at, reason: 'otp_wrong_limit'});
const LIST = {items: [ROW('lan@x.vn'), ROW('huy@y.com', '2026-12-06T02:05:00')], total: 2, page: 1, limit: 20};
const STUDENTS = {items: [], total: 0, page: 1, limit: 20, counts: {student: 0, teacher: 0, admin: 1}};

describe('Admin › Học sinh › Email bị chặn (SPT-167)', () => {
    it('the tab shows the count, lists emails with the reason and time, and "Mở chặn" asks first', async () => {
        const api = mockApi({'admin_register_block/list': LIST, 'admin_users/list': STUDENTS}, {'admin_register_block/unblock': {email: 'lan@x.vn', unblocked: true}});
        renderAt(<Users/>, '/manage/users?tab=blocked');
        const table = within(await screen.findByRole('table'));
        expect(screen.getByRole('tab', {name: 'Email bị chặn (2)', selected: true})).toBeInTheDocument();
        expect(table.getByText('lan@x.vn')).toBeInTheDocument();
        expect(table.getAllByText('Nhập sai mã 5 lần')).toHaveLength(2);
        expect(table.getByText('14:32 · 07/12/2026')).toBeInTheDocument();
        expect(screen.getByText('2 email đang bị chặn')).toBeInTheDocument();

        fireEvent.click(table.getAllByRole('button', {name: 'Mở chặn'})[0]);
        const dlg = within(await screen.findByRole('dialog'));
        expect(dlg.getByText('Mở chặn email này?')).toBeInTheDocument();
        expect(api.post).not.toHaveBeenCalled();                       // nothing happens before the confirm
        fireEvent.click(dlg.getByRole('button', {name: 'Mở chặn'}));
        await waitFor(() => expect(api.post).toHaveBeenCalledWith('admin_register_block/unblock', {email: 'lan@x.vn'}));
        await waitFor(() => expect(success).toHaveBeenCalledWith('Đã mở chặn lan@x.vn'));
    });

    it('Huỷ closes without calling the API', async () => {
        const api = mockApi({'admin_register_block/list': LIST});
        renderAt(<Users/>, '/manage/users?tab=blocked');
        fireEvent.click((await screen.findAllByRole('button', {name: 'Mở chặn'}))[0]);
        fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', {name: 'Huỷ'}));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(api.post).not.toHaveBeenCalled();
    });

    it('empty list and empty search result use their own sentences', async () => {
        const api = mockApi({'admin_register_block/list': (p: string) => p.includes('q=zzz')
            ? {items: [], total: 0, page: 1, limit: 20} : {items: [], total: 0, page: 1, limit: 20}});
        renderAt(<Users/>, '/manage/users?tab=blocked');
        expect(await screen.findByText('Không có email nào đang bị chặn đăng ký')).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText('Tìm theo email'), {target: {value: 'zzz'}});
        expect(await screen.findByText('Không có email bị chặn khớp tìm kiếm')).toBeInTheDocument();
        expect(api.get).toHaveBeenCalledWith('admin_register_block/list?q=zzz&page=1&limit=20');
    });

    it('load error shows the error state, not a blank page', async () => {
        mockApi({'admin_register_block/list': new Error('Chỉ Admin mới được làm thao tác này')});
        renderAt(<Users/>, '/manage/users?tab=blocked');
        expect(await screen.findByText('Không tải được danh sách email bị chặn')).toBeInTheDocument();
    });

    it('switching tabs: Học sinh tab keeps its table and shows the blocked count', async () => {
        mockApi({'admin_register_block/list': LIST, 'admin_users/list': STUDENTS});
        renderAt(<Users/>, '/manage/users');
        fireEvent.click(await screen.findByRole('tab', {name: 'Email bị chặn (2)'}));
        expect(await screen.findByLabelText('Tìm theo email')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('tab', {name: 'Học sinh'}));
        expect(await screen.findByLabelText('Tìm kiếm')).toBeInTheDocument();
    });
});
