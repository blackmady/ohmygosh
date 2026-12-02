import { DeviceViewport, FullscreenMode, UrlViewConfig, ViewMode } from '../types';

const CLOUDPASTE_PARAM_KEYS = new Set([
  'id',
  's',
  'data',
  'd',
  'view',
  'mode',
  'layout',
  'fullscreen',
  'fs',
  'controls',
  'toolbar',
  'bar',
  'ui',
  'header',
  'nav',
  'navbar',
  'sidebar',
  'tree',
  'files',
  'banner',
  'device',
  'viewport',
  'vp',
  'file',
  'path',
  'active',
  'theme',
  'tab',
  'toc',
  'outline',
  'wrap',
  'wordwrap',
  'readonly',
  'ro',
  'esc',
  'exit',
  'lock',
  'locked',
  'footer',
  'status',
]);

function parseBoolParam(val: string | null): boolean | undefined {
  if (val === null) return undefined;
  const normalized = val.trim().toLowerCase();
  if (['1', 'true', 'yes', 'on', 'show'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'off', 'hide', 'none'].includes(normalized)) return false;
  return undefined;
}

/**
 * Determines whether a URL hash string carries CloudPaste app/view parameters
 * (e.g. `#id=cp_xxx&view=pure`, `#cp_xxx`, `#data=...`, `#view=fullscreen`)
 * vs. a regular in-page document anchor (e.g. `#deepseek-v4-1-flash-uncensored`).
 */
export function isCloudPasteHash(hashStr?: string): boolean {
  const raw = (hashStr ?? (typeof window !== 'undefined' ? window.location.hash : '')).trim();
  if (!raw || raw === '#') return false;
  const body = raw.startsWith('#') ? raw.slice(1) : raw;
  if (!body) return false;

  // Legacy direct snippet ID hash like #cp_xxxx or #cp_xxxx&view=pure
  if (body.startsWith('cp_')) return true;

  // Document anchors don't contain '=' key-value pairs
  if (!body.includes('=')) return false;

  const hp = new URLSearchParams(body);
  for (const [key] of hp.entries()) {
    if (CLOUDPASTE_PARAM_KEYS.has(key.toLowerCase())) {
      return true;
    }
  }
  return false;
}

/**
 * Extracts pure document anchor ID if the current hash is an in-page anchor (not CloudPaste params)
 */
export function getDocumentAnchorFromHash(hashStr?: string): string | null {
  const raw = (hashStr ?? (typeof window !== 'undefined' ? window.location.hash : '')).trim();
  if (!raw || raw === '#' || isCloudPasteHash(raw)) return null;
  const body = raw.startsWith('#') ? raw.slice(1) : raw;
  if (!body) return null;
  try {
    return decodeURIComponent(body);
  } catch {
    return body;
  }
}

/**
 * Promotes legacy CloudPaste parameters from `#hash` (e.g. `#id=cp_xxx&view=pure`)
 * into `?query` (`?id=cp_xxx&view=pure`) via history.replaceState so `#hash` remains
 * completely free for in-page document anchors like `#deepseek-v4-1-flash-uncensored`.
 * Skips promoting huge legacy `#data=` / `#d=` base64 payloads to avoid query-length limits.
 */
export function normalizeLegacyHashToQuery(): boolean {
  if (typeof window === 'undefined') return false;
  const rawHash = window.location.hash || '';
  if (!isCloudPasteHash(rawHash)) return false;

  const body = rawHash.slice(1);
  // Keep huge compressed legacy #data= / #d= in hash
  if (/(^|&)(data|d)=/i.test(body)) return false;

  const queryParams = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(body);
  const preservedNonAppTokens: string[] = [];

  if (body.startsWith('cp_')) {
    const firstToken = body.split('&')[0];
    if (firstToken && !queryParams.has('id')) {
      queryParams.set('id', firstToken);
    }
  }

  hashParams.forEach((value, key) => {
    const lowerKey = key.toLowerCase();
    if (key.startsWith('cp_') && value === '') {
      if (!queryParams.has('id')) {
        queryParams.set('id', key);
      }
      return;
    }
    if (CLOUDPASTE_PARAM_KEYS.has(lowerKey)) {
      queryParams.set(lowerKey, value);
    } else if (value === '') {
      preservedNonAppTokens.push(key);
    }
  });

  const nextSearch = queryParams.toString();
  const nextHash = preservedNonAppTokens.length > 0 ? `#${preservedNonAppTokens[0]}` : '';
  const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${nextHash}`;

  try {
    window.history.replaceState(null, '', nextUrl);
    return true;
  } catch {
    return false;
  }
}

/**
 * Updates query parameters via history.replaceState while preserving existing
 * query parameters (like `view`, `device`, `sidebar`) and any document `#anchor`.
 */
export function updateQueryParams(
  updates: Record<string, string | null | undefined>,
  options: { clearHash?: boolean } = {}
): void {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams(window.location.search);

  Object.entries(updates).forEach(([key, value]) => {
    if (value === null || value === undefined || value === '') {
      params.delete(key);
    } else {
      params.set(key, value);
    }
  });

  const nextSearch = params.toString();
  const currentHash = options.clearHash
    ? ''
    : isCloudPasteHash(window.location.hash)
    ? ''
    : window.location.hash;
  const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${currentHash}`;

  try {
    window.history.replaceState(null, '', nextUrl);
  } catch {
    // ignore history errors in restricted sandboxes
  }
}

/**
 * Extracts merged URLSearchParams from window.location.search (?a=1)
 * and legacy CloudPaste hashes (#id=cp_xxx&view=pure).
 * Pure document anchors like #deepseek-v4-1-flash-uncensored are NEVER treated as app params.
 */
export function getCombinedUrlParams(customUrl?: string): URLSearchParams {
  const merged = new URLSearchParams();
  if (typeof window === 'undefined' && !customUrl) return merged;

  let searchStr = '';
  let hashStr = '';

  if (customUrl) {
    try {
      const parsed = new URL(customUrl, 'http://localhost');
      searchStr = parsed.search;
      hashStr = parsed.hash;
    } catch {
      return merged;
    }
  } else {
    searchStr = window.location.search || '';
    hashStr = window.location.hash || '';
  }

  // 1. Parse search query params (primary source of truth)
  if (searchStr) {
    const sp = new URLSearchParams(searchStr);
    sp.forEach((value, key) => {
      merged.set(key.toLowerCase(), value);
    });
  }

  // 2. Parse hash params ONLY if the hash contains CloudPaste state params
  if (hashStr && hashStr.length > 1 && isCloudPasteHash(hashStr)) {
    const rawHash = hashStr.slice(1);
    const hp = new URLSearchParams(rawHash);
    hp.forEach((value, key) => {
      if (key.startsWith('cp_') && value === '') return;
      const lower = key.toLowerCase();
      if (CLOUDPASTE_PARAM_KEYS.has(lower) && !merged.has(lower)) {
        merged.set(lower, value);
      }
    });
  }

  return merged;
}

/**
 * Parses comprehensive view & presentation options from the current URL
 */
export function parseUrlViewConfig(customUrl?: string): UrlViewConfig {
  const params = getCombinedUrlParams(customUrl);

  const getFirst = (...keys: string[]): string | null => {
    for (const k of keys) {
      const v = params.get(k);
      if (v !== null && v.trim() !== '') return v.trim();
    }
    return null;
  };

  const viewParam = getFirst('view', 'mode', 'layout')?.toLowerCase() || null;
  const fsParam = getFirst('fullscreen', 'fs')?.toLowerCase() || null;
  const controlsParam = parseBoolParam(getFirst('controls', 'toolbar', 'bar', 'ui'));
  const headerParam = parseBoolParam(getFirst('header', 'nav', 'navbar'));
  const sidebarParam = parseBoolParam(getFirst('sidebar', 'tree', 'files'));
  const bannerParam = parseBoolParam(getFirst('banner'));
  const deviceParam = getFirst('device', 'viewport', 'vp')?.toLowerCase() || null;
  const fileParam = getFirst('file', 'path', 'active') || undefined;
  const themeParam = getFirst('theme')?.toLowerCase() || null;
  const tabParam = getFirst('tab')?.toLowerCase() || null;
  const tocParam = parseBoolParam(getFirst('toc', 'outline'));
  const wrapParam = parseBoolParam(getFirst('wrap', 'wordwrap'));
  const readOnlyParam = parseBoolParam(getFirst('readonly', 'ro'));
  const escParam = parseBoolParam(getFirst('esc', 'exit'));
  const lockParam = parseBoolParam(getFirst('lock', 'locked'));
  const footerParam = parseBoolParam(getFirst('footer', 'status'));

  let viewMode: ViewMode = 'split';
  let fullscreenMode: FullscreenMode = 'none';

  // 1. Resolve view / mode
  if (viewParam) {
    if (['split', 'both', 'default'].includes(viewParam)) {
      viewMode = 'split';
      fullscreenMode = 'none';
    } else if (['code', 'editor', 'source'].includes(viewParam)) {
      viewMode = 'code';
      fullscreenMode = 'none';
    } else if (['preview', 'result', 'window', 'render'].includes(viewParam)) {
      viewMode = 'preview';
      fullscreenMode = 'none';
    } else if (['fullscreen', 'full', 'fs'].includes(viewParam)) {
      viewMode = 'preview';
      fullscreenMode = 'standard';
    } else if (['pure', 'kiosk', 'clean', 'embed', 'presentation', 'immersive', 'bare', 'raw'].includes(viewParam)) {
      viewMode = 'preview';
      fullscreenMode = 'pure';
    }
  }

  // 2. Resolve explicit fullscreen / fs shorthand
  if (fsParam) {
    if (['pure', 'kiosk', 'clean', 'bare', 'immersive'].includes(fsParam)) {
      viewMode = 'preview';
      fullscreenMode = 'pure';
    } else if (parseBoolParam(fsParam) === true) {
      viewMode = 'preview';
      fullscreenMode = fullscreenMode === 'pure' ? 'pure' : 'standard';
    } else if (parseBoolParam(fsParam) === false) {
      fullscreenMode = 'none';
    }
  }

  // 3. controls=0 / toolbar=0 upgrades standard fullscreen to pure fullscreen
  if (controlsParam === false) {
    if (fullscreenMode === 'standard') {
      fullscreenMode = 'pure';
    } else if (viewMode === 'preview' && fullscreenMode === 'none' && headerParam === false) {
      fullscreenMode = 'pure';
    }
  } else if (controlsParam === true && fullscreenMode === 'pure') {
    fullscreenMode = 'standard';
  }

  // 4. Device viewport
  let device: DeviceViewport = 'desktop';
  if (deviceParam) {
    if (['mobile', 'phone', 'h5', 'sm'].includes(deviceParam)) {
      device = 'mobile';
    } else if (['tablet', 'pad', 'ipad', 'md'].includes(deviceParam)) {
      device = 'tablet';
    } else {
      device = 'desktop';
    }
  }

  // 5. Theme & Tab
  const theme: 'dark' | 'light' | undefined =
    themeParam === 'light' ? 'light' : themeParam === 'dark' ? 'dark' : undefined;
  const tab: 'preview' | 'console' | undefined =
    tabParam === 'console' ? 'console' : tabParam === 'preview' ? 'preview' : undefined;

  // 6. Chrome visibility
  const showHeader = headerParam !== undefined ? headerParam : true;
  const showSidebar = sidebarParam !== undefined ? sidebarParam : true;
  const showBanner = bannerParam !== undefined ? bannerParam : showHeader;

  // 7. ESC exit behavior (default true unless esc=0 or lock=1)
  const allowEscExit =
    lockParam === true ? false : escParam !== undefined ? escParam : true;

  // 8. Footer visibility in previews (default false in pure mode so display is 100% pure)
  const showFooter =
    footerParam !== undefined ? footerParam : fullscreenMode !== 'pure';

  // 9. TOC visibility for Markdown (default false in pure mode unless explicitly requested)
  const showToc =
    tocParam !== undefined ? tocParam : fullscreenMode === 'pure' ? false : undefined;

  const hasCustomViewParams = Boolean(
    viewParam ||
      fsParam ||
      controlsParam !== undefined ||
      headerParam !== undefined ||
      sidebarParam !== undefined ||
      deviceParam ||
      fileParam ||
      themeParam ||
      tabParam ||
      readOnlyParam !== undefined
  );

  return {
    viewMode,
    fullscreenMode,
    showHeader,
    showSidebar,
    showBanner,
    device,
    file: fileParam,
    theme,
    tab,
    showToc,
    wordWrap: wrapParam,
    readOnly: readOnlyParam === true,
    allowEscExit,
    showFooter,
    hasCustomViewParams,
  };
}

export type SharePresetView = 'split' | 'code' | 'preview' | 'fullscreen' | 'pure';

export interface ShareUrlParamOptions {
  view: SharePresetView;
  hideHeader?: boolean;
  hideSidebar?: boolean;
  device?: DeviceViewport;
  file?: string;
  readOnly?: boolean;
  disableEsc?: boolean;
}

/**
 * Builds a permanent share URL with all view/display parameters placed in the `?query`
 * string (e.g. `https://domain/?id=cp_xxx&view=pure`), keeping `#hash` 100% free
 * for document anchors like `#deepseek-v4-1-flash-uncensored`.
 */
export function buildShareUrlWithParams(
  baseUrl: string,
  options: ShareUrlParamOptions
): string {
  if (!baseUrl) return '';

  try {
    const url = new URL(baseUrl, typeof window !== 'undefined' ? window.location.origin : 'https://localhost');

    // If baseUrl had legacy `#id=...`, promote it into query string
    if (url.hash && isCloudPasteHash(url.hash)) {
      const hp = new URLSearchParams(url.hash.slice(1));
      hp.forEach((v, k) => {
        if (CLOUDPASTE_PARAM_KEYS.has(k.toLowerCase())) {
          url.searchParams.set(k.toLowerCase(), v);
        }
      });
      url.hash = '';
    }

    if (options.view && options.view !== 'split') {
      url.searchParams.set('view', options.view);
    }

    const isFullscreenView = options.view === 'fullscreen' || options.view === 'pure';

    if (!isFullscreenView) {
      if (options.hideHeader) url.searchParams.set('header', '0');
      if (options.hideSidebar) url.searchParams.set('sidebar', '0');
      if (options.readOnly && (options.view === 'code' || options.view === 'split')) {
        url.searchParams.set('readonly', '1');
      }
    } else if (options.view === 'pure' && options.disableEsc) {
      url.searchParams.set('esc', '0');
    }

    if (options.device && options.device !== 'desktop' && options.view !== 'code') {
      url.searchParams.set('device', options.device);
    }

    if (options.file && options.file.trim()) {
      url.searchParams.set('file', options.file.trim());
    }

    return url.toString();
  } catch {
    return baseUrl;
  }
}
