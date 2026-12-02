import {Badge, IconButton, cx} from '../../components/ui';
import {blocksOf} from './dupRules';
import {kindOf, type ImportedExam} from './importRules';

/** What the list shows for an exam. `note` = why it is not imported / already there; `lack` = question numbers the reader could not find. */
export type ReviewRow = {
    exam: ImportedExam; file: string; picked: boolean;
    severe: number; light: number; missing: number; lack: number[]; dupBlocks: number; sameInImport: number;
    state?: 'saved' | 'error' | 'pending';
    note?: 'exists' | 'other-bank';
};

type Tone = 'ok' | 'sun' | 'err' | 'draft';

/** ONE label per exam (artboard bank-v4-import-preview): the worst thing first; "Ổn" when there is nothing to say. */
export function rowStatus(r: ReviewRow): {tone: Tone; label: string} {
    if (r.state === 'saved') return {tone: 'ok', label: 'Đã lưu'};
    if (r.state === 'error') return {tone: 'err', label: 'Lỗi'};
    if (r.state === 'pending') return {tone: 'draft', label: 'Chưa lưu'};
    if (r.note === 'other-bank') return {tone: 'draft', label: 'Không nhập'};
    if (r.note === 'exists') return {tone: 'sun', label: 'Đã có'};
    if (r.sameInImport > 0) return {tone: 'sun', label: 'Trùng nhau'};
    if (r.dupBlocks > 0) return {tone: 'sun', label: `${r.dupBlocks} khối trùng`};
    if (r.lack.length) return {tone: 'err', label: 'Thiếu ' + r.lack.map(n => 'Câu ' + n).join(', ')};
    if (r.severe > 0 || r.missing > 0) return {tone: 'err', label: 'Lỗi'};
    if (r.light > 0) return {tone: 'sun', label: 'Lưu ý'};
    return {tone: 'ok', label: 'Ổn'};
}

/** Status badge of one exam (list row, and the phone picker). */
export function RowMark({r}: {r: ReviewRow}) {
    const {tone, label} = rowStatus(r);
    return <Badge tone={tone}>{label}</Badge>;
}

type ListProps = {
    rows: ReviewRow[]; openId: string | null; onOpen: (id: string) => void;
    /** Left column open / collapsed to a thin rail (≥1024). */
    open: boolean; onToggle: () => void;
    onAdd: () => void; adding?: boolean;
};

/** Left column: one list of exams grouped by file, one status each, "Thêm file" at the end; « folds it into a rail of dots. */
export function ReviewList({rows, openId, onOpen, open, onToggle, onAdd, adding}: ListProps) {
    const files = [...new Set(rows.map(r => r.file))];
    const title = `Đề đọc được (${rows.length})`;
    return <nav id='imp-list' className={cx('vt-rv-list', !open && 'vt-rv-list--rail')} aria-label='Các đề đã đọc'>
        <div className='vt-rv-top'>
            {open && <h2 className='v4-h2'>{title}</h2>}
            <IconButton variant='outline' label={open ? 'Thu danh sách đề' : 'Mở danh sách đề'} aria-expanded={open} aria-controls='imp-list'
                        icon={<span aria-hidden='true'>{open ? '«' : '»'}</span>} onClick={onToggle}/>
        </div>
        {open
            ? <>
                {files.map(f => <div key={f} className='vt-rv-file'>
                    {files.length > 1 || rows.length > 1 ? <div className='vt-rv-file-name'>{f}</div> : null}
                    {rows.filter(r => r.file === f).map(r => <button key={r.exam.id} type='button' className={cx('vt-rv-item', openId === r.exam.id && 'on')}
                                                                    aria-current={openId === r.exam.id ? 'true' : undefined} onClick={() => onOpen(r.exam.id)}>
                        <span className='vt-rv-name'>{r.exam.name}</span>
                        <RowMark r={r}/>
                    </button>)}
                </div>)}
                <button type='button' className='vt-rv-add' disabled={adding} onClick={onAdd}><span aria-hidden='true'>+</span> <span>Thêm file</span></button>
            </>
            : <>
                <span className='vt-rv-rail-title'>{title}</span>
                <div className='vt-rv-dots'>
                    {rows.map(r => <button key={r.exam.id} type='button' className={cx('vt-rv-dot', 'vt-rv-dot--' + rowStatus(r).tone, openId === r.exam.id && 'on')}
                                           aria-label={`${r.exam.name}: ${rowStatus(r).label}`} title={`${r.exam.name}: ${rowStatus(r).label}`}
                                           aria-current={openId === r.exam.id ? 'true' : undefined} onClick={() => onOpen(r.exam.id)}/>)}
                </div>
            </>}
    </nav>;
}

/** "2 × Đọc hiểu, 1 × Trắc nghiệm": what the exam is cut into (block bank only). Kinds come from the question types read on screen. */
export function cutLabel(exam: ImportedExam, section: number) {
    const count = new Map<string, number>();
    for (const b of blocksOf(exam).filter(x => x.section === section)) {
        const first = b.questions[0];
        const label = b.questions.length > 1 && first.data.passageId && first.type !== 'TrueFalse' && !/chùm/i.test(kindOf(first)) ? 'Đọc hiểu' : kindOf(first);
        count.set(label, (count.get(label) || 0) + 1);
    }
    return [...count].map(([k, n]) => `${n} × ${k}`).join(', ') || '—';
}
