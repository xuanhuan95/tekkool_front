import {useEffect, useState} from 'react';

import {IconButton, Loading, cx, icons} from '../../components/ui';

export type PdfState = {status: 'idle' | 'loading' | 'ready' | 'none'; url?: string};

const ZOOMS = [50, 75, 100, 125, 150, 200, 300];

/**
 * Pages of a PDF without a PDF library: the root page tree says `/Count n`; the biggest one is the whole file.
 * LibreOffice (the BE converter) writes it in plain text. 0 = could not tell (the page counter then shows no total).
 */
export async function pdfPages(blobUrl: string): Promise<number> {
    try {
        const text = new TextDecoder('latin1').decode(await (await fetch(blobUrl)).arrayBuffer());
        return Math.max(0, ...[...text.matchAll(/\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)|\/Count\s+(\d+)[^>]*?\/Type\s*\/Pages\b/g)].map(m => Number(m[1] || m[2])));
    } catch {
        return 0;
    }
}

type Props = {
    pdf: PdfState; fileName?: string;
    /** Phone: the viewer fills the screen with a ✕ (artboard preview-pdf-390). */
    full?: boolean; onClose?: () => void;
};

/**
 * The Word file as the browser's own PDF viewer (SPT-70; no library). Its toolbar is hidden and the page fits the width
 * (`#toolbar=0&navpanes=0&view=FitH`); our ‹ › and − + only change `#page=` / `#zoom=`.
 */
export default function SourceView({pdf, fileName, full, onClose}: Props) {
    const [page, setPage] = useState(1);
    const [zoom, setZoom] = useState(100);
    const [total, setTotal] = useState(0);
    // A new file starts again at its first page.
    useEffect(() => { setPage(1); setZoom(100); setTotal(0); }, [pdf.url]);
    useEffect(() => {
        let live = true;
        if (pdf.status === 'ready' && pdf.url) pdfPages(pdf.url).then(n => { if (live) setTotal(n); });
        return () => { live = false; };
    }, [pdf.status, pdf.url]);

    const hash = `#toolbar=0&navpanes=0&page=${page}&${zoom === 100 ? 'view=FitH' : 'zoom=' + zoom}`;
    const at = ZOOMS.indexOf(zoom);
    const ready = pdf.status === 'ready' && !!pdf.url;
    const head = full
        ? <div className='v4-src-top'>
            <IconButton variant='ghost' label='Đóng bản gốc' icon={<icons.IconClose size={20}/>} onClick={onClose}/>
            <div><b>Bản gốc</b><span>{fileName}</span></div>
        </div>
        : <div className='v4-src-top'><icons.IconDoc size={18}/><span title={fileName}>{fileName}</span></div>;

    const nav = full ? 'outline' : 'ghost';   // artboards: outline on the phone viewer, ghost in the wide column
    const bar = ready && <div className='v4-src-bar'>
        <div className='v4-src-grp'>
            <IconButton variant={nav} label='Trang trước' icon={<span aria-hidden='true'>‹</span>} disabled={page <= 1} onClick={() => setPage(page - 1)}/>
            <span aria-live='polite'>Trang <b>{page}</b>{total > 0 && `/${total}`}</span>
            <IconButton variant={nav} label='Trang sau' icon={<span aria-hidden='true'>›</span>} disabled={total > 0 && page >= total} onClick={() => setPage(page + 1)}/>
        </div>
        <div className='v4-src-grp'>
            <IconButton variant={nav} label='Thu nhỏ' icon={<span aria-hidden='true'>−</span>} disabled={at <= 0} onClick={() => setZoom(ZOOMS[at - 1])}/>
            <button type='button' className='v4-src-zoom' aria-label='Vừa bề ngang' onClick={() => setZoom(100)}>{full ? 'Vừa màn' : zoom + '%'}</button>
            <IconButton variant={nav} label='Phóng to' icon={<span aria-hidden='true'>+</span>} disabled={at >= ZOOMS.length - 1} onClick={() => setZoom(ZOOMS[at + 1])}/>
        </div>
    </div>;

    // Wide: the file name and the buttons share the top row (artboard preview-1280). Full screen: buttons under the page.
    return <div className={cx('v4-src', full && 'v4-src--full')} role={full ? 'dialog' : undefined} aria-modal={full ? true : undefined} aria-label='Bản gốc của file Word'>
        {head}
        {!full && bar}
        <div className='v4-src-view'>
            {ready
                ? <iframe key={hash} className='vt-src-pdf' src={pdf.url + hash} title='Bản gốc của file Word'/>
                : pdf.status === 'loading' || pdf.status === 'idle'
                    ? <div className='vt-src-empty' aria-live='polite'>
                        <Loading variant='inline'/>
                        <p>Đang dựng bản gốc từ file Word… thường vài giây đến vài chục giây; file nhiều đề có thể lâu hơn nhiều, thậm chí không dựng được. Đề đã đọc vẫn dùng bình thường.</p>
                    </div>
                    : <div className='vt-src-empty'>
                        <b>Không có bản gốc cho file này</b>
                        <p>Vẫn xem và sửa được đề đã đọc.</p>
                    </div>}
        </div>
        {full && <p className='v4-src-hint'>Chụm hai ngón hoặc bấm + để phóng to; xoay ngang điện thoại để đọc rộng hơn.</p>}
        {full && bar}
    </div>;
}
