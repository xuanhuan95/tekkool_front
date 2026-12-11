import {afterEach, describe, expect, it, vi} from 'vitest';
import {fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {MemoryRouter, Route, Routes} from 'react-router-dom';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';

import StudentDetail from './StudentDetail';
import Users from './Users';
import {parseGrantTurns} from './GrantTurnsDialog';
import {notify} from '../../components/ui';
import {mockApi, renderAt} from './testutil';

afterEach(() => vi.restoreAllMocks());

const U = (i: number, over: object = {}) => ({
    id: 'u' + i, name: 'HS ' + i, email: `hs${i}@x.vn`, role: 'student', group: 'student', locked: false,
    must_change_password: false, status: 'active', created_at: '2026-09-08T03:00:00', last_login_at: null,
    turns_remaining: 7, manageable: true, ...over,
});
const page = (from: number, n: number) => ({
    items: Array.from({length: n}, (_, k) => U(from + k)), total: 300, page: 1, limit: 20, counts: {student: 300, teacher: 0, admin: 0},
});
const DETAIL = {...U(1, {email: 'hs.demo@viettestpro.vn'}), turns: {bought: 18, used: 11, remaining: 7},
    orders: [], order_counts: {paid: 0, pending: 0, failed: 0}, submissions: {count: 1, exams: 1, last_at: null}};
const GRANTS = [
    {invoice_number: 'GR2', date: '2026-12-11T07:20:00', turns: 3, note: 'Bù lỗi mạng'},
    {invoice_number: 'GR1', date: '2026-12-05T02:30:00', turns: 5, note: 'Tester đợt 1'},
];

const renderDetail = () => render(
    <QueryClientProvider client={new QueryClient({defaultOptions: {queries: {retry: false}}})}>
        <MemoryRouter initialEntries={['/manage/users/u1']}>
            <Routes><Route path='/manage/users/:id' element={<StudentDetail/>}/></Routes>
        </MemoryRouter>
    </QueryClientProvider>);

describe('parseGrantTurns', () => {
    it('accepts whole numbers 1–50 only', () => {
        expect(parseGrantTurns('1')).toBe(1);
        expect(parseGrantTurns(' 50 ')).toBe(50);
        for (const bad of ['', '0', '51', '60', '1.5', '-3', 'abc', '1e1']) expect(parseGrantTurns(bad)).toBeNull();
    });
});

describe('Tặng lượt — một học sinh (SPT-174)', () => {
    it('lists the grants, relabels "đã nhận", and shows the empty line', async () => {
        mockApi({'admin_users/detail/': DETAIL, 'admin_users/grants/': GRANTS});
        const {unmount} = renderDetail();
        const aside = within(await screen.findByRole('complementary', {name: 'Chi tiết học sinh'}));
        expect(aside.getByText('đã nhận')).toBeTruthy();
        expect(await aside.findByText('Lượt không hết hạn · 8 lượt được tặng.')).toBeTruthy();
        const list = within(aside.getByRole('list', {name: 'Lượt đã tặng'}));
        expect(list.getAllByRole('listitem').map(li => li.textContent)).toEqual(
            ['Bù lỗi mạng11/12/2026 · 14:20+3 lượt', 'Tester đợt 105/12/2026 · 09:30+5 lượt']);   // newest first, as the API sends
        unmount();
        mockApi({'admin_users/detail/': DETAIL, 'admin_users/grants/': []});
        renderDetail();
        expect(await screen.findByText('Chưa tặng lượt nào.')).toBeTruthy();
        expect(screen.getByText('Lượt không hết hạn.')).toBeTruthy();
    });

    it('checks 1–50 and the note on submit, focuses the first bad field, and sends nothing', async () => {
        const api = mockApi({'admin_users/detail/': DETAIL, 'admin_users/grants/': GRANTS});
        renderDetail();
        fireEvent.click(await screen.findByRole('button', {name: 'Tặng lượt'}));
        const dlg = within(screen.getByRole('dialog', {name: 'Tặng lượt'}));
        const turns = dlg.getByLabelText('Số lượt');
        expect((turns as HTMLInputElement).value).toBe('');
        fireEvent.change(turns, {target: {value: '60'}});
        fireEvent.click(dlg.getByRole('button', {name: 'Tặng'}));
        expect(dlg.getByText('Số lượt phải là số nguyên từ 1 đến 50.')).toBeTruthy();
        expect(dlg.getByText('Nhập ghi chú trước khi tặng.')).toBeTruthy();
        expect(turns.getAttribute('aria-invalid')).toBe('true');
        expect(document.activeElement).toBe(turns);
        fireEvent.change(dlg.getByLabelText('Ghi chú'), {target: {value: '   '}});   // spaces are not a note
        fireEvent.click(dlg.getByRole('button', {name: 'Tặng'}));
        expect(dlg.getByText('Nhập ghi chú trước khi tặng.')).toBeTruthy();
        fireEvent.change(turns, {target: {value: '3'}});                              // typing clears that field's error
        expect(dlg.queryByText('Số lượt phải là số nguyên từ 1 đến 50.')).toBeNull();
        expect(api.post).not.toHaveBeenCalled();
    });

    it('locks the fields while sending, ignores a second click, then closes with a toast and reloads', async () => {
        const toast = vi.spyOn(notify, 'success').mockImplementation(() => 'x');
        let done: (v: unknown) => void = () => {};
        const api = mockApi({'admin_users/detail/': DETAIL, 'admin_users/grants/': GRANTS},
            {'admin_users/grant_turns/': () => new Promise(r => { done = r; })});
        renderDetail();
        fireEvent.click(await screen.findByRole('button', {name: 'Tặng lượt'}));
        const dlg = within(screen.getByRole('dialog', {name: 'Tặng lượt'}));
        fireEvent.change(dlg.getByLabelText('Số lượt'), {target: {value: '3'}});
        fireEvent.change(dlg.getByLabelText('Ghi chú'), {target: {value: ' Bù lỗi mạng '}});
        fireEvent.click(dlg.getByRole('button', {name: 'Tặng'}));
        await waitFor(() => expect(dlg.getByRole('button', {name: 'Đang tặng…'})).toBeTruthy());
        fireEvent.click(dlg.getByRole('button', {name: 'Đang tặng…'}));
        expect(api.post).toHaveBeenCalledTimes(1);
        expect(api.post).toHaveBeenCalledWith('admin_users/grant_turns/u1', {turns: 3, note: 'Bù lỗi mạng'});
        expect(dlg.getByLabelText('Số lượt')).toBeDisabled();
        expect(dlg.getByLabelText('Ghi chú')).toBeDisabled();
        expect(dlg.getByRole('button', {name: 'Huỷ'})).toBeDisabled();
        fireEvent.keyDown(document, {key: 'Escape'});
        expect(screen.getByRole('dialog', {name: 'Tặng lượt'})).toBeTruthy();         // Esc does not close while sending
        done({invoice_number: 'GR3', turns: 3, remaining: 10});
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(toast).toHaveBeenCalledWith('Đã tặng 3 lượt cho hs.demo@viettestpro.vn', 'Còn lại 10 lượt.');
    });

    it('shows the server message, keeps the typed values, and opens empty next time', async () => {
        mockApi({'admin_users/detail/': DETAIL, 'admin_users/grants/': GRANTS},
            {'admin_users/grant_turns/': new Error('Chỉ Admin mới được làm thao tác này')});
        renderDetail();
        fireEvent.click(await screen.findByRole('button', {name: 'Tặng lượt'}));
        const dlg = within(screen.getByRole('dialog', {name: 'Tặng lượt'}));
        fireEvent.change(dlg.getByLabelText('Số lượt'), {target: {value: '4'}});
        fireEvent.change(dlg.getByLabelText('Ghi chú'), {target: {value: 'x'}});
        fireEvent.click(dlg.getByRole('button', {name: 'Tặng'}));
        expect(await dlg.findByRole('alert')).toHaveTextContent('Chỉ Admin mới được làm thao tác này');
        expect((dlg.getByLabelText('Số lượt') as HTMLInputElement).value).toBe('4');
        fireEvent.click(dlg.getByRole('button', {name: 'Huỷ'}));
        expect(screen.queryByRole('dialog')).toBeNull();
        fireEvent.click(screen.getByRole('button', {name: 'Tặng lượt'}));
        const again = within(screen.getByRole('dialog', {name: 'Tặng lượt'}));
        expect((again.getByLabelText('Số lượt') as HTMLInputElement).value).toBe('');
        expect(again.queryByRole('alert')).toBeNull();
    });
});

describe('Tặng lượt — nhiều học sinh (SPT-174)', () => {
    const list = (path: string) => {
        const p = Number(/page=(\d+)/.exec(path)?.[1] || 1);
        return {...page((p - 1) * 20 + 1, 20), page: p};
    };
    const counter = () => screen.getByText(/^Đã chọn/);
    const pickPages = async (n: number) => {
        for (let p = 1; p <= n; p++) {
            fireEvent.click(await screen.findByLabelText('Chọn tất cả học sinh đang hiện'));
            await waitFor(() => expect(counter()).toHaveTextContent(`Đã chọn ${p * 20} học sinh`));
            if (p < n) {
                fireEvent.click(screen.getByRole('button', {name: 'Sau →'}));
                await screen.findByLabelText('Chọn HS ' + (p * 20 + 1));
            }
        }
    };

    it('keeps the picked students across pages; the header box is indeterminate with part of the page picked', async () => {
        mockApi({'admin_users/list': list});
        renderAt(<Users/>, '/manage/users');
        const head = await screen.findByLabelText('Chọn tất cả học sinh đang hiện') as HTMLInputElement;
        expect(screen.queryByText(/Đã chọn/)).toBeNull();
        fireEvent.click(screen.getByLabelText('Chọn HS 1'));
        expect(counter()).toHaveTextContent('Đã chọn 1 học sinh');
        expect(head.indeterminate).toBe(true);
        fireEvent.click(head);                                       // some picked → pick the whole page
        expect(counter()).toHaveTextContent('Đã chọn 20 học sinh');
        expect(head.checked).toBe(true);
        fireEvent.click(screen.getByRole('button', {name: 'Sau →'}));
        await screen.findByLabelText('Chọn HS 21');
        expect((screen.getByLabelText('Chọn HS 21') as HTMLInputElement).checked).toBe(false);
        fireEvent.click(screen.getByLabelText('Chọn HS 21'));
        expect(counter()).toHaveTextContent('Đã chọn 21 học sinh');   // page 1's 20 are still counted
        fireEvent.click(screen.getByRole('button', {name: '← Trước'}));
        expect((await screen.findByLabelText('Chọn HS 1') as HTMLInputElement).checked).toBe(true);
        fireEvent.click(screen.getByRole('button', {name: 'Bỏ chọn'}));
        expect(screen.queryByText(/Đã chọn/)).toBeNull();
    });

    it('over 100: the button is locked (still focusable) with the reason, and opens nothing', async () => {
        mockApi({'admin_users/list': list});
        renderAt(<Users/>, '/manage/users');
        await pickPages(5);                                          // exactly 100 is allowed
        const btn = screen.getByRole('button', {name: 'Tặng lượt'});
        expect(btn.getAttribute('aria-disabled')).toBeNull();
        fireEvent.click(screen.getByRole('button', {name: 'Sau →'}));
        fireEvent.click(await screen.findByLabelText('Chọn HS 101'));
        expect(counter()).toHaveTextContent('Đã chọn 101 học sinh');
        expect(btn.getAttribute('aria-disabled')).toBe('true');
        expect(btn).not.toBeDisabled();
        expect(screen.getByText('Mỗi lần tặng tối đa 100 học sinh. Bỏ chọn bớt 1 học sinh để tặng.')).toBeTruthy();
        expect(btn.getAttribute('aria-describedby')).toBe(screen.getByText(/Mỗi lần tặng tối đa/).id);
        fireEvent.click(btn);
        expect(screen.queryByRole('dialog')).toBeNull();
        fireEvent.click(screen.getByLabelText('Chọn HS 101'));
        expect(screen.queryByText(/Mỗi lần tặng tối đa/)).toBeNull();
        expect(btn.getAttribute('aria-disabled')).toBeNull();
    });

    const openDialog = async (api: ReturnType<typeof mockApi>) => {
        renderAt(<Users/>, '/manage/users');
        fireEvent.click(await screen.findByLabelText('Chọn tất cả học sinh đang hiện'));
        fireEvent.click(screen.getByRole('button', {name: 'Tặng lượt'}));
        const dlg = within(screen.getByRole('dialog', {name: 'Tặng lượt cho 20 học sinh'}));
        fireEvent.change(dlg.getByLabelText('Số lượt mỗi học sinh'), {target: {value: '5'}});
        fireEvent.change(dlg.getByLabelText('Ghi chú'), {target: {value: 'Tester đợt 1'}});
        expect(api.post).not.toHaveBeenCalled();
        return dlg;
    };

    it('names the first three, totals the turns, then toasts and clears the picks when everyone got them', async () => {
        const toast = vi.spyOn(notify, 'success').mockImplementation(() => 'x');
        const api = mockApi({'admin_users/list': list}, {'admin_users/grant_turns_bulk': (_: string, b: any) =>
            ({granted: b.user_ids.map((id: string) => ({user_id: id, email: id + '@x', invoice_number: 'GR' + id, remaining: 5})), failed: []})});
        const dlg = await openDialog(api);
        expect(dlg.getByText(/và 17 học sinh khác/)).toBeTruthy();
        expect(dlg.getByText('hs1@x.vn')).toBeTruthy();
        expect(dlg.getByText('100 lượt')).toBeTruthy();               // 5 × 20
        fireEvent.click(dlg.getByRole('button', {name: 'Tặng cho 20 học sinh'}));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect((api.post.mock.calls[0][1] as any).user_ids).toHaveLength(20);
        expect(api.post.mock.calls[0][1]).toMatchObject({turns: 5, note: 'Tester đợt 1'});
        expect(toast).toHaveBeenCalledWith('Đã tặng 5 lượt cho 20/20 học sinh', 'Tổng 100 lượt · Tester đợt 1');
        expect(screen.queryByText(/Đã chọn/)).toBeNull();
    });

    it('partial result: keeps the dialog, lists who failed (id when the email is null), clears the picks', async () => {
        const api = mockApi({'admin_users/list': list}, {'admin_users/grant_turns_bulk': {
            granted: Array.from({length: 18}, (_, i) => ({user_id: 'u' + i, email: 'e@x', invoice_number: 'G' + i, remaining: 5})),
            failed: [{user_id: 'u7', email: 'hs7@x.vn', reason: 'Không phải tài khoản học sinh'},
                {user_id: 'abcdef123456', email: null, reason: 'Không tìm thấy tài khoản'}]}});
        const dlg = await openDialog(api);
        fireEvent.click(dlg.getByRole('button', {name: 'Tặng cho 20 học sinh'}));
        const res = within(await screen.findByRole('dialog', {name: 'Kết quả tặng lượt'}));
        expect(res.getByText('18/20')).toBeTruthy();
        expect(res.getByRole('alert')).toHaveTextContent('2 học sinh không nhận được');
        expect(res.getByText('hs7@x.vn · Không phải tài khoản học sinh')).toBeTruthy();
        expect(res.getByText('ID …123456 · Không tìm thấy tài khoản')).toBeTruthy();
        expect(screen.queryByText(/Đã chọn/)).toBeNull();
        fireEvent.click(res.getByRole('button', {name: 'Đóng'}));
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('a rejected request keeps the picks and shows the message', async () => {
        const api = mockApi({'admin_users/list': list}, {'admin_users/grant_turns_bulk': new Error('Mỗi lần chỉ tặng tối đa 100 học sinh')});
        const dlg = await openDialog(api);
        fireEvent.click(dlg.getByRole('button', {name: 'Tặng cho 20 học sinh'}));
        expect(await dlg.findByRole('alert')).toHaveTextContent('Mỗi lần chỉ tặng tối đa 100 học sinh');
        fireEvent.click(dlg.getByRole('button', {name: 'Huỷ'}));
        expect(counter()).toHaveTextContent('Đã chọn 20 học sinh');
    });
});
