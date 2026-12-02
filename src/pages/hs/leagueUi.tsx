import {Fragment, useEffect, useState} from 'react';
import type {ReactNode} from 'react';
import {Link} from 'react-router-dom';

import {Button, Medal, Modal, buttonClass} from '../../components/ui';
import {initialsOf} from '../../components/ui/Avatar';
import {IconArrowDown, IconArrowRight, IconArrowUp, IconChevronDown, IconClock, IconTier} from '../../components/ui/icons';
import {useLeagueSeen} from '../../queries/league';
import type {League, LeagueEntry, TierKey} from '../../types/student';
import {formatPoints} from '../../lib/format';
import {hsPath} from './common';
import {TIERS, countdown, dayMonth, lastWeekLine, nextTierName, prevTierName, resultText, standing, tierIndex, tierName, zoneSummary} from './league';
import './league.css';

/** Re-render every `ms` so the countdown moves without a refetch. */
function useNow(ms = 30000) {
    const [now, setNow] = useState(Date.now);
    useEffect(() => {
        const t = setInterval(() => setNow(Date.now()), ms);
        return () => clearInterval(t);
    }, [ms]);
    return now;
}

/** "3 ngày 4 giờ" until the end of the week, null after it. */
export function useCountdown(endIso: string) {
    return countdown(endIso, useNow());
}

export const TierBadge = ({tier}: {tier: TierKey}) => <span className={'t-ico t-ico--' + tier}><IconTier tier={tier}/></span>;

export function Clock({endIso}: {endIso: string}) {
    const left = useCountdown(endIso);
    return <span className='t-clock' role='timer' aria-label={left ? 'Giải tuần kết thúc sau ' + left : 'Giải tuần đã kết thúc'}>
        <IconClock/>{left ? 'Còn ' + left : 'Đang chốt kết quả tuần'}
        {left && <small className='r-hide-sm'> · tới Chủ nhật {dayMonth(endIso)}, 23:59</small>}
    </span>;
}

const Pts = ({n}: {n: number}) => <b>{formatPoints(n)}</b>;

/** The "where am I" note under my rank: green in the promotion zone, red in the demotion zone, neutral otherwise. */
export function StandingNote({l, compact}: {l: League; compact?: boolean}) {
    const st = standing(l), me = l.me, g = l.group;
    if (!st || !me || !g) return null;
    const next = nextTierName(l.tier);
    let body: ReactNode;
    if (st === 'up') {
        body = compact
            ? <><b>Vùng lên bậc</b> · giữ tới Chủ nhật là lên {next}</>
            : <><b>Em đang ở vùng lên bậc.</b> Giữ tới Chủ nhật 23:59 là lên <b>{next}</b>.
                {me.lead_over_next_zone != null && <> Hơn hạng {g.promote_count + 1} <Pts n={me.lead_over_next_zone}/> điểm.</>}</>;
    } else if (st === 'down') {
        body = compact
            ? <><b>Vùng xuống bậc</b> · còn {formatPoints(me.gap_to_safe ?? 0)} điểm để ra khỏi</>
            : <><b>Em đang ở vùng xuống bậc.</b> Còn <Pts n={me.gap_to_safe ?? 0}/> điểm để ra khỏi vùng
                (vượt hạng {g.size - g.demote_count}). Làm thêm 1 đề là +10 và điểm bài.</>;
    } else if (st === 'mid') {
        body = compact
            ? <>Còn <Pts n={me.gap_to_promote ?? 0}/> điểm để vào vùng lên bậc (top {g.promote_count})</>
            : <>Còn <Pts n={me.gap_to_promote ?? 0}/> điểm để vào vùng lên bậc (vượt hạng {g.promote_count}).</>;
    } else {
        const safe = g.entries[g.size - g.demote_count - 1];
        if (compact) return null;
        body = g.demote_count && safe
            ? <>Thủ khoa là bậc cao nhất. Không rơi vào {g.demote_count} bạn cuối là em giữ bậc — em đang hơn hạng {safe.rank} tới <Pts n={me.points - safe.points}/> điểm.</>
            : <>Thủ khoa là bậc cao nhất. Giữ phong độ nhé!</>;
    }
    return <p className={'t-state' + (st === 'up' || st === 'down' ? ' t-state--' + st : '')}>
        {st === 'down' ? <IconArrowDown size={16}/> : <IconArrowUp size={16}/>}<span>{body}</span>
    </p>;
}

export function TierStrip({l}: {l: League}) {
    const cur = tierIndex(l.tier);
    return <section className='vt-card t-strip' aria-label='Bậc giải đấu'>
        <div className='t-strip-h'><h2>Bậc {tierName(l.tier)}</h2>
            {(l.group ? zoneSummary(l) : lastWeekLine(l.last_week)) && <span className='hs-meta'>{l.group ? zoneSummary(l) : lastWeekLine(l.last_week)}</span>}</div>
        <ol className='t-steps'>
            {TIERS.map((t, i) => <li key={t.key} className={'t-step' + (i === cur ? ' is-cur' : i > cur ? ' is-future' : '')}
                                     aria-current={i === cur ? 'step' : undefined}>
                <TierBadge tier={t.key}/><b>{t.name}</b>
                {i === cur ? <span className='t-you'>Em ở đây</span> : <small>{i < cur ? 'đã qua' : 'bậc ' + (i + 1)}</small>}
            </li>)}
        </ol>
    </section>;
}

export function MeCard({l}: {l: League}) {
    const me = l.me!, g = l.group!;
    return <section className='vt-card r-me t-me' aria-label='Hạng của em trong nhóm'>
        <div className='r-me-top'>
            <span className='r-me-rank'><small>Hạng</small><b>{me.rank}</b></span>
            <span className='r-me-who'><span className='r-me-name'>Em · {me.name}</span>
                <span className='hs-meta'>Nhóm {tierName(l.tier)} · {g.size} bạn</span></span>
            <span className='r-me-pts'><b>{formatPoints(me.points)}</b><small>điểm tuần</small></span>
        </div>
        <ul className='r-parts' aria-label='Điểm tuần gồm 2 phần'>
            <li className='r-part'><span>Chăm làm</span><b>{10 * me.exams}</b><i>{me.exams} đề × 10</i></li>
            <li className='r-part'><span>Điểm bài</span><b>{formatPoints(me.score_sum)}</b><i>lần tốt nhất mỗi đề</i></li>
        </ul>
        <StandingNote l={l}/>
        <div className='r-next'><p className='hs-meta'>Mỗi đề làm thêm: +10 và điểm bài.</p>
            <Link to={hsPath.exams()} className={buttonClass({variant: 'primary', size: 'sm'})}>Làm đề</Link></div>
    </section>;
}

export function HowCard({me}: {me: LeagueEntry | null}) {
    return <details className='vt-card r-how'>
        <summary>Cách tính điểm và lên bậc <IconChevronDown/></summary>
        <div className='r-how-body'>
            <ol>
                <li><b>1</b><span><b>Điểm tuần = 10 × số đề + điểm bài</b>Mỗi đề hoàn thành +10 (làm lại cùng đề không cộng thêm); cộng điểm lần tốt nhất của mỗi đề, thang 10. Bài chưa chấm xong, bài nộp trắng chưa tính.</span></li>
                <li><b>2</b><span><b>Nhóm tối đa 30 bạn cùng bậc</b>Em vào nhóm khi nộp bài đầu tiên trong tuần (thứ Hai 00:00 – Chủ nhật 23:59). Không làm bài tuần nào thì giữ bậc.</span></li>
                <li><b>3</b><span><b>Lên / xuống bậc khi hết tuần</b>Lên: top 10 Tập sự, top 7 Chăm chỉ, top 5 Bứt phá và Tinh anh. Xuống: 5 bạn cuối (Tập sự không xuống). Nhóm dưới 30 bạn: ⅓ đầu lên, ⅕ cuối xuống.</span></li>
            </ol>
            {me && <p className='r-eg'>Của em: {me.exams} đề × 10 = {10 * me.exams} + điểm bài {formatPoints(me.score_sum)} → <b>{formatPoints(me.points)}</b> điểm.</p>}
            <p className='hs-meta'>Bằng điểm: ai làm ít lần hơn xếp trên, rồi ai làm nhanh hơn. Mọi môn tính chung.</p>
        </div>
    </details>;
}

const initial = (n: string) => (n.trim().split(/\s+/).pop() || '?').charAt(0).toLocaleUpperCase('vi');

function Row({e}: {e: LeagueEntry}) {
    return <li className={'r-row' + (e.is_me ? ' r-row--me' : '') + (e.zone ? ' z-' + e.zone : '')} aria-current={e.is_me ? 'true' : undefined}>
        <Medal rank={e.rank}/>
        <span className='r-who'><span className='vt-avatar' aria-hidden='true'>{e.is_me ? initialsOf(e.name) : initial(e.name)}</span>
            <span className='r-who-t'><b>{e.is_me && 'Em · '}{e.name}</b></span></span>
        <span className='r-n'>{e.exams}</span><span className='r-pts'>{formatPoints(e.points)}</span>
    </li>;
}

/** The whole group (≤ 30 rows, no paging) with the promotion / demotion zone lines. */
export function GroupList({l}: {l: League}) {
    const g = l.group!, rows = g.entries;
    return <section className='vt-card r-list t-list' aria-label={'Nhóm ' + tierName(l.tier) + ', ' + g.size + ' bạn'}>
        <div className='r-cols' aria-hidden='true'><span>Hạng</span><span>Học sinh</span><span>Đề</span><span>Điểm</span></div>
        {!g.promote_count && <div className='t-hold'>Thủ khoa là bậc cao nhất — không có vùng lên bậc</div>}
        <ol className='r-rows'>
            {rows.map((e, i) => <Fragment key={e.rank + e.name}>
                {e.zone === 'down' && rows[i - 1]?.zone !== 'down' &&
                    <li className='t-line t-line--down' role='presentation'><IconArrowDown size={16}/>Vùng xuống bậc <span>· {g.demote_count} bạn cuối xuống {prevTierName(l.tier)}</span></li>}
                <Row e={e}/>
                {e.zone === 'up' && rows[i + 1]?.zone !== 'up' &&
                    <li className='t-line t-line--up' role='presentation'><IconArrowUp size={16}/>Vùng lên bậc <span>· top {g.promote_count} lên {nextTierName(l.tier)}</span></li>}
            </Fragment>)}
        </ol>
    </section>;
}

/** This week and no submission yet: no group to show. */
export function JoinCard({l}: {l: League}) {
    const t = TIERS[tierIndex(l.tier)];
    return <section className='vt-card t-join' aria-label='Chưa vào giải tuần này'>
        <TierBadge tier={t.key}/>
        <h2 className='vt-empty-title'>Nộp 1 bài để vào giải tuần này</h2>
        <p className='vt-empty-desc'>Em sẽ vào một nhóm tối đa 30 bạn cùng bậc {t.name}. Tuần này em chưa làm bài nên chưa có nhóm — bậc của em vẫn giữ nguyên.</p>
        <ul className='t-rules'>
            <li><b>+10 mỗi đề</b><span>cộng điểm bài lần tốt nhất</span></li>
            {t.up ? <li><b>Top {t.up} lên</b><span>lên {nextTierName(t.key)} khi hết tuần</span></li> : <li><b>Không lên</b><span>Thủ khoa là bậc cao nhất</span></li>}
            {t.down ? <li><b>{t.down} cuối xuống</b><span>xuống {prevTierName(t.key)}</span></li> : <li><b>Không xuống</b><span>Tập sự là bậc đầu</span></li>}
        </ul>
        <Link to={hsPath.exams()} className={buttonClass({variant: 'primary'})}>Làm đề</Link>
        <span className='hs-meta'>Giải tuần kết thúc Chủ nhật {dayMonth(l.week_end)}, 23:59.</span>
    </section>;
}

/** Monday box: last week's result, shown until closed once (BE remembers). `onView` = "Xem bảng" when the board is not this page. */
export function LastWeekResult({l, onView}: {l: League; onView?: () => void}) {
    const seen = useLeagueSeen();
    const lw = l.last_week;
    if (!lw || lw.seen) return null;
    const r = resultText(lw);
    const close = () => seen.mutate();
    const step = (k: TierKey, cur?: boolean) => <span className={'t-step' + (cur ? ' is-cur' : '')}><TierBadge tier={k}/><b>{tierName(k)}</b></span>;
    return <Modal open onClose={close} className='t-res'
                  title={<><span className='t-res-when'>Kết quả giải tuần {dayMonth(lw.week_start)} – {dayMonth(lw.week_end)}</span>{r.title}</>}
                  footer={<>
                      <Button variant='secondary' onClick={() => { close(); onView?.(); }}>Xem bảng</Button>
                      <Link to={hsPath.exams()} className={buttonClass({variant: 'primary'})} onClick={close}>Làm đề</Link>
                  </>}>
        <div className='t-move'>
            {lw.from_tier !== lw.to_tier && <>{step(lw.from_tier)}<span className='t-arrow'><IconArrowRight size={28}/></span></>}
            {step(lw.to_tier, true)}
        </div>
        <p>{r.line}</p>
        <ul className='t-res-stats'>
            <li><b>{lw.rank}</b><span>hạng cuối</span></li>
            <li><b>{lw.exams}</b><span>đề hoàn thành</span></li>
            <li><b>{formatPoints(lw.points)}</b><span>điểm tuần</span></li>
        </ul>
        <p className='hs-meta'>{r.tip}</p>
    </Modal>;
}
