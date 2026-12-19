import {vnClock} from '../../lib/format';
import type {SignupGiftBody, SignupGiftSetting} from '../../queries/manage';

export const GIFT_MAX_TURNS = 50;

/** Form state: strings as typed; `from`/`to` are `datetime-local` values (YYYY-MM-DDTHH:MM, giờ VN). */
export interface GiftForm {enabled: boolean; turns: string; mode: 'until_off' | 'window'; from: string; to: string}
export type GiftErrors = Partial<Record<'turns' | 'from' | 'to', string>>;

/** API ISO giờ VN ("2026-12-15T00:00:00+07:00") → giá trị datetime-local. Cắt chuỗi, không đổi múi giờ. */
const toLocal = (iso: string | null) => iso ? iso.slice(0, 16) : '';

export const formFromSaved = (s: SignupGiftSetting): GiftForm =>
    ({enabled: s.enabled, turns: String(s.turns), mode: s.mode, from: toLocal(s.start), to: toLocal(s.end)});

/** "2026-12-15T00:00" → "15/12/2026 00:00". */
export function dmyHm(v: string | null): string {
    const m = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d:\d\d)/.exec(v || '');
    return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}` : '';
}

/** `updated_at` của BE là UTC không hậu tố Z → đổi sang giờ VN: "14/12/2026 21:30". */
export function vnDmyHm(iso: string | null): string {
    const d = vnClock(iso);
    if (!d) return '';
    const p = (n: number) => String(n).padStart(2, '0');
    return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

/** 1024 → "1.024". */
export const fmtCount = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export function validateGift(f: GiftForm): GiftErrors {
    const e: GiftErrors = {};
    const n = Number(f.turns);
    if (!/^\d+$/.test(f.turns.trim()) || n < 1 || n > GIFT_MAX_TURNS) e.turns = `Nhập số nguyên từ 1 đến ${GIFT_MAX_TURNS}.`;
    if (f.mode === 'window') {
        if (!f.from) e.from = 'Chọn ngày và giờ bắt đầu.';
        if (!f.to) e.to = 'Chọn ngày và giờ kết thúc.';
        else if (f.from && f.to <= f.from) e.to = '“Đến” phải sau “Từ”.';
    }
    return e;
}

/** Từ = giây :00, Đến = :59 để tính trọn phút cuối. Không kèm múi giờ (BE hiểu là giờ VN). */
export function giftBody(f: GiftForm): SignupGiftBody {
    const win = f.mode === 'window';
    return {enabled: f.enabled, turns: Number(f.turns), mode: f.mode, start: win ? f.from + ':00' : null, end: win ? f.to + ':59' : null};
}

/** Chỉ hỏi xác nhận khi Lưu chuyển Tắt → Bật (theo cấu hình đã lưu). */
export const needsConfirm = (saved: SignupGiftSetting, f: GiftForm) => !saved.enabled && f.enabled;
