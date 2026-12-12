import type {ReactNode} from 'react';
import {Link} from 'react-router-dom';

import Card from '../../components/ui/Card';
import './auth.css';

/** Shared frame of HS-DangNhap / HS-DangKy: big hand-drawn logo + wave, white card, footer link row. */
export default function AuthFrame({tagline, title, lead, footer, children, step, stepLabel, wide, noLegal}: {
    tagline?: string; title: ReactNode; footer?: ReactNode; children: ReactNode;
    /** Muted line under the title (SPT-183: "Cho tài khoản …"). */
    lead?: ReactNode;
    /** Sign-up progress "Bước n/3" above the title (SPT-135, 3 steps since SPT-167). */
    step?: 1 | 2 | 3;
    /** Text-only kicker (no progress bar), e.g. "Tạo tài khoản bằng Google" (SPT-166). */
    stepLabel?: string;
    /** Wider column for the subject picker (SPT-135). */
    wide?: boolean;
    /** Hide the Terms / Privacy / Contact row (set-password artboard has none). */
    noLegal?: boolean;
}) {
    return <div className={'vt-paper vt-auth' + (noLegal ? ' vt-auth--invite' : '')}>
        <div className={'vt-auth-col' + (wide ? ' wide' : '')}>
            <div className='vt-auth-brand'>
                <span className='vt-auth-logo'>viettestpro</span>
                <svg width='220' height='8' viewBox='0 0 220 8' aria-hidden='true' focusable='false'>
                    <path d='M1 4 C 22 2, 44 6, 70 4 S 112 2, 140 5 S 182 6, 204 3 S 214 4, 219 4' fill='none'
                          stroke='currentColor' strokeWidth='1.8' strokeLinecap='round'/>
                </svg>
                {tagline && <span className='vt-auth-tagline'>{tagline}</span>}
            </div>
            <Card as='section' className='vt-auth-card' aria-labelledby='vt-auth-title'>
                <div className='vt-auth-head'>
                    {stepLabel && <span className='rg-step'><span>{stepLabel}</span></span>}
                    {step && <span className='rg-step'><span>Bước {step}/3</span><i><b style={{width: Math.round(step * 100 / 3) + '%'}}/></i></span>}
                    <h1 id='vt-auth-title' className='vt-auth-title'>{title}</h1>
                    {lead && <p className='vt-muted vt-auth-lead'>{lead}</p>}
                </div>
                {children}
            </Card>
            {footer && <div className='vt-auth-footer'>{footer}</div>}
            {!noLegal && <nav className='vt-auth-legal' aria-label='Thông tin pháp lý'>
                <Link to='/terms'>Điều khoản sử dụng</Link><span aria-hidden='true'>·</span>
                <Link to='/privacy'>Chính sách bảo mật</Link><span aria-hidden='true'>·</span>
                <Link to='/contact'>Liên hệ</Link>
            </nav>}
        </div>
    </div>;
}
