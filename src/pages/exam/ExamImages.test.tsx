import {beforeEach, describe, expect, it, vi} from 'vitest';
import {fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {MemoryRouter, Route, Routes} from 'react-router-dom';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';

import Api from '../../services/api';
import TakeExam from './TakeExam';
import type {TestExam} from '../../types/exam';

/* SPT-204: an essay answered with photos only counts as answered; the photo list survives leaving the question. */

const essay = (id: string, markedImages: string[] = []) => ({id, type: 'FreeAnswer', data: {question: 'Bài viết ' + id}, markedAnswer: null, markedImages});
const exam = (mode: boolean, images: string[] = []): TestExam => ({
    id: 'E1', name: 'Văn', remaining_sec: 3000, exam_mode_2027: mode,
    sections: [{id: 'S1', name: 'Phần I. Tự luận', questions: [essay('Q1', images), essay('Q2')]}],
    ...(mode ? {section_lock: {open_block: 'essay' as const, essay_section_ids: ['S1']}} : {}),
});

const open = async (data: TestExam) => {
    vi.spyOn(Api, 'get').mockResolvedValue(data);
    const view = render(
        <QueryClientProvider client={new QueryClient({defaultOptions: {queries: {retry: false}}})}>
            <MemoryRouter initialEntries={['/do-exam/E1']}>
                <Routes><Route path='/do-exam/:examId' element={<TakeExam/>}/></Routes>
            </MemoryRouter>
        </QueryClientProvider>);
    await screen.findByText('Bài viết Q1');
    return view;
};

const grid = () => within(document.querySelector<HTMLElement>('.vt-qgrid')!);
const cell = (n: number, state: 'đã làm' | 'chưa làm') => grid().queryByRole('button', {name: new RegExp(`^Câu ${n}, ${state}`)});
/** Library input of the n-th "Ảnh bài làm" box on screen. */
const pick = (n = 0) => fireEvent.change(document.querySelectorAll('.hs-aimgs-box')[n].querySelectorAll('input[type=file]')[1],
    {target: {files: [new File(['x'], 'bai.jpg', {type: 'image/jpeg'})]}});
const go = (n: number) => fireEvent.click(grid().getByRole('button', {name: new RegExp(`^Câu ${n},`)}));
const photos = () => screen.queryAllByAltText(/^Ảnh bài làm \d/).length;

beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
});

describe.each([['normal', false], ['2027', true]])('photo-only essay answer (%s mode)', (_, mode) => {
    it('uploading marks it answered, removing the last photo unmarks it', async () => {
        vi.spyOn(Api, 'upload').mockResolvedValue({images: ['a']});
        vi.spyOn(Api, 'post').mockResolvedValue({images: []});
        await open(exam(mode));
        expect(cell(1, 'chưa làm')).toBeTruthy();
        pick();
        await waitFor(() => expect(cell(1, 'đã làm')).toBeTruthy());
        expect(cell(2, 'chưa làm')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', {name: 'Xoá ảnh 1'}));
        await waitFor(() => expect(cell(1, 'chưa làm')).toBeTruthy());
    });

    it('photos already on the server (F5) count, also in "Nộp bài?"', async () => {
        await open(exam(mode, ['a']));
        expect(cell(1, 'đã làm')).toBeTruthy();
        fireEvent.click(screen.getAllByRole('button', {name: 'Nộp bài'})[0]);
        const dialog = within(await screen.findByRole('dialog'));
        expect(dialog.queryByRole('button', {name: /^(Câu )?1( ›)?$/})).toBeNull();
        expect(dialog.getByRole('button', {name: /^(Câu )?2( ›)?$/})).toBeTruthy();
    });
});

describe('one question at a time: the photo list follows the question', () => {
    it('keeps an upload and a removal after leaving and coming back', async () => {
        vi.spyOn(Api, 'upload').mockResolvedValue({images: ['a']});
        vi.spyOn(Api, 'post').mockResolvedValue({images: []});
        await open(exam(true));
        pick();
        await waitFor(() => expect(photos()).toBe(1));
        go(2);
        await screen.findByText('Bài viết Q2');
        expect(photos()).toBe(0);
        go(1);
        await screen.findByText('Bài viết Q1');
        expect(photos()).toBe(1);
        fireEvent.click(screen.getByRole('button', {name: 'Xoá ảnh 1'}));
        await waitFor(() => expect(photos()).toBe(0));
        go(2);
        go(1);
        expect(photos()).toBe(0);
    });

    it('an upload that finishes after the student moved on lands on its own question', async () => {
        let done!: (v: {images: string[]}) => void;
        vi.spyOn(Api, 'upload').mockReturnValue(new Promise(r => { done = r; }));
        await open(exam(true));
        pick();
        go(2);
        await screen.findByText('Bài viết Q2');
        // the next question's box must not inherit the spinner of the previous one
        expect(screen.queryByRole('button', {name: /Đang tải lên/})).toBeNull();
        done({images: ['a']});
        await waitFor(() => expect(cell(1, 'đã làm')).toBeTruthy());
        expect(cell(2, 'chưa làm')).toBeTruthy();
        expect(photos()).toBe(0);
        go(1);
        await screen.findByText('Bài viết Q1');
        expect(photos()).toBe(1);
    });
});
