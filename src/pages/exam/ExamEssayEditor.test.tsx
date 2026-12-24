import {beforeEach, describe, expect, it, vi} from 'vitest';
import {act, fireEvent, render, screen, within} from '@testing-library/react';
import {MemoryRouter, Route, Routes} from 'react-router-dom';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';

import Api from '../../services/api';
import TakeExam from './TakeExam';

/* SPT-204: one question at a time, each essay has its own editor (undo history, pending keystrokes). */

const essay = (id: string) => ({id, type: 'FreeAnswer', data: {question: 'Bài viết ' + id}, markedAnswer: null});

const open = async () => {
    vi.spyOn(Api, 'get').mockResolvedValue({
        id: 'E1', name: 'Văn', remaining_sec: 3000, exam_mode_2027: true,
        sections: [{id: 'S1', name: 'Phần I. Tự luận', questions: [essay('Q1'), essay('Q2')]}],
        section_lock: {open_block: 'essay', essay_section_ids: ['S1']},
    });
    const post = vi.spyOn(Api, 'post').mockResolvedValue({});
    render(
        <QueryClientProvider client={new QueryClient({defaultOptions: {queries: {retry: false}}})}>
            <MemoryRouter initialEntries={['/do-exam/E1']}>
                <Routes><Route path='/do-exam/:examId' element={<TakeExam/>}/></Routes>
            </MemoryRouter>
        </QueryClientProvider>);
    await screen.findByText('Bài viết Q1');
    return post;
};

const editor = () => {
    const boxes = document.querySelectorAll('.ProseMirror');
    expect(boxes).toHaveLength(1);   // the previous essay's box must be gone
    return (boxes[0] as unknown as {editor: import('@tiptap/react').Editor}).editor;
};
const type = (text: string) => act(() => { editor().commands.insertContent(text); });
const go = async (n: number) => {
    fireEvent.click(within(document.querySelector<HTMLElement>('.vt-qgrid')!).getByRole('button', {name: new RegExp(`^Câu ${n},`)}));
    await screen.findByText('Bài viết Q' + n);
};
/** Longer than the editor debounce (500 ms) + the autosave debounce (800 ms). */
const settle = () => act(() => new Promise(r => setTimeout(r, 1600)));
const saves = (post: Awaited<ReturnType<typeof open>>) => post.mock.calls.map(c => [c[0], (c[1] as {answer: string}).answer]);

beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
});

describe('essay editor in one-question mode', () => {
    it('undo on the next essay never brings back, nor saves, the previous essay', async () => {
        const post = await open();
        type('bai cau mot');
        await settle();
        await go(2);
        act(() => { editor().commands.undo(); });
        expect.soft(editor().getText()).toBe('');
        await settle();
        await go(1);
        expect.soft(editor().getText()).toBe('bai cau mot');
        await settle();
        // Q2 may save its own empty box (undo of the initial sync), never Q1's text.
        expect(saves(post)).toEqual([['exam/save_answer/Q1', '<p>bai cau mot</p>'], ['exam/save_answer/Q2', '<p></p>']]);
    }, 15_000);   // three real debounce waits

    it('leaving before the debounce fires still saves the text to the question it was typed in', async () => {
        const post = await open();
        type('go roi di ngay');
        await go(2);
        expect.soft(editor().getText()).toBe('');
        await settle();
        expect(saves(post)).toEqual([['exam/save_answer/Q1', '<p>go roi di ngay</p>']]);
        await go(1);
        expect.soft(editor().getText()).toBe('go roi di ngay');
    });
});
