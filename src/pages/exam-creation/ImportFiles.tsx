import {Badge, Button, Card, icons} from '../../components/ui';

export type FileRow = {
    key: string; file: File;
    status: 'queued' | 'reading' | 'ok' | 'error';
    exams: number; questions: number;
    /** Exams left out because the same exam is already in another file / already read. */
    skipped: number;
    problem?: string;
    /** Block bank only: blocks read, the file has a câu chùm (machine graded), exams refused for their «Cho biết». */
    blocks?: number;
    cluster?: boolean;
    shared?: number;
    /** What the BE found in this file (`issues` of the preview): errors / warnings. Both 0 = really fine. */
    severe?: number;
    light?: number;
};

const TONE = {queued: 'draft', reading: 'draft', ok: 'ok', warn: 'sun', error: 'err'} as const;
const LABEL = {queued: 'Chờ đọc', reading: 'Đang đọc', ok: 'Ổn', warn: 'Cảnh báo', error: 'Lỗi'} as const;

/** A read file is only «Ổn» when the BE found nothing: errors → Lỗi, warnings only → Cảnh báo. */
export const fileLevel = (r: Pick<FileRow, 'status' | 'severe' | 'light'>): 'queued' | 'reading' | 'ok' | 'warn' | 'error' =>
    r.status !== 'ok' ? r.status : r.severe ? 'error' : r.light ? 'warn' : 'ok';

/** Shown for a failed row: bold title + what to do (BE messages are already turned into Vietnamese by `importErrorText`). */
export const problemTitle = (p: string) =>
    p.startsWith('Chỉ nhận') ? 'Chưa đúng loại file' : p.startsWith('File lớn hơn') ? 'File quá lớn' : 'Không đọc được file';

type Props = {
    rows: FileRow[];
    onRemove: (key: string) => void;
    onRetry: (key: string) => void;
    onReplace: (key: string) => void;
    onGuide: () => void;
    /** Block bank only (BF-04): the whole-exam bank of the same subject to send «Cho biết» files to, if there is one. */
    paperTarget?: {id: string; name: string} | null;
    onGoPaper?: () => void;
    blockBank?: boolean;
};

/** IV2 (BF-05): one line per file, so a bad file never hides the good ones. */
export default function ImportFiles({rows, onRemove, onRetry, onReplace, onGuide, paperTarget, onGoPaper, blockBank}: Props) {
    const count = (s: ReturnType<typeof fileLevel>) => rows.filter(r => fileLevel(r) === s).length;
    return <Card className='vt-imp-files' aria-label='Danh sách file'>
        <div className='vt-imp-files-head'>
            <h2 className='v4-h2'>{rows.length} file đã chọn</h2>
            <span className='vt-imp-files-count'>
                {count('ok') > 0 && <Badge tone='ok'>{count('ok')} ổn</Badge>}
                {count('warn') > 0 && <Badge tone='sun'>{count('warn')} cảnh báo</Badge>}
                {count('reading') + count('queued') > 0 && <Badge tone='draft'>{count('reading') + count('queued')} đang đọc</Badge>}
                {count('error') > 0 && <Badge tone='err'>{count('error')} {blockBank && rows.some(r => r.shared) ? 'không nhập được vào ngân hàng này' : 'lỗi'}</Badge>}
            </span>
        </div>
        <ul className='vt-imp-filelist'>
            {rows.map(r => {const lv = fileLevel(r); return <li key={r.key} className={'vt-imp-file vt-imp-file--' + r.status}>
                <span className='vt-imp-file-icon' aria-hidden='true'>
                    {lv === 'ok' ? <icons.IconCheckCircle size={22} color='var(--vt-ok-ink)'/>
                        : lv === 'warn' ? <icons.IconWarn size={22}/>
                        : lv === 'error' ? <icons.IconXCircle size={22}/> : <span className='vt-imp-file-spin'/>}
                </span>
                <div className='vt-imp-file-main'>
                    <b>{r.file.name}</b>
                    {r.status === 'ok' && <span>{lv !== 'ok' && <b>{r.severe ? `${r.severe} lỗi` : ''}{r.severe && r.light ? ' · ' : ''}{r.light ? `${r.light} cảnh báo` : ''}. </b>}{r.exams} đề · {blockBank && r.blocks !== undefined ? `${r.blocks} khối${r.cluster ? '' : ' đọc được'}` : `${r.questions} câu đọc được`}
                        {r.cluster && <>. Phần IV · Câu chùm: <b>máy chấm</b>, 0,5 điểm mỗi ý.</>}
                        {r.skipped > 0 && <> · bỏ {r.skipped} đề đã có ở file khác</>}
                        {!!r.shared && <> · bỏ {r.shared} đề có khối “Cho biết”</>}</span>}
                    {r.status === 'error' && r.shared ? <>
                        <span className='vt-imp-file-err' role='alert'>
                            <b>Đề có khối “Cho biết”</b> (nguyên tử khối dùng chung cho cả đề). Ngân hàng theo khối cắt đề thành khối rời nên không giữ được phần này, học sinh sẽ không thấy.</span>
                        <span className='vt-imp-file-err'>Đề như thế cần nhập vào <b>ngân hàng nguyên đề</b>: rút nguyên đề, “Cho biết” luôn hiện đầu bài.</span>
                        <span className='vt-imp-file-acts'>
                            {paperTarget && <Button variant='secondary' size='sm' onClick={onGoPaper}>Nhập vào “{paperTarget.name}”</Button>}
                            <button type='button' className='vt-imp-link' onClick={() => onRemove(r.key)}>Bỏ file</button>
                        </span></> : null}
                    {(r.status === 'reading' || r.status === 'queued') && <span aria-live='polite'>
                        {r.status === 'reading' ? 'Đang đọc…' : 'Đang chờ đến lượt…'}</span>}
                    {r.status === 'error' && !r.shared && r.problem && <>
                        <span className='vt-imp-file-err' role='alert'>
                            <b>{problemTitle(r.problem)}</b> {r.problem.replace(/^Không đọc được file: /, '')}</span>
                        <span className='vt-imp-file-acts'>
                            <button type='button' className='vt-imp-link' onClick={() => onRemove(r.key)}>Bỏ file</button>
                            <Button variant='secondary' size='sm' onClick={() => onReplace(r.key)}>Chọn lại file</Button>
                            {/unreadable|không đọc được/i.test(r.problem) && <>
                                <Button variant='secondary' size='sm' onClick={() => onRetry(r.key)}>Thử lại</Button>
                                <button type='button' className='vt-imp-link' onClick={onGuide}>Lỗi thường gặp</button>
                            </>}
                        </span></>}
                </div>
                <Badge tone={TONE[lv]}>{LABEL[lv]}</Badge>
            </li>;})}
        </ul>
        <p className='v4-muted'>File lỗi không chặn các file khác. Bỏ file lỗi hoặc sửa rồi thêm lại sau.</p>
    </Card>;
}
