import {describe, expect, it, vi} from 'vitest';
import {act, render} from '@testing-library/react';
import MultipleChoice from './MultipleChoice';
import {cleanAnswer, escapeText, hasContent} from './answerHtml';
import Default from '../Default';

// SPT-157: editing an answer must keep formulas and images; only a truly empty answer is removed.
const F = '<span data-latex="x^2"></span>';
const IMG = '<img src="https://x/a.png">';
const exam = Default.exam();
const section = Default.section(exam.id);

function setup(values: string[]) {
    const q = Default.question('MultipleChoice', exam.id, section.id);
    q.data.answers = values.map((value, i) => ({id: 'a' + i, value}));
    section.questions = [q];
    const touch = vi.fn();
    render(<MultipleChoice question={q} section={section} setSectionState={touch}/>);
    // boxes: question, answers..., new answer
    const boxes = Array.from(document.querySelectorAll<any>('.ProseMirror'));
    return {q, answerBox: (i: number) => boxes[1 + i]};
}

const edit = (box: any, fn: () => void) => {
    vi.useFakeTimers();
    act(() => { box.focus(); fn(); });
    act(() => { vi.advanceTimersByTime(600); });
    vi.useRealTimers();
};

describe('MultipleChoice: answer keeps formula / image when saved', () => {
    it('case A: typing after a formula keeps the formula', () => {
        const {q, answerBox} = setup([`<p>${F} và</p>`, 'B']);
        edit(answerBox(0), () => answerBox(0).editor.commands.insertContent(' z'));
        expect(q.data.answers[0].value).toContain('data-latex="x^2"');
        expect(q.data.answers[0].value).toContain('z');
    });

    it('case B: a formula-only answer re-saved unchanged is NOT removed', () => {
        const {q, answerBox} = setup(['A', F, 'C']);
        edit(answerBox(1), () => answerBox(1).editor.commands.setContent(`<p>${F}</p>`, true));
        expect(q.data.answers.map((a: any) => a.id)).toEqual(['a0', 'a1', 'a2']);
        expect(q.data.answers[1].value).toContain('data-latex="x^2"');
    });

    it('image-only answer is kept', () => {
        const {q, answerBox} = setup([IMG, 'B']);
        edit(answerBox(0), () => answerBox(0).editor.commands.setContent(`<p>${IMG}</p>`, true));
        expect(q.data.answers).toHaveLength(2);
        expect(q.data.answers[0].value).toContain('<img');
    });

    it('an emptied answer is still removed', () => {
        const {q, answerBox} = setup(['A', 'B']);
        edit(answerBox(0), () => answerBox(0).editor.commands.setContent('', true));
        expect(q.data.answers.map((a: any) => a.id)).toEqual(['a1']);
    });
});

describe('answerHtml', () => {
    it('cleanAnswer drops <p>, nbsp and scripts but keeps formula, image, b/i/u', () => {
        const out = cleanAnswer(`<p><b>a</b>&nbsp;${F}${IMG}<script>alert(1)</script></p>`);
        expect(out).toBe(`<b>a</b> ${F}${IMG}`);
    });
    it('hasContent', () => {
        expect(hasContent('<p>&nbsp;</p>')).toBe(false);
        expect(hasContent('')).toBe(false);
        expect(hasContent(F)).toBe(true);
        expect(hasContent(IMG)).toBe(true);
        expect(hasContent('<p>x</p>')).toBe(true);
    });
});

describe('MultipleChoice.addAnswer', () => {
    const add = (html: string) => {
        const {q} = setup(['A']);
        const boxes = Array.from(document.querySelectorAll<any>('.ProseMirror'));
        // leaving the "Nhập đáp án..." box is what calls addAnswer
        const box = boxes[boxes.length - 1];
        act(() => { box.focus(); box.editor.commands.setContent(html, false); });
        act(() => { box.blur(); });
        return q.data.answers.slice(1);
    };

    it.each(['S.ABCD', 'AB.CD', 'V_{S.ABC}'])('formula %s with capital + dot stays whole in one option', latex => {
        const added = add(`<p><span data-latex="${latex}"></span></p>`);
        expect(added).toHaveLength(1);
        expect(added[0].value).toContain(`data-latex="${latex}"`);
    });

    it('pasted "A. x B. y" still splits into options', () => {
        const added = add('<p>A. xx B. yy</p>');
        expect(added.map((a: any) => a.value)).toEqual(['xx', 'yy']);
    });

    it('S2: pasted payloads make no tag and run nothing', () => {
        (window as any).__x = 0;
        const added = add('<p>' + escapeText('A. <img src=x onerror="window.__x=1"> B. <svg><image onerror="window.__x=1"></svg>') + '</p>');
        expect((window as any).__x).toBe(0);
        added.forEach((a: any) => expect(a.value).not.toMatch(/<(img|svg|image)\b/i));
    });

    it('S2: onPasteQuestionData / onToAnswerButton escape plain text: "x<y" and "x>y" survive', () => {
        const {q} = setup(['A']);
        const inst = new MultipleChoice({question: q, section, setSectionState: vi.fn()} as any);
        const spy = vi.spyOn(inst, 'addAnswer').mockImplementation(() => {});
        inst.refQuestion = {current: {medium: {setContent: vi.fn()}}} as any;
        inst.onPasteQuestionData({target: {innerText: 'Tim x? A. x<y B. x>y'}});
        expect(spy).toHaveBeenCalledWith('A.x&lt;y B. x&gt;y');
        inst.onToAnswerButton('<img src=x onerror=1>');
        expect(spy).toHaveBeenLastCalledWith('&lt;img src=x onerror=1&gt;');
    });

    it('S2: "A. x<y B. x>y" gives 2 options', () => {
        const added = add('<p>' + escapeText('A. x<y B. x>y') + '</p>');
        expect(added.map((a: any) => a.value)).toEqual(['x&lt;y', 'x&gt;y']);
    });

    it.each(['S.ABCD', 'AB.CD', 'V_{S.ABC}', 'Hình chóp S.ABCD'])('N4: typed "%s" is not split', text => {
        const added = add(`<p>${text}</p>`);
        expect(added.map((a: any) => a.value)).toEqual([text]);
    });
});
