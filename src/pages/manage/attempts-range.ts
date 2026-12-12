/* Pure helpers for the Admin "Lượt thi" screen (SPT-184): quick-range buttons <-> from/to, labels. Kept apart so they test without the DOM. */
import {formatIsoDay} from '../../lib/format';
import type {AttemptsSummary} from '../../queries/manage';

export type Preset = 'today' | '7d' | '30d' | 'all' | 'custom';
export const PRESET_ITEMS: Array<{value: Preset; label: string}> = [
    {value: 'today', label: 'Hôm nay'}, {value: '7d', label: '7 ngày'}, {value: '30d', label: '30 ngày'},
    {value: 'all', label: 'Tất cả'}, {value: 'custom', label: 'Tuỳ chọn'},
];
/** The BE takes at most 366 days. ponytail: "Tất cả" = the last 366 days, until the BE can tell the first attempt's day. */
const BACK: Record<Exclude<Preset, 'custom'>, number> = {today: 0, '7d': 6, '30d': 29, all: 365};

export function addDays(day: string, n: number): string {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Days from..to, both ends counted. */
export function dayCount(from: string, to: string): number {
    const t = (s: string) => Date.parse(s + 'T00:00:00Z');
    return Math.round((t(to) - t(from)) / 86400000) + 1;
}

export function presetRange(p: Exclude<Preset, 'custom'>, today: string): {from: string; to: string} {
    return {from: addDays(today, -BACK[p]), to: today};
}

/** Which button is lit: derived from from/to, never stored (so F5 and the back button stay right). */
export function activePreset(from: string, to: string, today: string): Preset {
    if (to !== today) return 'custom';
    return (['today', '7d', '30d', 'all'] as const).find(p => from === addDays(today, -BACK[p])) ?? 'custom';
}

/** Chip under the title: "Hôm nay · 12/12/2026" · "01/12/2026" · "06/12 – 12/12/2026 · 7 ngày". */
export function rangeTitle(from: string, to: string, today: string): string {
    if (from === to) return (from === today ? 'Hôm nay · ' : '') + formatIsoDay(from);
    const head = from.slice(0, 4) === to.slice(0, 4) ? formatIsoDay(from).slice(0, 5) : formatIsoDay(from);
    return `${head} – ${formatIsoDay(to)} · ${dayCount(from, to)} ngày`;
}

/** "tăng 20% so với 1 ngày trước"; null when the previous range was 0 (nothing to compare). */
export function changeText(pct: number | null, days: number): {text: string; dir: 'up' | 'down' | 'flat'} | null {
    if (pct === null) return null;
    const v = String(Math.abs(pct)).replace('.', ',');
    if (pct > 0) return {text: `tăng ${v}% so với ${days} ngày trước`, dir: 'up'};
    if (pct < 0) return {text: `giảm ${v}% so với ${days} ngày trước`, dir: 'down'};
    return {text: `bằng ${days} ngày trước`, dir: 'flat'};
}

const WEEKDAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

/** Full name of a bar ("20h", "T4 09/12", "12/2026"), for tooltips and the chart summary. */
export function barName(bucket: AttemptsSummary['bucket'], key: number | string): string {
    const k = String(key);
    if (bucket === 'hour') return k + 'h';
    const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(k);
    if (!m) return k;
    if (bucket === 'month') return `${m[2]}/${m[1]}`;
    return `${WEEKDAY[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()]} ${m[3]}/${m[2]}`;
}

/** Label under a bar: 7+ day bars only fit the day number ("07"); fewer keep "T2 07/12". */
export function barLabel(bucket: AttemptsSummary['bucket'], key: number | string, count: number): string {
    if (bucket === 'day' && count >= 7) return String(key).slice(8);
    return barName(bucket, key);
}

/** The bar still running (dashed): this hour (single day = today), today, this month. */
export function runningKey(bucket: AttemptsSummary['bucket'], from: string, today: string, hour: number): number | string | null {
    if (bucket === 'hour') return from === today ? hour : null;
    return bucket === 'month' ? today.slice(0, 7) : today;
}

/** Clicking a day bar -> that day; a month bar -> that month (cut at today). */
export function barRange(bucket: AttemptsSummary['bucket'], key: number | string, today: string): {from: string; to: string} | null {
    const k = String(key);
    if (bucket === 'hour') return null;
    if (bucket === 'day') return k <= today ? {from: k, to: k} : null;
    const first = k + '-01';
    if (first > today) return null;
    const [y, m] = k.split('-').map(Number);
    const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    return {from: first, to: last < today ? last : today};
}
