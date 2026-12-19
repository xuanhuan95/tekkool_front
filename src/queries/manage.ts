/*
 * Admin API (/manage/* screens). Shapes copied from the BE handlers:
 *   apis/admin.py (teachers), apis/admin_users.py, apis/admin_revenue.py, apis/package.py.
 * Every endpoint is admin_required on the BE — hiding the screens on the FE is only UX.
 */
import {keepPreviousData, useMutation, useQuery, useQueryClient} from '@tanstack/react-query';

import Api from '../services/api';
import type {Package, Payment} from '../types/payment';

export type AccountStatus = 'active' | 'locked' | 'never_logged_in';
export type Role = 'student' | 'teacher' | 'admin';

export interface Paged<T> { items: T[]; total: number; page: number; limit: number }

export interface Teacher {
    id: string;
    name: string;
    email: string;
    /** Admin subject ids (SPT-179) and their current names. */
    subject_ids: string[];
    subjects: string[];
    locked: boolean;
    must_change_password: boolean;
    last_login_at: string | null;
    created_at: string | null;
    status: AccountStatus;
    exam_count: number;
}

export interface AdminUser {
    id: string;
    name: string;
    email: string;
    role: Role;
    group: string | null;
    locked: boolean;
    must_change_password: boolean;
    status: AccountStatus;
    created_at: string | null;
    last_login_at: string | null;
    /** Students only (null for teacher/admin). */
    turns_remaining: number | null;
    /** false = Admin account: view only, no lock / reset. */
    manageable: boolean;
    /** Student added by Admin who has not set a password / signed in with Google yet (SPT-183). `status` stays never_logged_in. */
    invite_pending?: boolean;
    /** ISO times of the latest invite mail and its expiry (pending students only). */
    invite_sent_at?: string | null;
    invite_expires_at?: string | null;
}

export interface AdminUserDetail extends AdminUser {
    turns: {bought: number; used: number; remaining: number};
    orders: Array<Payment & {created_at?: string | null}>;
    order_counts: {paid: number; pending: number; failed: number; cancelled?: number};
    submissions: {count: number; exams: number; last_at: string | null};
    exam_count?: number;
}

/** `cancelled` = student cancelled on SePay (SPT-58). */
export type TxStatus = 'paid' | 'pending' | 'failed' | 'mismatch' | 'cancelled';
export type Period = 'day' | 'week' | 'month' | 'all';

export interface RevenueSummary {
    period: Period;
    date_from: string | null;
    date_to: string | null;
    revenue: number;
    prev_revenue: number | null;
    change_pct: number | null;
    orders: Record<TxStatus, number>;
    turns_sold: number;
    buyers: number;
    /** day: key = hour 0–23; week/month: 'YYYY-MM-DD'; all: 'YYYY-MM'. */
    series: Array<{key: number | string; revenue: number}>;
    by_package: Array<{package_id: string | null; name: string | null; orders: number; quantity: number; revenue: number}>;
}

export interface Transaction {
    invoice_number: string;
    sepay_order_id: string | null;
    sepay_transaction_id: string | null;
    user: {id: string; name: string; email: string} | null;
    packages: string[];
    amount: number;
    /** What SePay says it received; null = no proof of payment yet. */
    received: number | null;
    status: TxStatus;
    db_status: string;
    created_at: string | null;
    updated_at: string | null;
    paid_at: string | null;
}

export interface TransactionList extends Paged<Transaction> {
    stats: Record<TxStatus, {count: number; amount: number}>;
}

export type TimelineEvent =
    {event: 'created' | 'reconciled'; at: string | null}
    | {event: 'sepay'; at: string | null; received: number | null}
    | {event: 'credited'; at: string | null; turns: number}
    | {event: 'ipn' | 'reconcile' | 'cancel'; at: string | null; source: string; result: string | null; message: string | null;
       actor: {id: string; name: string; email: string} | null; status_before: string | null; status_after: string | null;
       changed: boolean; amount: number | null; transaction_id: string | null};

export interface TransactionDetail extends Transaction {
    turns: number;
    ipn_count: number;
    /** false → hide the "Đối soát lại" button. */
    can_reconcile: boolean;
    timeline: TimelineEvent[];
    raw_ipn: Record<string, unknown> | null;
    anomalies: Array<{type: AnomalyType; message: string; related?: string[]}>;
}

export type AnomalyType = 'paid_not_credited' | 'paid_no_turns' | 'amount_mismatch' | 'duplicate_transaction'
    | 'paid_without_ipn' | 'pending_stale' | 'double_payment';

export interface Anomaly {
    type: AnomalyType;
    invoice_number: string;
    status: TxStatus;
    amount: number;
    received: number | null;
    user: {id: string; name: string; email: string} | null;
    created_at: string | null;
    message: string;
    sepay_transaction_id?: string;
    related?: string[];
    transaction_ids?: string[];
}

export type ReconcileResultKind = 'credited' | 'already_paid' | 'unchanged' | 'cancelled' | 'failed' | 'amount_mismatch'
    | 'not_found_on_sepay' | 'sepay_error';

export interface ReconcileResponse {
    result: ReconcileResultKind;
    message: string;
    status_before: string;
    status_after: string;
    sepay: {order_status: string; amount: string; order_id: string} | null;
    transaction: TransactionDetail;
}

export interface ReconcileList { items: Anomaly[]; total: number; counts: Partial<Record<AnomalyType, number>> }

/** ?a=1&b=x — drops empty values so the BE sees "no filter", not "filter by ''". */
export function qs(params: Record<string, string | number | null | undefined>): string {
    const parts = Object.entries(params)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(String(v)));
    return parts.length ? '?' + parts.join('&') : '';
}

const id = (s: string) => encodeURIComponent(s);

// ---------- Teachers (SPT-27) ----------
export interface TeacherFilter { q?: string; subject_id?: string; status?: string; page?: number; limit?: number }

export function useTeachers(f: TeacherFilter) {
    return useQuery({
        queryKey: ['manage', 'teachers', f],
        queryFn: () => Api.get<Paged<Teacher>>('admin/teachers' + qs({...f})),
        placeholderData: keepPreviousData,
    });
}

export function useCreateTeacher() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (body: {name: string; email: string; password: string; subject_ids: string[]}) =>
            Api.post<Teacher>('admin/create_teacher', body),
        onSuccess: () => { qc.invalidateQueries({queryKey: ['manage']}); },
    });
}

export function useUpdateTeacherSubjects() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({userId, subject_ids}: {userId: string; subject_ids: string[]}) =>
            Api.post<Teacher>('admin/update_teacher_subjects/' + id(userId), {subject_ids}),
        onSuccess: () => { qc.invalidateQueries({queryKey: ['manage']}); },
    });
}

export function useLockTeacher() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({userId, lock}: {userId: string; lock: boolean}) =>
            Api.post<Teacher>((lock ? 'admin/lock_teacher/' : 'admin/unlock_teacher/') + id(userId)),
        onSuccess: () => { qc.invalidateQueries({queryKey: ['manage']}); },
    });
}

// ---------- Users (SPT-47) ----------
export interface UserFilter { group?: string; status?: string; q?: string; page?: number; limit?: number }

export function useUsers(f: UserFilter) {
    return useQuery({
        queryKey: ['manage', 'users', f],
        queryFn: () => Api.get<Paged<AdminUser> & {counts: Record<Role, number>}>('admin_users/list' + qs({...f})),
        placeholderData: keepPreviousData,
    });
}

export function useUserDetail(userId: string | null) {
    return useQuery({
        queryKey: ['manage', 'user', userId],
        queryFn: () => Api.get<AdminUserDetail>('admin_users/detail/' + id(userId!)),
        enabled: !!userId,
    });
}

export function useLockUser() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({userId, lock}: {userId: string; lock: boolean}) =>
            Api.post<AdminUser>((lock ? 'admin_users/lock/' : 'admin_users/unlock/') + id(userId)),
        onSuccess: () => { qc.invalidateQueries({queryKey: ['manage']}); },
    });
}

/** BE generates the temp password when none is given. It is returned ONCE and never stored in clear. */
export function useResetPassword() {
    return useMutation({
        mutationFn: (userId: string) =>
            Api.post<AdminUser & {temp_password: string; generated: boolean}>('admin_users/reset_password/' + id(userId), {}),
    });
}

// ---------- Free turns from Admin (SPT-174) ----------
export interface Grant { invoice_number: string; date: string; turns: number; note: string }
export interface BulkGrantResult {
    granted: Array<{user_id: string; email: string; invoice_number: string; remaining: number}>;
    /** `email` is null when the account was not found. */
    failed: Array<{user_id: string; email: string | null; reason: string}>;
}

export function useGrants(userId: string | null) {
    return useQuery({
        queryKey: ['manage', 'grants', userId],
        queryFn: () => Api.get<Grant[]>('admin_users/grants/' + id(userId!)),
        enabled: !!userId,
    });
}

export function useGrantTurns() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({userId, turns, note}: {userId: string; turns: number; note: string}) =>
            Api.post<{invoice_number: string; turns: number; remaining: number}>('admin_users/grant_turns/' + id(userId), {turns, note}),
        onSuccess: () => { qc.invalidateQueries({queryKey: ['manage']}); },
    });
}

export function useGrantTurnsBulk() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({userIds, turns, note}: {userIds: string[]; turns: number; note: string}) =>
            Api.post<BulkGrantResult>('admin_users/grant_turns_bulk', {user_ids: userIds, turns, note}),
        onSuccess: () => { qc.invalidateQueries({queryKey: ['manage']}); },
    });
}

// ---------- Admin adds students by email (SPT-183) ----------
export interface AddStudentsPreview {
    new: Array<{email: string; name: string}>;
    existing: Array<{email: string; role: Role}>;
    invalid: Array<{email: string; reason: string}>;
}
export interface AddStudentsResult {
    created: Array<{email: string; user_id: string}>;
    /** Account created but the invite mail failed: Admin resends it from the student's page. */
    mail_failed: Array<{email: string; user_id: string}>;
    skipped: Array<{email: string; reason: string}>;
}

export function useAddStudentsPreview() {
    return useMutation({mutationFn: (emails: string) => Api.post<AddStudentsPreview>('admin_users/add_students_preview', {emails})});
}

export function useAddStudents() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (emails: string) => Api.post<AddStudentsResult>('admin_users/add_students', {emails}),
        onSuccess: () => { qc.invalidateQueries({queryKey: ['manage']}); },
    });
}

export function useResendInvite() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (userId: string) => Api.post<AdminUser & {mail_sent: boolean}>('admin_users/resend_invite/' + id(userId), {}),
        onSuccess: () => { qc.invalidateQueries({queryKey: ['manage']}); },
    });
}

// ---------- Emails blocked from sign-up (SPT-167) ----------
export interface BlockedEmail { email: string; blocked_at: string; reason: string }

export function useBlockedEmails(f: {q?: string; page?: number; limit?: number}) {
    return useQuery({
        queryKey: ['manage', 'blocked-emails', f],
        queryFn: () => Api.get<Paged<BlockedEmail>>('admin_register_block/list' + qs({...f})),
        placeholderData: keepPreviousData,
    });
}

export function useUnblockEmail() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (email: string) => Api.post<{email: string; unblocked: boolean}>('admin_register_block/unblock', {email}),
        onSuccess: () => { qc.invalidateQueries({queryKey: ['manage', 'blocked-emails']}); },
    });
}

// ---------- Packages (SPT-23) ----------
export const ADMIN_PACKAGES_KEY = ['manage', 'packages'] as const;

export function useAdminPackages() {
    return useQuery({queryKey: ADMIN_PACKAGES_KEY, queryFn: () => Api.get<Package[]>('package/list?all=1')});
}

export type PackageInput = {name: string; turns: number; price: number; description: string; order?: number;
    active: boolean; coming_soon: boolean; featured: boolean};

export function usePackageMutations() {
    const qc = useQueryClient();
    const done = () => {
        qc.invalidateQueries({queryKey: ADMIN_PACKAGES_KEY});
        qc.invalidateQueries({queryKey: ['package', 'list']});   // the student sales page
    };
    return {
        create: useMutation({mutationFn: (b: PackageInput) => Api.post<Package>('package/create', b), onSuccess: done}),
        update: useMutation({
            mutationFn: ({pkgId, body}: {pkgId: string; body: Partial<PackageInput>}) =>
                Api.post<Package>('package/update/' + id(pkgId), body),
            onSuccess: done,
        }),
        reorder: useMutation({mutationFn: (ids: string[]) => Api.post<Package[]>('package/reorder', {ids}), onSuccess: done}),
        remove: useMutation({
            mutationFn: (pkgId: string) =>
                Api.post<{deleted: boolean}>('package/remove/' + id(pkgId)),
            onSuccess: done,
        }),
    };
}

// ---------- Revenue + transactions (SPT-23, SPT-47) ----------
export function useRevenueSummary(period: Period, date?: string) {
    return useQuery({
        queryKey: ['manage', 'revenue', period, date],
        queryFn: () => Api.get<RevenueSummary>('admin_revenue/summary' + qs({period, date})),
        placeholderData: keepPreviousData,
    });
}

export interface TxFilter { status?: string; from?: string; to?: string; q?: string; page?: number; limit?: number }

export function useTransactions(f: TxFilter, enabled = true) {
    return useQuery({
        queryKey: ['manage', 'transactions', f],
        queryFn: () => Api.get<TransactionList>('admin_revenue/transactions' + qs({...f})),
        placeholderData: keepPreviousData,
        enabled,
    });
}

export function useTransaction(inv: string | null) {
    return useQuery({
        queryKey: ['manage', 'transaction', inv],
        queryFn: () => Api.get<TransactionDetail>('admin_revenue/transaction/' + id(inv!)),
        enabled: !!inv,
    });
}

/** SPT-87: ask SePay again. The response carries the fresh detail, so the cache is set from it (no second GET). */
export function useReconcileOrder() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (inv: string) => Api.post<ReconcileResponse>('admin_revenue/reconcile_order/' + id(inv), {}),
        onSuccess: (r, inv) => {
            qc.setQueryData(['manage', 'transaction', inv], r.transaction);
            qc.invalidateQueries({queryKey: ['manage', 'transactions']});
            qc.invalidateQueries({queryKey: ['manage', 'reconcile']});
            qc.invalidateQueries({queryKey: ['manage', 'revenue']});
        },
    });
}

export function useReconcile(type?: string, enabled = true) {
    return useQuery({
        enabled,
        queryKey: ['manage', 'reconcile', type || ''],
        queryFn: () => Api.get<ReconcileList>('admin_revenue/reconcile' + qs({type})),
        placeholderData: keepPreviousData,
    });
}

// ---------- Subjects (SPT-65) ----------
export function useSubjectMutations() {
    const qc = useQueryClient();
    const done = () => qc.invalidateQueries({queryKey: ['folder']});   // student/teacher subject lists too
    return {
        create: useMutation({mutationFn: (name: string) => Api.post<{id: string; name: string}>('folder/create', {name}), onSuccess: done}),
        update: useMutation({
            mutationFn: (b: {id: string; name?: string; hidden?: boolean}) =>
                Api.post<{id: string; name: string; hidden: boolean}>('folder/update', b),
            onSuccess: done,
        }),
    };
}

// ---------- Exam attempts stats (SPT-184, apis/admin_exams.py; read only) ----------
export type AttemptStatus = 'submitted' | 'abandoned' | 'in_progress';
export interface PersonRef { id: string; name: string; email: string }
type Counts = {students: number; attempts: number; submitted: number; abandoned: number};

export interface AttemptsSummary extends Counts {
    date_from: string;
    date_to: string;
    /** hour: key = 0–23; day: 'YYYY-MM-DD'; month: 'YYYY-MM'. */
    bucket: 'hour' | 'day' | 'month';
    series: Array<{key: number | string; attempts: number; students: number}>;
    prev: Counts;
    change_pct: Record<keyof Counts, number | null>;
}

export interface ExamStat {
    id: string;
    name: string;
    subject: {id: string | null; name: string} | null;
    source: 'web' | 'word' | 'bank' | null;
    attempts: number;
    submitted: number;
    abandoned: number;
    students: number;
    /** Scale 10, graded work only; null = none graded yet. */
    avg_score: number | null;
    pending_grading: number;
    last_attempt_at: string | null;
}

export interface StudentStat {
    student: PersonRef;
    attempts: number;
    submitted: number;
    abandoned: number;
    exams: number;
    avg_score: number | null;
    pending_grading: number;
    last_attempt_at: string | null;
}

export interface AttemptRow {
    id: string;
    student: PersonRef | null;
    started_at: string | null;
    submitted_at: string | null;
    auto_submitted: boolean;
    status: AttemptStatus;
    score10: number | null;
    pending_grading: boolean;
    /** Only on the all-exams list. */
    exam?: {id: string; name: string};
    subject?: {id: string | null; name: string} | null;
}

export interface DayRange { from: string; to: string }
export interface StatsPaging { sort?: string; order?: string; page?: number; limit?: number }

export function useAttemptsSummary(r: DayRange) {
    return useQuery({
        queryKey: ['manage', 'attempts', 'summary', r],
        queryFn: () => Api.get<AttemptsSummary>('admin_exams/summary' + qs({...r})),
        placeholderData: keepPreviousData,
    });
}

export interface LiveStats { in_progress_students: number; in_progress_attempts: number; at: string }

/** Students taking an exam right now (not filtered by date). Polls every 30s, pauses while the tab is hidden, refetches on focus. */
export function useLiveStudents() {
    return useQuery({
        queryKey: ['manage', 'attempts', 'live'],
        queryFn: () => Api.get<LiveStats>('admin_exams/live'),
        refetchInterval: 30_000,
        refetchIntervalInBackground: false,
        refetchOnWindowFocus: 'always',
    });
}

export function useStudentStats(f: DayRange & StatsPaging & {q?: string}, enabled = true) {
    return useQuery({
        queryKey: ['manage', 'attempts', 'students', f],
        queryFn: () => Api.get<Paged<StudentStat>>('admin_exams/students' + qs({...f})),
        enabled,
        placeholderData: keepPreviousData,
    });
}

export function useAttemptList(f: DayRange & StatsPaging & {subject_id?: string; student_id?: string; status?: string}, enabled = true) {
    return useQuery({
        queryKey: ['manage', 'attempts', 'list', f],
        queryFn: () => Api.get<Paged<AttemptRow>>('admin_exams/attempts' + qs({...f})),
        enabled,
        placeholderData: keepPreviousData,
    });
}

export function useExamStats(f: DayRange & StatsPaging & {subject_id?: string; q?: string}, enabled = true) {
    return useQuery({
        queryKey: ['manage', 'attempts', 'exams', f],
        queryFn: () => Api.get<Paged<ExamStat> & {totals: {attempts: number; submitted: number; students: number}}>('admin_exams/list' + qs({...f})),
        enabled,
        placeholderData: keepPreviousData,
    });
}

/** One exam: `exam` is a row of the list above (same shape), then its attempts, newest first. */
export function useExamAttempts(examId: string, f: Partial<DayRange> & StatsPaging) {
    return useQuery({
        queryKey: ['manage', 'attempts', 'exam', examId, f],
        queryFn: () => Api.get<Paged<AttemptRow> & {exam: ExamStat}>('admin_exams/attempts/' + id(examId) + qs({...f})),
        placeholderData: keepPreviousData,
    });
}

// ---------- System settings (SPT-193) ----------
export interface ExamModeSetting {
    enabled: boolean;
    updated_at: string | null;
    updated_by: {id: string; name: string} | null;
}

const EXAM_MODE_KEY = ['manage', 'settings', 'exam_mode_2027'];

/** Admin only on the BE. One switch for the whole system; HS attempts keep the mode they started with. */
export function useExamModeSetting() {
    return useQuery({
        queryKey: EXAM_MODE_KEY,
        queryFn: () => Api.get<ExamModeSetting>('admin_settings/exam_mode_2027'),
    });
}

export function useSetExamMode() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (enabled: boolean) => Api.post<ExamModeSetting>('admin_settings/set_exam_mode_2027', {enabled}),
        onSuccess: data => { qc.setQueryData(EXAM_MODE_KEY, data); },
    });
}

// ---------- Tặng lượt khi đăng ký (SPT-197) ----------
export interface SignupGiftSetting {
    enabled: boolean;
    turns: number;
    mode: 'until_off' | 'window';
    /** ISO giờ VN (+07:00) hoặc null. */
    start: string | null;
    end: string | null;
    status: 'on' | 'scheduled' | 'expired' | 'off';
    received_accounts: number;
    granted_turns: number;
    updated_at: string | null;
    updated_by: {id: string; name: string} | null;
}
export type SignupGiftBody = Pick<SignupGiftSetting, 'enabled' | 'turns' | 'mode' | 'start' | 'end'>;

const SIGNUP_GIFT_KEY = ['manage', 'settings', 'signup_gift'];

export function useSignupGift() {
    return useQuery({queryKey: SIGNUP_GIFT_KEY, queryFn: () => Api.get<SignupGiftSetting>('admin_settings/signup_gift')});
}

export function useSetSignupGift() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (body: SignupGiftBody) => Api.post<SignupGiftSetting>('admin_settings/set_signup_gift', body),
        onSuccess: data => { qc.setQueryData(SIGNUP_GIFT_KEY, data); },
    });
}
