import { Button, Label } from 'react-aria-components';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import { ArrowLeftRight, Check, ChevronDown, Copy, Eraser, Eye, EyeOff, FileText, ListChecks, Palette, PencilLine, Plus, RotateCcw, RotateCw, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';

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

interface UnicodeSelfTestResult {
  name: string;
  passed: boolean;
  expected: string;
  actual: string;
}

interface SavedComparison {
  id: string;
  formLabel: string;
  language: string;
  leftHtml: string;
  rightHtml: string;
  result: DiffResult;
  identical: boolean;
  createdAt: string;
}

interface HtmlLine {
  text: string;
  html: string;
}

interface HtmlToken {
  text: string;
  html: string;
}

type AppTheme = 'midnight' | 'light' | 'ocean' | 'amethyst' | 'forest' | 'sunset' | 'rose';

interface ThemePalette {
  label: string;
  swatch: string;
  isDark: boolean;
  page: string;
  card: string;
  muted: string;
  labelText: string;
  editorFrame: string;
  editorGutter: string;
  editorText: string;
  editorPlaceholder: string;
  diffPanel: string;
  diffGutter: string;
  secondaryButton: string;
  primaryButton: string;
  accentText: string;
  studioWord: string;
  logo: string;
  themePicker: string;
  textInput: string;
  legend: string;
  queueItem: string;
  footer: string;
  rowBorder: string;
}

const THEME_PALETTES: Record<AppTheme, ThemePalette> = {
  midnight: {
    label: 'Midnight',
    swatch: '#0b1220',
    isDark: true,
    page: 'bg-[#080d18] text-slate-100',
    card: 'border-slate-800 bg-[#111a2a] shadow-[0_18px_55px_rgba(0,0,0,0.22)]',
    muted: 'text-slate-400',
    labelText: 'text-slate-200',
    editorFrame: 'border-slate-700 bg-[#0b1220] focus-within:border-cyan-400 focus-within:ring-cyan-400/20',
    editorGutter: 'border-slate-800 bg-slate-900/75 text-slate-500',
    editorText: 'text-slate-100 [&_a]:text-cyan-300',
    editorPlaceholder: 'text-slate-500',
    diffPanel: 'border-slate-700 bg-[#0b1220] text-slate-100',
    diffGutter: 'border-slate-800 bg-slate-900/70 text-slate-500',
    secondaryButton: 'border border-slate-700 bg-slate-800/80 text-slate-100 hover:border-slate-500 hover:bg-slate-700',
    primaryButton: 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-lg shadow-emerald-950/20 hover:from-emerald-400 hover:to-teal-400',
    accentText: 'text-cyan-300',
    studioWord: 'text-slate-400',
    logo: 'bg-gradient-to-br from-cyan-400 via-blue-500 to-violet-600',
    themePicker: 'border-slate-700 bg-slate-800/80 text-slate-100 focus:border-cyan-400',
    textInput: 'border-slate-700 bg-slate-950/70 text-slate-100 placeholder:text-slate-500 focus:border-cyan-400',
    legend: 'border-slate-800 bg-[#111a2a] text-slate-400',
    queueItem: 'border-slate-800 bg-slate-950/40',
    footer: 'border-slate-800 text-slate-500',
    rowBorder: 'border-slate-800',
  },
  light: {
    label: 'Cloud Light',
    swatch: '#cbd5e1',
    isDark: false,
    page: 'bg-slate-100 text-slate-900',
    card: 'border-slate-200 bg-white shadow-[0_18px_55px_rgba(15,23,42,0.06)]',
    muted: 'text-slate-500',
    labelText: 'text-slate-700',
    editorFrame: 'border-slate-200 bg-white focus-within:border-blue-500 focus-within:ring-blue-500/15',
    editorGutter: 'border-slate-100 bg-slate-50 text-slate-400',
    editorText: 'text-slate-800 [&_a]:text-blue-700',
    editorPlaceholder: 'text-slate-400',
    diffPanel: 'border-slate-200 bg-white text-slate-800',
    diffGutter: 'border-slate-200 bg-slate-50 text-slate-400',
    secondaryButton: 'border border-slate-200 bg-white text-slate-700 shadow-sm hover:border-slate-300 hover:bg-slate-50',
    primaryButton: 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-lg shadow-emerald-950/10 hover:from-emerald-400 hover:to-teal-400',
    accentText: 'text-blue-600',
    studioWord: 'text-slate-500',
    logo: 'bg-gradient-to-br from-blue-500 via-indigo-500 to-violet-500',
    themePicker: 'border-slate-200 bg-white text-slate-700 focus:border-blue-500',
    textInput: 'border-slate-200 bg-white text-slate-800 placeholder:text-slate-400 focus:border-blue-500',
    legend: 'border-slate-200 bg-white text-slate-500',
    queueItem: 'border-slate-200 bg-slate-50',
    footer: 'border-slate-200 text-slate-500',
    rowBorder: 'border-slate-100',
  },
  ocean: {
    label: 'Ocean Blue',
    swatch: '#0891b2',
    isDark: true,
    page: 'bg-[#061522] text-sky-50',
    card: 'border-cyan-900/70 bg-[#0b2132] shadow-[0_18px_55px_rgba(0,20,40,0.35)]',
    muted: 'text-sky-300/65',
    labelText: 'text-sky-100',
    editorFrame: 'border-cyan-900 bg-[#061827] focus-within:border-cyan-400 focus-within:ring-cyan-400/20',
    editorGutter: 'border-cyan-950 bg-[#082033] text-sky-500/70',
    editorText: 'text-sky-50 [&_a]:text-cyan-300',
    editorPlaceholder: 'text-sky-400/60',
    diffPanel: 'border-cyan-900 bg-[#061827] text-sky-50',
    diffGutter: 'border-cyan-950 bg-[#082033] text-sky-500/70',
    secondaryButton: 'border border-cyan-900 bg-[#102a3d] text-sky-100 hover:border-cyan-600 hover:bg-[#153750]',
    primaryButton: 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-lg shadow-cyan-950/30 hover:from-cyan-400 hover:to-blue-500',
    accentText: 'text-cyan-300',
    studioWord: 'text-sky-300/70',
    logo: 'bg-gradient-to-br from-cyan-300 via-sky-500 to-blue-700',
    themePicker: 'border-cyan-900 bg-[#102a3d] text-sky-100 focus:border-cyan-400',
    textInput: 'border-cyan-900 bg-[#061827] text-sky-50 placeholder:text-sky-400/50 focus:border-cyan-400',
    legend: 'border-cyan-900 bg-[#0b2132] text-sky-300/70',
    queueItem: 'border-cyan-950 bg-[#081b2a]',
    footer: 'border-cyan-950 text-sky-400/60',
    rowBorder: 'border-cyan-950',
  },
  amethyst: {
    label: 'Amethyst',
    swatch: '#8b5cf6',
    isDark: true,
    page: 'bg-[#120d1e] text-violet-50',
    card: 'border-violet-900/70 bg-[#211632] shadow-[0_18px_55px_rgba(30,10,55,0.35)]',
    muted: 'text-violet-300/65',
    labelText: 'text-violet-100',
    editorFrame: 'border-violet-900 bg-[#160f25] focus-within:border-violet-400 focus-within:ring-violet-400/20',
    editorGutter: 'border-violet-950 bg-[#1b1230] text-violet-400/70',
    editorText: 'text-violet-50 [&_a]:text-fuchsia-300',
    editorPlaceholder: 'text-violet-400/60',
    diffPanel: 'border-violet-900 bg-[#160f25] text-violet-50',
    diffGutter: 'border-violet-950 bg-[#1b1230] text-violet-400/70',
    secondaryButton: 'border border-violet-900 bg-[#2b1d40] text-violet-100 hover:border-violet-600 hover:bg-[#35234e]',
    primaryButton: 'bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white shadow-lg shadow-violet-950/30 hover:from-violet-400 hover:to-fuchsia-400',
    accentText: 'text-violet-300',
    studioWord: 'text-violet-300/70',
    logo: 'bg-gradient-to-br from-violet-400 via-purple-500 to-fuchsia-600',
    themePicker: 'border-violet-900 bg-[#2b1d40] text-violet-100 focus:border-violet-400',
    textInput: 'border-violet-900 bg-[#160f25] text-violet-50 placeholder:text-violet-400/50 focus:border-violet-400',
    legend: 'border-violet-900 bg-[#211632] text-violet-300/70',
    queueItem: 'border-violet-950 bg-[#1a1128]',
    footer: 'border-violet-950 text-violet-400/60',
    rowBorder: 'border-violet-950',
  },
  forest: {
    label: 'Forest Green',
    swatch: '#16a34a',
    isDark: true,
    page: 'bg-[#081710] text-emerald-50',
    card: 'border-emerald-900/70 bg-[#11271c] shadow-[0_18px_55px_rgba(0,30,12,0.35)]',
    muted: 'text-emerald-300/65',
    labelText: 'text-emerald-100',
    editorFrame: 'border-emerald-900 bg-[#091b12] focus-within:border-emerald-400 focus-within:ring-emerald-400/20',
    editorGutter: 'border-emerald-950 bg-[#0d2116] text-emerald-400/70',
    editorText: 'text-emerald-50 [&_a]:text-lime-300',
    editorPlaceholder: 'text-emerald-400/60',
    diffPanel: 'border-emerald-900 bg-[#091b12] text-emerald-50',
    diffGutter: 'border-emerald-950 bg-[#0d2116] text-emerald-400/70',
    secondaryButton: 'border border-emerald-900 bg-[#193322] text-emerald-100 hover:border-emerald-600 hover:bg-[#21432d]',
    primaryButton: 'bg-gradient-to-r from-emerald-500 to-lime-500 text-white shadow-lg shadow-emerald-950/30 hover:from-emerald-400 hover:to-lime-400',
    accentText: 'text-lime-300',
    studioWord: 'text-emerald-300/70',
    logo: 'bg-gradient-to-br from-emerald-400 via-green-500 to-lime-500',
    themePicker: 'border-emerald-900 bg-[#193322] text-emerald-100 focus:border-emerald-400',
    textInput: 'border-emerald-900 bg-[#091b12] text-emerald-50 placeholder:text-emerald-400/50 focus:border-emerald-400',
    legend: 'border-emerald-900 bg-[#11271c] text-emerald-300/70',
    queueItem: 'border-emerald-950 bg-[#0c1e13]',
    footer: 'border-emerald-950 text-emerald-400/60',
    rowBorder: 'border-emerald-950',
  },
  sunset: {
    label: 'Sunset Ember',
    swatch: '#f97316',
    isDark: true,
    page: 'bg-[#1b100c] text-orange-50',
    card: 'border-orange-900/60 bg-[#2b1a13] shadow-[0_18px_55px_rgba(35,12,0,0.35)]',
    muted: 'text-orange-200/65',
    labelText: 'text-orange-50',
    editorFrame: 'border-orange-900 bg-[#1b100c] focus-within:border-orange-400 focus-within:ring-orange-400/20',
    editorGutter: 'border-orange-950 bg-[#24130d] text-orange-300/70',
    editorText: 'text-orange-50 [&_a]:text-amber-300',
    editorPlaceholder: 'text-orange-300/55',
    diffPanel: 'border-orange-900 bg-[#1b100c] text-orange-50',
    diffGutter: 'border-orange-950 bg-[#24130d] text-orange-300/70',
    secondaryButton: 'border border-orange-900 bg-[#3a2419] text-orange-50 hover:border-orange-600 hover:bg-[#4a2b1b]',
    primaryButton: 'bg-gradient-to-r from-orange-500 to-rose-500 text-white shadow-lg shadow-orange-950/30 hover:from-orange-400 hover:to-rose-400',
    accentText: 'text-amber-300',
    studioWord: 'text-orange-200/70',
    logo: 'bg-gradient-to-br from-amber-300 via-orange-500 to-rose-600',
    themePicker: 'border-orange-900 bg-[#3a2419] text-orange-50 focus:border-orange-400',
    textInput: 'border-orange-900 bg-[#1b100c] text-orange-50 placeholder:text-orange-300/50 focus:border-orange-400',
    legend: 'border-orange-900 bg-[#2b1a13] text-orange-200/70',
    queueItem: 'border-orange-950 bg-[#24140e]',
    footer: 'border-orange-950 text-orange-300/60',
    rowBorder: 'border-orange-950',
  },
  rose: {
    label: 'Rose Quartz',
    swatch: '#e879a8',
    isDark: true,
    page: 'bg-[#1b0d18] text-rose-50',
    card: 'border-rose-900/60 bg-[#2a1726] shadow-[0_18px_55px_rgba(35,0,20,0.35)]',
    muted: 'text-rose-200/65',
    labelText: 'text-rose-50',
    editorFrame: 'border-rose-900 bg-[#1a0e18] focus-within:border-pink-400 focus-within:ring-pink-400/20',
    editorGutter: 'border-rose-950 bg-[#241221] text-rose-300/70',
    editorText: 'text-rose-50 [&_a]:text-pink-300',
    editorPlaceholder: 'text-rose-300/55',
    diffPanel: 'border-rose-900 bg-[#1a0e18] text-rose-50',
    diffGutter: 'border-rose-950 bg-[#241221] text-rose-300/70',
    secondaryButton: 'border border-rose-900 bg-[#3a2033] text-rose-50 hover:border-rose-600 hover:bg-[#4a2840]',
    primaryButton: 'bg-gradient-to-r from-rose-500 to-pink-500 text-white shadow-lg shadow-rose-950/30 hover:from-rose-400 hover:to-pink-400',
    accentText: 'text-pink-300',
    studioWord: 'text-rose-200/70',
    logo: 'bg-gradient-to-br from-pink-300 via-rose-500 to-purple-600',
    themePicker: 'border-rose-900 bg-[#3a2033] text-rose-50 focus:border-pink-400',
    textInput: 'border-rose-900 bg-[#1a0e18] text-rose-50 placeholder:text-rose-300/50 focus:border-pink-400',
    legend: 'border-rose-900 bg-[#2a1726] text-rose-200/70',
    queueItem: 'border-rose-950 bg-[#22111e]',
    footer: 'border-rose-950 text-rose-300/60',
    rowBorder: 'border-rose-950',
  },
};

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

// Only retain links that use browser-safe URL protocols. Invalid or executable
// protocols are rendered as plain text instead of becoming clickable links.
const getSafeHref = (href: string | null): string | null => {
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

// Word paragraph handling keeps layout DIV fragments together while retaining explicit BR returns.
const sanitizeHtml = (html: string, options: { mergeDivParagraphFragments?: boolean } = {}): string => {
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

  const BLOCK_SPLIT_MARKER = '\x02';

  const cleanNode = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      const rawText = node.textContent ?? '';
      const parent = node.parentElement;
      const hasBlockChildren = parent
        ? Array.from(parent.children).some((child) => ['DIV', 'P'].includes(child.tagName))
        : false;
      // Ignore indentation-only text nodes between nested block elements.
      if (hasBlockChildren && /^[\t\r\n ]+$/.test(rawText)) return '';
      return rawText
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\r\n?|\n/g, ' ');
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
      const safeHref = getSafeHref(el.getAttribute('href'));
      if (safeHref) {
        // Wrap in <u> since Tailwind's preflight resets link underlines
        const inner = /<u[\s>]/i.test(childHtml) ? childHtml : `<u>${childHtml}</u>`;
        return `<a href="${safeHref.replace(/"/g, '&quot;')}">${inner}</a>`;
      }
      // Keep the visible text, but never preserve unsafe or malformed links.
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
      const hasNestedBlockChildren = Array.from(el.children).some((child) =>
        ['DIV', 'P'].includes(child.tagName)
      );
      if (tag === 'div' && options.mergeDivParagraphFragments) return childHtml;
      // Outer wrappers must not add a duplicate boundary around child paragraphs.
      if (hasNestedBlockChildren) return childHtml;

      // contentEditable often appends one trailing BR in every block as a caret
      // sentinel. The block boundary is represented separately below.
      const blockContent = childHtml.endsWith('\x01')
        ? childHtml.slice(0, -1)
        : childHtml;
      return BLOCK_SPLIT_MARKER + blockContent;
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
            let t = (child.textContent ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r\n?|\n/g, ' ');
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
  // Preserve exact tabs, repeated spaces, NBSPs and edge whitespace for strict QA.
  result = result.replace(/\r\n?/g, '\n');

  // Ignore only the synthetic boundary before the first block. Keep explicit
  // leading/trailing BRs and empty paragraphs as real line-break differences.
  if (result.startsWith(BLOCK_SPLIT_MARKER)) {
    result = result.slice(BLOCK_SPLIT_MARKER.length);
  }
  result = result.split(BLOCK_SPLIT_MARKER).join('\x01');
  result = result.split('\x01').join('<br>');
  return result;
};

const stripHtml = (html: string): string => {
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  tmp.querySelectorAll('br').forEach((lineBreak) => lineBreak.replaceWith('\n'));
  return tmp.textContent ?? '';
};

const htmlToLines = (html: string): HtmlLine[] => {
  // Next.js pre-renders client components on the server as well. During that
  // pass there is no document/DOMParser, so use a small markup-only fallback.
  // In the browser, keep using the full sanitizer and DOM parser so Word,
  // Excel and survey-tool clipboard structures are handled consistently.
  if (typeof document === 'undefined') {
    const serverText = html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(?:div|p)\s*>/gi, '\n')
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;/gi, '\u00A0')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>');
    return serverText.split(/\r\n|\r|\n/).map((text) => ({
      html: escapeHtmlText(text),
      text,
    }));
  }

  const canonicalHtml = sanitizeHtml(html);
  return canonicalHtml.split(/<br\s*\/?>/gi).map((part) => ({
    html: part,
    text: stripHtml(part),
  }));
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

  // Keep every grapheme, including leading/trailing spaces and control characters.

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
  // Strict Unicode mode: compare exact grapheme sequences without folding
  // NBSP into spaces or discarding zero-width and bidirectional control marks.
  const normalizeForLCS = (value: string): string => value;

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
      if (oldTokens[oi].text !== newTokens[ni].text) {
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

    if (oldTokens[oi].text !== newTokens[ni].text) {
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
  const stripZW = (s: string): string => s;
  const normalizeWsGlobal = (s: string): string => stripZW(s);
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
  // Use a marker that cannot collide with a real symbol in either source text.
  // A visible return symbol such as ↵ may legitimately occur in survey content.
  const allSourceText = [...leftLines, ...rightLines].map((line) => line.text).join('');
  let LINE_BREAK_MARKER = '';
  for (let codePoint = 0xE000; codePoint <= 0xF8FF; codePoint++) {
    const candidate = String.fromCharCode(codePoint);
    if (!allSourceText.includes(candidate)) {
      LINE_BREAK_MARKER = candidate;
      break;
    }
  }
  if (!LINE_BREAK_MARKER) {
    for (let codePoint = 0xF0000; codePoint <= 0xFFFFD; codePoint++) {
      const candidate = String.fromCodePoint(codePoint);
      if (!allSourceText.includes(candidate)) {
        LINE_BREAK_MARKER = candidate;
        break;
      }
    }
  }
  if (!LINE_BREAK_MARKER) {
    throw new Error('Unable to allocate an internal line-break marker.');
  }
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

  const leftKeys = leftLines.map((l) => stripZW(l.text));
  const rightKeys = rightLines.map((l) => stripZW(l.text));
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
      // Only classify a line-break-only change when joined text is exactly equal.
      // Multiple spaces, tabs and NBSPs remain real differences.
      const isLineBreakChange = !linesMatch && leftJoinedText === rightJoinedText;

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
          joinedSimilarity > pairedSimilarity + 0.12;

        if (shouldCompareTogether) {
          const characterDiffMis = computeCharacterDiff(leftJoinedMis, rightJoinedMis);

          left.push({
            type: 'line_break_change',
            text: leftNonEmpty.map((c) => c.line.text).join('\n'),
            html: leftJoinedMis.html,
            lineNumber: leftChunk[0].idx + 1,
            wordSegments: processSegments(characterDiffMis.oldSegments),
          });
          right.push({
            type: 'line_break_change',
            text: rightNonEmpty.map((c) => c.line.text).join('\n'),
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

const getLineClassName = (
  type: DiffLine['type'],
  side: 'left' | 'right',
  isDark: boolean
) => {
  if (type === 'removed') {
    return side === 'left'
      ? isDark
        ? 'bg-rose-950/40 text-rose-100'
        : 'bg-rose-50 text-rose-900'
      : isDark
        ? 'bg-slate-900/60 text-slate-600'
        : 'bg-slate-50 text-slate-400';
  }
  if (type === 'added') {
    return side === 'right'
      ? isDark
        ? 'bg-emerald-950/40 text-emerald-100'
        : 'bg-emerald-50 text-emerald-900'
      : isDark
        ? 'bg-slate-900/60 text-slate-600'
        : 'bg-slate-50 text-slate-400';
  }
  if (type === 'modified') {
    return side === 'left'
      ? isDark
        ? 'bg-rose-950/25 text-rose-100'
        : 'bg-rose-50/80 text-rose-900'
      : isDark
        ? 'bg-emerald-950/25 text-emerald-100'
        : 'bg-emerald-50/80 text-emerald-900';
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
      return `bg-amber-200 text-slate-950 font-semibold ${base}`;
    case 'bold_change':
      return `bg-blue-200 text-slate-950 font-semibold ${base}`;
    case 'italic_change':
      return `bg-purple-200 text-slate-950 font-semibold ${base}`;
    case 'underline_change':
      return `bg-cyan-200 text-slate-950 font-semibold ${base}`;
    case 'strikethrough_change':
      return `bg-pink-200 text-slate-950 font-semibold ${base}`;
    case 'spacing_change':
  return `bg-orange-300 text-slate-950 font-semibold ${base}`;
    case 'line_break_change':
      return `bg-emerald-200 text-slate-950 font-semibold ${base}`;
    case 'other_formatting_change':
      return `bg-teal-200 text-slate-950 font-semibold ${base}`;
    default:
      return side === 'left' ? `bg-rose-300 text-slate-950 font-semibold ${base}` : `bg-emerald-300 text-slate-950 font-semibold ${base}`;
  }
};

const renderWordSegments = (
  segments: WordSegment[],
  side: 'left' | 'right',
  showInvisible = false
) => {
  return segments.map((segment, idx) => {
    if (segment.highlighted) {
      return (
        <span
          key={idx}
          className={getSegmentHighlightClass(segment.changeType, side)}
          dangerouslySetInnerHTML={{ __html: showInvisible ? toVisibleCharacterHtml(segment.html) : segment.html }}
        />
      );
    }
    return (
      <span key={idx} dangerouslySetInnerHTML={{ __html: showInvisible ? toVisibleCharacterHtml(segment.html) : segment.html }} />
    );
  });
};

const toVisibleCharacterHtml = (html: string): string => {
  const markerMap: Record<string, string> = {
    ' ': '␠',
    '\t': '⇥ TAB',
    '\u00A0': '⍽ NBSP',
    '\u00AD': '⟦SOFT HYPHEN⟧',
    '\u061C': '⟦ALM⟧',
    '\u200B': '⟦ZWSP⟧',
    '\u200C': '⟦ZWNJ⟧',
    '\u200D': '⟦ZWJ⟧',
    '\u200E': '⟦LRM⟧',
    '\u200F': '⟦RLM⟧',
    '\u2028': '⟦LINE SEP⟧',
    '\u2029': '⟦PARAGRAPH SEP⟧',
    '\u202A': '⟦LRE⟧',
    '\u202B': '⟦RLE⟧',
    '\u202C': '⟦PDF⟧',
    '\u202D': '⟦LRO⟧',
    '\u202E': '⟦RLO⟧',
    '\u202F': '⟦NNBSP⟧',
    '\u2060': '⟦WORD JOINER⟧',
    '\u2066': '⟦LRI⟧',
    '\u2067': '⟦RLI⟧',
    '\u2068': '⟦FSI⟧',
    '\u2069': '⟦PDI⟧',
    '\uFEFF': '⟦BOM⟧',
  };
  const withReturnMarkers = html.replace(/<br\s*\/?\s*>/gi, '<span class="rounded bg-fuchsia-200/80 px-1 text-[10px] font-bold text-fuchsia-950">↵ RETURN</span>');
  return withReturnMarkers.split(/(<[^>]*>)/g).map((part) => {
    if (part.startsWith('<')) return part;
    const decoded = part.replace(/&nbsp;/gi, '\u00A0');
    return Array.from(decoded, (character) => {
      const marker = markerMap[character];
      return marker
        ? '<span class="rounded bg-fuchsia-200/80 px-0.5 text-[10px] font-bold text-fuchsia-950" title="Invisible or whitespace character">' + marker + '</span>'
        : character;
    }).join('');
  }).join('');
};
const excelClipboardHtmlToEditorHtml = (clipboardHtml: string): string | null => {
  try {
    const parsed = new DOMParser().parseFromString(clipboardHtml, 'text/html');
    const tables = Array.from(parsed.querySelectorAll('table'));
    if (tables.length === 0) return null;

    return tables.map((table) => {
      const rows = Array.from(table.rows);
      return rows.map((row) => {
        const cells = Array.from(row.cells);
        return cells.map((cell) => sanitizeHtml(cell.innerHTML)).join('\t');
      }).join('<br>');
    }).join('<br><br>');
  } catch {
    return null;
  }
};

const RichTextEditor = ({
  html,
  onHtmlChange,
  placeholder,
  palette,
  compact = false,
}: {
  html: string;
  onHtmlChange: (newHtml: string) => void;
  placeholder: string;
  palette: ThemePalette;
  compact?: boolean;
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const internalHtmlRef = useRef(html);
  const initializedRef = useRef(false);
  const [isEmpty, setIsEmpty] = useState(!html);
  const lineCount = html ? Math.max(1, htmlToLines(html).length) : 1;

  const syncGutterScroll = () => {
    if (editorRef.current && gutterRef.current) {
      gutterRef.current.style.transform = `translateY(-${editorRef.current.scrollTop}px)`;
    }
  };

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
        const rtfHtml = sanitizeHtml(rtfToHtml(clipboardRtf));
        
        if (editorRef.current) {
          const editorIsEmpty = !editorRef.current.textContent;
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
          const editorIsEmpty = !editorRef.current.textContent;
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
          .replace(/\r\n|\r|\n/g, '<br>');

      if (clipboardHtml) {
        const isDiffCheckerCopy = /data-diff-checker-copy\s*=\s*[\"']true[\"']/i.test(clipboardHtml);
        const looksLikeExcel =
          /<table/i.test(clipboardHtml) ||
          /Microsoft Excel/i.test(clipboardHtml) ||
          /x:|class=xl/i.test(clipboardHtml);
        const looksLikeWord =
          /mso-|xmlns:w=|class=[\"'][^\"']*Mso/i.test(clipboardHtml);

        // Excel: one logical line per worksheet row, with a literal tab between
        // cells. Do not flatten the table into spaces.
        const excelHtml = looksLikeExcel
          ? excelClipboardHtmlToEditorHtml(clipboardHtml)
          : null;

        if (isDiffCheckerCopy) {
          // This fragment was already sanitised by our own Copy button.
          // Extract it verbatim rather than normalising it a second time.
          const parsedClipboard = new DOMParser().parseFromString(clipboardHtml, 'text/html');
          const internalWrapper = parsedClipboard.querySelector('[data-diff-checker-copy="true"]');
          cleanedHtml = internalWrapper?.innerHTML ?? plainTextToHtml(safeClipboardText);
        } else if (excelHtml !== null) {
          cleanedHtml = excelHtml;
        } else {
          // Word and survey-translator HTML: preserve block paragraphs, explicit
          // line breaks, inline formatting, Unicode spaces and direction marks.
          cleanedHtml = sanitizeHtml(clipboardHtml, {
            mergeDivParagraphFragments: looksLikeWord,
          });
        }

        // Some translator tools provide more dependable line structure in the
        // plain-text clipboard flavour. Use it only if HTML omitted returns and
        // there are no meaningful formatting tags that would be lost.
        const htmlBreakCount = (cleanedHtml.match(/<br\s*\/?>/gi) || []).length;
        const plainBreakCount = (safeClipboardText.match(/\r\n|\r|\n/g) || []).length;
        const hasMeaningfulFormatting = /<(b|strong|i|em|u|s|strike|sub|sup|a)\b/i.test(cleanedHtml);

        if (
          !isDiffCheckerCopy &&
          excelHtml === null &&
          !hasMeaningfulFormatting &&
          plainBreakCount > htmlBreakCount
        ) {
          cleanedHtml = plainTextToHtml(safeClipboardText);
        }

        if (!cleanedHtml.trim() && safeClipboardText) {
          cleanedHtml = plainTextToHtml(safeClipboardText);
        }
      } else {
        cleanedHtml = plainTextToHtml(safeClipboardText || '');
      }

      if (!editorRef.current) return;

      // Direct innerHTML set — simple and reliable
      const editorIsEmpty = !editorRef.current.textContent;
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
    <div className={`relative overflow-hidden rounded-2xl border shadow-inner transition focus-within:ring-2 ${palette.editorFrame}`}>
      <div className={`pointer-events-none absolute inset-y-0 left-0 z-10 w-12 overflow-hidden border-r text-right ${palette.editorGutter}`}>
        <div ref={gutterRef} className="py-5 text-[11px] leading-7 tabular-nums">
          {Array.from({ length: lineCount }, (_, index) => (
            <div key={index} className="h-7 px-2">{index + 1}</div>
          ))}
        </div>
      </div>
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={placeholder}
        dir="auto"
        style={{ unicodeBidi: 'plaintext', tabSize: 4 }}
        spellCheck
        className={`${compact ? 'h-[30vh] min-h-[190px] max-h-[34vh]' : 'min-h-[340px] sm:min-h-[420px] max-h-[62vh]'} w-full overflow-auto whitespace-pre-wrap py-5 pl-16 pr-5 text-start text-sm leading-7 shadow-inner outline-none transition [&_a]:underline [&_b]:font-bold [&_strong]:font-bold [&_i]:italic [&_em]:italic [&_u]:underline [&_div]:m-0 [&_p]:m-0 [&_div]:min-h-7 [&_p]:min-h-7 ${palette.editorText}`}
        onInput={handleInput}
        onPaste={handlePaste}
        onScroll={syncGutterScroll}
      />
      {isEmpty && (
        <div className={`pointer-events-none absolute left-16 top-5 text-sm leading-7 ${palette.editorPlaceholder}`}>
          {placeholder}
        </div>
      )}
    </div>
  );
};

const TextCompare = ({ layoutMode = 'standard' }: { layoutMode?: 'standard' | 'workspace-trial' }) => {
  const [leftHtml, setLeftHtml] = useState('');
  const [rightHtml, setRightHtml] = useState('');
  const [history, setHistory] = useState<{ left: string; right: string }[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [diffResult, setDiffResult] = useState<DiffResult | null>(null);
  const [isEditing, setIsEditing] = useState(true);
  const [isIdentical, setIsIdentical] = useState(false);
  const [theme, setTheme] = useState<AppTheme>('midnight');
  const [formLabel, setFormLabel] = useState('');
  const [languageLabel, setLanguageLabel] = useState('');
  const [showSurveyDetails, setShowSurveyDetails] = useState(false);
  const [showSourceEditors, setShowSourceEditors] = useState(true);
  const [comparisonIsStale, setComparisonIsStale] = useState(false);
  const [reviewItems, setReviewItems] = useState<SavedComparison[]>([]);
  const [showReviewSet, setShowReviewSet] = useState(true);
  const [showInvisible, setShowInvisible] = useState(false);
  const [showOnlyMistakes, setShowOnlyMistakes] = useState(false);
  const [unicodeSelfTestResults, setUnicodeSelfTestResults] = useState<UnicodeSelfTestResult[] | null>(null);

  useEffect(() => {
    try {
      const savedTheme = window.localStorage.getItem('diff-checker-theme');
      if (savedTheme === 'dark') setTheme('midnight');
      else if (savedTheme && Object.prototype.hasOwnProperty.call(THEME_PALETTES, savedTheme)) {
        setTheme(savedTheme as AppTheme);
      }
    } catch {
      // The app still works normally when browser storage is unavailable.
    }
  }, []);

  const palette = THEME_PALETTES[theme];
  const isDark = palette.isDark;
  const pageSurface = palette.page;
  const cardSurface = palette.card;
  const mutedText = palette.muted;
  const labelText = palette.labelText;

  const handleThemeChange = (nextTheme: AppTheme) => {
    setTheme(nextTheme);
    try {
      // The preference is local to this browser profile. Other visitors retain
      // the default Midnight theme because no shared server setting is changed.
      window.localStorage.setItem('diff-checker-theme', nextTheme);
    } catch {
      // Theme switching remains available for this session.
    }
  };

  const saveHistory = (left: string, right: string) => {
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push({ left, right });
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
  };

  const handleUndo = () => {
    if (historyIndex > 0) {
      const prev = history[historyIndex - 1];
      setLeftHtml(prev.left);
      setRightHtml(prev.right);
      setHistoryIndex(historyIndex - 1);
      setDiffResult(null);
      setIsEditing(true);
    }
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      const next = history[historyIndex + 1];
      setLeftHtml(next.left);
      setRightHtml(next.right);
      setHistoryIndex(historyIndex + 1);
      setDiffResult(null);
      setIsEditing(true);
    }
  };

  const handleCompare = useCallback(() => {
    if (!leftHtml.trim() || !rightHtml.trim()) return;
    const result = computeDiff(leftHtml, rightHtml);
    setDiffResult(result);
    setIsEditing(false);
    setComparisonIsStale(false);
    setShowSourceEditors(true);

    const identical =
      result.left.every((line) => line.type === 'unchanged') &&
      result.right.every((line) => line.type === 'unchanged');
    setIsIdentical(identical);
  }, [leftHtml, rightHtml]);

  const handleRunUnicodeSelfCheck = () => {
    const toHtml = (text: string) =>
      text.split(/\r\n|\r|\n/).map(escapeHtmlText).join('<br>');

    type SelfCheckCase = {
      name: string;
      left: string;
      right: string;
      expectedDifference: boolean;
      scenario?: 'word-layout-wrappers' | 'word-paragraphs' | 'excel-identical' | 'excel-cell-change' | 'translator-multiline';
    };

    const cases: SelfCheckCase[] = [
      { name: 'Arabic — identical text', left: 'مرحبا بالعالم', right: 'مرحبا بالعالم', expectedDifference: false },
      { name: 'Arabic — diacritic change', left: 'عَلَم', right: 'عَالَم', expectedDifference: true },
      { name: 'Arabic/Persian — ZWNJ control', left: 'می‌روم', right: 'میروم', expectedDifference: true },
      { name: 'Arabic — punctuation change', left: 'كيف حالك؟', right: 'كيف حالك?', expectedDifference: true },
      { name: 'Chinese — character change', left: '你好世界', right: '你好世間', expectedDifference: true },
      { name: 'Chinese — full-width punctuation', left: '你好。', right: '你好.', expectedDifference: true },
      { name: 'Japanese — kana/character change', left: 'こんにちは', right: 'こんばんは', expectedDifference: true },
      { name: 'Japanese — punctuation change', left: 'これはテストです。', right: 'これはテストです､', expectedDifference: true },
      { name: 'Korean — identical Hangul', left: '안녕하세요 세계', right: '안녕하세요 세계', expectedDifference: false },
      { name: 'Korean — syllable change', left: '감사합니다', right: '감사합니가', expectedDifference: true },
      { name: 'Russian — Cyrillic letter change', left: 'привет', right: 'привёт', expectedDifference: true },
      { name: 'Serbian — Cyrillic character change', left: 'Љубав', right: 'Њубав', expectedDifference: true },
      { name: 'Greek — letter and accent change', left: 'Καλημέρα', right: 'Καλημερα', expectedDifference: true },
      { name: 'Hindi — punctuation change', left: 'नमस्ते', right: 'नमस्ते।', expectedDifference: true },
      { name: 'Marathi — Devanagari character change', left: 'माझे नाव', right: 'माझे गाव', expectedDifference: true },
      { name: 'Nepali — Devanagari character change', left: 'नमस्कार', right: 'नमस्तार', expectedDifference: true },
      { name: 'Bengali — character change', left: 'বাংলা ভাষা', right: 'বাংলা ভাসা', expectedDifference: true },
      { name: 'Punjabi — Gurmukhi character change', left: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ', right: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ਼', expectedDifference: true },
      { name: 'Gujarati — character change', left: 'નમસ્તે', right: 'નમસ્તો', expectedDifference: true },
      { name: 'Tamil — character change', left: 'வணக்கம்', right: 'வணககம்', expectedDifference: true },
      { name: 'Telugu — character change', left: 'నమస్కారం', right: 'నమస్కారము', expectedDifference: true },
      { name: 'Kannada — character change', left: 'ನಮಸ್ಕಾರ', right: 'ನಮಸಕಾರ', expectedDifference: true },
      { name: 'Malayalam — character change', left: 'നമസ്കാരം', right: 'നമസ്കരാം', expectedDifference: true },
      { name: 'Sinhala — character change', left: 'ආයුබෝවන්', right: 'ආයුබෝවන්ග', expectedDifference: true },
      { name: 'Thai — character change', left: 'ภาษาไทย', right: 'ภาษาไท', expectedDifference: true },
      { name: 'Khmer — character change', left: 'សួស្តី', right: 'សួស្ដី', expectedDifference: true },
      { name: 'Burmese — character change', left: 'မင်္ဂလာပါ', right: 'မင်္ဂလာပ', expectedDifference: true },
      { name: 'Lao — character change', left: 'ສະບາຍດີ', right: 'ສະບາຍດີ້', expectedDifference: true },
      { name: 'Hebrew — vowel marks', left: 'שָׁלוֹם', right: 'שלום', expectedDifference: true },
      { name: 'Urdu — character change', left: 'آپ کیسے ہیں', right: 'آپ کہاں ہیں', expectedDifference: true },
      { name: 'Vietnamese — tone mark change', left: 'tôi', right: 'toi', expectedDifference: true },
      { name: 'Turkish — dotted and dotless I', left: 'İstanbul', right: 'Istanbul', expectedDifference: true },
      { name: 'German — sharp S versus SS', left: 'Straße', right: 'Strasse', expectedDifference: true },
      { name: 'French — accented character', left: 'élève', right: 'eleve', expectedDifference: true },
      { name: 'Unicode NFC/NFD — composed accent', left: 'café', right: 'cafe\u0301', expectedDifference: true },
      { name: 'Whitespace — normal versus NBSP', left: 'hello world', right: 'hello\u00A0world', expectedDifference: true },
      { name: 'Whitespace — repeated spaces', left: 'hello  world', right: 'hello world', expectedDifference: true },
      { name: 'Whitespace — tab versus spaces', left: 'A\tB', right: 'A  B', expectedDifference: true },
      { name: 'Whitespace — leading space', left: ' hello', right: 'hello', expectedDifference: true },
      { name: 'Whitespace — trailing space', left: 'hello ', right: 'hello', expectedDifference: true },
      { name: 'Unicode — thin space versus normal space', left: '10 000', right: '10\u2009000', expectedDifference: true },
      { name: 'Invisible — zero-width space', left: 'abcdef', right: 'abc\u200Bdef', expectedDifference: true },
      { name: 'Invisible — right-to-left mark', left: 'ABC123', right: 'ABC\u200F123', expectedDifference: true },
      { name: 'Invisible — soft hyphen', left: 'cooperate', right: 'co\u00ADoperate', expectedDifference: true },
      { name: 'Emoji — joined family sequence', left: '👨‍👩‍👧‍👦', right: '👨‍👩‍👦', expectedDifference: true },
      { name: 'Emoji — skin-tone modifier', left: '👍', right: '👍🏽', expectedDifference: true },
      { name: 'Emoji — variation selector', left: '✈', right: '✈️', expectedDifference: true },
      { name: 'Mixed Arabic and Latin — identical', left: 'Order ABC - مرحبا 123', right: 'Order ABC - مرحبا 123', expectedDifference: false },
      { name: 'Line endings — LF and CRLF equivalent', left: 'Alpha\nBeta', right: 'Alpha\r\nBeta', expectedDifference: false },
      { name: 'Literal return symbol — not a line break', left: 'A↵B', right: 'A↵B', expectedDifference: false },
      { name: 'Private-use marker — literal character preserved', left: 'A\uE000B', right: 'A\uE000B', expectedDifference: false },
      { name: 'Hard return — line boundary change', left: 'Alpha\nBeta', right: 'Alpha Beta', expectedDifference: true },
      { name: 'Blank paragraph — extra return', left: 'Alpha\n\nBeta', right: 'Alpha\nBeta', expectedDifference: true },
      { name: 'Word — visual DIV fragments stay one paragraph', left: '', right: '', expectedDifference: false, scenario: 'word-layout-wrappers' },
      { name: 'Word — separate paragraphs remain separate', left: '', right: '', expectedDifference: true, scenario: 'word-paragraphs' },
      { name: 'Excel — same multi-row, multi-column table', left: '', right: '', expectedDifference: false, scenario: 'excel-identical' },
      { name: 'Excel — changed cell is detected', left: '', right: '', expectedDifference: true, scenario: 'excel-cell-change' },
      { name: 'Survey translator — identical multiline content', left: 'Question one\nQuestion two\nمرحبا بالعالم', right: 'Question one\nQuestion two\nمرحبا بالعالم', expectedDifference: false, scenario: 'translator-multiline' },
    ];

    const results = cases.map((testCase) => {
      try {
        let leftHtml = toHtml(testCase.left);
        let rightHtml = toHtml(testCase.right);

        if (testCase.scenario === 'word-layout-wrappers') {
          leftHtml = sanitizeHtml(
            '<div class="WordSection1"><div><span>FOUNISE SWEN </span></div><div><span>W SE MOUN</span></div></div>',
            { mergeDivParagraphFragments: true }
          );
          rightHtml = sanitizeHtml('<p>FOUNISE SWEN W SE MOUN</p>');
        } else if (testCase.scenario === 'word-paragraphs') {
          leftHtml = sanitizeHtml('<div class="WordSection1"><p>Question one</p><p>Question two</p></div>', {
            mergeDivParagraphFragments: true,
          });
          rightHtml = sanitizeHtml('<p>Question one Question two</p>');
        } else if (testCase.scenario === 'excel-identical') {
          const table = '<table><tr><td>Question 1</td><td>Yes</td></tr><tr><td>Question 2</td><td>No</td></tr></table>';
          leftHtml = excelClipboardHtmlToEditorHtml(table) ?? '';
          rightHtml = excelClipboardHtmlToEditorHtml(table) ?? '';
        } else if (testCase.scenario === 'excel-cell-change') {
          leftHtml = excelClipboardHtmlToEditorHtml('<table><tr><td>Question 1</td><td>Yes</td></tr><tr><td>Question 2</td><td>No</td></tr></table>') ?? '';
          rightHtml = excelClipboardHtmlToEditorHtml('<table><tr><td>Question 1</td><td>Yes</td></tr><tr><td>Question 2</td><td>N0</td></tr></table>') ?? '';
        }

        const result = computeDiff(leftHtml, rightHtml);
        const hasDifference = [...result.left, ...result.right].some((line) => line.type !== 'unchanged');
        const passed = hasDifference === testCase.expectedDifference;
        return {
          name: testCase.name,
          passed,
          expected: testCase.expectedDifference ? 'Difference detected' : 'No difference',
          actual: hasDifference ? 'Difference detected' : 'No difference',
        };
      } catch (error) {
        return {
          name: testCase.name,
          passed: false,
          expected: testCase.expectedDifference ? 'Difference detected' : 'No difference',
          actual: error instanceof Error ? 'Error: ' + error.message : 'Unexpected error',
        };
      }
    });

    setUnicodeSelfTestResults(results);
  };

  const handleSaveToReviewSet = () => {
    if (!diffResult || comparisonIsStale) return;
    const savedIdentical =
      diffResult.left.every((line) => line.type === 'unchanged') &&
      diffResult.right.every((line) => line.type === 'unchanged');
    const saved: SavedComparison = {
      id: String(Date.now()) + '-' + String(reviewItems.length + 1),
      formLabel: formLabel.trim() || 'Form ' + String(reviewItems.length + 1),
      language: languageLabel.trim() || 'Language not specified',
      leftHtml,
      rightHtml,
      result: diffResult,
      identical: savedIdentical,
      createdAt: new Date().toLocaleTimeString(),
    };
    setReviewItems((items) => [...items, saved]);
    setLeftHtml('');
    setRightHtml('');
    setDiffResult(null);
    setIsEditing(true);
    setIsIdentical(false);
    setComparisonIsStale(false);
    setShowSourceEditors(true);
    setFormLabel('');
    setHistory([{ left: '', right: '' }]);
    setHistoryIndex(0);
    setShowInvisible(false);
  };

  const handleOpenReviewItem = (item: SavedComparison) => {
    setFormLabel(item.formLabel);
    setLanguageLabel(item.language === 'Language not specified' ? '' : item.language);
    setLeftHtml(item.leftHtml);
    setRightHtml(item.rightHtml);
    setDiffResult(item.result);
    setIsEditing(false);
    setIsIdentical(item.identical);
    setComparisonIsStale(false);
    setShowSourceEditors(true);
    setShowInvisible(false);
    setHistory([{ left: item.leftHtml, right: item.rightHtml }]);
    setHistoryIndex(0);
  };

  const handleExportReviewSummary = () => {
    const quote = (value: string) => '"' + value.replace(/"/g, '""') + '"';
    const rows = [
      ['Form / SLD ID', 'Language', 'Review result', 'Changed rows', 'Saved at'],
      ...reviewItems.map((item) => {
        const changedRows =
          item.result.left.filter((line) => line.type === 'modified' || line.type === 'removed' || line.type === 'line_break_change').length +
          item.result.right.filter((line) => line.type === 'added').length;
        return [item.formLabel, item.language, item.identical ? 'No differences' : 'Differences found', String(changedRows), item.createdAt];
      }),
    ];
    const csv = rows.map((row) => row.map(quote).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'survey-translation-review-summary.csv';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handleClearAll = useCallback(() => {
    setLeftHtml('');
    setRightHtml('');
    setDiffResult(null);
    setIsEditing(true);
    setIsIdentical(false);
    setComparisonIsStale(false);
    setShowSourceEditors(true);
    setHistory([]);
    setHistoryIndex(-1);
  }, []);

  const handleEditTexts = useCallback(() => {
    setShowSourceEditors((current) => !current);
  }, []);

  const handleSwitchTexts = useCallback(() => {
    const tmpLeft = leftHtml;
    setLeftHtml(rightHtml);
    setRightHtml(tmpLeft);
    setDiffResult(null);
    setIsIdentical(false);
    saveHistory(rightHtml, tmpLeft);
  }, [leftHtml, rightHtml, history, historyIndex]);

  const handleLeftHtmlChange = useCallback((newHtml: string) => {
    setLeftHtml(newHtml);
    if (diffResult) setComparisonIsStale(true);
    saveHistory(newHtml, rightHtml);
  }, [rightHtml, history, historyIndex, diffResult]);

  const handleRightHtmlChange = useCallback((newHtml: string) => {
    setRightHtml(newHtml);
    if (diffResult) setComparisonIsStale(true);
    saveHistory(leftHtml, newHtml);
  }, [leftHtml, history, historyIndex, diffResult]);

  const handleCopyText = useCallback(async (html: string) => {
    // Use the same canonical parser as comparison and line numbering.
    // contentEditable commonly stores manual Enter presses as DIV/P blocks,
    // not BR tags, so stripHtml alone would collapse those lines.
    const canonicalHtml = sanitizeHtml(html);
    const plainText = htmlToLines(canonicalHtml)
      .map((line) => line.text)
      .join('\n');

    try {
      // Copy both representations: rich destinations keep formatting and
      // plain-text destinations receive the correct line boundaries.
      if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
        const clipboardItem = new ClipboardItem({
          'text/plain': new Blob([plainText], { type: 'text/plain' }),
          'text/html': new Blob(['<div data-diff-checker-copy="true">' + canonicalHtml + '</div>'], { type: 'text/html' }),
        });
        await navigator.clipboard.write([clipboardItem]);
      } else {
        await navigator.clipboard.writeText(plainText);
      }
    } catch {
      try {
        await navigator.clipboard.writeText(plainText);
      } catch {
        const textArea = document.createElement('textarea');
        textArea.value = plainText;
        textArea.setAttribute('readonly', '');
        textArea.style.position = 'fixed';
        textArea.style.opacity = '0';
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
      }
    }
  }, []);

  const getTextMetrics = (html: string) => {
    const logicalLines = htmlToLines(html);
    const plain = logicalLines.map((line) => line.text).join('\n');
    const graphemes = splitIntoGraphemes(plain).length;
    return {
      graphemes,
      codePoints: Array.from(plain).length,
      lines: logicalLines.length,
    };
  };

  const buttonBase =
    'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 disabled:cursor-not-allowed disabled:opacity-40';
  const btnPrimary = buttonBase + ' hover:-translate-y-0.5 ' + palette.primaryButton;
  const btnSecondary = buttonBase + ' ' + palette.secondaryButton;
  const btnDanger = buttonBase + (isDark
    ? ' border border-rose-900/70 bg-rose-950/50 text-rose-200 hover:bg-rose-900/70'
    : ' border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100');

  const renderDiffPanel = (lines: DiffLine[], side: 'left' | 'right', compact = false) => (
    <div className={`${compact ? 'max-h-[32vh] min-h-[180px]' : 'max-h-[62vh] min-h-[280px]'} overflow-auto rounded-2xl border text-sm shadow-inner ${palette.diffPanel}`}>
      {lines.map((line, index) => (
        <div
          key={`${side}-${index}`}
          className={`flex min-h-[34px] border-b last:border-b-0 ${palette.rowBorder} ${getLineClassName(line.type, side, isDark)} ${line.type === 'line_break_change' && !line.text ? (isDark ? 'bg-emerald-950/30' : 'bg-emerald-50') : ''}`}
          dir="auto"
          style={{ unicodeBidi: 'plaintext' }}
        >
          <span className={`w-11 shrink-0 border-r px-2 py-1.5 text-right text-[11px] tabular-nums select-none ${palette.diffGutter}`}>
            {line.lineNumber ?? ''}
          </span>
          <span className="min-w-0 flex-1 px-3 py-1.5 break-words whitespace-pre-wrap leading-6">
            {(line.type === 'modified' || line.type === 'line_break_change') && line.wordSegments
              ? renderWordSegments(line.wordSegments, side, showInvisible)
              : <span dangerouslySetInnerHTML={{ __html: showInvisible ? toVisibleCharacterHtml(line.html) : line.html }} dir="auto" style={{ unicodeBidi: 'plaintext' }} />}
          </span>
        </div>
      ))}
    </div>
  );

  const getDisplayedDiffRows = () => {
    if (!diffResult) return { left: [] as DiffLine[], right: [] as DiffLine[] };

    const rowCount = Math.max(diffResult.left.length, diffResult.right.length);
    const visibleRows: { left?: DiffLine; right?: DiffLine }[] = [];

    for (let index = 0; index < rowCount; index++) {
      const leftLine = diffResult.left[index];
      const rightLine = diffResult.right[index];
      const rowHasDifference =
        (leftLine !== undefined && leftLine.type !== 'unchanged') ||
        (rightLine !== undefined && rightLine.type !== 'unchanged');

      if (!showOnlyMistakes || rowHasDifference) {
        visibleRows.push({ left: leftLine, right: rightLine });
      }
    }

    return {
      left: visibleRows.flatMap((row) => row.left ? [row.left] : []),
      right: visibleRows.flatMap((row) => row.right ? [row.right] : []),
    };
  };

  const renderStats = () => {
    if (!diffResult) return null;
    const addedCount = diffResult.right.filter((line) => line.type === 'added').length;
    const removedCount = diffResult.left.filter((line) => line.type === 'removed').length;
    const modifiedCount = diffResult.left.filter((line) => line.type === 'modified' || line.type === 'line_break_change').length;
    const unchangedCount = diffResult.left.filter((line) => line.type === 'unchanged').length;

    const statClass = 'rounded-full px-3 py-1.5 text-xs font-semibold';
    return (
      <div className={`flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${cardSurface}`}>
        <div>
          <p className={`text-sm font-bold ${labelText}`}>Comparison summary</p>
          <p className={`mt-0.5 text-xs ${mutedText}`}>A quick overview of the differences found</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className={`${statClass} ${isDark ? 'bg-emerald-400/10 text-emerald-300' : 'bg-emerald-50 text-emerald-700'}`}>+ {addedCount} added</span>
          <span className={`${statClass} ${isDark ? 'bg-rose-400/10 text-rose-300' : 'bg-rose-50 text-rose-700'}`}>− {removedCount} removed</span>
          <span className={`${statClass} ${isDark ? 'bg-amber-400/10 text-amber-300' : 'bg-amber-50 text-amber-700'}`}>~ {modifiedCount} modified</span>
          <span className={`${statClass} ${isDark ? 'bg-slate-700 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>{unchangedCount} unchanged</span>
        </div>
      </div>
    );
  };

  const renderChangeLegend = () => {
    if (!diffResult) return null;
    const legendItems = [
      ['bg-amber-200', 'Text / letter change'],
      ['bg-blue-200', 'Bold change'],
      ['bg-purple-200', 'Italic change'],
      ['bg-cyan-200', 'Underline change'],
      ['bg-orange-300', 'Spacing change'],
      ['bg-emerald-200', 'Line break change'],
      ['bg-emerald-300', 'Line added'],
      ['bg-rose-300', 'Line removed'],
    ];
    return (
      <div className={`flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl border px-4 py-3 text-xs ${palette.legend}`}>
        <span className={`font-bold uppercase tracking-[0.14em] ${mutedText}`}>Change legend</span>
        {legendItems.map(([color, label]) => (
          <span key={label} className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 rounded-sm ${color}`} />
            {label}
          </span>
        ))}
      </div>
    );
  };

  return (
    <main
      className={`min-h-screen w-full transition-colors duration-300 ${pageSurface}`}
      onKeyDown={(event) => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
          event.preventDefault();
          handleCompare();
        }
      }}
    >
      <Head>
        <title>Diff Checker 2.0</title>
        <meta name="description" content="Diff Checker 2.0 — precise multilingual text and formatting comparison." />
      </Head>
      <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-6 px-4 py-5 sm:px-6 sm:py-7 lg:px-10 lg:py-9">
        <header className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${palette.logo} text-white shadow-lg shadow-blue-950/30">
              <Sparkles size={22} strokeWidth={2.2} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className={`text-[10px] font-bold uppercase tracking-[0.24em] ${palette.accentText}`}>Precision workspace</p>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${isDark ? 'bg-emerald-400/10 text-emerald-300' : 'bg-emerald-50 text-emerald-700'}`}>Ready</span>
              </div>
              <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">
                Diff Checker <span className={`font-semibold ${palette.studioWord}`}>2.0</span>
              </h1>
              <p className={`mt-1 text-xs sm:text-sm ${mutedText}`}>Review every detail. Spot exact changes with confidence.</p>
            </div>
          </div>

          <label className={`inline-flex items-center gap-2 self-start rounded-xl border px-3 py-2.5 text-sm font-semibold shadow-sm transition sm:self-auto ${palette.themePicker}`}>
            <Palette size={16} />
            <span className="sr-only">Workspace theme</span>
            <select
              value={theme}
              onChange={(event) => handleThemeChange(event.target.value as AppTheme)}
              className="max-w-[155px] cursor-pointer bg-transparent text-sm font-semibold outline-none"
              aria-label="Workspace theme"
              title="Choose your personal workspace theme"
            >
              <option value="midnight">Midnight · Default</option>
              <option value="light">Cloud Light</option>
              <option value="ocean">Ocean Blue</option>
              <option value="amethyst">Amethyst</option>
              <option value="forest">Forest Green</option>
              <option value="sunset">Sunset Ember</option>
              <option value="rose">Rose Quartz</option>
            </select>
            <span className="h-3 w-3 rounded-full ring-1 ring-white/20" style={{ backgroundColor: palette.swatch }} />
          </label>
        </header>

        <section className={`rounded-2xl border p-3 shadow-xl sm:p-4 ${cardSurface} ${layoutMode === 'workspace-trial' ? 'sticky top-0 z-30' : ''}`}>
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <Button onPress={handleRunUnicodeSelfCheck} className={btnSecondary}>
                <ShieldCheck size={15} /> Unicode self-check
              </Button>
              <Button onPress={handleCompare} className={btnPrimary} isDisabled={!leftHtml.trim() || !rightHtml.trim()}>
                <FileText size={16} />
                Compare texts
                <span className="hidden rounded-md bg-white/15 px-1.5 py-0.5 text-[10px] font-bold sm:inline">Ctrl ↵</span>
              </Button>
              {isEditing && (
                <Button onPress={handleSwitchTexts} className={btnSecondary} isDisabled={!leftHtml && !rightHtml}>
                  <ArrowLeftRight size={15} />
                  Swap texts
                </Button>
              )}
              {!isEditing && layoutMode === 'standard' && (
                <Button onPress={handleEditTexts} className={btnSecondary}>
                  <PencilLine size={15} />
                  {showSourceEditors ? 'Hide source editors' : 'Show source editors'}
                </Button>
              )}
              {!isEditing && diffResult && (
                <Button onPress={handleSaveToReviewSet} className={btnSecondary} isDisabled={comparisonIsStale}><Plus size={15} /> Save pair & next</Button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button onPress={handleUndo} className={btnSecondary} isDisabled={historyIndex <= 0}>
                <RotateCcw size={15} />
                Undo
              </Button>
              <Button onPress={handleRedo} className={btnSecondary} isDisabled={historyIndex < 0 || historyIndex >= history.length - 1}>
                <RotateCw size={15} />
                Redo
              </Button>
              <Button onPress={handleClearAll} className={btnDanger} isDisabled={!leftHtml && !rightHtml && !diffResult}>
                <Eraser size={15} />
                Clear all
              </Button>
            </div>
          </div>
        </section>

        {unicodeSelfTestResults && (
          <section className={`rounded-2xl border p-4 ${cardSurface}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className={`text-sm font-bold ${labelText}`}>Multilingual Unicode self-check</p>
                <p className={`mt-1 text-xs ${mutedText}`}>
                  {unicodeSelfTestResults.filter((item) => item.passed).length} of {unicodeSelfTestResults.length} checks passed in this browser.
                  This verifies character-difference handling, not translation meaning or linguistic quality.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <span className={`rounded-full px-3 py-1.5 text-xs font-bold ${unicodeSelfTestResults.every((item) => item.passed) ? 'bg-emerald-500/15 text-emerald-500' : 'bg-rose-500/15 text-rose-500'}`}>
                  {unicodeSelfTestResults.every((item) => item.passed) ? 'All checks passed' : 'Review failed checks'}
                </span>
                <Button onPress={handleRunUnicodeSelfCheck} className={btnSecondary}>Run again</Button>
                <Button onPress={() => setUnicodeSelfTestResults(null)} className={btnSecondary}>Hide</Button>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
              {unicodeSelfTestResults.map((item) => (
                <div key={item.name} className={`flex items-start justify-between gap-3 rounded-xl border px-3 py-2 ${palette.queueItem}`}>
                  <div className="min-w-0">
                    <p className={`text-xs font-semibold ${labelText}`}>{item.name}</p>
                    <p className={`mt-1 text-[11px] ${mutedText}`}>Expected: {item.expected} · Actual: {item.actual}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${item.passed ? 'bg-emerald-500/15 text-emerald-500' : 'bg-rose-500/15 text-rose-500'}`}>
                    {item.passed ? 'PASS' : 'FAIL'}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {!isEditing && isIdentical && !comparisonIsStale && (
          <div className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${isDark ? 'border-emerald-800/70 bg-emerald-950/30 text-emerald-200' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/15"><Check size={17} /></span>
            <div>
              <p className="text-sm font-bold">The two texts are identical</p>
              <p className="text-xs opacity-75">No text or formatting differences were found.</p>
            </div>
          </div>
        )}

        {reviewItems.length > 0 && (
          <section className={`rounded-2xl border p-4 ${cardSurface}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className={`text-sm font-bold ${labelText}`}>Multi-form review set ({reviewItems.length})</p>
                <p className={`mt-1 text-xs ${mutedText}`}>Saved in this browser session only; survey text is not sent to a server.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button onPress={handleExportReviewSummary} className={btnSecondary}><FileText size={14} /> Export summary CSV</Button>
                <Button onPress={() => setShowReviewSet((value) => !value)} className={btnSecondary}>{showReviewSet ? 'Hide list' : 'Show list'}</Button>
              </div>
            </div>
            {showReviewSet && (
              <div className="mt-3 grid grid-cols-1 gap-2 lg:grid-cols-2">
                {reviewItems.map((item, index) => (
                  <div key={item.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 ${palette.queueItem}`}>
                    <div className="min-w-0">
                      <p className={`truncate text-sm font-bold ${labelText}`}>{index + 1}. {item.formLabel}</p>
                      <p className={`mt-1 text-xs ${mutedText}`}>{item.language} · {item.identical ? 'No differences' : 'Differences to review'}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button onPress={() => handleOpenReviewItem(item)} className={btnSecondary}>Open</Button>
                      <Button onPress={() => setReviewItems((items) => items.filter((candidate) => candidate.id !== item.id))} className={btnDanger} aria-label={`Remove ${item.formLabel}`}><Trash2 size={14} /></Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {(isEditing || Boolean(diffResult)) && (
          <section className={`overflow-hidden rounded-2xl border ${cardSurface}`}>
            <button
              type="button"
              onClick={() => setShowSurveyDetails((current) => !current)}
              aria-expanded={showSurveyDetails}
              aria-controls="survey-form-details-panel"
              className={`flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset ${palette.accentText}`}
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${palette.secondaryButton}`}>
                  <FileText size={17} />
                </span>
                <span className="min-w-0">
                  <span className={`block text-sm font-bold ${labelText}`}>Survey form details</span>
                  <span className={`mt-0.5 block text-xs ${mutedText}`}>
                    {formLabel || languageLabel
                      ? [formLabel, languageLabel].filter(Boolean).join(' · ')
                      : 'Optional form ID and language labels · Click to expand'}
                  </span>
                </span>
              </span>
              <ChevronDown
                size={18}
                className={`shrink-0 transition-transform duration-200 ${showSurveyDetails ? 'rotate-180' : ''}`}
              />
            </button>

            {showSurveyDetails && (
              <div id="survey-form-details-panel" className={`border-t px-4 pb-4 pt-4 ${palette.rowBorder}`}>
                <div className="mb-3">
                  <p className={`text-xs ${mutedText}`}>Label each pair so you can track the same survey context across 53+ languages.</p>
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <label className="flex flex-col gap-1.5">
                    <span className={`text-xs font-semibold ${labelText}`}>Form / SLD ID / context</span>
                    <input value={formLabel} onChange={(event) => setFormLabel(event.target.value)} placeholder="e.g. SLD-12345 · Discharge Survey" className={`rounded-xl border px-3 py-2.5 text-sm outline-none focus:ring-2 ${palette.textInput}`} />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className={`text-xs font-semibold ${labelText}`}>Language</span>
                    <input list="survey-review-languages" value={languageLabel} onChange={(event) => setLanguageLabel(event.target.value)} placeholder="Arabic, Chinese, Russian, Japanese..." className={`rounded-xl border px-3 py-2.5 text-sm outline-none focus:ring-2 ${palette.textInput}`} />
                    <datalist id="survey-review-languages">
                      {['Arabic','Bengali','Bulgarian','Burmese','Chinese (Simplified)','Chinese (Traditional)','Croatian','Czech','Danish','Dutch','English','Estonian','Finnish','French','German','Greek','Gujarati','Hebrew','Hindi','Hungarian','Indonesian','Italian','Japanese','Kannada','Khmer','Korean','Lao','Latvian','Lithuanian','Malay','Malayalam','Marathi','Nepali','Norwegian','Persian','Polish','Portuguese (Brazil)','Portuguese (Portugal)','Punjabi','Romanian','Serbian','Sinhala','Slovak','Slovenian','Spanish','Swahili','Swedish','Tamil','Telugu','Thai','Turkish','Ukrainian','Urdu','Vietnamese'].map((language) => <option key={language} value={language} />)}
                    </datalist>
                  </label>
                </div>
                <p className={`mt-3 text-[11px] ${mutedText}`}>Arabic, Hebrew, Urdu and mixed-script text are displayed with automatic text direction.</p>
              </div>
            )}
          </section>
        )}

        {layoutMode === 'workspace-trial' && (
          <section className="flex flex-col gap-3">
            {!isEditing && diffResult && (
              <div className="flex flex-col gap-3">
                {comparisonIsStale && (
                  <div className={`rounded-xl border border-amber-500/50 bg-amber-500/10 px-4 py-3`}>
                    <p className="text-sm font-bold text-amber-500">Source text changed — results need refreshing</p>
                    <p className={`mt-1 text-xs ${mutedText}`}>The comparison panels still show the previous result. Click Compare texts to refresh them before saving this pair.</p>
                  </div>
                )}
                <div className={`flex flex-col gap-3 rounded-2xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${cardSurface}`}>
                  <div>
                    <p className={`text-sm font-bold ${labelText}`}>Exact Unicode character review</p>
                    <p className={`mt-1 text-xs ${mutedText}`}>Both editable texts and their matching comparison results stay in the same workspace.</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold ${palette.secondaryButton}`}>
                      <input
                        type="checkbox"
                        checked={showOnlyMistakes}
                        onChange={(event) => setShowOnlyMistakes(event.target.checked)}
                        className="h-4 w-4 accent-emerald-500"
                      />
                      Show only mistakes
                    </label>
                    <Button onPress={() => setShowInvisible((value) => !value)} className={btnSecondary}>
                      {showInvisible ? <EyeOff size={15} /> : <Eye size={15} />}
                      {showInvisible ? 'Hide invisible markers' : 'Show invisible markers'}
                    </Button>
                  </div>
                </div>
                {showOnlyMistakes && (
                  <p className={`text-xs ${mutedText}`}>Only rows containing differences are shown. Unchanged rows remain included in the comparison summary.</p>
                )}
                {renderStats()}
              </div>
            )}

            <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
              <section className={`flex min-w-0 flex-col gap-3 overflow-y-auto rounded-2xl border p-3 sm:p-4 ${cardSurface} max-h-[calc(100vh-245px)]`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <Label className={`block text-sm font-bold ${labelText}`}>Original text</Label>
                    <p className={`mt-0.5 text-[11px] ${mutedText}`}>{getTextMetrics(leftHtml).graphemes.toLocaleString()} graphemes · {getTextMetrics(leftHtml).lines.toLocaleString()} lines</p>
                  </div>
                  <Button onPress={() => void handleCopyText(leftHtml)} className={btnSecondary} isDisabled={!leftHtml}>
                    <Copy size={14} /> Copy
                  </Button>
                </div>
                <RichTextEditor
                  html={leftHtml}
                  onHtmlChange={handleLeftHtmlChange}
                  placeholder="Paste or type the original text here..."
                  palette={palette}
                  compact
                />
                <p className={`text-[11px] ${mutedText}`}>Edit the original text here. Its comparison result appears directly below.</p>
                {!isEditing && diffResult && (
                  <div className={`flex flex-col gap-3 rounded-xl border p-3 ${cardSurface}`}>
                    <div className="flex items-center justify-between gap-2">
                      <Label className={`text-sm font-bold ${labelText}`}>Original comparison</Label>
                      <Button onPress={() => void handleCopyText(leftHtml)} className={btnSecondary}>
                        <Copy size={14} /> Copy result
                      </Button>
                    </div>
                    {renderDiffPanel(getDisplayedDiffRows().left, 'left', true)}
                  </div>
                )}
              </section>

              <section className={`flex min-w-0 flex-col gap-3 overflow-y-auto rounded-2xl border p-3 sm:p-4 ${cardSurface} max-h-[calc(100vh-245px)]`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <Label className={`block text-sm font-bold ${labelText}`}>Changed text</Label>
                    <p className={`mt-0.5 text-[11px] ${mutedText}`}>{getTextMetrics(rightHtml).graphemes.toLocaleString()} graphemes · {getTextMetrics(rightHtml).lines.toLocaleString()} lines</p>
                  </div>
                  <Button onPress={() => void handleCopyText(rightHtml)} className={btnSecondary} isDisabled={!rightHtml}>
                    <Copy size={14} /> Copy
                  </Button>
                </div>
                <RichTextEditor
                  html={rightHtml}
                  onHtmlChange={handleRightHtmlChange}
                  placeholder="Paste or type the changed text here..."
                  palette={palette}
                  compact
                />
                <p className={`text-[11px] ${mutedText}`}>Edit the translation here. Its comparison result appears directly below.</p>
                {!isEditing && diffResult && (
                  <div className={`flex flex-col gap-3 rounded-xl border p-3 ${cardSurface}`}>
                    <div className="flex items-center justify-between gap-2">
                      <Label className={`text-sm font-bold ${labelText}`}>Changed comparison</Label>
                      <Button onPress={() => void handleCopyText(rightHtml)} className={btnSecondary}>
                        <Copy size={14} /> Copy result
                      </Button>
                    </div>
                    {renderDiffPanel(getDisplayedDiffRows().right, 'right', true)}
                  </div>
                )}
              </section>
            </div>
            {!isEditing && diffResult && renderChangeLegend()}
          </section>
        )}

        {layoutMode === 'standard' && !isEditing && diffResult && (
          <section className="flex flex-col gap-4">
                      <div className={`flex flex-col gap-3 rounded-2xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${cardSurface}`}>
                        <div>
                          <p className={`text-sm font-bold ${labelText}`}>Exact Unicode character review</p>
                          <p className={`mt-1 text-xs ${mutedText}`}>Strict matching for accents, symbols, punctuation, tabs, spaces, NBSPs, zero-width marks and direction controls.</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                          <label className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold ${palette.secondaryButton}`}>
                            <input
                              type="checkbox"
                              checked={showOnlyMistakes}
                              onChange={(event) => setShowOnlyMistakes(event.target.checked)}
                              className="h-4 w-4 accent-emerald-500"
                            />
                            Show only mistakes
                          </label>
                          <Button onPress={() => setShowInvisible((value) => !value)} className={btnSecondary}>
                            {showInvisible ? <EyeOff size={15} /> : <Eye size={15} />}
                            {showInvisible ? 'Hide invisible markers' : 'Show invisible markers'}
                          </Button>
                        </div>
                      </div>
                      {showOnlyMistakes && (
                        <p className={`text-xs ${mutedText}`}>Only rows containing differences are shown in both panels. Unchanged rows remain included in the comparison summary.</p>
                      )}
                      {renderStats()}
                      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                        <div className={`min-w-0 rounded-2xl border p-3 sm:p-4 ${cardSurface}`}>
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <span className={`h-2.5 w-2.5 rounded-full ${isDark ? 'bg-rose-400' : 'bg-rose-500'}`} />
                              <Label className={`text-sm font-bold ${labelText}`}>Original text</Label>
                            </div>
                            <Button onPress={() => void handleCopyText(leftHtml)} className={btnSecondary}>
                              <Copy size={14} /> Copy text
                            </Button>
                          </div>
                          {renderDiffPanel(getDisplayedDiffRows().left, 'left')}
                        </div>
                        <div className={`min-w-0 rounded-2xl border p-3 sm:p-4 ${cardSurface}`}>
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <span className={`h-2.5 w-2.5 rounded-full ${isDark ? 'bg-emerald-400' : 'bg-emerald-500'}`} />
                              <Label className={`text-sm font-bold ${labelText}`}>Changed text</Label>
                            </div>
                            <Button onPress={() => void handleCopyText(rightHtml)} className={btnSecondary}>
                              <Copy size={14} /> Copy text
                            </Button>
                          </div>
                          {renderDiffPanel(getDisplayedDiffRows().right, 'right')}
                        </div>
                      </div>
                      {renderChangeLegend()}
                    </section>
        )}

        {layoutMode === 'standard' && (isEditing || (Boolean(diffResult) && showSourceEditors)) && (
          <div className="flex flex-col gap-3" id="source-editors">
            {!isEditing && diffResult && (
              <div className={`flex flex-col gap-1 rounded-xl border px-4 py-3 ${comparisonIsStale ? 'border-amber-500/50 bg-amber-500/10' : cardSurface}`}>
                <p className={`text-sm font-bold ${comparisonIsStale ? 'text-amber-500' : labelText}`}>
                  {comparisonIsStale ? 'Source text changed — results need refreshing' : 'Edit source texts'}
                </p>
                <p className={`text-xs ${mutedText}`}>
                  {comparisonIsStale
                    ? 'The comparison above reflects the previous text. Click Compare texts to refresh the highlighted differences.'
                    : 'Adjust either side below while keeping the comparison result visible above. Compare again after making changes.'}
                </p>
              </div>
            )}
            <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                        <div className={`min-w-0 rounded-2xl border p-3 sm:p-4 ${cardSurface}`}>
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <span className={`flex h-8 w-8 items-center justify-center rounded-xl text-xs font-black ${isDark ? 'bg-blue-400/10 text-blue-300' : 'bg-blue-50 text-blue-700'}`}>01</span>
                              <div>
                                <Label className={`block text-sm font-bold ${labelText}`}>Original text</Label>
                                <p className={`mt-0.5 text-[11px] ${mutedText}`}>{getTextMetrics(leftHtml).graphemes.toLocaleString()} graphemes · {getTextMetrics(leftHtml).codePoints.toLocaleString()} code points · {getTextMetrics(leftHtml).lines.toLocaleString()} lines</p>
                              </div>
                            </div>
                            <Button onPress={() => void handleCopyText(leftHtml)} className={btnSecondary} isDisabled={!leftHtml}>
                              <Copy size={14} /> Copy
                            </Button>
                          </div>
                          <RichTextEditor
                            html={leftHtml}
                            onHtmlChange={handleLeftHtmlChange}
                            placeholder="Paste or type the original text here..."
                            palette={palette}
                          />
                          <p className={`mt-3 text-[11px] ${mutedText}`}>Paste from Word or your source document. Supported text formatting is preserved.</p>
                        </div>
            
                        <div className={`min-w-0 rounded-2xl border p-3 sm:p-4 ${cardSurface}`}>
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <span className={`flex h-8 w-8 items-center justify-center rounded-xl text-xs font-black ${isDark ? 'bg-emerald-400/10 text-emerald-300' : 'bg-emerald-50 text-emerald-700'}`}>02</span>
                              <div>
                                <Label className={`block text-sm font-bold ${labelText}`}>Changed text</Label>
                                <p className={`mt-0.5 text-[11px] ${mutedText}`}>{getTextMetrics(rightHtml).graphemes.toLocaleString()} graphemes · {getTextMetrics(rightHtml).codePoints.toLocaleString()} code points · {getTextMetrics(rightHtml).lines.toLocaleString()} lines</p>
                              </div>
                            </div>
                            <Button onPress={() => void handleCopyText(rightHtml)} className={btnSecondary} isDisabled={!rightHtml}>
                              <Copy size={14} /> Copy
                            </Button>
                          </div>
                          <RichTextEditor
                            html={rightHtml}
                            onHtmlChange={handleRightHtmlChange}
                            placeholder="Paste or type the changed text here..."
                            palette={palette}
                          />
                          <p className={`mt-3 text-[11px] ${mutedText}`}>Your revised version goes here. Compare to highlight letter and formatting changes.</p>
                        </div>
                      </section>
          </div>
        )}

        <footer className={`flex flex-col gap-2 border-t pt-4 text-[11px] sm:flex-row sm:items-center sm:justify-between ${palette.footer}`}>
          <span>Diff Checker 2.0 · Precision text and formatting review</span>
          <span className="flex items-center gap-2"><span className="rounded-md border border-current/20 px-1.5 py-0.5 font-semibold">Ctrl + Enter</span> to compare · Theme preference is saved on this device</span>
        </footer>
      </div>
    </main>
  );
};

export default TextCompare;
