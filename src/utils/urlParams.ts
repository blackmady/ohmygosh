import { DeviceViewport, FullscreenMode, UrlViewConfig, ViewMode } from '../types';

function parseBoolParam(val: string | null): boolean | undefined {
  if (val === null) return undefined;
  const normalized = val.trim().toLowerCase();
  if (['1', 'true', 'yes', 'on', 'show'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'off', 'hide', 'none'].includes(normalized)) return false;
  return undefined;
}

/**
 * Extracts merged URLSearchParams from both window.location.search (?a=1)
 * and window.location.hash (#id=cp_xxx&view=pure).
 * Hash params take precedence over query params if both exist.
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

  // 1. Parse search query params
  if (searchStr) {
    const sp = new URLSearchParams(searchStr);
    sp.forEach((value, key) => {
      merged.set(key.toLowerCase(), value);
    });
  }

  // 2. Parse hash params (supports #id=xxx&view=pure, #view=fullscreen, #cp_xxx&view=code)
  if (hashStr && hashStr.length > 1) {
    const rawHash = hashStr.slice(1);
    const hp = new URLSearchParams(rawHash);
    hp.forEach((value, key) => {
      // Ignore bare snippet ID token like #cp_xxxx where value is empty
      if (key.startsWith('cp_') && value === '') return;
      merged.set(key.toLowerCase(), value);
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
 * Builds a permanent share URL with optional view/display parameters cleanly appended to hash
 */
export function buildShareUrlWithParams(
  baseUrl: string,
  options: ShareUrlParamOptions
): string {
  if (!baseUrl) return '';

  const extraParams: string[] = [];

  if (options.view && options.view !== 'split') {
    extraParams.push(`view=${encodeURIComponent(options.view)}`);
  }

  const isFullscreenView = options.view === 'fullscreen' || options.view === 'pure';

  if (!isFullscreenView) {
    if (options.hideHeader) extraParams.push('header=0');
    if (options.hideSidebar) extraParams.push('sidebar=0');
    if (options.readOnly && (options.view === 'code' || options.view === 'split')) {
      extraParams.push('readonly=1');
    }
  } else {
    if (options.view === 'pure' && options.disableEsc) {
      extraParams.push('esc=0');
    }
  }

  if (options.device && options.device !== 'desktop' && options.view !== 'code') {
    extraParams.push(`device=${encodeURIComponent(options.device)}`);
  }

  if (options.file && options.file.trim()) {
    extraParams.push(`file=${encodeURIComponent(options.file.trim())}`);
  }

  if (extraParams.length === 0) return baseUrl;

  const separator = baseUrl.includes('#') ? '&' : '#';
  return `${baseUrl}${separator}${extraParams.join('&')}`;
}
