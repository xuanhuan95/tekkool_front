import {keepPreviousData, useMutation, useQuery, useQueryClient} from '@tanstack/react-query';

import Api from '../services/api';
import type {ExamSummary, Folder} from '../types/exam';
import type {Board, ExamMeta, MeProfile, SubjectSummary} from '../types/student';

/** 403/404/400 are answers, not flakes — retry only network/5xx once. */
export function retryFlaky(count: number, e: unknown): boolean {
    const code = (e as {code?: unknown} | null)?.code;
    return count < 1 && !(typeof code === 'number' && code >= 400 && code < 500);
}

/** Subjects for the register step 2 (anonymous token; `folder/subjects` needs a login). */
export function useExamSubjectOptions(enabled = true) {
    return useQuery({
        queryKey: ['user', 'exam_subjects_options'],
        queryFn: () => Api.get<{id: string; name: string; exams: number}[]>('user/exam_subjects_options'),
        enabled,
        retry: retryFlaky,
    });
}

export function useSubjects(enabled = true) {
    return useQuery({
        queryKey: ['folder', 'subjects'],
        queryFn: () => Api.get<SubjectSummary[]>('folder/subjects'),
        enabled,
        retry: retryFlaky,
    });
}

/** `exam/browse?folders=` takes at most 30 folders per call (BE `MAX_BROWSE_FOLDERS`). */
const BROWSE_MAX = 30;

/** Newest first (`created_at` ISO UTC; exams without one last), no duplicates. */
export function newestFirst(list: ExamSummary[]): ExamSummary[] {
    const seen = new Set<string>();
    return list.filter(e => !seen.has(e.id) && !!seen.add(e.id))
        .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
}

/**
 * Exams of several subjects at once, `{subject id: exams newest first}`. `folders=` is not recursive and a subject's
 * exams may sit in child folders (exam sets): children per subject, then ONE browse for every folder (chunks of 30).
 */
export async function fetchSubjectsExams(subjectIds: string[]): Promise<Record<string, ExamSummary[]>> {
    const kids = await Promise.all(subjectIds.map(id => Api.get<Folder[]>('folder/children?parent=' + encodeURIComponent(id))));
    const owner: Record<string, string> = {};   // folder id → subject id
    subjectIds.forEach((id, i) => { owner[id] = id; (kids[i] || []).forEach(c => { owner[c.id] = id; }); });
    const folders = Object.keys(owner);
    const calls: Promise<Record<string, ExamSummary[]>>[] = [];
    for (let i = 0; i < folders.length; i += BROWSE_MAX)
        calls.push(Api.get('exam/browse?folders=' + folders.slice(i, i + BROWSE_MAX).map(encodeURIComponent).join(',')));
    const out: Record<string, ExamSummary[]> = Object.fromEntries(subjectIds.map(id => [id, []]));
    for (const part of await Promise.all(calls))
        for (const [f, list] of Object.entries(part || {})) out[owner[f]]?.push(...(list || []));
    for (const id of subjectIds) out[id] = newestFirst(out[id]);
    return out;
}

export function useSubjectsExams(subjectIds: string[]) {
    return useQuery({
        queryKey: ['exam', 'browse', 'grid', subjectIds.join(',')],
        queryFn: () => fetchSubjectsExams(subjectIds),
        enabled: subjectIds.length > 0,
        retry: retryFlaky,
        placeholderData: keepPreviousData,
    });
}

export type RestartResult = {
    attempt_id: string;
    remaining_turns: number;
    submission: {id: string; score: number | null; max_score: number | null; status: string; auto_submitted: boolean} | null;
};

/**
 * `POST exam/restart/<exam>`: submits the open attempt and opens a new one on the same exam, −1 turn (one BE call —
 * FE never submits and enters separately). 402 out of turns (open attempt kept), 409 list is stale.
 */
export function useRestartExam() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({examId, attemptId}: {examId: string; attemptId: string}) =>
            Api.post<RestartResult>('exam/restart/' + encodeURIComponent(examId), {attempt_id: attemptId}),
        onSettled: () => {
            qc.invalidateQueries({queryKey: ['exam']});
            qc.invalidateQueries({queryKey: ['payment', 'wallet']});
            qc.invalidateQueries({queryKey: ['submission']});   // the open attempt became a history entry
        },
    });
}

export function useExamMeta(examId: string | undefined) {
    return useQuery({
        queryKey: ['exam', 'fetch', examId],
        queryFn: () => Api.get<ExamMeta>('exam/fetch/' + encodeURIComponent(examId!)),
        enabled: !!examId,
        retry: retryFlaky,
    });
}

// One hook for `exam/my_submissions` (home, title badge, history) — defined with the other submission queries.
export {useMySubmissions} from './submissions';

export type BoardKind = 'week' | 'achievements';

export function boardUrl(kind: BoardKind, folder?: string | null, limit?: number): string {
    const q = new URLSearchParams();
    if (folder) q.set('folder', folder);
    if (limit) q.set('limit', String(limit));
    const s = q.toString();
    return 'ranking/' + kind + (s ? '?' + s : '');
}

export function useBoard(kind: BoardKind, folder?: string | null, limit?: number, enabled = true) {
    return useQuery({
        queryKey: ['ranking', kind, folder || '', limit || 0],
        queryFn: () => Api.get<Board>(boardUrl(kind, folder, limit)),
        enabled,
        retry: retryFlaky,
        placeholderData: keepPreviousData,
    });
}

export const PROFILE_KEY = ['me', 'profile'] as const;

export function useMeProfile() {
    return useQuery({
        queryKey: PROFILE_KEY,
        queryFn: () => Api.get<MeProfile>('me/profile'),
        retry: retryFlaky,
    });
}

/** SPT-136: replace the student's exam subjects (3–7 folder ids). Refreshes the profile (home + Hồ sơ read it). */
export function useUpdateExamSubjects() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (ids: string[]) => Api.post<{exam_subjects: string[]}>('me/update_exam_subjects', {exam_subjects: ids}),
        onSuccess: r => {
            qc.setQueryData<MeProfile>(PROFILE_KEY, p => p && {...p, exam_subjects: r.exam_subjects});
            qc.invalidateQueries({queryKey: PROFILE_KEY});
        },
    });
}
