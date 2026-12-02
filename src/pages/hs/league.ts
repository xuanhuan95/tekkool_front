import type {League, LastWeek, TierKey} from '../../types/student';

/** Tiers low → high with the promote / demote counts of a full group of 30 (business-rules "Xếp hạng giải đấu theo bậc"). */
export const TIERS: {key: TierKey; name: string; up: number; down: number}[] = [
    {key: 'tapsu', name: 'Tập sự', up: 10, down: 0},
    {key: 'chamchi', name: 'Chăm chỉ', up: 7, down: 5},
    {key: 'butpha', name: 'Bứt phá', up: 5, down: 5},
    {key: 'tinhanh', name: 'Tinh anh', up: 5, down: 5},
    {key: 'thukhoa', name: 'Thủ khoa', up: 0, down: 5},
];

export const tierIndex = (k: TierKey) => TIERS.findIndex(t => t.key === k);
export const tierName = (k: TierKey) => TIERS[tierIndex(k)]?.name ?? '';
/** Tier above / below `k`, '' at the ends. */
export const nextTierName = (k: TierKey) => TIERS[tierIndex(k) + 1]?.name ?? '';
export const prevTierName = (k: TierKey) => TIERS[tierIndex(k) - 1]?.name ?? '';

/** "2026-11-29" / "2026-11-29T23:59:59+07:00" → "29/11" (read from the text: it is already Vietnam time). */
export function dayMonth(iso: string): string {
    return iso.slice(8, 10) + '/' + iso.slice(5, 7);
}

/** Countdown to the end of the week: "3 ngày 4 giờ" · "5 giờ 12 phút" · "42 phút"; null once it has passed. */
export function countdown(endIso: string, now: number): string | null {
    const end = new Date(endIso).getTime();
    if (!Number.isFinite(end) || end <= now) return null;
    const min = Math.max(1, Math.ceil((end - now) / 60000));
    const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
    if (d > 0) return d + ' ngày ' + h + ' giờ';
    if (h > 0) return h + ' giờ ' + m + ' phút';
    return m + ' phút';
}

/** Where the student stands: in the promotion zone, the demotion zone, between, or on a tier with no zone to chase. */
export type Standing = 'up' | 'down' | 'mid' | 'hold';

export function standing(l: League): Standing | null {
    if (!l.me || !l.group) return null;
    if (l.me.zone === 'up') return 'up';
    if (l.me.zone === 'down') return 'down';
    return l.group.promote_count > 0 ? 'mid' : 'hold';
}

/** Small group wording ("2 bạn đầu lên …") vs a full one ("top 5 lên …"). */
export function zoneSummary(l: League): string {
    const g = l.group;
    if (!g) return '';
    const full = g.size >= 30;
    const parts = ['Nhóm ' + g.size + ' bạn'];
    if (g.promote_count) parts.push((full ? 'top ' + g.promote_count : g.promote_count + ' bạn đầu') + ' lên ' + nextTierName(l.tier));
    else parts.push('bậc cao nhất');
    if (g.demote_count) parts.push((full ? g.demote_count + ' cuối' : g.demote_count + ' bạn cuối') + ' xuống ' + prevTierName(l.tier));
    return parts.join(' · ');
}

/** Strip subtitle when there is no group yet; null `last_week` (new student or no result) → no subtitle. */
export function lastWeekLine(lw: LastWeek | null): string {
    if (!lw) return '';
    if (!lw.seen) return 'Tuần mới bắt đầu';
    return 'Tuần trước: ' + {up: 'lên bậc', stay: 'giữ bậc', down: 'xuống bậc'}[lw.result];
}

/** Title / lines of the Monday result box. */
export function resultText(lw: LastWeek) {
    const from = TIERS[tierIndex(lw.from_tier)], to = TIERS[tierIndex(lw.to_tier)];
    const title = {up: 'Em lên bậc ', stay: 'Em giữ bậc ', down: 'Em xuống bậc '}[lw.result] + to.name + (lw.result === 'up' ? '!' : '');
    const line = {
        up: `Hạng ${lw.rank}/${lw.size} — trong top ${from.up} của nhóm ${from.name}.`,
        stay: `Hạng ${lw.rank}/${lw.size} nhóm ${from.name} — ngoài vùng lên và vùng xuống.`,
        down: `Hạng ${lw.rank}/${lw.size} nhóm ${from.name} — trong ${from.down} bạn cuối.`,
    }[lw.result];
    const next = nextTierName(lw.to_tier);
    const tip = to.up === 0 ? `Thủ khoa là bậc cao nhất: tránh ${to.down} bạn cuối để giữ bậc.` : {
        up: `Tuần này em thi ở bậc ${to.name}: top ${to.up} nhóm lên ${next}.`,
        stay: `Tuần này top ${to.up} nhóm ${to.name} sẽ lên ${next} — em cần vào top ${to.up}.`,
        down: `Lấy lại bậc ngay tuần này: top ${to.up} nhóm ${to.name} lên lại ${next}.`,
    }[lw.result];
    return {title, line, tip, from, to};
}

