import {useEffect, useMemo, useRef, useState} from 'react';
import {Link, useNavigate, useSearchParams} from 'react-router-dom';

import OutOfTurnsModal from '../../components/OutOfTurnsModal';
import {ConfirmDialog, EmptyState, Loading, Modal, Refreshable, buttonClass, notify} from '../../components/ui';
import {IconChevronDown} from '../../components/ui/icons';
import {errorText} from '../../lib/format';
import {useMeProfile, useRestartExam, useSubjects, useSubjectsExams} from '../../queries/student';
import {useWallet} from '../../queries/wallet';
import {useMediaQuery, DESKTOP} from '../useMediaQuery';
import {ExamRows, MiniSubject, SoonCard, SubjectCard} from './ExamCards';
import type {RestartTarget} from './ExamCards';
import {LoadError, PageHead, hsPath} from './common';
import {moreSummary, orderCards, splitGrid, turnsAfter} from './examGrid';
import './exams.css';

const FLASH_MS = 1000;

/** Confirm of "Làm lại" (HS-DeThi restart-confirm): says N/M answered, −1 turn, turns left. Out of turns → 402 dialog. */
function RestartDialog({target, turns, onClose}: {target: RestartTarget | null; turns: number | undefined; onClose: () => void}) {
    const navigate = useNavigate();
    const restart = useRestartExam();
    const [noTurns, setNoTurns] = useState(false);
    const sent = useRef(false);   // khoá đồng bộ: isPending cập nhật trễ một nhịp, bấm đúp không được gửi 2 lần
    const e = target?.exam;
    const p = e?.in_progress;
    const left = turnsAfter(turns);

    const confirm = () => {
        if (!e || !p || sent.current) return;
        sent.current = true;
        restart.mutate({examId: e.id, attemptId: p.attempt_id}, {
            onSettled: () => { sent.current = false; },
            onSuccess: () => { onClose(); navigate(hsPath.take(e.id, false)); },
            onError: err => {
                onClose();
                const code = (err as {code?: number} | null)?.code;
                if (code === 402) setNoTurns(true);   // the open attempt is kept: "Làm tiếp" still works
                else if (code === 409) notify.error('Danh sách đề vừa thay đổi', 'Đã tải lại, bạn xem lại rồi bấm Làm lại nhé.');
                else notify.error('Chưa làm lại được', errorText(err, 'Thử lại sau ít phút nhé.'));
            },
        });
    };
    return <>
        <ConfirmDialog open={!!target && !noTurns} title='Làm lại đề này?' confirmLabel='Làm lại' loading={restart.isPending}
                       onCancel={onClose} onConfirm={confirm}
                       message={target && p && <div className='x-confirm-body'>
                           <p>Nộp bài đang làm <b>({p.answered}/{p.total} câu)</b> và bắt đầu lại {target.subject} — {e!.name}.
                               {' '}Bài cũ được chấm với các câu đã làm và tính vào lịch sử.</p>
                           <p>Làm lại trừ <b>1 lượt</b>{turns != null && left != null && <>: em đang có {turns} lượt, còn lại {left}</>}.</p>
                       </div>}/>
        <OutOfTurnsModal open={noTurns} onClose={() => { setNoTurns(false); }}/>
    </>;
}

/** HS-DeThi v3: one card per exam subject (the ones picked in Hồ sơ), the other subjects folded away. */
export default function ExamsPage() {
    const [params] = useSearchParams();
    const mon = params.get('mon');
    const desktop = useMediaQuery(DESKTOP);
    const subjects = useSubjects();
    const profile = useMeProfile();
    const wallet = useWallet();
    const [list, setList] = useState<string | null>(null);        // subject id whose exam list is open
    const [target, setTarget] = useState<RestartTarget | null>(null);
    const [flash, setFlash] = useState<string | null>(null);

    const split = useMemo(() => subjects.data && splitGrid(subjects.data, profile.data?.exam_subjects ?? []), [subjects.data, profile.data]);
    // `?mon=` of a subject outside the grid: its card goes on top of "Môn khác".
    const guest = split?.more.find(s => s.id === mon && s.exams > 0);
    const ids = split ? [...split.grid.filter(s => s.exams > 0), ...(guest ? [guest] : [])].map(s => s.id) : [];
    const exams = useSubjectsExams(ids);
    const byId = exams.data;

    // Cuộn + tô sáng đúng một lần cho mỗi `?mon=`, khi thẻ đã có trên trang (profile/đề về thứ tự nào cũng được).
    const ready = !!split && !profile.isPending && (ids.length === 0 || !!byId);
    const scrolled = useRef<string | null>(null);
    useEffect(() => {
        if (!mon || !ready || scrolled.current === mon) return;
        const el = document.getElementById('mon-' + mon);
        if (!el) return;
        scrolled.current = mon;
        el.scrollIntoView?.({block: 'center'});
        setFlash(mon);
        const t = setTimeout(() => setFlash(null), FLASH_MS);
        return () => clearTimeout(t);
    }, [mon, ready, byId, split]);

    // Popover: click outside / Esc closes. (The phone sheet is a Modal and does it itself.)
    useEffect(() => {
        if (!list || !desktop) return;
        const down = (ev: MouseEvent) => { if (!(ev.target as Element).closest('.x-cell.is-open')) setList(null); };
        const key = (ev: KeyboardEvent) => { if (ev.key === 'Escape') setList(null); };
        document.addEventListener('mousedown', down);
        document.addEventListener('keydown', key);
        return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
    }, [list, desktop]);

    const head = <PageHead title='Đề thi'/>;
    const failed = subjects.isError ? subjects : profile.isError ? profile : exams.isError ? exams : null;
    if (failed) return <div className='hs-page x-page'>{head}
        <LoadError error={failed.error} onRetry={() => failed.refetch()} what={failed === exams ? 'danh sách đề' : 'danh sách môn'}/></div>;
    if (!ready) return <div className='hs-page x-page'>{head}<Loading/></div>;
    if (subjects.data!.length === 0) return <div className='hs-page x-page'>{head}
        <EmptyState title='Chưa có môn thi nào' description='Giáo viên đang soạn đề, bạn quay lại sau nhé.'/></div>;

    const turns = wallet.data?.remaining;
    const noTurns = turns != null && turns <= 0;
    const common = {noTurns, onRestart: (t: RestartTarget) => { setList(null); setTarget(t); }};
    const cards = orderCards(split.grid, byId ?? {});
    const listSubject = list ? [...cards, ...(guest ? [guest] : [])].find(s => s.id === list) : undefined;
    const rows = listSubject && <ExamRows subject={listSubject} exams={byId![listSubject.id]} {...common}/>;
    const card = (s: typeof cards[number]) => {
        const es = byId?.[s.id] ?? [];
        if (es.length === 0) return <li key={s.id}><SoonCard subject={s}/></li>;
        const open = list === s.id && desktop;
        return <li key={s.id} className={'x-cell' + (open ? ' is-open' : '')}>
            <SubjectCard subject={s} exams={es} {...common} listOpen={list === s.id} flash={flash === s.id}
                         onList={() => setList(list === s.id ? null : s.id)}/>
            {open && <div className='vt-card x-pop' role='dialog' aria-labelledby={'pop-' + s.id}>
                <h3 id={'pop-' + s.id} className='x-pop-t'>{s.name} · {es.length} đề</h3>{rows}
            </div>}
        </li>;
    };

    return <div className='hs-page x-page'>
        {head}
        {split.unset && <div className='hs-note x-note' role='note'>
            <span><b>Em chưa chọn môn thi.</b> Chọn 3–7 môn em thi để lưới chỉ còn môn của em.</span>
            <Link className={buttonClass({variant: 'secondary', size: 'sm'})} to={hsPath.me + '#mon-em-thi'}>Chọn môn em thi</Link>
        </div>}
        <Refreshable>
            <ul className='x-grid' aria-label={split.unset ? 'Môn có đề' : 'Môn em thi'}>{cards.map(card)}</ul>
        </Refreshable>
        {split.more.length > 0 && <details className='x-others' open={!!guest || undefined}>
            <summary>Môn khác <span className='hs-meta'>· {moreSummary(split.more)}</span><IconChevronDown/></summary>
            {guest && <ul className='x-grid' aria-label={'Môn ' + guest.name}>{card(guest)}</ul>}
            <ul className='x-mini'>{split.more.filter(s => s !== guest).map(s => <li key={s.id}><MiniSubject subject={s}/></li>)}</ul>
            <p className='hs-meta'>Muốn môn nào nằm ở lưới trên? Thêm vào Môn em thi trong <Link className='vt-link' to={hsPath.me + '#mon-em-thi'}>Hồ sơ</Link>.</p>
        </details>}
        <Modal open={!!listSubject && !desktop} mobileSheet onClose={() => setList(null)}
               title={listSubject ? listSubject.name + ' · ' + byId![listSubject.id].length + ' đề' : ''}>{rows}</Modal>
        <RestartDialog target={target} turns={turns} onClose={() => setTarget(null)}/>
    </div>;
}
