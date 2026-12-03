import {useCallback, useEffect, useRef, useState} from 'react';
import type {ReactNode} from 'react';
import {useLocation, useNavigate} from 'react-router-dom';

import {Loading} from './ui';
import {Button, Card, IconButton, icons} from './ui';
import {POLL_MS, fetchMaintenance, fetchServerVersion, isNewVersion} from '../lib/appStatus';
import type {Maintenance} from '../lib/appStatus';
import '../pages/auth/auth.css';
import './AppStatus.css';

const svg = {viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round',
    'aria-hidden': true, focusable: false} as const;

/** Screens where a student is mid-attempt: no "new version" bar, maintenance shows the "attempt paused" note. */
const inExam = (pathname: string) => pathname.startsWith('/do-exam/');

/** Màn bảo trì (APP-maintenance-*): có / không lời nhắn; trong phòng thi thêm dòng "lượt đã được trả". */
export function MaintenanceScreen({message, inExam: exam, onRetry}: {message: string | null; inExam: boolean; onRetry: () => Promise<void>}) {
    const [busy, setBusy] = useState(false);
    const retry = async () => { setBusy(true); try { await onRetry(); } finally { setBusy(false); } };
    return <div className='vt-paper vt-auth vt-mt'>
        <main className='vt-auth-col'>
            <div className='vt-auth-brand'>
                <span className='vt-auth-logo'>viettestpro</span>
                <svg width='220' height='8' viewBox='0 0 220 8' aria-hidden='true' focusable='false'>
                    <path d='M1 4 C 22 2, 44 6, 70 4 S 112 2, 140 5 S 182 6, 204 3 S 214 4, 219 4' fill='none'
                          stroke='currentColor' strokeWidth='1.8' strokeLinecap='round'/>
                </svg>
                <span className='vt-auth-tagline'>Thi thử SPT – Đánh giá năng lực ĐH Sư phạm Hà Nội</span>
            </div>
            <Card as='section' className='vt-mt-card' aria-labelledby='vt-mt-title'>
                <span className='vt-mt-icon'>
                    <svg width='30' height='30' strokeWidth='2.2' {...svg}>
                        <path d='M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z'/>
                    </svg>
                </span>
                <h1 id='vt-mt-title' className='vt-mt-title'>Hệ thống đang bảo trì</h1>
                <p className='vt-mt-lead'>Chúng mình đang nâng cấp để hệ thống chạy tốt hơn. Bạn quay lại sau ít phút nhé.</p>
                {message && <div className='vt-mt-note vt-mt-note--msg' role='status'>
                    <svg width='18' height='18' strokeWidth='2.4' {...svg}><circle cx='12' cy='12' r='9'/><path d='M12 7v5l3 2'/></svg>
                    <span>{message}</span>
                </div>}
                {exam && <div className='vt-mt-note vt-mt-note--ok' role='status'>
                    <svg width='18' height='18' strokeWidth='2.6' {...svg}><circle cx='12' cy='12' r='9'/><path d='M8 12.5l3 3 5-6'/></svg>
                    <span>Lượt làm bài đang dở của bạn đã được trả lại. Sau bảo trì, bạn vào thi lại từ đầu.</span>
                </div>}
                <Button variant='primary' block loading={busy} onClick={retry}>Thử lại</Button>
            </Card>
        </main>
    </div>;
}

/**
 * Height of the bars at the bottom of the screen (bottom nav, import save bar, ranking "me" row) so the card sits above them.
 * Fixed bar: from its top to the viewport bottom. Sticky bar: only while it is stuck to the bottom (then `bottom` + its height).
 */
const FIXED_BARS = '.vt-bottomnav, .vt-imp-bar, .r-row--me';
const dockHeight = () => {
    let dock = 0;
    document.querySelectorAll(FIXED_BARS).forEach(el => {
        if (!el.getClientRects().length) return;
        const {position, bottom} = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        if (position === 'fixed') dock = Math.max(dock, window.innerHeight - rect.top);
        else if (position === 'sticky') {
            const offset = parseFloat(bottom) || 0;
            if (rect.bottom >= window.innerHeight - offset - 1) dock = Math.max(dock, offset + rect.height);
        }
    });
    return Math.max(0, Math.round(dock));
};

/** Cho `scroll-padding` của trang biết thanh cố định ở đáy cao bao nhiêu (focus bàn phím không bị thanh che). Dùng ở trang có thanh riêng. */
export function useDockScrollPadding(active: boolean) {
    useEffect(() => {
        if (!active) return;
        const root = document.documentElement;
        const apply = () => root.style.setProperty('--vt-dock', dockHeight() + 'px');
        apply();
        const bars = document.querySelectorAll(FIXED_BARS);
        const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(apply);
        bars.forEach(b => ro?.observe(b));
        window.addEventListener('resize', apply);
        return () => { ro?.disconnect(); window.removeEventListener('resize', apply); root.style.removeProperty('--vt-dock'); };
    }, [active]);
}

/**
 * Thẻ "Đã có phiên bản mới" (APP-new-version-banner): dính màn hình, không đẩy nội dung, không tự tải lại.
 * `--vt-dock` = chiều cao thanh cố định ở đáy (đo lại khi đổi cỡ màn hình / đổi trang); thẻ nằm trên thanh đó.
 */
export function NewVersionBar({onDismiss}: {onDismiss: () => void}) {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const apply = () => el.style.setProperty('--vt-dock', dockHeight() + 'px');
        apply();
        // Sticky bars start/stop sticking while scrolling: re-measure at most once per frame.
        let frame = 0;
        const onScroll = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; apply(); }); };
        window.addEventListener('scroll', onScroll, {passive: true});
        const watch = new MutationObserver(apply);
        watch.observe(document.body, {childList: true, subtree: true});
        window.addEventListener('resize', apply);
        return () => {
            watch.disconnect(); window.removeEventListener('resize', apply);
            window.removeEventListener('scroll', onScroll); cancelAnimationFrame(frame);
        };
    }, []);
    return <div className='vt-nv' role='status' ref={ref}>
        <span className='vt-nv-icon'>
            <svg width='18' height='18' strokeWidth='2.4' {...svg}><path d='M20 12a8 8 0 1 1-2.5-5.8'/><path d='M20 4v5h-5'/></svg>
        </span>
        <span className='vt-nv-text'>Đã có phiên bản mới</span>
        <Button variant='primary' onClick={() => window.location.reload()}>Tải lại</Button>
        <IconButton label='Ẩn thông báo' icon={<icons.IconClose size={18}/>} tipEnd onClick={onDismiss}/>
    </div>;
}

/**
 * Wraps the whole app. Every 60 s, and when the tab becomes visible again, reads /maintenance.json and
 * /version.json: maintenance on → maintenance screen instead of the app; build id changed → fixed card
 * (✕ hides it only until the next check; never during an exam; it appears after submitting because the result page is not `/do-exam/`).
 */
export default function AppStatus({children}: {children: ReactNode}) {
    const {pathname} = useLocation();
    const navigate = useNavigate();
    // Keep the latest navigate without making `check` (and its effect) re-run on every route change.
    const navigateRef = useRef(navigate);
    navigateRef.current = navigate;
    const pausedExam = useRef<string | null>(null);
    const [maintenance, setMaintenance] = useState<Maintenance | null>(null);
    const [stale, setStale] = useState(false);
    const [dismissed, setDismissed] = useState(false);
    const [checked, setChecked] = useState(false);

    const check = useCallback(async () => {
        const [m, v] = await Promise.all([fetchMaintenance(), fetchServerVersion()]);
        // Maintenance ended while the tab sat in an exam: do not re-enter it (that would open and bill a new
        // attempt while the student is away). Send them to the exam's detail page to start again by choice.
        if (!m && pausedExam.current) {
            const id = pausedExam.current;
            pausedExam.current = null;
            navigateRef.current('/exams/' + id, {replace: true});
        }
        setMaintenance(m);
        setChecked(true);
        if (isNewVersion(v)) { setStale(true); setDismissed(false); }
    }, []);

    useEffect(() => {
        check();
        const timer = setInterval(check, POLL_MS);
        const onVisible = () => { if (document.visibilityState === 'visible') check(); };
        document.addEventListener('visibilitychange', onVisible);
        return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
    }, [check]);

    const exam = inExam(pathname);
    if (maintenance && exam) pausedExam.current = pathname.split('/')[2] ?? null;
    if (maintenance) return <MaintenanceScreen message={maintenance.message} inExam={exam} onRetry={check}/>;
    // Hold the app until the first check is back: a hard load on /do-exam/* would otherwise open (and bill)
    // an attempt during maintenance. Fetch errors/timeouts resolve to null, so this never hangs.
    if (!checked) return <Loading variant='boot'/>;
    return <>
        {stale && !dismissed && !exam && <NewVersionBar onDismiss={() => setDismissed(true)}/>}
        {children}
    </>;
}
