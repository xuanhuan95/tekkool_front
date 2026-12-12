import {useRef, useState} from 'react';
import {Link, useParams} from 'react-router-dom';

import {Avatar, Badge, Button, Card, ErrorState, PageTitle, buttonClass, Loading, notify} from '../../components/ui';
import {useGrants, useGrantTurns, useResendInvite, useUserDetail} from '../../queries/manage';
import {errorText, formatDate, formatDateTime, formatMoney} from '../../lib/format';
import {orderName, orderStatus} from '../pay/order';
import {AccountBadge, useAccountActions} from './shared';
import GrantTurnsDialog from './GrantTurnsDialog';

/**
 * "Chi tiết học sinh" (AD-HocSinhChiTiet, SPT-77). Route /manage/users/:id. Lock / unlock + reset password live here.
 * ponytail: the design's title chip ("Học sinh chăm") and star count are not in `admin_users/detail` — not shown until BE sends them.
 */
export default function StudentDetail() {
    const {id = ''} = useParams();
    const {data: u, error, refetch, isFetching} = useUserDetail(id);
    const {askLock, askReset, dialogs} = useAccountActions();
    const grants = useGrants(id);
    const grant = useGrantTurns();
    const resend = useResendInvite();
    const sending = useRef(false);
    const [granting, setGranting] = useState(false);
    const grantedTotal = (grants.data || []).reduce((n, g) => n + g.turns, 0);

    if (!u && !error) return <div className='vt-mg-page'><Loading/></div>; // lần đầu: cả vùng nội dung là khối tải

    return <div className='vt-mg-page'>
        <Link to='/manage/users' className={buttonClass({variant: 'ghost'}) + ' vt-mg-back'}>← Học sinh</Link>
        <PageTitle>Chi tiết học sinh</PageTitle>
        {error && !u
            ? <ErrorState title='Không tải được học sinh' description={errorText(error, 'Thử lại sau.')} onRetry={() => refetch()} retrying={isFetching}/>
            : !u ? <Loading/>
            : <Card as='aside' aria-label='Chi tiết học sinh' className='vt-mg-stack vt-mg-detail'>
                <div className='vt-mg-person'>
                    <Avatar name={u.name} size={40}/>
                    <div>
                        <div className='vt-mg-section-title'>{u.name}</div>
                        <AccountBadge status={u.status} pending={u.invite_pending}/>
                    </div>
                </div>
                <dl className='vt-mg-dl'>
                    <dt>Email</dt><dd>{u.email}</dd>
                    <dt>Tham gia</dt><dd className='vt-num'>{formatDate(u.created_at)}</dd>
                    <dt>Đăng nhập</dt><dd className='vt-num'>{u.last_login_at ? formatDateTime(u.last_login_at) : 'Chưa đăng nhập'}</dd>
                    {u.invite_pending && <><dt>Mail mời</dt><dd className='vt-num'>Đã gửi {formatDateTime(u.invite_sent_at)}, hết hạn {formatDate(u.invite_expires_at)}</dd></>}
                    <dt>Bài đã làm</dt><dd>{u.submissions.count} bài · {u.submissions.exams} đề</dd>
                </dl>

                <div className='vt-mg-row'>
                    <span className='vt-mg-section-title'>Lượt thi</span>
                    {u.role === 'student' && <Button size='sm' aria-haspopup='dialog' onClick={() => { grant.reset(); setGranting(true); }}>Tặng lượt</Button>}
                </div>
                <div className='vt-mg-stats' style={{gridTemplateColumns: 'repeat(3, minmax(0, 1fr))'}}>
                    <span className='vt-mg-stat'><span className='vt-mg-stat-value vt-num'>{u.turns.bought}</span><span className='vt-mg-stat-sub'>đã nhận</span></span>
                    <span className='vt-mg-stat'><span className='vt-mg-stat-value vt-num'>{u.turns.used}</span><span className='vt-mg-stat-sub'>đã dùng</span></span>
                    <span className='vt-mg-stat'><span className='vt-mg-stat-value vt-num'>{u.turns.remaining}</span><span className='vt-mg-stat-sub'>còn lại</span></span>
                </div>
                <span className='vt-muted vt-mg-small'>Lượt không hết hạn{grantedTotal > 0 && ` · ${grantedTotal} lượt được tặng`}.</span>

                <span className='vt-mg-section-title'>Lượt đã tặng</span>
                {grants.error && !grants.data
                    ? <ErrorState title='Không tải được lượt đã tặng' description={errorText(grants.error, 'Thử lại sau.')}
                                  onRetry={() => grants.refetch()} retrying={grants.isFetching}/>
                    : !grants.data ? <Loading variant='inline'/>
                    : !grants.data.length ? <span className='vt-muted'>Chưa tặng lượt nào.</span>
                    : <ul aria-label='Lượt đã tặng' style={{listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 10}}>
                        {grants.data.map(g => <li key={g.invoice_number} className='vt-mg-row'>
                            <span>{g.note}<small className='vt-num'>{formatDateTime(g.date)}</small></span>
                            <b className='vt-num'>+{g.turns} lượt</b>
                        </li>)}
                    </ul>}

                <span className='vt-mg-section-title'>Đơn gần đây</span>
                <span className='vt-muted vt-mg-small vt-num'>{u.order_counts.paid} thành công · {u.order_counts.pending} đang xử lý · {u.order_counts.failed} thất bại · {u.order_counts.cancelled ?? 0} đã huỷ</span>
                {!u.orders.length ? <span className='vt-muted'>Chưa có đơn nào.</span>
                    : u.orders.slice(0, 5).map(o => {
                        const st = orderStatus(o.status);
                        return <div key={o.invoice_number} className='vt-mg-row'>
                            <span>{orderName(o)} · {formatMoney(o.amount)}<small className='vt-num'>{o.invoice_number} · {formatDate(o.created_at)}</small></span>
                            <Badge tone={st.tone}>{st.label}</Badge>
                        </div>;
                    })}
                <Link to={'/manage/transactions?q=' + encodeURIComponent(u.email)} className={buttonClass({variant: 'ghost'})}>Xem trong Giao dịch</Link>

                <hr className='vt-mg-sep'/>
                {u.manageable
                    ? <>
                        <div className='vt-mg-actions'>
                            {u.invite_pending
                                // Admin never sets a password for this student (SPT-183): he sends a fresh invite link instead.
                                ? <Button loading={resend.isPending} loadingText='Đang gửi…' onClick={() => {
                                    if (sending.current) return;   // a second click in the same tick comes before `isPending` re-renders
                                    sending.current = true;
                                    resend.mutate(u.id, {
                                        onSuccess: r => r.mail_sent ? notify.success('Đã gửi lại mail mời', `Link mới dùng được đến ${formatDate(r.invite_expires_at)}.`)
                                            : notify.error('Chưa gửi được mail', 'Thử lại sau.'),
                                        onError: () => notify.error('Chưa gửi được mail', 'Thử lại sau.'),
                                        onSettled: () => { sending.current = false; },
                                    });
                                }}>Gửi lại mail mời</Button>
                                : <Button onClick={() => askReset(u)}>Đặt lại mật khẩu</Button>}
                            <Button variant={u.locked ? 'secondary' : 'danger'} onClick={() => askLock(u)}>
                                {u.locked ? 'Mở khoá tài khoản' : 'Khoá tài khoản'}</Button>
                        </div>
                        {u.invite_pending && <span className='vt-muted vt-mg-small'>Gửi lại: link cũ hết hiệu lực, link mới dùng được 7 ngày.</span>}
                        <span className='vt-muted vt-mg-small'>Khoá: học sinh không đăng nhập được, lượt còn lại được giữ nguyên.</span>
                    </>
                    : <span className='vt-muted vt-mg-small'>Tài khoản Admin chỉ xem, không khoá hay đặt lại mật khẩu ở đây.</span>}
            </Card>}
        {dialogs}
        {granting && u && <GrantTurnsDialog title='Tặng lượt' sending={grant.isPending}
            intro={<>Tặng cho <b>{u.email}</b> · đang còn {u.turns.remaining} lượt.</>}
            error={grant.error ? errorText(grant.error, 'Không tặng được. Thử lại sau.') : null}
            onClose={() => setGranting(false)}
            onSubmit={v => grant.mutate({userId: u.id, ...v}, {
                onSuccess: r => {
                    setGranting(false);
                    notify.success(`Đã tặng ${r.turns} lượt cho ${u.email}`, `Còn lại ${r.remaining} lượt.`);
                },
            })}/>}
    </div>;
}
