import {describe, it, expect, vi, beforeEach, afterEach} from 'vitest';
import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {MemoryRouter, Route, Routes} from 'react-router-dom';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';

const {get, post} = vi.hoisted(() => ({get: vi.fn(), post: vi.fn()}));
vi.mock('../../services/api', () => ({default: {get, post}, setToken: vi.fn()}));

import Login from './Login';
import Register from './Register';
import {useAuthStore} from '../../stores/authStore';

type Cfg = {callback: (r: {credential?: string}) => void};
const gis = {accounts: {id: {initialize: vi.fn(), renderButton: vi.fn()}}};
const credential = async (c = 'CRED') => {
    await waitFor(() => expect(gis.accounts.id.renderButton).toHaveBeenCalled());
    (gis.accounts.id.initialize.mock.calls.slice(-1)[0][0] as Cfg).callback({credential: c});
};

function show(ui: JSX.Element, path = '/') {
    render(<QueryClientProvider client={new QueryClient({defaultOptions: {queries: {retry: false}}})}>
        <MemoryRouter initialEntries={[path]}><Routes>
            <Route path='/' element={<Login/>}/><Route path='/register' element={<Register/>}/>
            <Route path='/manage' element={<p>ADMIN HOME</p>}/>
        </Routes>{ui}</MemoryRouter></QueryClientProvider>);
}

describe('Google sign-in (SPT-166)', () => {
    beforeEach(() => {
        post.mockReset(); get.mockReset(); gis.accounts.id.initialize.mockClear(); gis.accounts.id.renderButton.mockClear();
        useAuthStore.setState({user: null, token: ''});
        get.mockResolvedValue([{id: 'a', name: 'Toán', exams: 3}, {id: 'b', name: 'Vật lý', exams: 1}, {id: 'c', name: 'Hóa học', exams: 1}]);
        (window as unknown as {google: unknown}).google = gis;
    });
    afterEach(() => { vi.unstubAllEnvs(); delete (window as unknown as {google?: unknown}).google; });

    it('without VITE_GOOGLE_CLIENT_ID: no Google button, no "hoặc" rule — the screen is as before', () => {
        show(<></>);
        expect(screen.queryByRole('separator')).toBeNull();
        expect(gis.accounts.id.renderButton).not.toHaveBeenCalled();
    });

    it('with the id: GIS button on Login (continue_with) and Register (signup_with), then "hoặc"', async () => {
        vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'cid.apps.googleusercontent.com');
        show(<></>);
        await waitFor(() => expect(gis.accounts.id.renderButton).toHaveBeenCalled());
        expect(gis.accounts.id.initialize.mock.calls[0][0]).toMatchObject({client_id: 'cid.apps.googleusercontent.com'});
        expect(gis.accounts.id.renderButton.mock.calls[0][1]).toMatchObject({text: 'continue_with', theme: 'outline', size: 'large', locale: 'vi'});
        expect(screen.getByRole('separator')).toHaveTextContent('hoặc');
    });

    it('register uses signup_with', async () => {
        vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'cid');
        show(<></>, '/register');
        await waitFor(() => expect(gis.accounts.id.renderButton).toHaveBeenCalled());
        expect(gis.accounts.id.renderButton.mock.calls[0][1]).toMatchObject({text: 'signup_with'});
    });

    it('linked account: token stored and goes home, no toast / alert', async () => {
        vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'cid');
        post.mockResolvedValue({id: 'u1', name: 'QT', email: 'a@b.vn', group: 'admin', token: 'NEW'});
        show(<></>);
        await credential();
        await waitFor(() => expect(screen.getByText('ADMIN HOME')).toBeInTheDocument());
        expect(useAuthStore.getState().token).toBe('NEW');
        expect(post).toHaveBeenCalledWith('session/google', {credential: 'CRED'});
    });

    it('need_signup → first-time screen; create re-sends the same credential with subjects + agree', async () => {
        vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'cid');
        post.mockResolvedValueOnce({need_signup: true, name: 'Nguyễn Minh Anh', email: 'minhanh@gmail.com'})
            .mockResolvedValueOnce({id: 'u1', name: 'Minh Anh', email: 'minhanh@gmail.com', group: 'admin', token: 'T2'});
        show(<></>);
        await credential('CRED-1');
        expect(await screen.findByText('Tạo tài khoản bằng Google')).toBeInTheDocument();
        expect(screen.getByText('minhanh@gmail.com')).toBeInTheDocument();
        const create = await screen.findByRole('button', {name: 'Tạo tài khoản'});
        expect(create).toBeEnabled();   // always live, like sign-up step 1
        fireEvent.click(create);
        expect((await screen.findAllByText(/Chọn thêm 3 môn/)).length).toBeGreaterThan(0);   // picker note, nothing sent
        expect(post).toHaveBeenCalledTimes(1);
        expect(screen.getByText('Cần đồng ý điều khoản để tạo tài khoản.')).toBeInTheDocument();
        for (const n of ['Toán', 'Vật lý', 'Hóa học']) fireEvent.click(await screen.findByRole('button', {name: n}));
        fireEvent.click(create);   // subjects ok, agree still off: only the agree error remains, nothing sent
        expect(screen.getByText('Cần đồng ý điều khoản để tạo tài khoản.')).toBeInTheDocument();
        expect(post).toHaveBeenCalledTimes(1);
        fireEvent.click(screen.getByRole('checkbox'));
        expect(screen.queryByText('Cần đồng ý điều khoản để tạo tài khoản.')).toBeNull();
        fireEvent.click(create);
        await waitFor(() => expect(screen.getByText('ADMIN HOME')).toBeInTheDocument());
        expect(post).toHaveBeenLastCalledWith('session/google', {credential: 'CRED-1', exam_subjects: ['a', 'b', 'c'], agree: true});
    });

    it('"← Dùng cách đăng nhập khác" returns to the Google button', async () => {
        vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'cid');
        post.mockResolvedValue({need_signup: true, name: 'A B', email: 'a@gmail.com'});
        show(<></>);
        await credential();
        fireEvent.click(await screen.findByText('← Dùng cách đăng nhập khác'));
        expect(await screen.findByText('Chào bạn quay lại!')).toBeInTheDocument();
    });

    it('credential expired between the two steps (google_invalid) → back to login with the retry message', async () => {
        vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'cid');
        post.mockResolvedValueOnce({need_signup: true, name: 'A B', email: 'a@gmail.com'})
            .mockRejectedValueOnce({code: 400, reason: 'google_invalid', error: 'x'});
        show(<></>);
        await credential();
        for (const n of ['Toán', 'Vật lý', 'Hóa học']) fireEvent.click(await screen.findByRole('button', {name: n}));
        fireEvent.click(screen.getByRole('checkbox'));
        fireEvent.click(screen.getByRole('button', {name: 'Tạo tài khoản'}));
        expect(await screen.findByRole('alert')).toHaveTextContent('Bấm lại nút Google');
        expect(screen.getByText('Chào bạn quay lại!')).toBeInTheDocument();
    });

    it.each([
        ['google_unverified', /chưa xác minh email/],
        ['locked', /Tài khoản của bạn đã bị khoá/],
        ['google_not_allowed', /Không đăng nhập được bằng Google/],
        ['google_unavailable', /Không kết nối được/],
    ])('%s shows the alert frame at the top of the form', async (reason, text) => {
        vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'cid');
        post.mockRejectedValue({code: 403, reason, error: 'raw'});
        show(<></>);
        await credential();
        expect(await screen.findByRole('alert')).toHaveTextContent(text);
        // typing in a field clears it
        fireEvent.change(screen.getByLabelText('Email'), {target: {value: 'x'}});
        expect(screen.queryByRole('alert')).toBeNull();
    });
});
