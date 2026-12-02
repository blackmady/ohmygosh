import React, { useMemo, useState, useRef, useEffect } from 'react';
import { FileItem } from '../../types';
import { marked, Renderer } from 'marked';
import hljs from 'highlight.js';
import 'highlight.js/styles/atom-one-dark.css';
import {
  List,
  BookOpen,
  Copy,
  Check,
  Clock,
  FileText,
  Sun,
  Moon,
  Minimize2,
} from 'lucide-react';
import { useFloatingFullscreen } from '../../utils/useFloatingFullscreen';
import { getDocumentAnchorFromHash, isCloudPasteHash } from '../../utils/urlParams';

interface MarkdownPreviewProps {
  currentFile: FileItem;
  isFullscreen?: boolean;
  isPureFullscreen?: boolean;
  allowEscExit?: boolean;
  initialTheme?: 'dark' | 'light';
  initialShowToc?: boolean;
  onExitFullscreen?: () => void;
}

export const MarkdownPreview: React.FC<MarkdownPreviewProps> = ({
  currentFile,
  isFullscreen = false,
  isPureFullscreen = false,
  allowEscExit = true,
  initialTheme,
  initialShowToc,
  onExitFullscreen = () => {},
}) => {
  const [copiedRaw, setCopiedRaw] = useState(false);
  const [showToc, setShowToc] = useState(initialShowToc ?? !isPureFullscreen);
  const [theme, setTheme] = useState<'dark' | 'light'>(initialTheme || 'dark');
  const [activeHeadingId, setActiveHeadingId] = useState<string>('');
  const contentContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialTheme) {
      setTheme(initialTheme);
    }
  }, [initialTheme]);

  useEffect(() => {
    if (initialShowToc !== undefined) {
      setShowToc(initialShowToc);
    } else if (isPureFullscreen) {
      setShowToc(false);
    }
  }, [initialShowToc, isPureFullscreen]);

  const {
    showFloatingBar,
    showHint,
    handleTopTriggerEnter,
    handleTopTriggerLeave,
    handleBarMouseEnter,
    handleBarMouseLeave,
  } = useFloatingFullscreen(isFullscreen, onExitFullscreen, {
    pureMode: isPureFullscreen,
    allowEscExit,
  });

  // Compute stats
  const stats = useMemo(() => {
    const text = currentFile.content.replace(/[#*`_~[\]()]/g, ' ').trim();
    const words = text ? text.split(/\s+/).length : 0;
    const chars = text.length;
    const minutes = Math.max(1, Math.ceil(words / 220));
    return { words, chars, minutes };
  }, [currentFile.content]);

  // Configure custom marked renderer
  const { html, toc } = useMemo(() => {
    try {
      const extractedToc: Array<{ level: number; text: string; id: string }> = [];
      const renderer = new Renderer();

      renderer.heading = ({ text, depth }) => {
        const plainText = text.replace(/<[^>]+>/g, '').trim();
        const id =
          plainText
            .toLowerCase()
            .replace(/[^\w\u4e00-\u9fa5]+/g, '-')
            .replace(/^-+|-+$/g, '') || `sec-${extractedToc.length + 1}`;

        if (depth <= 3) {
          extractedToc.push({ level: depth, text: plainText, id });
        }

        const sizeClasses: Record<number, string> = {
          1: 'text-2xl font-bold tracking-tight text-white mt-8 mb-4 pb-3 border-b border-neutral-800 flex items-center gap-2 group',
          2: 'text-xl font-semibold tracking-tight text-neutral-100 mt-7 mb-3 pb-2 border-b border-neutral-800/60 flex items-center gap-2 group',
          3: 'text-lg font-semibold text-neutral-200 mt-6 mb-2 flex items-center gap-2 group',
          4: 'text-base font-medium text-neutral-200 mt-5 mb-2',
          5: 'text-sm font-medium text-neutral-300 mt-4 mb-1',
          6: 'text-xs font-semibold text-neutral-400 uppercase tracking-wider mt-3 mb-1',
        };

        const currentClass = sizeClasses[depth] || sizeClasses[3];

        return `
          <h${depth} id="${id}" class="${currentClass} scroll-mt-6">
            <span>${text}</span>
            <a href="#${id}" class="opacity-0 group-hover:opacity-100 text-orange-400/80 hover:text-orange-300 transition-opacity ml-1.5" title="点击定位锚点">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>
            </a>
          </h${depth}>
        `;
      };

      renderer.code = ({ text, lang }) => {
        const cleanLang = (lang || '').trim().toLowerCase();
        let highlighted = '';

        try {
          if (cleanLang && hljs.getLanguage(cleanLang)) {
            highlighted = hljs.highlight(text, { language: cleanLang, ignoreIllegals: true }).value;
          } else {
            highlighted = hljs.highlightAuto(text).value;
          }
        } catch {
          highlighted = text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
        }

        const encodedCode = encodeURIComponent(text);
        const displayLang = cleanLang ? cleanLang.toUpperCase() : 'CODE';

        return `
          <div class="code-block-container my-5 rounded-xl border border-neutral-800 bg-neutral-900/90 overflow-hidden shadow-lg">
            <div class="flex items-center justify-between px-4 py-2 border-b border-neutral-800/80 bg-neutral-950/60 text-xs font-mono text-neutral-400 select-none">
              <div class="flex items-center gap-2">
                <span class="w-2.5 h-2.5 rounded-full bg-orange-500/80"></span>
                <span class="text-[11px] font-semibold text-neutral-300 tracking-wider">${displayLang}</span>
              </div>
              <button 
                onclick="window.__cloudPasteCopyCode(this, '${encodedCode}')" 
                class="flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                <span>复制代码</span>
              </button>
            </div>
            <pre class="p-4 m-0 overflow-x-auto text-[13px] leading-6 font-mono text-neutral-200 bg-transparent"><code class="hljs !bg-transparent !p-0 font-mono">${highlighted}</code></pre>
          </div>
        `;
      };

      renderer.codespan = ({ text }) => {
        return `<code class="px-1.5 py-0.5 rounded-md bg-neutral-800/90 text-orange-300 font-mono text-xs border border-neutral-700/60 mx-0.5">${text}</code>`;
      };

      renderer.link = ({ href, text, title }) => {
        let isExternal = href.startsWith('http');
        if (isExternal && typeof window !== 'undefined') {
          try {
            const parsedUrl = new URL(href);
            const isSamePageAnchor =
              parsedUrl.origin === window.location.origin &&
              parsedUrl.pathname === window.location.pathname &&
              !parsedUrl.search &&
              Boolean(parsedUrl.hash) &&
              !isCloudPasteHash(parsedUrl.hash);
            if (isSamePageAnchor) {
              isExternal = false;
            }
          } catch {
            // keep default
          }
        }
        const target = isExternal ? 'target="_blank" rel="noopener noreferrer"' : '';
        return `<a href="${href}" ${target} title="${title || ''}" class="text-orange-400 hover:text-orange-300 underline underline-offset-2 transition-colors font-medium">${text}</a>`;
      };

      renderer.checkbox = ({ checked }) => {
        return checked
          ? `<span class="inline-flex items-center justify-center w-4 h-4 rounded bg-orange-600 text-white mr-2 align-middle text-[10px] select-none font-bold">✓</span>`
          : `<span class="inline-flex items-center justify-center w-4 h-4 rounded border border-neutral-600 bg-neutral-900 mr-2 align-middle select-none"></span>`;
      };

      marked.use({ renderer });
      let parsed = marked.parse(currentFile.content, { gfm: true, breaks: true }) as string;

      parsed = parsed.replace(
        /<blockquote>\s*<p>\s*\[!(NOTE|INFO)\]\s*(?:<br\s*\/?>)?([\s\S]*?)<\/p>\s*<\/blockquote>/gi,
        (_, __, body) => `
          <div class="my-5 p-4 rounded-xl border border-sky-800/50 bg-sky-950/30 text-sky-200 shadow-sm">
            <div class="flex items-center gap-2 font-semibold text-sky-400 text-xs mb-1.5">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
              <span>NOTE / 重点提示</span>
            </div>
            <div class="text-xs text-sky-200/90 leading-relaxed">${body}</div>
          </div>
        `
      );

      parsed = parsed.replace(
        /<blockquote>\s*<p>\s*\[!TIP\]\s*(?:<br\s*\/?>)?([\s\S]*?)<\/p>\s*<\/blockquote>/gi,
        (_, body) => `
          <div class="my-5 p-4 rounded-xl border border-emerald-800/50 bg-emerald-950/30 text-emerald-200 shadow-sm">
            <div class="flex items-center gap-2 font-semibold text-emerald-400 text-xs mb-1.5">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"></path><path d="M9 18h6"></path><path d="M10 22h4"></path></svg>
              <span>TIP / 诀窍与建议</span>
            </div>
            <div class="text-xs text-emerald-200/90 leading-relaxed">${body}</div>
          </div>
        `
      );

      parsed = parsed.replace(
        /<blockquote>\s*<p>\s*\[!(WARNING|CAUTION)\]\s*(?:<br\s*\/?>)?([\s\S]*?)<\/p>\s*<\/blockquote>/gi,
        (_, __, body) => `
          <div class="my-5 p-4 rounded-xl border border-amber-800/50 bg-amber-950/30 text-amber-200 shadow-sm">
            <div class="flex items-center gap-2 font-semibold text-amber-400 text-xs mb-1.5">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
              <span>WARNING / 注意事项</span>
            </div>
            <div class="text-xs text-amber-200/90 leading-relaxed">${body}</div>
          </div>
        `
      );

      return { html: parsed, toc: extractedToc };
    } catch (err) {
      console.error('Markdown parse error:', err);
      return { html: '<p class="text-red-400">无法解析 Markdown 内容</p>', toc: [] };
    }
  }, [currentFile.content]);

  useEffect(() => {
    (window as any).__cloudPasteCopyCode = (btnEl: HTMLElement, encoded: string) => {
      try {
        const raw = decodeURIComponent(encoded);
        navigator.clipboard.writeText(raw);
        const originalText = btnEl.innerHTML;
        btnEl.innerHTML = `
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#22c55e" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
          <span style="color: #22c55e">已复制</span>
        `;
        setTimeout(() => {
          btnEl.innerHTML = originalText;
        }, 2000);
      } catch (e) {
        console.error(e);
      }
    };
  }, []);

  const handleCopyRaw = () => {
    navigator.clipboard.writeText(currentFile.content);
    setCopiedRaw(true);
    setTimeout(() => setCopiedRaw(false), 2000);
  };

  const findElementByAnchorId = (id: string): HTMLElement | null => {
    if (!id) return null;
    const container = contentContainerRef.current;
    if (container) {
      const candidates = container.querySelectorAll<HTMLElement>('[id]');
      for (const el of Array.from(candidates)) {
        if (el.id === id) return el;
      }
      const lower = id.toLowerCase();
      for (const el of Array.from(candidates)) {
        if (el.id.toLowerCase() === lower) return el;
      }
    }
    return document.getElementById(id);
  };

  const scrollToHeading = (id: string, updateUrlHash = true) => {
    setActiveHeadingId(id);
    const el = findElementByAnchorId(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (updateUrlHash && typeof window !== 'undefined' && id) {
      try {
        const nextUrl = `${window.location.pathname}${window.location.search}#${encodeURIComponent(id)}`;
        window.history.replaceState(null, '', nextUrl);
      } catch {
        // ignore history error
      }
    }
  };

  // Auto-scroll to document anchor if URL opened with ?id=...&view=...#section-anchor
  useEffect(() => {
    const anchorId = getDocumentAnchorFromHash();
    if (!anchorId) return;
    const timer = window.setTimeout(() => {
      const el = findElementByAnchorId(anchorId);
      if (el) {
        setActiveHeadingId(el.id);
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 80);
    return () => clearTimeout(timer);
  }, [html]);

  // Intercept in-page #anchor and same-origin pure-anchor URLs (e.g. https://domain/#section)
  // so view & id query parameters are always preserved without resetting to default view
  const handleContentClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    const anchor = target?.closest('a');
    if (!anchor) return;

    const rawHref = (anchor.getAttribute('href') || '').trim();
    if (!rawHref) return;

    // 1. Relative anchor link: #deepseek-v4-1-flash-uncensored
    if (rawHref.startsWith('#')) {
      e.preventDefault();
      let anchorId = rawHref.slice(1);
      try {
        anchorId = decodeURIComponent(anchorId);
      } catch {
        // keep raw
      }
      if (anchorId) {
        scrollToHeading(anchorId, true);
      }
      return;
    }

    // 2. Same-origin anchor link without app params: https://omg.pgit.top/#deepseek-v4-1-flash-uncensored
    try {
      const parsed = new URL(anchor.href);
      const isSameOriginPath =
        parsed.origin === window.location.origin &&
        (parsed.pathname === window.location.pathname || parsed.pathname === '/');

      if (isSameOriginPath && !parsed.search && parsed.hash && !isCloudPasteHash(parsed.hash)) {
        e.preventDefault();
        let anchorId = parsed.hash.slice(1);
        try {
          anchorId = decodeURIComponent(anchorId);
        } catch {
          // keep raw
        }
        if (anchorId) {
          scrollToHeading(anchorId, true);
        }
      }
    } catch {
      // allow default navigation for non-standard hrefs
    }
  };

  const isLight = theme === 'light';

  const toolbarControls = (
    <div className="flex items-center gap-2">
      {/* TOC Toggle button */}
      {toc.length > 0 && (
        <button
          onClick={() => setShowToc(!showToc)}
          title="切换目录大纲"
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
            showToc
              ? isLight
                ? 'bg-neutral-200 text-neutral-900'
                : 'bg-neutral-800 text-white'
              : isLight
              ? 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100'
              : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
          }`}
        >
          <List className="w-3.5 h-3.5 text-orange-400" />
          <span>目录大纲 ({toc.length})</span>
        </button>
      )}

      {/* Theme switcher */}
      <button
        onClick={() => setTheme(isLight ? 'dark' : 'light')}
        title={isLight ? '切换为深色模式' : '切换为浅色阅读模式'}
        className={`p-1.5 rounded-md transition-colors ${
          isLight
            ? 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100'
            : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
        }`}
      >
        {isLight ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
      </button>

      {/* Copy raw */}
      <button
        onClick={handleCopyRaw}
        className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
          isLight
            ? 'bg-neutral-200 hover:bg-neutral-300 text-neutral-800'
            : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200'
        }`}
      >
        {copiedRaw ? (
          <Check className="w-3.5 h-3.5 text-emerald-500" />
        ) : (
          <Copy className="w-3.5 h-3.5" />
        )}
        <span>{copiedRaw ? '已复制' : '复制原文'}</span>
      </button>

      {isFullscreen && (
        <button
          onClick={onExitFullscreen}
          className="flex items-center gap-1 px-3 py-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 hover:text-white rounded-md text-xs font-medium transition-colors ml-2 border border-neutral-700"
        >
          <Minimize2 className="w-3.5 h-3.5" />
          <span>退出全屏 (ESC)</span>
        </button>
      )}
    </div>
  );

  return (
    <div
      className={`flex flex-col h-full w-full transition-colors duration-200 relative overflow-hidden ${
        isLight ? 'bg-neutral-50 text-neutral-900' : 'bg-neutral-950 text-neutral-200'
      }`}
    >
      {/* Fullscreen Floating Toolbar System (omitted in pure mode) */}
      {isFullscreen ? (
        isPureFullscreen ? null : (
        <>
          <div
            onMouseEnter={handleTopTriggerEnter}
            onMouseLeave={handleTopTriggerLeave}
            className="fixed top-0 left-0 right-0 h-8 z-50 pointer-events-auto"
          />

          <div
            className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 bg-neutral-900/90 border border-neutral-700/80 rounded-full text-xs text-neutral-200 shadow-xl pointer-events-none transition-all duration-500 flex items-center gap-2 ${
              showHint ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse" />
            <span>已进入全屏 · 鼠标移至顶部显示工具栏 · 按 ESC 退出</span>
          </div>

          <div
            onMouseEnter={handleBarMouseEnter}
            onMouseLeave={handleBarMouseLeave}
            className={`fixed top-0 left-0 right-0 z-50 px-4 py-2 bg-neutral-950/90 backdrop-blur-xl border-b border-neutral-800 shadow-2xl flex items-center justify-between text-xs transition-all duration-300 transform ${
              showFloatingBar
                ? 'translate-y-0 opacity-100 pointer-events-auto'
                : '-translate-y-full opacity-0 pointer-events-none'
            }`}
          >
            <div className="flex items-center gap-3">
              <span className="font-semibold text-white truncate max-w-[160px]">
                {currentFile.name}
              </span>
              <span className="text-[10px] text-neutral-400 bg-neutral-800 px-2 py-0.5 rounded font-mono">
                MARKDOWN
              </span>
              <div className="h-4 w-px bg-neutral-800" />
              <div className="flex items-center gap-2.5 text-[11px] text-neutral-400">
                <span>{stats.words.toLocaleString()} 词</span>
                <span>·</span>
                <span>约 {stats.minutes} 分钟阅读</span>
              </div>
            </div>

            {toolbarControls}
          </div>
        </>
        )
      ) : (
        <div
          className={`flex items-center justify-between px-4 py-2 border-b text-xs select-none ${
            isLight ? 'bg-white border-neutral-200' : 'bg-neutral-900 border-neutral-800'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 font-semibold">
              <BookOpen className="w-4 h-4 text-orange-500" />
              <span className={isLight ? 'text-neutral-800' : 'text-neutral-200'}>
                {currentFile.name}
              </span>
            </div>

            <div
              className={`hidden sm:flex items-center gap-2.5 text-[11px] ${
                isLight ? 'text-neutral-500' : 'text-neutral-400'
              }`}
            >
              <span>{stats.words.toLocaleString()} 词</span>
              <span aria-hidden="true" className="opacity-40">·</span>
              <span>约 {stats.minutes} 分钟阅读</span>
            </div>
          </div>

          {toolbarControls}
        </div>
      )}

      {/* Main Content Layout with optional TOC sidebar */}
      <div className="flex-1 flex overflow-hidden w-full h-full">
        {showToc && toc.length > 0 && (
          <aside
            className={`w-64 shrink-0 border-r overflow-y-auto p-4 text-xs transition-colors select-none ${
              isLight ? 'bg-neutral-100/70 border-neutral-200' : 'bg-neutral-900/50 border-neutral-800'
            }`}
          >
            <div className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[11px] mb-3 text-neutral-400">
              <List className="w-3.5 h-3.5 text-orange-500" />
              <span>本文目录大纲</span>
            </div>
            <nav className="space-y-1">
              {toc.map((item, idx) => {
                const isActive = activeHeadingId === item.id;
                return (
                  <button
                    key={idx}
                    onClick={() => scrollToHeading(item.id)}
                    style={{ paddingLeft: `${(item.level - 1) * 12 + 8}px` }}
                    className={`w-full text-left py-1.5 pr-2 rounded-lg text-xs truncate transition-all flex items-center gap-1.5 ${
                      isActive
                        ? 'bg-orange-500/10 text-orange-400 font-medium'
                        : isLight
                        ? 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200/60'
                        : 'text-neutral-400 hover:text-white hover:bg-neutral-800/60'
                    }`}
                  >
                    <span
                      className={`w-1 h-1 rounded-full ${
                        isActive ? 'bg-orange-500' : 'bg-neutral-600'
                      }`}
                    />
                    <span className="truncate">{item.text}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        )}

        {/* Beautiful Markdown Body Container */}
        <div
          ref={contentContainerRef}
          onClick={handleContentClick}
          className="flex-1 overflow-y-auto px-6 py-8 md:px-12 md:py-10 w-full h-full select-text"
        >
          <div
            className={`max-w-3xl mx-auto markdown-rendered-content ${
              isLight ? 'theme-light' : 'theme-dark'
            }`}
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </div>
      </div>
    </div>
  );
};
