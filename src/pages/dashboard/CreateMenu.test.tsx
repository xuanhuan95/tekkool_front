import {describe, expect, it, vi} from 'vitest';
import {fireEvent, screen} from '@testing-library/react';

import {CreateMenu} from './CreateMenu';
import {renderAt} from '../manage/testutil';

const subject = {id: 's1', name: 'Toán'} as any;

/** jsdom has no matchMedia -> phone layout (bottom sheet); stub it for the desktop popover. */
function desktop(on: boolean) {
    window.matchMedia = ((q: string) => ({matches: on, media: q, addEventListener: vi.fn(), removeEventListener: vi.fn()})) as any;
}

describe('CreateMenu (+ Tạo đề)', () => {
    it('phone: bottom sheet with 2 ways; Esc and Huỷ close it', () => {
        desktop(false);
        renderAt(<CreateMenu subject={subject}/>);
        fireEvent.click(screen.getByRole('button', {name: '+ Tạo đề'}));
        const dlg = screen.getByRole('dialog', {name: 'Tạo đề cho môn Toán'});
        expect(dlg.textContent).toMatch(/Nhập Word.*Từ ngân hàng đề/);
        expect(dlg.textContent).not.toContain('Tự soạn');
        fireEvent.keyDown(document, {key: 'Escape'});
        expect(screen.queryByRole('dialog')).toBeNull();
        fireEvent.click(screen.getByRole('button', {name: '+ Tạo đề'}));
        fireEvent.click(screen.getByRole('button', {name: 'Huỷ'}));
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('desktop: popover anchored to the button; outside click and choosing an item close it', () => {
        desktop(true);
        renderAt(<div><CreateMenu subject={subject}/><p>ngoài</p></div>);
        fireEvent.click(screen.getByRole('button', {name: '+ Tạo đề'}));
        expect(screen.getAllByRole('menuitem').map(b => b.textContent)).toEqual([
            'Nhập WordTải file .docx, xem lại rồi lưu', 'Từ ngân hàng đềTheo cấu trúc, mỗi lượt một đề riêng']);
        fireEvent.mouseDown(screen.getByText('ngoài'));
        expect(screen.queryByRole('menu')).toBeNull();
        fireEvent.click(screen.getByRole('button', {name: '+ Tạo đề'}));
        fireEvent.click(screen.getAllByRole('menuitem')[0]);
        expect(screen.queryByRole('menu')).toBeNull();
    });
});
