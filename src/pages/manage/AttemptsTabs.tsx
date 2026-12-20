import {useState} from 'react';
import type {ReactNode} from 'react';
import {Link} from 'react-router-dom';

import {Badge, Button, Card, EmptyState, ErrorState, Loading, Refreshable, Select, Table, Tabs, TextField} from '../../components/ui';
import type {BadgeTone, Column} from '../../components/ui';
import {useAttemptList, useExamStats, useStudentStats} from '../../queries/manage';
import type {AttemptRow, AttemptStatus, ExamStat, PersonRef, StudentStat} from '../../queries/manage';
import {useSubjects} from '../../queries/student';
import {errorText, formatPoints, formatIsoDay, formatScore, formatShortDateTime, plainText} from '../../lib/format';
import {Pager, useDebounced} from './shared';

export type StatsTab = 'students' | 'attempts' | 'exams';
const LIMIT = 20;
const TABS: Array<{value: StatsTab; label: string}> = [
    {value: 'students', label: 'Theo học sinh'}, {value: 'attempts', label: 'Theo lượt'}, {value: 'exams', label: 'Theo đề'},
];
export const ATTEMPT_STATUS: Record<AttemptStatus, {tone: BadgeTone; label: string}> = {
    submitted: {tone: 'ok', label: 'Đã nộp'},
    abandoned: {tone: 'draft', label: 'Bỏ dở'},
    in_progress: {tone: 'sun-strong', label: 'Đang làm'},
};
const SOURCE = {web: 'Web', word: 'Word', bank: 'Ngân hàng'} as const;
const dash = <span className='vt-muted'>—</span>;

export const AttemptStatusBadge = ({status}: {status: AttemptStatus}) =>
    <Badge tone={ATTEMPT_STATUS[status].tone}>{ATTEMPT_STATUS[status].label}</Badge>;

/** Name (link to the student page) over a small email line. */
export const PersonCell = ({p}: {p: PersonRef | null}) => p
    ? <><Link to={'/manage/users/' + encodeURIComponent(p.id)} className='vt-mg-link'>{p.name}</Link><small>{p.email}</small></>
    : dash;

/** "7,4 / 10"; a paper waiting for the teacher is "Chờ chấm"; not submitted is "—". */
export const ScoreCell = ({a}: {a: AttemptRow}) => a.pending_grading ? <Badge tone='sun'>Chờ chấm</Badge>
    : a.score10 === null ? dash : <>{formatScore(a.score10)} / 10</>;

/** Average on scale 10 (1 decimal), "—" when nothing is graded yet, plus "N chờ chấm" when papers wait. */
const avgCell = (avg: number | null, pending: number) => <>
    {avg === null ? dash : formatPoints(avg)}{pending > 0 && <small>{pending} chờ chấm</small>}
</>;
const when = (iso: string | null) => iso ? <span className='vt-muted'>{formatShortDateTime(iso)}</span> : dash;

type Set = (patch: Record<string, string | null>) => void;
type PanelProps = {params: URLSearchParams; set: Set; from: string; to: string; today: string; empty?: boolean;
    /** Whole range is empty: keep the toolbar in the card, show this under the divider instead of the table. */
    blank?: ReactNode};
type Props = PanelProps & {
    tab: StatsTab;
    /** The whole range has no attempt at all. */
    empty: boolean;
    onToday: () => void;
    onTab: (t: StatsTab) => void;
};

/** Sortable header: click sorts, click again flips. State lives in ?sort=&dir=. */
function useSort(params: URLSearchParams, set: Set, allowed: string[]) {
    const asked = params.get('sort') || '';
    const sort = allowed.includes(asked) ? asked : 'attempts';
    const dir = params.get('dir') === 'asc' ? 'asc' : 'desc';
    const col = <T,>(key: string, label: string, c: Partial<Column<T>> & Pick<Column<T>, 'render'>): Column<T> => ({
        key, align: 'right', ...c,
        ariaSort: sort === key ? (dir === 'desc' ? 'descending' : 'ascending') : undefined,
        header: <button type='button' className='vt-mg-sort' onClick={() => set({sort: key, dir: sort === key && dir === 'desc' ? 'asc' : 'desc', page: null})}>
            {label}{sort === key && <svg width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.6' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'>
                <path d={dir === 'desc' ? 'M12 5v14M6 13l6 6 6-6' : 'M12 19V5M6 11l6-6 6 6'}/></svg>}
        </button>,
    });
    return {sort, order: dir, col};
}

/** Search box: the URL keeps the text at once, the request waits for a pause in typing. */
function useSearch(params: URLSearchParams, set: Set) {
    const [text, setText] = useState(params.get('q') || '');
    return {
        text, query: useDebounced(text.trim()),
        onChange: (v: string) => { setText(v); set({q: v || null, page: null}); },
    };
}

const pageOf = (params: URLSearchParams) => Math.max(1, Number(params.get('page')) || 1);

function SubjectFilter({params, set}: {params: URLSearchParams; set: Set}) {
    const subjects = useSubjects();
    return <Select label='Môn' placeholder='Tất cả môn' value={params.get('subject') || ''}
                   options={(subjects.data || []).map(s => ({value: s.id, label: s.name}))}
                   onChange={e => set({subject: e.target.value || null, page: null})}/>;
}

/** Filters row + table (loading / error / data) + pager: the same frame for all three tabs. */
function Frame<T>({toolbar, query, columns, rowKey, caption, minWidth, noMatch, unit, set, above, blank}: {
    toolbar: ReactNode;
    query: {data?: {items: T[]; total: number; page: number; limit: number}; error: unknown; isFetching: boolean; refetch: () => unknown};
    columns: Column<T>[]; rowKey: (r: T) => string; caption: string; minWidth: number; noMatch: string; unit: string; set: Set; above?: ReactNode; blank?: ReactNode;
}) {
    const {data, error, isFetching, refetch} = query;
    return <>
        <Card flush className='vt-table-card'>
            {(above || toolbar) && <div className={'vt-table-toolbar' + (above ? ' vt-mg-stack' : '')} style={above ? {gap: 10} : undefined}>
                {above}
                {toolbar && <div className='vt-mg-filters'>{toolbar}</div>}
            </div>}
            {blank ? <div style={{padding: 24}}>{blank}</div>
                : error && !data
                ? <div className='vt-table-state'><ErrorState title='Không tải được danh sách' description={errorText(error, 'Kiểm tra mạng rồi thử lại.')}
                                                              onRetry={() => refetch()} retrying={isFetching}/></div>
                : !data ? <Loading/>
                    : <Refreshable><Table bare caption={caption} columns={columns} rows={data.items} rowKey={rowKey} minWidth={minWidth} empty={noMatch}/></Refreshable>}
        </Card>
        {data && !blank && <Pager page={data.page} limit={data.limit} total={data.total} unit={unit} onPage={p => set({page: String(p)})}/>}
    </>;
}

function StudentsPanel({params, set, from, to, blank}: PanelProps) {
    const search = useSearch(params, set);
    const {sort, order, col} = useSort(params, set, ['attempts', 'submitted', 'abandoned', 'exams', 'avg_score', 'last_attempt_at']);
    const q = useStudentStats({from, to, q: search.query || undefined, sort, order, page: pageOf(params), limit: LIMIT});
    const keep = (id: string) => {
        const p = new URLSearchParams({from, to, tab: 'attempts', student: id});
        return '?' + p.toString();
    };
    const columns: Column<StudentStat>[] = [
        {key: 'name', header: 'Học sinh', sticky: true, render: r => <><Link to={keep(r.student.id)} className='vt-mg-link'>{r.student.name}</Link><small>{r.student.email}</small></>},
        col('attempts', 'Lượt vào thi', {emphasis: 'strong', render: r => r.attempts}),
        col('submitted', 'Đã nộp', {render: r => r.submitted}),
        col('abandoned', 'Bỏ dở', {render: r => r.abandoned}),
        col('exams', 'Số đề', {render: r => r.exams}),
        col('avg_score', 'Điểm TB', {render: r => avgCell(r.avg_score, r.pending_grading)}),
        col('last_attempt_at', 'Lượt gần nhất', {align: undefined, render: r => when(r.last_attempt_at)}),
    ];
    return <Frame set={set} blank={blank} query={q} columns={columns} rowKey={r => r.student.id} minWidth={860} unit='học sinh'
                  caption={`Thống kê theo học sinh, ${formatIsoDay(from)} – ${formatIsoDay(to)}`} noMatch='Không có học sinh nào khớp'
                  toolbar={<TextField label='Tìm' placeholder='Tên hoặc email học sinh' value={search.text} onChange={e => search.onChange(e.target.value)}/>}/>;
}

const STATUS_OPTIONS = (['in_progress', 'submitted', 'abandoned'] as const).map(v => ({value: v, label: ATTEMPT_STATUS[v].label}));

function AttemptsPanel({params, set, from, to, blank}: PanelProps) {
    const student = params.get('student') || '';
    const status = params.get('status') || '';
    const q = useAttemptList({from, to, subject_id: params.get('subject') || undefined, student_id: student || undefined,
        status: status || undefined, page: pageOf(params), limit: LIMIT});
    const who = student ? q.data?.items[0]?.student : null;
    const columns: Column<AttemptRow>[] = [
        {key: 'started', header: 'Bắt đầu', render: a => <span className='vt-muted'>{formatShortDateTime(a.started_at)}</span>},
        {key: 'student', header: 'Học sinh', render: a => <PersonCell p={a.student}/>},
        {key: 'exam', header: 'Đề', render: a => a.exam
            ? <Link to={`/manage/exams/${encodeURIComponent(a.exam.id)}?from=${from}&to=${to}`} className='vt-mg-link'>{plainText(a.exam.name)}</Link> : dash},
        {key: 'subject', header: 'Môn', render: a => a.subject?.name || dash},
        {key: 'submitted', header: 'Nộp lúc', render: a => when(a.submitted_at)},
        {key: 'score', header: 'Điểm', align: 'right', render: a => <ScoreCell a={a}/>},
        {key: 'status', header: 'Trạng thái', render: a => <AttemptStatusBadge status={a.status}/>},
    ];
    return <Frame set={set} blank={blank} query={q} columns={columns} rowKey={a => a.id} minWidth={960} unit='lượt'
                  caption={`Lượt thi ${formatIsoDay(from)} – ${formatIsoDay(to)}, mới nhất trước`} noMatch='Không có lượt thi khớp bộ lọc'
                  above={student && <div className='vt-mg-row' style={{justifyContent: 'flex-start', flexWrap: 'wrap', rowGap: 4}}>
                      <span className='vt-field-label'>Học sinh</span>
                      <Badge tone='title'>{who ? `${who.name} · ${who.email}` : 'Đang tải…'}</Badge>
                      <Button variant='ghost' onClick={() => set({student: null, page: null})}>Bỏ lọc học sinh</Button>
                  </div>}
                  toolbar={<>
                      <SubjectFilter params={params} set={set}/>
                      <Select label='Trạng thái' placeholder='Tất cả trạng thái' value={status} options={STATUS_OPTIONS}
                              onChange={e => set({status: e.target.value || null, page: null})}/>
                  </>}/>;
}

function ExamsPanel({params, set, from, to, empty}: PanelProps) {
    const search = useSearch(params, set);
    const filtering = !!(search.text || params.get('subject')); // an active filter stays visible so it can be cleared
    const {sort, order, col} = useSort(params, set, ['attempts', 'submitted', 'abandoned', 'students', 'avg_score', 'last_attempt_at']);
    const q = useExamStats({from, to, subject_id: params.get('subject') || undefined, q: search.query || undefined, sort, order, page: pageOf(params), limit: LIMIT});
    const columns: Column<ExamStat>[] = [
        {key: 'name', header: 'Tên đề', sticky: true, render: e =>
            <Link to={`/manage/exams/${encodeURIComponent(e.id)}?from=${from}&to=${to}`} className='vt-mg-link'>{plainText(e.name)}</Link>},
        {key: 'subject', header: 'Môn', render: e => e.subject?.name || dash},
        {key: 'source', header: 'Nguồn', render: e => e.source ? SOURCE[e.source] : dash},
        col('attempts', 'Lượt vào thi', {emphasis: 'strong', render: e => e.attempts}),
        col('submitted', 'Đã nộp', {render: e => e.submitted}),
        col('abandoned', 'Bỏ dở', {render: e => e.abandoned}),
        col('students', 'Số học sinh', {render: e => e.students}),
        col('avg_score', 'Điểm TB', {render: e => avgCell(e.avg_score, e.pending_grading)}),
        col('last_attempt_at', 'Lượt thi gần nhất', {align: undefined, render: e => when(e.last_attempt_at)}),
    ];
    return <Frame set={set} query={q} columns={columns} rowKey={e => e.id} minWidth={1060} unit='đề'
                  caption={`Thống kê lượt thi theo đề, ${formatIsoDay(from)} – ${formatIsoDay(to)}`} noMatch='Không có đề khớp bộ lọc'
                  toolbar={empty && !filtering ? null : <>
                      <TextField label='Tìm' placeholder='Tên đề' value={search.text} onChange={e => search.onChange(e.target.value)}/>
                      <SubjectFilter params={params} set={set}/>
                  </>}/>;
}

/** "Xem theo" tabs + the panel of the chosen tab. Each panel is its own component, so its local state resets on switch. */
export function AttemptsTabs({tab, empty, onToday, onTab, ...p}: Props) {
    const {from, to, today} = p;
    const blank = empty ? <EmptyState bare title='Không có lượt thi nào'
                                      description={`${from === to ? 'Ngày ' + formatIsoDay(from) : 'Khoảng ' + formatIsoDay(from) + ' – ' + formatIsoDay(to)} chưa có học sinh nào vào thi.`}
                                      action={from === to && from === today ? undefined : <Button variant='secondary' onClick={onToday}>Về hôm nay</Button>}/> : undefined;
    return <>
        <Tabs idPrefix='att' aria-label='Xem theo' className='vt-mg-tabs' value={tab} items={TABS} onChange={onTab}/>
        <div role='tabpanel' id={'att-panel-' + tab} aria-labelledby={'att-tab-' + tab} className='vt-mg-stack'>
            {tab === 'students' ? <StudentsPanel {...p} blank={blank}/> : tab === 'attempts' ? <AttemptsPanel {...p} blank={blank}/> : <ExamsPanel {...p} empty={empty}/>}
        </div>
    </>;
}
