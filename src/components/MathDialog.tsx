import {useEffect, useRef, useState} from 'react';
import katex from 'katex';
import 'katex/contrib/mhchem';

import {Button, Modal, icons} from './ui';

type Key = {label: string; name: string; latex: string};

// `#@` = the current selection, `#?` = an empty slot (MathLive syntax). Mẫu nhanh draws the sample with its slots as boxes.
const GROUPS: {id: string; label: string; keys: Key[]}[] = [
    {id: 'quick', label: 'Mẫu nhanh', keys: [
        {label: '', name: 'Phân số', latex: '\\frac{#@}{#?}'},
        {label: '', name: 'Căn bậc hai', latex: '\\sqrt{#@}'},
        {label: '', name: 'Luỹ thừa', latex: '#@^{#?}'},
        {label: '', name: 'Chỉ số dưới', latex: '#@_{#?}'},
        {label: '', name: 'Tích phân', latex: '\\int_{#?}^{#?}#?\\,dx'},
        {label: '', name: 'Giới hạn', latex: '\\lim_{#?\\to #?}#?'},
        {label: '', name: 'Hệ phương trình', latex: '\\begin{cases}#?\\\\#?\\end{cases}'},
        {label: '', name: 'Vectơ', latex: '\\overrightarrow{#@}'},
        {label: '', name: 'Ma trận', latex: '\\begin{pmatrix}#?&#?\\\\#?&#?\\end{pmatrix}'},
        {label: '', name: 'Căn bậc n', latex: '\\sqrt[#?]{#@}'},
        {label: '', name: 'Giá trị tuyệt đối', latex: '\\left|#@\\right|'},
        {label: '', name: 'Tổng Σ', latex: '\\sum_{#?}^{#?}'},
    ]},
    {id: 'func', label: 'Hàm số', keys: [
        {label: 'x', name: 'Biến x', latex: 'x'}, {label: 'π', name: 'Pi', latex: '\\pi'},
        {label: 'sin', name: 'sin', latex: '\\sin'}, {label: 'cos', name: 'cos', latex: '\\cos'},
        {label: 'tan', name: 'tan', latex: '\\tan'}, {label: 'log', name: 'log', latex: '\\log'},
        {label: 'ln', name: 'ln', latex: '\\ln'}, {label: 'e', name: 'e', latex: 'e'},
    ]},
    {id: 'sym', label: 'Ký hiệu', keys: [
        {label: '∞', name: 'Vô cực', latex: '\\infty'}, {label: '±', name: 'Cộng trừ', latex: '\\pm'},
        {label: '×', name: 'Nhân', latex: '\\times'}, {label: '÷', name: 'Chia', latex: '\\div'},
        {label: '≤', name: 'Nhỏ hơn hoặc bằng', latex: '\\le'}, {label: '≥', name: 'Lớn hơn hoặc bằng', latex: '\\ge'},
        {label: '≠', name: 'Khác', latex: '\\ne'}, {label: '⇔', name: 'Tương đương', latex: '\\Leftrightarrow'},
        {label: '∈', name: 'Thuộc', latex: '\\in'}, {label: 'ℤ', name: 'Tập số nguyên', latex: '\\mathbb{Z}'},
        {label: '←', name: 'Mũi tên trái', latex: '\\leftarrow'}, {label: '→', name: 'Mũi tên phải', latex: '\\rightarrow'},
    ]},
];

/** A template's picture: its slots drawn as grey boxes. */
const sample = (latex: string) => katex.renderToString(latex.replace(/\\frac/g, '\\dfrac').replace(/#[@?]/g, '\\htmlClass{tk-slot}{\\phantom{0}}'), {throwOnError: false, trust: ctx => ctx.command === '\\htmlClass' && ctx.class === 'tk-slot'});

// Hoá học: quick-insert chips and sample reactions (typed text, turned into \\ce{} on save).
const CHEM_CHIPS: {label: string; add: string}[] = [
    {label: '→', add: ' -> '}, {label: '⇌', add: ' <=> '}, {label: '↑', add: ' ^ '}, {label: '↓', add: ' v '}, {label: 'X⁺', add: '^+'}, {label: 'X²⁻', add: '^2-'},
    {label: 'H₂', add: 'H2'}, {label: 't°', add: '->[t°]'}, {label: '(s)', add: '(s)'}, {label: '(l)', add: '(l)'}, {label: '(g)', add: '(g)'}, {label: '(aq)', add: '(aq)'},
];
const CHEM_SAMPLES: {label: string; text: string}[] = [
    {label: 'Phản ứng', text: '2H2 + O2 -> 2H2O'}, {label: 'Phản ứng thuận nghịch', text: 'N2 + 3H2 <=> 2NH3'},
    {label: 'Ion', text: 'SO4^2-'}, {label: 'Muối ngậm nước', text: 'CuSO4.5H2O'},
];


type Mode = 'math' | 'chem';
const MODE_LABEL: Record<Mode, string> = {math: 'Toán', chem: 'Hoá học'};

/** Chemistry mode: the teacher types `H2SO4`, `<=>`, `SO4^2-`; we store it wrapped for mhchem. */
export const toCe = (s: string) => /^\s*\\ce\{/.test(s) ? s.trim() : '\\ce{' + s.trim() + '}';
const fromCe = (s: string) => s.replace(/^\s*\\ce\{([\s\S]*)\}\s*$/, '$1');

/** MathLive writes an unfilled slot as `\placeholder{}`, which KaTeX does not know: draw it as an empty box. */
export const toKatex = (latex: string) => latex.replace(/\\placeholder(\[[^\]]*\])?\{[^}]*\}/g, '\\square')
    .replace(/\^\{\\doubleprime([^{}]+)\}/g, "''^{$1}").replace(/\^\{\\doubleprime\}|\\doubleprime(?![A-Za-z])/g, "''").replace(/\\differencedelta(?![A-Za-z])/g, '\\Delta');
/** MathLive's defaults turn `log`, `int`, `sum`, `lim`, `prod` into symbols with empty slots that break `log_2 x`, `int_0^1`, `lim_(x->0)`; here they only give the symbol (bounds come from the templates).
 *  `∆` (Option+J on Mac) and `∂` (Option+D) would become \\differentialD, which KaTeX does not know: they give \\Delta and \\partial.
 *  `dx`, `dy`, `dt`, `ee`, `ii`, `jj` become \\differentialD/\\exponentialE/… (KaTeX does not know them, and they glue to the command before: `\\lee`): removed, they stay plain letters. */
export const SHORTCUTS = {log: '\\log', int: '\\int', sum: '\\sum', lim: '\\lim', prod: '\\prod', '\u2206': '\\Delta', '\u2202': '\\partial'};
export const REMOVED_SHORTCUTS = ['dx', 'dy', 'dt', 'ee', 'ii', 'jj'];
export const wordShortcuts = <T extends object>(base: T) => {
    const out: Record<string, unknown> = {...base, ...SHORTCUTS};
    REMOVED_SHORTCUTS.forEach(k => delete out[k]);
    return out as T;
};

type Atom = {parentBranch?: unknown; isLastSibling?: boolean; value?: unknown; parent?: Atom; branch?: (b: string) => Atom[] | undefined};
const PRIMES = ['\u2032', '\u2033'];
/** Atoms of a script branch without its leading "first" marker, e.g. `10^-3` → ['-', '3'] (leading primes of `y''^2` are skipped). */
const scriptChars = (atom: Atom | undefined, br: string) => {
    const vals = (atom?.branch?.(br) ?? []).slice(1).map(a => String(a.value));
    while (PRIMES.includes(vals[0])) vals.shift();
    return vals;
};
/** Typing an operator or `)` right at the end of a subscript/superscript that is one character (`x_1`, `x^2`) or a sign + number/letter (`10^-3`, `e^-x`) steps out of it first, as Word does.
 *  Decided by the caret's place in MathLive's tree (any depth: in brackets, roots, fractions), not by the end of the formula. `x_10+1` stays `x_{10+1}`.
 *  A lone `-` (`e^-(x+1)`) is a sign, not an index: stays, unless the key is not `(`, a letter or a digit (`1^-)`, `1^-+`). `atom` = the atom just before the caret. */
export function atScriptEnd(atom: Atom | undefined, key: string): boolean {
    const br = atom?.parentBranch;
    if (!atom || (br !== 'subscript' && br !== 'superscript') || !atom.isLastSibling) return false;
    // In an exponent `^` and `_` nest (e^{-x^2}) and `,` is the decimal comma (x^{-0,5}); only a subscript is left by them (x_1^2, a_1,a_2).
    if (br === 'superscript' && ['^', '_', ','].includes(key)) return false;
    const [head, ...rest] = scriptChars(atom.parent, br);
    if (head === undefined) return false;
    if (!rest.length) return head !== '\u2212' && head !== '-' || !/^[(\p{L}\d]$/u.test(key);
    return ['-', '\u2212', '+'].includes(head) && (/^\d+(?:[.,]\d+)?$/.test(rest.join('')) || rest.length === 1 && /^\p{L}$/u.test(rest[0]));
}
/** The decimal comma went into the exponent (`x^2,`), but what follows is not a digit (`x^2, y`): it was a list comma, so it goes back out before the key is typed. */
const strayComma = (atom: Atom | undefined, key: string) => atom?.value === ',' && atom.parentBranch === 'superscript' && !!atom.isLastSibling && key.length === 1 && !/[\d.]/.test(key);
const LEAVE_KEYS = ['+', '-', '=', ',', '(', ')', '<', '>', '*', '^', '_', "'"];
/** MathLive leaves a one-digit exponent by itself (`x^2|`), so the caret is on the base, which keeps its exponent: a following `^` would replace it (`y''^2` → y^2, `2^2^n` → 2^n, `e^-x ^2` → e^2)
 *  and a following `,` would be a list comma (`x^0,5`). Go to the end of that exponent first: `^` then nests (e^{-x^2}), `,` is the decimal comma (x^{0,5}). Returns whether the exponent is only primes (`y''`: no `^` is typed). */
const enterExponent = (atom: Atom | undefined, key: string): 'primes' | 'nest' | null => {
    const sup = (atom?.branch?.('superscript') ?? []).slice(1).map(a => String(a.value));
    if (!sup.length || atom?.parentBranch === 'superscript' && key !== '^') return null;
    if (key === '^') return sup.every(v => PRIMES.includes(v)) ? 'primes' : 'nest';
    return (key === ',' || key === '.') && sup.length === 1 && /^\d$/.test(sup[0]) ? 'nest' : null;
};
/** MathLive's tree is not public API; if it changes, N3 turns itself off (MathLive's own way: Space leaves the script). */
const caretAtom = (mf: unknown) => { const m = (mf as {_mathfield?: {model?: {at: (i: number) => Atom; position: number}}})._mathfield?.model; return m?.at(m.position); };

const countSlots = (latex: string) => (latex.match(/\\placeholder\b/g) || []).length;

const ARROWS = ['->', '<-', '<->', '<=>', '<=>>', '<<=>', '-->'];

/** What is wrong with the formula, in teacher words (null = fine or empty). KaTeX (+ mhchem for chemistry) is the judge. */
function problem(text: string, chem: boolean): string | null {
    if (!text.trim()) return null;
    if (chem) {
        const bad = (text.match(/[<=>-]{2,}/g) || []).find(t => !ARROWS.includes(t));
        if (bad) return 'Không hiểu “' + bad + '”. Dùng -> cho phản ứng hoặc <=> cho thuận nghịch.';
    } else {
        const open = (text.match(/\{/g) || []).length, close = (text.match(/\}/g) || []).length;
        if (open > close) return 'Thiếu dấu } ở cuối. Kiểm tra lại các cặp ngoặc { }.';
        if (close > open) return 'Thừa dấu }. Kiểm tra lại các cặp ngoặc { }.';
    }
    try { katex.renderToString(chem ? toCe(text) : toKatex(text), {throwOnError: true}); return null; }
    catch (e) {
        const msg = (e as Error).message.replace(/^KaTeX parse error: /, '');
        const cmd = /Undefined control sequence: (\\[A-Za-z]+)/.exec(msg);
        return cmd ? 'Hệ thống chưa hiểu lệnh “' + cmd[1] + '” (phần tô đỏ). Xoá phần đó rồi gõ lại bằng chữ hoặc mẫu bên dưới.' : msg;
    }
}

const render = (text: string, chem: boolean) => {
    try { return katex.renderToString(chem ? toCe(text) : toKatex(text), {throwOnError: false}); } catch { return ''; }
};

type Field = {value: string; insert: (s: string, o?: object) => boolean; executeCommand: (c: string) => boolean;
              focus: () => void; remove: () => void};
type Props = {open: boolean; latex: string; onCancel: () => void; onDone: (latex: string) => void};

/**
 * "Chèn công thức" / "Sửa công thức" (DS-Editor-CongThuc, SPT-156): the MathLive field is always on top and focused,
 * the teacher types like Word (`x^2`, `a/b`, `sqrt`, `pi`, `<=`, `->` are MathLive's own inline shortcuts); templates and keys insert at the caret;
 * LaTeX hides behind "Nâng cao". "Chèn công thức" is off while the formula is empty, has empty slots, or is wrong.
 * MathLive is imported HERE, inside the effect, so the library only downloads when Σ is opened — never on the exam page load.
 */
export default function MathDialog({open, latex, onCancel, onDone}: Props) {
    const box = useRef<HTMLDivElement>(null);
    const field = useRef<Field | null>(null);
    const chemRef = useRef<HTMLInputElement>(null);
    const editing = !!latex.trim();
    // Opening on a stored \ce{…} formula goes straight to the chemistry mode.
    const isChem = /^\s*\\ce\{/.test(latex);
    const [mode, setMode] = useState<Mode>(isChem ? 'chem' : 'math');
    const [group, setGroup] = useState(GROUPS[0].id);
    const [tex, setTex] = useState(isChem ? '' : latex);
    const [chem, setChem] = useState(isChem ? fromCe(latex) : '');
    const [adv, setAdv] = useState(false);
    const [failed, setFailed] = useState(false);
    const onChem = mode === 'chem';
    const text = onChem ? chem : tex;
    const err = problem(text, onChem);
    const slots = onChem ? 0 : countSlots(tex);
    const html = onChem && text.trim() && !err ? render(text, true) : '';

    useEffect(() => {
        if (!open) return;
        let alive = true;
        setFailed(false);
        import('mathlive').then(({MathfieldElement}) => {
            if (!alive || !box.current) return;
            // Fonts: KaTeX css is already loaded app-wide (same families); no extra downloads.
            MathfieldElement.fontsDirectory = null;
            MathfieldElement.soundsDirectory = null;
            const mf = new MathfieldElement();
            mf.mathVirtualKeyboardPolicy = 'manual';
            mf.value = isChem ? '' : latex;
            mf.setAttribute('aria-label', 'Công thức');
            mf.setAttribute('placeholder', '\\text{Gõ công thức…}');
            // Typing an operator in a one-character script (x_1+…) steps out of it first.
            mf.addEventListener('keydown', e => {
                const at = caretAtom(mf);
                const enter = enterExponent(at, e.key);
                if (!e.metaKey && !e.ctrlKey && !e.altKey && strayComma(at, e.key)) {
                    mf.executeCommand('deleteBackward'); mf.executeCommand('moveToNextChar'); mf.insert(',');
                } else if (enter) {
                    if (enter === 'primes') { e.preventDefault(); e.stopPropagation(); }
                    mf.executeCommand('moveToSuperscript');
                    mf.position = mf.selection.ranges[0][1];
                } else if (LEAVE_KEYS.includes(e.key) && atScriptEnd(at, e.key)) mf.executeCommand('moveToNextChar');
            }, true);
            mf.addEventListener('input', () => setTex(mf.value));
            box.current.appendChild(mf);
            // Needs the element mounted.
            mf.inlineShortcuts = wordShortcuts(mf.inlineShortcuts);
            field.current = mf as never;
            if (!isChem) { mf.focus(); if (latex) mf.executeCommand('moveToMathfieldEnd'); }
        }).catch(() => alive && setFailed(true));
        return () => { alive = false; field.current?.remove(); field.current = null; };
    }, [open, latex]);

    // Phone: the on-screen keyboard covers the bottom of the layout viewport; lift the sheet by its height (--vt-kb, see ui.css).
    useEffect(() => {
        const vv = window.visualViewport;
        if (!open || !vv) return;
        const root = document.documentElement;
        const sync = () => root.style.setProperty('--vt-kb', Math.max(0, window.innerHeight - vv.height - vv.offsetTop) + 'px');
        vv.addEventListener('resize', sync); vv.addEventListener('scroll', sync); sync();
        return () => { vv.removeEventListener('resize', sync); vv.removeEventListener('scroll', sync); root.style.removeProperty('--vt-kb'); };
    }, [open]);

    // Back to Toán: focus the field again.
    useEffect(() => { if (mode === 'math') field.current?.focus(); }, [mode]);

    const press = (k: Key) => { field.current?.insert(k.latex, {focus: true, selectionMode: 'placeholder'}); };
    const editCode = (v: string) => {
        setTex(v);
        if (field.current && field.current.value !== v) field.current.value = v;
    };
    const done = () => onDone(onChem ? toCe(chem) : toKatex(tex));
    const addChem = (t: string) => setChem(c => c + t);
    const errBox = err && <div role='alert' className='tt-math-err'><b>Công thức chưa hợp lệ</b><span>{err}</span></div>;
    const keys = GROUPS.find(g => g.id === group)?.keys ?? [];

    return <Modal open={open} onClose={onCancel} title={editing ? 'Sửa công thức' : 'Chèn công thức'} size='md' showClose mobileSheet className='tt-math-modal' initialFocus={isChem ? chemRef : undefined}
                  footer={<>
                      <Button onClick={onCancel}>Huỷ</Button>
                      <Button variant='primary' disabled={!text.trim() || !!err || slots > 0} onClick={done}>
                          {editing ? 'Lưu công thức' : 'Chèn công thức'}</Button>
                  </>}>
        <div className='tt-math'>
            <div role='tablist' aria-label='Kiểu công thức' className='tt-math-tabs tt-math-tabs--seg'>
                {(Object.keys(MODE_LABEL) as Mode[]).map(m => <button key={m} type='button' role='tab' aria-selected={mode === m}
                                       className={'tt-math-tab' + (mode === m ? ' on' : '')}
                                       onClick={() => setMode(m)}>{MODE_LABEL[m]}</button>)}
            </div>

            {/* MathLive host: always mounted (the library loads once), only shown in Toán mode. */}
            <div hidden={onChem} className='tt-math-pane'>
                <span className='tt-math-hint'>Gõ như Word: <code>x^2</code> → x², <code>a/b</code> → phân số, <code>sqrt</code> → √, <code>pi</code> → π, <code>&lt;=</code> → ≤</span>
                <div ref={box} className={'tt-math-field' + (err ? ' bad' : '')}/>
                {failed && <p role='alert' className='vt-field-error'>Không tải được ô gõ công thức. Kiểm tra mạng rồi mở lại.</p>}
                {slots > 0 && !err && <span className='tt-math-slots'>Còn {slots} ô trống chưa điền. Bấm Tab để sang ô tiếp theo.</span>}
                {!onChem && errBox}
                <div role='tablist' aria-label='Nhóm' className='tt-math-tabs'>
                    {GROUPS.map(g => <button key={g.id} type='button' role='tab' aria-selected={group === g.id}
                                             className={'tt-math-tab' + (group === g.id ? ' on' : '')}
                                             onClick={() => setGroup(g.id)}>{g.label}</button>)}
                </div>
                {group === 'quick'
                    ? <div className='tt-math-tpls' role='group' aria-label='Mẫu công thức'>
                        {keys.map(k => <button key={k.name} type='button' title={k.name} aria-label={k.name} className='tt-math-tpl' onClick={() => press(k)}>
                            <span dangerouslySetInnerHTML={{__html: sample(k.latex)}}/><small>{k.name}</small>
                        </button>)}
                    </div>
                    : <div className='tt-math-keys' role='group' aria-label={GROUPS.find(g => g.id === group)?.label}>
                        {keys.map(k => <button key={k.name} type='button' className='tt-math-key vt-tip' title={k.name} aria-label={k.name}
                                               data-tip={k.name} onClick={() => press(k)}>{k.label}</button>)}
                        <button type='button' className='tt-math-key del vt-tip' title='Xoá lùi' aria-label='Xoá lùi' data-tip='Xoá lùi'
                                onClick={() => { field.current?.executeCommand('deleteBackward'); field.current?.focus(); }}>⌫</button>
                    </div>}
                <div className='tt-math-more'>
                    <Button variant='ghost' size='sm' aria-expanded={adv} onClick={() => setAdv(a => !a)}>
                        Nâng cao (LaTeX)<span className={'tt-math-chev' + (adv ? ' up' : '')}><icons.IconChevronDown size={14}/></span>
                    </Button>
                </div>
                {adv && <div className='tt-math-adv'>
                    <label className='tt-math-hint' htmlFor='tt-math-tex'>Mã LaTeX (cho người đã quen). Sửa ở đây thì ô công thức phía trên đổi theo.</label>
                    <input id='tt-math-tex' className={'tt-math-tex' + (err ? ' bad' : '')} value={tex} spellCheck={false}
                           aria-invalid={!!err} onChange={e => editCode(e.target.value)}/>
                </div>}
            </div>

            {onChem && <>
                <span className='tt-math-hint tt-math-hint--plain'>Gõ công thức hoá học (H2SO4, SO4^2-, -&gt;, &lt;=&gt;). Hệ thống tự đổi chỉ số dưới.</span>
                <input className={'tt-math-chem-input' + (err ? ' bad' : '')} aria-label='Công thức hoá học' value={chem} autoFocus ref={chemRef}
                       aria-invalid={!!err} onChange={e => setChem(e.target.value)}/>
                <span className='tt-math-hint'>Chèn nhanh</span>
                <div className='tt-math-chips' role='group' aria-label='Chèn nhanh'>
                    {CHEM_CHIPS.map(c => <button key={c.label} type='button' className='tt-math-chip' onClick={() => addChem(c.add)}>{c.label}</button>)}
                </div>
                <span className='tt-math-hint'>Mẫu</span>
                <div className='tt-math-chips' role='group' aria-label='Mẫu'>
                    {CHEM_SAMPLES.map(c => <button key={c.label} type='button' className='tt-math-chip small' onClick={() => setChem(c.text)}>{c.label}</button>)}
                </div>
            </>}

            {onChem && errBox}
            {onChem && <div className='tt-math-prev' aria-label='Xem trước'>
                <small>Xem trước</small>
                <span dangerouslySetInnerHTML={{__html: html}}/>
            </div>}
        </div>
    </Modal>;
}
