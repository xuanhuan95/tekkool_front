/** Shapes of the student endpoints used by the HS screens (read from tekkool_back apis/*.py). */

/** `folder/subjects` — one root folder = one subject, with the viewer's progress. */
export type SubjectSummary = {
    id: string;
    name: string;
    /** Admin only: hidden subjects are listed for Admin and absent for everyone else (SPT-65). */
    hidden?: boolean;
    /** Exams in the subject (its folder + child folders). */
    exams: number;
    /** Exams the viewer has submitted at least once. */
    done: number;
    last: {
        id: string;
        exam_id: string;
        exam_name?: string | null;
        status?: string | null;
        score?: number | null;
        max_score?: number | null;
        submitted_at?: string | null;
    } | null;
};

/** `exam/fetch/<id>` — metadata only (no questions, no answers). */
export type ExamMeta = {
    id: string;
    name: string;
    duration?: number | null;
    /** Folder id (subject or a child set). */
    folder?: string | null;
    /** Serialised Section references — only the count is used. */
    sections?: unknown[];
    /** Bank exam structure: one slot per part. */
    structure?: Array<{block_type?: string; title?: string}>;
    banks?: string[];
    /** Reading-box «Cho biết» (HTML), shown sticky for the whole attempt. */
    shared_info?: string[];
    /** SPT-60 `exam/fetch`: structure preview, one row per (part, question type). No content. */
    parts?: ExamPart[];
};

export type ExamPartType = 'mcq' | 'tf' | 'short' | 'essay';

export type ExamPart = {
    name: string | null;
    type: ExamPartType;
    /** Questions (Đúng/Sai counted per 4-statement question); for bank exams: blocks → approx. */
    count: number;
    /** null when unknown (bank exam of a subject without weights). */
    points_total: number | null;
    /** Bank exam: drawn per attempt, numbers are indicative ("khoảng"). */
    approx?: boolean;
};

/** Student title tiers (SPT-64, computed by BE core_title.py): newbie < diligent < warrior < conqueror. */
export type TitleKey = 'newbie' | 'diligent' | 'warrior' | 'conqueror';

/** Next tier and how to get there — a ready-made sentence from BE ("Còn 3 bài nữa trong tháng này…"). */
export type TitleHint = {name: string; hint: string};

/** Title as BE sends it; `next` only on me/profile (null at the top tier). */
export type StudentTitle = {key: TitleKey; name: string; next?: TitleHint | null};

/** `me/profile`. */
export type MeProfile = {
    id: string;
    name: string;
    email: string;
    group: string | null;
    /** Subjects the teacher is in charge of (Admin assigns); students: []. */
    subjects?: string[];
    /** SPT-64: null = no tier reached (or not a student). */
    title?: StudentTitle | null;
    /** SPT-64: next tier hint, present even when `title` is null (students only). */
    title_next?: TitleHint | null;
    /** SPT-136: folder ids of the subjects the student sits (3–7); old accounts / teachers: []. */
    exam_subjects?: string[];
    /** SPT-137: weekly practice streak (Mon–Sun, Vietnam time); teachers/Admin: null. */
    streak?: Streak | null;
    /** SPT-146: highest league tier ever reached (students). */
    best_tier?: TierKey;
    /** SPT-166: false = Google-only account (no password yet): "Đặt mật khẩu" without the old-password field. */
    has_password?: boolean;
};

export type Streak = {
    /** Weeks in a row. */
    current: number;
    best: number;
    this_week_done: boolean;
    /** 7 booleans Mon→Sun of the current week: that day has a submitted attempt. */
    this_week: boolean[];
};

/** SPT-146: league tiers, lowest → highest. */
export type TierKey = 'tapsu' | 'chamchi' | 'butpha' | 'tinhanh' | 'thukhoa';

/** One row of the student's league group (`ranking/league`). */
export type LeagueEntry = {
    rank: number;
    name: string;
    is_me: boolean;
    points: number;
    exams: number;
    /** Best-score part of `points` (points − 10 × exams). */
    score_sum: number;
    zone: 'up' | 'down' | null;
};

export type LeagueMe = LeagueEntry & {
    /** Points to reach the last rank of the promotion zone; null when already inside it (or top tier). */
    gap_to_promote: number | null;
    /** In the demotion zone: points to the rank just above it. */
    gap_to_safe: number | null;
    /** In the promotion zone: lead over the first rank outside it. */
    lead_over_next_zone: number | null;
};

export type LastWeek = {
    week_start: string;
    week_end: string;
    from_tier: TierKey;
    to_tier: TierKey;
    result: 'up' | 'stay' | 'down';
    rank: number;
    size: number;
    exams: number;
    points: number;
    /** The Monday result box was already closed. */
    seen: boolean;
};

export type League = {
    tier: TierKey;
    tier_index: number;
    week_start: string;
    /** Sunday 23:59:59 Vietnam time, ISO with +07:00 — the countdown target. */
    week_end: string;
    /** null: no submission this week yet → no group. */
    group: {id: string; size: number; promote_count: number; demote_count: number; entries: LeagueEntry[]} | null;
    me: LeagueMe | null;
    /** null: last week had no submission. */
    last_week: LastWeek | null;
};
