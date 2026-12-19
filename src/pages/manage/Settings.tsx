import {useState} from 'react';

import {Card, CardTitle, ConfirmDialog, ErrorState, Loading, PageTitle, Switch, notify} from '../../components/ui';
import {useExamModeSetting, useSetExamMode} from '../../queries/manage';
import SignupGift from './SignupGift';

const MODE_NAME = 'Mô phỏng thi thật 2027';

/**
 * Admin · Cài đặt (`/manage/settings`, SPT-193): ONE switch for the whole system. Clicking it only
 * opens a confirm; the switch shows the server's state, so a failed save leaves it where it was.
 */
export default function Settings() {
    const {data, isLoading, isError, refetch} = useExamModeSetting();
    const save = useSetExamMode();
    const [asking, setAsking] = useState(false);

    const next = data ? !data.enabled : true;
    const confirm = () => save.mutate(next, {
        onSuccess: () => notify.success(`Đã ${next ? 'bật' : 'tắt'} ${MODE_NAME}`, 'Áp dụng cho lượt thi bắt đầu từ bây giờ.'),
        onError: () => notify.error('Chưa lưu được. Thử lại.'),
        onSettled: () => setAsking(false),
    });

    return <div className='vt-mg-page'>
        <div className='vt-mode-top'>
            <PageTitle>Cài đặt</PageTitle>
            <p className='vt-muted'>Áp dụng cho toàn hệ thống, mọi môn và mọi đề.</p>
        </div>
        {isLoading && <Loading/>}
        {isError && <ErrorState title='Không tải được cài đặt' onRetry={() => refetch()}/>}
        {data && <Card as='section' aria-labelledby='mode-title' className='vt-mode-card'>
            <div className='vt-mode-head'>
                <div className='vt-mode-head-text'>
                    <CardTitle as='h2' id='mode-title'>{MODE_NAME}</CardTitle>
                    <p className='vt-muted' style={{fontSize: 14}}>Phòng thi giống thi trên máy của kỳ thi 2027.</p>
                </div>
                <Switch checked={data.enabled} onChange={() => setAsking(true)} label={data.enabled ? 'Bật' : 'Tắt'}/>
            </div>
            <ul className='vt-mode-list'>
                <li><b>Khi bật</b><span>Học sinh làm từng câu một, có bảng số câu và “Xem lại sau”. Đề có tự luận (Toán, Ngữ văn): làm phần trắc nghiệm trước, sang phần tự luận thì không quay lại được.</span></li>
                <li><b>Khi tắt</b><span>Phòng thi như hiện tại: cả đề trên một trang.</span></li>
            </ul>
            <p className='vt-mode-help'>
                <svg width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' strokeLinecap='round' aria-hidden='true'><circle cx='12' cy='12' r='9'/><path d='M12 11v6M12 7.5v.5'/></svg>
                <span>Đổi công tắc chỉ áp dụng cho lượt thi bắt đầu sau đó. Học sinh đang làm bài giữ nguyên chế độ lúc vào thi.</span>
            </p>
        </Card>}
        <SignupGift/>
        <ConfirmDialog open={asking} loading={save.isPending} onCancel={() => setAsking(false)} onConfirm={confirm}
                       title={`${next ? 'Bật' : 'Tắt'} ${MODE_NAME}?`} confirmLabel={next ? 'Bật' : 'Tắt'}
                       message={<div className='vt-mode-msg'>{next ? <>
                           <p>Mọi lượt thi bắt đầu từ bây giờ, ở mọi môn, sẽ hiện từng câu một. Đề có tự luận khoá phần: sang phần tự luận thì không quay lại phần trắc nghiệm.</p>
                           <p>Học sinh đang làm bài không bị ảnh hưởng.</p>
                       </> : <>
                           <p>Lượt thi bắt đầu từ bây giờ hiện cả đề trên một trang như trước.</p>
                           <p>Học sinh đang làm bài ở chế độ thi thật vẫn làm tiếp như cũ.</p>
                       </>}</div>}/>
    </div>;
}
