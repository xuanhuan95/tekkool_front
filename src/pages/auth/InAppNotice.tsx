import {useEffect, useRef, useState} from 'react';

import {Button} from '../../components/ui';
import {buttonClass} from '../../components/ui/Button';
import {IconArrowRight, IconCheck, IconCopy, IconInfo} from '../../components/ui/icons';
import {browserName, copyText, go, outsideLink, safariTabLink} from './inApp';
import type {InApp} from './inApp';

/** Sent out once per page load (not per address): re-renders, StrictMode and Login → Register never open twice. */
let opened = false;
export const resetOpened = () => { opened = false; };

type Props = {inApp: InApp; text: 'continue_with' | 'signup_with'};

/**
 * SPT-189: shown instead of the Google button inside the Zalo / Facebook / Instagram browser on a phone.
 * Opens the real browser once on arrival, has a button to retry and a "copy link" fallback.
 */
export default function InAppNotice({inApp, text}: Props) {
    const {app, os} = inApp;
    const browser = browserName(os);
    const [stuck, setStuck] = useState(false);   // 2 s later we are still here
    const [copied, setCopied] = useState(false);
    const signup = text === 'signup_with';
    const retry = useRef<number>();

    const open = () => {
        go(outsideLink(os, window.location));
        // iPhone: if Safari did not take it within 1 s (and we are still in front), try the second scheme.
        window.clearTimeout(retry.current);
        if (os === 'ios') retry.current = window.setTimeout(() => { if (!document.hidden) go(safariTabLink(window.location)); }, 1000);
    };

    useEffect(() => {
        if (!opened) { opened = true; open(); }
        const t = window.setTimeout(() => setStuck(true), 2000);
        return () => { window.clearTimeout(t); window.clearTimeout(retry.current); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const copy = async () => { if (await copyText(window.location.href)) setCopied(true); };

    return (
        <div className='vt-auth-alert vt-auth-alert--info'>
            <IconInfo size={18}/>
            <div className='vt-inapp-body'>
                <span><b>Bạn đang mở trong {app}.</b> Để {signup ? 'đăng ký' : 'đăng nhập'} bằng Google, hãy mở trang bằng {browser}.</span>
                <span className='vt-inapp-done' role='status'>{stuck ? 'Chưa mở được? Bấm nút dưới.' : `Đang mở ${browser}…`}</span>
                <a className={buttonClass({variant: 'primary', block: true})} href={outsideLink(os, window.location)}
                   onClick={e => { e.preventDefault(); open(); }}>
                    Mở bằng {browser}<IconArrowRight size={18}/>
                </a>
                <div className='vt-inapp-alt'>
                    <span className='vt-inapp-hint'>Không mở được? Bấm <b>•••</b> góc trên phải → <b>{app === 'Zalo' ? 'Mở bằng trình duyệt' : 'Mở trong trình duyệt'}</b>.</span>
                    <Button variant='secondary' size='sm' onClick={copy}
                            icon={copied ? <IconCheck size={18} color='var(--vt-ok-icon)'/> : <IconCopy size={18}/>}>
                        {copied ? 'Đã sao chép' : 'Sao chép link'}
                    </Button>
                    {copied && <span className='vt-inapp-done' role='status'>Mở Safari hoặc Chrome, dán vào ô địa chỉ.</span>}
                </div>
            </div>
        </div>
    );
}
