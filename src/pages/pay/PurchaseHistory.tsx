import {Link} from 'react-router-dom';

import {Badge, EmptyState, ErrorState, MetaChips, PageTitle, buttonClass, icons, Loading} from '../../components/ui';
import {usePaymentHistory} from '../../queries/payment';
import type {Payment} from '../../types/payment';
import {errorText, formatDateTime, formatMoney} from '../../lib/format';
import {orderName, orderStatus, orderTurns} from './order';
import './pay.css';

/** Turns given free by Admin (SPT-174): shown in the list but never counted as a purchase. */
export const isGrant = (o: Pick<Payment, 'source'>) => o.source === 'admin_grant';

/** "Đã mua 3 gói · 25 lượt · Được tặng 8 lượt": PAID purchases only; turns from the checkout snapshot (OrderItem.turns). */
export function purchaseSummary(orders: Payment[]): {count: number; turns: number; unknown: boolean; granted: number} {
    const paid = orders.filter(o => o.status === 'PAID' && !isGrant(o));
    let turns = 0, unknown = false;
    for (const o of paid) {
        const t = orderTurns(o);
        if (t === null) unknown = true; else turns += t;
    }
    const granted = orders.filter(o => o.status === 'PAID' && isGrant(o)).reduce((n, o) => n + (orderTurns(o) ?? 0), 0);
    return {count: paid.length, turns, unknown, granted};
}

/**
 * "Lịch sử mua gói" (HS-LichSuMua). Route /billing (kept: the menu, the result page and old
 * links point there). Shows PENDING and FAILED too — a student who paid while the IPN is late
 * must SEE the order, or they think the money is lost.
 */
export default function PurchaseHistory() {
    const {data: orders, error, refetch, isFetching} = usePaymentHistory();
    const sum = orders ? purchaseSummary(orders) : null;

    if (!orders && !error) return <div className='vt-paper vt-pay'><Loading/></div>;

    return <div className='vt-paper vt-pay'>
        <Link to='/packages' className={buttonClass({variant: 'ghost'}) + ' vt-pay-back'}>
            <icons.IconBack size={16}/> Gói thi
        </Link>
        <div className='vt-pay-head-text'>
            <PageTitle>Lịch sử mua gói</PageTitle>
            {sum && (sum.count > 0 || sum.granted > 0) && <MetaChips items={[
                ...sum.count > 0 ? [`Đã mua ${sum.count} gói`, `${sum.turns} lượt${sum.unknown ? ' (chưa gồm đơn cũ)' : ''}`] : [],
                ...sum.granted > 0 ? [`Được tặng ${sum.granted} lượt`] : []]}/>}
        </div>

        {error
            ? <ErrorState title='Không tải được lịch sử' description={errorText(error, 'Kiểm tra mạng rồi thử lại.')}
                          onRetry={() => refetch()} retrying={isFetching}/>
            : !orders || !orders.length
                    ? <EmptyState title='Chưa mua gói nào' description='Mua gói để có lượt làm đề thi thử.'
                                  action={<Link to='/packages' className={buttonClass({variant: 'primary'})}>Xem gói thi</Link>}/>
                    : <>
                        <ul className='vt-pay-list' aria-label='Đơn mua gói'>
                            {orders.map(o => {
                                const st = isGrant(o) ? {tone: 'title' as const, label: 'Lượt tặng'} : orderStatus(o.status);
                                const t = orderTurns(o);
                                return <li key={o.invoice_number} className='vt-card vt-card--md vt-pay-order'>
                                    <div className='vt-pay-order-top'>
                                        <b>{orderName(o)}</b>
                                        <Badge tone={st.tone}>{st.label}</Badge>
                                    </div>
                                    <div className='vt-pay-order-mid vt-num'>
                                        <span className='vt-muted'>{formatDateTime(o.created_at)}</span>
                                        <b>{formatMoney(o.amount)}</b>
                                    </div>
                                    <div className='vt-pay-order-mid vt-num vt-pay-small vt-muted'>
                                        <span>Mã đơn {o.invoice_number}</span>
                                        {t !== null && <span>{o.status === 'PAID' ? '+' : ''}{t} lượt</span>}
                                    </div>
                                </li>;
                            })}
                        </ul>
                    </>}
    </div>;
}
