import DOMPurify from 'dompurify';
import striptags from 'striptags';

// SPT-157: an answer used to be saved with striptags(html, ['b','i','u']), which dropped
// <span data-latex> (formulas) and <img>, and an answer left "empty" was then deleted.
// Now the same DOMPurify list that SafeHtml renders with decides what stays; only the
// <p> wrapper (answers are one line) and &nbsp; go.
export const cleanAnswer = (html: string) =>
    DOMPurify.sanitize(html || '').replace(/<\/?p\b[^>]*>/gi, '').replace(/&nbsp;/g, ' ').trim();

/** Real content = text, a formula or an image. */
export const hasContent = (html?: string | null) =>
    !!html && (!!striptags(html).replace(/&nbsp;/g, ' ').trim() || /data-latex|<img\b/i.test(html));

/** Plain text -> HTML text node: `x<y` must not be read as a tag (SPT-157). */
export const escapeText = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
