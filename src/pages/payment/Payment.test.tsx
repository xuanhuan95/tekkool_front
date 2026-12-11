import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {MemoryRouter, Route, Routes} from 'react-router-dom';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';

import Api from '../../services/api';
import Payment from './Payment';

// The screen that SENDS MONEY out. A break here means the student clicks Pay and SePay rejects it:
//   - reordered fields  = the signature the BE signed no longer matches -> SePay errors
//   - missing field     = also breaks the signature, same result
//   - GET instead of POST = SePay does not accept it
//   - double click      = two orders for one purchase

const PACKAGE = {id: 'P1', name: 'Nâng cao', turns: 10, price: 200000, description: 'Mười lượt'};

// This order is NOT alphabetical — on purpose, so the test goes red if anyone sorts it.
const FIELDS: Array<[string, string]> = [
    ['operation', 'PURCHASE'],
    ['payment_method', 'BANK_TRANSFER'],
    ['order_invoice_number', 'TK123'],
    ['order_amount', '200000'],
    ['currency', 'VND'],
    ['merchant', 'SP-TEST'],
    ['signature', 'chu-ky-da-ky'],
];

let submitCount = 0;
let lastForm: HTMLFormElement | null = null;

beforeEach(() => {
    submitCount = 0;
    lastForm = null;
    // jsdom has not implemented submit() -> attach our own and capture the form to inspect.
    HTMLFormElement.prototype.submit = function (this: HTMLFormElement) {
        submitCount++;
        lastForm = this;
    };
    vi.spyOn(Api, 'get').mockResolvedValue([PACKAGE] as any);
    vi.spyOn(Api, 'post').mockResolvedValue(
        {action_url: 'https://pay-sandbox.sepay.vn/v1/checkout/init', fields: FIELDS} as any);
});

afterEach(() => vi.restoreAllMocks());

const renderPage = () => render(
    <QueryClientProvider client={new QueryClient({defaultOptions: {queries: {retry: false}}})}>
        <MemoryRouter initialEntries={['/payment/P1']}>
            <Routes><Route path='/payment/:packageId' element={<Payment/>}/></Routes>
        </MemoryRouter>
    </QueryClientProvider>);

const payButton = () => screen.getByRole('button', {name: /Thanh toán 200\.000đ/});

/** Fields in the submitted form, in exact DOM order. */
const submittedFields = (): Array<[string, string]> =>
    Array.from(lastForm!.querySelectorAll('input')).map(
        i => [i.name, i.value] as [string, string]);

const clickPay = async () => {
    renderPage();
    await screen.findByText('Nâng cao');
    fireEvent.click(payButton());
    await waitFor(() => expect(submitCount).toBe(1));
};

describe('Payment — pushing the order to SePay', () => {
    it('shows the right package before paying', async () => {
        renderPage();
        await screen.findByText('Nâng cao');
        expect(screen.getByText('+10 lượt')).toBeTruthy();
        expect(screen.getAllByText('200.000đ').length).toBeGreaterThan(0);
    });

    it('keeps field order EXACTLY — reordering breaks the signature', async () => {
        await clickPay();
        expect(submittedFields()).toEqual(FIELDS);
    });

    it('sends every field the BE returned, none dropped', async () => {
        await clickPay();
        expect(submittedFields().length).toBe(FIELDS.length);
        // If signature is dropped, SePay rejects immediately.
        expect(submittedFields().some(([k]) => k === 'signature')).toBe(true);
    });

    it('POSTs to the exact action_url, not GET', async () => {
        await clickPay();
        expect(lastForm!.method.toUpperCase()).toBe('POST');
        expect(lastForm!.action).toBe('https://pay-sandbox.sepay.vn/v1/checkout/init');
    });

    it('sends package_id, NOT the price — the BE must decide the price', async () => {
        await clickPay();
        const [path, body] = (Api.post as any).mock.calls[0];
        expect(path).toBe('payment/checkout');
        expect(body).toEqual({package_id: 'P1'});
        expect(JSON.stringify(body)).not.toMatch(/price|amount/i);
    });

    it('rapid clicks create only ONE order', async () => {
        renderPage();
        await screen.findByText('Nâng cao');
        const button = payButton();
        fireEvent.click(button);
        fireEvent.click(button);
        fireEvent.click(button);
        await waitFor(() => expect(submitCount).toBe(1));
        expect((Api.post as any).mock.calls.length).toBe(1);
    });

    it('on checkout error, tells the user instead of silently pushing on', async () => {
        (Api.post as any).mockRejectedValue({error: 'Gói này đã ngừng bán'});
        renderPage();
        await screen.findByText('Nâng cao');
        fireEvent.click(payButton());
        await screen.findByText('Gói này đã ngừng bán');
        expect(submitCount).toBe(0);
        // After the error is shown the button must be clickable again, not stuck loading.
        expect(payButton().getAttribute('aria-busy')).toBeNull();
    });

    it('unknown package shows an error, no pay button', async () => {
        (Api.get as any).mockResolvedValue([]);
        renderPage();
        await screen.findByText('Không tìm thấy gói này');
        expect(screen.queryByRole('button', {name: /Thanh toán/})).toBeNull();
    });

    it('checkout 400 "chưa mở bán": shows the error, reloads the packages, footer becomes locked + "Chọn gói khác"', async () => {
        let soon = false;
        vi.spyOn(Api, 'get').mockImplementation(async () => [{...PACKAGE, coming_soon: soon}] as any);
        vi.spyOn(Api, 'post').mockImplementation(async () => { soon = true; throw {code: 400, error: 'Gói này chưa mở bán'}; });
        renderPage();
        await screen.findByText('Nâng cao');
        fireEvent.click(payButton());
        await screen.findByText('Chưa tạo được đơn');
        await waitFor(() => expect(screen.getByRole('button', {name: /sắp mở bán, chưa thanh toán được/})).toHaveProperty('disabled', true));
        expect(screen.getByRole('link', {name: 'Chọn gói khác'}).getAttribute('href')).toBe('/packages');
        expect(screen.getAllByText('Sắp mở bán').length).toBeGreaterThan(0);
        expect(screen.queryByRole('button', {name: 'Huỷ'})).toBeNull();
        expect(submitCount).toBe(0);
    });

    it('opening a coming-soon package directly: locked footer, no error box', async () => {
        vi.spyOn(Api, 'get').mockResolvedValue([{...PACKAGE, coming_soon: true}] as any);
        renderPage();
        await screen.findByRole('link', {name: 'Chọn gói khác'});
        expect(screen.getByRole('button', {name: /sắp mở bán, chưa thanh toán được/})).toHaveProperty('disabled', true);
        expect(screen.queryByText('Chưa tạo được đơn')).toBeNull();
        expect(Api.post).not.toHaveBeenCalled();
    });
});
