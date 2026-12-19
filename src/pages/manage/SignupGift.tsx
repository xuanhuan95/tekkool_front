import {useState} from 'react';

import {Badge, Button, Card, CardTitle, ConfirmDialog, ErrorState, Loading, Switch, TextField, notify} from '../../components/ui';
import {useSetSignupGift, useSignupGift} from '../../queries/manage';
import type {SignupGiftSetting} from '../../queries/manage';
import {dmyHm, fmtCount, vnDmyHm, formFromSaved, giftBody, needsConfirm, validateGift} from './giftForm';
import type {GiftForm} from './giftForm';

const STATUS = {
    on: {tone: 'ok', label: 'Đang tặng'}, scheduled: {tone: 'sun', label: 'Chưa tới giờ'},
    expired: {tone: 'draft', label: 'Đã hết hạn'}, off: {tone: 'draft', label: 'Đang tắt'},
} as const;

function statusText(s: SignupGiftSetting) {
    if (s.status === 'off') return 'Tài khoản mới không được tặng lượt.';
    if (s.status === 'scheduled') return `Bắt đầu lúc ${dmyHm(s.start)}`;
    return s.mode === 'window' ? `Kết thúc lúc ${dmyHm(s.end)}` : 'Cho tới khi tắt';
}

/** Admin · Cài đặt · «Tặng lượt khi đăng ký» (SPT-197). Công tắc chỉ là một ô của form; bấm Lưu mới áp dụng. */
export default function SignupGift() {
    const {data, isLoading, isError, refetch} = useSignupGift();
    if (isLoading) return <Loading/>;
    if (isError || !data) return <ErrorState title='Không tải được cài đặt tặng lượt' onRetry={() => refetch()}/>;
    // key: lưu xong thì nạp lại form từ bản đã lưu.
    return <GiftCard key={data.updated_at ?? 'new'} saved={data}/>;
}

function GiftCard({saved}: {saved: SignupGiftSetting}) {
    const save = useSetSignupGift();
    const [form, setForm] = useState<GiftForm>(() => formFromSaved(saved));
    const [tried, setTried] = useState(false);
    const [asking, setAsking] = useState(false);
    const errors = tried ? validateGift(form) : {};
    const set = (patch: Partial<GiftForm>) => setForm(f => ({...f, ...patch}));
    const win = form.mode === 'window';

    const submit = () => save.mutate(giftBody(form), {
        onSuccess: res => notify.success(!saved.enabled && res.enabled ? 'Đã bật tặng lượt khi đăng ký' : 'Đã lưu cài đặt tặng lượt',
            !saved.enabled && res.enabled ? 'Áp dụng cho tài khoản tạo từ bây giờ.' : undefined),
        onError: (e: any) => notify.error(e?.error || 'Chưa lưu được. Thử lại.'),
        onSettled: () => setAsking(false),
    });
    const onSave = () => {
        setTried(true);
        if (Object.keys(validateGift(form)).length) return;
        if (needsConfirm(saved, form)) setAsking(true); else submit();
    };
    const st = STATUS[saved.status];

    return <Card as='section' aria-labelledby='gift-title' className='vt-mode-card'>
        <div className='vt-mode-head'>
            <div className='vt-mode-head-text'>
                <CardTitle as='h2' id='gift-title'>Tặng lượt khi đăng ký</CardTitle>
                <p className='vt-muted' style={{fontSize: 14}}>Học sinh tạo tài khoản mới (bằng email hoặc Google) được cộng ngay số lượt dưới đây. Tài khoản do Admin tạo không được tặng.</p>
            </div>
            <Switch checked={form.enabled} onChange={enabled => set({enabled})} label={form.enabled ? 'Bật' : 'Tắt'}/>
        </div>
        <p className='vt-gift-status' role='status'><Badge tone={st.tone}>{st.label}</Badge><span>{statusText(saved)}</span></p>
        <p className='vt-gift-stats'><b>{fmtCount(saved.received_accounts)}</b> tài khoản đã nhận · <b>{fmtCount(saved.granted_turns)}</b> lượt đã tặng</p>
        <div className='vt-gift-form'>
            <TextField label='Số lượt tặng mỗi tài khoản' type='number' inputMode='numeric' min={1} max={50} className='vt-gift-num'
                       value={form.turns} onChange={e => set({turns: e.target.value})}
                       error={errors.turns} hint='Số nguyên từ 1 đến 50.'/>
            <fieldset className='vt-field'>
                <legend className='vt-field-label'>Cách áp dụng</legend>
                <label className='vt-bk-check'><input type='radio' name='gift-mode' checked={!win} onChange={() => set({mode: 'until_off'})}/>Bật cho tới khi tắt</label>
                <label className='vt-bk-check'><input type='radio' name='gift-mode' checked={win} onChange={() => set({mode: 'window'})}/>Trong khoảng thời gian</label>
            </fieldset>
            {win && <div className='vt-gift-range'>
                <TextField label='Từ' type='datetime-local' value={form.from} onChange={e => set({from: e.target.value})} error={errors.from}/>
                <TextField label='Đến' type='datetime-local' value={form.to} onChange={e => set({to: e.target.value})} error={errors.to}/>
            </div>}
            <p className='vt-mode-help'>
                <svg width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' strokeLinecap='round' aria-hidden='true'><circle cx='12' cy='12' r='9'/><path d='M12 11v6M12 7.5v.5'/></svg>
                <span>{win && 'Giờ Việt Nam. '}Chỉ tài khoản tạo sau khi lưu mới được tặng, không tặng bù tài khoản cũ. Lượt tặng không hết hạn và không tính vào doanh thu.</span>
            </p>
        </div>
        <div className='vt-gift-foot'>
            <Button variant='primary' loading={save.isPending && !asking} loadingText='Đang lưu…' onClick={onSave}>Lưu</Button>
            <p className='vt-gift-changed'>{saved.updated_by
                ? <>Lần đổi gần nhất: <b>{saved.updated_by.name}</b> · {vnDmyHm(saved.updated_at)}</>
                : 'Lần đổi gần nhất: chưa đổi lần nào.'}</p>
        </div>
        <ConfirmDialog open={asking} loading={save.isPending} onCancel={() => setAsking(false)} onConfirm={submit}
                       title='Bật tặng lượt khi đăng ký?' confirmLabel='Bật'
                       message={<div className='vt-mode-msg'>
                           <p>{win ? <>Từ <b>{dmyHm(form.from)}</b> đến <b>{dmyHm(form.to)}</b> (giờ Việt Nam), mỗi</> : <>Từ giờ, mỗi</>} tài khoản học sinh mới được cộng <b>{Number(form.turns)} lượt</b> ngay khi đăng ký xong{win ? '.' : ', cho tới khi tắt.'}</p>
                           <p>Tài khoản đã tạo trước đó không được tặng bù. Học sinh không nhận thông báo; lượt tặng hiện trong lịch sử lượt.</p>
                       </div>}/>
    </Card>;
}
