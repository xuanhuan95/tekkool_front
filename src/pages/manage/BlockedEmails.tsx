import {useState} from 'react';
import type {ReactNode} from 'react';
import {useSearchParams} from 'react-router-dom';

import {Button, Card, ConfirmDialog, ErrorState, Loading, Refreshable, Table, TextField, notify} from '../../components/ui';
import type {Column} from '../../components/ui';
import {useBlockedEmails, useUnblockEmail} from '../../queries/manage';
import type {BlockedEmail} from '../../queries/manage';
import {errorText, formatTimeDate, groupDigits} from '../../lib/format';
import {Pager, useDebounced} from './shared';

const LIMIT = 20;
const REASON: Record<string, string> = {otp_wrong_limit: 'Nhập sai mã 5 lần'};

/** Tab "Email bị chặn" of Admin › Học sinh (SPT-167): emails blocked after 5 wrong sign-up codes; only Admin can unblock. */
export default function BlockedEmails({head}: {head: ReactNode}) {
    const [params, setParams] = useSearchParams();
    const page = Math.max(1, Number(params.get('page')) || 1);
    const [q, setQ] = useState(params.get('q') || '');
    const query = useDebounced(q.trim());
    const {data, error, refetch, isFetching} = useBlockedEmails({q: query, page, limit: LIMIT});
    const unblock = useUnblockEmail();
    const [asking, setAsking] = useState<string | null>(null);

    const setPage = (p: number) => { const n = new URLSearchParams(params); n.set('page', String(p)); setParams(n, {replace: true}); };
    const done = () => {
        if (!asking) return;
        unblock.mutate(asking, {
            onSuccess: () => { notify.success('Đã mở chặn ' + asking); setAsking(null); },
            onError: e => { setAsking(null); notify.error('Không mở chặn được', errorText(e, 'Thử lại sau.')); },
        });
    };

    const columns: Column<BlockedEmail>[] = [
        {key: 'email', header: 'Email', emphasis: 'strong'},
        {key: 'at', header: 'Lúc chặn', emphasis: 'muted', render: r => <span className='vt-num' style={{whiteSpace: 'nowrap'}}>{formatTimeDate(r.blocked_at)}</span>},
        {key: 'reason', header: 'Lý do', render: r => REASON[r.reason] ?? r.reason},
        {key: 'actions', header: 'Thao tác', sticky: true, render: r =>
            <Button size='sm' style={{whiteSpace: 'nowrap'}} onClick={() => setAsking(r.email)}>Mở chặn</Button>},
    ];

    if (!data && !error) return <div className='vt-mg-page'><Loading/></div>;
    return <div className='vt-mg-page'>
        {head}
        <Card flush className='vt-table-card'>
            <div className='vt-table-toolbar'><div className='vt-mg-filters'>
                <TextField label='Tìm theo email' type='search' placeholder='Nhập email' value={q}
                           onChange={e => { setQ(e.target.value); if (params.get('page')) setPage(1); }}/>
            </div></div>
            {error && !data
                ? <div className='vt-table-state'><ErrorState title='Không tải được danh sách email bị chặn' description={errorText(error, 'Kiểm tra mạng rồi thử lại.')}
                              onRetry={() => refetch()} retrying={isFetching}/></div>
                : data!.items.length === 0
                    ? <div className='vt-table-empty'>{query ? 'Không có email bị chặn khớp tìm kiếm' : 'Không có email nào đang bị chặn đăng ký'}</div>
                    : <Refreshable><Table bare caption='Email bị chặn đăng ký' columns={columns} rows={data!.items} rowKey={r => r.email} minWidth={640}/></Refreshable>}
        </Card>
        {data && data.total > 0 && (data.total > LIMIT
            ? <Pager page={data.page} limit={data.limit} total={data.total} unit='email' onPage={setPage}/>
            : <div className='vt-mg-pager'><span className='vt-muted vt-num'>{groupDigits(data.total)} email đang bị chặn</span></div>)}
        <ConfirmDialog open={!!asking} loading={unblock.isPending} title='Mở chặn email này?'
                       message={<p><b style={{color: 'var(--vt-ink)', overflowWrap: 'anywhere'}}>{asking}</b> đăng ký lại được ngay. Hệ thống ghi lại người mở chặn và thời điểm mở.</p>}
                       confirmLabel='Mở chặn' onConfirm={done} onCancel={() => setAsking(null)}/>
    </div>;
}
