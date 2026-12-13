import {expect, it} from 'vitest';
// @ts-expect-error the project has no Node typings; vitest runs this file in Node, from the repo root
import {readFileSync} from 'node:fs';

// SPT-185: "Tạo đề" ate the first click. The last "Thêm nhóm" row grew the card while the focus was inside the sheet
// (the "(n điểm)" button gets it back when its box closes) and shrank it when focus moved at mousedown, so the page
// jumped before mouseup. Layout (height) must never depend on focus; the real-browser run in the PR covers the click.
it('the sheet changes height on hover only, never on focus', () => {
    const css: string = readFileSync('src/pages/exam-creation/create-from-bank.css', 'utf8');
    const growing = css.split('}').filter((rule: string) => /height:\s*auto/.test(rule) && rule.includes('v3-addslot--end'));
    expect(growing.length).toBeGreaterThan(0);
    for (const rule of growing) expect(rule).not.toMatch(/:focus/);
});
