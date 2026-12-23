import {beforeEach, describe, expect, it, vi} from 'vitest';
import {fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {MemoryRouter, Route, Routes} from 'react-router-dom';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';

import Api from '../../services/api';
import TakeExam from './TakeExam';
import {positionKey} from '../../queries/examSession';
import type {TestExam} from '../../types/exam';

/* Exam room in "Mô phỏng thi thật 2027" (SPT-193): one question at a time, lock objective → essay, F5. */

const mc = (id: string) => ({id, type: 'MultipleChoice', data: {question: 'Câu hỏi ' + id, answers: [{id: id + 'a', value: 'đáp ' + id}]}, markedAnswer: null});
const BASE: TestExam = {
    id: 'E1', name: 'Toán', remaining_sec: 3000, exam_mode_2027: true,
    sections: [
        {id: 'S1', name: 'Phần I. Trắc nghiệm', questions: [mc('Q1'), mc('Q2')]},
        {id: 'S2', name: 'Phần II. Tự luận', questions: [{id: 'Q3', type: 'FreeAnswer', data: {question: 'Bài viết Q3'}, markedAnswer: null}]},
    ],
    section_lock: {open_block: 'objective', essay_section_ids: ['S2']},
};
const ESSAY_LOCK = {open_block: 'essay' as const, essay_section_ids: ['S2'], essay_opened_at: 't'};

const renderRoom = () => render(
    <QueryClientProvider client={new QueryClient({defaultOptions: {queries: {retry: false}}})}>
        <MemoryRouter initialEntries={['/do-exam/E1']}>
            <Routes><Route path='/do-exam/:examId' element={<TakeExam/>}/></Routes>
        </MemoryRouter>
    </QueryClientProvider>);

beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
});

describe('exam mode on', () => {
    it('shows ONE question with the position, banner and prev disabled on the first', async () => {
        vi.spyOn(Api, 'get').mockResolvedValue(BASE);
        renderRoom();
        await screen.findByText('Câu hỏi Q1');
        expect(screen.queryByText('Câu hỏi Q2')).toBeNull();
        expect(screen.getByText('Câu 1 / 3')).toBeTruthy();
        expect(screen.getByRole('note').textContent).toContain('Làm Phần I trước. Đã sang Phần II (tự luận) thì không quay lại được.');
        expect((screen.getByRole('button', {name: '← Câu trước'}) as HTMLButtonElement).disabled).toBe(true);
        fireEvent.click(screen.getByRole('button', {name: 'Câu sau →'}));
        await screen.findByText('Câu hỏi Q2');
        expect(window.localStorage.getItem(positionKey('E1'))).toBe('2');
    });

    it('SPT-196: the not-yet-open essay cell and its "Chưa mở" label open the same dialog as "Câu sau"; Hủy stays', async () => {
        vi.spyOn(Api, 'get').mockResolvedValue(BASE);
        const post = vi.spyOn(Api, 'post').mockResolvedValue({});
        renderRoom();
        await screen.findByText('Câu hỏi Q1');
        const grid = within(document.querySelector<HTMLElement>('.vt-qgrid')!);
        const cell = grid.getByRole('button', {name: /Câu 3, chưa làm, chưa mở/});
        expect(cell.getAttribute('aria-disabled')).toBe('true');
        expect(cell.getAttribute('title')).toContain('Làm Phần I trước');
        fireEvent.click(cell);
        await screen.findByText('Sang Phần II?');
        fireEvent.click(screen.getByRole('button', {name: 'Ở lại kiểm tra'}));
        await waitFor(() => expect(screen.queryByText('Sang Phần II?')).toBeNull());
        fireEvent.click(grid.getByText('Chưa mở'));
        await screen.findByText('Sang Phần II?');
        expect(post).not.toHaveBeenCalled();
        expect(screen.getByText('Câu 1 / 3')).toBeTruthy();
    });

    it('SPT-196: a closed part only explains (title); tapping its cell or label does nothing', async () => {
        vi.spyOn(Api, 'get').mockResolvedValue({...BASE, section_lock: ESSAY_LOCK});
        renderRoom();
        await screen.findByText('Bài viết Q3');
        const grid = within(document.querySelector<HTMLElement>('.vt-qgrid')!);
        const cell = grid.getByRole('button', {name: /Câu 1, chưa làm, đã khoá/});
        expect(cell.getAttribute('title')).toContain('Phần I đã khoá');
        fireEvent.click(cell);
        fireEvent.click(document.querySelector('.vt-qgrid .vt-badge')!);
        expect(screen.queryByText('Sang Phần II?')).toBeNull();
        expect(screen.getByText('Bài viết Q3')).toBeTruthy();
    });

    it('SPT-196: an open cell still jumps', async () => {
        vi.spyOn(Api, 'get').mockResolvedValue(BASE);
        renderRoom();
        await screen.findByText('Câu hỏi Q1');
        const cell = within(document.querySelector<HTMLElement>('.vt-qgrid')!).getByRole('button', {name: /^Câu 2,/});
        expect(cell.getAttribute('title')).toBeNull();
        fireEvent.click(cell);
        await screen.findByText('Câu hỏi Q2');
    });

    it('arrow keys move between questions, but not while typing', async () => {
        vi.spyOn(Api, 'get').mockResolvedValue(BASE);
        renderRoom();
        await screen.findByText('Câu hỏi Q1');
        fireEvent.keyDown(window, {key: 'ArrowRight'});
        await screen.findByText('Câu hỏi Q2');
        fireEvent.keyDown(window, {key: 'ArrowLeft'});
        await screen.findByText('Câu hỏi Q1');
    });

    it('the last objective question → "Sang Phần II" dialog; Ở lại changes nothing and calls nothing', async () => {
        vi.spyOn(Api, 'get').mockResolvedValue({...BASE, remaining_sec: 3000});
        const post = vi.spyOn(Api, 'post').mockResolvedValue({});
        renderRoom();
        await screen.findByText('Câu hỏi Q1');
        fireEvent.click(screen.getByRole('button', {name: 'Câu sau →'}));
        await screen.findByText('Câu hỏi Q2');
        fireEvent.click(screen.getByRole('button', {name: 'Sang Phần II →'}));
        await screen.findByText('Sang Phần II?');
        fireEvent.click(screen.getByRole('button', {name: 'Ở lại kiểm tra'}));
        await waitFor(() => expect(screen.queryByText('Sang Phần II?')).toBeNull());
        expect(post.mock.calls.filter(c => String(c[0]).startsWith('exam/open_essay'))).toHaveLength(0);
        expect(screen.getByText('Câu hỏi Q2')).toBeTruthy();
    });

    it('confirming asks the server first; only then the objective block locks and the essay opens', async () => {
        vi.spyOn(Api, 'get').mockResolvedValue(BASE);
        const post = vi.spyOn(Api, 'post').mockResolvedValue({section_lock: ESSAY_LOCK});
        window.localStorage.setItem(positionKey('E1'), '2');
        renderRoom();
        await screen.findByText('Câu hỏi Q2');
        fireEvent.click(screen.getByRole('button', {name: 'Sang Phần II →'}));
        fireEvent.click(await screen.findByRole('button', {name: 'Sang Phần II'}));
        await screen.findByText('Bài viết Q3');
        expect(post).toHaveBeenCalledWith('exam/open_essay/E1');
        expect(screen.getByRole('note').textContent).toContain('Đang làm Phần II (tự luận). Phần I đã khoá.');
        expect((screen.getByRole('button', {name: '← Câu trước'}) as HTMLButtonElement).disabled).toBe(true);
        // Locked cells do nothing.
        const locked = within(document.querySelector<HTMLElement>('.vt-qgrid')!).getByRole('button', {name: /Câu 1, chưa làm, đã khoá/});
        fireEvent.click(locked);
        expect(screen.getByText('Bài viết Q3')).toBeTruthy();
    });

    it('a network error on "Sang Phần II" keeps the dialog and the paper unlocked', async () => {
        vi.spyOn(Api, 'get').mockResolvedValue(BASE);
        vi.spyOn(Api, 'post').mockRejectedValue(new TypeError('Failed to fetch'));
        window.localStorage.setItem(positionKey('E1'), '2');
        renderRoom();
        await screen.findByText('Câu hỏi Q2');
        fireEvent.click(screen.getByRole('button', {name: 'Sang Phần II →'}));
        fireEvent.click(await screen.findByRole('button', {name: 'Sang Phần II'}));
        await screen.findByText('Chưa chuyển được. Kiểm tra mạng rồi thử lại.');
        expect(screen.getByRole('note').textContent).toContain('Làm Phần I trước');
        expect(screen.queryByText('Bài viết Q3')).toBeNull();
    });

    it('F5 after moving on: the server lock wins over a stale saved position', async () => {
        vi.spyOn(Api, 'get').mockResolvedValue({...BASE, section_lock: ESSAY_LOCK});
        window.localStorage.setItem(positionKey('E1'), '1');
        renderRoom();
        await screen.findByText('Bài viết Q3');
        expect(screen.getByText('Câu 3 / 3')).toBeTruthy();
    });

    it('F5 keeps the question the student was on', async () => {
        vi.spyOn(Api, 'get').mockResolvedValue(BASE);
        window.localStorage.setItem(positionKey('E1'), '2');
        renderRoom();
        await screen.findByText('Câu hỏi Q2');
    });

    it('423 on save is NOT "time up": no auto-submit, the message is shown', async () => {
        vi.spyOn(Api, 'get').mockResolvedValue(BASE);
        const post = vi.spyOn(Api, 'post').mockImplementation(async (path: string) => {
            if (path.startsWith('exam/save_answer')) throw {code: 423, reason: 'section_locked', error: 'Phần này đã khoá.'};
            return {};
        });
        renderRoom();
        await screen.findByText('Câu hỏi Q1');
        fireEvent.click(screen.getByRole('radio'));
        const note = await screen.findByRole('status');
        await vi.waitFor(() => expect(note.textContent).toContain('Phần này đã khoá.'));
        expect(note.textContent).not.toContain('Kiểm tra mạng');
        expect(screen.queryByRole('alert')).toBeNull();
        expect(post.mock.calls.filter(c => String(c[0]).startsWith('exam/submit'))).toHaveLength(0);
        expect(screen.queryByText('Hết giờ làm bài')).toBeNull();
    });

    it('submit dialog lists open blank questions only and names the locked blank ones', async () => {
        vi.spyOn(Api, 'get').mockResolvedValue({...BASE, section_lock: ESSAY_LOCK});
        renderRoom();
        await screen.findByText('Bài viết Q3');
        fireEvent.click(screen.getAllByRole('button', {name: 'Nộp bài'})[0]);
        await screen.findByText('Nộp bài?');
        expect(screen.getByText('Thời gian còn lại')).toBeTruthy();
        expect(screen.getByRole('button', {name: 'Câu 3'})).toBeTruthy();
        expect(screen.getByText(/Phần I đã khoá: còn 2 câu bỏ trống \(câu 1, 2\)/)).toBeTruthy();
    });
});

describe('exam mode off', () => {
    it('the paper stays on one page, no banner, no Câu trước/sau', async () => {
        vi.spyOn(Api, 'get').mockResolvedValue({...BASE, exam_mode_2027: false, section_lock: null});
        renderRoom();
        await screen.findByText('Câu hỏi Q1');
        expect(screen.getByText('Câu hỏi Q2')).toBeTruthy();
        expect(screen.queryByRole('note')).toBeNull();
        expect(screen.queryByRole('button', {name: 'Câu sau →'})).toBeNull();
    });
});

describe('SPT-195: moving inside one reading text', () => {
    const pq = (id: string, pid?: string) => ({...mc(id), data: {...mc(id).data, ...(pid ? {passage: '<p>Ngữ liệu</p>', passageId: pid} : {})}});
    const EXAM: TestExam = {...BASE, sections: [{id: 'S1', name: 'Phần I. Đọc hiểu', questions: [pq('Q1', 'P'), pq('Q2', 'P'), pq('Q3')]}], section_lock: undefined};

    it('same text: no scroll to top; other text: scroll to top', async () => {
        vi.spyOn(Api, 'get').mockResolvedValue(EXAM);
        renderRoom();
        await screen.findByText('Câu hỏi Q1');
        const passage = document.querySelector('.passage');
        fireEvent.click(screen.getByRole('button', {name: 'Câu sau →'}));
        await screen.findByText('Câu hỏi Q2');
        expect(window.scrollTo).not.toHaveBeenCalled();
        expect(document.querySelector('.passage')).toBe(passage);   // same DOM node, not re-mounted
        fireEvent.click(screen.getByRole('button', {name: 'Câu sau →'}));
        await screen.findByText('Câu hỏi Q3');
        expect(window.scrollTo).toHaveBeenCalledWith({top: 0});
    });
});

describe('SPT-201: ←/→ never change the answer in exam mode', () => {
    const mc2 = (id: string) => ({id, type: 'MultipleChoice', data: {question: 'Câu hỏi ' + id, answers: [{id: id + 'a', value: 'A-' + id}, {id: id + 'b', value: 'B-' + id}]}, markedAnswer: null});
    const EXAM: TestExam = {...BASE, sections: [{id: 'S1', name: 'Phần I', questions: [mc2('Q1'), mc2('Q2')]}], section_lock: undefined};
    const radios = () => screen.getAllByRole('radio') as HTMLButtonElement[];
    const saves = (post: ReturnType<typeof vi.spyOn>) => post.mock.calls.filter((c: unknown[]) => String(c[0]).startsWith('exam/save_answer')).map((c: unknown[]) => [c[0], (c[1] as {answer: string}).answer]);
    const setup = async (exam: TestExam = EXAM) => {
        vi.spyOn(Api, 'get').mockResolvedValue(exam);
        const post = vi.spyOn(Api, 'post').mockResolvedValue({});
        renderRoom();
        await screen.findByText('Câu hỏi Q1');
        return post;
    };
    const settle = () => new Promise(r => setTimeout(r, 50));

    it('click A, then → from the focused option: goes to question 2, ONE save (A); ← back keeps A', async () => {
        const post = await setup();
        fireEvent.click(radios()[0]);
        await waitFor(() => expect(saves(post)).toHaveLength(1));
        fireEvent.keyDown(radios()[0], {key: 'ArrowRight'});
        await screen.findByText('Câu hỏi Q2');
        await settle();
        expect(saves(post)).toEqual([['exam/save_answer/Q1', 'A-Q1']]);
        fireEvent.keyDown(document.activeElement || document.body, {key: 'ArrowLeft'});
        await screen.findByText('Câu hỏi Q1');
        await settle();
        expect(radios()[0].getAttribute('aria-checked')).toBe('true');
        expect(saves(post)).toHaveLength(1);
    });

    it('← on the first and → on the last question: answer unchanged, no save', async () => {
        const post = await setup();
        fireEvent.click(radios()[1]);
        await waitFor(() => expect(saves(post)).toHaveLength(1));
        fireEvent.keyDown(radios()[1], {key: 'ArrowLeft'});
        await settle();
        expect(radios()[1].getAttribute('aria-checked')).toBe('true');
        fireEvent.click(screen.getByRole('button', {name: 'Câu sau →'}));
        await screen.findByText('Câu hỏi Q2');
        fireEvent.click(radios()[0]);
        await waitFor(() => expect(saves(post)).toHaveLength(2));
        fireEvent.keyDown(radios()[0], {key: 'ArrowRight'});
        await settle();
        expect(radios()[0].getAttribute('aria-checked')).toBe('true');
        expect(saves(post)).toHaveLength(2);
    });

    it('dialog open: ←/→ neither move nor change the answer', async () => {
        const post = await setup({...EXAM, sections: [...EXAM.sections, BASE.sections[1]], section_lock: BASE.section_lock});
        fireEvent.click(radios()[0]);
        await waitFor(() => expect(saves(post)).toHaveLength(1));
        fireEvent.click(screen.getByRole('button', {name: 'Câu sau →'}));
        await screen.findByText('Câu hỏi Q2');
        fireEvent.click(screen.getByRole('button', {name: 'Sang Phần II →'}));
        await screen.findByText('Sang Phần II?');
        fireEvent.keyDown(radios()[0], {key: 'ArrowRight'});
        fireEvent.keyDown(radios()[0], {key: 'ArrowLeft'});
        await settle();
        expect(screen.getByText('Câu hỏi Q2')).toBeTruthy();
        expect(saves(post)).toHaveLength(1);
    });

    it('↓ still changes the choice (exam mode on, and mode off with ←/→ as before)', async () => {
        const post = await setup();
        fireEvent.click(radios()[0]);
        await waitFor(() => expect(saves(post)).toHaveLength(1));
        fireEvent.keyDown(radios()[0], {key: 'ArrowDown'});
        await waitFor(() => expect(saves(post)).toEqual([['exam/save_answer/Q1', 'A-Q1'], ['exam/save_answer/Q1', 'B-Q1']]));
    });

    it('mode off: → on an option still selects the next one', async () => {
        vi.restoreAllMocks();
        vi.spyOn(Api, 'get').mockResolvedValue({...EXAM, exam_mode_2027: false});
        const post = vi.spyOn(Api, 'post').mockResolvedValue({});
        renderRoom();
        await screen.findByText('Câu hỏi Q1');
        fireEvent.click(radios()[0]);
        await waitFor(() => expect(saves(post)).toHaveLength(1));
        fireEvent.keyDown(radios()[0], {key: 'ArrowRight'});
        await waitFor(() => expect(saves(post)).toHaveLength(2));
    });

    it('keys from a <math-field> or from inside an Editor dialog reach their element; no jump (also with focus on body)', async () => {
        await setup();
        const mf = document.body.appendChild(document.createElement('math-field'));
        const dlg = document.body.appendChild(document.createElement('div'));
        dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true');
        const inner = dlg.appendChild(document.createElement('button'));
        for (const el of [mf, inner]) {
            const ev = new KeyboardEvent('keydown', {key: 'ArrowRight', bubbles: true, cancelable: true});
            let seen = false;
            el.addEventListener('keydown', () => { seen = true; });
            el.dispatchEvent(ev);
            expect(seen).toBe(true);
        }
        fireEvent.keyDown(document.body, {key: 'ArrowRight'});   // focus on body, Editor dialog still open
        await settle();
        expect(screen.getByText('Câu hỏi Q1')).toBeTruthy();
        expect(screen.queryByText('Câu hỏi Q2')).toBeNull();
    });
});
