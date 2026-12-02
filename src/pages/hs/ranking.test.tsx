import {describe, it, expect, vi, beforeEach, afterEach} from 'vitest';
import {fireEvent, screen, waitFor, within} from '@testing-library/react';

const {get, post} = vi.hoisted(() => ({get: vi.fn(), post: vi.fn()}));
vi.mock('../../services/api', () => ({default: {get, post}, setToken: vi.fn()}));

import RankingPage from './RankingPage';
import {countdown, lastWeekLine, resultText, standing, zoneSummary} from './league';
import {renderAt, routeApi} from './testUtils';
import {useAuthStore} from '../../stores/authStore';
import type {LastWeek, League, LeagueEntry} from '../../types/student';

const names = ['Đinh Gia Hân', 'Ngô Tuấn Kiệt', 'Trần Minh Anh', 'Bùi Đức Anh', 'Cao Thanh Tâm', 'Vũ Ngọc Mai'];
/** Group of `names.length` rows, my row at `me` (1-based); zones as BE would send them. */
function group(me: number, up: number, down: number): Pick<League, 'group' | 'me'> {
    const entries: LeagueEntry[] = names.map((name, i) => ({
        rank: i + 1, name, is_me: i + 1 === me, points: 190 - 10 * i, exams: 11 - i, score_sum: 80 - 5 * i,
        zone: i < up ? 'up' : i >= names.length - down ? 'down' : null,
    }));
    const mine = entries[me - 1];
    return {
        group: {id: 'g', size: entries.length, promote_count: up, demote_count: down, entries},
        me: {...mine, gap_to_promote: mine.zone ? null : 16, gap_to_safe: mine.zone === 'down' ? 16 : null,
            lead_over_next_zone: mine.zone === 'up' ? 6 : null},
    };
}
const league = (o: Partial<League> = {}): League => ({
    tier: 'butpha', tier_index: 2, week_start: '2026-11-23', week_end: '2026-11-29T23:59:59+07:00',
    last_week: null, ...group(3, 5, 0), ...o,
});
const lw = (o: Partial<LastWeek> = {}): LastWeek => ({
    week_start: '2026-11-16', week_end: '2026-11-22', from_tier: 'chamchi', to_tier: 'butpha', result: 'up',
    rank: 4, size: 30, exams: 7, points: 112.5, seen: false, ...o,
});

describe('league logic', () => {
    const end = '2026-11-29T23:59:59+07:00', at = (iso: string) => new Date(iso).getTime();
    it('countdown: days+hours, hours+minutes, minutes, over', () => {
        expect(countdown(end, at('2026-11-26T19:59:59+07:00'))).toBe('3 ngày 4 giờ');
        expect(countdown(end, at('2026-11-29T18:47:59+07:00'))).toBe('5 giờ 12 phút');
        expect(countdown(end, at('2026-11-29T23:17:59+07:00'))).toBe('42 phút');
        expect(countdown(end, at('2026-11-30T00:00:00+07:00'))).toBeNull();
    });
    it('standing: zone from BE, else chase the promotion zone, else nothing to chase (top tier)', () => {
        expect(standing(league())).toBe('up');
        expect(standing(league(group(5, 2, 1)))).toBe('mid');
        expect(standing(league(group(6, 2, 1)))).toBe('down');
        expect(standing(league({tier: 'thukhoa', ...group(2, 0, 1)}))).toBe('hold');
        expect(standing(league({group: null, me: null}))).toBeNull();
    });
    it('zone summary: full group "top 5 lên", small group "2 bạn đầu lên"', () => {
        const full = league(); full.group!.size = 30;
        expect(zoneSummary(full)).toBe('Nhóm 30 bạn · top 5 lên Tinh anh');
        expect(zoneSummary(league({tier: 'tinhanh', ...group(4, 2, 1)}))).toBe('Nhóm 6 bạn · 2 bạn đầu lên Thủ khoa · 1 bạn cuối xuống Bứt phá');
    });
    it('last week texts', () => {
        expect(resultText(lw()).title).toBe('Em lên bậc Bứt phá!');
        expect(resultText(lw({result: 'stay', to_tier: 'chamchi', rank: 15})).tip).toBe('Tuần này top 7 nhóm Chăm chỉ sẽ lên Bứt phá — em cần vào top 7.');
        expect(resultText(lw({result: 'down', to_tier: 'tapsu', rank: 28})).line).toBe('Hạng 28/30 nhóm Chăm chỉ — trong 5 bạn cuối.');
        expect(lastWeekLine(null)).toBe('');
        expect(lastWeekLine(lw({seen: true, result: 'stay'}))).toBe('Tuần trước: giữ bậc');
    });
});

describe('RankingPage (SPT-146)', () => {
    beforeEach(() => {
        get.mockReset(); post.mockReset(); post.mockResolvedValue({seen: true});
        vi.useFakeTimers({toFake: ['Date']});   // only the clock: the countdown needs "now" inside the week
        vi.setSystemTime(new Date('2026-11-26T19:59:59+07:00'));
        useAuthStore.setState({user: {id: 'me', name: 'Trần Minh Anh', email: 'a@b.vn', group: 'student'}});
    });
    afterEach(() => vi.useRealTimers());
    const open = (l: League | Error) => {
        get.mockImplementation(routeApi({'ranking/league': l}));
        return renderAt('/ranking', [['/ranking', <RankingPage/>]]);
    };

    it('in the promotion zone: strip, zone lines, rows with points, my card; no subject filter, no other boards', async () => {
        open(league());
        expect(await screen.findByRole('heading', {name: 'Bậc Bứt phá'})).toBeInTheDocument();
        expect(screen.getByRole('timer')).toHaveTextContent('Còn 3 ngày 4 giờ · tới Chủ nhật 29/11, 23:59');
        expect(screen.getByText('Đinh Gia Hân')).toBeInTheDocument();
        expect(screen.getByText('190,0')).toBeInTheDocument();
        const list = screen.getByRole('region', {name: 'Nhóm Bứt phá, 6 bạn'});
        expect(within(list).getByText(/top 5 lên Tinh anh/)).toBeInTheDocument();
        expect(within(list).queryByText(/Vùng xuống bậc/)).toBeNull();   // demote_count 0: no demotion line
        expect(screen.getByText('Em đang ở vùng lên bậc.')).toBeInTheDocument();
        expect(screen.getByText('9 đề × 10')).toBeInTheDocument();
        expect(screen.getByRole('link', {name: 'Làm đề'})).toHaveAttribute('href', '/exams');
        expect(screen.queryByRole('tab')).toBeNull();
        expect(screen.queryByRole('button', {name: 'Tất cả môn'})).toBeNull();
        expect(get).toHaveBeenCalledTimes(1);
        expect(get).toHaveBeenCalledWith('ranking/league');
    });

    it('in the demotion zone: red note with the gap, line above the zone', async () => {
        open(league(group(6, 2, 2)));
        expect(await screen.findByText('Em đang ở vùng xuống bậc.')).toBeInTheDocument();
        expect(screen.getByText(/để ra khỏi vùng/)).toHaveTextContent('Còn 16,0 điểm để ra khỏi vùng (vượt hạng 4)');
        expect(screen.getAllByText(/2 bạn cuối xuống Chăm chỉ/)).toHaveLength(2);   // strip subtitle + zone line
    });

    it('not in a group yet: join card, no board, how-to card still there', async () => {
        open(league({tier: 'chamchi', group: null, me: null, last_week: lw({seen: true, result: 'stay'})}));
        expect(await screen.findByText('Nộp 1 bài để vào giải tuần này')).toBeInTheDocument();
        expect(screen.getByText('Tuần trước: giữ bậc')).toBeInTheDocument();
        expect(screen.getByText('Top 7 lên')).toBeInTheDocument();
        expect(screen.getByText('5 cuối xuống')).toBeInTheDocument();
        expect(screen.queryByRole('region', {name: /^Nhóm /})).toBeNull();
        expect(screen.getByText('Cách tính điểm và lên bậc')).toBeInTheDocument();
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('Monday box shows once: closing tells BE and the box goes away', async () => {
        open(league({last_week: lw()}));
        const box = await screen.findByRole('dialog');
        expect(within(box).getByText('Em lên bậc Bứt phá!')).toBeInTheDocument();
        expect(within(box).getByText('Hạng 4/30 — trong top 7 của nhóm Chăm chỉ.')).toBeInTheDocument();
        expect(within(box).getByText('112,5')).toBeInTheDocument();
        fireEvent.click(within(box).getByRole('button', {name: 'Xem bảng'}));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(post).toHaveBeenCalledTimes(1);
        expect(post).toHaveBeenCalledWith('ranking/league_seen', {});
    });

    it('box already seen (reload after closing): nothing opens, nothing posted', async () => {
        open(league({last_week: lw({seen: true})}));
        await screen.findByRole('heading', {name: 'Bậc Bứt phá'});
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(post).not.toHaveBeenCalled();
    });

    it('loading: title and "Đang tải nhóm của em…", no strip yet', async () => {
        get.mockImplementation(() => new Promise(() => {}));
        renderAt('/ranking', [['/ranking', <RankingPage/>]]);
        expect(screen.getByRole('heading', {name: 'Bảng xếp hạng'})).toBeInTheDocument();
        expect(await screen.findByText('Đang tải nhóm của em…')).toBeInTheDocument();
        expect(screen.queryByLabelText('Bậc giải đấu')).toBeNull();
    });

    it('API error: message with a retry, no blank screen', async () => {
        open({code: 500, error: 'boom'} as unknown as Error);
        expect(await screen.findByText('Không tải được bảng xếp hạng', {}, {timeout: 3000})).toBeInTheDocument();   // 5xx is retried once
        expect(screen.getByRole('button', {name: /thử lại/i})).toBeInTheDocument();
    });
});
