import {Fragment, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {useQueryClient} from '@tanstack/react-query';

import {
    Button, Card, ConfirmDialog, ExamBanner, ExamEnd, ExamHeader, ExamLayout, ExamSection, ExamSharedInfo, Modal,
    QuestionGrid, QuestionNumberStrip, WARN_SECONDS,
} from '../../components/ui';
import type {QuestionStatus} from '../../components/ui';
import {AutosaveNote} from '../../components/ui';
import Passage from '../../components/Passage';
import type {Question as LegacyQuestion} from '../exam-creation/Default';
import {flagsKey, openEssay, pendingKey, positionKey, saveAnswer, submitExam} from '../../queries/examSession';
import type {SubmitResponse} from '../../queries/examSession';
import type {ApiError} from '../../services/api';
import type {SectionLock, TestExam} from '../../types/exam';
import {IconLock} from '../../components/ui/icons';
import {AnswerSaver, clearMirror, isNetworkError, takeMirror} from './answerSaver';
import type {SaverStatus} from './answerSaver';
import {buildPaper, gridParts, initialAnswers, initialPhotos, isAnswered} from './paper';
import type {Photos, RawAnswers} from './paper';
import QuestionView from './QuestionView';
import OneQuestion from './OneQuestion';
import SubmitDialog from './SubmitDialog';
import {PartConfirmDialog} from './ModeDialogs';
import {lockBanner, lockOf, lockTexts, nextStep, prevNumber, samePassage, startNumber, timeLeftText} from './examMode';
import {useCountdown} from './useCountdown';
import {DESKTOP, useMediaQuery} from '../useMediaQuery';
import {formatDecimal, withSubject} from '../../lib/format';

/** Debounce per kind: clicks go out at once, typing waits for a pause. */
const TEXT_DELAY_MS = 800;

/** SPT-205: how long a submit waits for essay photos still uploading. */
const PHOTO_WAIT_MS = 30000;
/** Time up: the BE takes uploads until the deadline + SAVE_ANSWER_GRACE_SEC (10 s); 2 s of that is margin. */
const PHOTO_GRACE_MS = 8000;

function readFlags(examId: string): Set<number> {
    try {
        const raw = window.localStorage.getItem(flagsKey(examId));
        return new Set(raw ? (JSON.parse(raw) as number[]) : []);
    } catch {
        return new Set();
    }
}

function writeFlags(examId: string, flags: Set<number> | null): void {
    try {
        if (flags && flags.size) window.localStorage.setItem(flagsKey(examId), JSON.stringify([...flags]));
        else window.localStorage.removeItem(flagsKey(examId));
    } catch { /* private mode */ }
}

function readPosition(examId: string): number | null {
    try {
        const n = Number(window.localStorage.getItem(positionKey(examId)));
        return Number.isInteger(n) && n > 0 ? n : null;
    } catch {
        return null;
    }
}

function writePosition(examId: string, n: number | null): void {
    try {
        if (n === null) window.localStorage.removeItem(positionKey(examId));
        else window.localStorage.setItem(positionKey(examId), String(n));
    } catch { /* private mode */ }
}

const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

const hhmm = (d: Date | null) => d ? d.toLocaleTimeString('vi-VN', {hour: '2-digit', minute: '2-digit'}) : null;

function submitErrorMessage(e: unknown): string {
    if (isNetworkError(e)) return 'Nộp bài chưa thành công — kiểm tra mạng rồi bấm Nộp lại. Bài làm của bạn vẫn được giữ.';
    return (e as ApiError)?.error || 'Nộp bài chưa thành công, thử lại.';
}

export type ExamRoomProps = {
    examId: string;
    exam: TestExam;
    /** Wall-clock end (ms) fixed from the server's remaining_sec; null = no time limit. */
    deadlineMs: number | null;
};

/**
 * The exam room: the WHOLE paper on one page (HS-LamBai, HS-Web-LamBai). Answers are saved as the
 * student goes (AnswerSaver), the clock follows the server deadline, time up = locked + auto-submit.
 */
export default function ExamRoom({examId, exam, deadlineMs}: ExamRoomProps) {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const paper = useMemo(() => buildPaper(exam), [exam]);

    // Server answers, then anything a previous load could not save yet (F5 while offline).
    const [mirror] = useState(() => takeMirror(pendingKey(examId)));
    const [answers, setAnswers] = useState<RawAnswers>(() => ({...initialAnswers(exam), ...mirror}));
    /** Essay photos are uploaded on their own (not autosaved); kept here so they count and survive switching questions. */
    const [photos, setPhotos] = useState(() => initialPhotos(exam));
    const photosRef = useRef(photos);
    photosRef.current = photos;
    const [flags, setFlags] = useState<Set<number>>(() => readFlags(examId));
    const [saveStatus, setSaveStatus] = useState<SaverStatus>({state: 'idle', pending: 0, savedAt: null});
    /** SPT-193: the mode and the lock come from the attempt (server), not from the current switch. */
    const mode = !!exam.exam_mode_2027;
    const [lock, setLock] = useState<SectionLock | null>(exam.section_lock ?? null);
    const [current, setCurrent] = useState(() => mode ? startNumber(paper, exam.section_lock ?? null, readPosition(examId)) : 1);
    const [partAsk, setPartAsk] = useState(false);
    const [partBusy, setPartBusy] = useState(false);
    const [partError, setPartError] = useState<string | null>(null);
    const [sheet, setSheet] = useState(false);
    const [confirm, setConfirm] = useState(false);
    const [exit, setExit] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    /** SPT-205: question whose photo stopped the submit, to be shown once the dialog is closed. */
    const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
    /** Time is up (clock, or the server said so): the paper is read-only, we submit for the student. */
    const [locked, setLocked] = useState(false);
    /** "Lên đầu" only once the student has scrolled away from the top (it covers answer buttons otherwise). */
    const [showTop, setShowTop] = useState(false);

    const keepScroll = useRef(false);
    const submittingRef = useRef(false);
    const doneRef = useRef(false);
    const lockedRef = useRef(false);
    const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const submitRef = useRef<(auto: boolean) => void>(() => {});
    const leftRef = useRef(false);

    const saverRef = useRef<AnswerSaver | null>(null);
    if (!saverRef.current) {
        saverRef.current = new AnswerSaver({
            send: saveAnswer,
            onStatus: setSaveStatus,
            onExpired: () => submitRef.current(true),
            onClosed: () => submitRef.current(true),
            storageKey: pendingKey(examId),
            deadlineMs,
        });
    }
    const saver = saverRef.current;

    useEffect(() => {
        leftRef.current = false;
        Object.entries(mirror).forEach(([id, answer]) => saver.queue(id, answer));
        return () => {
            leftRef.current = true;
            saver.stop();
            if (retryTimer.current) clearTimeout(retryTimer.current);
        };
    }, [saver, mirror]);

    const secondsLeft = useCountdown(deadlineMs);

    const submit = useCallback(async (auto: boolean) => {
        if (doneRef.current || submittingRef.current) return;   // no double submit
        const lockPaper = () => { if (!lockedRef.current) { lockedRef.current = true; setLocked(true); } };
        if (auto) lockPaper();
        submittingRef.current = true;
        setSubmitting(true);
        setSubmitError(null);

        const startedAt = Date.now();
        const uploading = () => Object.keys(photosRef.current).filter(id => photosRef.current[id].busy);
        const waitedFor = uploading();
        const saved = await saver.flush(auto ? 5000 : 8000);

        // SPT-205: a photo arriving after the submit is refused, so wait for the uploads in flight first.
        // Time running out during a manual submit turns it into the automatic one.
        let autoSince = startedAt;
        for (;;) {
            if (!auto && deadlineMs !== null && Date.now() >= deadlineMs) { auto = true; autoSince = deadlineMs; lockPaper(); }
            const until = !auto ? startedAt + PHOTO_WAIT_MS
                : deadlineMs === null ? 0 : Math.min(deadlineMs, autoSince) + PHOTO_GRACE_MS;
            if (!uploading().length || Date.now() >= until) break;
            await new Promise(resolve => setTimeout(resolve, 100));
        }
        if (leftRef.current) return;   // left the room while waiting

        const failed = auto ? undefined : waitedFor.find(id => photosRef.current[id].busy || photosRef.current[id].err);
        if (failed) {
            uploading().forEach(id => photosRef.current[id].cancel?.());   // shows the upload's own error
            submittingRef.current = false;
            setSubmitting(false);
            setConfirm(false);
            setFailedPhoto(failed);
            return;
        }
        if (!saved && !auto) {
            submittingRef.current = false;
            setSubmitting(false);
            setSubmitError(`Còn ${saver.pendingCount} câu chưa lưu được lên máy chủ. Kiểm tra mạng rồi bấm Nộp lại.`);
            return;
        }

        let result: SubmitResponse;
        try {
            result = await submitExam(examId);
        } catch (e) {
            submittingRef.current = false;
            setSubmitting(false);
            setSubmitError(submitErrorMessage(e));
            // Time is up: keep trying on our own, the student cannot do anything else anyway.
            if (auto) retryTimer.current = setTimeout(() => submitRef.current(true), 5000);
            return;
        }

        doneRef.current = true;
        saver.stop();
        clearMirror(pendingKey(examId));
        writeFlags(examId, null);
        writePosition(examId, null);
        queryClient.invalidateQueries({queryKey: ['payment', 'wallet']});
        queryClient.invalidateQueries({queryKey: ['exam']});
        queryClient.invalidateQueries({queryKey: ['submission']});
        navigate(result && result.id ? '/result/' + result.id : '/history', {
            replace: true, state: {submission: result, justSubmitted: true, auto},
        });
    }, [examId, navigate, queryClient, saver, deadlineMs]);
    submitRef.current = submit;

    // Clock reached zero → lock and submit (no confirm: "are you sure?" after time is up is pointless).
    useEffect(() => {
        if (secondsLeft === 0 && !lockedRef.current) submit(true);
    }, [secondsLeft, submit]);

    // Leaving with answers not yet on the server: let the browser ask.
    useEffect(() => {
        const onBeforeUnload = (e: BeforeUnloadEvent) => {
            if (doneRef.current || saver.pendingCount === 0) return;
            e.preventDefault();
            e.returnValue = '';
        };
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => window.removeEventListener('beforeunload', onBeforeUnload);
    }, [saver]);

    useEffect(() => {
        const onScroll = () => setShowTop(window.scrollY > 600);
        window.addEventListener('scroll', onScroll, {passive: true});
        return () => window.removeEventListener('scroll', onScroll);
    }, []);

    // Which question is in view (strip + grid highlight).
    useEffect(() => {
        if (mode || typeof IntersectionObserver === 'undefined') return;
        const io = new IntersectionObserver(entries => {
            const top = entries.filter(e => e.isIntersecting)
                .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
            if (top) setCurrent(Number(top.target.id.replace('cau-', '')));
        }, {rootMargin: '-200px 0px -55% 0px'});
        document.querySelectorAll('[id^="cau-"]').forEach(el => io.observe(el));
        return () => io.disconnect();
    }, [paper, mode]);

    const apply = useCallback((writes: RawAnswers, delay: number) => {
        if (lockedRef.current || submittingRef.current || doneRef.current) return;
        setAnswers(a => ({...a, ...writes}));
        Object.entries(writes).forEach(([id, value]) => saver.queue(id, value, delay));
    }, [saver]);

    const patchPhotos = useCallback((id: string, patch: Partial<Photos>) =>
        setPhotos(m => ({...m, [id]: {...(m[id] ?? {ids: []}), ...patch}})), []);

    const toggleFlag = useCallback((n: number) => setFlags(f => {
        const next = new Set(f);
        if (next.has(n)) next.delete(n); else next.add(n);
        writeFlags(examId, next);
        return next;
    }), [examId]);

    const jump = useCallback((n: number) => {
        setSheet(false);
        setConfirm(false);
        setPartAsk(false);
        if (mode) {
            const target = paper.questions.find(q => q.number === n);
            if (!target || lockOf(target, lock)) return;   // a locked / not yet open question does nothing
            const same = samePassage(paper.questions.find(q => q.number === current), target);
            setCurrent(n);
            writePosition(examId, n);
            // same reading text: keep the page where it is; the effect below only brings the question into view
            if (same) keepScroll.current = true; else window.scrollTo?.({top: 0});
            return;
        }
        setCurrent(n);
        document.getElementById('cau-' + n)?.scrollIntoView?.({behavior: 'smooth', block: 'start'});
    }, [mode, paper, lock, examId, current]);

    useEffect(() => {
        if (!keepScroll.current) return;
        keepScroll.current = false;
        document.getElementById('cau-' + current)?.scrollIntoView?.({block: 'nearest'});
    }, [current]);

    // SPT-205: bring the failed photo's error line on screen (the question's top can be far above it). An effect,
    // after the one above and after the dialog's cleanup gave focus back to its opener (both scroll).
    useEffect(() => {
        const q = failedPhoto && paper.questions.find(x => x.questionIds[0] === failedPhoto);
        if (!q) return;
        const line = document.querySelector('#cau-' + q.number + ' .hs-aimgs-err');
        // not rendered yet: another question on screen (2027), or the cancelled upload has not reported
        if (!line) { if (current !== q.number) jump(q.number); return; }
        setFailedPhoto(null);
        line.scrollIntoView?.({block: 'center'});   // middle of the screen = clear of the sticky bars
    }, [failedPhoto, current, photos]);   // jump is this render's

    const status: QuestionStatus[] = paper.questions.map(q => ({
        number: q.number, label: q.label, answered: isAnswered(q, answers, photos), flagged: flags.has(q.number),
        lock: mode ? lockOf(q, lock) : undefined,
    }));
    const answered = status.filter(q => q.answered).length;
    const total = status.length;
    /** Exam mode: only what the student can still change counts in the dialogs. */
    const open = status.filter(q => !q.lock);
    const unanswered = open.filter(q => !q.answered).map(q => q.number);
    const flagged = open.filter(q => q.flagged).length;
    const navParts = gridParts(paper.parts, status);

    const offline = saveStatus.state === 'offline';
    const saving = saveStatus.state === 'saving';
    const savedAt = hhmm(saveStatus.savedAt);
    const openConfirm = () => { setSubmitError(null); setConfirm(true); };
    const warn = secondsLeft !== null && secondsLeft > 0 && secondsLeft <= WARN_SECONDS;
    const disabled = locked || submitting;
    const flaggedList = open.filter(q => q.flagged).map(q => q.number);
    const texts = lock ? lockTexts(paper, lock, exam.subject?.name) : null;
    const labelOf = (n: number) => paper.questions.find(q => q.number === n)?.label ?? n;
    const currentQ = paper.questions.find(q => q.number === current) ?? paper.questions[0];
    const currentPart = currentQ && paper.parts.find(p => p.questions.includes(currentQ));
    const next = mode ? nextStep(paper, lock, current) : null;
    const prev = mode ? prevNumber(paper, lock, current) : null;

    /** "Sang Phần IV": the server closes the objective block first; the lock is shown only after it says yes. */
    const moveToEssay = async () => {
        if (partBusy) return;
        setPartBusy(true);
        setPartError(null);
        try {
            if (!await saver.flush(8000)) throw Object.assign(new Error('unsaved'), {code: 0});   // answers must be on the server before the block closes
            const res = await openEssay(examId);
            const first = paper.questions.find(q => !lockOf(q, res.section_lock));
            setLock(res.section_lock);
            setPartAsk(false);
            if (first) { setCurrent(first.number); writePosition(examId, first.number); window.scrollTo?.({top: 0}); }
        } catch (e) {
            const err = e as ApiError;
            if (err?.code === 409 && /expired/.test(String((err as {reason?: string}).reason))) { setPartAsk(false); submitRef.current(true); }
            else setPartError(isNetworkError(e) ? 'Chưa chuyển được. Kiểm tra mạng rồi thử lại.' : err?.error || 'Chưa chuyển được. Thử lại.');
        } finally {
            setPartBusy(false);
        }
    };

    const askEssay = () => { setSheet(false); setPartError(null); setPartAsk(true); };
    // SPT-196: tap on a "Chưa mở" cell / label = same dialog as "Câu sau"; a closed part only shows why.
    const lockUi = mode && texts && lock ? {hint: () => lockBanner(texts, lock),
        press: (l: 'locked' | 'not-open') => { if (l === 'not-open') askEssay(); }} : undefined;

    const goNext = () => {
        if (!next) return;
        if (next.kind === 'go') jump(next.number);
        else if (next.kind === 'open-essay') askEssay();
        else openConfirm();
    };
    const goPrev = () => { if (prev !== null) jump(prev); };

    // ← / → move between questions, unless the student is typing or a dialog is open. SPT-201: capture phase +
    // stopPropagation, so the radio group under the focus never also sees ←/→ (it would change the answer); ↑/↓ still do.
    const dialogOpen = sheet || confirm || exit || partAsk || locked;
    useEffect(() => {
        if (!mode) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
            if (typing(e.target) || (e.target instanceof Element && e.target.closest('math-field, [role="dialog"]'))) return;   // formula box / any dialog (Editor's too) keeps its own arrows
            e.stopPropagation();
            if (dialogOpen || document.querySelector('[aria-modal="true"]') || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
            if (e.key === 'ArrowRight') { if (next && next.kind === 'go') jump(next.number); }
            else if (prev !== null) jump(prev);
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [mode, dialogOpen, next, prev, jump]);

    const desktop = useMediaQuery(DESKTOP);   // desktop: the info block sticks inside the paper column only, not over the side grid

    return <ExamLayout single={mode}
        header={<ExamHeader title={withSubject(exam.subject?.name, exam.name) || 'Đề thi'} secondsLeft={secondsLeft} answered={answered} total={total}
                            onExit={() => setExit(true)} onSubmit={openConfirm} submitting={submitting && !locked}
                            strip={<>
                                {warn && <ExamBanner>Còn dưới 5 phút — bài sẽ tự nộp khi hết giờ</ExamBanner>}
                                {offline && <ExamBanner tone='warn'>
                                    Mất kết nối — đáp án được giữ trên máy và sẽ tự lưu khi có mạng.</ExamBanner>}
                                {texts && lock && <ExamBanner tone='warn' note icon={<IconLock size={16}/>}>{lockBanner(texts, lock)}</ExamBanner>}
                                <QuestionNumberStrip questions={status} current={current} onJump={jump} lockUi={lockUi}
                                                     onOpenAll={() => setSheet(true)}/>
                                {!desktop && <ExamSharedInfo items={exam.shared_info}/>}
                            </>}/>}
        aside={<Card>
            <QuestionGrid showHeading plainCount={mode} parts={navParts} current={current} onJump={jump} lockUi={lockUi}
                          footer={mode ? undefined : <>
                              <AutosaveNote savedAt={savedAt} saving={saving} offline={offline}
                                            error={saveStatus.state === 'error'}/>
                              <Button variant='primary' block onClick={openConfirm} disabled={locked}>Nộp bài</Button>
                          </>}/>
        </Card>}>

        {desktop && <ExamSharedInfo items={exam.shared_info}/>}

        {total === 0 && <p className='vt-q-note'>Đề này chưa có câu hỏi.</p>}

        {mode && currentQ && currentPart && <OneQuestion part={currentPart} question={currentQ} total={total}
                                                        canPrev={prev !== null} onPrev={goPrev} onNext={goNext}
                                                        nextLabel={!next || next.kind === 'submit' ? 'Nộp bài'
                                                            : next.kind === 'open-essay' ? `Sang ${texts?.essay ?? 'phần tự luận'} →` : 'Câu sau →'}
                                                        saved={<AutosaveNote savedAt={savedAt} saving={saving} offline={offline}
                                                                             error={saveStatus.state === 'error'} errorMessage={saveStatus.message}/>}>
            <QuestionView question={currentQ} answers={answers} flagged={flags.has(currentQ.number)} disabled={disabled}
                          photos={photos[currentQ.questionIds[0]]} onPhotos={patchPhotos}
                          single onToggleFlag={toggleFlag} onWrite={apply} textDelayMs={TEXT_DELAY_MS}/>
        </OneQuestion>}

        {!mode && paper.parts.map(part => <ExamSection key={part.id} id={part.id} title={part.title} group={part.groupTitle} lead={part.lead} sub={part.subTitle} framed={part.framed} score={part.partScore === undefined ? undefined : formatDecimal(part.partScore)}>
            {part.questions.map(q => <Fragment key={q.questionIds[0]}>
                {/* Shared reading text: printed once, before the first question of its group.
                    Đúng/Sai already shows its stem as the question text. */}
                {q.kind !== 'truefalse' && <Passage question={q.raw as unknown as LegacyQuestion}
                                                    prev={q.rawPrev as unknown as LegacyQuestion | undefined}
                                                    questions={part.rawQuestions as unknown as LegacyQuestion[]}/>}
                <QuestionView question={q} answers={answers} flagged={flags.has(q.number)} disabled={disabled}
                              photos={photos[q.questionIds[0]]} onPhotos={patchPhotos}
                              onToggleFlag={toggleFlag} onWrite={apply} textDelayMs={TEXT_DELAY_MS}/>
            </Fragment>)}
        </ExamSection>)}

        {!mode && <ExamEnd answered={answered} total={total} flagged={flagged} savedAt={savedAt} saving={saving}
                 offline={offline} saveError={saveStatus.state === 'error'} disabled={locked}
                 submitting={submitting && !locked} onSubmit={openConfirm}/>}

        {!mode && saveStatus.state === 'error' && saveStatus.message &&
            <p role='alert' className='vt-saved vt-saved--error'>{saveStatus.message}</p>}

        {showTop && !mode && <Button variant='secondary' className='vt-totop' aria-label='Lên đầu trang'
                            onClick={() => jump(1)}>Lên đầu</Button>}

        <Modal open={sheet} onClose={() => setSheet(false)} title='Đi tới câu' placement='sheet' mobileSheet={mode} showClose
               headEnd={mode ? <span className='vt-qgrid-count'>{answered} / {total}</span> : undefined}
               footer={mode ? undefined : <>
                   <Button variant='secondary' onClick={() => setSheet(false)}>Đóng</Button>
                   <Button variant='primary' onClick={() => { setSheet(false); openConfirm(); }}>Nộp bài</Button>
               </>}>
            {!mode && <p className='vt-submit-hint'>{answered} / {total} đã làm{flagged > 0 && ` · ${flagged} đánh dấu`} · bấm
                số câu để cuộn tới câu đó trong đề</p>}
            <QuestionGrid parts={navParts} current={current} onJump={jump} lockUi={lockUi}/>
        </Modal>

        <SubmitDialog open={confirm && !locked} answered={answered} total={total} unanswered={unanswered}
                      flagged={flagged} submitting={submitting} error={submitError} onJump={jump} labelOf={labelOf}
                      mode={mode ? {
                          timeLeft: secondsLeft === null ? null : timeLeftText(secondsLeft), flaggedList,
                          locked: lock && lock.open_block === 'essay' && texts
                              ? {objective: texts.objective, blank: status.filter(q => q.lock && !q.answered).map(q => q.number)} : null,
                      } : undefined}
                      onCancel={() => setConfirm(false)} onConfirm={() => submit(false)}/>

        {mode && texts && lock && <PartConfirmDialog open={partAsk && !locked} essay={texts.essay} objective={texts.objective}
                                                     answered={status.filter(q => !q.lock && q.answered).length} total={open.length}
                                                     unanswered={unanswered} flagged={flaggedList} loading={partBusy} error={partError}
                                                     labelOf={labelOf} onJump={jump}
                                                     onCancel={() => setPartAsk(false)} onConfirm={moveToEssay}/>}

        <ConfirmDialog open={exit} title='Rời phòng thi?' cancelLabel='Làm tiếp' confirmLabel='Rời đi'
                       message={saveStatus.pending > 0
                           ? `Còn ${saveStatus.pending} câu chưa lưu được lên máy chủ. Đồng hồ vẫn chạy khi bạn rời đi.`
                           : 'Đáp án đã được lưu. Đồng hồ vẫn chạy khi bạn rời đi — bạn có thể vào lại để làm tiếp trước khi hết giờ.'}
                       onCancel={() => setExit(false)} onConfirm={() => navigate('/')}/>

        {/* Time up: not dismissable — the only way out is the result page. */}
        <Modal open={locked} title='Hết giờ làm bài'
               footer={submitError && !submitting
                   ? <Button variant='primary' onClick={() => submit(true)}>Nộp lại</Button>
                   : undefined}>
            {submitError && !submitting
                ? <p role='alert'>{submitError} Hệ thống sẽ tự thử lại.</p>
                : <p role='status'>Bài của bạn đang được nộp tự động…</p>}
        </Modal>
    </ExamLayout>;
}
