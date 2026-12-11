import type {ReactNode} from 'react';

import {Badge, buttonClass, cx, icons} from '../../components/ui';
import type {Package} from '../../types/payment';
import {formatMoney} from '../../lib/format';
import {Tick, TicketSticker, packageLabel, stickerOf, type PackageDeco} from './packageDeco';

/**
 * One package as the student sees it (HS-Goi). Also the Admin "Xem trước — học sinh sẽ thấy"
 * preview (AD-Goi), so the two can never drift apart. Without `deco` (Admin preview) it is
 * the first sticker.
 */
export default function PackageCard({pkg, action, deco, primary = false}: {
    pkg: Pick<Package, 'name' | 'turns' | 'price' | 'description' | 'featured' | 'coming_soon'>;
    /** The "Chọn gói" button/link. For a coming-soon package the card draws its own locked button instead. */
    action?: ReactNode;
    deco?: PackageDeco;
    /** Locked button uses the primary style (the one the "Chọn gói" would have had). */
    primary?: boolean;
}) {
    const sticker = stickerOf(deco?.rank || 0);
    // One line = plain text; several lines = a list with ticks.
    const lines = (pkg.description || '').split('\n').map(s => s.trim()).filter(Boolean);
    const soon = !!pkg.coming_soon;
    const label = packageLabel(pkg.name);
    return <article className={cx('vt-card pk-card', pkg.featured && 'pk-card--hot')} aria-label={soon ? label + ', sắp mở bán' : label}>
        {pkg.featured && <span className='pk-tape'>Phổ biến</span>}
        {soon
            ? <div className='pk-card-head'><TicketSticker {...sticker}/><Badge tone='sun-strong'>Sắp mở bán</Badge></div>
            : <TicketSticker {...sticker}/>}
        <h2 className='pk-name'>{pkg.name}</h2>
        <div className='pk-turns'>{pkg.turns}<small>lượt</small></div>
        <div className='pk-price vt-num'>{formatMoney(pkg.price)}</div>
        {lines.length > 0 && <ul className='pk-list'>
            {lines.map((l, i) => <li key={i}>{lines.length > 1 && <Tick/>}<span>{l}</span></li>)}
        </ul>}
        {soon ? <ComingSoonButton name={pkg.name} primary={primary}/> : action}
    </article>;
}

/** Disabled "Sắp mở bán" button of a coming-soon package (no link, nothing to buy). */
function ComingSoonButton({name, primary}: {name: string; primary: boolean}) {
    return <button type='button' disabled className={buttonClass({variant: primary ? 'primary' : 'secondary', block: true})}
                   aria-label={packageLabel(name) + ' sắp mở bán, chưa mua được'}>
        <icons.IconLock size={16}/>Sắp mở bán
    </button>;
}
