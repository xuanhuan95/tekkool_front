import {useId, useState} from 'react';
import type {FormEvent} from 'react';

import {Badge, IconButton, Button, ConfirmDialog, EmptyState, ErrorState, Modal, PageTitle, SegmentedControl, Switch, Table, TextArea, TextField, buttonClass, icons, notify, Loading} from '../../components/ui';
import type {Column} from '../../components/ui';
import {useAdminPackages, usePackageMutations} from '../../queries/manage';
import type {PackageInput} from '../../queries/manage';
import type {Package} from '../../types/payment';
import PackageCard from '../pay/PackageCard';
import {errorText, formatMoney, groupDigits} from '../../lib/format';

// Same limits as apis/package.py.
export const MAX_TURNS = 1000;
export const MAX_PRICE = 100000000;
export const MAX_NAME = 100;
export const MAX_DESC = 1000;

export type PackageDraft = {name: string; turns: string; price: string; description: string; order: string;
    status: PackageStatus; featured: boolean};

/** Admin's 3-way choice. Stored as two flags: sale = active, coming-soon = active + coming_soon, hidden = neither. */
export type PackageStatus = 'sale' | 'soon' | 'hidden';

export const statusOf = (p: Pick<Package, 'active' | 'coming_soon'>): PackageStatus =>
    p.active === false ? 'hidden' : p.coming_soon ? 'soon' : 'sale';

const STATUS_ITEMS: {value: PackageStatus; label: string}[] = [
    {value: 'sale', label: 'Đang bán'}, {value: 'soon', label: 'Chưa mở bán'}, {value: 'hidden', label: 'Ẩn'}];
const STATUS_HINT: Record<PackageStatus, string> = {
    sale: 'Học sinh thấy và mua được.', soon: 'Học sinh thấy gói, chưa mua được.', hidden: 'Học sinh không thấy gói.'};

/** "99.000" / "99000đ" -> 99000; anything without digits -> NaN. */
export function parseMoney(s: string): number {
    const digits = (s || '').replace(/[^\d]/g, '');
    return digits ? Number(digits) : NaN;
}

export function draftOf(p?: Package): PackageDraft {
    return p
        ? {name: p.name, turns: String(p.turns), price: groupDigits(p.price), description: p.description || '',
            order: String(p.order ?? 0), status: statusOf(p), featured: !!p.featured}
        : {name: '', turns: '', price: '', description: '', order: '', status: 'sale', featured: false};
}

/** Field errors (Vietnamese, same rules as the BE) — empty object = valid. */
export function validatePackage(d: PackageDraft): Partial<Record<keyof PackageDraft, string>> {
    const e: Partial<Record<keyof PackageDraft, string>> = {};
    const name = d.name.trim();
    if (!name || name.length > MAX_NAME) e.name = `Tên gói không được trống, tối đa ${MAX_NAME} ký tự`;
    const turns = Number(d.turns);
    if (!/^\d+$/.test(d.turns.trim()) || turns < 1 || turns > MAX_TURNS) e.turns = `Số lượt từ 1 đến ${groupDigits(MAX_TURNS)}`;
    const price = parseMoney(d.price);
    if (isNaN(price) || price > MAX_PRICE) e.price = `Giá từ 0 đến ${groupDigits(MAX_PRICE)}đ`;
    if (d.description.trim().length > MAX_DESC) e.description = `Mô tả tối đa ${MAX_DESC} ký tự`;
    if (d.order.trim() && !/^\d+$/.test(d.order.trim())) e.order = 'Thứ tự là số không âm';
    return e;
}

export function toInput(d: PackageDraft): PackageInput {
    const out: PackageInput = {name: d.name.trim(), turns: Number(d.turns), price: parseMoney(d.price),
        description: d.description.trim(), active: d.status !== 'hidden', coming_soon: d.status === 'soon', featured: d.featured};
    if (d.order.trim()) out.order = Number(d.order);
    return out;
}

/** ids with item i moved one step up (-1) or down (+1); unchanged at the edges. */
export function moveId(ids: string[], i: number, dir: -1 | 1): string[] {
    const j = i + dir;
    if (j < 0 || j >= ids.length) return ids;
    const out = ids.slice();
    [out[i], out[j]] = [out[j], out[i]];
    return out;
}

function statusBadge(p: Package) {
    const s = statusOf(p);
    return s === 'sale' ? <Badge tone='ok'>Đang bán</Badge>
        : s === 'soon' ? <Badge tone='sun-strong'>Chưa mở bán</Badge> : <Badge tone='draft'>Ẩn</Badge>;
}

/** Sửa gói / Gói mới: one modal (760px; a bottom sheet with a sticky footer on phones) — artboard APP-admin-packages-edit-*. */
function PackageForm({pkg, onDone}: {pkg: Package | null; onDone: () => void}) {
    const {create, update} = usePackageMutations();
    const formId = useId();
    const [d, setD] = useState<PackageDraft>(() => draftOf(pkg || undefined));
    const [tried, setTried] = useState(false);
    const [serverError, setServerError] = useState<string | null>(null);
    const errs = validatePackage(d);
    const saving = create.isPending || update.isPending;
    const show = (k: keyof PackageDraft) => (tried ? errs[k] : undefined);

    const submit = (e?: FormEvent) => {
        e?.preventDefault();
        setTried(true);
        setServerError(null);
        if (Object.keys(errs).length || saving) return;
        const body = toInput(d);
        const opts = {
            onSuccess: () => { notify.success(pkg ? 'Đã lưu gói' : 'Đã tạo gói', body.name); onDone(); },
            onError: (err: unknown) => setServerError(errorText(err, 'Không lưu được gói')),
        };
        if (pkg) update.mutate({pkgId: pkg.id, body}, opts); else create.mutate(body, opts);
    };

    const price = parseMoney(d.price);
    const preview = {name: d.name || 'Tên gói', turns: Number(d.turns) || 0, price: isNaN(price) ? 0 : price,
        description: d.description, featured: d.featured, coming_soon: d.status === 'soon'};

    return <Modal open size='lg' mobileSheet showClose className='pk-modal' title={pkg ? 'Sửa gói' : 'Gói mới'}
                  onClose={saving ? undefined : onDone}
                  footer={<>
                      <Button onClick={onDone} disabled={saving}>Huỷ</Button>
                      <Button type='submit' form={formId} variant='primary' loading={saving} loadingText='Đang lưu…'>{pkg ? 'Lưu thay đổi' : 'Tạo gói'}</Button>
                  </>}>
        <div className='pk-mbody'>
            <form id={formId} className='pk-mform' onSubmit={submit} noValidate>
                <TextField className='pk-span' label='Tên gói' value={d.name} error={show('name')} maxLength={MAX_NAME}
                           onChange={e => setD({...d, name: e.target.value})}/>
                <TextField label='Số lượt' type='number' min={1} max={MAX_TURNS} inputMode='numeric' value={d.turns} error={show('turns')}
                           onChange={e => setD({...d, turns: e.target.value})}/>
                <TextField label='Giá (đ)' inputMode='numeric' value={d.price} error={show('price')}
                           hint={price === 0 ? 'Giá 0đ: học sinh không thanh toán được gói này.' : undefined}
                           onChange={e => setD({...d, price: e.target.value})}
                           onBlur={() => { const v = parseMoney(d.price); if (!isNaN(v)) setD(x => ({...x, price: groupDigits(v)})); }}/>
                <TextArea className='pk-span' label='Mô tả' rows={2} value={d.description} error={show('description')}
                          onChange={e => setD({...d, description: e.target.value})}/>
                <div className='vt-field pk-span'>
                    <span className='vt-field-label'>Trạng thái</span>
                    <SegmentedControl block className='pk-status' aria-label='Trạng thái' items={STATUS_ITEMS} value={d.status}
                                      onChange={status => setD({...d, status})}/>
                    <span className='vt-field-hint'>{STATUS_HINT[d.status]}</span>
                </div>
                <TextField label='Thứ tự' type='number' min={0} inputMode='numeric' value={d.order} error={show('order')}
                           hint='Nhỏ hiển thị trước trên trang “Gói thi” của học sinh.'
                           onChange={e => setD({...d, order: e.target.value})}/>
                <div className='pk-msw'>
                    <Switch checked={d.featured} onChange={v => setD({...d, featured: v})} label='Gắn nhãn “Phổ biến”'/>
                </div>
                <p className='vt-muted vt-mg-small pk-span'>Lượt không hết hạn. Sửa số lượt/giá không đổi đơn đã mua.</p>
                {serverError && <p role='alert' className='vt-mg-err pk-span'>{serverError}</p>}
            </form>
            <aside className='pk-mprev' aria-label='Xem trước'>
                <span className='vt-mg-preview-label'>Xem trước — học sinh sẽ thấy</span>
                <PackageCard pkg={preview}
                             primary={d.featured}
                             action={<span className={buttonClass({variant: d.featured ? 'primary' : 'secondary', block: true})} aria-hidden='true'>Chọn gói</span>}/>
            </aside>
        </div>
    </Modal>;
}

/** "Quản lý gói" (AD-Goi). Route /manage/packages. Admin only on the BE (package/create|update|reorder|remove). */
export default function AdminPackages() {
    const {data, error, refetch, isFetching} = useAdminPackages();
    const {reorder} = usePackageMutations();
    const {remove} = usePackageMutations();
    const [editing, setEditing] = useState<Package | 'new' | null>(null);
    const [deleting, setDeleting] = useState<Package | null>(null);
    const list = data || [];
    const ids = list.map(p => p.id);

    const move = (i: number, dir: -1 | 1) => reorder.mutate(moveId(ids, i, dir), {
        onError: e => notify.error('Không sắp xếp được', errorText(e, 'Thử lại sau.')),
    });

    const columns: Column<Package>[] = [
        {key: 'name', header: 'Tên gói', emphasis: 'strong', render: p => <>
            <span className='vt-mg-person'>{p.name}{p.featured && <Badge tone='popular'>Phổ biến</Badge>}</span>
            <span className='pk-st-m'>{statusBadge(p)}</span></>},
        {key: 'turns', header: 'Số lượt', align: 'right', render: p => <span className='vt-num'>{p.turns}</span>},
        {key: 'price', header: 'Giá', align: 'right', render: p => <span className='vt-num'>{formatMoney(p.price)}</span>},
        {key: 'order', header: 'Thứ tự', render: (p, i) => <span className='vt-mg-order'>
            <span className='vt-num' style={{minWidth: 20}}>{p.order}</span>
            <IconButton variant='outline' label={'Đưa ' + p.name + ' lên'} icon={<icons.IconArrowUp/>} disabled={i === 0 || reorder.isPending}
                        onClick={() => move(i, -1)}/>
            <IconButton variant='outline' label={'Đưa ' + p.name + ' xuống'} icon={<icons.IconArrowDown size={18}/>} disabled={i === list.length - 1 || reorder.isPending}
                        onClick={() => move(i, 1)}/>
        </span>},
        {key: 'active', header: 'Trạng thái', className: 'pk-col-st', render: statusBadge},
        {key: 'sold', header: <span title='Số đơn thanh toán thành công'>Đã bán</span>, align: 'right', render: p => <span className='vt-num'>{groupDigits(p.sold || 0)}</span>},
        {key: 'actions', header: 'Thao tác', sticky: true, render: (p, i) => <span className='pk-acts'>
            <IconButton variant='outline' tipEnd tipBelow={i === 0 && list.length > 1} label='Sửa gói' aria-label={'Sửa gói ' + p.name} icon={<icons.IconEdit size={18}/>}
                        onClick={() => setEditing(p)}/>
            <IconButton variant='outline' tipEnd tipBelow={i === 0 && list.length > 1} label='Xoá gói' aria-label={'Xoá gói ' + p.name} icon={<icons.IconTrash/>}
                        className='vt-iconbtn--danger' onClick={() => setDeleting(p)}/>
        </span>},
    ];

    const doRemove = () => deleting && remove.mutate(deleting.id, {
        onSuccess: () => { notify.success('Đã xoá gói', deleting.name); setDeleting(null); },
        onError: err => { setDeleting(null); notify.error('Không xoá được gói', errorText(err, 'Thử lại sau.')); },
    });

    if (!data && !error) return <div className='vt-mg-page'><Loading/></div>; // lần đầu: cả vùng nội dung là khối tải

    const main = <>
        {error && !data
            ? <ErrorState title='Không tải được danh sách gói' description={errorText(error, 'Kiểm tra mạng rồi thử lại.')}
                          onRetry={() => refetch()} retrying={isFetching}/>
            : !data
                ? <Loading/>
                : !list.length
                    ? <EmptyState title='Chưa có gói nào' description='Tạo gói đầu tiên để học sinh mua lượt.'
                                  action={<Button variant='primary' onClick={() => setEditing('new')}>+ Gói mới</Button>}/>
                    : <Table caption='Danh sách gói' columns={columns} rows={list} rowKey={p => p.id} minWidth={760}/>}
    </>;

    return <div className='vt-mg-page'>
        <div className='vt-mg-head'>
            <div>
                <PageTitle>Quản lý gói</PageTitle>
            </div>
            <Button variant='primary' onClick={() => setEditing('new')}>+ Gói mới</Button>
        </div>
        {main}
        {editing && <PackageForm key={editing === 'new' ? 'new' : editing.id} pkg={editing === 'new' ? null : editing} onDone={() => setEditing(null)}/>}
        <ConfirmDialog open={!!deleting} tone='danger' loading={remove.isPending}
                       title={`Xoá gói “${deleting?.name}”?`}
                       message='Học sinh sẽ không thấy gói này nữa. Lịch sử mua và doanh thu cũ vẫn giữ nguyên.'
                       confirmLabel='Xoá gói' onConfirm={doRemove} onCancel={() => setDeleting(null)}/>
    </div>;
}
