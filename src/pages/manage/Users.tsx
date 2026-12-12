import {useState} from 'react';
import type {ReactNode} from 'react';
import {useSearchParams} from 'react-router-dom';

import {Avatar, Button, Card, ErrorState, IconButton, MetaChips, PageTitle, Select, Table, Tabs, TextField, icons, Loading, Refreshable, notify} from '../../components/ui';
import type {Column} from '../../components/ui';
import {useBlockedEmails, useGrantTurnsBulk, useUsers} from '../../queries/manage';
import type {AdminUser} from '../../queries/manage';
import {errorText, formatDate, groupDigits} from '../../lib/format';
import {AccountBadge, Pager, useDebounced} from './shared';
import BlockedEmails from './BlockedEmails';
import AddStudentsDialog from './AddStudentsDialog';
import GrantTurnsDialog from './GrantTurnsDialog';
import type {GrantResult} from './GrantTurnsDialog';

const LIMIT = 20;
/** Students per bulk grant (the BE refuses more, too). */
export const MAX_BULK = 100;

/**
 * "Học sinh" (AD-NguoiDung, SPT-77). Students only: no role column, no teacher filter. Lock / unlock and reset
 * password moved to the detail screen (/manage/users/:id). Route /manage/users?q=&status=&page=. API admin_users/list?group=student.
 */
export default function Users() {
    const [params, setParams] = useSearchParams();
    const blocked = params.get('tab') === 'blocked';
    // "Email bị chặn (N)": one cheap request for the count, shared by both tabs through the query cache
    const count = useBlockedEmails({limit: 1}).data?.total;
    const [adding, setAdding] = useState(false);   // "Thêm học sinh" dialog (SPT-183)
    const tabs = (meta?: ReactNode) => <div className='vt-mg-head'>
        <div>
            <PageTitle>Học sinh</PageTitle>
            {meta}
        </div>
        <div className='vt-mg-actions vt-mg-actions--wide'>
            <Tabs aria-label='Học sinh hoặc email bị chặn' idPrefix='us' value={blocked ? 'blocked' : 'students'}
                  items={[{value: 'students', label: 'Học sinh'}, {value: 'blocked', label: count === undefined ? 'Email bị chặn' : `Email bị chặn (${groupDigits(count)})`}]}
                  onChange={v => setParams(v === 'blocked' ? {tab: 'blocked'} : {}, {replace: true})}/>
            {!blocked && <Button variant='primary' aria-haspopup='dialog' onClick={() => setAdding(true)}>+ Thêm học sinh</Button>}
        </div>
    </div>;
    if (blocked) return <BlockedEmails head={tabs()}/>;
    return <>
        <Students tabs={tabs}/>
        {adding && <AddStudentsDialog onClose={() => setAdding(false)}/>}
    </>;
}

function Students({tabs}: {tabs: (meta?: ReactNode) => ReactNode}) {
    const [params, setParams] = useSearchParams();
    const status = params.get('status') || '';
    const page = Math.max(1, Number(params.get('page')) || 1);
    const [q, setQ] = useState(params.get('q') || '');
    const query = useDebounced(q.trim());
    const {data, error, refetch, isFetching} = useUsers({group: 'student', status, q: query, page, limit: LIMIT});

    // Picked students by id (→ email, for the dialog), kept across pages and search terms.
    const [picked, setPicked] = useState<Map<string, string>>(new Map());
    const [granting, setGranting] = useState(false);
    const [result, setResult] = useState<GrantResult | null>(null);
    const bulk = useGrantTurnsBulk();
    const toggle = (rows: AdminUser[], on: boolean) => setPicked(prev => {
        const next = new Map(prev);
        for (const r of rows) { if (on) next.set(r.id, r.email); else next.delete(r.id); }
        return next;
    });
    const rows = data?.items ?? [];
    const pickedHere = rows.filter(r => picked.has(r.id)).length;
    const allHere = rows.length > 0 && pickedHere === rows.length;
    const over = picked.size - MAX_BULK;
    const closeGrant = () => { setGranting(false); setResult(null); };

    const set = (patch: Record<string, string | null>) => {
        const next = new URLSearchParams(params);
        for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); }
        setParams(next, {replace: true});
    };

    const columns: Column<AdminUser>[] = [
        {key: 'pick', width: 52, header: <label className='vt-bk-check'>
            <input type='checkbox' aria-label='Chọn tất cả học sinh đang hiện' checked={allHere} disabled={!rows.length}
                   ref={el => { if (el) el.indeterminate = pickedHere > 0 && !allHere; }}
                   onChange={() => toggle(rows, !allHere)}/></label>,
         render: u => <label className='vt-bk-check'>
            <input type='checkbox' aria-label={'Chọn ' + u.name} checked={picked.has(u.id)} onChange={e => toggle([u], e.target.checked)}/></label>},
        {key: 'name', header: 'Họ tên', emphasis: 'strong', render: u =>
            <span className='vt-mg-person'><Avatar name={u.name} size={36}/>{u.name}</span>},
        {key: 'email', header: 'Email', emphasis: 'muted'},
        {key: 'turns', header: 'Lượt còn', align: 'right', render: u => <span className='vt-num'>{u.turns_remaining ?? '—'}</span>},
        {key: 'created', header: 'Ngày tham gia', emphasis: 'muted', render: u => <span className='vt-num'>{formatDate(u.created_at)}</span>},
        {key: 'status', header: 'Trạng thái', render: u => <AccountBadge status={u.status} pending={u.invite_pending}/>},
        {key: 'actions', header: 'Thao tác', sticky: true, render: u =>
            <IconButton to={'/manage/users/' + u.id} tipEnd label={'Xem chi tiết ' + u.name} icon={<icons.IconArrowRight/>}/>},
    ];

    if (!data && !error) return <div className='vt-mg-page'><Loading/></div>; // lần đầu: cả vùng nội dung là khối tải

    const total = data?.counts?.student ?? data?.total;
    return <div className='vt-mg-page'>
        {tabs(total !== undefined ? <MetaChips className='vt-num' items={[`Tổng ${groupDigits(total)} học sinh`]}/> : null)}
        <Card flush className='vt-table-card'>
            <div className='vt-table-toolbar'><div className='vt-mg-filters'>
                <TextField label='Tìm kiếm' type='search' placeholder='Họ tên hoặc email' value={q}
                           onChange={e => { setQ(e.target.value); set({page: null}); }}/>
                <Select label='Trạng thái' value={status} placeholder='Tất cả' onChange={e => set({status: e.target.value, page: null})}
                        options={[{value: 'active', label: 'Hoạt động'}, {value: 'locked', label: 'Đã khoá'},
                            {value: 'never_logged_in', label: 'Chưa đăng nhập'}]}/>
            </div></div>
            {picked.size > 0 && <div className='vt-table-toolbar vt-mg-row vt-mg-bulk'>
                <span aria-live='polite'>Đã chọn <b>{picked.size}</b> học sinh</span>
                <Button variant='primary' size='sm' aria-haspopup='dialog' aria-disabled={over > 0} aria-describedby={over > 0 ? 'bulk-over' : undefined}
                        onClick={() => { if (over > 0) return; bulk.reset(); setGranting(true); }}>Tặng lượt</Button>
                <Button size='sm' onClick={() => setPicked(new Map())}>Bỏ chọn</Button>
                {over > 0 && <span id='bulk-over' className='vt-field-error' style={{flexBasis: '100%'}}>
                    Mỗi lần tặng tối đa {MAX_BULK} học sinh. Bỏ chọn bớt {over} học sinh để tặng.</span>}
            </div>}
            {error && !data
                ? <div className='vt-table-state'><ErrorState title='Không tải được danh sách học sinh' description={errorText(error, 'Kiểm tra mạng rồi thử lại.')}
                              onRetry={() => refetch()} retrying={isFetching}/></div>
                : <Refreshable><Table bare caption='Danh sách học sinh' columns={columns} rows={data!.items} rowKey={u => u.id} minWidth={760}
                             empty='Không có học sinh khớp bộ lọc'/></Refreshable>}
        </Card>
        {granting && <GrantTurnsDialog title={`Tặng lượt cho ${picked.size} học sinh`} turnsLabel='Số lượt mỗi học sinh' submitLabel={`Tặng cho ${picked.size} học sinh`}
            total={picked.size} sending={bulk.isPending} result={result} onClose={closeGrant}
            error={bulk.error ? errorText(bulk.error, 'Không tặng được. Thử lại sau.') : null}
            intro={(() => {
                const emails = [...picked.values()], n = emails.length, few = emails.slice(0, 3);
                return <>Gồm {few.map((e, i) => <span key={e}>{i > 0 && ', '}<b>{e}</b></span>)}{n > 3 && <> và {n - 3} học sinh khác</>}. Mỗi học sinh nhận cùng số lượt.</>;
            })()}
            onSubmit={v => {
                const ids = [...picked.keys()];
                bulk.mutate({userIds: ids, ...v}, {onSuccess: r => {
                    setPicked(new Map());
                    const ok = r.granted.length;
                    if (!r.failed.length) {
                        closeGrant();
                        notify.success(`Đã tặng ${v.turns} lượt cho ${ok}/${ids.length} học sinh`, `Tổng ${v.turns * ok} lượt · ${v.note}`);
                    } else setResult({turns: v.turns, granted: ok, total: ids.length, failed: r.failed});
                }});
            }}/>}
        {data && <Pager page={data.page} limit={data.limit} total={data.total} unit='học sinh' onPage={p => set({page: String(p)})}/>}
    </div>;
}
