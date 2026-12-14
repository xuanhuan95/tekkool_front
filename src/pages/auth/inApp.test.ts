import {describe, it, expect} from 'vitest';

import {detectInApp, outsideLink, safariTabLink} from './inApp';

const UA = {
    zaloIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Zalo iOS/20.1.1',
    zaloAndroid: 'Mozilla/5.0 (Linux; Android 13; SM-S901B Build/TP1A) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 Zalo/20.1.1',
    fbIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 [FBAN/FBIOS;FBAV/450.0;FBBV/1]',
    fbAndroid: 'Mozilla/5.0 (Linux; Android 12; Pixel 6) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/440.0;]',
    instaIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 320.0',
    safari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
    chrome: 'Mozilla/5.0 (Linux; Android 13; SM-S901B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36',
    zaloPc: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36 Zalo/20.1',
};

describe('detectInApp (SPT-189)', () => {
    it.each([
        [UA.zaloIphone, {app: 'Zalo', os: 'ios'}],
        [UA.zaloAndroid, {app: 'Zalo', os: 'android'}],
        [UA.fbIphone, {app: 'Facebook', os: 'ios'}],
        [UA.fbAndroid, {app: 'Facebook', os: 'android'}],
        [UA.instaIphone, {app: 'Instagram', os: 'ios'}],
    ])('%#: in-app browser on a phone', (ua, want) => expect(detectInApp(ua)).toEqual(want));

    it.each([['Safari on iPhone', UA.safari], ['Chrome on Android', UA.chrome], ['Zalo on a computer', UA.zaloPc], ['empty', '']])
    ('%s: not in-app → null', (_n, ua) => expect(detectInApp(ua)).toBeNull());
});

describe('outside links', () => {
    const at = {host: 'viettestpro.vn', pathname: '/register', search: '?ref=abc', href: 'https://viettestpro.vn/register?ref=abc'};
    it('iPhone: x-safari-https keeps path and query; second try is the full address', () => {
        expect(outsideLink('ios', at)).toBe('x-safari-https://viettestpro.vn/register?ref=abc');
        expect(safariTabLink(at)).toBe('com-apple-mobilesafari-tab:https://viettestpro.vn/register?ref=abc');
    });
    it('Android: intent to Chrome keeps path and query', () => {
        expect(outsideLink('android', at))
            .toBe('intent://viettestpro.vn/register?ref=abc#Intent;scheme=https;package=com.android.chrome;end');
    });
});
