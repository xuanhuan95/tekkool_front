import {useSearchParams} from 'react-router-dom';

import {Card, CardTitle, DateField, ErrorState, Loading, PageTitle, icons, Tabs} from '../../components/ui';
import {useAttemptsSummary, useLiveStudents} from '../../queries/manage';
import type {AttemptsSummary} from '../../queries/manage';
import {errorText, formatTime, groupDigits, todayVn, vnClock} from '../../lib/format';
import {niceScale} from './chart';
import {PRESET_ITEMS, activePreset, barLabel, barName, barRange, changeText, dayCount, presetRange, runningKey} from './attempts-range';
import type {Preset} from './attempts-range';
import {AttemptsTabs} from './AttemptsTabs';
import type {StatsTab} from './AttemptsTabs';

const UNIT = {hour: 'giờ', day: 'ngày', month: 'tháng'} as const;
const ISO_DAY = /^\d{4}-\d\d-\d\d$/;

/** Two bars per bucket (attempts, students), same frame as the Doanh thu chart. Bars of days / months are links. */
function AttemptsChart({s, today, onPick}: {s: AttemptsSummary; today: string; onPick: (r: {from: string; to: string}) => void}) {
    const {bucket, series} = s;
    const maxAttempts = Math.max(0, ...series.map(b => b.attempts));
    const {top, ticks} = niceScale(Math.max(maxAttempts, ...series.map(b => b.students)));
    const hour = vnClock(new Date().toISOString())?.getUTCHours() ?? 0;
    const nowKey = runningKey(bucket, s.date_from, today, hour);
    const many = series.length > 12;
    const best = maxAttempts > 0 ? series.find(b => b.attempts === maxAttempts) : undefined;
    const future = (key: number | string) => bucket === 'hour' ? s.date_from === today && Number(key) > hour : String(key) > (bucket === 'month' ? today.slice(0, 7) : today);
    const summary = best
        ? `Biểu đồ cột lượt thi theo ${UNIT[bucket]}, ${series.length} cột; cao nhất ${barName(bucket, best.key)} với ${best.attempts} lượt, ${best.students} học sinh`
        : 'Biểu đồ lượt thi: chưa có lượt thi';

    return <div className='vt-mg-chart' role='img' aria-label={summary}>
        <div className='vt-mg-chart-axis' aria-hidden='true'>{ticks.map(t => <span key={t}>{groupDigits(t)}</span>)}</div>
        <div className='vt-mg-chart-body' aria-hidden='true' style={{['--gap' as string]: many ? '1%' : series.length > 7 ? '3%' : '4%'}}>
            <div className='vt-mg-chart-plot'>
                {[0, 25, 50, 75].map(t => <div key={t} className='vt-mg-chart-grid' style={{top: t + '%'}}/>)}
                <div className='vt-mg-chart-base'/>
                <div className='vt-mg-chart-bars'>
                    {series.map(b => {
                        const range = barRange(bucket, b.key, today);
                        const running = b.key === nowKey;
                        const showNum = many ? b === best : true;
                        const bar = (v: number, alt?: boolean) => <div className={['vt-mg-bar', alt && 'vt-mg-bar--alt', !v && 'vt-mg-bar--zero', running && 'vt-mg-bar--now'].filter(Boolean).join(' ')}
                                                                       style={{height: (v / top * 100) + '%'}}>{v > 0 && showNum && <span className='vt-num'>{v}</span>}</div>;
                        return <div key={b.key} className={'vt-mg-bar-group' + (range ? ' vt-mg-bar-group--link' : '')}
                                    title={future(b.key) ? `${barName(bucket, b.key)}: chưa tới`
                                        : `${barName(bucket, b.key)}${running ? ' (đang diễn ra)' : ''}: ${b.attempts} lượt · ${b.students} học sinh`}
                                    onClick={range ? () => onPick(range) : undefined}>
                            {bar(b.attempts)}{bar(b.students, true)}
                        </div>;
                    })}
                </div>
            </div>
            <div className='vt-mg-chart-labels'>
                {series.map((b, i) => <span key={b.key} className={b.key === nowKey ? 'now' : undefined}>
                    {!many || i % 3 === 0 || b.key === nowKey ? barLabel(bucket, b.key, series.length) : ''}
                </span>)}
            </div>
        </div>
    </div>;
}

/** "N học sinh đang làm bài" + refresh button + last update time. Keeps the old number when a refresh fails. */
function LiveStudents() {
    const {data, isError, isFetching, refetch} = useLiveStudents();
    const n = data?.in_progress_students;
    const at = isError ? 'chưa cập nhật được' : data ? 'cập nhật ' + formatTime(data.at).slice(0, 5) : '';
    return <div className='vt-mg-live'>
        {n === undefined ? <span className='vt-muted'>Số học sinh đang làm bài</span>
            : n === 0 ? <span>Chưa có học sinh nào đang làm bài</span>
            : <span><b className='vt-num'>{groupDigits(n)}</b> học sinh đang làm bài</span>}
        <button type='button' className='vt-iconbtn' aria-label='Làm mới số học sinh đang làm bài' title='Làm mới'
                aria-busy={isFetching} aria-disabled={isFetching} onClick={() => { if (!isFetching) refetch(); }}>
            {isFetching ? <span className='vt-spin' style={{display: 'inline-flex'}}><icons.IconRefresh/></span> : <icons.IconRefresh/>}
        </button>
        {at && <span className={'vt-mg-live-at vt-num' + (isError ? ' vt-mg-live-at--err' : '')}>{at}</span>}
    </div>;
}

/** "Lượt thi" (AD-LuotThi, SPT-184). Route /manage/attempts?from=&to=&tab=students|attempts|exams&student=&subject=&status=&q=&sort=&dir=&page=. */
export default function Attempts() {
    const today = todayVn();
    const [params, setParams] = useSearchParams();
    const day = (k: string) => { const v = params.get(k); return v && ISO_DAY.test(v) ? v : today; };
    const to = day('to');
    const from = day('from') > to ? to : day('from');
    const tabParam = params.get('tab');
    const tab: StatsTab = tabParam === 'attempts' || tabParam === 'exams' ? tabParam : 'students';
    const {data: s, error, refetch, isFetching} = useAttemptsSummary({from, to});

    const set = (patch: Record<string, string | null>) => {
        const next = new URLSearchParams(params);
        for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); }
        setParams(next, {replace: true});
    };
    const setRange = (r: {from: string; to: string}) => set({...r, page: null});
    const pick = (p: Preset) => {
        if (p === 'custom') document.getElementById('attempts-from')?.focus();
        else setRange(presetRange(p, today));
    };
    const days = dayCount(from, to);
    const none = !!s && s.attempts === 0;

    if (!s && !error) return <div className='vt-mg-page'><Loading/></div>; // lần đầu: cả vùng nội dung là khối tải

    const change = (k: 'students' | 'attempts' | 'submitted' | 'abandoned', tone = true) => {
        const c = s && changeText(s.change_pct[k], days);
        return c ? <span className={tone && c.dir === 'up' ? 'vt-mg-up' : tone && c.dir === 'down' ? 'vt-mg-down' : undefined}>{c.text}</span> : 'Tính theo giờ bắt đầu thi';
    };
    const stat = (label: string, v: number, k: 'students' | 'attempts' | 'submitted' | 'abandoned', tone = true) =>
        <Card size='md' className='vt-mg-stat'>
            <span className='vt-mg-stat-label'>{label}</span>
            <span className='vt-mg-stat-value vt-num'>{groupDigits(v)}</span>
            <span className='vt-mg-stat-sub'>{change(k, tone)}</span>
        </Card>;

    const once = s ? (days === 1 ? 'ngày này' : 'khoảng ngày này') : '';
    return <div className='vt-mg-page'>
        <div className='vt-mg-head'>
            <div>
                <PageTitle className='vt-mg-title--flush'>Lượt thi</PageTitle>
                <LiveStudents/>
            </div>
            <div className='vt-mg-range'>
                <Tabs aria-label='Khoảng thời gian' items={PRESET_ITEMS} value={activePreset(from, to, today)} onChange={pick}/>
                <DateField id='attempts-from' label='Từ ngày' value={from} max={to} onChange={v => v && setRange({from: v, to})}/>
                <DateField label='Đến ngày' value={to} min={from} max={today} onChange={v => v && setRange({from, to: v})}/>
            </div>
        </div>

        {error && !s
            ? <ErrorState title='Không tải được lượt thi' description={errorText(error, 'Kiểm tra mạng rồi thử lại.')}
                          onRetry={() => refetch()} retrying={isFetching}/>
            : s && <>
                <div className='vt-mg-stats'>
                    {stat('Học sinh đã thi', s.students, 'students')}
                    {stat('Lượt vào thi', s.attempts, 'attempts')}
                    {stat('Đã nộp', s.submitted, 'submitted')}
                    {stat('Bỏ dở', s.abandoned, 'abandoned', false)}
                </div>

                <Card as='section' className='vt-mg-stack'>
                    <div className='vt-mg-row' style={{flexWrap: 'wrap'}}>
                        <CardTitle as='h2'>Lượt thi theo {UNIT[s.bucket]}</CardTitle>
                        {!none && <span className='vt-mg-legend'><span><i/>Lượt vào thi</span><span><i className='alt'/>Học sinh</span></span>}
                    </div>
                    {none ? <p className='vt-muted'>Không có lượt thi nào trong {once}.</p> : <>
                        <AttemptsChart s={s} today={today} onPick={setRange}/>
                        <span className='vt-muted vt-mg-small'>
                            Mỗi {UNIT[s.bucket]} 2 cột: lượt vào thi và số học sinh.
                            {s.bucket !== 'hour' && ` Bấm một cột để xem ${UNIT[s.bucket]} đó.`}
                            {runningKeyShown(s, today) && ` Cột viền đứt: ${UNIT[s.bucket]} hiện tại, chưa kết thúc.`}
                            {s.bucket === 'hour' ? ' Tính theo giờ bắt đầu thi, giờ Việt Nam.' : ' Giờ Việt Nam.'}
                        </span>
                    </>}
                </Card>

                <AttemptsTabs tab={tab} params={params} set={set} from={from} to={to} today={today} empty={none}
                              onToday={() => setRange(presetRange('today', today))}
                              onTab={t => set({tab: t === 'students' ? null : t, student: null, subject: null, status: null, q: null, sort: null, dir: null, page: null})}/>
            </>}
    </div>;
}

/** Is there a dashed (still running) bar on the chart? */
function runningKeyShown(s: AttemptsSummary, today: string): boolean {
    const k = runningKey(s.bucket, s.date_from, today, vnClock(new Date().toISOString())?.getUTCHours() ?? 0);
    return k !== null && s.series.some(b => b.key === k);
}
