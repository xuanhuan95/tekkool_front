import {Component} from 'react';
import {Link} from 'react-router-dom';
import withRouter from '../../withRouter';
import type {RouterProps} from '../../withRouter';
import {Header, Icon, Segment, Table} from 'semantic-ui-react';
import {ErrorState, MetaChips, Loading} from '../../components/ui';
import Api from '../../services/api';
import type {Submission} from '../../types/submission';
import {plainText} from '../../lib/format';
import {fmtDate, fmtDuration, ScoreLabel} from './fmt';

/**
 * Attempts students submitted — teachers come here to grade.
 *
 * Two modes, ONE file because the table displays identically:
 *  - /to-grade/:examId  → attempts submitted to one exam
 *  - /to-grade          → every attempt awaiting grading, gathered from all exams
 *
 * ponytail: two files means two places to edit every time the table display changes.
 */
type State = {subs: Submission[] | null; error: string | null};

class ToGrade extends Component<RouterProps, State> {
    state: State = {subs: null, error: null};

    all = () => !this.props.match.params.examId;

    componentDidMount = () => this.load();

    load = async () => {
        this.setState({error: null});
        try {
            let url = this.all() ? 'exam/pending'
                                 : 'exam/to_grade/' + this.props.match.params.examId;
            this.setState({subs: await Api.get(url)});
        } catch (e: any) {
            this.setState({error: e?.code === 403 ? 'Bạn không phụ trách môn của đề này nên không xem được bài nộp. Liên hệ Admin để được gán môn.'
                : (e && (e.error || e.message)) || 'Không tải được danh sách'});
        }
    };

    render() {
        let {subs, error} = this.state;

        if (error) return <div className='margin'><ErrorState title='Chưa tải được danh sách' description={error} onRetry={this.load}/></div>;
        if (!subs) return <Loading/>;

        if (!subs.length) return <Segment placeholder className='margin'>
            <Header icon>
                <Icon name={this.all() ? 'check circle outline' : 'inbox'} color='grey'/>
                {this.all() ? 'Không còn bài nào chờ chấm'
                            : 'Chưa có học sinh nào nộp bài'}
            </Header>
        </Segment>;

        let all = this.all();
        let pending = subs.filter(s => s.pending_count > 0).length;

        return <div className='margin'>
            <Header as='h2'>
                {all ? 'Bài chờ chấm' : 'Bài nộp: ' + (plainText(subs[0].exam_name) || '(đề không tên)')}
            </Header>
            <MetaChips items={[subs.length + ' bài', !all && pending > 0 && pending + ' bài chờ chấm']}/>

            <Table selectable>
                <Table.Header>
                    <Table.Row>
                        <Table.HeaderCell>Học sinh</Table.HeaderCell>
                        {all && <Table.HeaderCell>Đề</Table.HeaderCell>}
                        <Table.HeaderCell collapsing>Nộp lúc</Table.HeaderCell>
                        <Table.HeaderCell collapsing>Thời gian làm</Table.HeaderCell>
                        <Table.HeaderCell collapsing textAlign='center'>Điểm</Table.HeaderCell>
                        <Table.HeaderCell collapsing/>
                    </Table.Row>
                </Table.Header>

                <Table.Body>
                    {subs.map(s =>
                        <Table.Row key={s.id} warning={s.pending_count > 0}>
                            <Table.Cell>{s.student || '(không rõ)'}</Table.Cell>
                            {all && <Table.Cell>{plainText(s.exam_name) || '(đề không tên)'}</Table.Cell>}
                            <Table.Cell collapsing>{fmtDate(s.submitted_at)}</Table.Cell>
                            <Table.Cell collapsing>{fmtDuration(s.duration_sec)}</Table.Cell>
                            <Table.Cell collapsing textAlign='center'><ScoreLabel sub={s}/></Table.Cell>
                            <Table.Cell collapsing>
                                <Link to={'/my-exams/' + s.id}>
                                    {s.pending_count > 0 ? 'Chấm bài' : 'Xem lại'}
                                </Link>
                            </Table.Cell>
                        </Table.Row>
                    )}
                </Table.Body>
            </Table>
        </div>;
    }
}

export default withRouter(ToGrade);
