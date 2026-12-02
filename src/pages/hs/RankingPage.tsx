import {Loading, Refreshable} from '../../components/ui';
import {useLeague} from '../../queries/league';
import {LoadError, PageHead} from './common';
import {Clock, GroupList, HowCard, JoinCard, LastWeekResult, MeCard, TierStrip} from './leagueUi';

/** HS-XepHang v3 (SPT-146): weekly league — tier strip, my group with promotion / demotion zones, last week's result box. */
export default function RankingPage() {
    const q = useLeague();
    // Lần đầu: cả vùng nội dung là khối tải; các lần sau giữ dữ liệu cũ (Refreshable mờ đi).
    if (q.isPending) return <div className='hs-page r-page'><div className='t-head'><PageHead title='Bảng xếp hạng'/></div>
        <Loading variant='inline' text='Đang tải nhóm của em…'/></div>;
    if (!q.data) return <div className='hs-page'><PageHead title='Bảng xếp hạng'/>
        <LoadError error={q.error} onRetry={() => q.refetch()} what='bảng xếp hạng'/></div>;
    const l = q.data;
    return <div className='hs-page r-page'>
        <div className='t-head'><PageHead title='Bảng xếp hạng'/><Clock endIso={l.week_end}/></div>
        <TierStrip l={l}/>
        <Refreshable className='hs-page'>
            {l.group && l.me
                ? <div className='r-layout'>
                    <div className='r-side'><MeCard l={l}/><HowCard me={l.me}/></div>
                    <div className='r-main'><GroupList l={l}/></div>
                </div>
                : <><JoinCard l={l}/><HowCard me={null}/></>}
        </Refreshable>
        <LastWeekResult l={l}/>
    </div>;
}
