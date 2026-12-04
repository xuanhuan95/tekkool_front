import {beforeEach, describe, expect, it, vi} from 'vitest';
import {act, cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react';

import {Editor} from './Editor';
import {SHORTCUTS, atScriptEnd, toKatex, wordShortcuts} from './MathDialog';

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

    it('SPT-157: while the Σ dialog is open the caller onBlur waits; with no dialog it runs', async () => {
        const onBlur = vi.fn();
        const {container} = render(<Editor onBlur={onBlur}/>);
        const pm = container.querySelector('.ProseMirror')!;
        act(() => { fireEvent.blur(pm); });
        expect(onBlur).toHaveBeenCalledTimes(1);
        fireEvent.click(screen.getByRole('button', {name: 'Chèn công thức'}));
        await screen.findByRole('dialog', {name: 'Chèn công thức'});
        act(() => { fireEvent.blur(pm); });
        expect(onBlur).toHaveBeenCalledTimes(1);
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

describe('Gõ công thức kiểu Word (SPT-156 vòng sửa 3)', () => {
    const type = async (latex: string) => {
        cleanup();
        const {dlg} = await openMath(<Editor variant='student'/>);
        await act(async () => { field.value = latex; (field as unknown as HTMLElement).dispatchEvent(new Event('input')); });
        return dlg;
    };

    it('V2-d, V2-e: dx, dy, ee, ii, dt, jj không còn là shortcut (gõ ra chữ thường); lim, prod chỉ ra ký hiệu', async () => {
        const base = {dx: {value: '\\differentialD x'}, ee: {value: '\\exponentialE'}, ii: {value: '\\imaginaryI'}, dy: 1, dt: 1, jj: 1, lim: '\\lim_{#?\\to#?}', prod: '\\prod_{#?}^{#?}', pi: '\\pi'};
        expect(wordShortcuts(base)).toEqual({...SHORTCUTS, pi: '\\pi'});
        expect(SHORTCUTS).toEqual({log: '\\log', int: '\\int', sum: '\\sum', lim: '\\lim', prod: '\\prod', '\u2206': '\\Delta', '\u2202': '\\partial'});
        await openMath(<Editor variant='student'/>);
        expect(field.inlineShortcuts).toMatchObject(SHORTCUTS);
        expect(field.inlineShortcuts).not.toHaveProperty('ee');
        // what MathLive then writes for `dy/dx`, `x<=ee`, `lim_(x->0)` is valid for KaTeX: insert enabled, no error
        for (const l of ['\\frac{dy}{dx}', 'y^{\\doubleprime2}', 'f_1^{\\doubleprime}\\left(x\\right)', '\\Delta x', '\\partial f', 'x\\le ee', 'x\\to ii', '\\lim_{\\left(x\\to0\\right)}', '\\prod_1^{n}']) {
            const dlg = await type(l);
            expect(within(dlg).queryByRole('alert'), l).toBeNull();
            expect(insertBtn(dlg), l).toBeEnabled();
        }
    });

    // The caret's atom, as MathLive's tree gives it (recorded from the real field): a script branch is [first, c1, c2…].
    const inScript = (branch: 'subscript' | 'superscript', chars: string[]) => {
        const list = ['first', ...chars].map(value => ({value})), parent = {branch: (b: string) => b === branch ? list : undefined};
        return chars.map((value, i) => ({parentBranch: branch, isLastSibling: i === chars.length - 1, value, parent}));
    };
    const root = (value: string, last = true) => ({parentBranch: 'body', isLastSibling: last, value, parent: {branch: () => undefined}});
    const atCaret = async (atom: unknown, key: string) => {
        cleanup();
        await openMath(<Editor variant='student'/>);
        Object.assign(field, {_mathfield: {model: {position: 3, at: () => atom}}});
        exec.mockClear();
        fireEvent.keyDown(field as unknown as HTMLElement, {key});
        return exec.mock.calls.some(c => c[0] === 'moveToNextChar');
    };

    it('N3 (V2-a): thoát chỉ số theo vị trí con trỏ, không theo cuối công thức', () => {
        const x1 = inScript('subscript', ['1'])[0], sq = inScript('superscript', ['2'])[0];
        expect([x1, sq].every(a => atScriptEnd(a, '+'))).toBe(true);
        // `ab_1` rồi Home: con trỏ ở đầu công thức (atom "first" của thân), `+` không được nhảy
        expect(atScriptEnd({parentBranch: 'body', isLastSibling: false, value: undefined, parent: {branch: () => undefined}}, '+')).toBe(false);
        expect(atScriptEnd(root('b', false), '+')).toBe(false);
        expect(atScriptEnd(inScript('subscript', ['1', '2'])[1], '+')).toBe(false); // x_{12}: hai ký tự
        expect(atScriptEnd(inScript('subscript', ['1', '2'])[0], '+')).toBe(false); // giữa chỉ số
        expect(atScriptEnd(inScript('superscript', ['−'])[0], 'x')).toBe(false); // e^-x
        expect(atScriptEnd(inScript('superscript', ['−'])[0], ')')).toBe(true); // 1^-)
        expect(atScriptEnd(undefined, '+')).toBe(false);
    });

    it('V4-a: mũ/chỉ số là dấu + số hoặc dấu + một chữ cũng thoát khi gõ toán tử hoặc ), x_10 thì không', () => {
        const last = (chars: string[]) => inScript('superscript', chars)[chars.length - 1];
        for (const c of [['−', '3'], ['-', '1', '2'], ['−', 'x'], ['−', '1'], ['+', '5'], ['\u2033', '2'], ['\u2032', '\u2032', '−', '3']]) {
            for (const k of ['+', '-', '=', ')', '*']) expect(atScriptEnd(last(c), k), c.join('') + k).toBe(true);
        }
        for (const c of [['1', '0'], ['−', 'x', 'y'], ['−', '1', 'x'], ['2', '+'], ['\u2032']]) expect(atScriptEnd(last(c), '+'), c.join('')).toBe(false);
        expect(atScriptEnd(inScript('superscript', ['−', '3'])[0], '+')).toBe(false); // caret giữa "-" và "3"
        expect(atScriptEnd(inScript('subscript', ['−', '1'])[1], '+')).toBe(true); // a_-1+1
        expect(atScriptEnd(inScript('superscript', ['2'])[0], "'")).toBe(true); // f_1'' ra khỏi chỉ số trước khi gõ dấu phẩy
    });

    it('N3 gõ phím: `ab_1` Home `+` ở lại; `(x_1+x_2)^2` thoát ở mọi tầng; `e^-(x+1)` giữ dấu trừ; < > * thoát, / không', async () => {
        expect(await atCaret(root('a', false), '+')).toBe(false); // ab_1, Home, +
        expect(await atCaret(inScript('subscript', ['1'])[0], '+')).toBe(true); // (x_1+, trong ngoặc: cùng cấu trúc ở mọi tầng
        expect(await atCaret(inScript('subscript', ['2'])[0], ')')).toBe(true); // (x_1+x_2)
        expect(await atCaret(inScript('superscript', ['−'])[0], '(')).toBe(false); // e^-(
        for (const k of ['x', '1']) expect(await atCaret(inScript('superscript', ['−'])[0], k), k).toBe(false); // e^-x, 10^-3
        for (const k of [')', '+', '=', '*']) expect(await atCaret(inScript('superscript', ['−'])[0], k), k).toBe(true); // lim_(x->1^-) f, 1^-)+2
        for (const k of ['<', '>', '*', '=']) expect(await atCaret(inScript('superscript', ['2'])[0], k), k).toBe(true);
        for (const k of ['/', 'a', '1']) expect(await atCaret(inScript('superscript', ['2'])[0], k), k).toBe(false);
    });

    it("V5: `y''^2` — `^` sau dấu phẩy đạo hàm đi vào cuối chỉ số trên thay vì ghi đè", async () => {
        const primes = (vals: string[]) => ({parentBranch: 'body', isLastSibling: true, branch: (b: string) => b === 'superscript' ? ['first', ...vals].map(value => ({value})) : undefined});
        const press = async (atom: unknown) => {
            cleanup();
            await openMath(<Editor variant='student'/>);
            Object.assign(field, {_mathfield: {model: {position: 3, at: () => atom}}, selection: {ranges: [[2, 3]]}});
            exec.mockClear();
            fireEvent.keyDown(field as unknown as HTMLElement, {key: '^'});
            return exec.mock.calls.map(c => c[0]);
        };
        expect(await press(primes(['\u2033']))).toEqual(['moveToSuperscript']);
        expect(field.position).toBe(3); // con trỏ gập về cuối vùng chọn
        expect(await press(primes(['\u2032', '\u2032']))).toEqual(['moveToSuperscript']);
        expect(await press(primes(['2']))).toEqual(['moveToSuperscript']); // 2^2^n: vào cuối mũ rồi để MathLive lồng tiếp, không ghi đè
        expect(await press(root('y'))).toEqual([]);
    });

    it('V5-a: trong số mũ `^` và `_` lồng tiếp (e^-x^2), chỉ chỉ số dưới mới bị `^` `_` `,` đẩy ra (x_1^2, a_1,a_2)', () => {
        for (const c of [['\u2212', 'x'], ['\u2212', '1'], ['\u2212', '2', '^', 'n']]) {
            const a = inScript('superscript', c)[c.length - 1];
            for (const k of ['^', '_']) expect(atScriptEnd(a, k), c.join('') + k).toBe(false);
        }
        for (const k of ['^', '_', ',']) {
            expect(atScriptEnd(inScript('subscript', ['1'])[0], k), 'x_1' + k).toBe(true);
            expect(atScriptEnd(inScript('subscript', ['\u2212', '1'])[1], k), 'a_-1' + k).toBe(true);
            expect(atScriptEnd(inScript('superscript', ['2'])[0], k), 'x^2' + k).toBe(false);
        }
    });

    it('V5-b: dấu thập phân trong mũ không bị tách (x^-0,5), nhưng 10^-0,5+1 vẫn thoát ở toán tử', () => {
        const last = (c: string[]) => inScript('superscript', c)[c.length - 1];
        expect(atScriptEnd(last(['\u2212', '0', ',', '5']), '+')).toBe(true); // 10^-0,5+1
        expect(atScriptEnd(last(['\u2212', '1', '.', '5']), '=')).toBe(true);
        expect(atScriptEnd(last(['\u2212', '0', ',', '5']), ',')).toBe(false); // dấu phẩy thứ hai không đẩy ra
        expect(atScriptEnd(last(['\u2212', '0', ',']), '+')).toBe(false); // dở dang
        expect(atScriptEnd(last(['\u2212', '1', ',', '5', 't']), '+')).toBe(false); // e^-1,5t giữ nguyên
    });

    it('V5-a/b: sau mũ một chữ số (con trỏ đã ra ngoài) `^` đi vào mũ để lồng, `,` là dấu thập phân; `,` rơi lại ra ngoài nếu sau nó không phải số', async () => {
        const base = (sup: string[], inSup = false) => ({parentBranch: inSup ? 'superscript' : 'body', isLastSibling: true, branch: (b: string) => b === 'superscript' ? ['first', ...sup].map(value => ({value})) : undefined});
        const keys = async (atom: unknown, key: string) => {
            cleanup();
            await openMath(<Editor variant='student'/>);
            Object.assign(field, {_mathfield: {model: {position: 3, at: () => atom}}, selection: {ranges: [[2, 3]]}, insert: vi.fn()});
            exec.mockClear();
            const ev = new KeyboardEvent('keydown', {key, cancelable: true, bubbles: true});
            (field as unknown as HTMLElement).dispatchEvent(ev);
            return {cmds: exec.mock.calls.map(c => c[0]), prevented: ev.defaultPrevented, inserted: (field.insert as ReturnType<typeof vi.fn>).mock.calls.length};
        };
        expect(await keys(base(['2']), '^')).toMatchObject({cmds: ['moveToSuperscript'], prevented: false}); // 2^2^n: `^` vẫn do MathLive gõ
        expect(await keys(base(['\u2212', 'x']), '^')).toMatchObject({cmds: ['moveToSuperscript'], prevented: false}); // e^-x ^2
        expect(await keys(base(['0']), ',')).toMatchObject({cmds: ['moveToSuperscript']}); // x^0,5
        expect(await keys(base(['0']), '.')).toMatchObject({cmds: ['moveToSuperscript']}); // N6-b: x^0.5 → x^{0.5}
        expect((await keys(base(['2', '3']), ',')).cmds).toEqual([]); // x^{23}, không phải một chữ số
        expect((await keys(base(['x']), ',')).cmds).toEqual([]);
        expect((await keys(root('y'), '^')).cmds).toEqual([]);
        const comma = {parentBranch: 'superscript', isLastSibling: true, value: ','};
        expect(await keys(comma, ' ')).toMatchObject({cmds: ['deleteBackward', 'moveToNextChar'], inserted: 1}); // x^2, y
        expect((await keys(comma, '+')).inserted).toBe(1);
        expect((await keys(comma, '5')).inserted).toBe(0); // x^0,5
        const withKey = async (init: KeyboardEventInit) => { // N6-a: Cmd/Ctrl+Z, Cmd+C không phải ký tự gõ
            cleanup();
            await openMath(<Editor variant='student'/>);
            Object.assign(field, {_mathfield: {model: {position: 3, at: () => comma}}, selection: {ranges: [[2, 3]]}, insert: vi.fn()});
            exec.mockClear();
            (field as unknown as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', {cancelable: true, bubbles: true, ...init}));
            return exec.mock.calls.length + (field.insert as ReturnType<typeof vi.fn>).mock.calls.length;
        };
        expect(await withKey({key: 'z', metaKey: true})).toBe(0);
        expect(await withKey({key: 'z', ctrlKey: true})).toBe(0);
        expect(await withKey({key: 'c', metaKey: true})).toBe(0);
        expect(await withKey({key: 'z', altKey: true})).toBe(0);
        expect(await withKey({key: 'z'})).toBe(3); // không phím bổ trợ thì vẫn đẩy dấu phẩy ra
        expect((await keys(comma, 'ArrowLeft')).inserted).toBe(0);
        expect((await keys({...comma, parentBranch: 'body'}, ' ')).inserted).toBe(0);
    });

    it('V3: \\doubleprime → \'\', \\differencedelta → \\Delta (KaTeX không biết hai lệnh MathLive này)', () => {
        expect(toKatex("f\\doubleprime\\left(x\\right)")).toBe("f''\\left(x\\right)");
        expect(toKatex("f^{\\doubleprime}+y^{\\doubleprime}")).toBe("f''+y''"); // dạng MathLive thật xuất
        // N6-c: số mũ sau dấu nháy kép không được nằm trong mũ
        expect(toKatex("y^{\\doubleprime2}")).toBe("y''^{2}");
        expect(toKatex("y^{\\doubleprime2}+1")).toBe("y''^{2}+1");
        expect(toKatex("f_1^{\\doubleprime}\\left(x\\right)")).toBe("f_1''\\left(x\\right)");
        expect(toKatex("\\left(y^{\\doubleprime}\\right)^2")).toBe("\\left(y''\\right)^2");
        expect(toKatex("f\\prime\\prime\\prime")).toBe("f\\prime\\prime\\prime");
        expect(toKatex("\\differencedelta x")).toBe("\\Delta x");
        expect(toKatex("\\doubleprimeX")).toBe("\\doubleprimeX");
    });

    it('V3: gợi ý tab Hoá là chữ thường liền câu, tắt ligature', async () => {
        cleanup();
        await openMath(<Editor variant='student'/>);
        fireEvent.click(screen.getByRole('tab', {name: 'Hoá học'}));
        const hint = document.querySelectorAll('.tt-math-hint')[1] as HTMLElement;
        expect(hint.querySelector('code')).toBeNull();
        expect(hint.classList.contains('tt-math-hint--plain')).toBe(true);
        expect(hint.textContent).toContain('(H2SO4, SO4^2-, ->, <=>)');
    });
});
