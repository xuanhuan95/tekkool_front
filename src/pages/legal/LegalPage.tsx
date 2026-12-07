import {Fragment, useEffect} from 'react';
import type {ReactNode} from 'react';
import {Link, useLocation} from 'react-router-dom';

import {buttonClass} from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import {IconClock, IconMail, IconPhone} from '../../components/ui/icons';
import {useAuthStore} from '../../stores/authStore';
import {useMediaQuery} from '../useMediaQuery';
import {PRIVACY, TERMS} from './content';
import type {LegalBlock, LegalDoc} from './content';
import {supportContact} from './supportContact';
import './legal.css';

export type LegalKey = 'terms' | 'privacy' | 'contact';
/** Đường dẫn các trang công khai; App.tsx dùng để cho xem cả khi chưa đăng nhập. */
export const LEGAL_PATHS = ['/terms', '/privacy', '/contact'];

const PAGES: Array<{key: LegalKey; full: string; short: string}> = [
    {key: 'terms', full: 'Điều khoản sử dụng', short: 'Điều khoản'},
    {key: 'privacy', full: 'Chính sách bảo mật', short: 'Bảo mật'},
    {key: 'contact', full: 'Liên hệ hỗ trợ', short: 'Liên hệ'},
];
const COMPANY = 'CÔNG TY TNHH VIET TEST PRO · MST 0111620062 · Số 70, ngõ 1, tổ dân phố Phú Minh, Phường Đông Ngạc, Thành phố Hà Nội';
const DOCS: Record<'terms' | 'privacy', LegalDoc> = {terms: TERMS, privacy: PRIVACY};

/** Thiếu email thì bỏ cả cụm "tới {email}" chứ không để lộ dấu {email} hay "undefined". */
function fill(text: string, email: string) {
    return email ? text.replace('{email}', email) : text.replace(/ tới \{email\}/, '').replace('{email}', '');
}

/** **đậm** và [chữ](/đường-dẫn) — đủ cho hai file nội dung. */
function Inline({text}: {text: string}) {
    const {email} = supportContact();
    const parts = fill(text, email).split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(\/[a-z]+\))/);
    return <>{parts.map((s, i) => {
        const b = /^\*\*(.+)\*\*$/.exec(s);
        if (b) return <b key={i}>{b[1]}</b>;
        const a = /^\[([^\]]+)\]\((\/[a-z]+)\)$/.exec(s);
        if (a) return <Link key={i} className='vt-link' to={a[2]}>{a[1]}</Link>;
        return <Fragment key={i}>{s}</Fragment>;
    })}</>;
}

function Block({b}: {b: LegalBlock}) {
    if ('p' in b) return <p><Inline text={b.p}/></p>;
    if ('sub' in b) return <p className='vt-legal-sub'><b>{b.sub}</b></p>;
    if ('ul' in b) return <ul className='vt-legal-list'>{b.ul.map((t, i) => <li key={i}><Inline text={t}/></li>)}</ul>;
    if ('ol' in b) return <ol className='vt-legal-list'>{b.ol.map((t, i) => <li key={i}><Inline text={t}/></li>)}</ol>;
    if ('table' in b) {
        const {head, rows} = b.table;
        return <div className='vt-legal-table'><table className='vt-legal-t'>
            <thead><tr>{head.map(h => <th key={h} scope='col'>{h}</th>)}</tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, k) => k === 0
                ? <th key={k} scope='row'>{c}</th>
                : <td key={k} data-label={head[k]}>{c}</td>)}</tr>)}</tbody>
        </table></div>;
    }
    return null; // h2 do DocBody tự gán id
}

/** Mỗi ô một dòng; thiếu giá trị (email, điện thoại) thì ẩn cả ô. */
function Tile({icon, label, value}: {icon: ReactNode; label: string; value: string}) {
    return value ? <div className='vt-contact-tile'>{icon}<small>{label}</small><span>{value}</span></div> : null;
}

function Contact() {
    const {email, phone} = supportContact();
    return <>
        <h2 id='s1' className='vt-legal-h2'>Cách liên hệ</h2>
        <div className='vt-contact-tiles'>
            <Tile icon={<IconMail size={22}/>} label='Email hỗ trợ' value={email}/>
            <Tile icon={<IconPhone size={22}/>} label='Điện thoại / Zalo' value={phone}/>
            <Tile icon={<IconClock size={22}/>} label='Giờ hỗ trợ' value='8:00–21:00, thứ Hai đến Chủ nhật'/>
        </div>
        <h2 id='s2' className='vt-legal-h2'>Để được hỗ trợ nhanh</h2>
        <ul className='vt-legal-list'>
            <li>Gửi từ <b>email bạn dùng để đăng ký</b> tài khoản.</li>
            <li>Hỏi về thanh toán: ghi kèm <b>mã đơn</b> (bắt đầu bằng "TK", xem trong Lịch sử mua gói) và ảnh chụp giao dịch.</li>
            <li>Báo lỗi đề: ghi tên đề, số câu và lỗi bạn thấy.</li>
            <li>Viettestpro <b>không bao giờ</b> hỏi mật khẩu của bạn.</li>
        </ul>
    </>;
}

/** Trang thông tin công khai: xem được cả khi chưa đăng nhập (App.tsx) lẫn khi đã đăng nhập. */
export default function LegalPage({page}: {page: LegalKey}) {
    const {hash} = useLocation();
    const wide = useMediaQuery('(min-width: 768px)');
    const doc = page === 'contact' ? null : DOCS[page];
    const toc = doc ? doc.blocks.flatMap(b => ('h2' in b ? [b.h2] : [])) : [];
    // Vào trang bằng link thì cuộn lên đầu; có #mục thì cuộn tới mục đó sau khi nội dung đã render
    // (mở thẳng hoặc F5 thì trình duyệt nhảy lúc chưa có nội dung nên không tự tới được).
    useEffect(() => {
        const el = hash ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
        if (el) el.scrollIntoView(); else if (!hash) window.scrollTo(0, 0);
    }, [page, hash]);

    const pages = <nav className='vt-legal-pages' aria-label='Trang thông tin'>
        {PAGES.map(p => <Link key={p.key} to={'/' + p.key} aria-current={p.key === page ? 'page' : undefined}>{p.short}</Link>)}
    </nav>;
    const loggedIn = useAuthStore(s => !!s.user && s.user.group !== 'visitor');
    let n = 0;
    return <div className='vt-paper vt-legal'>
        <header className='vt-legal-top'>
            <Link className='vt-legal-logo' to='/'>viettestpro</Link>
            {wide && pages}
            <Link className={buttonClass({variant: 'secondary'})} to='/'>{loggedIn ? 'Trang chủ' : 'Đăng nhập'}</Link>
        </header>
        {!wide && pages}
        <main className={'vt-legal-body' + (doc ? '' : ' vt-legal-body--one')}>
            {doc && <nav className='vt-legal-toc' aria-label='Mục lục'>
                <b>Mục lục</b>
                {toc.map((h, i) => {
                    const on = hash ? hash === '#s' + (i + 1) : wide && i === 0;
                    return <a key={i} href={'#s' + (i + 1)} className={on ? 'on' : undefined}>{h}</a>;
                })}
            </nav>}
            <Card as='article' className='vt-legal-art'>
                <h1>{doc ? doc.title : 'Liên hệ hỗ trợ'}</h1>
                {doc?.updated && <p className='vt-legal-updated'>{doc.updated}</p>}
                {doc ? doc.blocks.map((b, i) => 'h2' in b
                    ? <h2 key={i} id={'s' + (++n)} className='vt-legal-h2'>{b.h2}</h2>
                    : <Block key={i} b={b}/>) : <Contact/>}
            </Card>
        </main>
        <footer className='vt-legal-foot'>
            <span>{COMPANY}</span>
            <nav aria-label='Thông tin pháp lý'>{PAGES.map(p => <Link key={p.key} to={'/' + p.key}>{p.full}</Link>)}</nav>
        </footer>
    </div>;
}
