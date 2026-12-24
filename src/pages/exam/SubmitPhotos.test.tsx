import {beforeEach, describe, expect, it, vi} from 'vitest';
import {act, fireEvent, render, screen, within} from '@testing-library/react';
import {MemoryRouter, Route, Routes} from 'react-router-dom';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';

import Api from '../../services/api';
import ExamRoom from './ExamRoom';
import type {TestExam} from '../../types/exam';

/* SPT-205: submitting while an essay photo is still uploading. */

const essay = (id: string) => ({id, type: 'FreeAnswer', data: {question: 'Bài viết ' + id}, markedAnswer: null});
const exam = (mode: boolean): TestExam => ({
    id: 'E1', name: 'Văn', remaining_sec: 3000, exam_mode_2027: mode,
    sections: [{id: 'S1', name: 'Phần I. Tự luận', questions: [essay('Q1'), essay('Q2')]}],
});

let done: (v: {images: string[]}) => void;
let fail: (e: unknown) => void;
let signal: AbortSignal;
let post: ReturnType<typeof vi.fn>;

const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const submits = () => post.mock.calls.filter(c => c[0] === 'exam/submit/E1').length;
const open = async (mode: boolean, leftMs: number | null) => {
    const view = render(
        <QueryClientProvider client={new QueryClient()}>
            <MemoryRouter initialEntries={['/do-exam/E1']}>
                <Routes>
                    <Route path='/do-exam/:examId' element={<ExamRoom examId='E1' exam={exam(mode)}
                                                                      deadlineMs={leftMs === null ? null : Date.now() + leftMs}/>}/>
                    <Route path='*' element={<p>result page</p>}/>
                </Routes>
            </MemoryRouter>
        </QueryClientProvider>);
    await advance(0);
    fireEvent.change(document.querySelector('.hs-aimgs-box input[type=file]:not([capture])')!,
        {target: {files: [new File(['x'], 'a.jpg', {type: 'image/jpeg'})]}});
    await advance(0);
    return view;
};
const pressSubmit = async () => {
    fireEvent.click(screen.getAllByRole('button', {name: 'Nộp bài'})[0]);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', {name: /^Nộp (bài|lại)$/}));
    await advance(0);
};

beforeEach(() => {
    vi.restoreAllMocks();
    vi.useFakeTimers();
    window.localStorage.clear();
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
    post = vi.fn().mockResolvedValue({id: 'R1'});
    vi.spyOn(Api, 'post').mockImplementation(post as unknown as typeof Api.post);
    vi.spyOn(Api, 'upload').mockImplementation(((_url: string, _file: File, s: AbortSignal) => new Promise((resolve, reject) => {
        signal = s;
        done = resolve as typeof done;
        fail = reject;
        s?.addEventListener('abort', () => reject(new DOMException('signal is aborted', 'AbortError')));
    })) as typeof Api.upload);
    return () => { vi.useRealTimers(); };
});

describe.each([['normal', false], ['2027', true]])('press "Nộp bài" during an upload (%s mode)', (_, mode) => {
    it('waits for the photo, then submits once', async () => {
        await open(mode, 3_000_000);
        await pressSubmit();
        await advance(5000);
        expect(submits()).toBe(0);
        await act(async () => done({images: ['a']}));
        await advance(200);
        expect(submits()).toBe(1);
        expect(screen.getByText('result page')).toBeInTheDocument();
    });

    it('a failed photo stops the submit and shows its question; the next press submits', async () => {
        await open(mode, 3_000_000);
        if (mode) fireEvent.click(within(document.querySelector<HTMLElement>('.vt-qgrid')!).getByRole('button', {name: /^Câu 2,/}));
        const scrolled: Element[] = [];
        Element.prototype.scrollIntoView = function () { scrolled.push(this); };
        await pressSubmit();
        await act(async () => fail({code: 500, error: 'Lỗi máy chủ'}));
        await advance(200);
        expect(submits()).toBe(0);
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(screen.getByText('Bài viết Q1')).toBeInTheDocument();
        expect(screen.getByRole('alert')).toHaveTextContent('Lỗi máy chủ');
        expect(scrolled[scrolled.length - 1]).toBe(screen.getByRole('alert'));   // B205-1: the line itself, not the question's top
        delete (Element.prototype as Partial<Element>).scrollIntoView;
        await pressSubmit();
        expect(submits()).toBe(1);
    });
});

it('gives up after 30 s: upload aborted, Vietnamese error, the next press submits', async () => {
    await open(false, null);
    await pressSubmit();
    await advance(29_000);
    expect(signal.aborted).toBe(false);
    await advance(1500);
    expect(signal.aborted).toBe(true);
    expect(submits()).toBe(0);
    expect(screen.getByRole('alert')).toHaveTextContent('Chưa tải ảnh lên được. Kiểm tra mạng rồi thử lại.');
    await pressSubmit();
    expect(submits()).toBe(1);
});

describe('time up during an upload', () => {
    it('waits for a photo that lands within the server grace', async () => {
        await open(false, 2000);
        await advance(6000);
        expect(submits()).toBe(0);
        await act(async () => done({images: ['a']}));
        await advance(200);
        expect(submits()).toBe(1);
    });

    it('submits at deadline + 8 s when the photo is still not there', async () => {
        await open(false, 2000);
        await advance(9500);
        expect(submits()).toBe(0);
        await advance(1000);
        expect(submits()).toBe(1);
    });

    it('a failed photo does not stop the automatic submit', async () => {
        await open(false, 2000);
        await advance(3000);
        await act(async () => fail({code: 500, error: 'x'}));
        await advance(200);
        expect(submits()).toBe(1);
    });

    it('a manual submit still waiting at the deadline follows the automatic rule', async () => {
        await open(false, 5000);
        await pressSubmit();
        await advance(12_000);
        expect(submits()).toBe(0);
        await advance(1500);
        expect(submits()).toBe(1);
    });

    it('woke up long after the deadline: no waiting', async () => {
        await open(false, 60_000);
        vi.setSystemTime(Date.now() + 90_000);
        await advance(1100);
        expect(submits()).toBe(1);
    });
});

it('leaving the room while waiting does not submit', async () => {
    const view = await open(false, 3_000_000);
    await pressSubmit();
    view.unmount();
    await advance(40_000);
    expect(submits()).toBe(0);
});
