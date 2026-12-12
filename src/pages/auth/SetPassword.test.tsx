import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {MemoryRouter, Route, Routes} from 'react-router-dom';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';

import Api from '../../services/api';
import {useAuthStore} from '../../stores/authStore';
import {inviteErrorMessage, isInviteInvalid, validatePasswords} from './authLogic';
import {mockApi} from '../manage/testutil';
import SetPassword from './SetPassword';

afterEach(() => vi.restoreAllMocks());
beforeEach(() => useAuthStore.setState({user: null, token: ''}));

const INVALID = {code: 400, reason: 'invite_invalid', error: 'Liên kết đặt mật khẩu đã hết hạn…'};
const STUDENT = {id: 's1', name: 'An', email: 'an@x.vn', group: 'student', token: 'NEW'};
const SUBJECTS = [{id: 'm1', name: 'Toán', exams: 3}, {id: 'm2', name: 'Ngữ văn', exams: 2}, {id: 'm3', name: 'Tiếng Anh', exams: 1}];

const renderPage = (url = '/set-password?token=abc') => render(
    <QueryClientProvider client={new QueryClient({defaultOptions: {queries: {retry: false}}})}>
        <MemoryRouter initialEntries={[url]}><Routes>
            <Route path='/set-password' element={<SetPassword/>}/>
            <Route path='/' element={<p>HOME</p>}/>
        </Routes></MemoryRouter>
    </QueryClientProvider>);

const fill = (pw: string, pw2 = pw) => {
    fireEvent.change(screen.getByLabelText('Mật khẩu mới'), {target: {value: pw}});
    fireEvent.change(screen.getByLabelText('Nhập lại mật khẩu'), {target: {value: pw2}});
    fireEvent.click(screen.getByRole('button', {name: 'Đặt mật khẩu'}));
};

describe('invite error helpers', () => {
    it('tells a dead link from other failures', () => {
        expect(isInviteInvalid(INVALID)).toBe(true);
        expect(isInviteInvalid({code: 400, error: 'Mật khẩu cần ít nhất 8 ký tự'})).toBe(false);
        expect(inviteErrorMessage({code: 429})).toContain('quá nhiều lần');
        expect(inviteErrorMessage({})).toContain('Không kết nối');
    });
    it('uses the sign-up password rules', () => {
        expect(validatePasswords('1234567', '1234567').password).toContain('8 ký tự');
        expect(validatePasswords('12345678', '1234567').password2).toContain('chưa khớp');
        expect(validatePasswords('12345678', '12345678')).toEqual({});
    });
});

describe('SetPassword (SPT-183)', () => {
    it('shows the expired screen for a dead link, token sent in the body', async () => {
        const {post} = mockApi({}, {'user/invite_check': () => { throw INVALID; }});
        renderPage();
        expect(await screen.findByRole('heading', {name: 'Link đã hết hạn'})).toBeTruthy();
        expect(post).toHaveBeenCalledWith('user/invite_check', {invite_token: 'abc'});
        expect(screen.queryByLabelText('Mật khẩu mới')).toBeNull();
    });

    it('a URL with no token is expired without calling BE', async () => {
        const {post} = mockApi();
        renderPage('/set-password');
        expect(await screen.findByRole('heading', {name: 'Link đã hết hạn'})).toBeTruthy();
        expect(post).not.toHaveBeenCalled();
    });

    it('offline while checking offers a retry instead of "expired"', async () => {
        mockApi({}, {'user/invite_check': () => { throw {}; }});
        renderPage();
        expect(await screen.findByText(/Không kết nối được máy chủ/)).toBeTruthy();
        expect(screen.queryByRole('heading', {name: 'Link đã hết hạn'})).toBeNull();
    });

    it('rejects a short password locally, then signs in with the returned token', async () => {
        const {post} = mockApi({'me/profile': {exam_subjects: ['m1', 'm2', 'm3']}},
            {'user/invite_check': {email: 'an***@x.vn'}, 'user/invite_set_password': STUDENT});
        renderPage();
        expect(await screen.findByText('an***@x.vn')).toBeTruthy();
        fill('1234567');
        expect(await screen.findByText('Mật khẩu cần ít nhất 8 ký tự.')).toBeTruthy();
        expect(post).not.toHaveBeenCalledWith('user/invite_set_password', expect.anything());
        fill('matkhau123');
        expect(await screen.findByRole('heading', {name: 'Đã đặt mật khẩu'})).toBeTruthy();
        expect(post).toHaveBeenCalledWith('user/invite_set_password', {invite_token: 'abc', password: 'matkhau123'});
        expect(useAuthStore.getState().token).toBe('NEW');
        fireEvent.click(screen.getByRole('button', {name: 'Vào trang chủ'}));
        expect(await screen.findByText('HOME')).toBeTruthy();
    });

    it('a student with no exam subjects picks them before the home page', async () => {
        const {post} = mockApi({'me/profile': {exam_subjects: []}, 'user/exam_subjects_options': SUBJECTS},
            {'user/invite_check': {email: 'an***@x.vn'}, 'user/invite_set_password': STUDENT, 'me/update_exam_subjects': {exam_subjects: ['m1', 'm2', 'm3']}});
        renderPage();
        await screen.findByText('an***@x.vn');
        fill('matkhau123');
        expect(await screen.findByRole('heading', {name: 'Chọn môn em thi'})).toBeTruthy();
        const next = await screen.findByRole('button', {name: /Vào trang chủ/});
        expect(next).toHaveAttribute('disabled');   // fewer than 3 picked
        for (const s of SUBJECTS) fireEvent.click(await screen.findByText(s.name));
        await waitFor(() => expect(next).not.toHaveAttribute('disabled'));
        fireEvent.click(next);
        await waitFor(() => expect(post).toHaveBeenCalledWith('me/update_exam_subjects', {exam_subjects: ['m1', 'm2', 'm3']}));
        expect(await screen.findByRole('heading', {name: 'Đã đặt mật khẩu'})).toBeTruthy();
    });

    it('a link that dies between check and submit ends on the expired screen', async () => {
        mockApi({}, {'user/invite_check': {email: 'an***@x.vn'}, 'user/invite_set_password': () => { throw INVALID; }});
        renderPage();
        await screen.findByText('an***@x.vn');
        fill('matkhau123');
        expect(await screen.findByRole('heading', {name: 'Link đã hết hạn'})).toBeTruthy();
    });

    it('signs another account out first, then checks the link', async () => {
        useAuthStore.setState({user: {id: 'a1', name: 'Admin', email: 'a@x.vn', group: 'admin'}, token: 'OLD'});
        const calls: string[] = [];
        const {get} = mockApi({'session/logout': () => { calls.push('logout'); return {}; }, 'session/init': () => { calls.push('init'); return {id: 'VISITOR', user: null}; }},
            {'user/invite_check': () => { calls.push('check'); return {email: 'an***@x.vn'}; }});
        renderPage();
        expect(await screen.findByText('an***@x.vn')).toBeTruthy();
        expect(calls).toEqual(['logout', 'init', 'check']);
        expect(get).toHaveBeenCalledWith('session/logout');
        expect(useAuthStore.getState().user).toBeNull();
        expect(Api.post).toHaveBeenCalledTimes(1);
    });
});
