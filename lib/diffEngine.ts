// Diff Checker 2.0 — paste clean-up and comparison engine.
// Everything here runs in the browser; no text leaves the page.

export type ChangeType =
  | 'text_change'
  | 'bold_change'
  | 'italic_change'
  | 'underline_change'
  | 'strikethrough_change'
  | 'spacing_change'
  | 'line_break_change'
  | 'other_formatting_change';

export interface WordSegment {
  text: string;
  html: string;
  highlighted: boolean;
  changeType?: ChangeType;
}

export interface DiffLine {
  type: 'added' | 'removed' | 'unchanged' | 'modified' | 'line_break_change';
  text: string;
  html: string;
  lineNumber: number | null;
  wordSegments?: WordSegment[];
}

export interface DiffExplanation {
  line: number;
  side: 'left' | 'right';
  description: string;
  type: 'text_change' | 'formatting_change' | 'line_added' | 'line_removed';
}

export interface DiffResult {
  left: DiffLine[];
  right: DiffLine[];
  explanations: DiffExplanation[];
}

export interface UnicodeSelfTestResult {
  name: string;
  passed: boolean;
  expected: string;
  actual: string;
}

export interface SavedComparison {
  id: string;
  formLabel: string;
  language: string;
  leftHtml: string;
  rightHtml: string;
  result: DiffResult;
  identical: boolean;
  createdAt: string;
}

export interface HtmlLine {
  text: string;
  html: string;
}

export interface HtmlToken {
  text: string;
  html: string;
}

// Private markers used only while converting RTF tables.
const RTF_CELL = '\uFDD1';
const RTF_ROW = '\uFDD2';

export const rtfToHtml = (rtf: string): string => {
  interface FmtState {
    bold: boolean;
    italic: boolean;
    underline: boolean;
    strike: boolean;
    sub: boolean;
    sup: boolean;
    uc: number;
    fontId: number;
    hyperlinkUrl: string | null;
  }
  const defaultFmt = (): FmtState => ({
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    sub: false,
    sup: false,
    uc: 1,
    fontId: 0,
    hyperlinkUrl: null,
  });

  const segments: { text: string; fmt: FmtState }[] = [];
  let cur = '';
  let fmt = defaultFmt();
  const stack: FmtState[] = [];
  let i = 0;
  let skipGroup = false;
  let skipDepth = 0;
  let depth = 0;
  let pendingHyperlinkUrl: string | null = null;

  // Codepage-aware \' decoding
  let ansicpg = 1252;
  let defaultFontId = 0;
  const cpLabels: Record<number, string> = {
    874: 'windows-874', 932: 'shift-jis', 936: 'gbk', 949: 'euc-kr', 950: 'big5',
    1250: 'windows-1250', 1251: 'windows-1251', 1252: 'windows-1252',
    1253: 'windows-1253', 1254: 'windows-1254', 1255: 'windows-1255',
    1256: 'windows-1256', 1257: 'windows-1257', 1258: 'windows-1258',
    10000: 'macintosh',
  };
  const decoderCache: Record<number, TextDecoder | null> = {};
  const getDecoder = (cp: number): TextDecoder | null => {
    if (cp in decoderCache) return decoderCache[cp];
    const label = cpLabels[cp];
    let d: TextDecoder | null = null;
    if (label) { try { d = new TextDecoder(label); } catch { /* unsupported */ } }
    decoderCache[cp] = d;
    return d;
  };

  // Map font charset numbers to codepages
  const charsetToCp: Record<number, number> = {
    0: 1252, 2: 42, 77: 10000, 128: 932, 129: 949, 130: 1361,
    134: 936, 136: 950, 161: 1253, 162: 1254, 163: 1258,
    177: 1255, 178: 1256, 186: 1257, 204: 1251, 222: 874, 238: 1250,
  };
  // Pre-scan font table: font ID → codepage
  const fontCpMap: Record<number, number> = {};
  const fontRe = /\{\\f(\d+)[^}]*\\fcharset(\d+)/g;
  let fm;
  while ((fm = fontRe.exec(rtf)) !== null) {
    const fid = parseInt(fm[1]);
    const cs = parseInt(fm[2]);
    if (charsetToCp[cs] !== undefined) fontCpMap[fid] = charsetToCp[cs];
  }

  const getActiveDecoder = (): TextDecoder | null => {
    const fontCp = fontCpMap[fmt.fontId];
    return getDecoder(fontCp !== undefined ? fontCp : ansicpg);
  };

  const flush = () => {
    if (cur) {
      segments.push({ text: cur, fmt: { ...fmt } });
      cur = '';
    }
  };

  while (i < rtf.length) {
    const ch = rtf[i];

    if (ch === '{') {
      depth++;
      stack.push({ ...fmt });
      const ahead = rtf.substring(i + 1, i + 20);
      if (
        !skipGroup &&
        /^(?:\\\*\\fldinst|\\(?:fonttbl|colortbl|stylesheet|info|pict|header|footer)\b)/.test(ahead)
      ) {
        if (/^\\\*\\fldinst/.test(ahead)) {
          const urlMatch = rtf.substring(i + 1, i + 500).match(/HYPERLINK\s+"([^"]+)"/i);
          if (urlMatch) {
            pendingHyperlinkUrl = urlMatch[1];
          }
        }
        skipGroup = true;
        skipDepth = depth;
      } else if (!skipGroup && pendingHyperlinkUrl) {
        fmt.hyperlinkUrl = pendingHyperlinkUrl;
        pendingHyperlinkUrl = null;
      }
      i++;
      continue;
    }

    if (ch === '}') {
      if (skipGroup && depth === skipDepth) {
        skipGroup = false;
      }
      flush();
      if (stack.length > 0) {
        fmt = stack.pop()!;
      }
      depth--;
      i++;
      continue;
    }

    if (skipGroup) {
      i++;
      continue;
    }

    if (ch === '\\') {
      i++;
      if (i >= rtf.length) break;

      if (rtf[i] === '~') {
        cur += '\u00A0';
        i++;
        continue;
      }
      if (rtf[i] === '-' || rtf[i] === '_') {
        // \- is an optional (soft) hyphen and \_ is a non-breaking hyphen.
        cur += rtf[i] === '-' ? '\u00AD' : '\u2011';
        i++;
        continue;
      }
      if (rtf[i] === '\n' || rtf[i] === '\r') {
        i++;
        continue;
      }
      if (rtf[i] === '{' || rtf[i] === '}' || rtf[i] === '\\') {
        cur += rtf[i];
        i++;
        continue;
      }
      if (rtf[i] === '*') {
        // \* marks an ignorable destination — skip this entire group
        if (!skipGroup) {
          flush();
          const starAhead = rtf.substring(i + 1, i + 500);
          const hlMatch = starAhead.match(/\\fldinst\s*\{?\s*HYPERLINK\s+"([^"]+)"/i)
            || starAhead.match(/HYPERLINK\s+"([^"]+)"/i);
          if (hlMatch) {
            pendingHyperlinkUrl = hlMatch[1];
          }
          skipGroup = true;
          skipDepth = depth;
        }
        i++;
        continue;
      }
      if (rtf[i] === "'") {
        const hex = rtf.substring(i + 1, i + 3);
        const firstByte = parseInt(hex, 16);
        if (!isNaN(firstByte)) {
          const bytes = [firstByte];
          let nextI = i + 3;
          // Accumulate consecutive \'xx for multi-byte codepages (Big5, Shift-JIS, GBK)
          if (firstByte >= 0x80) {
            while (nextI < rtf.length) {
              // Skip RTF line-wrapping
              while (nextI < rtf.length && (rtf[nextI] === '\r' || rtf[nextI] === '\n')) nextI++;
              if (nextI < rtf.length && rtf[nextI] === '\\' && nextI + 1 < rtf.length && rtf[nextI + 1] === "'") {
                const nh = rtf.substring(nextI + 2, nextI + 4);
                const nb = parseInt(nh, 16);
                if (isNaN(nb)) break;
                bytes.push(nb);
                nextI += 4;
              } else {
                break;
              }
            }
          }
          const decoder = getActiveDecoder();
          if (decoder) {
            cur += decoder.decode(new Uint8Array(bytes));
          } else {
            // Fallback: Windows-1252 manual mapping for 0x80-0x9F
            const W: Record<number, number> = {
              0x80: 0x20AC, 0x82: 0x201A, 0x84: 0x201E, 0x85: 0x2026,
              0x91: 0x2018, 0x92: 0x2019, 0x93: 0x201C, 0x94: 0x201D,
              0x96: 0x2013, 0x97: 0x2014,
            };
            for (const b of bytes) {
              cur += String.fromCharCode(W[b] ?? b);
            }
          }
          i = nextI;
        } else {
          i += 3;
        }
        continue;
      }

      let word = '';
      while (i < rtf.length && /[a-zA-Z]/.test(rtf[i])) {
        word += rtf[i];
        i++;
      }

      let param = '';
      if (i < rtf.length && (rtf[i] === '-' || /[0-9]/.test(rtf[i]))) {
        if (rtf[i] === '-') {
          param += '-';
          i++;
        }
        while (i < rtf.length && /[0-9]/.test(rtf[i])) {
          param += rtf[i];
          i++;
        }
      }

      if (i < rtf.length && rtf[i] === ' ') {
        i++;
      }

      const pNum = param ? parseInt(param) : null;
      if (word === 'u' && pNum !== null) {
        let code = pNum;
        if (code < 0) code = 65536 + code;
        cur += String.fromCodePoint(code);
        // Skip fmt.uc ANSI fallback character(s) after \uN
        for (let skip = 0; skip < fmt.uc && i < rtf.length; skip++) {
          // Skip RTF line-wrapping \r\n — not fallback bytes
          while (i < rtf.length && (rtf[i] === '\r' || rtf[i] === '\n')) i++;
          if (i >= rtf.length) break;
          if (rtf[i] === '{' || rtf[i] === '}') {
            break;
          }
          let byteVal = 0;
          if (rtf[i] === '\\' && i + 1 < rtf.length && rtf[i + 1] === "'") {
            byteVal = parseInt(rtf.substring(i + 2, i + 4), 16) || 0;
            i += 4; // skip \'xx
          } else {
            byteVal = rtf.charCodeAt(i);
            i++; // skip raw byte
          }
          // CJK lead byte (Big5/Shift-JIS/GBK): also consume the trail byte
          if (byteVal >= 0x80 && i < rtf.length) {
            if (rtf[i] === '\\' && i + 1 < rtf.length && rtf[i + 1] === "'") {
              i += 4; // trail byte as \'xx
            } else if (rtf[i] !== '\\' && rtf[i] !== '{' && rtf[i] !== '}') {
              i++; // trail byte as raw char
            }
            skip++; // count trail byte toward uc total
          }
        }
        continue;
      }

      flush();
      switch (word) {
        case 'b':
          fmt.bold = pNum !== 0;
          break;
        case 'i':
          fmt.italic = pNum !== 0;
          break;
        case 'ul':
          fmt.underline = pNum !== 0;
          break;
        case 'plain':
          fmt = { ...defaultFmt(), uc: fmt.uc, fontId: defaultFontId, hyperlinkUrl: fmt.hyperlinkUrl };
          break;
        case 'sub':
          fmt.sub = pNum !== 0;
          fmt.sup = false;
          break;
        case 'super':
          fmt.sup = pNum !== 0;
          fmt.sub = false;
          break;
        case 'nosupersub':
          fmt.sub = false;
          fmt.sup = false;
          break;
        case 'cell':
        case 'nestcell':
          cur += RTF_CELL;
          break;
        case 'row':
        case 'nestrow':
          cur += RTF_ROW;
          break;
        case 'ulnone':
          fmt.underline = false;
          break;
        case 'strike':
          fmt.strike = pNum !== 0;
          break;
        case 'par':
        case 'line':
          cur += '\n';
          break;
        case 'ldblquote':
          cur += '\u201C';
          break;
        case 'rdblquote':
          cur += '\u201D';
          break;
        case 'lquote':
          cur += '\u2018';
          break;
        case 'rquote':
          cur += '\u2019';
          break;
        case 'emdash':
          cur += '\u2014';
          break;
        case 'endash':
          cur += '\u2013';
          break;
        case 'bullet':
          cur += '\u2022';
          break;
        case 'tab':
          cur += '\t';
          break;
        case 'uc':
          if (pNum !== null) fmt.uc = pNum;
          break;
        case 'ansicpg':
          if (pNum !== null) ansicpg = pNum;
          break;
        case 'f':
          if (pNum !== null) fmt.fontId = pNum;
          break;
        case 'deff':
          if (pNum !== null) {
            defaultFontId = pNum;
            fmt.fontId = pNum;
          }
          break;
      }
      continue;
    }

    if (ch === '\n' || ch === '\r') {
      i++;
      continue;
    }

    cur += String.fromCodePoint(ch.codePointAt(0)!);
    i++;
  }

  flush();

  const merged: typeof segments = [];
  for (const seg of segments) {
    const last = merged[merged.length - 1];
    if (
      last &&
      last.fmt.bold === seg.fmt.bold &&
      last.fmt.italic === seg.fmt.italic &&
      last.fmt.underline === seg.fmt.underline &&
      last.fmt.strike === seg.fmt.strike &&
      last.fmt.sub === seg.fmt.sub &&
      last.fmt.sup === seg.fmt.sup &&
      last.fmt.hyperlinkUrl === seg.fmt.hyperlinkUrl
    ) {
      last.text += seg.text;
    } else {
      merged.push({ text: seg.text, fmt: { ...seg.fmt } });
    }
  }

  let html = '';
  for (const seg of merged) {
    if (!seg.text) continue;
    // Split by newline so <br> is never inside formatting tags.
    // Each part gets its own <b>/<i>/<u>/<s> wrapper.
    const parts = seg.text.split('\n');
    const wrappedParts = parts.map((part) => {
      let t = part
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      if (t || parts.length === 1) {
        if (seg.fmt.bold) t = `<b>${t}</b>`;
        if (seg.fmt.italic) t = `<i>${t}</i>`;
        if (seg.fmt.underline) t = `<u>${t}</u>`;
        if (seg.fmt.strike) t = `<s>${t}</s>`;
        if (seg.fmt.sub) t = `<sub>${t}</sub>`;
        if (seg.fmt.sup) t = `<sup>${t}</sup>`;
        if (seg.fmt.hyperlinkUrl) t = `<a href="${seg.fmt.hyperlinkUrl.replace(/"/g, '&quot;')}">${t}</a>`;
      }
      return t;
    });
    html += wrappedParts.join('<br>');
  }

  // Remove field codes that some tools leave behind as visible text.
  html = html.replace(/(?:\*\s*)?HYPERLINK\s*"[^"]*"/gi, '');

  // Table cells become tabs and table rows become lines. The end mark of the
  // last cell in a row is not a separator, so it is dropped.
  html = html
    .replace(new RegExp(RTF_CELL + '((?:<[^>]*>)*)' + RTF_ROW, 'g'), '$1' + RTF_ROW)
    .split(RTF_CELL).join('\t')
    .split(RTF_ROW).join('<br>');

  // The final \par or \row ends the last line; it does not start a new one.
  return html.replace(/<br>((?:<\/[^>]*>)*)$/, '$1');
};

// Only retain links that use browser-safe URL protocols. Invalid or executable
// protocols are rendered as plain text instead of becoming clickable links.
export const getSafeHref = (href: string | null): string | null => {
  const trimmedHref = href?.trim() ?? '';
  if (!trimmedHref || /[\u0000-\u001F\u007F]/.test(trimmedHref)) return null;

  try {
    const parsedUrl = new URL(trimmedHref, document.baseURI);
    if (!['http:', 'https:', 'mailto:', 'tel:'].includes(parsedUrl.protocol)) return null;
    return parsedUrl.href;
  } catch {
    return null;
  }
};

export const escapeHtmlText = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const escapeAttribute = (value: string): string =>
  escapeHtmlText(value).replace(/"/g, '&quot;');

// A <template> is inert: scripts, event handlers and images inside it never run
// or load. Pasted HTML must only ever be parsed through this helper.
const parseInert = (html: string): DocumentFragment => {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content;
};

export const plainTextToHtml = (text: string): string =>
  escapeHtmlText(text).replace(/\r\n|\r|\n/g, '<br>');

// Plain text with web addresses turned into links.
export const plainTextToLinkedHtml = (text: string): string =>
  text
    .split(/(https?:\/\/[^\s<>"]+)/g)
    .map((part, index) => {
      if (index % 2 === 0) return plainTextToHtml(part);
      const trailing = part.match(/[.,;:!?)\]}'’”]+$/)?.[0] ?? '';
      const url = part.slice(0, part.length - trailing.length);
      return `<a href="${escapeAttribute(url)}">${escapeHtmlText(url)}</a>${escapeHtmlText(trailing)}`;
    })
    .join('');

const SKIP_TAGS = new Set([
  'style', 'script', 'noscript', 'template', 'head', 'meta', 'link', 'title',
  'colgroup', 'col', 'o:p', 'svg', 'iframe', 'object', 'embed',
]);

// Elements that always start and end on their own line.
const BLOCK_TAGS = new Set([
  'address', 'article', 'aside', 'blockquote', 'caption', 'dd', 'details', 'div',
  'dl', 'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2',
  'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'pre',
  'section', 'summary', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'ul',
]);

// Blocks that still occupy one line when they are empty.
const LINE_TAGS = new Set(['p', 'div', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'dt', 'dd', 'pre']);

const STYLE_PROPERTIES = [
  'font-weight', 'font-style', 'text-decoration', 'text-decoration-line',
  'vertical-align', 'display', 'white-space',
];

interface TextFormat {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  sub: boolean;
  sup: boolean;
  pre: boolean;
  href: string | null;
}

interface TextRun {
  text: string;
  open: string;
  close: string;
}

// A line break in the HTML source is only a soft space. It is dropped at the
// edges of a line, where a browser would not show it either.
const SOFT_SPACE = '\uFDD0';

// One fixed tag order, so <b><i>x</i></b> equals <em><strong>x</strong></em>.
const getWrapper = (format: TextFormat): { open: string; close: string } => {
  const tags: string[] = [];
  if (format.bold) tags.push('b');
  if (format.italic) tags.push('i');
  if (format.underline || format.href) tags.push('u');
  if (format.strike) tags.push('s');
  if (format.sub) tags.push('sub');
  if (format.sup) tags.push('sup');
  let open = tags.map((tag) => `<${tag}>`).join('');
  let close = [...tags].reverse().map((tag) => `</${tag}>`).join('');
  if (format.href) {
    open = `<a href="${escapeAttribute(format.href)}">${open}`;
    close += '</a>';
  }
  return { open, close };
};

const readFormat = (el: HTMLElement, tag: string, parent: TextFormat): TextFormat => {
  const format = { ...parent };
  if (tag === 'b' || tag === 'strong') format.bold = true;
  if (tag === 'i' || tag === 'em') format.italic = true;
  if (tag === 'u' || tag === 'ins') format.underline = true;
  if (tag === 's' || tag === 'strike' || tag === 'del') format.strike = true;
  if (tag === 'sub') { format.sub = true; format.sup = false; }
  if (tag === 'sup') { format.sup = true; format.sub = false; }
  if (tag === 'pre') format.pre = true;
  if (tag === 'a') format.href = getSafeHref(el.getAttribute('href')) ?? parent.href;

  // Inline styles win over the tag, e.g. Google Docs wraps every copy in
  // <b style="font-weight:normal">.
  const style = el.style;
  if (!style) return format;
  const weight = style.fontWeight;
  if (weight === 'bold' || weight === 'bolder' || parseInt(weight) >= 600) format.bold = true;
  else if (weight === 'normal' || weight === 'lighter' || parseInt(weight) < 600) format.bold = false;

  if (style.fontStyle === 'italic' || style.fontStyle.startsWith('oblique')) format.italic = true;
  else if (style.fontStyle === 'normal') format.italic = false;

  const decoration = `${style.textDecoration ?? ''} ${style.textDecorationLine ?? ''}`;
  if (/underline/.test(decoration)) format.underline = true;
  if (/line-through/.test(decoration)) format.strike = true;
  if (/\bnone\b/.test(decoration)) { format.underline = false; format.strike = false; }

  if (style.verticalAlign === 'super') { format.sup = true; format.sub = false; }
  else if (style.verticalAlign === 'sub') { format.sub = true; format.sup = false; }

  if (/^(pre|break-spaces)/.test(style.whiteSpace)) format.pre = true;
  else if (/^(normal|nowrap)/.test(style.whiteSpace)) format.pre = false;
  return format;
};

const isBlockNode = (node: Node | null): boolean =>
  node !== null &&
  node.nodeType === Node.ELEMENT_NODE &&
  BLOCK_TAGS.has((node as HTMLElement).tagName.toLowerCase());

// Whitespace that only indents the HTML source between blocks.
const isSourceIndentation = (node: Node): boolean => {
  const text = node.textContent ?? '';
  if (!/^[\t\r\n ]+$/.test(text)) return false;
  const previous = node.previousSibling;
  const next = node.nextSibling;
  const besideBlock = isBlockNode(previous) || isBlockNode(next);
  if (!besideBlock) return false;
  if (/[\r\n]/.test(text)) return true;
  return (!previous || isBlockNode(previous)) && (!next || isBlockNode(next));
};

const collectLines = (nodes: Node[], baseFormat: TextFormat, mergeDivs: boolean): TextRun[][] => {
  const lines: TextRun[][] = [];
  // null: no line is open. startedByBreak: the line was opened by a <br>.
  let current: TextRun[] | null = null;
  let startedByBreak = false;

  const addText = (text: string, format: TextFormat) => {
    if (!text) return;
    if (!current) current = [];
    const { open, close } = getWrapper(format);
    const last = current[current.length - 1];
    if (last && last.open === open) last.text += text;
    else current.push({ text, open, close });
  };
  const breakLine = () => {
    lines.push(current ?? []);
    current = [];
    startedByBreak = true;
  };
  // A <br> right before a block edge only ends its line; it adds no blank line.
  const closeLine = () => {
    if (current && !(current.length === 0 && startedByBreak)) lines.push(current);
    current = null;
    startedByBreak = false;
  };

  const walk = (node: Node, parentFormat: TextFormat) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const raw = (node.textContent ?? '').replace(/\r\n?/g, '\n');
      if (parentFormat.pre) {
        raw.split('\n').forEach((part, index) => {
          if (index > 0) breakLine();
          addText(part, parentFormat);
        });
        return;
      }
      if (isSourceIndentation(node)) return;
      addText(raw.replace(/[ \t]*\n[ \t\n]*/g, SOFT_SPACE), parentFormat);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (SKIP_TAGS.has(tag) || el.style?.display === 'none') return;
    if (tag === 'br') {
      breakLine();
      return;
    }

    const format = readFormat(el, tag, parentFormat);
    const children = Array.from(el.childNodes);

    if (tag === 'tr') {
      // One line per table row, with a tab between cells.
      closeLine();
      const cells = children.filter((child) =>
        child.nodeType === Node.ELEMENT_NODE && /^(td|th)$/i.test((child as HTMLElement).tagName)
      ) as HTMLElement[];
      current = [];
      cells.forEach((cell, index) => {
        if (index > 0) addText('\t', format);
        const cellFormat = readFormat(cell, 'td', format);
        const cellLines = collectLines(Array.from(cell.childNodes), cellFormat, mergeDivs);
        cellLines.map(trimSoftSpaces).forEach((cellLine, lineIndex) => {
          if (lineIndex > 0) {
            lines.push(current ?? []);
            current = [];
          }
          (current ?? (current = [])).push(...cellLine);
        });
      });
      startedByBreak = false;
      closeLine();
      return;
    }

    // Word splits one paragraph over several layout DIVs; those are not lines.
    const isBlock = BLOCK_TAGS.has(tag) && !(tag === 'div' && mergeDivs);
    if (!isBlock) {
      children.forEach((child) => walk(child, format));
      return;
    }

    closeLine();
    const linesBefore = lines.length;
    children.forEach((child) => walk(child, format));
    closeLine();
    if (lines.length === linesBefore && LINE_TAGS.has(tag)) lines.push([]);
  };

  nodes.forEach((node) => walk(node, baseFormat));
  if (current) lines.push(current);
  return lines;
};

const trimSoftSpaces = (line: TextRun[]): TextRun[] => {
  const runs = line.map((run) => ({ ...run }));
  while (runs.length && runs[0].text.startsWith(SOFT_SPACE)) {
    runs[0].text = runs[0].text.slice(1);
    if (!runs[0].text) runs.shift();
  }
  while (runs.length && runs[runs.length - 1].text.endsWith(SOFT_SPACE)) {
    const last = runs[runs.length - 1];
    last.text = last.text.slice(0, -1);
    if (!last.text) runs.pop();
  }
  runs.forEach((run) => {
    run.text = run.text.split(SOFT_SPACE).join(' ');
  });
  return runs;
};

// Turns any pasted HTML into the one canonical form used everywhere: lines
// separated by <br>, containing only b/i/u/s/sub/sup and safe links.
export const sanitizeHtml = (
  html: string,
  options: { mergeDivParagraphFragments?: boolean } = {}
): string => {
  // Read class-based CSS rules first (Excel keeps bold/italic in a <style> block).
  const classStyles: Record<string, Record<string, string>> = {};
  const styleBlockRe = /<style[^>]*>([\s\S]*?)<\/style>/gi;
  let styleMatch: RegExpExecArray | null;
  while ((styleMatch = styleBlockRe.exec(html)) !== null) {
    const css = styleMatch[1].replace(/<!--|-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
    const ruleRe = /\.([a-zA-Z_][\w-]*)\s*\{([^}]*)\}/g;
    let ruleMatch: RegExpExecArray | null;
    while ((ruleMatch = ruleRe.exec(css)) !== null) {
      const props: Record<string, string> = { ...classStyles[ruleMatch[1]] };
      ruleMatch[2].split(';').forEach((declaration) => {
        const colon = declaration.indexOf(':');
        const property = declaration.slice(0, colon).trim().toLowerCase();
        if (colon > 0 && STYLE_PROPERTIES.includes(property)) {
          props[property] = declaration.slice(colon + 1).trim();
        }
      });
      classStyles[ruleMatch[1]] = props;
    }
  }

  // Convert Word HYPERLINK field codes (inside conditional comments) to links
  // before comments are stripped.
  const stripped = html
    .replace(
      /<!--\[if\s+supportFields\]>([\s\S]*?)<!\[endif\]-->([\s\S]*?)<!--\[if\s+supportFields\]>([\s\S]*?)<!\[endif\]-->/gi,
      (_match, fieldBegin: string, content: string, fieldEnd: string) => {
        const urlMatch = fieldBegin.match(/HYPERLINK\s+"([^"]+)"/i);
        return urlMatch && /field-end/i.test(fieldEnd)
          ? `<a href="${urlMatch[1]}">${content}</a>`
          : content;
      }
    )
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<head[\s>][\s\S]*?<\/head>/gi, '');

  const root = parseInert(stripped);

  if (Object.keys(classStyles).length > 0) {
    root.querySelectorAll<HTMLElement>('[class]').forEach((el) => {
      if (!el.style) return;
      const merged: Record<string, string> = {};
      el.classList.forEach((name) => Object.assign(merged, classStyles[name]));
      Object.entries(merged).forEach(([property, value]) => {
        // An inline style is more specific than a class rule.
        if (!el.style.getPropertyValue(property)) el.style.setProperty(property, value);
      });
    });
  }

  const plainFormat: TextFormat = {
    bold: false, italic: false, underline: false, strike: false,
    sub: false, sup: false, pre: false, href: null,
  };

  return collectLines(Array.from(root.childNodes), plainFormat, !!options.mergeDivParagraphFragments)
    .map((line) =>
      trimSoftSpaces(line)
        .map((run) =>
          // Formatting on spaces alone is invisible, so it is not kept.
          /^\s*$/.test(run.text)
            ? escapeHtmlText(run.text)
            : run.open + escapeHtmlText(run.text) + run.close
        )
        .join('')
    )
    .join('<br>');
};

const stripHtml = (html: string): string => parseInert(html).textContent ?? '';

export const htmlToLines = (html: string): HtmlLine[] => {
  // Next.js also pre-renders this component on the server, where there is no
  // document, so a small markup-only fallback is used there.
  if (typeof document === 'undefined') {
    return html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]*>/g, '')
      .split('\n')
      .map((text) => ({ html: escapeHtmlText(text), text }));
  }
  return sanitizeHtml(html).split('<br>').map((part) => ({ html: part, text: stripHtml(part) }));
};

const graphemeSegmenter =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null;

export const splitIntoGraphemes = (value: string): string[] => {
  if (graphemeSegmenter) {
    return Array.from(
      graphemeSegmenter.segment(value),
      (part) => part.segment
    );
  }
  // Fallback for browsers without Intl.Segmenter: preserve Unicode code points.
  return Array.from(value);
};

const tokenizeHtmlLine = (lineHtml: string): HtmlToken[] => {
  const tokens: HtmlToken[] = [];
  const walkNode = (node: Node, open: string, close: string) => {
    if (node.nodeType === Node.TEXT_NODE) {
      for (const character of splitIntoGraphemes(node.textContent ?? '')) {
        tokens.push({ text: character, html: open + escapeHtmlText(character) + close });
      }
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    const attributes = Array.from(el.attributes)
      .map((attribute) => ` ${attribute.name}="${escapeAttribute(attribute.value)}"`)
      .join('');
    el.childNodes.forEach((child) =>
      walkNode(child, `${open}<${tag}${attributes}>`, `</${tag}>${close}`)
    );
  };
  parseInert(lineHtml).childNodes.forEach((node) => walkNode(node, '', ''));
  return tokens;
};

interface MatchPair {
  oi: number;
  ni: number;
}

// Myers shortest-edit-path matching. Equal beginnings and endings are matched
// first. After maxDistance edits the best path so far is kept and the search
// restarts from its end, so time and memory stay bounded for any input.
const matchSequences = (left: string[], right: string[], maxDistance = 3000): MatchPair[] => {
  let prefix = 0;
  while (prefix < left.length && prefix < right.length && left[prefix] === right[prefix]) prefix++;
  let suffix = 0;
  while (
    prefix + suffix < left.length &&
    prefix + suffix < right.length &&
    left[left.length - 1 - suffix] === right[right.length - 1 - suffix]
  ) suffix++;

  const pairs: MatchPair[] = [];
  for (let k = 0; k < prefix; k++) pairs.push({ oi: k, ni: k });

  const leftEnd = left.length - suffix;
  const rightEnd = right.length - suffix;
  let leftStart = prefix;
  let rightStart = prefix;
  while (leftStart < leftEnd && rightStart < rightEnd) {
    const n = leftEnd - leftStart;
    const m = rightEnd - rightStart;
    const limit = Math.min(n + m, maxDistance);
    const offset = limit + 1;
    const reach = new Int32Array(limit * 2 + 3).fill(-1);
    reach[offset + 1] = 0;
    // trace[d] holds the reach of diagonals -d-1..d+1 before step d.
    const trace: Int32Array[] = [];
    let found = -1;

    const cameFromAbove = (row: Int32Array, center: number, diagonal: number, distance: number) =>
      diagonal === -distance ||
      (diagonal !== distance && row[center + diagonal - 1] < row[center + diagonal + 1]);

    for (let distance = 0; distance <= limit && found < 0; distance++) {
      trace.push(reach.slice(offset - distance - 1, offset + distance + 2));
      for (let diagonal = -distance; diagonal <= distance; diagonal += 2) {
        let x = cameFromAbove(reach, offset, diagonal, distance)
          ? reach[offset + diagonal + 1]
          : reach[offset + diagonal - 1] + 1;
        while (x < n && x - diagonal < m && left[leftStart + x] === right[rightStart + x - diagonal]) x++;
        reach[offset + diagonal] = x;
        if (x >= n && x - diagonal >= m) {
          found = distance;
          break;
        }
      }
    }

    let endX = n;
    let endY = m;
    if (found < 0) {
      found = limit;
      let furthest = -1;
      for (let diagonal = -limit; diagonal <= limit; diagonal += 2) {
        const x = reach[offset + diagonal];
        const y = x - diagonal;
        if (x <= n && y >= 0 && y <= m && x + y > furthest) {
          furthest = x + y;
          endX = x;
          endY = y;
        }
      }
    }

    {
      const middle: MatchPair[] = [];
      let x = endX;
      let y = endY;
      for (let distance = found; distance >= 0; distance--) {
        const row = trace[distance];
        const center = distance + 1;
        const diagonal = x - y;
        const previous = cameFromAbove(row, center, diagonal, distance) ? diagonal + 1 : diagonal - 1;
        const previousX = distance === 0 ? 0 : row[center + previous];
        const previousY = distance === 0 ? 0 : previousX - previous;
        while (x > previousX && y > previousY) {
          x--;
          y--;
          middle.push({ oi: leftStart + x, ni: rightStart + y });
        }
        x = previousX;
        y = previousY;
      }
      for (let k = middle.length - 1; k >= 0; k--) pairs.push(middle[k]);
    }
    leftStart += endX;
    rightStart += endY;
  }

  for (let k = suffix; k > 0; k--) pairs.push({ oi: left.length - k, ni: right.length - k });
  return pairs;
};

// Scripts written without spaces are matched character by character.
const UNSPACED_RE = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const WORD_RE = /^[\p{L}\p{N}\p{M}]/u;

interface TextGap {
  oldText: string;
  newText: string;
}

const groupWords = (graphemes: string[]): { words: string[]; starts: number[] } => {
  const words: string[] = [];
  const starts: number[] = [];
  let open = false;
  graphemes.forEach((grapheme, index) => {
    const joins = WORD_RE.test(grapheme) && !UNSPACED_RE.test(grapheme);
    if (joins && open) {
      words[words.length - 1] += grapheme;
    } else {
      words.push(grapheme);
      starts.push(index);
    }
    open = joins;
  });
  starts.push(graphemes.length);
  return { words, starts };
};

// Match whole words first, then letters inside the words that changed. This
// keeps highlights local even in long paragraphs with a very large edit count.
const alignGraphemes = (left: string[], right: string[]): { pairs: MatchPair[]; gaps: TextGap[] } => {
  const a = groupWords(left);
  const b = groupWords(right);
  const pairs: MatchPair[] = [];
  const gaps: TextGap[] = [];

  const refineGap = (oldFrom: number, oldTo: number, newFrom: number, newTo: number) => {
    if (oldFrom === oldTo && newFrom === newTo) return;
    const oldPart = left.slice(oldFrom, oldTo);
    const newPart = right.slice(newFrom, newTo);
    gaps.push({ oldText: oldPart.join(''), newText: newPart.join('') });
    if (!oldPart.length || !newPart.length) return;
    const inner = matchSequences(oldPart, newPart, 1500);
    // Unrelated words share a few letters by chance; matching those is noise.
    if ((2 * inner.length) / (oldPart.length + newPart.length) < 0.4) return;
    inner.forEach(({ oi, ni }) => pairs.push({ oi: oldFrom + oi, ni: newFrom + ni }));
  };

  let oldWord = 0;
  let newWord = 0;
  for (const { oi, ni } of matchSequences(a.words, b.words)) {
    refineGap(a.starts[oldWord], a.starts[oi], b.starts[newWord], b.starts[ni]);
    const length = a.starts[oi + 1] - a.starts[oi];
    for (let k = 0; k < length; k++) pairs.push({ oi: a.starts[oi] + k, ni: b.starts[ni] + k });
    oldWord = oi + 1;
    newWord = ni + 1;
  }
  refineGap(a.starts[oldWord], left.length, b.starts[newWord], right.length);
  return { pairs, gaps };
};

const CHARACTER_NAMES: Record<string, string> = {
  ' ': 'space',
  '\t': 'tab',
  '\u00A0': 'non-breaking space',
  '\u00AD': 'soft hyphen',
  '\u200B': 'zero-width space',
  '\u200C': 'zero-width non-joiner',
  '\u200D': 'zero-width joiner',
  '\u200E': 'left-to-right mark',
  '\u200F': 'right-to-left mark',
  '\u2060': 'word joiner',
  '\uFEFF': 'byte order mark',
};

const nameCharacter = (character: string): string =>
  CHARACTER_NAMES[character] ??
  'U+' + character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0');

// Invisible characters are written out so the change list can be read.
const toReadableText = (text: string): string =>
  text.replace(/(?! )[\s\p{Cf}]/gu, (character) =>
    character === '\u200D' ? character : `[${nameCharacter(character)}]`
  );

const quoteForList = (text: string, marker: string): string => {
  if (marker && text === marker) return 'line break';
  const withBreaks = marker ? text.split(marker).join('⏎') : text;
  if (/^[\s\p{Cf}]+$/u.test(withBreaks)) {
    const names = Array.from(withBreaks, nameCharacter);
    return names.every((name) => name === names[0]) && names.length > 1
      ? `${names.length} × ${names[0]}`
      : names.join(' + ');
  }
  // Spaces at the edges are easy to miss inside quotes.
  return `"${toReadableText(withBreaks).replace(/^ +| +$/g, (edge) => '[space]'.repeat(edge.length))}"`;
};

const getFormattingTags = (html: string, text: string): string[] => {
  const tags: string[] = [];
  const trimmedText = text.trim();
  if (!trimmedText) return tags;
  const lower = html.toLowerCase();
  if (lower.includes('<b>') || lower.includes('<strong>')) tags.push('bold');
  if (lower.includes('<i>') || lower.includes('<em>')) tags.push('italic');
  if (lower.includes('<u>')) tags.push('underline');
  if (lower.includes('<s>') || lower.includes('<strike>'))
    tags.push('strikethrough');
  if (lower.includes('<sub>')) tags.push('subscript');
  if (lower.includes('<sup>')) tags.push('superscript');
  return tags;
};

const describeFormattingDiff = (
  word: string,
  oldHtml: string,
  newHtml: string
): string | null => {
  const oldFmt = getFormattingTags(oldHtml, word);
  const newFmt = getFormattingTags(newHtml, word);
  const added = newFmt.filter((f) => !oldFmt.includes(f));
  const removed = oldFmt.filter((f) => !newFmt.includes(f));
  const parts: string[] = [];
  if (added.length) parts.push(`${added.join(', ')} added in Changed Text`);
  if (removed.length)
    parts.push(`${removed.join(', ')} removed in Changed Text`);
  if (parts.length === 0) {
    if (!/<a\s/i.test(oldHtml + newHtml)) return null;
    parts.push('link changed');
  }
  return `"${toReadableText(word.trim())}" — ${parts.join('; ')}`;
};

const getFormattingChangeType = (
  oldHtml: string,
  newHtml: string,
  text: string
): ChangeType | null => {
  const oldFmt = getFormattingTags(oldHtml, text);
  const newFmt = getFormattingTags(newHtml, text);
  const added = newFmt.filter((f) => !oldFmt.includes(f));
  const removed = oldFmt.filter((f) => !newFmt.includes(f));
  const allChanges = [...added, ...removed];
  if (allChanges.length === 0) return null;
  if (allChanges.includes('bold')) return 'bold_change';
  if (allChanges.includes('italic')) return 'italic_change';
  if (allChanges.includes('underline')) return 'underline_change';
  if (allChanges.includes('strikethrough')) return 'strikethrough_change';
  return 'other_formatting_change';
};

const isWhitespaceOnly = (value: string): boolean => /^\s+$/.test(value);

const buildDiffSegments = (() => {
  const buildSegments = (
    tokens: HtmlToken[],
    inLcs: boolean[],
    changeTypes: (ChangeType | undefined)[]
  ): WordSegment[] => {
    const segments: WordSegment[] = [];
    let currentText = '';
    let currentHtml = '';
    let currentHighlighted = false;
    let currentChangeType: ChangeType | undefined = undefined;

    for (let index = 0; index < tokens.length; index++) {
      const highlighted = !inLcs[index];
      const changeType = changeTypes[index];

      if (index === 0) {
        currentHighlighted = highlighted;
        currentChangeType = changeType;
        currentText = tokens[index].text;
        currentHtml = tokens[index].html;
      } else if (
        highlighted === currentHighlighted &&
        changeType === currentChangeType
      ) {
        currentText += tokens[index].text;
        currentHtml += tokens[index].html;
      } else {
        segments.push({
          text: currentText,
          html: currentHtml,
          highlighted: currentHighlighted,
          changeType: currentChangeType,
        });
        currentText = tokens[index].text;
        currentHtml = tokens[index].html;
        currentHighlighted = highlighted;
        currentChangeType = changeType;
      }
    }

    if (currentText) {
      segments.push({
        text: currentText,
        html: currentHtml,
        highlighted: currentHighlighted,
        changeType: currentChangeType,
      });
    }

    return segments;
  };
  return buildSegments;
})();

// Compares two lines strictly: no Unicode folding, and no space is ignored.
const computeCharacterDiff = (
  oldLine: HtmlLine,
  newLine: HtmlLine,
  marker = ''
): {
  oldSegments: WordSegment[];
  newSegments: WordSegment[];
  explanations: { description: string; type: DiffExplanation['type'] }[];
} => {
  const oldTokens = tokenizeHtmlLine(oldLine.html);
  const newTokens = tokenizeHtmlLine(newLine.html);
  const { pairs, gaps } = alignGraphemes(
    oldTokens.map((token) => token.text),
    newTokens.map((token) => token.text)
  );

  const typeOf = (token: HtmlToken): ChangeType =>
    token.text === marker
      ? 'line_break_change'
      : isWhitespaceOnly(token.text)
        ? 'spacing_change'
        : 'text_change';

  // Everything counts as changed until it is matched.
  const oldSame: boolean[] = Array(oldTokens.length).fill(false);
  const newSame: boolean[] = Array(newTokens.length).fill(false);
  const oldTypes: (ChangeType | undefined)[] = oldTokens.map(typeOf);
  const newTypes: (ChangeType | undefined)[] = newTokens.map(typeOf);

  const formattingRuns: { oi: number; ni: number; type: ChangeType; text: string; oldHtml: string; newHtml: string }[] = [];

  for (const { oi, ni } of pairs) {
    const oldToken = oldTokens[oi];
    const newToken = newTokens[ni];
    if (oldToken.html === newToken.html || isWhitespaceOnly(oldToken.text)) {
      oldSame[oi] = true;
      newSame[ni] = true;
      oldTypes[oi] = undefined;
      newTypes[ni] = undefined;
      continue;
    }
    const type =
      getFormattingChangeType(oldToken.html, newToken.html, oldToken.text) ?? 'other_formatting_change';
    oldTypes[oi] = type;
    newTypes[ni] = type;

    const run = formattingRuns[formattingRuns.length - 1];
    const between = run ? oldTokens.slice(run.oi + 1, oi).map((token) => token.text).join('') : '';
    if (
      run &&
      run.type === type &&
      oi - run.oi === ni - run.ni &&
      (between === '' || isWhitespaceOnly(between))
    ) {
      run.text += between + oldToken.text;
      run.oldHtml += oldToken.html;
      run.newHtml += newToken.html;
      run.oi = oi;
      run.ni = ni;
    } else {
      formattingRuns.push({ oi, ni, type, text: oldToken.text, oldHtml: oldToken.html, newHtml: newToken.html });
    }
  }

  const explanations: { description: string; type: DiffExplanation['type'] }[] = [];
  for (const { oldText, newText } of gaps) {
    const description = oldText && newText
      ? `${quoteForList(oldText, marker)} changed to ${quoteForList(newText, marker)}`
      : oldText
        ? `${quoteForList(oldText, marker)} removed`
        : `${quoteForList(newText, marker)} added`;
    explanations.push({ description, type: 'text_change' });
  }
  for (const run of formattingRuns) {
    const description = describeFormattingDiff(run.text, run.oldHtml, run.newHtml);
    if (description) explanations.push({ description, type: 'formatting_change' });
  }

  return {
    oldSegments: buildDiffSegments(oldTokens, oldSame, oldTypes),
    newSegments: buildDiffSegments(newTokens, newSame, newTypes),
    explanations,
  };
};

// ── Line similarity: used only to decide which edited lines belong together ──

interface LineProfile {
  characters: string[];
  bigrams: Map<string, number>;
  size: number;
}

const profileText = (text: string): LineProfile => {
  const characters = Array.from(text);
  const bigrams = new Map<string, number>();
  for (let k = 0; k + 1 < characters.length; k++) {
    const key = characters[k] + characters[k + 1];
    bigrams.set(key, (bigrams.get(key) ?? 0) + 1);
  }
  return { characters, bigrams, size: Math.max(0, characters.length - 1) };
};

// 0 = nothing in common, 1 = same text.
const similarity = (a: LineProfile, b: LineProfile): number => {
  const [small, large] = a.bigrams.size <= b.bigrams.size ? [a, b] : [b, a];
  let shared = 0;
  small.bigrams.forEach((count, key) => {
    shared += Math.min(count, large.bigrams.get(key) ?? 0);
  });
  const dice = a.size + b.size === 0 ? 0 : (2 * shared) / (a.size + b.size);

  // Very short lines ("No" / "N0") have too few letter pairs to judge by.
  const x = a.characters;
  const y = b.characters;
  const shortest = Math.min(x.length, y.length);
  let edges = 0;
  while (edges < shortest && x[edges] === y[edges]) edges++;
  let tail = 0;
  while (edges + tail < shortest && x[x.length - 1 - tail] === y[y.length - 1 - tail]) tail++;
  return Math.max(dice, (edges + tail) / Math.max(1, x.length, y.length));
};

interface IndexedLine {
  line: HtmlLine;
  idx: number;
}

type AlignmentStep = { left: IndexedLine[]; right: IndexedLine[] };

const MAX_JOINED_LINES = 8;

// Finds the best pairing for a block of edited lines: a line may be paired with
// its edited version, added, removed, or split into / joined from several lines.
const alignLines = (a: IndexedLine[], b: IndexedLine[]): AlignmentStep[] => {
  const m = a.length;
  const n = b.length;
  if (m === 0 || n === 0) {
    return [
      ...a.map((line) => ({ left: [line], right: [] })),
      ...b.map((line) => ({ left: [], right: [line] })),
    ];
  }
  if (m * n > 4_000_000) {
    // Far too large to search: pair the lines in order.
    return Array.from({ length: Math.max(m, n) }, (_, k) => ({
      left: a.slice(k, k + 1),
      right: b.slice(k, k + 1),
    }));
  }

  const isBlank = (line: IndexedLine) => line.line.text.length === 0;
  const joinedText = (lines: IndexedLine[]) =>
    lines.filter((line) => !isBlank(line)).map((line) => line.line.text).join(' ');

  const filledA = a.filter((line) => !isBlank(line));
  const filledB = b.filter((line) => !isBlank(line));
  const wholeBlock = [{ left: a, right: b }];
  const joinedA = joinedText(a);
  const joinedB = joinedText(b);
  // Same words, only wrapped at different places.
  if (joinedA && joinedA === joinedB && filledA.some((line, k) => line.line.text !== filledB[k]?.line.text)) {
    return wholeBlock;
  }

  const profilesA = a.map((line) => profileText(line.line.text));
  const profilesB = b.map((line) => profileText(line.line.text));
  const width = n + 1;
  const score = new Float32Array((m + 1) * width);
  // 1 = left only, 2 = right only, 3 = pair, 10+k = one to k, 30+k = k to one.
  const step = new Uint8Array((m + 1) * width);
  const band = Math.max(60, Math.ceil(150_000 / m));
  const allowJoins = m * n <= 2500;

  for (let i = 0; i <= m; i++) {
    for (let j = 0; j <= n; j++) {
      if (i === 0 && j === 0) continue;
      let best = -1;
      let bestStep = 0;
      const consider = (value: number, kind: number) => {
        if (value > best + 1e-6) {
          best = value;
          bestStep = kind;
        }
      };
      if (j > 0) consider(score[i * width + j - 1], 2);
      if (i > 0) consider(score[(i - 1) * width + j], 1);
      if (i > 0 && j > 0) {
        const blankA = isBlank(a[i - 1]);
        const blankB = isBlank(b[j - 1]);
        const before = score[(i - 1) * width + j - 1];
        if (blankA && blankB) {
          consider(before + 0.05, 3);
        } else if (!blankA && !blankB) {
          const near = Math.abs(j - (i * n) / m) <= band;
          const alike = near ? similarity(profilesA[i - 1], profilesB[j - 1]) : 0;
          // Unrelated lines are still shown side by side when nothing fits better.
          consider(before + (alike >= 0.35 ? alike : 0.01), 3);

          if (allowJoins) {
            for (let k = 2; k <= Math.min(MAX_JOINED_LINES, j); k++) {
              if (isBlank(b[j - k])) continue;
              const alikeJoined = similarity(profilesA[i - 1], profileText(joinedText(b.slice(j - k, j))));
              if (alikeJoined >= 0.6) consider(score[(i - 1) * width + j - k] + alikeJoined, 10 + k);
            }
            for (let k = 2; k <= Math.min(MAX_JOINED_LINES, i); k++) {
              if (isBlank(a[i - k])) continue;
              const alikeJoined = similarity(profileText(joinedText(a.slice(i - k, i))), profilesB[j - 1]);
              if (alikeJoined >= 0.6) consider(score[(i - k) * width + j - 1] + alikeJoined, 30 + k);
            }
          }
        }
      }
      score[i * width + j] = best;
      step[i * width + j] = bestStep;
    }
  }

  // Re-wrapped and lightly edited text: the block as a whole matches much
  // better than any line-by-line pairing does.
  if (filledA.length > 0 && filledB.length > 0 && filledA.length + filledB.length > 2) {
    const together = similarity(profileText(joinedA), profileText(joinedB));
    const separate = score[m * width + n] / Math.max(filledA.length, filledB.length);
    if (together >= 0.9 && together > separate + 0.3) return wholeBlock;
  }

  const steps: AlignmentStep[] = [];
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    const kind = step[i * width + j];
    const takeLeft = kind === 2 ? 0 : kind > 30 ? kind - 30 : 1;
    const takeRight = kind === 1 ? 0 : kind > 10 && kind < 30 ? kind - 10 : 1;
    steps.push({ left: a.slice(i - takeLeft, i), right: b.slice(j - takeRight, j) });
    i -= takeLeft;
    j -= takeRight;
  }
  return steps.reverse();
};

// A private-use character that does not occur in either text.
const pickLineBreakMarker = (text: string): string => {
  for (let codePoint = 0xE000; codePoint <= 0xF8FF; codePoint++) {
    const candidate = String.fromCodePoint(codePoint);
    if (!text.includes(candidate)) return candidate;
  }
  for (let codePoint = 0xF0000; codePoint <= 0xFFFFD; codePoint++) {
    const candidate = String.fromCodePoint(codePoint);
    if (!text.includes(candidate)) return candidate;
  }
  throw new Error('Unable to allocate an internal line-break marker.');
};

// data-raw holds what must be copied instead of the visible marker.
export const BREAK_SYMBOL_HTML = '<span data-raw="" aria-label="line break">↵</span>';

export const computeDiff = (leftHtml: string, rightHtml: string): DiffResult => {
  const leftLines = htmlToLines(leftHtml);
  const rightLines = htmlToLines(rightHtml);
  const marker = pickLineBreakMarker([...leftLines, ...rightLines].map((line) => line.text).join(''));

  const left: DiffLine[] = [];
  const right: DiffLine[] = [];
  const explanations: DiffExplanation[] = [];

  const pushRow = (
    type: DiffLine['type'],
    leftLine: IndexedLine | null,
    rightLine: IndexedLine | null,
    segments?: { oldSegments: WordSegment[]; newSegments: WordSegment[] }
  ) => {
    const toDiffLine = (source: IndexedLine | null, wordSegments?: WordSegment[]): DiffLine => ({
      type,
      text: source?.line.text ?? '',
      html: source?.line.html ?? '',
      lineNumber: source ? source.idx + 1 : null,
      ...(wordSegments ? { wordSegments } : {}),
    });
    left.push(toDiffLine(leftLine, segments?.oldSegments));
    right.push(toDiffLine(rightLine, segments?.newSegments));
  };

  const explain = (
    source: IndexedLine,
    side: 'left' | 'right',
    description: string,
    type: DiffExplanation['type']
  ) => explanations.push({ line: source.idx + 1, side, description, type });

  const emitPair = (oldLine: IndexedLine, newLine: IndexedLine) => {
    if (oldLine.line.html !== newLine.line.html) {
      const diff = computeCharacterDiff(oldLine.line, newLine.line);
      if ([...diff.oldSegments, ...diff.newSegments].some((segment) => segment.highlighted)) {
        pushRow('modified', oldLine, newLine, diff);
        diff.explanations.forEach((item) => explain(oldLine, 'left', item.description, item.type));
        return;
      }
    }
    pushRow('unchanged', oldLine, newLine);
  };

  const joinLines = (lines: IndexedLine[]): HtmlLine => ({
    text: lines.map((line) => line.line.text).join(marker),
    html: lines.map((line) => line.line.html).join(marker),
  });
  const showBreaks = (segments: WordSegment[]): WordSegment[] =>
    segments.map((segment) => ({
      ...segment,
      text: segment.text.split(marker).join('\n'),
      html: segment.html.split(marker).join(segment.highlighted ? BREAK_SYMBOL_HTML + '<br>' : '<br>'),
    }));

  // Lines that were split or joined are compared together in one row.
  const emitJoined = (oldLines: IndexedLine[], newLines: IndexedLine[]) => {
    const oldJoined = joinLines(oldLines);
    const newJoined = joinLines(newLines);
    const diff = computeCharacterDiff(oldJoined, newJoined, marker);
    const toRow = (lines: IndexedLine[], joined: HtmlLine): IndexedLine => ({
      idx: lines[0].idx,
      line: {
        text: joined.text.split(marker).join('\n'),
        html: joined.html.split(marker).join('<br>'),
      },
    });
    pushRow('line_break_change', toRow(oldLines, oldJoined), toRow(newLines, newJoined), {
      oldSegments: showBreaks(diff.oldSegments),
      newSegments: showBreaks(diff.newSegments),
    });
    diff.explanations.forEach((item) => explain(oldLines[0], 'left', item.description, item.type));
  };

  const emitBlock = (oldBlock: IndexedLine[], newBlock: IndexedLine[]) => {
    for (const stepItem of alignLines(oldBlock, newBlock)) {
      const [oldLine] = stepItem.left;
      const [newLine] = stepItem.right;
      if (stepItem.left.length > 1 || stepItem.right.length > 1) {
        emitJoined(stepItem.left, stepItem.right);
      } else if (oldLine && newLine) {
        emitPair(oldLine, newLine);
      } else if (oldLine) {
        const blank = oldLine.line.text.length === 0;
        pushRow(blank ? 'line_break_change' : 'removed', oldLine, null);
        explain(oldLine, 'left', blank ? 'Blank line removed' : `Line removed: "${toReadableText(oldLine.line.text)}"`, 'line_removed');
      } else if (newLine) {
        const blank = newLine.line.text.length === 0;
        pushRow(blank ? 'line_break_change' : 'added', null, newLine);
        explain(newLine, 'right', blank ? 'Blank line added' : `Line added: "${toReadableText(newLine.line.text)}"`, 'line_added');
      }
    }
  };

  // Lines with the same text anchor the comparison. Blank lines never do:
  // they look alike everywhere and would split the text at the wrong place.
  const indexed = (lines: HtmlLine[]): IndexedLine[] => lines.map((line, idx) => ({ line, idx }));
  const oldAll = indexed(leftLines);
  const newAll = indexed(rightLines);
  const oldFilled = oldAll.filter((item) => item.line.text.length > 0);
  const newFilled = newAll.filter((item) => item.line.text.length > 0);

  let oldNext = 0;
  let newNext = 0;
  for (const { oi, ni } of matchSequences(
    oldFilled.map((item) => item.line.text),
    newFilled.map((item) => item.line.text)
  )) {
    const oldIndex = oldFilled[oi].idx;
    const newIndex = newFilled[ni].idx;
    emitBlock(oldAll.slice(oldNext, oldIndex), newAll.slice(newNext, newIndex));
    emitPair(oldAll[oldIndex], newAll[newIndex]);
    oldNext = oldIndex + 1;
    newNext = newIndex + 1;
  }
  emitBlock(oldAll.slice(oldNext), newAll.slice(newNext));

  return { left, right, explanations };
};
