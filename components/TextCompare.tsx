import { Button, Label } from 'react-aria-components';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Head from 'next/head';
import { ArrowLeftRight, Check, ChevronDown, Copy, Eraser, Eye, EyeOff, FileText, ListChecks, Palette, PencilLine, Plus, RotateCcw, RotateCw, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';

import {
  computeDiff,
  escapeHtmlText,
  htmlToLines,
  plainTextToHtml,
  plainTextToLinkedHtml,
  rtfToHtml,
  sanitizeHtml,
  splitIntoGraphemes,
} from '../lib/diffEngine';
import type { ChangeType, DiffLine, DiffResult, WordSegment } from '../lib/diffEngine';
import { saveTextFile } from '../lib/saveFile';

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

// Copy selections made inside Diff Checker using the same canonical text and
// safe HTML representation as the app's Copy buttons. Native browser copying
// from nested result rows can add wrapper whitespace when pasted elsewhere.
const copyDiffCheckerSelection = (
  event: React.ClipboardEvent<HTMLElement>,
  root: HTMLElement | null
): void => {
  const selection = window.getSelection();
  if (
    !root ||
    !selection ||
    selection.isCollapsed ||
    !selection.anchorNode ||
    !selection.focusNode ||
    !root.contains(selection.anchorNode) ||
    !root.contains(selection.focusNode)
  ) {
    return;
  }

  const range = selection.getRangeAt(0);
  const fragment = document.createElement('div');
  fragment.appendChild(range.cloneContents());
  // Leave out line numbers and filler rows, and copy the real character
  // instead of its visible marker.
  fragment.querySelectorAll('[data-gutter], [data-filler]').forEach((el) => el.remove());
  fragment.querySelectorAll('[data-raw]').forEach((el) => el.replaceWith(el.getAttribute('data-raw') ?? ''));

  const canonicalHtml = sanitizeHtml(fragment.innerHTML);
  const plainText = htmlToLines(canonicalHtml)
    .map((line) => line.text)
    .join('\n');

  try {
    event.clipboardData.setData('text/plain', plainText);
    event.clipboardData.setData(
      'text/html',
      '<div data-diff-checker-copy="true">' + canonicalHtml + '</div>'
    );
    event.preventDefault();
  } catch {
    // Allow the browser's native copy behavior if custom clipboard writing fails.
  }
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
  const withReturnMarkers = html
    .replace(/<span data-raw=""[^>]*>↵<\/span>/g, '')
    .replace(/<br\s*\/?\s*>/gi, '<span data-raw="" class="rounded bg-fuchsia-200/80 px-1 text-[10px] font-bold text-fuchsia-950">↵&#32;RETURN</span><br>');
  return withReturnMarkers.split(/(<[^>]*>)/g).map((part) => {
    if (part.startsWith('<')) return part;
    const decoded = part.replace(/&nbsp;/gi, '\u00A0');
    return Array.from(decoded, (character) => {
      const marker = markerMap[character];
      return marker
        ? '<span data-raw="' + character + '" class="rounded bg-fuchsia-200/80 px-0.5 text-[10px] font-bold text-fuchsia-950" title="Invisible or whitespace character">' + marker + '</span>'
        : character;
    }).join('');
  }).join('');
};

const RichTextEditor = ({
  html,
  onHtmlChange,
  placeholder,
  palette,
}: {
  html: string;
  onHtmlChange: (newHtml: string, isPaste?: boolean) => void;
  placeholder: string;
  palette: ThemePalette;
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const internalHtmlRef = useRef(html);
  const initializedRef = useRef(false);
  const pastingRef = useRef(false);
  const [isEmpty, setIsEmpty] = useState(!html);
  const measureRef = useRef<HTMLDivElement>(null);
  const lines = useMemo(() => (html ? htmlToLines(html).map((line) => line.html) : ['']), [html]);
  const [lineHeights, setLineHeights] = useState<number[]>([]);

  // A long line wraps over several rows, so each number must be as tall as its
  // line. The heights come from a hidden copy laid out exactly like the editor.
  useEffect(() => {
    const editor = editorRef.current;
    const measure = measureRef.current;
    if (!editor || !measure) return;
    measure.innerHTML = lines.map((line) => `<div>${line || '<br>'}</div>`).join('');

    const updateHeights = () => {
      // clientWidth leaves out the scrollbar, which also narrows the text.
      measure.style.width = `${editor.clientWidth}px`;
      const heights = Array.from(measure.children, (row) => row.getBoundingClientRect().height);
      setLineHeights((current) =>
        current.length === heights.length && current.every((height, index) => height === heights[index])
          ? current
          : heights
      );
    };
    updateHeights();
    const observer = new ResizeObserver(updateHeights);
    observer.observe(editor);
    observer.observe(measure);
    return () => observer.disconnect();
  }, [lines]);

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
    // A paste reports itself once, after the text is in place.
    if (editorRef.current && !pastingRef.current) {
      // Newline characters are visible line breaks in the editor, so keep them.
      const current = editorRef.current.innerHTML.replace(/\r\n?|\n/g, '<br>');
      internalHtmlRef.current = current;
      setIsEmpty(!editorRef.current.textContent?.trim());
      onHtmlChange(current);
    }
  }, [onHtmlChange]);

  // Shift+Enter would insert a bare newline character, which HTML treats as a
  // space. Make it a real new line, the same as Enter.
  const handleKeyDown = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' || !event.shiftKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    document.execCommand('insertParagraph');
  }, []);

  const handlePaste = useCallback(
    (e: React.ClipboardEvent<HTMLDivElement>) => {
      const clipboardHtml = e.clipboardData.getData('text/html');
      const clipboardText = e.clipboardData.getData('text/plain');
      const clipboardRtf = e.clipboardData.getData('text/rtf');
      e.preventDefault();

      let cleanedHtml: string;
      if (clipboardHtml) {
        const isDiffCheckerCopy = /data-diff-checker-copy\s*=\s*["']true["']/i.test(clipboardHtml);
        const hasTable = /<table/i.test(clipboardHtml);
        const looksLikeWord = /mso-|xmlns:w=|class=["'][^"']*Mso/i.test(clipboardHtml);

        // Always clean pasted HTML, even if it claims to come from this app.
        cleanedHtml = sanitizeHtml(clipboardHtml, {
          mergeDivParagraphFragments: looksLikeWord && !isDiffCheckerCopy,
        });

        // Some translator tools provide more dependable line structure in the
        // plain-text clipboard flavour. Use it only if HTML lost whole lines and
        // there is no formatting that would be lost with it.
        const plainText = clipboardText.replace(/(\r\n|\r|\n)$/, '');
        const countFilledLines = (lines: string[]) => lines.filter((line) => line.trim()).length;
        const htmlLineCount = countFilledLines(htmlToLines(cleanedHtml).map((line) => line.text));
        const plainLineCount = countFilledLines(plainText.split(/\r\n|\r|\n/));
        const hasMeaningfulFormatting = /<(b|i|u|s|sub|sup|a)\b/i.test(cleanedHtml);

        if (
          !isDiffCheckerCopy &&
          !hasTable &&
          !hasMeaningfulFormatting &&
          plainLineCount > htmlLineCount
        ) {
          cleanedHtml = plainTextToHtml(plainText);
        }
        if (!cleanedHtml.trim() && clipboardText) cleanedHtml = plainTextToHtml(clipboardText);
      } else if (clipboardRtf) {
        // VDI tools offer RTF without HTML, and Chrome ignores RTF formatting.
        cleanedHtml = sanitizeHtml(rtfToHtml(clipboardRtf));
        if (!cleanedHtml.trim() && clipboardText) cleanedHtml = plainTextToHtml(clipboardText);
      } else {
        cleanedHtml = plainTextToLinkedHtml(clipboardText);
      }

      const editor = editorRef.current;
      if (!editor) return;

      if (!editor.textContent) {
        editor.innerHTML = cleanedHtml;
        const selection = window.getSelection();
        if (selection) {
          selection.selectAllChildren(editor);
          selection.collapseToEnd();
        }
      } else {
        editor.focus();
        pastingRef.current = true;
        const didInsert = document.execCommand('insertHTML', false, cleanedHtml);
        pastingRef.current = false;
        if (!didInsert) editor.innerHTML += cleanedHtml;
      }

      const current = editor.innerHTML;
      internalHtmlRef.current = current;
      setIsEmpty(!editor.textContent?.trim());
      onHtmlChange(current, true);
    },
    [onHtmlChange]
  );

  return (
    <div className={`relative overflow-hidden rounded-2xl border shadow-inner transition focus-within:ring-2 ${palette.editorFrame}`}>
      <div className={`pointer-events-none absolute inset-y-0 left-0 z-10 w-12 overflow-hidden border-r text-right ${palette.editorGutter}`}>
        <div ref={gutterRef} className="py-5 text-[11px] leading-7 tabular-nums">
          {lines.map((_, index) => (
            <div key={index} className="min-h-7 px-2" style={{ height: lineHeights[index] }}>{index + 1}</div>
          ))}
        </div>
      </div>
      <div
        ref={measureRef}
        aria-hidden="true"
        className="pointer-events-none invisible absolute left-0 top-0 h-0 overflow-hidden whitespace-pre-wrap pl-16 pr-5 text-start text-sm leading-7 [&_b]:font-bold [&_i]:italic [&_div]:min-h-7"
        style={{ unicodeBidi: 'plaintext', tabSize: 4, overflowWrap: 'break-word', lineBreak: 'after-white-space' as 'auto' }}
      />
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
        className={`min-h-[340px] sm:min-h-[420px] max-h-[62vh] w-full overflow-auto whitespace-pre-wrap py-5 pl-16 pr-5 text-start text-sm leading-7 shadow-inner outline-none transition [&_a]:underline [&_b]:font-bold [&_strong]:font-bold [&_i]:italic [&_em]:italic [&_u]:underline [&_div]:m-0 [&_p]:m-0 [&_div]:min-h-7 [&_p]:min-h-7 ${palette.editorText}`}
        onInput={handleInput}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        onCopy={(event) => copyDiffCheckerSelection(event, editorRef.current)}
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

interface SourcePair {
  left: string;
  right: string;
}

interface EditHistory {
  items: SourcePair[];
  index: number;
  // Side and time of the last typed edit; null after a paste, swap or clear.
  typing: { side: 'left' | 'right'; at: number } | null;
}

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

const EMPTY_HISTORY: EditHistory = { items: [{ left: '', right: '' }], index: 0, typing: null };
const TYPING_PAUSE_MS = 1000;
const MAX_HISTORY = 200;
const MAX_LISTED_CHANGES = 100;

const TextCompare = () => {
  const [leftHtml, setLeftHtml] = useState('');
  const [rightHtml, setRightHtml] = useState('');
  const [history, setHistory] = useState<EditHistory>(EMPTY_HISTORY);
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
  const [showAllChanges, setShowAllChanges] = useState(false);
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

  // Typing without a pause becomes one undo step; anything else is its own step.
  const saveHistory = useCallback((pair: SourcePair, typedSide: 'left' | 'right' | null = null) => {
    const now = Date.now();
    setHistory((current) => {
      const continuesTyping =
        typedSide !== null &&
        current.typing?.side === typedSide &&
        now - current.typing.at < TYPING_PAUSE_MS &&
        current.index === current.items.length - 1;
      const kept = current.items.slice(0, continuesTyping ? current.index : current.index + 1);
      const items = [...kept, pair].slice(-MAX_HISTORY);
      return {
        items,
        index: items.length - 1,
        typing: typedSide ? { side: typedSide, at: now } : null,
      };
    });
  }, []);

  const goToHistory = (index: number) => {
    const target = history.items[index];
    if (!target) return;
    setLeftHtml(target.left);
    setRightHtml(target.right);
    setHistory({ ...history, index, typing: null });
    setDiffResult(null);
    setIsIdentical(false);
    setComparisonIsStale(false);
    setIsEditing(true);
  };
  const handleUndo = () => goToHistory(history.index - 1);
  const handleRedo = () => goToHistory(history.index + 1);

  const handleCompare = useCallback(() => {
    if (!leftHtml.trim() || !rightHtml.trim()) return;
    const result = computeDiff(leftHtml, rightHtml);
    setDiffResult(result);
    setShowAllChanges(false);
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
      scenario?: 'word-layout-wrappers' | 'word-paragraphs' | 'pasted-html' | 'rtf' | 'translator-multiline';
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
      { name: 'Excel — same multi-row, multi-column table', left: '<table><tr><td>Question 1</td><td>Yes</td></tr><tr><td>Question 2</td><td>No</td></tr></table>', right: '<table><tr><td>Question 1</td><td>Yes</td></tr><tr><td>Question 2</td><td>No</td></tr></table>', expectedDifference: false, scenario: 'pasted-html' },
      { name: 'Excel — changed cell is detected', left: '<table><tr><td>Question 1</td><td>Yes</td></tr><tr><td>Question 2</td><td>No</td></tr></table>', right: '<table><tr><td>Question 1</td><td>Yes</td></tr><tr><td>Question 2</td><td>N0</td></tr></table>', expectedDifference: true, scenario: 'pasted-html' },
      { name: 'Excel — bold cell is detected', left: '<table><tr><td style="font-weight:700">Yes</td></tr></table>', right: '<table><tr><td>Yes</td></tr></table>', expectedDifference: true, scenario: 'pasted-html' },
      { name: 'Word — text around a table is kept', left: '<p>Intro</p><table><tr><td>A</td><td>B</td></tr></table><p>End</p>', right: 'Intro<br>A\tB<br>End', expectedDifference: false, scenario: 'pasted-html' },
      { name: 'Word — bold set on the paragraph', left: '<p style="font-weight:bold">Heading</p>', right: '<b>Heading</b>', expectedDifference: false, scenario: 'pasted-html' },
      { name: 'Formatting — bold question mark', left: 'Ready<b>?</b>', right: 'Ready?', expectedDifference: true, scenario: 'pasted-html' },
      { name: 'Formatting — tag order does not matter', left: '<b><i>Text</i></b>', right: '<em><strong>Text</strong></em>', expectedDifference: false, scenario: 'pasted-html' },
      { name: 'Web page — list items and headings are lines', left: '<h2>Title</h2><ul><li>One</li><li>Two</li></ul>', right: 'Title<br>One<br>Two', expectedDifference: false, scenario: 'pasted-html' },
      { name: 'Google Docs — wrapper is not bold', left: '<b style="font-weight:normal"><p>Plain text</p></b>', right: 'Plain text', expectedDifference: false, scenario: 'pasted-html' },
      { name: 'Links — changed address is detected', left: '<a href="https://a.example/">Open</a>', right: '<a href="https://b.example/">Open</a>', expectedDifference: true, scenario: 'pasted-html' },
      { name: 'RTF — table cells and rows', left: '{\\rtf1 A\\cell B\\cell\\row C\\cell D\\cell\\row}', right: 'A\tB\nC\tD', expectedDifference: false, scenario: 'rtf' },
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
        } else if (testCase.scenario === 'pasted-html') {
          leftHtml = sanitizeHtml(testCase.left);
          rightHtml = sanitizeHtml(testCase.right);
        } else if (testCase.scenario === 'rtf') {
          leftHtml = sanitizeHtml(rtfToHtml(testCase.left));
          rightHtml = toHtml(testCase.right);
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
    setHistory(EMPTY_HISTORY);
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
    setHistory({ items: [{ left: item.leftHtml, right: item.rightHtml }], index: 0, typing: null });
  };

  const handleExportReviewSummary = () => {
    // A leading apostrophe stops Excel from running a label such as "=A1" as a formula.
    const quote = (value: string) =>
      '"' + value.replace(/^(?=[=+@\t\r-])/, "'").replace(/"/g, '""') + '"';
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
    // The byte order mark tells Excel the file is UTF-8 (Arabic, Chinese, ...).
    void saveTextFile('survey-translation-review-summary.csv', '\uFEFF' + csv, 'text/csv;charset=utf-8');
  };

  const handleClearAll = useCallback(() => {
    setLeftHtml('');
    setRightHtml('');
    setDiffResult(null);
    setIsEditing(true);
    setIsIdentical(false);
    setComparisonIsStale(false);
    setShowSourceEditors(true);
    // Kept as a step, so clearing by mistake can be undone.
    saveHistory({ left: '', right: '' });
  }, [saveHistory]);

  const handleEditTexts = useCallback(() => {
    setShowSourceEditors((current) => !current);
  }, []);

  const handleSwitchTexts = useCallback(() => {
    const tmpLeft = leftHtml;
    setLeftHtml(rightHtml);
    setRightHtml(tmpLeft);
    setDiffResult(null);
    setIsIdentical(false);
    saveHistory({ left: rightHtml, right: tmpLeft });
  }, [leftHtml, rightHtml, saveHistory]);

  const handleLeftHtmlChange = useCallback((newHtml: string, isPaste = false) => {
    setLeftHtml(newHtml);
    if (diffResult) setComparisonIsStale(true);
    saveHistory({ left: newHtml, right: rightHtml }, isPaste ? null : 'left');
  }, [rightHtml, diffResult, saveHistory]);

  const handleRightHtmlChange = useCallback((newHtml: string, isPaste = false) => {
    setRightHtml(newHtml);
    if (diffResult) setComparisonIsStale(true);
    saveHistory({ left: leftHtml, right: newHtml }, isPaste ? null : 'right');
  }, [leftHtml, diffResult, saveHistory]);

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

  const leftMetrics = useMemo(() => getTextMetrics(leftHtml), [leftHtml]);
  const rightMetrics = useMemo(() => getTextMetrics(rightHtml), [rightHtml]);

  const buttonBase =
    'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 disabled:cursor-not-allowed disabled:opacity-40';
  const btnPrimary = buttonBase + ' hover:-translate-y-0.5 ' + palette.primaryButton;
  const btnSecondary = buttonBase + ' ' + palette.secondaryButton;
  const btnDanger = buttonBase + (isDark
    ? ' border border-rose-900/70 bg-rose-950/50 text-rose-200 hover:bg-rose-900/70'
    : ' border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100');

  const renderDiffPanel = (lines: DiffLine[], side: 'left' | 'right') => (
    <div
      className={`max-h-[62vh] min-h-[280px] overflow-auto rounded-2xl border text-sm shadow-inner ${palette.diffPanel}`}
      onCopy={(event) => copyDiffCheckerSelection(event, event.currentTarget)}
    >
      {lines.map((line, index) => (
        <div
          key={`${side}-${index}`}
          data-filler={line.lineNumber === null ? '' : undefined}
          className={`flex min-h-[34px] border-b last:border-b-0 ${palette.rowBorder} ${getLineClassName(line.type, side, isDark)} ${line.type === 'line_break_change' && !line.text ? (isDark ? 'bg-emerald-950/30' : 'bg-emerald-50') : ''}`}
          dir="auto"
          style={{ unicodeBidi: 'plaintext' }}
        >
          <span data-gutter="" className={`w-11 shrink-0 border-r px-2 py-1.5 text-right text-[11px] tabular-nums select-none ${palette.diffGutter}`}>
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

  const renderChangeList = () => {
    if (!diffResult || diffResult.explanations.length === 0) return null;
    const changes = diffResult.explanations;
    const listed = showAllChanges ? changes : changes.slice(0, MAX_LISTED_CHANGES);
    return (
      <details open className={`rounded-2xl border p-4 ${cardSurface}`}>
        <summary className={`cursor-pointer text-sm font-bold ${labelText}`}>
          Change list ({changes.length.toLocaleString()})
        </summary>
        <ol className="mt-3 flex max-h-[320px] flex-col gap-1.5 overflow-auto">
          {listed.map((change, index) => (
            <li key={index} className={`flex gap-3 rounded-lg border px-3 py-2 text-xs ${palette.queueItem}`}>
              <span className={`w-32 shrink-0 font-semibold ${mutedText}`}>
                {change.side === 'left' ? 'Original' : 'Changed'} line {change.line}
              </span>
              <span className="min-w-0 flex-1 break-words" dir="auto">{change.description}</span>
            </li>
          ))}
        </ol>
        {changes.length > listed.length && (
          <Button onPress={() => setShowAllChanges(true)} className={btnSecondary + ' mt-3'}>
            Show all {changes.length.toLocaleString()} changes
          </Button>
        )}
      </details>
    );
  };

  const renderChangeLegend = () => {
    if (!diffResult) return null;
    const legendItems = [
      ['bg-amber-200', 'Text / letter change'],
      ['bg-blue-200', 'Bold change'],
      ['bg-purple-200', 'Italic change'],
      ['bg-cyan-200', 'Underline change'],
      ['bg-pink-200', 'Strikethrough change'],
      ['bg-teal-200', 'Link / other formatting'],
      ['bg-orange-300', 'Spacing change'],
      ['bg-emerald-200', 'Line break change'],
      ['bg-emerald-500', 'Line added'],
      ['bg-rose-500', 'Line removed'],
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
            <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${palette.logo} text-white shadow-lg shadow-blue-950/30`}>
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

        <section className={`rounded-2xl border p-3 shadow-xl sm:p-4 ${cardSurface}`}>
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <Button onPress={handleRunUnicodeSelfCheck} className={btnSecondary}>
                <ShieldCheck size={15} /> Self-check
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
              {!isEditing && (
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
              <Button onPress={handleUndo} className={btnSecondary} isDisabled={history.index <= 0}>
                <RotateCcw size={15} />
                Undo
              </Button>
              <Button onPress={handleRedo} className={btnSecondary} isDisabled={history.index >= history.items.length - 1}>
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
                <p className={`text-sm font-bold ${labelText}`}>Multilingual text and paste self-check</p>
                <p className={`mt-1 text-xs ${mutedText}`}>
                  {unicodeSelfTestResults.filter((item) => item.passed).length} of {unicodeSelfTestResults.length} checks passed in this browser.
                  This verifies character, formatting and paste handling, not translation meaning or linguistic quality.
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

        {!isEditing && diffResult && (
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
                      {renderChangeList()}
                    </section>
        )}

        {(isEditing || (Boolean(diffResult) && showSourceEditors)) && (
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
                                <p className={`mt-0.5 text-[11px] ${mutedText}`}>{leftMetrics.graphemes.toLocaleString()} graphemes · {leftMetrics.codePoints.toLocaleString()} code points · {leftMetrics.lines.toLocaleString()} lines</p>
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
                                <p className={`mt-0.5 text-[11px] ${mutedText}`}>{rightMetrics.graphemes.toLocaleString()} graphemes · {rightMetrics.codePoints.toLocaleString()} code points · {rightMetrics.lines.toLocaleString()} lines</p>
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
