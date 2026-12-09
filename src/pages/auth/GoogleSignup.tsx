import {useState} from 'react';
import {Link, useNavigate} from 'react-router-dom';

import {useAuthStore} from '../../stores/authStore';
import {Button, EmptyState, Loading} from '../../components/ui';
import {initialsOf} from '../../components/ui/Avatar';
import {IconAlert} from '../../components/ui/icons';
import {useExamSubjectOptions} from '../../queries/student';
import {LoadError} from '../hs/common';
import {SubjectPicker} from '../hs/SubjectPicker';
import {pickStatus} from '../hs/subjects';
import {homeFor} from './authLogic';
import {googleError, googleSession, needsSignup} from './google';
import type {NeedSignup} from './google';
import {G_LOGO} from './GoogleLead';
import AuthFrame from './AuthFrame';

/**
 * First time with Google (SPT-166): no account yet. Name and email come from Google (card, read only);
 * the student picks 3–7 subjects and agrees to the terms, then the SAME credential is sent again to create the account.
 */
export default function GoogleSignup({credential, who, onBack, onExpired}: {
    credential: string; who: NeedSignup;
    /** "Dùng cách đăng nhập khác" / footer link: forget the Google step. */
    onBack: () => void;
    /** The credential died between the two steps (BE `google_invalid`): back to the Google button with this message. */
    onExpired: (message: string) => void;
}) {
    const navigate = useNavigate();
    const signIn = useAuthStore(s => s.signIn);
    const init = useAuthStore(s => s.init);
    const subjects = useExamSubjectOptions(true);
    const [picked, setPicked] = useState<string[]>([]);
    const [agree, setAgree] = useState(false);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState<string | null>(null);
    const [agreeErr, setAgreeErr] = useState(false);

    const submit = async () => {
        if (busy) return;
        // The button is always live (like sign-up step 1): a click on an incomplete form says what is missing.
        const pick = pickStatus(picked.length);
        setAgreeErr(!agree);
        if (!pick.ok || !agree) return;   // the picker already shows "Chọn thêm N môn…" in red under the grid
        setBusy(true);
        setErr(null);
        try {
            const r = await googleSession(credential, init, {exam_subjects: picked});
            if (needsSignup(r)) throw {code: 500};   // BE must have created the account; never loop on this screen
            signIn(r.token, r);
            navigate(homeFor(r.group), {replace: true});
        } catch (e) {
            const g = googleError(e);
            if (g.kind === 'invalid') return onExpired(g.message);
            setErr(g.message);
            setBusy(false);
        }
    };

    const back = (e: {preventDefault: () => void}) => { if (busy) e.preventDefault(); else onBack(); };
    const list = subjects.data ?? [];

    return <AuthFrame title='Chọn môn em thi' stepLabel='Tạo tài khoản bằng Google' wide
                      footer={<><span className='vt-muted'>Đã có tài khoản?</span>
                          <Link to='/' className='vt-link' onClick={back}>Đăng nhập</Link></>}>
        {err && <div role='alert' className='vt-auth-alert'><IconAlert size={18}/><span>{err}</span></div>}
        <div className='vt-auth-gid'>
            <span className='vt-gid-av' aria-hidden='true'>{initialsOf(who.name)}</span>
            <span><b>{who.name}</b><small>{who.email}</small></span>
            {G_LOGO}
        </div>
        {subjects.isPending ? <Loading variant='inline'/>
            : subjects.isError ? <LoadError error={subjects.error} onRetry={() => subjects.refetch()} what='danh sách môn'/>
            : list.length === 0 ? <EmptyState bare title='Chưa có môn thi nào' description='Giáo viên đang soạn đề, bạn quay lại sau nhé.'/>
            : <SubjectPicker subjects={list} selected={picked} onChange={ids => { setPicked(ids); setErr(null); }}>
                <label className='vt-auth-check'>
                    <input type='checkbox' name='agree' checked={agree} aria-invalid={agreeErr || undefined}
                           onChange={e => { setAgree(e.target.checked); setAgreeErr(false); setErr(null); }}/>
                    <span>Tôi đồng ý với <a className='vt-link' href='/terms' target='_blank' rel='noopener'>điều khoản sử dụng</a> và{' '}
                        <a className='vt-link' href='/privacy' target='_blank' rel='noopener'>chính sách bảo mật</a>.</span>
                </label>
                {agreeErr && <span className='vt-auth-check-err' role='alert'>Cần đồng ý điều khoản để tạo tài khoản.</span>}
                <div className='ch-bar'>
                    <span className='sp'/>
                    <Button variant='primary' loading={busy} loadingText='Đang tạo…' onClick={submit}>Tạo tài khoản</Button>
                </div>
            </SubjectPicker>}
        <div className='rg-acts'>
            <Link to='/' className='vt-link rg-back' aria-disabled={busy || undefined} onClick={back}>← Dùng cách đăng nhập khác</Link>
        </div>
    </AuthFrame>;
}
