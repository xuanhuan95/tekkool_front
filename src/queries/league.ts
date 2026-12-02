import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';

import Api from '../services/api';
import type {League} from '../types/student';
import {retryFlaky} from './student';

export const LEAGUE_KEY = ['ranking', 'league'] as const;

/** SPT-146: tier, my group (≤ 30, all rows), last week's result. Students only (staff get 403). */
export function useLeague() {
    return useQuery({
        queryKey: LEAGUE_KEY,
        queryFn: () => Api.get<League>('ranking/league'),
        retry: retryFlaky,
    });
}

/** Close the Monday result box: hide it at once, tell BE so a reload does not bring it back. */
export function useLeagueSeen() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: () => Api.post<{seen: boolean}>('ranking/league_seen', {}),
        onMutate: () => qc.setQueryData<League>(LEAGUE_KEY, l => l && l.last_week ? {...l, last_week: {...l.last_week, seen: true}} : l),
    });
}
