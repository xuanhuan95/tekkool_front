import {Link, useParams, useSearchParams} from 'react-router-dom';

import {Card, ErrorState, Loading, MetaChips, PageTitle, Refreshable, Table, buttonClass} from '../../components/ui';
import type {Column} from '../../components/ui';
import {useExamAttempts} from '../../queries/manage';
import type {AttemptRow} from '../../queries/manage';
import {errorText, formatPoints, formatIsoDay, formatShortDateTime, groupDigits, plainText, todayVn} from '../../lib/format';
import {activePreset, presetRange, rangeTitle} from './attempts-range';
import {AttemptStatusBadge, PersonCell, ScoreCell} from './AttemptsTabs';
import {Pager} from './shared';

const LIMIT = 20;
const ISO_DAY = /^\d{4}-\d\d-\d\d$/;
const dash = <span className='vt-muted'>—</span>;
const NAMED = {'7d': '7 ngày gần nhất', '30d': '30 ngày gần nhất'} as const;

/** Exam detail from the "Theo đề" tab (AD-LuotThi-ChiTiet, SPT-184). Route /manage/exams/:id?from=&to=&page=. */
export default function ExamAttempts() {
    const {id = ''} = useParams();
    const today = todayVn();
    const [params, setParams] = useSearchParams();
    const last30 = presetRange('30d', today);
    const day = (k: 'from' | 'to', d: string) => { const v = params.get(k); return v && ISO_DAY.test(v) ? v : d; };
    const to = day('to', last30.to);
    const from = day('from', last30.from) > to ? to : day('from', last30.from);
    const page = Math.max(1, Number(params.get('page')) || 1);
    const {data, error, refetch, isFetching} = useExamAttempts(id, {from, to, page, limit: LIMIT});

    const back = '/manage/attempts?' + new URLSearchParams({from, to, tab: 'exams'});
    const e = data?.exam;
    const preset = activePreset(from, to, today);
    const range = preset === '7d' || preset === '30d'
        ? `${NAMED[preset]} · ${formatIsoDay(from).slice(0, 5)} – ${formatIsoDay(to)}` : rangeTitle(from, to, today);
    const running = e ? e.attempts - e.submitted - e.abandoned : 0;
    const graded = e ? e.submitted - e.pending_grading : 0;

    const columns: Column<AttemptRow>[] = [
        {key: 'student', header: 'Học sinh', sticky: true, render: a => <PersonCell p={a.student}/>},
        {key: 'started', header: 'Bắt đầu', render: a => formatShortDateTime(a.started_at)},
        {key: 'submitted', header: 'Nộp lúc', render: a => a.submitted_at ? formatShortDateTime(a.submitted_at) : dash},
        {key: 'score', header: 'Điểm', align: 'right', render: a => <ScoreCell a={a}/>},
        {key: 'status', header: 'Trạng thái', render: a => <AttemptStatusBadge status={a.status}/>},
    ];
    const stat = (label: string, value: string, sub: string) => <Card size='md' className='vt-mg-stat'>
        <span className='vt-mg-stat-label'>{label}</span>
        <span className='vt-mg-stat-value vt-num'>{value}</span>
        <span className='vt-mg-stat-sub'>{sub}</span>
    </Card>;

    if (!data && !error) return <div className='vt-mg-page'><Loading/></div>; // lần đầu: cả vùng nội dung là khối tải

    return <div className='vt-mg-page'>
        <Link to={back} className={buttonClass({variant: 'ghost'}) + ' vt-mg-back'}>← Lượt thi</Link>
        {error && !data
            ? <ErrorState title='Không tải được đề này' description={errorText(error, 'Kiểm tra mạng rồi thử lại.')} onRetry={() => refetch()} retrying={isFetching}/>
            : data && e && <>
                <div>
                    <PageTitle>{plainText(e.name)}</PageTitle>
                    <MetaChips items={[e.subject?.name, e.source ? {web: 'Web', word: 'Word', bank: 'Ngân hàng'}[e.source] : null, range].filter((x): x is string => !!x)}/>
                </div>
                <div className='vt-mg-stats'>
                    {stat('Lượt vào thi', groupDigits(e.attempts), running > 0 ? `${groupDigits(running)} đang làm` : 'Không có lượt đang làm')}
                    {stat('Đã nộp / Bỏ dở', `${groupDigits(e.submitted)} / ${groupDigits(e.abandoned)}`,
                        e.pending_grading > 0 ? `${groupDigits(e.pending_grading)} bài chờ chấm tự luận` : 'Không có bài chờ chấm')}
                    {stat('Học sinh', groupDigits(e.students), e.attempts > e.students ? 'có học sinh thi nhiều lần' : 'mỗi học sinh thi một lần')}
                    {stat('Điểm TB', e.avg_score === null ? '—' : `${formatPoints(e.avg_score)} / 10`,
                        e.avg_score === null ? 'chưa có bài chấm xong' : `trên ${groupDigits(graded)} bài đã chấm xong`)}
                </div>
                <Card flush className='vt-table-card'>
                    <Refreshable><Table bare caption={`Lượt thi của đề ${plainText(e.name)}, mới nhất trước`} columns={columns} rows={data.items}
                                        rowKey={a => a.id} minWidth={720} empty='Đề này chưa có lượt thi trong khoảng ngày đã chọn'/></Refreshable>
                </Card>
                <Pager page={data.page} limit={data.limit} total={data.total} unit='lượt' onPage={p => setParams(new URLSearchParams({...Object.fromEntries(params), page: String(p)}), {replace: true})}/>
            </>}
    </div>;
}
