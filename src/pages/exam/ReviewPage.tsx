import {useMemo, useState} from 'react';
import {Link, useParams} from 'react-router-dom';

import {Badge, Card, EmptyState, ErrorState, MetaChips, PageTitle, Tabs, buttonClass, Loading} from '../../components/ui';
import type {BadgeTone} from '../../components/ui';
import renderHTML from '../../components/SafeHtml';
import {useSubmission} from '../../queries/submissions';
import {formatDecimal, formatScore, plainText} from '../../lib/format';
import {loadError} from './ResultPage';
import {buildReview, filterReview, reviewBadge, summarize} from './submissionView';
import type {ReviewFilter, ReviewItem} from './submissionView';
import {AnswerImageThumbs} from './AnswerImages';
import TeacherNote from './TeacherNote';
import './results.css';

const FILTERS: Array<{value: ReviewFilter; label: string}> = [
    {value: 'all', label: 'Tất cả'}, {value: 'wrong', label: 'Sai'}, {value: 'correct', label: 'Đúng'},
    {value: 'essay', label: 'Tự luận'},
];

const TONE: Record<ReviewItem['status'], BadgeTone> = {
    correct: 'ok', wrong: 'err', partial: 'sun', pending: 'sun-strong', graded: 'ok',
};

const Book = () => <svg width='18' height='18' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'><path d='M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5z'/><path d='M4 19a2 2 0 0 1 2-2h13'/></svg>;

const tf = (v: boolean | null) => v === null ? '—' : v ? 'Đ' : 'S';

function ChoiceBody({item}: {item: ReviewItem}) {
    return <div className='vt-rv-opts'>
        {item.options.map(o => {
            const cls = o.correct ? 'vt-rv-opt vt-rv-opt--right' : o.chosen ? 'vt-rv-opt vt-rv-opt--wrong' : 'vt-rv-opt';
            return <div key={o.key} className={cls}>
                <span className='vt-rv-letter' aria-hidden='true'>{o.key}</span>
                <span className='vt-rv-optbody'><span className='vt-sr-only'>{o.key}. </span>{renderHTML(o.html)}</span>
                {/* colour carries it on screen (design); the words stay for screen readers */}
                {(o.chosen || o.correct) && <span className='vt-sr-only'>{[o.chosen && 'Bạn chọn', o.correct && 'Đáp án đúng'].filter(Boolean).join(' · ')}</span>}
            </div>;
        })}
        {!item.options.some(o => o.chosen) && <span className='vt-rv-hint'>Bạn chưa chọn đáp án.</span>}
    </div>;
}

function TrueFalseBody({item}: {item: ReviewItem}) {
    return <div className='vt-rv-tf'>
        {item.statements.map(s => <div key={s.key} className='vt-rv-tfrow'>
            <span className={'vt-rv-mark ' + (s.ok ? 'vt-rv-ok' : 'vt-rv-bad')} aria-label={s.ok ? 'Đúng' : 'Sai'}>
                {s.ok ? '✓' : '✗'}</span>
            <span className='vt-rv-tftext'><b>{s.key})</b> {renderHTML(s.html)}</span>
            <span className='vt-rv-tfmine'>Bạn: {tf(s.answer)}
                {!s.ok && s.correct !== null && <> · <b className='vt-rv-ok' aria-label={'Đáp án đúng ' + tf(s.correct)}>
                    {tf(s.correct)}</b></>}
            </span>
        </div>)}
    </div>;
}

function ClusterBody({item}: {item: ReviewItem}) {
    return <div className='vt-rv-tf'>
        {(item.parts || []).map(p => <div key={p.key} className='vt-rv-tfrow vt-rv-cl'>
            <span className={'vt-rv-mark ' + (p.ok ? 'vt-rv-ok' : 'vt-rv-bad')} aria-label={p.ok ? 'Đúng' : 'Sai'}>
                {p.ok ? '✓' : '✗'}</span>
            <span className='vt-rv-tftext'><b>{p.label}</b> {renderHTML(p.html)}
                <span className='vt-rv-clans'>Bạn: {p.answer ? <b>{p.answer}</b> : <i>(bỏ trống)</i>} · {formatDecimal(p.score)} / {formatDecimal(p.maxScore)}đ
                    {!p.ok && p.correctText && <> · Đáp án đúng: <b className='vt-rv-ok'>{p.correctText.split('|').join(' hoặc ')}</b></>}
                </span>
            </span>
        </div>)}
    </div>;
}

function TextBody({item}: {item: ReviewItem}) {
    const empty = !item.answer.replace(/<[^>]*>/g, '').trim();
    return <>
        <span className='vt-rv-label'>Bài làm của bạn</span>
        {empty ? !item.images.length && <span className='vt-rv-hint'>(bỏ trống)</span>
            : <div className='vt-rv-answer'>{item.kind === 'essay' ? renderHTML(item.answer) : item.answer}</div>}
        {item.images.length > 0 && <>
            <span className='vt-rv-label'>Ảnh bài làm · {item.images.length} ảnh</span>
            <AnswerImageThumbs ids={item.images} marks={item.marks}/>
        </>}
        {item.kind === 'short' && item.correctText && item.status !== 'correct' &&
            <span className='vt-rv-label'>Đáp án đúng: <b className='vt-rv-ok'>{item.correctText.split('|').join(' hoặc ')}</b></span>}
        {item.kind === 'essay' && item.status === 'pending' &&
            <span className='vt-rv-hint'>Bạn sẽ nhận thông báo khi có điểm và nhận xét.</span>}
    </>;
}

function ReviewCard({item}: {item: ReviewItem}) {
    const essay = item.kind === 'essay';
    const title = essay ? `Câu ${item.number} (tự luận)` : `Câu ${item.number}`;
    const h = item.heading;
    return <>
        {h && <div className='vt-rv-heading'>
            {h.group && <h2>{h.group}</h2>}
            {(h.part || h.lead) && <p className='vt-rv-part'>{h.part && <b>{h.part}{h.score !== undefined && ` (${formatDecimal(h.score)} điểm)`}.</b>}{h.part && h.lead && ' '}{h.lead}</p>}
            {h.sub && <p className='vt-rv-sub'>{h.sub}</p>}
        </div>}
        {item.passage && <div className='vt-rv-passage'>{renderHTML(item.passage)}</div>}
        <Card as='article' className='vt-rv' aria-label={title}>
            <div className='vt-rv-head'>
                <span className='vt-rv-num'>{title}</span>
                {essay && item.status !== 'pending'
                    ? <span className='vt-rv-badges'>
                        <Badge tone='ok'>Đã chấm</Badge>
                        <Badge tone='draft'>{formatDecimal(item.score || 0)} / {formatDecimal(item.maxScore)} điểm</Badge>
                    </span>
                    : <Badge tone={TONE[item.status]}>{reviewBadge(item)}</Badge>}
            </div>
            {item.prompt && <div className='vt-rv-prompt'>{renderHTML(item.prompt)}</div>}
            {item.kind === 'choice' && <ChoiceBody item={item}/>}
            {item.kind === 'truefalse' && <TrueFalseBody item={item}/>}
            {item.kind === 'cluster' && <ClusterBody item={item}/>}
            {(item.kind === 'short' || item.kind === 'essay') && <TextBody item={item}/>}
            {item.comment && <TeacherNote html={item.comment}/>}
            {item.explanation && <details className='vt-rv-sol' open={item.status === 'wrong' || item.status === 'partial'}>
                <summary>
                    <Book/><span className='vt-rv-sol-show'>Xem lời giải</span><span className='vt-rv-sol-hide'>Ẩn lời giải</span>
                    <svg className='vt-rv-sol-chev' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.4' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'><path d='M6 9l6 6 6-6'/></svg>
                </summary>
                <div className='vt-rv-solbody'>{renderHTML(item.explanation)}</div>
            </details>}
        </Card>
    </>;
}

/**
 * `/review/:id` (HS-XemLai): every question with the student's answer, right/wrong per statement
 * and the correct answer — BE only returns those in `exam/submission/<id>`, i.e. after submitting.
 */
export default function ReviewPage() {
    const {id} = useParams();
    const {data, error, isPending, refetch, isFetching} = useSubmission(id);
    const [filter, setFilter] = useState<ReviewFilter>('all');
    const items = useMemo(() => buildReview(data?.answers || [], data?.sections), [data]);

    if (isPending) return <Loading/>;
    if (error || !data) {
        return <div className='vt-res'>
            <ErrorState title='Chưa xem được bài làm' description={loadError(error)} onRetry={() => refetch()} retrying={isFetching}/>
        </div>;
    }

    const sum = summarize(data);
    const shown = filterReview(items, filter);

    return <div className='vt-res'>
        <div className='vt-res-head'>
            <Link to={'/result/' + data.id} className={buttonClass({variant: 'ghost', size: 'sm'}) + ' vt-res-back'}>← Kết quả</Link>
            <PageTitle>Xem lại bài</PageTitle>
            <MetaChips items={[plainText(data.exam_name) || 'Bài thi', (sum.isProvisional ? 'tạm tính ' : '') + formatScore(sum.score10) + ' / 10']}/>
        </div>
        <Tabs aria-label='Lọc câu' items={FILTERS} value={filter} onChange={setFilter} idPrefix='rv'/>
        <div role='tabpanel' id={'rv-panel-' + filter} aria-labelledby={'rv-tab-' + filter} className='vt-res'>
            {shown.length === 0
                ? <EmptyState title={items.length ? 'Không có câu nào ở mục này' : 'Bài làm không có câu hỏi'}
                              description={filter === 'wrong' ? 'Bạn không sai câu nào máy chấm.' : undefined}/>
                : shown.map(it => <ReviewCard key={it.number} item={it}/>)}
        </div>
    </div>;
}
