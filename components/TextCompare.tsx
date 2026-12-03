import { Button, Label } from 'react-aria-components';
import React, { useCallback, useRef, useState } from 'react';

type ChangeType =
  | 'text_change'
  | 'bold_change'
  | 'italic_change'
  | 'underline_change'
  | 'strikethrough_change'
  | 'spacing_change'
  | 'line_break_change'
  | 'other_formatting_change';

interface WordSegment {
  text: string;
  html: string;
  highlighted: boolean;
  changeType?: ChangeType;
}

interface DiffLine {
  type: 'added' | 'removed' | 'unchanged' | 'modified' | 'line_break_change';
  text: string;
  html: string;
  lineNumber: number | null;
  wordSegments?: WordSegment[];
}

interface DiffExplanation {
  line: number;
  description: string;
  type: 'text_change' | 'formatting_change' | 'line_added' | 'line_removed';
}

interface DiffResult {
  left: DiffLine[];
  right: DiffLine[];
  explanations: DiffExplanation[];
}

interface HtmlLine {
  text: string;
  html: string;
}

interface HtmlToken {
  text: string;
  html: string;
}

const ALLOWED_TAGS = new Set([
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'strike',
  'sub',
  'sup',
]);

const SKIP_TAGS = new Set([
  'style',
  'script',
  'head',
  'meta',
  'link',
  'title',
  'html',
  'body',
  'colgroup',
  'col',
  'o:p',
]);

const rtfToHtml = (rtf: string): string => {
  interface FmtState {
    bold: boolean;
    italic: boolean;
    underline: boolean;
    strike: boolean;
    uc: number;
    fontId: number;
    hyperlinkUrl: string | null;
  }
  const defaultFmt = (): FmtState => ({
    bold: false,
    italic: false,
    underline: false,
    strike: false,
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
          if (pNum !== null) fmt.fontId = pNum;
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
        if (seg.fmt.hyperlinkUrl) t = `<a href="${seg.fmt.hyperlinkUrl.replace(/"/g, '&quot;')}">${t}</a>`;
      }
      return t;
    });
    html += wrappedParts.join('<br>');
  }

  html = html.replace(
 /\*\s*HYPERLINK\s*"[^"]*"/gi,
 ''
);
html = html.replace(
 /HYPERLINK\s*"[^"]*"/gi,
 ''
);
html = html.replace(
 /(https?:\/\/[^\s]+)\s+\1/gi,
 '$1'
);
return html.trim();
};

const sanitizeHtml = (html: string): string => {
  // Extract class-based CSS rules before stripping (Excel uses <style> blocks)
  const classStyles: Record<string, Record<string, string>> = {};
  const styleBlockRe = /<style[^>]*>([\s\S]*?)<\/style>/gi;
  let sbMatch: RegExpExecArray | null;
  while ((sbMatch = styleBlockRe.exec(html)) !== null) {
    const css = sbMatch[1].replace(/<!--/g, '').replace(/-->/g, '');
    const ruleRe = /\.([a-zA-Z_][\w]*)\s*\{([^}]*)\}/g;
    let rMatch: RegExpExecArray | null;
    while ((rMatch = ruleRe.exec(css)) !== null) {
      const cls = rMatch[1];
      const props: Record<string, string> = {};
      rMatch[2].split(';').forEach((decl) => {
        const idx = decl.indexOf(':');
        if (idx > 0) {
          const prop = decl.substring(0, idx).trim();
          const val = decl.substring(idx + 1).trim();
          if (prop && val) props[prop] = val;
        }
      });
      classStyles[cls] = { ...classStyles[cls], ...props };
    }
  }

  // Convert Word HYPERLINK field codes (inside conditional comments) to <a> tags
  // before comments are stripped. Word encodes hyperlinks as:
  //   <!--[if supportFields]>...HYPERLINK "url"...field-separator...<![endif]-->
  //   <span style="underline">display text</span>
  //   <!--[if supportFields]>...field-end...<![endif]-->
  const withHyperlinks = html.replace(
    /<!--\[if\s+supportFields\]>([\s\S]*?)<!\[endif\]-->([\s\S]*?)<!--\[if\s+supportFields\]>([\s\S]*?)<!\[endif\]-->/gi,
    (_match, fieldBegin: string, content: string, fieldEnd: string) => {
      const urlMatch = fieldBegin.match(/HYPERLINK\s+"([^"]+)"/i);
      if (urlMatch && /field-end/i.test(fieldEnd)) {
        return `<a href="${urlMatch[1]}">${content}</a>`;
      }
      return content;
    }
  );

  const stripped = withHyperlinks
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<head[^>]*>[\s\S]*?<\/head>/gi, '');

  const tmp = document.createElement('div');
  tmp.innerHTML = stripped;

  // Apply extracted class styles as inline styles so cleanNode can detect them
  if (Object.keys(classStyles).length > 0) {
    tmp.querySelectorAll('*').forEach((el) => {
      const htmlEl = el as HTMLElement;
      htmlEl.classList.forEach((cls) => {
        const rules = classStyles[cls];
        if (rules) {
          Object.entries(rules).forEach(([prop, val]) => {
            htmlEl.style.setProperty(prop, val);
          });
        }
      });
    });
  }

  const cleanNode = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return (node.textContent ?? '').replace(/[ \t\r\n]+/g, ' ');
    }
    if (node.nodeType === Node.COMMENT_NODE) {
      return '';
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return '';
    }
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (SKIP_TAGS.has(tag)) return '';

    let childHtml = '';
    for (let c = 0; c < el.childNodes.length; c++) {
      childHtml += cleanNode(el.childNodes[c]);
    }

    if (tag === 'br') return '\x01';
    if (tag === 'a') {
      const href = el.getAttribute('href');
      if (href) {
        // Wrap in <u> since Tailwind's preflight resets link underlines
        const inner = /<u[\s>]/i.test(childHtml) ? childHtml : `<u>${childHtml}</u>`;
        return `<a href="${href.replace(/"/g, '&quot;')}">${inner}</a>`;
      }
      return childHtml;
    }
    if (ALLOWED_TAGS.has(tag)) {
      // Strip formatting tags that wrap only punctuation/symbols — common
      // VDI/Word artifact where formatting leaks to adjacent punctuation
      const innerText = childHtml.replace(/<[^>]+>/g, '');
      if (innerText.length > 0 && /^[\s\p{P}\p{S}]*$/u.test(innerText)) {
        return childHtml;
      }
      return `<${tag}>${childHtml}</${tag}>`;
    }
    if (tag === 'p' || tag === 'div') {
      return '\x01' + childHtml;
    }

    // Convert inline styles (from Sticky Notes, Excel, etc.) to HTML tags
    const style = el.style;
    let wrapped = childHtml;
    const isBold = style.fontWeight === 'bold' || parseInt(style.fontWeight) >= 700;
    const isItalic = style.fontStyle === 'italic';
    const isUnderline = !!(style.textDecoration?.includes('underline') || style.textDecorationLine?.includes('underline'));
    const isStrike = !!(style.textDecoration?.includes('line-through') || style.textDecorationLine?.includes('line-through'));

    if (isBold || isItalic || isUnderline || isStrike) {
      const hasOverridingChildren = Array.from(el.children).some((child) => {
        const cs = (child as HTMLElement).style;
        if (!cs) return false;
        if (isBold && cs.fontWeight !== '') return true;
        if (isItalic && cs.fontStyle !== '') return true;
        if ((isUnderline || isStrike) && (cs.textDecoration !== '' || cs.textDecorationLine !== '')) return true;
        return false;
      });

      if (hasOverridingChildren) {
        let smartHtml = '';
        for (let c = 0; c < el.childNodes.length; c++) {
          const child = el.childNodes[c];
          if (child.nodeType === Node.TEXT_NODE) {
            let t = (child.textContent ?? '').replace(/[ \t\r\n]+/g, ' ');
            if (t.trim()) {
              if (isBold) t = `<b>${t}</b>`;
              if (isItalic) t = `<i>${t}</i>`;
              if (isUnderline) t = `<u>${t}</u>`;
              if (isStrike) t = `<s>${t}</s>`;
            }
            smartHtml += t;
          } else {
            smartHtml += cleanNode(child);
          }
        }
        wrapped = smartHtml;
      } else {
        if (isBold) wrapped = `<b>${wrapped}</b>`;
        if (isItalic) wrapped = `<i>${wrapped}</i>`;
        if (isUnderline) wrapped = `<u>${wrapped}</u>`;
        if (isStrike) wrapped = `<s>${wrapped}</s>`;
      }
    }
    return wrapped;
  };

  let result = '';
  for (let c = 0; c < tmp.childNodes.length; c++) {
    result += cleanNode(tmp.childNodes[c]);
  }
  result = result
    .replace(/\t/g, ' ')
    .replace(/\u00A0/g, ' ')
    .replace(/ {2,}/g, (match) => {
      let out = '';
      for (let i = 0; i < match.length; i++) {
        out += i % 2 === 0 ? '\u00A0' : ' ';
      }
      return out;
    })
    .trim();
  // Collapse block markers with only whitespace between them into double <br> (empty line)
  // but keep single block markers as single <br>
  while (result.includes('\x01 \x01')) {
    result = result.split('\x01 \x01').join('\x01\x01');
  }
  if (result.startsWith('\x01')) result = result.slice(1).trimStart();
  if (result.endsWith('\x01')) result = result.slice(0, -1).trimEnd();
  result = result.split('\x01').join('<br>');
  // Normalize spaces at formatting tag boundaries to prevent visual double-spaces
  // Move trailing space/nbsp from inside closing tag to outside
  result = result.replace(/[\s\u00A0](<\/(?:b|i|u|s|strong|em)>)/g, '$1 ');
  // Move leading space/nbsp from inside opening tag to outside
  result = result.replace(/(<(?:b|i|u|s|strong|em)>)[\s\u00A0]/g, ' $1');
  // Collapse only runs of regular spaces (tag boundary artifacts)
  // Intentional multi-spaces use alternating \u00A0/space pattern and won't match
  result = result.replace(/ {2,}/g, ' ');
  return result;
};

const stripHtml = (html: string): string => {
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  return (tmp.textContent ?? '').replace(/\u00A0/g, ' ');
};

const LINE_SPLIT_MARKER = '\x00LINE\x00';

const htmlToLines = (html: string): HtmlLine[] => {
  // Pre-process: convert empty block elements (<div><br></div>, <p><br></p>,
  // empty <div></div>) into a single LINE_SPLIT_MARKER each, BEFORE the
  // general replacements.  This prevents one blank line from producing
  // two markers.
  const prepared = html
    .replace(/<div[^>]*>\s*<br\s*\/?>\s*<\/div>/gi, LINE_SPLIT_MARKER)
    .replace(/<p[^>]*>\s*<br\s*\/?>\s*<\/p>/gi, LINE_SPLIT_MARKER)
    .replace(/<div[^>]*>\s*<\/div>/gi, LINE_SPLIT_MARKER)
    .replace(/<p[^>]*>\s*<\/p>/gi, LINE_SPLIT_MARKER);

  // Now do the standard line-break replacements
  const withBreaks = prepared
    .replace(/<\/div>\s*<div[^>]*>/gi, LINE_SPLIT_MARKER)
    .replace(/<\/p>\s*<p[^>]*>/gi, LINE_SPLIT_MARKER)
    .replace(/<br\s*\/?>/gi, LINE_SPLIT_MARKER)
    .replace(/<div[^>]*>/gi, LINE_SPLIT_MARKER)
    .replace(/<\/?(?:div|p)[^>]*>/gi, '');

  const parts = withBreaks.split(LINE_SPLIT_MARKER);
  const mapped = parts.map((part) => {
    const clean = sanitizeHtml(part);
    return {
      html: clean,
      text: stripHtml(clean).trim().replace(/\u00A0/g, ' '),
    };
  });

  // Keep all interior empty lines (blank paragraphs).
  const result: HtmlLine[] = [];
  for (const line of mapped) {
    result.push(line);
  }
  if (result.length > 1 && result[0].text.length === 0 && result[0].html.length === 0) {
    result.shift();
  }
  return result;
};

const graphemeSegmenter =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null;

const splitIntoGraphemes = (value: string): string[] => {
  if (graphemeSegmenter) {
    return Array.from(
      graphemeSegmenter.segment(value),
      (part) => part.segment
    );
  }
  // Fallback for browsers without Intl.Segmenter: preserve Unicode code points.
  return Array.from(value);
};

const escapeHtmlText = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const tokenizeHtmlLine = (lineHtml: string): HtmlToken[] => {
  const tokens: HtmlToken[] = [];
  const tmp = document.createElement('div');
  tmp.innerHTML = lineHtml;

  const walkNode = (node: Node, wrapperOpen: string, wrapperClose: string) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const textContent = node.textContent ?? '';
      for (const character of splitIntoGraphemes(textContent)) {
        const safeCharacter = escapeHtmlText(character);
        const characterHtml = wrapperOpen
          ? wrapperOpen + safeCharacter + wrapperClose
          : safeCharacter;
        tokens.push({ text: character, html: characterHtml });
      }
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      const tag = el.tagName.toLowerCase();
      const attrs = el.attributes;
      let attrStr = '';
      for (let a = 0; a < attrs.length; a++) {
        attrStr += ' ' + attrs[a].name + '="' + attrs[a].value + '"';
      }
      const openTag = '<' + tag + attrStr + '>';
      const closeTag = '</' + tag + '>';
      const newOpen = wrapperOpen + openTag;
      const newClose = closeTag + wrapperClose;

      for (let c = 0; c < node.childNodes.length; c++) {
        walkNode(node.childNodes[c], newOpen, newClose);
      }
    }
  };

  for (let c = 0; c < tmp.childNodes.length; c++) {
    walkNode(tmp.childNodes[c], '', '');
  }

  // Keep one token per grapheme so spelling changes are highlighted locally.
  while (tokens.length > 0 && /^[\s\u00A0]+$/.test(tokens[0].text)) tokens.shift();
  while (tokens.length > 0 && /^[\s\u00A0]+$/.test(tokens[tokens.length - 1].text)) tokens.pop();

  return tokens;
};

const computeLCS = (left: string[], right: string[]): boolean[][] => {
  const m = left.length;
  const n = right.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array(n + 1).fill(0)
  );

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (left[i - 1] === right[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const inLCS: boolean[][] = [Array(m).fill(false), Array(n).fill(false)];

  let i = m;
  let j = n;
  while (i > 0 && j > 0) {
    if (left[i - 1] === right[j - 1]) {
      inLCS[0][i - 1] = true;
      inLCS[1][j - 1] = true;
      i--;
      j--;
    } else if (dp[i - 1][j] > dp[i][j - 1]) {
      i--;
    } else {
      j--;
    }
  }

  return inLCS;
};

// Myers shortest-edit-path matching keeps character-level comparison fast
// for long lines with only a few edits. Common prefixes and suffixes are
// matched first to reduce the work for long pasted paragraphs.
const computeCharacterLcsPairs = (
  left: string[],
  right: string[]
): { oi: number; ni: number }[] => {
  const matches: { oi: number; ni: number }[] = [];
  let prefix = 0;

  while (
    prefix < left.length &&
    prefix < right.length &&
    left[prefix] === right[prefix]
  ) {
    matches.push({ oi: prefix, ni: prefix });
    prefix++;
  }

  let suffix = 0;
  while (
    prefix + suffix < left.length &&
    prefix + suffix < right.length &&
    left[left.length - 1 - suffix] === right[right.length - 1 - suffix]
  ) {
    suffix++;
  }

  const leftEnd = left.length - suffix;
  const rightEnd = right.length - suffix;
  const middleLeft = leftEnd - prefix;
  const middleRight = rightEnd - prefix;

  if (middleLeft > 0 && middleRight > 0) {
    // Bound trace memory for extremely different, very long paragraphs.
    const maxEditDistance = Math.min(middleLeft + middleRight, 1024);
    const offset = maxEditDistance + 1;
    const vector = new Int32Array(maxEditDistance * 2 + 3);
    vector.fill(-1);
    vector[offset + 1] = 0;

    const trace: Int32Array[] = [];
    let finalDistance = -1;

    for (let distance = 0; distance <= maxEditDistance; distance++) {
      let finished = false;

      for (let diagonal = -distance; diagonal <= distance; diagonal += 2) {
        const index = offset + diagonal;
        let x: number;

        if (
          diagonal === -distance ||
          (diagonal !== distance && vector[index - 1] < vector[index + 1])
        ) {
          x = vector[index + 1];
        } else {
          x = vector[index - 1] + 1;
        }

        let y = x - diagonal;
        while (
          x < middleLeft &&
          y < middleRight &&
          left[prefix + x] === right[prefix + y]
        ) {
          x++;
          y++;
        }

        vector[index] = x;
        if (x >= middleLeft && y >= middleRight) {
          finalDistance = distance;
          finished = true;
          break;
        }
      }

      trace.push(vector.slice());
      if (finished) break;
    }

    if (finalDistance >= 0) {
      let x = middleLeft;
      let y = middleRight;
      const middleMatches: { oi: number; ni: number }[] = [];

      for (let distance = finalDistance; distance >= 0; distance--) {
        const currentVector = trace[distance];
        const diagonal = x - y;
        const index = offset + diagonal;
        const previousDiagonal =
          diagonal === -distance ||
          (diagonal !== distance &&
            currentVector[index - 1] < currentVector[index + 1])
            ? diagonal + 1
            : diagonal - 1;

        const previousX = currentVector[offset + previousDiagonal];
        const previousY = previousX - previousDiagonal;

        while (x > previousX && y > previousY) {
          middleMatches.push({
            oi: prefix + x - 1,
            ni: prefix + y - 1,
          });
          x--;
          y--;
        }

        x = previousX;
        y = previousY;
      }

      matches.push(...middleMatches.reverse());
    }
    // If the safety limit is reached, keep the exact common prefix/suffix.
  }

  for (let i = suffix; i > 0; i--) {
    matches.push({
      oi: left.length - i,
      ni: right.length - i,
    });
  }

  return matches;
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
  if (parts.length === 0) return null;
  return `"${word.trim()}" — ${parts.join('; ')}`;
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

const computeCharacterDiff = (
  oldLine: HtmlLine,
  newLine: HtmlLine
): {
  oldSegments: WordSegment[];
  newSegments: WordSegment[];
  explanations: string[];
} => {
  const oldTokens = tokenizeHtmlLine(oldLine.html);
  const newTokens = tokenizeHtmlLine(newLine.html);

  const isWsOnly = (value: string): boolean => /^[\s\u00A0]+$/.test(value);
  const wsLength = (value: string): number =>
    value.replace(/\u00A0/g, ' ').length;
  const normalizeForLCS = (value: string): string =>
    isWsOnly(value)
      ? ' '
      : value.replace(/[\u200B-\u200F\u2028\u2029\uFEFF]/g, '');

  const oldTexts = oldTokens.map((token) => normalizeForLCS(token.text));
  const newTexts = newTokens.map((token) => normalizeForLCS(token.text));
  const m = oldTexts.length;
  const n = newTexts.length;

  const oldInLCS = Array(m).fill(false);
  const newInLCS = Array(n).fill(false);
  const explanations: string[] = [];
  const formattingPairs: { oi: number; ni: number }[] = [];

  // Match individual graphemes, not whole words.
  const lcsPairs = computeCharacterLcsPairs(oldTexts, newTexts);
  for (const { oi, ni } of lcsPairs) {
    if (oldTokens[oi].html === newTokens[ni].html) {
      oldInLCS[oi] = true;
      newInLCS[ni] = true;
    } else {
      formattingPairs.push({ oi, ni });
    }
  }

  const oldTokenChangeTypes: (ChangeType | undefined)[] = Array(m).fill(undefined);
  const newTokenChangeTypes: (ChangeType | undefined)[] = Array(n).fill(undefined);
  const matchedOldIndices = new Set(formattingPairs.map((pair) => pair.oi));
  const matchedNewIndices = new Set(formattingPairs.map((pair) => pair.ni));

  // Keep formatting and whitespace changes separate from spelling changes.
  for (const { oi, ni } of formattingPairs) {
    const character = oldTokens[oi].text;

    if (isWsOnly(character)) {
      if (wsLength(oldTokens[oi].text) !== wsLength(newTokens[ni].text)) {
        oldTokenChangeTypes[oi] = 'spacing_change';
        newTokenChangeTypes[ni] = 'spacing_change';
      } else {
        oldInLCS[oi] = true;
        newInLCS[ni] = true;
      }
      continue;
    }

    const formattingChange = getFormattingChangeType(
      oldTokens[oi].html,
      newTokens[ni].html,
      character
    );
    oldTokenChangeTypes[oi] = formattingChange ?? 'other_formatting_change';
    newTokenChangeTypes[ni] = formattingChange ?? 'other_formatting_change';
  }

  // Pair unmatched spaces so spacing edits are not mistaken for spelling edits.
  const unmatchedOldWhitespace: number[] = [];
  const unmatchedNewWhitespace: number[] = [];

  for (let index = 0; index < m; index++) {
    if (
      !oldInLCS[index] &&
      !matchedOldIndices.has(index) &&
      isWsOnly(oldTokens[index].text)
    ) {
      unmatchedOldWhitespace.push(index);
    }
  }
  for (let index = 0; index < n; index++) {
    if (
      !newInLCS[index] &&
      !matchedNewIndices.has(index) &&
      isWsOnly(newTokens[index].text)
    ) {
      unmatchedNewWhitespace.push(index);
    }
  }

  const pairedWhitespace = Math.min(
    unmatchedOldWhitespace.length,
    unmatchedNewWhitespace.length
  );
  for (let index = 0; index < pairedWhitespace; index++) {
    const oi = unmatchedOldWhitespace[index];
    const ni = unmatchedNewWhitespace[index];

    if (wsLength(oldTokens[oi].text) !== wsLength(newTokens[ni].text)) {
      oldTokenChangeTypes[oi] = 'spacing_change';
      newTokenChangeTypes[ni] = 'spacing_change';
    } else {
      oldInLCS[oi] = true;
      newInLCS[ni] = true;
    }
  }

  for (let index = pairedWhitespace; index < unmatchedOldWhitespace.length; index++) {
    oldTokenChangeTypes[unmatchedOldWhitespace[index]] = 'spacing_change';
  }
  for (let index = pairedWhitespace; index < unmatchedNewWhitespace.length; index++) {
    newTokenChangeTypes[unmatchedNewWhitespace[index]] = 'spacing_change';
  }

  // Every remaining unmatched non-space grapheme is a local text change.
  for (let index = 0; index < m; index++) {
    if (
      !oldInLCS[index] &&
      !matchedOldIndices.has(index) &&
      !isWsOnly(oldTokens[index].text)
    ) {
      oldTokenChangeTypes[index] = 'text_change';
    }
  }
  for (let index = 0; index < n; index++) {
    if (
      !newInLCS[index] &&
      !matchedNewIndices.has(index) &&
      !isWsOnly(newTokens[index].text)
    ) {
      newTokenChangeTypes[index] = 'text_change';
    }
  }

  // Merge adjacent formatting-only character edits into readable explanations.
  const formattingRuns: {
    lastOi: number;
    lastNi: number;
    changeType: ChangeType | undefined;
    text: string;
    oldHtml: string;
    newHtml: string;
  }[] = [];

  for (const { oi, ni } of formattingPairs) {
    const character = oldTokens[oi].text;
    if (isWsOnly(character)) continue;

    const changeType = oldTokenChangeTypes[oi];
    const previous = formattingRuns[formattingRuns.length - 1];

    if (
      previous &&
      previous.lastOi === oi - 1 &&
      previous.lastNi === ni - 1 &&
      previous.changeType === changeType
    ) {
      previous.lastOi = oi;
      previous.lastNi = ni;
      previous.text += character;
      previous.oldHtml += oldTokens[oi].html;
      previous.newHtml += newTokens[ni].html;
    } else {
      formattingRuns.push({
        lastOi: oi,
        lastNi: ni,
        changeType,
        text: character,
        oldHtml: oldTokens[oi].html,
        newHtml: newTokens[ni].html,
      });
    }
  }

  for (const run of formattingRuns) {
    const description = describeFormattingDiff(
      run.text,
      run.oldHtml,
      run.newHtml
    );
    if (description) explanations.push(description);
  }

  // Collect contiguous changed letters into words for easy-to-read explanations.
  const collectChangedTextRuns = (
    tokens: HtmlToken[],
    inLcs: boolean[],
    matchedIndices: Set<number>
  ): string[] => {
    const runs: string[] = [];
    let current = '';

    const flush = () => {
      const value = current.trim();
      if (value) runs.push(value);
      current = '';
    };

    for (let index = 0; index < tokens.length; index++) {
      if (
        !inLcs[index] &&
        !matchedIndices.has(index) &&
        !isWsOnly(tokens[index].text)
      ) {
        current += tokens[index].text;
      } else {
        flush();
      }
    }

    flush();
    return runs;
  };

  const removedRuns = collectChangedTextRuns(
    oldTokens,
    oldInLCS,
    matchedOldIndices
  );
  const addedRuns = collectChangedTextRuns(
    newTokens,
    newInLCS,
    matchedNewIndices
  );

  const pairedChanges = Math.min(removedRuns.length, addedRuns.length);
  for (let index = 0; index < pairedChanges; index++) {
    explanations.push(
      '"' + removedRuns[index] + '" changed to "' + addedRuns[index] + '"'
    );
  }
  for (let index = pairedChanges; index < removedRuns.length; index++) {
    explanations.push('"' + removedRuns[index] + '" removed');
  }
  for (let index = pairedChanges; index < addedRuns.length; index++) {
    explanations.push('"' + addedRuns[index] + '" added');
  }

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

  return {
    oldSegments: buildSegments(oldTokens, oldInLCS, oldTokenChangeTypes),
    newSegments: buildSegments(newTokens, newInLCS, newTokenChangeTypes),
    explanations,
  };
};

const computeDiff = (leftHtml: string, rightHtml: string): DiffResult => {
  const leftLines = htmlToLines(leftHtml);
  const rightLines = htmlToLines(rightHtml);

  // ── Quick check: if all non-empty content is the same (just different
  //    line breaks / blank paragraphs), treat the whole thing as a line-break
  //    change.  This prevents empty lines from acting as false LCS anchors
  //    that split the comparison at the wrong points.
  const leftNonEmptyLines = leftLines.filter((l) => l.text.length > 0);
  const rightNonEmptyLines = rightLines.filter((l) => l.text.length > 0);
  const stripZW = (s: string): string =>
    s.replace(/[\u200B-\u200F\u2028\u2029\uFEFF]/g, '');
  const normalizeWsGlobal = (s: string): string =>
    stripZW(s).replace(/[\s\u00A0]+/g, ' ').trim();
  const leftFullText = normalizeWsGlobal(
    leftNonEmptyLines.map((l) => l.text).join(' ')
  );
  const rightFullText = normalizeWsGlobal(
    rightNonEmptyLines.map((l) => l.text).join(' ')
  );

  const linesAreIdentical =
    leftLines.length === rightLines.length &&
    leftLines.every((l, i) => stripZW(l.html) === stripZW(rightLines[i].html));

  // Check whether the line *structure* actually differs (not just formatting).
  // If line count is the same and text per line matches, it's a formatting-only
  // change (bold/italic/etc.) — let the normal diff handle it.
  const lineStructureDiffers =
    leftLines.length !== rightLines.length ||
    leftLines.some((l, i) => normalizeWsGlobal(l.text) !== normalizeWsGlobal(rightLines[i].text));

  // ── Shared helpers for marker-based line-break handling ──
  // These are used by both the pre-check (same text, different breaks)
  // and emitChunk (misaligned lines with text + break changes).
  const LINE_BREAK_MARKER = '\u21B5'; // ↵
  const markerRe = new RegExp(LINE_BREAK_MARKER, 'g');

  const joinWithMarkers = (lines: HtmlLine[]): HtmlLine => {
    const textParts: string[] = [];
    const htmlParts: string[] = [];
    for (let i = 0; i < lines.length; i++) {
      if (i > 0) {
        textParts.push(LINE_BREAK_MARKER);
        htmlParts.push(LINE_BREAK_MARKER);
      }
      if (lines[i].text.length === 0) {
        // Empty line — represent as an extra marker
        textParts.push(LINE_BREAK_MARKER);
        htmlParts.push(LINE_BREAK_MARKER);
      } else {
        textParts.push(lines[i].text);
        htmlParts.push(lines[i].html);
      }
    }
    return { text: textParts.join(' '), html: htmlParts.join(' ') };
  };

  // Post-process: convert ↵ segments to line_break_change and render as <br>
  const processSegments = (segments: WordSegment[]): WordSegment[] =>
    segments.map((seg) => {
      if (!seg.text.includes(LINE_BREAK_MARKER)) return seg;
      if (seg.highlighted) {
        return {
          ...seg,
          changeType: 'line_break_change' as ChangeType,
          html: seg.html.replace(markerRe, '<br>'),
        };
      }
      return { ...seg, html: seg.html.replace(markerRe, '<br>') };
    });

  
  if (
    !linesAreIdentical &&
    leftFullText === rightFullText &&
    lineStructureDiffers
  ) {
    // Content is the same — only line breaks / blank paragraphs differ.
    // Use ↵ markers so the word-diff highlights ONLY break points.
    const left: DiffLine[] = [];
    const right: DiffLine[] = [];
    const explanations: DiffExplanation[] = [];

    const leftJoined = joinWithMarkers(leftLines);
    const rightJoined = joinWithMarkers(rightLines);
    const characterDiff = computeCharacterDiff(leftJoined, rightJoined);

    left.push({
      type: 'line_break_change',
      text: leftLines.map((l) => l.text).join('\n'),
      html: leftJoined.html,
      lineNumber: 1,
      wordSegments: processSegments(characterDiff.oldSegments),
    });
    right.push({
      type: 'line_break_change',
      text: rightLines.map((l) => l.text).join('\n'),
      html: rightJoined.html,
      lineNumber: 1,
      wordSegments: processSegments(characterDiff.newSegments),
    });

    return { left, right, explanations };
  }

  const leftKeys = leftLines.map((l) => stripZW(l.text).replace(/\u00A0/g, ' ').replace(/ +/g, ' '));
  const rightKeys = rightLines.map((l) => stripZW(l.text).replace(/\u00A0/g, ' ').replace(/ +/g, ' '));
  const inLCS = computeLCS(leftKeys, rightKeys);

  const left: DiffLine[] = [];
  const right: DiffLine[] = [];
  const explanations: DiffExplanation[] = [];

  const emitChunk = (
    leftChunk: { line: HtmlLine; idx: number }[],
    rightChunk: { line: HtmlLine; idx: number }[]
  ) => {
    if (leftChunk.length > 0 && rightChunk.length > 0) {
      // Filter out empty lines (blank paragraphs) for joining/comparison
      const leftNonEmpty = leftChunk.filter((c) => c.line.text.length > 0);
      const rightNonEmpty = rightChunk.filter((c) => c.line.text.length > 0);

      // If only empty lines differ (one side has extra blank paragraphs)
      if (leftNonEmpty.length === 0 && rightNonEmpty.length === 0) {
        // Both chunks are just empty lines — show as line break changes
        const maxLen = Math.max(leftChunk.length, rightChunk.length);
        for (let k = 0; k < maxLen; k++) {
          left.push({
            type: 'line_break_change',
            text: k < leftChunk.length ? leftChunk[k].line.text : '',
            html: k < leftChunk.length ? leftChunk[k].line.html : '',
            lineNumber: k < leftChunk.length ? leftChunk[k].idx + 1 : null,
          });
          right.push({
            type: 'line_break_change',
            text: k < rightChunk.length ? rightChunk[k].line.text : '',
            html: k < rightChunk.length ? rightChunk[k].line.html : '',
            lineNumber: k < rightChunk.length ? rightChunk[k].idx + 1 : null,
          });
        }
        return;
      }

      // Check if lines match 1:1 (same count and same text per line)
      const leftJoinedText = leftNonEmpty.map((c) => c.line.text).join(' ');
      const rightJoinedText = rightNonEmpty.map((c) => c.line.text).join(' ');
      const linesMatch =
        leftNonEmpty.length === rightNonEmpty.length &&
        leftNonEmpty.every(
          (c, k) => c.line.text === rightNonEmpty[k].line.text
        );

      // Normalize whitespace to detect line break changes even when spacing differs
      const normalizeWs = (s: string): string =>
        s.replace(/[\s\u00A0]+/g, ' ').trim();
      const isLineBreakChange =
        !linesMatch &&
        normalizeWs(leftJoinedText) === normalizeWs(rightJoinedText);

      if (isLineBreakChange) {
        // Line break change (possibly with spacing differences)
        // Join and do character-level diff — will only highlight spacing diffs, not words
        const leftJoined: HtmlLine = {
          text: leftJoinedText,
          html: leftNonEmpty.map((c) => c.line.html).join(' '),
        };
        const rightJoined: HtmlLine = {
          text: rightJoinedText,
          html: rightNonEmpty.map((c) => c.line.html).join(' '),
        };
        const characterDiff = computeCharacterDiff(leftJoined, rightJoined);
        const hasWordChanges = characterDiff.oldSegments.some(
          (s) =>
            s.changeType !== undefined &&
            s.changeType !== 'spacing_change' &&
            !/^[\s\u00A0]+$/.test(s.text)
        );

        if (hasWordChanges) {
          // Joined text matched after normalizing, but word diff found formatting/text changes
          // Show as line_break_change with word highlights
          left.push({
            type: 'line_break_change',
            text: leftJoinedText,
            html: leftJoined.html,
            lineNumber: leftChunk[0].idx + 1,
            wordSegments: characterDiff.oldSegments,
          });
          right.push({
            type: 'line_break_change',
            text: rightJoinedText,
            html: rightJoined.html,
            lineNumber: rightChunk[0].idx + 1,
            wordSegments: characterDiff.newSegments,
          });
        } else if (leftJoinedText === rightJoinedText) {
          // Pure line break change — no spacing or text diffs at all
          const maxLen = Math.max(leftChunk.length, rightChunk.length);
          for (let k = 0; k < maxLen; k++) {
            if (k < leftChunk.length) {
              left.push({
                type: 'line_break_change',
                text: leftChunk[k].line.text,
                html: leftChunk[k].line.html,
                lineNumber: leftChunk[k].idx + 1,
              });
            } else {
              left.push({
                type: 'line_break_change',
                text: '',
                html: '',
                lineNumber: null,
              });
            }
            if (k < rightChunk.length) {
              right.push({
                type: 'line_break_change',
                text: rightChunk[k].line.text,
                html: rightChunk[k].line.html,
                lineNumber: rightChunk[k].idx + 1,
              });
            } else {
              right.push({
                type: 'line_break_change',
                text: '',
                html: '',
                lineNumber: null,
              });
            }
          }
        } else {
          // Line break + spacing changes — show joined with spacing highlights
          left.push({
            type: 'line_break_change',
            text: leftJoinedText,
            html: leftJoined.html,
            lineNumber: leftChunk[0].idx + 1,
            wordSegments: characterDiff.oldSegments,
          });
          right.push({
            type: 'line_break_change',
            text: rightJoinedText,
            html: rightJoined.html,
            lineNumber: rightChunk[0].idx + 1,
            wordSegments: characterDiff.newSegments,
          });
        }

        for (const desc of characterDiff.explanations) {
          explanations.push({
            line: leftChunk[0].idx + 1,
            description: desc,
            type: desc.includes('changed to')
              ? 'text_change'
              : desc.includes('added in') || desc.includes('removed in')
                ? 'formatting_change'
                : 'text_change',
          });
        }
      } else {
        // Compare line alignment using graphemes (user-perceived characters),
        // not word counts. If line counts differ, or the joined paragraph has a
        // materially stronger character match than the same-index line pairs,
        // compare the whole changed block so spelling edits stay local.
        const characterSimilarity = (leftText: string, rightText: string): number => {
          const leftCharacters = splitIntoGraphemes(stripZW(leftText));
          const rightCharacters = splitIntoGraphemes(stripZW(rightText));
          const maxLength = Math.max(leftCharacters.length, rightCharacters.length);
          if (maxLength === 0) return 1;
          return computeCharacterLcsPairs(leftCharacters, rightCharacters).length / maxLength;
        };

        const leftJoinedMis = joinWithMarkers(leftNonEmpty.map((c) => c.line));
        const rightJoinedMis = joinWithMarkers(rightNonEmpty.map((c) => c.line));
        const joinedSimilarity = characterSimilarity(
          leftNonEmpty.map((c) => c.line.text).join(' '),
          rightNonEmpty.map((c) => c.line.text).join(' ')
        );

        let pairedMatches = 0;
        let pairedMaximum = 0;
        const pairedLineCount = Math.min(leftNonEmpty.length, rightNonEmpty.length);
        for (let k = 0; k < pairedLineCount; k++) {
          const leftText = stripZW(leftNonEmpty[k].line.text);
          const rightText = stripZW(rightNonEmpty[k].line.text);
          const leftLength = splitIntoGraphemes(leftText).length;
          const rightLength = splitIntoGraphemes(rightText).length;
          pairedMatches += computeCharacterLcsPairs(
            splitIntoGraphemes(leftText),
            splitIntoGraphemes(rightText)
          ).length;
          pairedMaximum += Math.max(leftLength, rightLength);
        }

        const pairedSimilarity =
          pairedMaximum === 0 ? 1 : pairedMatches / pairedMaximum;
        const shouldCompareTogether =
          leftNonEmpty.length !== rightNonEmpty.length ||
          joinedSimilarity > pairedSimilarity + 0.12;

        if (shouldCompareTogether) {
          const characterDiffMis = computeCharacterDiff(leftJoinedMis, rightJoinedMis);

          left.push({
            type: 'line_break_change',
            text: leftNonEmpty.map((c) => c.line.text).join('\\n'),
            html: leftJoinedMis.html,
            lineNumber: leftChunk[0].idx + 1,
            wordSegments: processSegments(characterDiffMis.oldSegments),
          });
          right.push({
            type: 'line_break_change',
            text: rightNonEmpty.map((c) => c.line.text).join('\\n'),
            html: rightJoinedMis.html,
            lineNumber: rightChunk[0].idx + 1,
            wordSegments: processSegments(characterDiffMis.newSegments),
          });

          for (const desc of characterDiffMis.explanations) {
            explanations.push({
              line: leftChunk[0].idx + 1,
              description: desc,
              type: desc.includes('changed to')
                ? 'text_change'
                : desc.includes('added in') || desc.includes('removed in')
                  ? 'formatting_change'
                  : 'text_change',
            });
          }
          return;
        }

        // Interleaving walk: process lines in original chunk order,
        // emitting empties as line_break_change, pairing non-empties
        // 1:1 for character diffs, and handling surplus lines as
        // removed/added when one side is exhausted.
        {
          let li = 0;
          let ri = 0;
          while (li < leftChunk.length || ri < rightChunk.length) {
            const lEmpty =
              li < leftChunk.length && leftChunk[li].line.text.length === 0;
            const rEmpty =
              ri < rightChunk.length && rightChunk[ri].line.text.length === 0;

            if (lEmpty && !rEmpty) {
              // Extra empty on left — line break change
              left.push({
                type: 'line_break_change',
                text: '',
                html: '',
                lineNumber: leftChunk[li].idx + 1,
              });
              right.push({
                type: 'line_break_change',
                text: '',
                html: '',
                lineNumber: null,
              });
              li++;
            } else if (rEmpty && !lEmpty) {
              // Extra empty on right — line break change
              left.push({
                type: 'line_break_change',
                text: '',
                html: '',
                lineNumber: null,
              });
              right.push({
                type: 'line_break_change',
                text: '',
                html: '',
                lineNumber: rightChunk[ri].idx + 1,
              });
              ri++;
            } else if (lEmpty && rEmpty) {
              // Both empty — matched, skip
              li++;
              ri++;
            } else if (li < leftChunk.length && ri < rightChunk.length) {
              // Both non-empty — compare
              const characterDiff = computeCharacterDiff(
                leftChunk[li].line,
                rightChunk[ri].line
              );
              left.push({
                type: 'modified',
                text: leftChunk[li].line.text,
                html: leftChunk[li].line.html,
                lineNumber: leftChunk[li].idx + 1,
                wordSegments: characterDiff.oldSegments,
              });
              right.push({
                type: 'modified',
                text: rightChunk[ri].line.text,
                html: rightChunk[ri].line.html,
                lineNumber: rightChunk[ri].idx + 1,
                wordSegments: characterDiff.newSegments,
              });
              for (const desc of characterDiff.explanations) {
                explanations.push({
                  line: leftChunk[li].idx + 1,
                  description: desc,
                  type: desc.includes('changed to')
                    ? 'text_change'
                    : desc.includes('added in') || desc.includes('removed in')
                      ? 'formatting_change'
                      : 'text_change',
                });
              }
              li++;
              ri++;
            } else if (li < leftChunk.length) {
              // Right side exhausted — remaining left lines
              const isEmpty = leftChunk[li].line.text.length === 0;
              left.push({
                type: isEmpty ? 'line_break_change' : 'removed',
                text: leftChunk[li].line.text,
                html: leftChunk[li].line.html,
                lineNumber: leftChunk[li].idx + 1,
              });
              right.push({
                type: isEmpty ? 'line_break_change' : 'removed',
                text: '',
                html: '',
                lineNumber: null,
              });
              if (!isEmpty) {
                explanations.push({
                  line: leftChunk[li].idx + 1,
                  description: `Line removed: "${leftChunk[li].line.text}"`,
                  type: 'line_removed',
                });
              }
              li++;
            } else if (ri < rightChunk.length) {
              // Left side exhausted — remaining right lines
              const isEmpty = rightChunk[ri].line.text.length === 0;
              left.push({
                type: isEmpty ? 'line_break_change' : 'added',
                text: '',
                html: '',
                lineNumber: null,
              });
              right.push({
                type: isEmpty ? 'line_break_change' : 'added',
                text: rightChunk[ri].line.text,
                html: rightChunk[ri].line.html,
                lineNumber: rightChunk[ri].idx + 1,
              });
              if (!isEmpty) {
                explanations.push({
                  line: rightChunk[ri].idx + 1,
                  description: `Line added: "${rightChunk[ri].line.text}"`,
                  type: 'line_added',
                });
              }
              ri++;
            }
          }
        }
      }
    } else if (leftChunk.length > 0) {
      // If every line in the chunk is empty, it's a blank-paragraph
      // difference — show as line_break_change (emerald) instead of removed.
      const allEmpty = leftChunk.every((c) => c.line.text.length === 0);
      for (const c of leftChunk) {
        left.push({
          type: allEmpty ? 'line_break_change' : 'removed',
          text: c.line.text,
          html: c.line.html,
          lineNumber: c.idx + 1,
        });
        right.push({
          type: allEmpty ? 'line_break_change' : 'removed',
          text: '',
          html: '',
          lineNumber: null,
        });
        if (!allEmpty) {
          explanations.push({
            line: c.idx + 1,
            description: `Line removed: "${c.line.text}"`,
            type: 'line_removed',
          });
        }
      }
    } else if (rightChunk.length > 0) {
      const allEmpty = rightChunk.every((c) => c.line.text.length === 0);
      for (const c of rightChunk) {
        left.push({
          type: allEmpty ? 'line_break_change' : 'added',
          text: '',
          html: '',
          lineNumber: null,
        });
        right.push({
          type: allEmpty ? 'line_break_change' : 'added',
          text: c.line.text,
          html: c.line.html,
          lineNumber: c.idx + 1,
        });
        if (!allEmpty) {
          explanations.push({
            line: c.idx + 1,
            description: `Line added: "${c.line.text}"`,
            type: 'line_added',
          });
        }
      }
    }
  };

  let li = 0;
  let ri = 0;

  while (li < leftLines.length || ri < rightLines.length) {
    // Both in LCS → unchanged
    if (
      li < leftLines.length &&
      ri < rightLines.length &&
      inLCS[0][li] &&
      inLCS[1][ri]
    ) {
      // LCS matched but actual HTML may differ (e.g. spacing) — do token-level diff
      
      if (stripZW(leftLines[li].html) !== stripZW(rightLines[ri].html)) {
        const characterDiff = computeCharacterDiff(leftLines[li], rightLines[ri]);
        const hasChanges = characterDiff.oldSegments.some((s) => s.highlighted);
        
        if (hasChanges) {
          left.push({
            type: 'modified',
            text: leftLines[li].text,
            html: leftLines[li].html,
            lineNumber: li + 1,
            wordSegments: characterDiff.oldSegments,
          });
          right.push({
            type: 'modified',
            text: rightLines[ri].text,
            html: rightLines[ri].html,
            lineNumber: ri + 1,
            wordSegments: characterDiff.newSegments,
          });
          for (const desc of characterDiff.explanations) {
            explanations.push({ line: li + 1, description: desc, type: 'text_change' });
          }
          li++;
          ri++;
          continue;
        }
      }
      left.push({
        type: 'unchanged',
        text: leftLines[li].text,
        html: leftLines[li].html,
        lineNumber: li + 1,
      });
      right.push({
        type: 'unchanged',
        text: rightLines[ri].text,
        html: rightLines[ri].html,
        lineNumber: ri + 1,
      });
      li++;
      ri++;
      continue;
    }

    // Collect consecutive unmatched lines on both sides
    const leftChunk: { line: HtmlLine; idx: number }[] = [];
    const rightChunk: { line: HtmlLine; idx: number }[] = [];
    while (li < leftLines.length && !inLCS[0][li]) {
      leftChunk.push({ line: leftLines[li], idx: li });
      li++;
    }
    while (ri < rightLines.length && !inLCS[1][ri]) {
      rightChunk.push({ line: rightLines[ri], idx: ri });
      ri++;
    }

    emitChunk(leftChunk, rightChunk);
  }

  return { left, right, explanations };
};

const getLineClassName = (type: DiffLine['type'], side: 'left' | 'right') => {
  if (type === 'removed') {
    return side === 'left'
      ? 'bg-red-100 text-red-800'
      : 'bg-red-50 text-gray-400';
  }
  if (type === 'added') {
    return side === 'right'
      ? 'bg-green-100 text-green-800'
      : 'bg-green-50 text-gray-400';
  }
  if (type === 'modified') {
    return side === 'left'
      ? 'bg-red-50 text-red-800'
      : 'bg-green-50 text-green-800';
  }
  if (type === 'line_break_change') {
    return '';
  }
  return '';
};

const getSegmentHighlightClass = (
  changeType: ChangeType | undefined,
  side: 'left' | 'right'
): string => {
  const base = 'rounded-sm px-0.5';
  switch (changeType) {
    case 'text_change':
      return `bg-amber-200 ${base}`;
    case 'bold_change':
      return `bg-blue-200 ${base}`;
    case 'italic_change':
      return `bg-purple-200 ${base}`;
    case 'underline_change':
      return `bg-cyan-200 ${base}`;
    case 'strikethrough_change':
      return `bg-pink-200 ${base}`;
    case 'spacing_change':
  return `bg-orange-400 text-black ${base}`;
    case 'line_break_change':
      return `bg-emerald-200 ${base}`;
    case 'other_formatting_change':
      return `bg-teal-200 ${base}`;
    default:
      return side === 'left' ? `bg-red-300 ${base}` : `bg-green-300 ${base}`;
  }
};

const renderWordSegments = (
  segments: WordSegment[],
  side: 'left' | 'right'
) => {
  return segments.map((segment, idx) => {
    if (segment.highlighted) {
      return (
        <span
          key={idx}
          className={getSegmentHighlightClass(segment.changeType, side)}
          dangerouslySetInnerHTML={{ __html: segment.html }}
        />
      );
    }
    return (
      <span key={idx} dangerouslySetInnerHTML={{ __html: segment.html }} />
    );
  });
};

const RichTextEditor = ({
  html,
  onHtmlChange,
  placeholder,
}: {
  html: string;
  onHtmlChange: (newHtml: string) => void;
  placeholder: string;
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const internalHtmlRef = useRef(html);
  const initializedRef = useRef(false);
  const [isEmpty, setIsEmpty] = useState(!html);

  React.useEffect(() => {
    if (!editorRef.current) return;
    if (!initializedRef.current) {
      initializedRef.current = true;
      if (html) {
        editorRef.current.innerHTML = html;
        internalHtmlRef.current = html;
        setIsEmpty(false);
      }
      return;
    }
    if (html !== internalHtmlRef.current) {
      internalHtmlRef.current = html;
      editorRef.current.innerHTML = html;
      setIsEmpty(!html);
    }
  }, [html]);

  const handleInput = useCallback(() => {
    if (editorRef.current) {
      const current = editorRef.current.innerHTML;
      internalHtmlRef.current = current;
      setIsEmpty(!editorRef.current.textContent?.trim());
      onHtmlChange(current);
    }
  }, [onHtmlChange]);

  const handlePaste = useCallback(
    (e: React.ClipboardEvent<HTMLDivElement>) => {
     const clipboardHtml = e.clipboardData.getData('text/html');

const clipboardText = e.clipboardData.getData('text/plain');

const clipboardRtf = e.clipboardData.getData('text/rtf');

// KEEP ORIGINAL UNICODE CHARACTERS

const safeClipboardText = clipboardText;


      // DEBUG: Log clipboard contents to diagnose paste issues
      
      
      
      


      // When clipboard has RTF but no HTML (VDI tools), parse RTF ourselves
      // since Chrome ignores RTF formatting on native paste.
      if (!clipboardHtml && clipboardRtf) {
        e.preventDefault();
        const rtfHtml = rtfToHtml(clipboardRtf);
        
        if (editorRef.current) {
          const editorIsEmpty = !editorRef.current.textContent?.trim();
          if (editorIsEmpty) {
            editorRef.current.innerHTML = rtfHtml;
          } else {
            editorRef.current.focus();
            const didInsert = document.execCommand('insertHTML', false, rtfHtml);
            if (!didInsert) {
              editorRef.current.innerHTML += rtfHtml;
            }
          }
          const current = editorRef.current.innerHTML;
          internalHtmlRef.current = current;
          setIsEmpty(!editorRef.current.textContent?.trim());
          onHtmlChange(current);
        }
        return;
      }


      // No HTML and no RTF (pure plain text or VDI without RTF) —
      // prevent default and insert escaped text ourselves so angle brackets
      // (e.g. <Service Code>) aren't interpreted as HTML by contentEditable.
      if (!clipboardHtml) {
        e.preventDefault();
        const escaped = (safeClipboardText || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/(https?:\/\/[^\s&<]+)/g, '<a href="$1">$1</a>')
          .replace(/\r\n|\r|\n/g, '<br>');
        if (editorRef.current) {
          const editorIsEmpty = !editorRef.current.textContent?.trim();
          if (editorIsEmpty) {
            editorRef.current.innerHTML = escaped;
          } else {
            editorRef.current.focus();
            const didInsert = document.execCommand('insertHTML', false, escaped);
            if (!didInsert) {
              editorRef.current.innerHTML += escaped;
            }
          }
          const current = editorRef.current.innerHTML;
          internalHtmlRef.current = current;
          setIsEmpty(!editorRef.current.textContent?.trim());
          onHtmlChange(current);
        }
        return;
      }


      e.preventDefault();


      let cleanedHtml: string;
      const plainTextToHtml = (text: string) =>
 text
   .replace(/&/g, '&amp;')
   .replace(/</g, '&lt;')
   .replace(/>/g, '&gt;')
   .replace(/ {2,}/g, (m: string) => { let o = ''; for (let i = 0; i < m.length; i++) o += i % 2 === 0 ? '\u00A0' : ' '; return o; })
   .replace(/\r\n|\r|\n/g, '<br>');

      if (clipboardHtml) {

 const textHasBreaks = /[\r\n]/.test(safeClipboardText || '');
 const hasBlankLines = /\r?\n\s*\r?\n/.test(safeClipboardText || '');
 const isExcel =
   /<table/i.test(clipboardHtml) ||
   /Microsoft Excel/i.test(clipboardHtml) ||
   /mso-|xmlns:o=|x:|class=xl/i.test(clipboardHtml);
 const shouldFlattenBreaks = !textHasBreaks || (isExcel && !hasBlankLines);
 const htmlForSanitize = shouldFlattenBreaks
   ? clipboardHtml
       .replace(/<br\s*\/?>/gi, ' ')
       .replace(/<\/?(?:p|div)[^>]*>/gi, ' ')
       .replace(/<\/?(?:table|thead|tbody|tfoot|tr)[^>]*>/gi, ' ')
       .replace(/<(td|th)(\s[^>]*)?>/gi, '<span$2>')
       .replace(/<\/(td|th)>/gi, '</span> ')
       .replace(/ {2,}/g, ' ')
   : clipboardHtml;
 // Preserve multiple spaces by converting to &nbsp; before DOM parsing collapses them
 const spacePreserved = htmlForSanitize.replace(/ {2,}/g, (m: string) => {
   let out = '';
   for (let i = 0; i < m.length; i++) out += i % 2 === 0 ? '&nbsp;' : ' ';
   return out;
 });
 cleanedHtml = sanitizeHtml(spacePreserved);
 
 
 
 
 
 
 
 if (shouldFlattenBreaks) {
   cleanedHtml = cleanedHtml.replace(/[\r\n]+/g, ' ');
 }
 // Remove duplicated URLs pasted from Excel / Office apps
 cleanedHtml = cleanedHtml.replace(
   /(https?:\/\/[^\s<]+)\s+\1/gi,
   '$1'
 );
 // Normalize excessive spaces but preserve line breaks
 // Normalize all weird Excel/Unicode spaces
 cleanedHtml = cleanedHtml
 .replace(/[\u2000-\u200B\u202F\u205F]/g, ' '); // unicode spaces
 // If we flattened breaks, collapse HTML <br> into spaces
 if (shouldFlattenBreaks && /<br\s*\/?>(?!\s*<\/p>)/i.test(cleanedHtml)) {

   cleanedHtml = cleanedHtml
     .replace(/<br\s*\/?>/gi, ' ')
     .replace(/ {2,}/g, ' ')
     .trim();
 }
 // If sanitized HTML is empty but we have plain text, fall back
 if (!cleanedHtml.trim() && safeClipboardText) {
   cleanedHtml = plainTextToHtml(safeClipboardText);
 }
        // If sanitized HTML is empty but we have plain text, fall back
        if (!cleanedHtml.trim() && safeClipboardText) {
          cleanedHtml = plainTextToHtml(safeClipboardText);
        }
        // If sanitized HTML lost line breaks that exist in the plain text,
        // fall back to plain text so blank lines are preserved — BUT only
        // when the sanitized HTML has no formatting tags.  Falling back to
        // plain text when formatting (bold/italic/underline) is present
        // would discard the formatting the user pasted from Word, etc.
        const hasFormattingTags = /<(b|strong|i|em|u|s|strike|sub|sup|a)\b/i.test(
          cleanedHtml
        );
        if (!hasFormattingTags) {
          const htmlBreaks = (cleanedHtml.match(/<br\s*\/?>/gi) || []).length;
          const textBreaks = safeClipboardText
            ? (safeClipboardText.match(/\n/g) || []).length
            : 0;
          if (textBreaks > 0 && htmlBreaks < textBreaks) {
            cleanedHtml = plainTextToHtml(safeClipboardText);
          }
        }
      } else {
        cleanedHtml = plainTextToHtml(safeClipboardText || '');
      }

      if (!editorRef.current) return;

      // Direct innerHTML set — simple and reliable
      const editorIsEmpty = !editorRef.current.textContent?.trim();
      if (editorIsEmpty) {
        editorRef.current.innerHTML = cleanedHtml;
        // Move cursor to end only when editor was empty (innerHTML reset loses cursor)
        const sel = window.getSelection();
        if (sel) {
          sel.selectAllChildren(editorRef.current);
          sel.collapseToEnd();
        }
      } else {
        // Editor has existing content — insert at cursor (browser keeps cursor in place)
        editorRef.current.focus();
        const didInsert = document.execCommand('insertHTML', false, cleanedHtml);
        if (!didInsert) {
          editorRef.current.innerHTML += cleanedHtml;
        }
      }

      const current = editorRef.current.innerHTML;
      internalHtmlRef.current = current;
      setIsEmpty(!editorRef.current.textContent?.trim());
      onHtmlChange(current);
    },
    [onHtmlChange]
  );

  return (
    <div className="relative">
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        className="h-[500px] w-full overflow-auto rounded border border-gray-300 p-3 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 focus:outline-none [&_a]:text-blue-600 [&_a]:underline"
        onInput={handleInput}
        onPaste={handlePaste}
      />
      {isEmpty && (
        <div className="pointer-events-none absolute top-3 left-3 text-sm text-gray-400">
          {placeholder}
        </div>
      )}
    </div>
  );
};

const TextCompare = () => {
  const [leftHtml, setLeftHtml] = useState('');
  const [rightHtml, setRightHtml] = useState('');
  const [history, setHistory] = useState<{ left: string; right: string }[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const handleUndo = () => {
    if (historyIndex > 0) {
      const prev = history[historyIndex - 1];
      setLeftHtml(prev.left);
      setRightHtml(prev.right);
      setHistoryIndex(historyIndex - 1);
    }
  };


  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      const next = history[historyIndex + 1];
      setLeftHtml(next.left);
      setRightHtml(next.right);
      setHistoryIndex(historyIndex + 1);
    }
  };
  const [diffResult, setDiffResult] = useState<DiffResult | null>(null);
  const [isEditing, setIsEditing] = useState(true);
  const [isIdentical, setIsIdentical] = useState(false);
  const saveHistory = (left: string, right: string) => {
  const newHistory = history.slice(0, historyIndex + 1);

  newHistory.push({ left, right });

  setHistory(newHistory);
  setHistoryIndex(newHistory.length - 1);
};


  const btnPrimary =
"rounded-md bg-green-600 px-6 py-2 text-sm font-semibold text-white hover:bg-green-700";

const btnDanger =
  "rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700";

const btnSecondary =
  "rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700";

  const handleCompare = useCallback(() => {
  
  
  
  const result = computeDiff(leftHtml, rightHtml);

  setDiffResult(result);
  setIsEditing(false);

  const identical =
    result.left.every((l) => l.type === "unchanged") &&
    result.right.every((l) => l.type === "unchanged");

  setIsIdentical(identical);
}, [leftHtml, rightHtml]);

  const handleClearAll = useCallback(() => {
  setLeftHtml("");
  setRightHtml("");
  setDiffResult(null);
  setIsEditing(true);
  setIsIdentical(false);
}, []);

  const handleEditTexts = useCallback(() => {
  setIsEditing(true);
  setDiffResult(null);
  setIsIdentical(false);
}, []);

  const handleSwitchTexts = useCallback(() => {
    const tmpLeft = leftHtml;
    setLeftHtml(rightHtml);
    setRightHtml(tmpLeft);
    setDiffResult(null);
  }, [leftHtml, rightHtml]);

  const handleLeftHtmlChange = useCallback((newHtml: string) => {
  setLeftHtml(newHtml);
  saveHistory(newHtml, rightHtml);
}, [rightHtml, history, historyIndex]);

  const handleRightHtmlChange = useCallback((newHtml: string) => {
  setRightHtml(newHtml);
  saveHistory(leftHtml, newHtml);
}, [leftHtml, history, historyIndex]);

  const renderDiffPanel = (lines: DiffLine[], side: 'left' | 'right') => {
    return (
      <div className="overflow-auto rounded border border-gray-200 bg-white text-sm [&_a]:text-blue-600 [&_a]:underline">
        {lines.map((line, index) => (
          <div
            key={`${side}-${index}`}
            className={`flex min-h-[24px] border-b border-gray-100 ${getLineClassName(line.type, side)}${line.type === 'line_break_change' && !line.text ? 'bg-emerald-50' : ''}`}
          >
            <span className="w-10 shrink-0 border-r border-gray-200 bg-gray-50 px-2 py-0.5 text-right text-xs text-gray-400 select-none">
              {line.lineNumber ?? ''}
            </span>
            <span className="px-2 py-0.5 break-all whitespace-pre-wrap">
              {(line.type === 'modified' ||
                line.type === 'line_break_change') &&
              line.wordSegments ? (
                renderWordSegments(line.wordSegments, side)
              ) : (
                <span dangerouslySetInnerHTML={{ __html: line.html }} />
              )}
            </span>
          </div>
        ))}
      </div>
    );
  };

  const renderStats = () => {
    if (!diffResult) return null;

    const addedCount = diffResult.right.filter(
      (l) => l.type === 'added'
    ).length;
    const removedCount = diffResult.left.filter(
      (l) => l.type === 'removed'
    ).length;
    const modifiedCount = diffResult.left.filter(
      (l) => l.type === 'modified' || l.type === 'line_break_change'
    ).length;
    const unchangedCount = diffResult.left.filter(
      (l) => l.type === 'unchanged'
    ).length;

    return (
      <div className="flex gap-4 text-sm">
        <span className="text-green-700">+ {addedCount} added</span>
        <span className="text-red-700">- {removedCount} removed</span>
        <span className="text-yellow-700">~ {modifiedCount} modified</span>
        <span className="text-gray-500">{unchangedCount} unchanged</span>
      </div>
    );
  };

  const renderChangeLegend = () => {
    if (!diffResult) return null;
    return (
      <div className="flex flex-wrap gap-4 text-xs text-gray-600">
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded-sm border border-amber-300 bg-amber-200" />
          Text change
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded-sm border border-blue-300 bg-blue-200" />
          Bold change
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded-sm border border-purple-300 bg-purple-200" />
          Italic change
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded-sm border border-cyan-300 bg-cyan-200" />
          Underline change
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded-sm border border-gray-400 bg-orange-400" />
          Spacing change
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded-sm border border-emerald-300 bg-emerald-200" />
          Line break change
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded-sm border border-green-300 bg-green-100" />
          Line added
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-3 w-3 rounded-sm border border-red-300 bg-red-100" />
          Line removed
        </span>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-4 p-10">
      {!isEditing && isIdentical && (
  <div className="flex justify-center">
    <div className="rounded bg-green-500 px-4 py-1 text-white text-sm font-medium">
      The two texts are identical!
    </div>
  </div>
)}
      <div className="grid grid-cols-3 items-center gap-2">

  {/* LEFT SIDE */}
  <div className="flex gap-2">
    {!isEditing && (
      <Button onPress={handleEditTexts} className={btnSecondary}>
        Edit texts
      </Button>
    )}
  </div>
  {/* CENTER */}
  <div className="flex justify-center">
    <Button onPress={handleCompare} className={btnPrimary}>
      Compare
    </Button>
  </div>
        {/* RIGHT SIDE */}
  <div className="flex justify-end items-center gap-3">
    <Button onPress={handleUndo} className={btnSecondary}>
      Undo
    </Button>

    <Button onPress={handleRedo} className={btnSecondary}>
      Redo
    </Button>

    <Button onPress={handleClearAll} className={btnDanger}>
      Clear all
    </Button>
  </div>

</div>

      {isEditing ? (
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-1">
            <Label className="text-sm font-medium">
              Original Text
            </Label>
            <RichTextEditor
              html={leftHtml}
              onHtmlChange={handleLeftHtmlChange}
              placeholder="Paste original text here..."
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-sm font-medium">
              Changed Text
            </Label>
            <RichTextEditor
              html={rightHtml}
              onHtmlChange={handleRightHtmlChange}
              placeholder="Paste changed text here..."
            />
          </div>
        </div>
      ) : diffResult ? (
        <>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1">
              <Label className="text-sm font-medium">
                Original Text
              </Label>
              {renderDiffPanel(diffResult.left, 'left')}
            </div>
            <div className="flex flex-col gap-1">
              <Label className="text-sm font-medium">
                Changed Text
              </Label>
              {renderDiffPanel(diffResult.right, 'right')}
            </div>
          </div>
          {renderChangeLegend()}
        </>
      ) : null}
    </div>
  );
};

export default TextCompare;