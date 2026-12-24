import {useEffect, useState} from 'react';
import {useNavigate, useParams} from 'react-router-dom';
import {Button, Form, Header, Icon, Input, Label, Message, Segment} from 'semantic-ui-react';
import {Card, ErrorState, MetaChips, notify, Loading} from '../../components/ui';

import {Editor} from '../../components/Editor';
import {textLength} from '../../components/textLength';
import renderHTML from '../../components/SafeHtml';
import TeacherNote from '../exam/TeacherNote';
import Api from '../../services/api';
import {numToChar} from '../../services/tools';
import {useAuthStore} from '../../stores/authStore';
import {useUploadStore} from '../../stores/uploadStore';
import type {SubmissionAnswer, SubmissionDetail as Sub} from '../../types/submission';
import {fmtDate, fmtDuration, ScoreLabel} from './fmt';
import {formatDecimal, plainText} from '../../lib/format';
import {AnswerImageThumbs} from '../exam/AnswerImages';
import ImageMarker from './ImageMarker';
import {marksOf, markProblem, toPayload} from './imageMarks';
import type {Mark} from './imageMarks';

/** 403 from the BE: only the teacher in charge of the exam's subject may open / grade it. */
const NO_ACCESS = 'Bạn không phụ trách môn của đề này nên không xem và chấm được bài. Liên hệ Admin để được gán môn.';

/** Teacher remark limit (spec §3, G7): counted on visible text. */
const COMMENT_MAX = 2000;

/** Scores/comments the teacher is typing, keyed by `question_id`. */
type Draft = Record<string, string>;

/**
 * Review a submitted attempt. ONE screen for both roles:
 *  - student: reads their own attempt, the correct answers, score, remarks
 *  - teacher (exam owner): adds a score input + comment input for each essay question
 *
 * ponytail: not split into two screens because the displayed content is identical,
 * only whether the inputs show differs. Two files means two places to edit every time
 * the attempt display changes.
 */
export default function SubmissionDetail() {
    const {id} = useParams();
    const navigate = useNavigate();
    const user = useAuthStore(s => s.user);

    const [sub, setSub] = useState<Sub | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [tries, setTries] = useState(0);
    const [scores, setScores] = useState<Draft>({});
    const [comments, setComments] = useState<Draft>({});
    const [teacherComment, setTeacherComment] = useState('');
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    /** Marks of the images the teacher touched (SPT-84), keyed by image id. Untouched images keep the server's list. */
    const [markDraft, setMarkDraft] = useState<Record<string, Mark[]>>({});

    useEffect(() => {
        setError(null);
        Api.get<Sub>('exam/submission/' + id)
            .then(s => { setSub(s); setTeacherComment(s.teacher_comment || ''); })
            .catch((e: any) => setError(e?.code === 403 ? NO_ACCESS : (e && (e.error || e.message)) || 'Không xem được bài này'));
    }, [id, tries]);

    // Grading permission is decided by the BE (`can_grade` = exam owner). `user` is only to
    // make sure the session is alive — a casual visitor can never open this screen.
    const canGrade = !!(sub && sub.can_grade && user);

    // Value currently shown in the score input: prefer what the teacher just typed.
    const scoreOf = (a: SubmissionAnswer) => {
        const v = scores[a.question_id];
        if (v !== undefined) return v;
        return a.score === null || a.score === undefined ? '' : String(a.score);
    };

    const commentOf = (a: SubmissionAnswer) =>
        comments[a.question_id] !== undefined ? comments[a.question_id] : (a.comment || '');

    const tooLong = [teacherComment, ...Object.values(comments)].some(c => textLength(c) > COMMENT_MAX);
    const uploading = useUploadStore(s => s.pending > 0);

    const save = async () => {
        const problem = Object.values(markDraft).map(markProblem).find(Boolean);
        if (problem) return setSaveError(problem);
        setSaving(true);
        setSaved(false);
        setSaveError(null);
        try {
            // Take back the version the BE returns: total score and status are computed by the BE,
            // not guessed on the FE. Marks ride along only when the teacher touched some (BE: absent = untouched).
            // graded_at = what we saw on open: if another teacher graded meanwhile the BE answers 409.
            const fresh = await Api.post<Sub>('exam/grade/' + id, {
                graded_at: sub?.graded_at ?? null,
                scores, comments, teacher_comment: teacherComment,
                ...(Object.keys(markDraft).length ? {marks: toPayload(markDraft)} : {}),
            });
            setSub(fresh);
            setScores({});
            setComments({});
            setMarkDraft({});
            setSaved(true);
        } catch (e: any) {
            if (e?.code === 409) {
                notify.error('Bài này vừa được giáo viên khác chấm', 'Đã tải lại bài, xem điểm mới rồi chấm tiếp nếu cần.');
                setScores({}); setComments({}); setMarkDraft({});
                setTries(t => t + 1);
                setSaving(false);
                return;
            }
            // Keep everything on screen (scores, comments, marks) so pressing "Lưu điểm" again is the retry.
            setSaveError((e && (e.error || e.message)) || 'Lưu điểm thất bại');
        }
        setSaving(false);
    };

    /**
     * Show EXACTLY what the student saw while taking the exam: the reading passage
     * printed once at the start of the group, multiple choice showing all of A/B/C/D.
     *
     * ponytail: it used to print only the string the student chose, so the teacher
     * could not see the other options and did not know what the student weighed between.
     */
    const renderAnswer = (a: SubmissionAnswer, idx: number, list: SubmissionAnswer[]) => {
        const grading = canGrade && !a.auto_graded;
        const wrong = a.auto_graded && a.score === 0;

        // Shared passage: printed only at the FIRST question of the group, same as the exam screen.
        const prev = list[idx - 1];
        const showPassage = a.passage && !(prev && prev.passage_id === a.passage_id);

        const choices = a.answers || [];
        // Essay with photos: the grader works ON the photo (SPT-84); the score box moves next to it.
        const withMarks = !choices.length && !!a.images?.length;
        const marksByImage = Object.fromEntries((a.images || []).map(i => [i, markDraft[i] ?? marksOf(a.marks, i)]));
        const gradeForm = <Form className='sub-grade'>
            <Header as='h3' className='sub-grade-title'>Chấm điểm</Header>
            <Form.Group inline>
                <span className='sub-label'>Điểm</span>
                <Form.Field>
                    <Input size='small' type='number' step='0.25' min={0} max={a.max_score}
                           label={'/ ' + a.max_score} labelPosition='right'
                           placeholder='điểm'
                           value={scoreOf(a)}
                           onChange={(_e, {value}) => {
                               setScores(s => ({...s, [a.question_id]: value}));
                               setSaved(false);
                           }}/>
                </Form.Field>
            </Form.Group>
            <div className='sub-label'>Nhận xét chấm (học sinh sẽ đọc)</div>
            <Editor variant='compact' maxChars={COMMENT_MAX} placeholder='Nhận xét cho câu này…' text={commentOf(a)}
                    onChange={(v: string) => {
                        setComments(c => ({...c, [a.question_id]: v}));
                        setSaved(false);
                    }}/>
        </Form>;


        return <Segment key={a.question_id} className='sub-answer'>
            {showPassage &&
            <div className='sub-passage'>{renderHTML(a.passage || '')}</div>}

            <div className={grading && !withMarks ? 'sub-split' : undefined}>
            <div className='sub-split-main'>
            <div className='sub-answer-head'>
                <b>Câu {idx + 1}</b>
                {/* ponytail: dropped the Correct/Wrong label — the '1 / 1' score right next to it
                    already says that, and the coloured dot on each option says it a third time. */}
                {!a.auto_graded && a.score === null &&
                <Label size='tiny' color='yellow'>chờ chấm</Label>}
                <span className='sub-answer-score'>
                    {a.score === null ? '—' : formatDecimal(a.score)} / {formatDecimal(a.max_score)}
                </span>
            </div>

            <div className='sub-question'>{renderHTML(a.question_text || '')}</div>

            {/* Multiple choice: show every option, mark the one the student chose and
                the correct one — identical to the exam screen, only locked from editing.

                ponytail: a coloured dot instead of a text label 'answer' / 'chosen'.
                The green/red background says enough; another label says the same thing three times. */}
            {!!choices.length &&
            <div className='sub-choices'>
                {choices.map((c, i) => {
                    const picked = c.value === a.answer || c.id === a.answer;
                    const isKey = c.id === a.correct_id;
                    return <div key={c.id || i}
                                className={'sub-choice' + (picked ? ' picked' : '') + (isKey ? ' key' : '')}>
                        <span className='sub-dot'/>
                        {/* renderHTML rather than string concatenation: the option content is HTML,
                            printing it directly makes '->' show up as '-&gt;'. */}
                        <span className='sub-choice-text'>
                            {numToChar(i)}. {renderHTML(c.value || '')}
                        </span>
                    </div>;
                })}
            </div>}

            {/* Essay / fill-in: no options, show the written answer. */}
            {!choices.length &&
            <div>
                <div className='sub-label'>Bài làm của học sinh</div>
                {(a.answer || !withMarks) && <div className={'sub-given' + (wrong ? ' wrong' : '')}>
                    {a.answer ? renderHTML(a.answer) : <i className='text-muted'>(bỏ trống)</i>}
                </div>}
                {withMarks && <>
                    <div className='sub-label'>Ảnh bài làm · {a.images!.length} ảnh</div>
                    {grading
                        ? <ImageMarker ids={a.images!} marks={marksByImage} side={gradeForm}
                                       summary={<>Câu {idx + 1} · {scoreOf(a) === '' ? '—' : formatDecimal(Number(scoreOf(a)))} / {formatDecimal(a.max_score)}</>}
                                       onChange={(imageId, list) => { setMarkDraft(d => ({...d, [imageId]: list})); setSaved(false); }}/>
                        : <AnswerImageThumbs ids={a.images!} marks={a.marks || []}/>}
                </>}
            </div>}

            {/* Correct answer as text: only needed when there is NO option list
                (fill-in, true/false) — with A/B/C/D it is already marked above. */}
            {!choices.length && a.auto_graded && a.correct &&
            <div>
                <div className='sub-label'>Đáp án đúng</div>
                <div className='sub-correct'>{renderHTML(String(a.correct))}</div>
            </div>}

            </div>
            {grading && !withMarks && gradeForm}
            </div>

            {!grading && a.comment &&
            <Message size='tiny' info className='sub-comment'>
                <Icon name='comment outline'/> {renderHTML(a.comment)}
            </Message>}
        </Segment>;
    };

    if (error) return <div className='margin'><ErrorState title='Chưa xem được bài này' description={error} onRetry={error === NO_ACCESS ? undefined : () => setTries(t => t + 1)}/></div>;
    if (!sub) return <Loading/>;

    return <div className='margin sub-detail'>
        <Header as='h2'>
            {plainText(sub.exam_name) || '(đề không tên)'}
        </Header>
        <MetaChips items={[sub.student, 'Nộp ' + fmtDate(sub.submitted_at), 'Làm trong ' + fmtDuration(sub.duration_sec),
            sub.auto_submitted && 'Hết giờ, hệ thống nộp thay']}/>

        <Segment className='sub-summary'>
            <span>Tổng điểm</span>
            <ScoreLabel sub={sub}/>
        </Segment>

        {(sub.answers || []).map(renderAnswer)}

        {canGrade &&
        <Segment>
            <div className='sub-label'>Nhận xét cho cả bài</div>
            <Form>
                <Editor variant='compact' maxChars={COMMENT_MAX} placeholder='Nhận xét chung…' text={teacherComment}
                        onChange={(v: string) => {
                            setTeacherComment(v);
                            setSaved(false);
                        }}/>
            </Form>

            {saveError && <Card tone='error' role='alert' className='margin-top'>
                <b>Chưa lưu được</b>
                <p>{saveError}</p>
                <p>Điểm, nhận xét và dấu trên ảnh vẫn còn ở đây. Bấm “Lưu điểm và nhận xét” để thử lại.</p>
            </Card>}
            <Button basic className='margin-top' onClick={() => navigate(-1)}>Bỏ qua</Button>
            <Button primary className='margin-top' onClick={save}
                    loading={saving} disabled={saving || tooLong || uploading}>
                <Icon name='save'/> Lưu điểm và nhận xét
            </Button>
            {saved && <span className='margin-left text-muted'>Đã lưu</span>}
        </Segment>}

        {!canGrade && sub.teacher_comment &&
        <TeacherNote html={sub.teacher_comment}/>}
    </div>;
}
