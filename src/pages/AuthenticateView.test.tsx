import {afterEach, describe, expect, it, vi} from 'vitest';
import {render, screen, waitFor} from '@testing-library/react';
import {MemoryRouter, useLocation} from 'react-router-dom';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';

import {useAuthStore} from '../stores/authStore';
import {mockApi} from './manage/testutil';
import AuthenticateView from './AuthenticateView';

afterEach(() => { vi.restoreAllMocks(); useAuthStore.setState({user: null}); });

function Where() { return <p data-testid='where'>{useLocation().pathname}</p>; }

describe('teacher routes (SPT-173)', () => {
    it('the old /create-exam link goes back to Môn & đề (no editor for new exams)', async () => {
        window.matchMedia = ((q: string) => ({matches: false, media: q, addEventListener: vi.fn(), removeEventListener: vi.fn()})) as never;
        useAuthStore.setState({user: {group: 'teacher'}} as never);
        mockApi({'folder/list': []});
        render(<QueryClientProvider client={new QueryClient({defaultOptions: {queries: {retry: false}}})}>
            <MemoryRouter initialEntries={['/create-exam?folder=S1']}><Where/><AuthenticateView/></MemoryRouter>
        </QueryClientProvider>);
        await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/'));
    });
});
