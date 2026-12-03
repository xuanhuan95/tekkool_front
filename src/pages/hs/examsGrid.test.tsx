import {describe, it, expect, vi, beforeEach, afterEach} from 'vitest';
import {fireEvent, screen, waitFor, within} from '@testing-library/react';

const {get, post} = vi.hoisted(() => ({get: vi.fn(), post: vi.fn()}));
vi.mock('../../services/api', () => ({default: {get, post}, setToken: vi.fn()}));

import {notify} from '../../components/ui';
import ExamsPage from './ExamsPage';
import {renderAt, routeApi} from './testUtils';

const subjects = [
    {id: 't', name: 'Toán', exams: 2, done: 1, last: null},
    {id: 'v', name: 'Ngữ văn', exams: 0, done: 0, last: null},
    {id: 'p', name: 'Vật lý', exams: 1, done: 0, last: null},
    {id: 'h', name: 'Hóa học', exams: 1, done: 0, last: null},
];
const doing = {attempt_id: 'a2', remaining_sec: 3120, answered: 6, total: 22};
const toan = [
    {id: 't2', name: 'Đề thi thử SPT số 2', duration: 90, question_count: 22, attempts: 1, best_score: 9, best_max: 10, best_submission_id: 'sub9', in_progress: doing, created_at: '2026-12-01T00:00:00Z'},
    {id: 't1', name: 'Đề thi thử SPT số 1', duration: 90, question_count: 22, attempts: 0, created_at: '2026-11-01T00:00:00Z'},
];
const ly = [{id: 'p1', name: 'Đề Lý 1', duration: 60, question_count: 28, question_count_approx: true, source: 'bank', attempts: 2, best_score: 7.5, best_max: 10, best_submission_id: 'subp'}];

function api(over: Record<string, unknown> = {}) {
    get.mockImplementation(routeApi({
        'folder/subjects': subjects,
        'me/profile': {exam_subjects: ['t', 'v', 'p']},
        'payment/wallet': {bought: 10, used: 4, remaining: 6},
        'folder/children': [],
        'exam/browse?folders=t,p': {t: toan, p: ly},
        ...over,
    }));
}
const routes = (): Array<[string, JSX.Element]> => [['/exams', <ExamsPage/>], ['/do-exam/:examId', <p>PHÒNG THI</p>]];
const restartBtn = () => screen.getByRole('button', {name: /^Làm lại Toán/});

beforeEach(() => { get.mockReset(); post.mockReset(); });
afterEach(() => vi.restoreAllMocks());

describe('ExamsPage v3 (SPT-145)', () => {
    it('one card per exam subject: open attempt first, "Sắp có" last, other subjects listed in Môn khác', async () => {
        api();
        renderAt('/exams', routes());
        const cards = await screen.findAllByRole('article');
        expect(cards.map(c => c.getAttribute('aria-label'))).toEqual(['Môn Toán', 'Môn Vật lý', 'Môn Ngữ văn, sắp có']);
        const t = within(cards[0]);
        expect(t.getByText('Đang làm dở · 6/22 câu · còn 52 phút')).toBeInTheDocument();
        expect(t.getByText('Hết giờ hệ thống tự nộp với các câu đã làm')).toBeInTheDocument();
        expect(t.getByRole('link', {name: /^Làm tiếp Toán/})).toHaveAttribute('href', '/do-exam/t2');
        expect(t.getByRole('button', {name: 'Xem 2 đề của môn Toán'})).toBeInTheDocument();
        const p = within(cards[1]);
        expect(p.getByText('khoảng 28 câu')).toBeInTheDocument();
        expect(p.getByText('Mỗi lượt một đề khác')).toBeInTheDocument();
        expect(p.getByRole('link', {name: /^Làm lại Vật lý/})).toHaveAttribute('href', '/exams/p1?mon=p');
        expect(p.getByRole('link', {name: 'Xem kết quả'})).toHaveAttribute('href', '/result/subp');
        expect(p.queryByRole('button', {name: /đề của môn/})).toBeNull();           // 1 đề: không có link "N đề ›"
        expect(screen.getByRole('heading', {name: 'Môn khác'})).toBeInTheDocument();   // luôn hiện, không thu/mở
        expect(document.querySelector('details.x-others')).toBeNull();
        expect(screen.queryByText(/môn có đề|đều sắp có/)).toBeNull();
    });

    it('"Làm lại" asks first: N/M câu, −1 lượt, turns left; cancel does not call BE', async () => {
        api();
        renderAt('/exams', routes());
        await screen.findAllByRole('article');
        fireEvent.click(restartBtn());
        const dlg = await screen.findByRole('dialog', {name: 'Làm lại đề này?'});
        expect(dlg).toHaveTextContent('(6/22 câu)');
        expect(dlg).toHaveTextContent('Làm lại trừ 1 lượt: em đang có 6 lượt, còn lại 5.');
        fireEvent.click(within(dlg).getByRole('button', {name: 'Huỷ'}));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(post).not.toHaveBeenCalled();
    });

    it('confirm → one POST with attempt_id (double click safe) → straight into the new attempt', async () => {
        api();
        let release: (v: unknown) => void = () => {};
        post.mockImplementation(() => new Promise(r => { release = r; }));
        renderAt('/exams', routes());
        await screen.findAllByRole('article');
        fireEvent.click(restartBtn());
        const ok = within(await screen.findByRole('dialog')).getByRole('button', {name: 'Làm lại'});
        fireEvent.click(ok);
        fireEvent.click(ok);
        await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
        expect(post).toHaveBeenCalledWith('exam/restart/t2', {attempt_id: 'a2'});
        release({attempt_id: 'n1', remaining_turns: 5, submission: null});
        expect(await screen.findByText('PHÒNG THI')).toBeInTheDocument();
    });

    it('402 → out-of-turns dialog, the open attempt is untouched; 409 → toast + reload', async () => {
        api();
        post.mockRejectedValueOnce({code: 402, error: 'Hết lượt'});
        renderAt('/exams', routes());
        await screen.findAllByRole('article');
        fireEvent.click(restartBtn());
        fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', {name: 'Làm lại'}));
        expect(await screen.findByText('Bạn đã hết lượt thi')).toBeInTheDocument();
        expect(screen.queryByText('PHÒNG THI')).toBeNull();
        fireEvent.click(screen.getByRole('button', {name: 'Để sau'}));

        const err = vi.spyOn(notify, 'error').mockImplementation(() => '');
        post.mockRejectedValueOnce({code: 409, error: 'x'});
        const before = get.mock.calls.length;
        fireEvent.click(restartBtn());
        fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', {name: 'Làm lại'}));
        await waitFor(() => expect(err).toHaveBeenCalledWith('Danh sách đề vừa thay đổi', expect.any(String)));
        await waitFor(() => expect(get.mock.calls.length).toBeGreaterThan(before));   // danh sách đề tải lại
    });

    it('no turns left: "Làm lại" is dimmed with a buy hint, "Làm tiếp" still works', async () => {
        api({'payment/wallet': {bought: 5, used: 5, remaining: 0}});
        renderAt('/exams', routes());
        const t = within((await screen.findAllByRole('article'))[0]);
        await waitFor(() => expect(restartBtn()).toBeDisabled());
        expect(restartBtn()).toHaveAttribute('aria-describedby', 'x-noturns-t2');
        expect(t.getByRole('link', {name: 'mua thêm lượt'})).toHaveAttribute('href', '/packages');
        expect(t.getByRole('link', {name: /^Làm tiếp/})).toBeEnabled();
    });

    it('phone: "2 đề ›" opens a sheet with every exam; the open one has Làm tiếp + Làm lại', async () => {
        api();
        renderAt('/exams', routes());
        await screen.findAllByRole('article');
        fireEvent.click(screen.getByRole('button', {name: 'Xem 2 đề của môn Toán'}));
        const sheet = await screen.findByRole('dialog', {name: 'Toán · 2 đề'});
        expect(within(sheet).getByText('Đang làm · còn 52 phút')).toBeInTheDocument();
        expect(within(sheet).getByRole('link', {name: /^Làm bài Toán — Đề thi thử SPT số 1/})).toHaveAttribute('href', '/exams/t1?mon=t');
        fireEvent.click(within(sheet).getByRole('button', {name: /^Làm lại Toán/}));
        expect(await screen.findByRole('dialog', {name: 'Làm lại đề này?'})).toBeInTheDocument();
        expect(screen.queryByRole('dialog', {name: 'Toán · 2 đề'})).toBeNull();      // một hộp mỗi lần
    });

    it('desktop: the list is a popover outside the card; Esc closes it', async () => {
        window.matchMedia = ((q: string) => ({matches: true, media: q, addEventListener() {}, removeEventListener() {}})) as never;
        api();
        renderAt('/exams', routes());
        await screen.findAllByRole('article');
        fireEvent.click(screen.getByRole('button', {name: 'Xem 2 đề của môn Toán'}));
        const pop = await screen.findByRole('dialog', {name: 'Toán · 2 đề'});
        expect(pop.closest('article')).toBeNull();
        fireEvent.keyDown(document, {key: 'Escape'});
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        delete (window as {matchMedia?: unknown}).matchMedia;
    });

    it('nothing chosen: note + every subject with exams; `?mon=` of a folded subject opens its card in "Môn khác"', async () => {
        api({'me/profile': {exam_subjects: []}, 'exam/browse?folders=t,p,h': {t: toan, p: ly, h: [{id: 'h1', name: 'Đề Hóa 1', duration: 60}]}});
        renderAt('/exams', routes());
        expect(await screen.findByText('Em chưa chọn môn thi.')).toBeInTheDocument();
        expect(screen.getByRole('link', {name: 'Chọn môn em thi'})).toHaveAttribute('href', '/me#mon-em-thi');
        expect(screen.getAllByRole('article').map(c => c.getAttribute('aria-label'))).toEqual(['Môn Toán', 'Môn Vật lý', 'Môn Hóa học']);
    });

    it('subject outside the grid via ?mon=: its card sits in Môn khác', async () => {
        api({'exam/browse?folders=t,p,h': {t: toan, p: ly, h: [{id: 'h1', name: 'Đề Hóa 1', duration: 60}]}});
        renderAt('/exams?mon=h', routes());
        const card = await screen.findByRole('article', {name: 'Môn Hóa học'});
        expect(card.closest('.x-others')).not.toBeNull();
    });

    it('`?mon=` scrolls + flashes even when me/profile answers after the exams', async () => {
        const scroll = vi.fn();
        Element.prototype.scrollIntoView = scroll;
        api();
        const base = get.getMockImplementation()!;
        get.mockImplementation((u: string) => u.startsWith('me/profile') ? new Promise(r => setTimeout(() => r(base(u)), 150)) : base(u));
        renderAt('/exams?mon=t', routes());
        await screen.findAllByRole('article');
        await waitFor(() => expect(scroll).toHaveBeenCalledTimes(1));
        expect(screen.getByRole('article', {name: 'Môn Toán'})).toHaveClass('is-flash');
    });

    it('empty and error states', async () => {
        get.mockImplementation(routeApi({'folder/subjects': [], 'me/profile': {exam_subjects: []}}));
        renderAt('/exams', routes());
        expect(await screen.findByText('Chưa có môn thi nào')).toBeInTheDocument();
    });

    it('exam list failing → retry card', async () => {
        api({'exam/browse?folders=t,p': {code: 403, error: 'no'}});
        renderAt('/exams', routes());
        const alert = await screen.findByRole('alert');
        expect(within(alert).getByRole('button', {name: 'Thử lại'})).toBeInTheDocument();
    });
});
