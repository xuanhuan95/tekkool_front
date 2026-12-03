import type {ReactNode} from 'react';

import {Badge, cx} from '../../components/ui';
import {formatDecimal} from '../../lib/format';
import {answerCounts, examScore, isSevere, issueKey, issueLine, partRows, toUnits} from './importRules';
import type {ImportIssue, ImportedExam} from './importRules';

/** The words carry the level; colour only repeats it (design: Lỗi / Lưu ý). */
export const LevelBadge = ({issue}: {issue: ImportIssue}) =>
    <Badge tone={isSevere(issue) ? 'err' : 'sun'}>{isSevere(issue) ? 'Lỗi' : 'Lưu ý'}</Badge>;

export type Note = {key: string; tone: 'err' | 'sun' | 'ok' | 'info'; label: string; text: ReactNode; title?: string};

/** A warning of the exam as one line (the full message stays in the tooltip). */
export const issueNote = (i: ImportIssue): Note =>
    ({key: issueKey(i), tone: isSevere(i) ? 'err' : 'sun', label: isSevere(i) ? 'Lỗi' : 'Lưu ý', text: issueLine(i), title: i.message});

/** Under the exam name: one short line per thing to know (artboard bank-v4-import-preview). No buttons, nothing to confirm, nothing blocks saving. */
export function NoteLines({notes}: {notes: Note[]}) {
    if (!notes.length) return null;
    return <ul className='v4-notes' aria-label='Cần biết về đề này'>
        {notes.map(n => <li key={n.key}><Badge tone={n.tone === 'info' ? 'title' : n.tone}>{n.label}</Badge><span title={n.title}>{n.text}</span></li>)}
    </ul>;
}

/**
 * Summary table by Phần (IV2-XemTruoc): kind, questions read / declared, answers, score, warnings, then "Cả đề".
 * What the file declares per Phần is `stats.sections` (BE); an older BE sends none and the cells show "—". On a phone the long labels and the warnings column drop (IV2-M-DaDoc).
 */
/** `plain`: whole-exam bank, same table without the cut column. `cut`: block bank only — what each Phần is cut into ("Khối sẽ cắt") and how many blocks the whole exam makes. */
export function SummaryBar({exam, issues, cut, plain}: {exam: ImportedExam; issues: ImportIssue[]; cut?: {part: (i: number) => string; total: number}; plain?: boolean}) {
    const parts = partRows(exam, issues);
    // Read on screen (a deleted question leaves at once); declared: the file's total, else the sum of the Phần when every one says so
    const read = exam.sections.reduce((n, s) => n + toUnits(s.questions).length, 0);
    const declared = exam.stats?.declared_questions
        ?? (parts.length && parts.every(p => typeof p.declared === 'number') ? parts.reduce((n, p) => n + (p.declared as number), 0) : undefined);
    const {done, total} = answerCounts(exam);
    const score = examScore(exam);
    const severe = issues.filter(isSevere).length;
    const state = (a: number, b: number, noun = '') => a === b ? <span className='ok'>đủ</span> : <span className='sun'>{a < b ? `thiếu ${formatDecimal(b - a)}` : `thừa ${formatDecimal(a - b)}`} {noun}</span>;
    const warn = (e: number, l: number) => e + l === 0 ? 'không có' : [e && `${e} nặng`, l && `${l} nhẹ`].filter(Boolean).join(' · ');
    // Block bank (artboard v4 preview): plain columns, no title. A Phần short of questions is red whole ("15/16 · thiếu Câu 9"), and "đủ" is never said of a short exam.
    if (cut || plain) {
        const lack = (name: string) => issues.flatMap(i => i.missing?.length && new RegExp(':\\s*' + name + '\\s+còn').test(i.message) ? i.missing : []);
        const known = parts.some(p => typeof p.declared === 'number');
        const short = known && typeof declared === 'number' && read < declared;
        const count = (n: number, need: number | undefined, lacking: number[] = []) => typeof need !== 'number' ? n : <>
            {n < need ? <b>{n}/{need}</b> : <>{n}/{need}</>} {n === need ? <span className='ok'>đủ</span> : n < need
                ? <>· thiếu {lacking.length ? lacking.map(x => 'Câu ' + x).join(', ') : formatDecimal(need - n)}</>
                : <span className='sun'>· thừa {formatDecimal(n - need)}</span>}</>;
        return <section className='vt-imp-sum' aria-label='Tóm tắt theo phần'>
            <div className='vt-imp-sum-scroll'>
                <table className='vt-imp-sum-table vt-imp-sum-table--cut'>
                    <thead><tr><th>Phần</th>{cut && <th>{known ? 'Dạng' : 'Khối sẽ cắt'}</th>}<th>{known && cut ? 'Câu đọc được / cần' : 'Số câu'}</th><th>Điểm</th></tr></thead>
                    <tbody>{parts.map((p, pi) => <tr key={p.name + p.kind} className={cx(typeof p.declared === 'number' && p.read < p.declared && 'bad')}>
                        <th scope='row'>{p.name}</th>{cut && <td>{known ? p.kind : cut.part(pi)}</td>}<td>{count(p.read, p.declared ?? undefined, lack(p.name))}</td>
                        <td>{p.score === undefined ? '—' : formatDecimal(p.score)}</td>
                    </tr>)}</tbody>
                    <tfoot><tr className={cx(short && 'bad')}>
                        <th scope='row'>Cả đề</th>{cut && <td>{cut.total} khối</td>}<td>{count(read, declared)}</td>
                        <td>{typeof score === 'number' ? <>{formatDecimal(score)} {!short && state(score, 10)}</> : '—'}</td>
                    </tr></tfoot>
                </table>
            </div>
        </section>;
    }
    return <section className='vt-imp-sum' aria-label='Tóm tắt theo phần'>
        <h2 className='vt-imp-h2'>Tóm tắt theo phần</h2>
        <div className='vt-imp-sum-scroll'>
            <table className='vt-imp-sum-table'>
                <thead><tr><th>Phần</th><th>Dạng<span className='lg'> câu</span></th><th><span className='lg'>Số câu (đọc / file ghi)</span><span className='sm'>Câu</span></th>
                    <th>Đáp án<span className='lg'> (từng ý)</span></th><th>Điểm</th><th className='lg'>Cảnh báo</th></tr></thead>
                <tbody>
                    {parts.map(p => <tr key={p.name + p.kind}>
                        <th scope='row'><span className='lg'>{p.name}</span><span className='sm'>{p.name.replace(/^Phần\s+/, '')}</span></th><td>{p.kind}</td>
                        <td>{p.read} / {p.declared ?? '—'} {typeof p.declared === 'number' && state(p.read, p.declared, 'câu')}</td>
                        <td>{p.done} / {p.total} {state(p.done, p.total)}</td>
                        <td>{p.score === undefined ? '—' : <>{formatDecimal(p.score)} / {p.declaredScore == null ? '—' : formatDecimal(p.declaredScore)}</>}</td>
                        <td className={cx('lg', p.severe && 'err')}>{warn(p.severe, p.light)}</td>
                    </tr>)}
                </tbody>
                <tfoot><tr>
                    <th scope='row' colSpan={2}>Cả đề</th>
                    <td>{read} / {declared ?? '—'} {typeof declared === 'number' && state(read, declared, 'câu')}</td>
                    <td>{done} / {total} {state(done, total)}</td>
                    <td>{typeof score === 'number' ? <>{formatDecimal(score)} / 10 {state(score, 10, 'điểm')}</> : '—'}</td>
                    <td className={cx('lg', severe && 'err')}>{issues.length ? `${issues.length} · ${warn(severe, issues.length - severe)}` : 'không có'}</td>
                </tr></tfoot>
            </table>
        </div>
    </section>;
}
