import {beforeEach, describe, expect, it, vi} from 'vitest';
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react';

import {Editor} from './Editor';
import {SHORTCUTS, fromMathlive, inShortScript} from './MathDialog';

// MathLive needs a real browser (shadow DOM, layout): the dialog test drives a fake field instead.
const insert = vi.fn();
const focus = vi.fn();
const exec = vi.fn();
let field: Record<string, unknown>;
const lastMath = (fn: ReturnType<typeof vi.fn>) => fn.mock.calls[fn.mock.calls.length - 1][0] as string;
beforeEach(() => { insert.mockClear(); focus.mockClear(); exec.mockClear(); });
vi.mock('mathlive', () => {
    // the dialog appends the element to the page, so the fake is a real <div> with the few methods we use
    function MathfieldElement() {
        const div = document.createElement('div');
        const el = div as unknown as Record<string, unknown>;
        el.value = '';
        el.insert = (s: string, o?: object) => { insert(s, o); el.value = (el.value as string) + s.replace('#@', 'x').replace(/#\?/g, '\\placeholder{}'); div.dispatchEvent(new Event('input')); return true; };
        el.executeCommand = (c: string) => { exec(c); return true; };
        field = el;
        el.focus = focus;
        return el;
    }
    return {MathfieldElement};
});

const openMath = async (ui = <Editor/>, name = 'Chèn công thức') => {
    const r = render(ui);
    fireEvent.click(screen.getByRole('button', {name: 'Chèn công thức'}));
    const dlg = await screen.findByRole('dialog', {name});
    await waitFor(() => expect(dlg.querySelector('.tt-math-field')!.childElementCount).toBe(1));
    return {dlg, ...r};
};
const insertBtn = (dlg: HTMLElement, name = 'Chèn công thức') => within(dlg).getAllByRole('button', {name}).pop()!;

describe('Editor toolbar variants (DS-Editor)', () => {
    it('student: Σ, no image button; teacher (default): Σ and image button; disableStyle: no toolbar', () => {
        const {rerender} = render(<Editor variant='student'/>);
        expect(screen.getByRole('button', {name: 'Chèn công thức'})).toBeInTheDocument();
        expect(screen.queryByRole('button', {name: 'Chèn ảnh'})).toBeNull();
        rerender(<Editor/>);
        expect(screen.getByRole('button', {name: 'Chèn ảnh'})).toBeInTheDocument();
        expect(screen.getByRole('button', {name: 'Chèn công thức'})).toBeInTheDocument();
        rerender(<Editor disableStyle/>);
        expect(screen.queryByRole('toolbar')).toBeNull();
    });

    it('every toolbar button is named (aria-label + tooltip) and the phone "…" toggles the extra group', () => {
        render(<Editor variant='student'/>);
        const bar = screen.getByRole('toolbar', {name: 'Định dạng'});
        for (const b of bar.querySelectorAll('button')) {
            expect(b.getAttribute('aria-label')).toBeTruthy();
            expect(b.getAttribute('data-tip')).toBe(b.getAttribute('aria-label'));
        }
        const more = screen.getByRole('button', {name: 'Thêm công cụ'});
        expect(bar.className).not.toContain('open');
        fireEvent.click(more);
        expect(bar.className).toContain('open');
    });


    it('Σ opens straight onto the field, focused (no "Bàn phím" tab); a template inserts at the caret and the formula lands as span[data-latex]', async () => {
        const onChange = vi.fn();
        const {dlg} = await openMath(<Editor variant='student' onChange={onChange}/>);
        expect(focus).toHaveBeenCalled();
        expect(within(dlg).queryByRole('tab', {name: 'Bàn phím'})).toBeNull();
        expect(within(dlg).getByRole('tab', {name: 'Toán'})).toHaveAttribute('aria-selected', 'true');
        expect(insertBtn(dlg)).toBeDisabled();
        fireEvent.click(within(dlg).getByRole('button', {name: 'Căn bậc hai'}));
        await waitFor(() => expect(insert).toHaveBeenCalledWith('\\sqrt{#@}', expect.objectContaining({focus: true})));
        // the fake field holds what was inserted (#@ -> x)
        await act(async () => { fireEvent.click(insertBtn(dlg)); });
        expect(dlg).not.toBeInTheDocument();
        await waitFor(() => expect(onChange).toHaveBeenCalled(), {timeout: 3000});
        expect(lastMath(onChange)).toContain('data-latex="\\sqrt{x}"');
    });

    it('còn ô trống: hiện "Còn n ô trống" và nút "Chèn công thức" tắt; điền xong thì bật', async () => {
        const {dlg} = await openMath();
        fireEvent.click(within(dlg).getByRole('button', {name: 'Phân số'}));
        await waitFor(() => expect(within(dlg).getByText(/Còn 1 ô trống/)).toBeInTheDocument());
        expect(insertBtn(dlg)).toBeDisabled();
        const field = dlg.querySelector('.tt-math-field')!.firstElementChild as unknown as {value: string};
        field.value = '\\frac{x}{y}';
        fireEvent(field as unknown as Element, new Event('input'));
        await waitFor(() => expect(within(dlg).queryByText(/ô trống/)).toBeNull());
        expect(insertBtn(dlg)).toBeEnabled();
    });

    it('Nâng cao (LaTeX): đóng sẵn, bấm mới mở ô mã; sửa mã thì ô trực quan đổi theo', async () => {
        const {dlg} = await openMath();
        expect(within(dlg).queryByLabelText(/Mã LaTeX/)).toBeNull();
        const more = within(dlg).getByRole('button', {name: /Nâng cao/});
        expect(more).toHaveAttribute('aria-expanded', 'false');
        fireEvent.click(more);
        expect(more).toHaveAttribute('aria-expanded', 'true');
        fireEvent.change(within(dlg).getByLabelText(/Mã LaTeX/), {target: {value: 'a^2'}});
        expect((dlg.querySelector('.tt-math-field')!.firstElementChild as unknown as {value: string}).value).toBe('a^2');
        expect(insertBtn(dlg)).toBeEnabled();
    });

    it('sửa công thức cũ (đọc từ Word): "Sửa công thức" / "Lưu công thức", mở ở ô trực quan, lưu giữ nguyên latex', async () => {
        const onChange = vi.fn();
        const {container} = render(<Editor text='<p>Cho <span data-latex="x^2+1"></span></p>' onChange={onChange}/>);
        fireEvent.click(container.querySelector('span[data-latex]')!);
        const dlg = await screen.findByRole('dialog', {name: 'Sửa công thức'});
        await waitFor(() => expect(dlg.querySelector('.tt-math-field')!.childElementCount).toBe(1));
        expect((dlg.querySelector('.tt-math-field')!.firstElementChild as unknown as {value: string}).value).toBe('x^2+1');
        await act(async () => { fireEvent.click(within(dlg).getByRole('button', {name: 'Lưu công thức'})); });
        await waitFor(() => expect(onChange).toHaveBeenCalled(), {timeout: 3000});
        expect(lastMath(onChange)).toContain('data-latex="x^2+1"');
    });

    it('công thức Hoá học có sẵn mở thẳng ở chế độ Hoá học, không còn dòng "Mã lưu"', async () => {
        const {container} = render(<Editor text={'<p><span data-latex="\\ce{H2O}"></span></p>'}/>);
        fireEvent.click(container.querySelector('span[data-latex]')!);
        const dlg = await screen.findByRole('dialog', {name: 'Sửa công thức'});
        expect(within(dlg).getByRole('tab', {name: 'Hoá học'})).toHaveAttribute('aria-selected', 'true');
        expect(within(dlg).getByLabelText('Công thức hoá học')).toHaveValue('H2O');
        expect(within(dlg).queryByText(/Mã lưu/)).toBeNull();
    });
});

describe('Hộp chèn bảng và hộp công thức (SPT-116 vòng sửa)', () => {
    it('lưới 8×8: bấm ô đặt nhãn "n hàng × m cột" và chèn đúng cỡ', async () => {
        const {container} = render(<Editor/>);
        fireEvent.click(screen.getByRole('button', {name: 'Chèn bảng'}));
        const dlg = await screen.findByRole('dialog', {name: 'Chèn bảng'});
        fireEvent.click(within(dlg).getByRole('button', {name: '4 hàng × 2 cột'}));
        expect(within(dlg).getByText('4 hàng × 2 cột')).toBeInTheDocument();
        fireEvent.click(within(dlg).getByRole('button', {name: 'Chèn bảng'}));
        await waitFor(() => expect(container.querySelectorAll('table tr')).toHaveLength(4));
        expect(container.querySelectorAll('table tr:first-child th')).toHaveLength(2);
    });

    it('công thức sai (thiếu }): hiện lỗi cụ thể và nút "Chèn công thức" tắt', async () => {
        render(<Editor/>);
        fireEvent.click(screen.getByRole('button', {name: 'Chèn công thức'}));
        const dlg = await screen.findByRole('dialog', {name: 'Chèn công thức'});
        fireEvent.click(within(dlg).getByRole('button', {name: /Nâng cao/}));
        fireEvent.change(within(dlg).getByLabelText(/Mã LaTeX/), {target: {value: '\\frac{a}{b'}});
        expect(within(dlg).getByRole('alert')).toHaveTextContent('Thiếu dấu } ở cuối');
        expect(within(dlg).getAllByRole('button', {name: 'Chèn công thức'}).pop()).toBeDisabled();
    });

    it('lệnh hệ thống không hiểu: báo bằng lời thường, nút "Lưu công thức" tắt', async () => {
        const {container} = render(<Editor text={'<p><span data-latex="\\overparen{AB}"></span></p>'}/>);
        fireEvent.click(container.querySelector('span[data-latex]')!);
        const dlg = await screen.findByRole('dialog', {name: 'Sửa công thức'});
        expect(within(dlg).getByRole('alert')).toHaveTextContent('Hệ thống chưa hiểu lệnh “\\overparen”');
        expect(within(dlg).getByRole('button', {name: 'Lưu công thức'})).toBeDisabled();
    });
});

describe('Gõ công thức kiểu Word (SPT-156 vòng sửa 2)', () => {
    it('B2: dx / ee / ii của MathLive được đổi về d, e, i thường để KaTeX hiểu', async () => {
        expect(fromMathlive('f\\left(x\\right)\\differentialD x')).toBe('f\\left(x\\right)\\mathrm{d}x');
        expect(fromMathlive('\\exponentialE^{x}+\\imaginaryI')).toBe('e^{x}+i');
        const onChange = vi.fn();
        const {dlg} = await openMath(<Editor variant='student' onChange={onChange}/>);
        await act(async () => { field.value = 'y=\\differentialD x'; (field as unknown as HTMLElement).dispatchEvent(new Event('input')); });
        expect(within(dlg).queryByRole('alert')).toBeNull();
        expect(insertBtn(dlg)).toBeEnabled();
    });

    it('B3, N4: log, int, sum chỉ ra ký hiệu, không kèm ô trống hay chỉ số', async () => {
        expect(SHORTCUTS).toEqual({log: '\\log', int: '\\int', sum: '\\sum'});
        await openMath(<Editor variant='student'/>);
        expect(field.inlineShortcuts).toMatchObject(SHORTCUTS);
    });

    it('N3: toán tử gõ trong chỉ số / mũ một ký tự thì thoát ra ngoài trước', async () => {
        expect(['x_1', 'x^{2}', 'a_n', '\\int_0^1', 'x_\\alpha'].every(inShortScript)).toBe(true);
        expect(['x', 'x_{12}', 'x^2y', '\\frac{a}{b}'].some(inShortScript)).toBe(false);
        await openMath(<Editor variant='student'/>);
        const press = (key: string) => fireEvent.keyDown(field as unknown as HTMLElement, {key});
        Object.assign(field, {value: 'x_1', position: 3, lastOffset: 4});
        press('+');
        expect(exec).toHaveBeenCalledWith('moveToNextChar');
        exec.mockClear();
        press('a'); // a letter stays in the script
        Object.assign(field, {value: 'x_{12}'}); press('+'); // two characters: stays
        Object.assign(field, {value: 'x_1', position: 4}); press('+'); // already outside
        expect(exec).not.toHaveBeenCalled();
    });
});
