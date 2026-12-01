import {render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import ImportFiles, {fileLevel, type FileRow} from './ImportFiles';

const row = (p: Partial<FileRow>): FileRow => ({key: 'k', file: new File([''], 'de.docx'), status: 'ok', exams: 1, questions: 5, skipped: 0, ...p});

describe('fileLevel: file đọc xong chỉ «Ổn» khi BE không báo gì', () => {
    it('không issue → ok; chỉ warning → warn; có error → error (error thắng warning)', () => {
        expect(fileLevel(row({severe: 0, light: 0}))).toBe('ok');
        expect(fileLevel(row({}))).toBe('ok');
        expect(fileLevel(row({severe: 0, light: 2}))).toBe('warn');
        expect(fileLevel(row({severe: 1, light: 2}))).toBe('error');
    });
    it('trạng thái đang đọc / lỗi đọc giữ nguyên', () => {
        expect(fileLevel(row({status: 'reading'}))).toBe('reading');
        expect(fileLevel(row({status: 'error'}))).toBe('error');
    });
});

describe('ImportFiles: nhãn từng file', () => {
    it('hiện Lỗi / Cảnh báo / Ổn theo issues', () => {
        const rows = [row({key: 'a', severe: 1}), row({key: 'b', light: 1}), row({key: 'c'})];
        render(<ImportFiles rows={rows} onRemove={() => {}} onRetry={() => {}} onReplace={() => {}} onGuide={() => {}}/>);
        const items = screen.getAllByRole('listitem');
        expect(items[0]).toHaveTextContent('Lỗi');
        expect(items[1]).toHaveTextContent('Cảnh báo');
        expect(items[2]).toHaveTextContent('Ổn');
    });
});
