import type {ReactNode} from 'react';
import {Link} from 'react-router-dom';

import {Badge, buttonClass} from '../../components/ui';
import {plainText, minutesLeft} from '../../lib/format';
import type {ExamSummary} from '../../types/exam';
import type {SubjectSummary} from '../../types/student';
import {ScoreRing} from '../student/StudentHome';
import {SubjectIcon, sjClass} from './SubjectPicker';
import {hsPath} from './common';
import {bestText, doingLabel, examFacts, mainExam, subjectBest} from './examGrid';
import './exams.css';

/** What "Làm lại" on an open attempt asks the confirm dialog about. */
export type RestartTarget = {subject: string; exam: ExamSummary};

type Common = {subject: SubjectSummary; noTurns: boolean; onRestart: (t: RestartTarget) => void};

const examName = (e: ExamSummary) => plainText(e.name) || 'Đề không tên';
const noTurnsId = (e: ExamSummary) => 'x-noturns-' + e.id;

/** "Hết lượt, mua thêm lượt để làm lại" — tied to the dimmed button with aria-describedby. */
function NoTurnsHint({exam}: {exam: ExamSummary}) {
    return <small id={noTurnsId(exam)}>Hết lượt, <Link className='vt-link' to={hsPath.packages}>mua thêm lượt</Link> để làm lại</small>;
}

/** "Làm lại" of an open attempt: asks first (it submits the attempt and costs a turn). Dimmed when out of turns. */
function RestartButton({subject, exam, noTurns, onRestart}: Common & {exam: ExamSummary}) {
    const p = exam.in_progress!;
    return <button type='button' className='vt-btn vt-btn--secondary vt-btn--sm x-restart' aria-haspopup='dialog'
                   disabled={noTurns} aria-describedby={noTurns ? noTurnsId(exam) : undefined}
                   aria-label={'Làm lại ' + subject.name + ' — ' + examName(exam) + ': nộp bài đang làm (' + p.answered + '/' + p.total + ' câu), dùng 1 lượt'}
                   onClick={() => onRestart({subject: subject.name, exam})}>Làm lại</button>;
}

function ContinueLink({subject, exam, className}: {subject: SubjectSummary; exam: ExamSummary; className: string}) {
    const sec = exam.in_progress!.remaining_sec;
    return <Link to={hsPath.take(exam.id, false)} className={className}
                 aria-label={'Làm tiếp ' + subject.name + ' — ' + examName(exam) + (sec != null ? ', ' + minutesLeft(sec) : '')}>Làm tiếp</Link>;
}

/** Subject card: the same height for every subject; the list of the other exams opens OUTSIDE it (`onList`). */
export function SubjectCard({subject, exams, noTurns, onRestart, onList, listOpen, flash}: Common & {
    exams: ExamSummary[]; onList: () => void; listOpen: boolean; flash?: boolean;
}) {
    const e = mainExam(exams)!;
    const p = e.in_progress;
    const best = subjectBest(exams);
    const eb = bestText(e);
    const name = examName(e);
    const tried = (e.attempts || 0) > 0;
    const verb = tried ? 'Làm lại' : 'Làm bài';
    return <article id={'mon-' + subject.id} aria-label={'Môn ' + subject.name}
                    className={'vt-card x-card ' + sjClass(subject.name) + (p ? ' is-doing' : '') + (flash ? ' is-flash' : '')}>
        <div className='x-head'>
            <SubjectIcon name={subject.name}/>
            <div><h2 className='x-subj'>{subject.name}</h2><span className='hs-meta'>{exams.length} đề</span></div>
            {best != null && <ScoreRing value={best}/>}
        </div>
        <Link className='x-exam' to={hsPath.exam(e.id, subject.id)}>{name}</Link>
        <p className='x-facts'>{examFacts(e).map(f => <span key={f}>{f}</span>)}</p>
        <div className='x-tags'>
            {p ? <Badge tone='sun-strong'>{doingLabel(e)}</Badge>
                : e.source === 'bank' && <Badge tone='title'>Mỗi lượt một đề khác</Badge>}
        </div>
        {p
            ? <div className='x-status x-status--doing'>
                <span className='c-doing-bar' role='progressbar' aria-label='Số câu đã làm' aria-valuemin={0}
                      aria-valuemax={p.total} aria-valuenow={p.answered}>
                    <i style={{width: Math.round(100 * p.answered / (p.total || 1)) + '%'}}/>
                </span>
                {noTurns ? <NoTurnsHint exam={e}/> : <small>Hết giờ hệ thống tự nộp với các câu đã làm</small>}
            </div>
            : <div className='x-status'>
                {tried
                    ? <span>Đã làm <b>{e.attempts} lần</b>{eb && <> · cao nhất <b>{eb}</b></>}</span>
                    : <span>Chưa làm</span>}
                {tried && <Link className='vt-link' to={e.best_submission_id ? hsPath.result(e.best_submission_id) : hsPath.history}>Xem kết quả</Link>}
            </div>}
        <div className='x-act'>
            {p
                ? <><ContinueLink subject={subject} exam={e} className='vt-btn vt-btn--primary vt-btn--block'/>
                    <RestartButton subject={subject} exam={e} noTurns={noTurns} onRestart={onRestart}/></>
                : <Link to={hsPath.exam(e.id, subject.id)} className={'vt-btn vt-btn--block ' + (tried ? 'vt-btn--secondary' : 'vt-btn--primary')}
                        aria-label={verb + ' ' + subject.name + ' — ' + name + ', dùng 1 lượt'}>{verb}</Link>}
            {exams.length > 1 &&
                <button type='button' className='x-more-btn' aria-haspopup='dialog' aria-expanded={listOpen}
                        aria-label={'Xem ' + exams.length + ' đề của môn ' + subject.name} onClick={onList}>
                    {exams.length} đề <span aria-hidden='true'>›</span>
                </button>}
        </div>
    </article>;
}

/** "Sắp có": subject with no exam yet — no button. */
export function SoonCard({subject}: {subject: SubjectSummary}) {
    return <article className={'vt-card x-card is-soon ' + sjClass(subject.name)} aria-label={'Môn ' + subject.name + ', sắp có'}>
        <div className='x-head'>
            <SubjectIcon name={subject.name}/>
            <div><h2 className='x-subj'>{subject.name}</h2><span className='hs-meta'>Sắp có · thầy cô đang soạn đề</span></div>
        </div>
    </article>;
}

/** Every exam of a subject (popover on desktop, sheet on phones), newest first. */
export function ExamRows({subject, exams, noTurns, onRestart}: Common & {exams: ExamSummary[]}) {
    return <ul className='x-list'>
        {exams.map(e => {
            const p = e.in_progress;
            const tried = (e.attempts || 0) > 0;
            const verb = tried ? 'Làm lại' : 'Làm bài';
            const eb = bestText(e);
            const note: ReactNode = p
                ? <><Badge tone='sun-strong'>{'Đang làm' + (p.remaining_sec != null ? ' · ' + minutesLeft(p.remaining_sec) : '')}</Badge>
                    {noTurns && <NoTurnsHint exam={e}/>}</>
                : <span>{tried ? [eb && 'cao nhất ' + eb, e.attempts + ' lần'].filter(Boolean).join(' · ') : 'chưa làm'}</span>;
            return <li key={e.id}>
                <div>
                    <Link to={hsPath.exam(e.id, subject.id)}>{examName(e)}</Link>
                    <span>{examFacts(e).join(' · ')}</span>
                    {note}
                </div>
                {p
                    ? <div className='x-btns'>
                        <ContinueLink subject={subject} exam={e} className={buttonClass({variant: 'primary', size: 'sm'})}/>
                        <RestartButton subject={subject} exam={e} noTurns={noTurns} onRestart={onRestart}/>
                    </div>
                    : <Link to={hsPath.exam(e.id, subject.id)} className={buttonClass({variant: tried ? 'secondary' : 'primary', size: 'sm'})}
                            aria-label={verb + ' ' + subject.name + ' — ' + examName(e) + ', dùng 1 lượt'}>{verb}</Link>}
            </li>;
        })}
    </ul>;
}

/** Small tile of "Môn khác". */
export function MiniSubject({subject}: {subject: SubjectSummary}) {
    const body = <><SubjectIcon name={subject.name} small/>
        <span>{subject.name}<small>{subject.exams > 0 ? subject.exams + ' đề' : 'Sắp có'}</small></span></>;
    return subject.exams > 0
        ? <Link className={sjClass(subject.name)} to={hsPath.exams(subject.id)}>{body}</Link>
        : <span className={'x-m ' + sjClass(subject.name)}>{body}</span>;
}
