import {afterEach, describe, expect, it, vi} from 'vitest';
import {fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {MemoryRouter, Route, Routes} from 'react-router-dom';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';

import StudentDetail from './StudentDetail';
import AddStudentsDialog, {MAX_ADD, splitEmails} from './AddStudentsDialog';
import {AccountBadge} from './shared';
import {notify} from '../../components/ui';
import {mockApi, renderAt} from './testutil';

afterEach(() => vi.restoreAllMocks());

const PREVIEW = {
    new: [{email: 'an@gmail.com', name: 'an'}, {email: 'binh@gmail.com', name: 'Trần Bình'}],
    existing: [{email: 'hs.demo@x.vn', role: 'student'}, {email: 'gv@x.vn', role: 'teacher'}],
    invalid: [{email: 'sai@gmail', reason: 'Email không hợp lệ'}, {email: 'spam@x.vn', reason: 'Email bị chặn'}],
};

describe('splitEmails', () => {
    it('splits on newline, comma, semicolon, space and tab; lowercases; merges repeats', () => {
        const r = splitEmails('A@x.vn, b@x.vn;c@x.vn\nB@X.vn\t d@x.vn\n\n');
        expect(r.emails).toEqual(['a@x.vn', 'b@x.vn', 'c@x.vn', 'd@x.vn']);
        expect(r.merged).toBe(1);
        expect(splitEmails('  \n ').emails).toEqual([]);
    });
});

describe('AddStudentsDialog (SPT-183)', () => {
    it('blocks "Xem trước" over 100 emails and says how many to drop', () => {
        const {post} = mockApi();
        renderAt(<AddStudentsDialog onClose={() => {}}/>);
        const big = Array.from({length: MAX_ADD + 20}, (_, i) => `hs${i}@x.vn`).join('\n');
        fireEvent.change(screen.getByLabelText('Email học sinh'), {target: {value: big}});
        expect(screen.getByText('Có 120 email, mỗi lần thêm tối đa 100. Bớt 20 email rồi xem trước.')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', {name: 'Xem trước'}));
        expect(post).not.toHaveBeenCalled();
    });

    it('empty box asks for at least one email', () => {
        renderAt(<AddStudentsDialog onClose={() => {}}/>);
        fireEvent.click(screen.getByRole('button', {name: 'Xem trước'}));
        expect(screen.getByText('Dán ít nhất một email.')).toBeTruthy();
    });

    it('paste → 3 groups → added with every mail sent: closes and notifies', async () => {
        const onClose = vi.fn();
        const toast = vi.spyOn(notify, 'success').mockReturnValue('' as never);
        const {post} = mockApi({}, {
            'admin_users/add_students_preview': PREVIEW,
            'admin_users/add_students': {created: [{email: 'an@gmail.com', user_id: '1'}, {email: 'binh@gmail.com', user_id: '2'}], mail_failed: [], skipped: PREVIEW.existing.map(e => ({email: e.email, reason: 'Đã có tài khoản'}))},
        });
        renderAt(<AddStudentsDialog onClose={onClose}/>);
        fireEvent.change(screen.getByLabelText('Email học sinh'), {target: {value: 'an@gmail.com, AN@gmail.com\nbinh@gmail.com'}});
        fireEvent.click(screen.getByRole('button', {name: 'Xem trước'}));
        expect(await screen.findByText('Sẽ thêm')).toBeTruthy();
        expect(screen.getByText('Đã có tài khoản')).toBeTruthy();
        expect(screen.getByText('Email sai hoặc bị chặn')).toBeTruthy();
        expect(screen.getByText('an')).toBeTruthy();
        expect(screen.getByText('Tài khoản giáo viên')).toBeTruthy();
        expect(screen.getByText(/Đã gộp 1 email lặp/)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', {name: 'Thêm 2 học sinh'}));
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(toast).toHaveBeenCalledWith('Đã thêm 2 học sinh', 'Mail mời đã gửi cho 2 em. Bỏ qua 2 email.');
        expect(post).toHaveBeenCalledWith('admin_users/add_students', {emails: 'an@gmail.com, AN@gmail.com\nbinh@gmail.com'});
    });

    it('"Sửa danh sách" keeps the pasted text; with nothing new the add button is locked', async () => {
        const {post} = mockApi({}, {'admin_users/add_students_preview': {new: [], existing: PREVIEW.existing, invalid: []}});
        renderAt(<AddStudentsDialog onClose={() => {}}/>);
        fireEvent.change(screen.getByLabelText('Email học sinh'), {target: {value: 'hs.demo@x.vn'}});
        fireEvent.click(screen.getByRole('button', {name: 'Xem trước'}));
        expect(await screen.findByText('Không có email mới để thêm.')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', {name: 'Thêm 0 học sinh'}));
        expect(post).toHaveBeenCalledTimes(1);   // only the preview
        fireEvent.click(screen.getByRole('button', {name: 'Sửa danh sách'}));
        expect((screen.getByLabelText('Email học sinh') as HTMLTextAreaElement).value).toBe('hs.demo@x.vn');
    });

    it('mail failures keep the dialog open and list the emails', async () => {
        mockApi({}, {
            'admin_users/add_students_preview': PREVIEW,
            'admin_users/add_students': {created: [{email: 'an@gmail.com', user_id: '1'}], mail_failed: [{email: 'binh@gmail.com', user_id: '2'}],
                skipped: [{email: 'spam@x.vn', reason: 'Email bị chặn'}]},
        });
        renderAt(<AddStudentsDialog onClose={() => {}}/>);
        fireEvent.change(screen.getByLabelText('Email học sinh'), {target: {value: 'an@gmail.com\nbinh@gmail.com'}});
        fireEvent.click(screen.getByRole('button', {name: 'Xem trước'}));
        fireEvent.click(await screen.findByRole('button', {name: 'Thêm 2 học sinh'}));
        const alert = within(await screen.findByRole('alert'));
        expect(alert.getByText('1 em chưa nhận được mail')).toBeTruthy();
        expect(alert.getByText('binh@gmail.com')).toBeTruthy();
        expect(screen.getByText('Bỏ qua 1 email')).toBeTruthy();
        expect(screen.getByText('Email bị chặn')).toBeTruthy();
    });

    it('double click on "Thêm N học sinh" sends one request and keeps the first result', async () => {
        const {post} = mockApi({}, {
            'admin_users/add_students_preview': PREVIEW,
            'admin_users/add_students': {created: [{email: 'an@gmail.com', user_id: '1'}], mail_failed: [{email: 'binh@gmail.com', user_id: '2'}], skipped: []},
        });
        renderAt(<AddStudentsDialog onClose={() => {}}/>);
        fireEvent.change(screen.getByLabelText('Email học sinh'), {target: {value: 'an@gmail.com\nbinh@gmail.com'}});
        fireEvent.click(screen.getByRole('button', {name: 'Xem trước'}));
        const btn = await screen.findByRole('button', {name: 'Thêm 2 học sinh'});
        fireEvent.click(btn);
        fireEvent.click(btn);
        expect(await screen.findByText('1 em chưa nhận được mail')).toBeTruthy();
        expect(post.mock.calls.filter(c => c[0] === 'admin_users/add_students')).toHaveLength(1);
    });
});

describe('Chưa kích hoạt (SPT-183)', () => {
    it('badge: pending shows grey "Chưa kích hoạt", a locked account stays locked', () => {
        const {rerender} = renderAt(<AccountBadge status='never_logged_in' pending/>);
        expect(screen.getByText('Chưa kích hoạt')).toBeTruthy();
        rerender(<AccountBadge status='locked' pending/>);
        expect(screen.getByText('Đã khoá')).toBeTruthy();
    });

    const DETAIL = {id: 'u1', name: 'An', email: 'an@gmail.com', role: 'student', group: 'student', locked: false, must_change_password: false,
        status: 'never_logged_in', invite_pending: true, created_at: '2026-12-11T02:00:00', last_login_at: null, turns_remaining: 0, manageable: true,
        turns: {bought: 0, used: 0, remaining: 0}, orders: [], order_counts: {paid: 0, pending: 0, failed: 0}, submissions: {count: 0, exams: 0, last_at: null}};

    it('detail swaps "Đặt lại mật khẩu" for "Gửi lại mail mời" and reports the result', async () => {
        const toast = vi.spyOn(notify, 'success').mockReturnValue('' as never);
        const {post} = mockApi({'admin_users/detail/': DETAIL, 'admin_users/grants/': []},
            {'admin_users/resend_invite/': {...DETAIL, mail_sent: true}});
        render(<QueryClientProvider client={new QueryClient({defaultOptions: {queries: {retry: false}}})}>
            <MemoryRouter initialEntries={['/manage/users/u1']}><Routes><Route path='/manage/users/:id' element={<StudentDetail/>}/></Routes></MemoryRouter>
        </QueryClientProvider>);
        fireEvent.click(await screen.findByRole('button', {name: 'Gửi lại mail mời'}));
        await waitFor(() => expect(toast).toHaveBeenCalledWith('Đã gửi lại mail mời', expect.any(String)));
        expect(post).toHaveBeenCalledWith('admin_users/resend_invite/u1', {});
        expect(screen.queryByRole('button', {name: 'Đặt lại mật khẩu'})).toBeNull();
    });

    it('double click on "Gửi lại mail mời" sends one request', async () => {
        const {post} = mockApi({'admin_users/detail/': DETAIL, 'admin_users/grants/': []}, {'admin_users/resend_invite/': {...DETAIL, mail_sent: true}});
        render(<QueryClientProvider client={new QueryClient({defaultOptions: {queries: {retry: false}}})}>
            <MemoryRouter initialEntries={['/manage/users/u1']}><Routes><Route path='/manage/users/:id' element={<StudentDetail/>}/></Routes></MemoryRouter>
        </QueryClientProvider>);
        const btn = await screen.findByRole('button', {name: 'Gửi lại mail mời'});
        fireEvent.click(btn);
        fireEvent.click(btn);
        await waitFor(() => expect(post).toHaveBeenCalledWith('admin_users/resend_invite/u1', {}));
        expect(post.mock.calls.filter(c => String(c[0]).startsWith('admin_users/resend_invite/'))).toHaveLength(1);
    });
});
