import {afterEach, describe, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, screen, waitFor} from '@testing-library/react';
import {useLocation} from 'react-router-dom';

import {todayVn} from '../../lib/format';
import Attempts from './Attempts';
import {activePreset, addDays, presetRange} from './attempts-range';
import {mockApi, renderAt} from './testutil';

const today = todayVn();
const student = {id: 's1', name: 'Vũ Ngọc Mai', email: 'mai@x.vn'};
const counts = {students: 2, attempts: 3, submitted: 2, abandoned: 1};
const API = {
    'admin_exams/summary': {date_from: today, date_to: today, bucket: 'hour', ...counts, prev: counts,
        change_pct: {students: 0, attempts: 20, submitted: null, abandoned: 0}, series: [{key: 9, attempts: 3, students: 2}]},
    'admin_exams/students': {items: [{student, attempts: 3, submitted: 2, abandoned: 1, exams: 2, avg_score: 7.4, pending_grading: 0, last_attempt_at: null}], total: 1, page: 1, limit: 20},
    'admin_exams/attempts': {items: [], total: 0, page: 1, limit: 20},
    'admin_exams/list': {totals: {attempts: 3, submitted: 2, students: 2}, items: [], total: 0, page: 1, limit: 20},
    'admin_exams/live': {in_progress_students: 3, in_progress_attempts: 4, at: new Date().toISOString()},
    'folder/subjects': [],
};
const Probe = () => <output data-testid='url'>{useLocation().search}</output>;
const show = (path: string) => renderAt(<><Attempts/><Probe/></>, path);
const url = () => new URLSearchParams(screen.getByTestId('url').textContent || '');

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('date presets are derived from from/to', () => {
    it('each preset lights itself', () => {
        for (const p of ['today', '7d', '30d', 'all'] as const) {
            const r = presetRange(p, today);
            expect(activePreset(r.from, r.to, today)).toBe(p);
        }
    });
    it('anything else is "custom"', () => {
        expect(activePreset(addDays(today, -3), today, today)).toBe('custom');
        expect(activePreset(today, addDays(today, -1), today)).toBe('custom');
    });
});

describe('Attempts page', () => {
    it('opens on "Theo học sinh" and lights the preset that matches the URL', async () => {
        mockApi(API);
        show('/manage/attempts?' + new URLSearchParams(presetRange('7d', today)));
        expect(await screen.findByRole('tab', {name: 'Theo học sinh', selected: true})).toBeTruthy();
        expect(screen.getByRole('tab', {name: '7 ngày', selected: true})).toBeTruthy();
        expect(await screen.findByText('Vũ Ngọc Mai')).toBeTruthy();
    });

    it('switching tab keeps the range in the URL and clears the tab filters', async () => {
        mockApi(API);
        show(`/manage/attempts?from=${today}&to=${today}&q=mai&page=3`);
        fireEvent.click(await screen.findByRole('tab', {name: 'Theo đề'}));
        await waitFor(() => expect(url().get('tab')).toBe('exams'));
        expect(url().get('from')).toBe(today);
        expect(url().has('q')).toBe(false);
        expect(url().has('page')).toBe(false);
        fireEvent.click(screen.getByRole('tab', {name: 'Theo học sinh'}));
        await waitFor(() => expect(url().has('tab')).toBe(false));
    });

    it('a quick button writes from/to; the student link keeps the range', async () => {
        mockApi(API);
        show('/manage/attempts');
        fireEvent.click(await screen.findByRole('tab', {name: '30 ngày'}));
        await waitFor(() => expect(url().get('from')).toBe(addDays(today, -29)));
        expect(url().get('to')).toBe(today);
        await waitFor(() => {
            const q = new URL(screen.getByRole('link', {name: 'Vũ Ngọc Mai'}).getAttribute('href')!, 'http://x').searchParams;
            expect([q.get('tab'), q.get('student'), q.get('from')]).toEqual(['attempts', 's1', addDays(today, -29)]);
        });
    });

    it('a student filter in the URL goes to the API and can be removed', async () => {
        const m = mockApi({...API, 'admin_exams/attempts': {items: [{id: 'a1', student, started_at: null, submitted_at: null, auto_submitted: false,
            status: 'abandoned', score10: null, pending_grading: false, exam: {id: 'e1', name: 'Đề 1'}, subject: {id: null, name: 'Toán'}}], total: 1, page: 1, limit: 20}});
        show(`/manage/attempts?tab=attempts&student=s1&from=${today}&to=${today}`);
        fireEvent.click(await screen.findByRole('button', {name: 'Bỏ lọc học sinh'}));
        await waitFor(() => expect(url().has('student')).toBe(false));
        expect(m.get.mock.calls.some(c => String(c[0]).startsWith('admin_exams/attempts') && String(c[0]).includes('student_id=s1'))).toBe(true);
    });

    it('the empty day shows the empty state instead of the table', async () => {
        mockApi({...API, 'admin_exams/summary': {...API['admin_exams/summary'], ...{students: 0, attempts: 0, submitted: 0, abandoned: 0}, series: []}});
        show(`/manage/attempts?from=2026-12-01&to=2026-12-01`);
        expect(await screen.findByText('Không có lượt thi nào')).toBeTruthy();
        expect(screen.getByRole('button', {name: 'Về hôm nay'})).toBeTruthy();
    });

    it('the empty day keeps the search box (students) and the filters (attempts) above the empty state', async () => {
        mockApi({...API, 'admin_exams/summary': {...API['admin_exams/summary'], ...{students: 0, attempts: 0, submitted: 0, abandoned: 0}, series: []}});
        show(`/manage/attempts?from=2026-12-01&to=2026-12-01`);
        expect(await screen.findByPlaceholderText('Tên hoặc email học sinh')).toBeTruthy();
        expect(screen.getByText('Không có lượt thi nào')).toBeTruthy();
        expect(document.querySelector('table')).toBeNull();
        cleanup();
        mockApi({...API, 'admin_exams/summary': {...API['admin_exams/summary'], ...{students: 0, attempts: 0, submitted: 0, abandoned: 0}, series: []}});
        show(`/manage/attempts?from=2026-12-01&to=2026-12-01&tab=attempts`);
        expect(await screen.findByLabelText('Trạng thái')).toBeTruthy();
        expect(screen.getByText('Không có lượt thi nào')).toBeTruthy();
    });
});

describe('live students (đang làm bài)', () => {
    const liveCalls = (get: {mock: {calls: unknown[][]}}) => get.mock.calls.filter(c => String(c[0]).startsWith('admin_exams/live')).length;

    it('shows the count', async () => {
        mockApi(API);
        show('/manage/attempts');
        expect(await screen.findByText(/^cập nhật \d\d:\d\d$/)).toBeTruthy();
        expect(document.querySelector('.vt-mg-live b')?.textContent).toBe('3');
    });

    it('zero shows the empty sentence', async () => {
        mockApi({...API, 'admin_exams/live': {in_progress_students: 0, in_progress_attempts: 0, at: new Date().toISOString()}});
        show('/manage/attempts');
        expect(await screen.findByText('Chưa có học sinh nào đang làm bài')).toBeTruthy();
    });

    it('a failed refresh keeps the old number and says so', async () => {
        let fail = false;
        const {get} = mockApi({...API, 'admin_exams/live': () => fail ? new Error('x') : API['admin_exams/live']});
        show('/manage/attempts');
        await screen.findByText(/^cập nhật \d\d:\d\d$/);
        fail = true;
        fireEvent.click(screen.getByRole('button', {name: 'Làm mới số học sinh đang làm bài'}));
        expect(await screen.findByText('chưa cập nhật được')).toBeTruthy();
        expect(document.querySelector('.vt-mg-live b')?.textContent).toBe('3');
        expect(liveCalls(get)).toBe(2);
    });

    it('the refresh button fetches again and is busy while waiting', async () => {
        const {get} = mockApi(API);
        show('/manage/attempts');
        await screen.findByText(/^cập nhật \d\d:\d\d$/);
        const btn = screen.getByRole('button', {name: 'Làm mới số học sinh đang làm bài'});
        expect(liveCalls(get)).toBe(1);
        fireEvent.click(btn);
        await waitFor(() => expect(liveCalls(get)).toBe(2));
    });
});
