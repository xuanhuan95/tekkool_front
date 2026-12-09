import {describe, it, expect, vi, beforeEach, afterEach} from 'vitest';
import {fireEvent, render, screen, within} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';

const {get, post} = vi.hoisted(() => ({get: vi.fn(), post: vi.fn()}));
vi.mock('../../services/api', async importOriginal => ({...await importOriginal<object>(), default: {get, post}}));

import App from '../App';
import Register from '../auth/Register';
import Login from '../auth/Login';
import LegalPage from './LegalPage';
import {useAuthStore} from '../../stores/authStore';
import {renderAt} from '../hs/testUtils';

beforeEach(() => {
    get.mockReset(); post.mockReset();
    window.scrollTo = vi.fn() as never;
    useAuthStore.setState({token: '', user: null, ready: false});
});
afterEach(() => vi.unstubAllEnvs());

describe('3 trang pháp lý mở được (SPT-162)', () => {
    it.each([
        ['/terms', 'Điều khoản sử dụng'],
        ['/privacy', 'Chính sách bảo mật'],
        ['/contact', 'Liên hệ hỗ trợ'],
    ])('%s mở được khi chưa đăng nhập', async (path, title) => {
        get.mockRejectedValue({error: 'offline'}); // không có phiên: App rơi về màn khách
        render(<MemoryRouter initialEntries={[path]}><App/></MemoryRouter>);
        expect(await screen.findByRole('heading', {level: 1, name: title})).toBeInTheDocument();
        expect(screen.queryByLabelText('Mật khẩu')).toBeNull(); // không bị đẩy về Đăng nhập
    });

    it('mở được khi đã đăng nhập', async () => {
        get.mockResolvedValue({id: 't', user: {group: 'student', name: 'A'}});
        render(<MemoryRouter initialEntries={['/privacy']}><App/></MemoryRouter>);
        expect(await screen.findByRole('heading', {level: 1, name: 'Chính sách bảo mật'})).toBeInTheDocument();
    });

    it('mở thẳng /privacy#s4 thì cuộn tới mục 4, không về đầu trang', () => {
        const spy = vi.fn();
        Element.prototype.scrollIntoView = spy;
        render(<MemoryRouter initialEntries={['/privacy#s4']}><LegalPage page='privacy'/></MemoryRouter>);
        expect(spy.mock.instances[0]).toBe(document.getElementById('s4'));
        expect(window.scrollTo).not.toHaveBeenCalled();
    });

    it('nút trên thanh: khách là "Đăng nhập", đã đăng nhập là "Trang chủ" (link /)', () => {
        const {unmount} = render(<MemoryRouter><LegalPage page='terms'/></MemoryRouter>);
        expect(screen.getByRole('link', {name: 'Đăng nhập'})).toHaveAttribute('href', '/');
        unmount();
        useAuthStore.setState({token: 't', user: {group: 'student', name: 'A'} as never});
        render(<MemoryRouter><LegalPage page='terms'/></MemoryRouter>);
        expect(screen.queryByRole('link', {name: 'Đăng nhập'})).toBeNull();
        expect(screen.getByRole('link', {name: 'Trang chủ'})).toHaveAttribute('href', '/');
    });

    it('mục lục trỏ đúng mục (id khớp href)', () => {
        render(<MemoryRouter initialEntries={['/terms']}><LegalPage page='terms'/></MemoryRouter>);
        const toc = screen.getByRole('navigation', {name: 'Mục lục'});
        const links = within(toc).getAllByRole('link');
        expect(links).toHaveLength(14);
        for (const a of links) {
            const el = document.getElementById(a.getAttribute('href')!.slice(1));
            expect(el?.tagName).toBe('H2');
            expect(el?.textContent).toBe(a.textContent);
        }
    });
});

describe('email / điện thoại hỗ trợ lấy từ env', () => {
    const show = (page: 'contact' | 'privacy') =>
        render(<MemoryRouter><LegalPage page={page}/></MemoryRouter>);

    it('có env thì hiện ở Liên hệ và Chính sách (mục quyền của bạn)', () => {
        vi.stubEnv('VITE_SUPPORT_EMAIL', 'ho-tro@example.vn');
        vi.stubEnv('VITE_SUPPORT_PHONE', '0900000000');
        const {unmount} = show('contact');
        expect(screen.getByText('ho-tro@example.vn')).toBeInTheDocument();
        expect(screen.getByText('0900000000')).toBeInTheDocument();
        unmount();
        show('privacy');
        expect(screen.getByText(/Gửi yêu cầu tới ho-tro@example\.vn từ email đăng ký/)).toBeInTheDocument();
    });

    it('thiếu env thì ẩn ô, không hiện "undefined" và không còn email cũ', () => {
        vi.stubEnv('VITE_SUPPORT_EMAIL', '');
        vi.stubEnv('VITE_SUPPORT_PHONE', '');
        const {unmount, container} = show('contact');
        expect(screen.queryByText('Email hỗ trợ')).toBeNull();
        expect(screen.queryByText('Điện thoại / Zalo')).toBeNull();
        expect(screen.getByText('Giờ hỗ trợ')).toBeInTheDocument(); // ô không phụ thuộc env vẫn hiện
        expect(container.textContent).not.toMatch(/undefined|gmail|\{email\}/);
        unmount();
        const p = show('privacy');
        expect(screen.getByText(/^Gửi yêu cầu từ email đăng ký tài khoản\./)).toBeInTheDocument();
        expect(p.container.textContent).not.toMatch(/undefined|gmail|\{email\}/);
    });
});

describe('ô đồng ý ở Đăng ký', () => {
    it('link mở tab mới và bấm không đổi trạng thái ô tick', () => {
        renderAt('/register', [['/register', <Register/>]]);
        const box = screen.getByRole('checkbox') as HTMLInputElement;
        for (const [name, href] of [['điều khoản sử dụng', '/terms'], ['chính sách bảo mật', '/privacy']]) {
            const a = screen.getByRole('link', {name});
            expect(a).toHaveAttribute('href', href);
            expect(a).toHaveAttribute('target', '_blank');
            expect(a).toHaveAttribute('rel', expect.stringContaining('noopener'));
            fireEvent.click(a);
            expect(box.checked).toBe(false);
        }
        fireEvent.click(box);
        fireEvent.click(screen.getByRole('link', {name: 'điều khoản sử dụng'}));
        expect(box.checked).toBe(true);
    });

    it('chân khung có 3 link pháp lý, Đăng nhập cũng có', () => {
        renderAt('/', [['/', <Login/>]]);
        const nav = screen.getByRole('navigation', {name: 'Thông tin pháp lý'});
        expect(within(nav).getAllByRole('link').map(a => a.getAttribute('href'))).toEqual(['/terms', '/privacy', '/contact']);
    });
});
