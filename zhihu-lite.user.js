// ==UserScript==
// @name         简阅 · 知乎页面简化免登录
// @namespace    local.zhihu-lite
// @version      1.3.3
// @description  把知乎网页版替换为干净、无品牌痕迹的全屏阅读器「简阅」，保留关注、推荐、热榜、专栏、圈子入口，支持公开回答与评论、登录同步、连续加载和深色模式。
// @match        https://www.zhihu.com/*
// @run-at       document-start
// @grant        GM_xmlhttpRequest
// @connect      api.zhihu.com
// @connect      www.zhihu.com
// @noframes
// ==/UserScript==

(() => {
  'use strict';

  // @noframes 已禁止在 iframe 中运行；这里再做一次顶层窗口与站点保护，便于在测试环境直接注入。
  if (window.top !== window) return;
  try {
    if (location.protocol !== 'https:' || location.hostname !== 'www.zhihu.com') return;
  } catch (e) {
    return;
  }

  const VERSION = '1.3.3';
  const HOT_PAGE_TITLE = '今日热榜 · 简阅';
  const HOT_API = 'https://api.zhihu.com/topstory/hot-list';
  const ME_API = 'https://www.zhihu.com/api/v4/me';
  const DARK_KEY = 'zhihu-lite-dark';
  const LOGIN_FLAG = 'zhlite_login_mode';
  const SITE_BASE = 'https://www.zhihu.com';
  const SEARCH_PAGE = 'https://www.zhihu.com/search';
  const ANSWERS_INCLUDE = 'data[*].content,voteup_count,comment_count,author';
  const ANSWER_LONG_LIMIT = 900;
  const COMMENT_PAGE_SIZE = 20;
  const TAB_ORDER = ['follow', 'recommend', 'hot', 'column', 'circle'];
  const TAB_TITLES = { follow: '关注', recommend: '推荐', hot: '热榜', column: '专栏', circle: '圈子' };
  const RECOMMEND_API = 'https://api.zhihu.com/topstory/recommend?limit=10&desktop=true';
  const FOLLOW_API = 'https://api.zhihu.com/topstory/follow?limit=10&desktop=true';
  const COLUMN_RECOMMEND_API = 'https://www.zhihu.com/api/v4/column/recommend/web?limit=10';
  const COLUMN_HOT_API = 'https://www.zhihu.com/api/v4/column/hot-ranking';
  const RING_TAB_FEED_API = 'https://api.zhihu.com/rings/v1/root_tab/recommend_web?limit=10&offset=0';
  const RING_SQUARE_PAGE = 'https://www.zhihu.com/ring';

  const FAVICON = 'data:image/svg+xml,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
    '<rect x="2" y="2" width="60" height="60" rx="14" fill="#ffffff" stroke="#0969da" stroke-width="3"/>' +
    '<path d="M17 18.5c5.5-1.6 10.3-.7 15 2.2 4.7-2.9 9.5-3.8 15-2.2v27.2c-5.2-1.4-10.2-.5-15 2.3-4.8-2.8-9.8-3.7-15-2.3V18.5Z" fill="#ffffff" stroke="#0969da" stroke-width="3.2" stroke-linejoin="round"/>' +
    '<path d="M32 20.7v27.3M22 26.2c3.2-.5 5.8-.1 8 1.1M22 32.2c3.2-.5 5.8-.1 8 1.1M42 26.2c-3.2-.5-5.8-.1-8 1.1M42 32.2c-3.2-.5-5.8-.1-8 1.1" fill="none" stroke="#0969da" stroke-width="2.6" stroke-linecap="round"/>' +
    '</svg>'
  );

  const ICON_BOOK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 5.2c2.9-.9 5.5-.5 8.5 1.3 3-1.8 5.6-2.2 8.5-1.3v13.1c-2.8-.8-5.5-.4-8.5 1.4-3-1.8-5.7-2.2-8.5-1.4V5.2Z"/><path d="M12 6.5v13"/></svg>';
  const ICON_SEARCH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.2 4.2"/></svg>';
  const ICON_MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.2 14.2A8.6 8.6 0 0 1 9.8 3.8 8.7 8.7 0 1 0 20.2 14.2Z"/></svg>';
  const ICON_SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4.1"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/></svg>';

  const CSS = `
html.zhlite-active body > :not(#zhlite-root):not(script):not(style):not(link) { visibility:hidden !important; }
html.zhlite-active .Modal-wrapper, html.zhlite-active .Modal-Backdrop { display:none !important; }
html.zhlite-active, html.zhlite-active body { overflow:hidden !important; background:#f6f8fa !important; }
html.zhlite-dark.zhlite-active, html.zhlite-dark.zhlite-active body { background:#0d1117 !important; }

#zhlite-root {
  position:fixed !important; inset:0 !important; z-index:2147483646 !important;
  display:flex !important; flex-direction:column !important;
  width:100vw; height:100vh; height:100dvh; margin:0; padding:0; overflow:hidden;
  background:var(--bg); color:var(--text);
  font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans SC","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;
  font-size:15px; line-height:1.6; text-align:left; letter-spacing:0;
  -webkit-font-smoothing:antialiased; color-scheme:light;
  --bg:#f6f8fa; --panel:#ffffff; --surface:#f6f8fa; --surface-hover:#eef2f6;
  --border:#d0d7de; --border-strong:#afb8c1; --text:#1f2328; --text-2:#57606a; --text-3:#6e7781;
  --accent:#0969da; --accent-bg:#ddf4ff; --quote-border:#d0d7de;
  --shadow:0 1px 2px rgba(31,35,40,.05), 0 8px 24px rgba(140,149,159,.10);
}
html.zhlite-dark #zhlite-root {
  color-scheme:dark;
  --bg:#0d1117; --panel:#161b22; --surface:#21262d; --surface-hover:#30363d;
  --border:#30363d; --border-strong:#484f58; --text:#e6edf3; --text-2:#adbac7; --text-3:#768390;
  --accent:#58a6ff; --accent-bg:#1f2d40; --quote-border:#3b434b;
  --shadow:0 1px 2px rgba(0,0,0,.35), 0 10px 28px rgba(0,0,0,.32);
}
#zhlite-root *, #zhlite-root *::before, #zhlite-root *::after { box-sizing:border-box; }
#zhlite-root [hidden] { display:none !important; }
#zhlite-root button, #zhlite-root input { font:inherit; color:inherit; }
#zhlite-root button { cursor:pointer; }
#zhlite-root button:disabled { cursor:default; opacity:.55; }
#zhlite-root a { color:var(--accent); text-decoration:none; }
#zhlite-root a:hover { text-decoration:underline; }
#zhlite-root :focus-visible { outline:2px solid var(--accent); outline-offset:2px; }

.zhlite-topbar { height:60px; flex:0 0 60px; display:flex; align-items:center; justify-content:space-between; gap:16px; padding:0 24px; background:var(--panel); border-bottom:1px solid var(--border); position:relative; z-index:5; }
.zhlite-topbar-left, .zhlite-topbar-right { display:flex; align-items:center; gap:10px; min-width:0; }
.zhlite-topbar-left { flex:1 1 auto; }
.zhlite-topbar-right { flex:0 0 auto; }
.zhlite-brand { display:inline-flex; align-items:center; gap:8px; height:38px; padding:0 8px; border:0; background:transparent; border-radius:8px; color:var(--text); white-space:nowrap; flex:0 0 auto; }
.zhlite-brand:hover { background:var(--surface-hover); }
.zhlite-brand svg { width:22px; height:22px; color:var(--accent); flex:0 0 auto; }
.zhlite-brand-name { font-size:16px; font-weight:750; letter-spacing:.02em; }
.zhlite-brand-sub { font-size:12px; color:var(--text-2); padding-left:8px; border-left:1px solid var(--border); line-height:16px; }
.zhlite-search-form, .zhlite-filter-wrap { position:relative; display:flex; align-items:center; min-width:0; }
.zhlite-search-form { flex:1 1 260px; max-width:360px; }
.zhlite-search-form > svg, .zhlite-filter-wrap svg { position:absolute; left:10px; width:15px; height:15px; color:var(--text-2); pointer-events:none; }
#zhlite-filter { width:260px; max-width:32vw; height:36px; padding:0 12px 0 32px; border:1px solid var(--border); border-radius:9px; background:var(--surface); color:var(--text); font-size:13.5px; outline:none; transition:border-color .15s, box-shadow .15s, background .15s; }
#zhlite-search { width:100%; min-width:0; height:36px; padding:0 50px 0 32px; border:1px solid var(--border); border-radius:9px; background:var(--surface); color:var(--text); font-size:13.5px; outline:none; box-sizing:border-box; transition:border-color .15s, box-shadow .15s, background .15s; -webkit-appearance:none; appearance:none; }
#zhlite-search::-webkit-search-cancel-button { -webkit-appearance:none; appearance:none; }
#zhlite-filter::placeholder, #zhlite-search::placeholder { color:var(--text-2); }
#zhlite-filter:focus, #zhlite-search:focus { border-color:var(--accent); background:var(--panel); box-shadow:0 0 0 3px var(--accent-bg); }
.zhlite-search-submit { position:absolute; right:3px; top:3px; height:30px; padding:0 9px; border:0; border-radius:6px; background:transparent; color:var(--accent); font-size:12px; font-weight:650; white-space:nowrap; }
.zhlite-search-submit:hover { background:var(--accent-bg); }
.zhlite-btn { display:inline-flex; align-items:center; justify-content:center; gap:6px; height:36px; padding:0 12px; border:1px solid var(--border); border-radius:8px; background:var(--panel); color:var(--text); font-size:13.5px; font-weight:550; white-space:nowrap; transition:background .15s,border-color .15s,color .15s; }
.zhlite-btn:hover:not(:disabled) { background:var(--surface-hover); border-color:var(--border-strong); }
#zhlite-root .zhlite-btn-primary { background:var(--accent); border-color:var(--accent); color:#fff; }
html.zhlite-dark #zhlite-root .zhlite-btn-primary { color:#0d1117; }
.zhlite-btn-primary:hover:not(:disabled) { background:var(--accent); border-color:var(--accent); filter:brightness(1.06); }
.zhlite-btn-login { color:var(--accent); border-color:var(--accent); background:var(--panel); }
.zhlite-btn-login:hover:not(:disabled) { background:var(--accent-bg); border-color:var(--accent); }
.zhlite-btn-mini { height:28px; padding:0 8px; font-size:12px; border-radius:7px; font-weight:500; color:var(--text-2); }
.zhlite-btn-ghost { border-color:transparent; background:transparent; color:var(--text-2); }
.zhlite-btn-ghost:hover:not(:disabled) { background:var(--surface-hover); border-color:transparent; color:var(--text); }
.zhlite-btn-sm { height:32px; padding:0 12px; font-size:12.5px; border-radius:8px; }
.zhlite-icon-btn { width:36px; height:36px; display:inline-flex; align-items:center; justify-content:center; border:1px solid var(--border); border-radius:9px; background:var(--panel); color:var(--text-2); padding:0; transition:background .15s,color .15s,border-color .15s; }
.zhlite-icon-btn:hover { background:var(--surface-hover); color:var(--text); border-color:var(--border-strong); }
.zhlite-icon-btn svg { width:18px; height:18px; }
.zhlite-auth-slot { display:flex; align-items:center; gap:8px; min-width:0; }
.zhlite-auth-checking { display:inline-flex; align-items:center; gap:6px; color:var(--text-2); font-size:12.5px; white-space:nowrap; }
.zhlite-auth-name { max-width:132px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:13.5px; font-weight:600; color:var(--text); }

.zhlite-avatar { display:inline-flex; align-items:center; justify-content:center; flex:0 0 auto; border-radius:50%; color:#fff; font-weight:700; line-height:1; overflow:hidden; user-select:none; background:#57606a; }
.zhlite-avatar-32 { width:32px; height:32px; font-size:13px; }
.zhlite-avatar-38 { width:38px; height:38px; font-size:15px; }
.zhlite-avatar-22 { width:22px; height:22px; font-size:10.5px; }
img.zhlite-avatar { object-fit:cover; padding:0; background:var(--surface); }
.zhlite-tone-0 { background:#0969da; }
.zhlite-tone-1 { background:#8250df; }
.zhlite-tone-2 { background:#1a7f37; }
.zhlite-tone-3 { background:#bf3989; }
.zhlite-tone-4 { background:#bc4c00; }
.zhlite-tone-5 { background:#57606a; }

.zhlite-spinner { width:20px; height:20px; border:2px solid var(--border); border-top-color:var(--accent); border-radius:50%; animation:zhlite-spin .8s linear infinite; flex:0 0 auto; }
.zhlite-spinner-sm { width:13px; height:13px; border-width:2px; }
@keyframes zhlite-spin { to { transform:rotate(360deg); } }

#zhlite-scroll { flex:1 1 auto !important; min-height:0; overflow-y:auto !important; overflow-x:hidden; background:var(--bg); overscroll-behavior:contain; scrollbar-gutter:stable; outline:none; }
#zhlite-scroll::-webkit-scrollbar { width:10px; height:10px; }
#zhlite-scroll::-webkit-scrollbar-track { background:transparent; }
#zhlite-scroll::-webkit-scrollbar-thumb { background:var(--border-strong); border:3px solid var(--bg); border-radius:999px; }
.zhlite-view { width:100%; max-width:940px; margin:0 auto; padding:28px 24px 72px; }

.zhlite-hot-head { display:flex; align-items:baseline; justify-content:space-between; gap:12px; margin:0 2px 14px; }
.zhlite-hot-head h2 { margin:0; font-size:22px; line-height:1.35; font-weight:750; letter-spacing:-.01em; color:var(--text); }
.zhlite-hot-sub { color:var(--text-2); font-size:13px; white-space:nowrap; }
.zhlite-hot-list { background:var(--panel); border:1px solid var(--border); border-radius:13px; box-shadow:var(--shadow); overflow:hidden; }
.zhlite-hot-item { display:grid; grid-template-columns:38px minmax(0,1fr) auto; gap:14px; align-items:start; padding:16px 20px; border-bottom:1px solid var(--border); background:var(--panel); cursor:pointer; transition:background .15s; }
.zhlite-hot-item:last-child { border-bottom:0; }
.zhlite-hot-item:hover { background:var(--surface-hover); }
.zhlite-hot-item:focus-visible { outline-offset:-3px; }
.zhlite-hot-rank { font-size:18px; line-height:24px; font-weight:750; color:var(--text-2); font-variant-numeric:tabular-nums; text-align:center; }
.zhlite-hot-item.is-top .zhlite-hot-rank { color:var(--accent); }
.zhlite-hot-main { min-width:0; }
.zhlite-hot-title { font-size:16px; line-height:1.5; font-weight:650; color:var(--text); display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
.zhlite-hot-excerpt { margin-top:5px; font-size:13px; line-height:1.65; color:var(--text-2); display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
.zhlite-hot-side { display:flex; flex-direction:column; align-items:flex-end; gap:6px; padding-top:1px; white-space:nowrap; }
.zhlite-heat-tag { display:inline-flex; align-items:center; padding:2px 9px; border-radius:999px; background:var(--accent-bg); color:var(--accent); font-size:12px; line-height:19px; font-weight:650; }
.zhlite-hot-answers { font-size:12px; color:var(--text-2); font-variant-numeric:tabular-nums; }

.zhlite-tabbar { flex:0 0 auto; display:flex; align-items:stretch; height:46px; padding:0 24px; background:var(--panel); border-bottom:1px solid var(--border); overflow-x:auto; overflow-y:hidden; scrollbar-width:none; }
.zhlite-tabbar::-webkit-scrollbar { display:none; }
.zhlite-tabbar-inner { display:flex; align-items:stretch; gap:2px; width:100%; max-width:940px; margin:0 auto; }
.zhlite-tab { position:relative; display:inline-flex; align-items:center; height:100%; padding:0 14px; border:0; background:transparent; color:var(--text-2); font-size:14.5px; font-weight:600; white-space:nowrap; transition:color .15s; }
.zhlite-tab:hover { color:var(--text); }
.zhlite-tab.is-active { color:var(--accent); }
.zhlite-tab.is-active::after { content:""; position:absolute; left:14px; right:14px; bottom:0; height:3px; border-radius:3px 3px 0 0; background:var(--accent); }

.zhlite-feed-list { display:flex; flex-direction:column; gap:14px; }
.zhlite-feed-card { background:var(--panel); border:1px solid var(--border); border-radius:13px; box-shadow:var(--shadow); padding:18px 20px 15px; cursor:pointer; transition:border-color .15s, background .15s; }
.zhlite-feed-card:hover { border-color:var(--border-strong); background:var(--panel); }
.zhlite-feed-card:focus-visible { outline-offset:2px; }
.zhlite-feed-kicker { display:flex; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:7px; font-size:12.5px; color:var(--text-2); min-width:0; }
.zhlite-feed-badge { display:inline-flex; align-items:center; padding:1px 8px; border-radius:999px; background:var(--accent-bg); color:var(--accent); font-size:11.5px; line-height:20px; font-weight:650; white-space:nowrap; }
.zhlite-feed-author { font-weight:600; color:var(--text-2); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:280px; }
.zhlite-feed-title { margin:0; font-size:17px; line-height:1.5; font-weight:650; color:var(--text); overflow-wrap:anywhere; }
.zhlite-feed-excerpt { margin:7px 0 0; font-size:14px; line-height:1.72; color:var(--text-2); display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; overflow-wrap:anywhere; }
.zhlite-feed-meta { margin-top:11px; display:flex; align-items:center; flex-wrap:wrap; gap:14px; font-size:12.5px; color:var(--text-2); font-variant-numeric:tabular-nums; }
.zhlite-feed-open { margin-left:auto; color:var(--accent); font-weight:600; }
.zhlite-feed-more { display:flex; justify-content:center; margin-top:16px; }
.zhlite-feed-end { padding:16px 0 2px; text-align:center; font-size:12.5px; color:var(--text-2); }
.zhlite-login-gate { display:flex; flex-direction:column; align-items:center; gap:10px; padding:46px 24px; background:var(--panel); border:1px solid var(--border); border-radius:13px; box-shadow:var(--shadow); text-align:center; }
.zhlite-login-gate-title { margin:0; font-size:17px; font-weight:700; color:var(--text); }
.zhlite-login-gate p { margin:0; max-width:420px; font-size:13.5px; line-height:1.7; color:var(--text-2); }
.zhlite-login-gate .zhlite-btn { margin-top:4px; }
.zhlite-inline-error { display:flex; align-items:center; justify-content:center; flex-wrap:wrap; gap:10px; padding:20px 16px; background:var(--panel); border:1px solid var(--border); border-radius:11px; color:var(--text-2); font-size:13.5px; }

.zhlite-column-section { margin-bottom:24px; }
.zhlite-section-title { margin:0 2px 10px; font-size:15px; font-weight:700; color:var(--text); }
.zhlite-column-hot { background:var(--panel); border:1px solid var(--border); border-radius:13px; box-shadow:var(--shadow); overflow:hidden; }
.zhlite-column-hot-item { display:grid; grid-template-columns:32px minmax(0,1fr); gap:10px; align-items:start; padding:13px 18px; border-bottom:1px solid var(--border); cursor:pointer; transition:background .15s; }
.zhlite-column-hot-item:last-child { border-bottom:0; }
.zhlite-column-hot-item:hover { background:var(--surface-hover); }
.zhlite-column-hot-rank { font-size:15px; line-height:24px; font-weight:750; color:var(--text-2); text-align:center; font-variant-numeric:tabular-nums; }
.zhlite-column-hot-item.is-top .zhlite-column-hot-rank { color:var(--accent); }
.zhlite-column-hot-title { font-size:14.5px; line-height:1.5; font-weight:650; color:var(--text); overflow-wrap:anywhere; }
.zhlite-column-hot-meta { margin-top:2px; font-size:12px; color:var(--text-2); }
.zhlite-column-hot-desc { margin-top:3px; font-size:12.5px; line-height:1.62; color:var(--text-2); display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
.zhlite-column-list { display:flex; flex-direction:column; gap:14px; }
.zhlite-column-card { display:flex; gap:15px; padding:16px 18px; background:var(--panel); border:1px solid var(--border); border-radius:13px; box-shadow:var(--shadow); cursor:pointer; transition:border-color .15s; }
.zhlite-column-card:hover { border-color:var(--border-strong); }
.zhlite-column-card:focus-visible { outline-offset:2px; }
.zhlite-column-thumb { width:126px; height:84px; flex:0 0 auto; object-fit:cover; border-radius:9px; background:var(--surface); }
.zhlite-column-main { min-width:0; flex:1 1 auto; }
.zhlite-column-title { margin:0; font-size:16px; line-height:1.45; font-weight:700; color:var(--text); overflow-wrap:anywhere; }
.zhlite-column-meta { margin-top:4px; font-size:12.5px; color:var(--text-2); }
.zhlite-column-desc { margin:6px 0 0; font-size:13.5px; line-height:1.66; color:var(--text-2); display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
.zhlite-column-latest { margin-top:7px; padding-top:7px; border-top:1px dashed var(--border); font-size:12.5px; line-height:1.5; color:var(--text-2); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.zhlite-column-latest b { font-weight:650; }

.zhlite-ring-list { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; }
.zhlite-ring-card { display:flex; flex-direction:column; gap:10px; min-width:0; padding:16px 17px; background:var(--panel); border:1px solid var(--border); border-radius:13px; box-shadow:var(--shadow); cursor:pointer; transition:border-color .15s; }
.zhlite-ring-card:hover { border-color:var(--border-strong); }
.zhlite-ring-card:focus-visible { outline-offset:2px; }
.zhlite-ring-head { display:flex; align-items:center; gap:11px; min-width:0; }
.zhlite-ring-avatar, .zhlite-ring-avatar-fallback { width:44px; height:44px; border-radius:10px; flex:0 0 auto; }
.zhlite-ring-avatar { object-fit:cover; background:var(--surface); }
.zhlite-ring-avatar-fallback { display:flex; align-items:center; justify-content:center; background:var(--accent-bg); color:var(--accent); font-size:17px; font-weight:700; }
.zhlite-ring-name { font-size:15.5px; line-height:1.4; font-weight:700; color:var(--text); overflow-wrap:anywhere; }
.zhlite-ring-stats { margin-top:2px; font-size:12px; color:var(--text-2); }
.zhlite-ring-desc { margin:0; font-size:13px; line-height:1.65; color:var(--text-2); display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; overflow-wrap:anywhere; }
.zhlite-ring-open { margin-top:auto; align-self:flex-start; color:var(--accent); font-size:12.5px; font-weight:600; }

.zhlite-q-back-row { margin-bottom:8px; }
.zhlite-back-link { display:inline-flex; align-items:center; gap:4px; padding:4px 8px 4px 0; border:0; background:transparent; color:var(--accent); font-size:13.5px; font-weight:550; border-radius:6px; }
.zhlite-back-link:hover { text-decoration:underline; }
.zhlite-question-title { margin:4px 0 12px; font-size:27px; line-height:1.42; font-weight:750; letter-spacing:-.015em; color:var(--text); overflow-wrap:anywhere; }
.zhlite-question-meta { display:flex; flex-wrap:wrap; align-items:center; gap:8px 12px; color:var(--text-2); font-size:13px; margin-bottom:18px; }
.zhlite-meta-item { display:inline-flex; align-items:center; gap:5px; white-space:nowrap; font-variant-numeric:tabular-nums; }
.zhlite-meta-dot { width:3px; height:3px; border-radius:50%; background:var(--text-3); opacity:.6; }
.zhlite-meta-pill { display:inline-flex; align-items:center; padding:1px 9px; border-radius:999px; border:1px solid var(--border); background:var(--surface); color:var(--text-2); font-size:12px; line-height:20px; }
.zhlite-meta-pill.is-auth { color:var(--accent); background:var(--accent-bg); border-color:transparent; font-weight:600; }
.zhlite-question-detail { margin:0 0 22px; padding:14px 18px; background:var(--panel); border:1px solid var(--border); border-left:3px solid var(--quote-border); border-radius:10px; box-shadow:var(--shadow); }
.zhlite-question-detail .zhlite-rich { margin-top:0; font-size:14.5px; line-height:1.75; color:var(--text-2); }

.zhlite-answers-list { display:flex; flex-direction:column; gap:16px; }
.zhlite-answer { background:var(--panel); border:1px solid var(--border); border-radius:13px; box-shadow:var(--shadow); padding:20px 22px 16px; scroll-margin-top:18px; transition:border-color .2s, box-shadow .2s; }
.zhlite-answer.is-pinned, .zhlite-answer.is-target { border-color:var(--accent); box-shadow:0 0 0 2px var(--accent-bg), var(--shadow); }
.zhlite-answer-head { display:flex; align-items:flex-start; gap:11px; }
.zhlite-answer-author { flex:1 1 auto; min-width:0; }
.zhlite-author-line { display:flex; align-items:center; flex-wrap:wrap; gap:6px; min-height:22px; }
.zhlite-author-name { font-size:15px; font-weight:650; line-height:22px; color:var(--text); overflow-wrap:anywhere; }
.zhlite-pinned-tag { display:inline-flex; align-items:center; padding:0 7px; border-radius:999px; background:var(--accent); color:#fff; font-size:11px; line-height:19px; font-weight:600; }
html.zhlite-dark .zhlite-pinned-tag { color:#0d1117; }
.zhlite-answer-headline { margin-top:2px; font-size:12.5px; line-height:1.45; color:var(--text-2); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; min-height:18px; }
.zhlite-vote-pill { flex:0 0 auto; display:inline-flex; align-items:center; padding:4px 12px; border-radius:999px; background:var(--accent-bg); color:var(--accent); font-size:12.5px; font-weight:650; line-height:20px; white-space:nowrap; font-variant-numeric:tabular-nums; }
.zhlite-answer-content { position:relative; margin-top:12px; }
.zhlite-answer-content.is-long:not(.is-expanded) .zhlite-rich { max-height:320px; overflow:hidden; }
.zhlite-answer-content.is-long:not(.is-expanded)::after { content:""; position:absolute; left:0; right:0; bottom:0; height:76px; background:linear-gradient(to bottom, transparent, var(--panel)); pointer-events:none; }
.zhlite-rich { color:var(--text); font-size:15.5px; line-height:1.82; overflow-wrap:anywhere; word-break:break-word; }
.zhlite-rich > :first-child { margin-top:0; }
.zhlite-rich > :last-child { margin-bottom:0; }
.zhlite-rich p { margin:0 0 .95em; }
.zhlite-rich h1, .zhlite-rich h2, .zhlite-rich h3, .zhlite-rich h4 { margin:1.2em 0 .55em; font-weight:700; line-height:1.4; color:var(--text); }
.zhlite-rich h1 { font-size:1.3em; }
.zhlite-rich h2 { font-size:1.2em; }
.zhlite-rich h3 { font-size:1.1em; }
.zhlite-rich ul, .zhlite-rich ol { margin:.6em 0 1em; padding-left:1.7em; }
.zhlite-rich li { margin:.25em 0; }
.zhlite-rich blockquote { margin:.9em 0; padding:6px 14px; border-left:3px solid var(--quote-border); background:var(--surface); color:var(--text-2); border-radius:0 6px 6px 0; }
.zhlite-rich blockquote p:last-child { margin-bottom:0; }
.zhlite-rich img { display:block; max-width:100%; height:auto; margin:12px auto; border-radius:8px; background:var(--surface); }
.zhlite-rich figure { margin:12px 0; }
.zhlite-rich figcaption { font-size:12.5px; color:var(--text-2); text-align:center; margin-top:4px; }
.zhlite-rich a { color:var(--accent); text-decoration:underline; text-underline-offset:2px; }
.zhlite-rich code { font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace; font-size:.9em; padding:.15em .38em; border-radius:5px; background:var(--surface); border:1px solid var(--border); }
.zhlite-rich pre { margin:12px 0; padding:12px 14px; overflow:auto; border-radius:8px; border:1px solid var(--border); background:var(--surface); line-height:1.6; }
.zhlite-rich pre code { padding:0; border:0; background:transparent; font-size:13px; }
.zhlite-rich table { width:100%; border-collapse:collapse; margin:12px 0; display:block; overflow-x:auto; font-size:14px; }
.zhlite-rich th, .zhlite-rich td { border:1px solid var(--border); padding:7px 10px; text-align:left; }
.zhlite-rich th { background:var(--surface); font-weight:650; }
.zhlite-rich hr { border:0; border-top:1px solid var(--border); margin:18px 0; }
.zhlite-rich sup { font-size:.75em; }
.zhlite-expand-btn { margin-top:10px; padding:4px 2px; border:0; background:transparent; color:var(--accent); font-size:13.5px; font-weight:600; }
.zhlite-expand-btn:hover { text-decoration:underline; }
.zhlite-answer-footer { margin-top:14px; padding-top:10px; border-top:1px solid var(--border); display:flex; align-items:center; }
.zhlite-comment-toggle { display:inline-flex; align-items:center; gap:4px; padding:5px 9px; margin-left:-9px; border:0; border-radius:7px; background:transparent; color:var(--text-2); font-size:13.5px; font-weight:600; }
.zhlite-comment-toggle:hover { background:var(--surface-hover); color:var(--accent); }

.zhlite-comments { margin-top:8px; padding-top:12px; border-top:1px dashed var(--border); }
.zhlite-comments-toolbar { display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:4px; }
.zhlite-comments-title { font-size:13.5px; font-weight:650; color:var(--text); }
.zhlite-comment-tabs { display:inline-flex; padding:2px; gap:2px; background:var(--surface); border:1px solid var(--border); border-radius:8px; }
.zhlite-comment-tab { padding:3px 11px; border:0; border-radius:6px; background:transparent; color:var(--text-2); font-size:12.5px; font-weight:550; line-height:20px; }
.zhlite-comment-tab:hover { color:var(--text); }
.zhlite-comment-tab.is-active { background:var(--panel); color:var(--text); font-weight:650; box-shadow:0 1px 2px rgba(31,35,40,.12); }
.zhlite-comment-list { margin-top:2px; }
.zhlite-comment { display:flex; align-items:flex-start; gap:9px; padding:10px 0; border-top:1px solid var(--border); }
.zhlite-comment:first-child { border-top:0; }
.zhlite-c-main { flex:1 1 auto; min-width:0; }
.zhlite-c-head { display:flex; align-items:center; gap:6px; min-height:22px; min-width:0; }
.zhlite-c-name { font-size:13px; font-weight:650; color:var(--text); overflow-wrap:anywhere; }
.zhlite-author-tag { display:inline-flex; align-items:center; padding:0 6px; border-radius:999px; background:var(--accent-bg); color:var(--accent); font-size:10.5px; line-height:18px; font-weight:650; white-space:nowrap; }
.zhlite-c-meta { font-size:11.5px; color:var(--text-2); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; min-width:0; }
.zhlite-c-likes { margin-left:auto; padding-left:10px; font-size:12px; color:var(--text-2); white-space:nowrap; font-variant-numeric:tabular-nums; }
.zhlite-c-body { margin-top:3px; color:var(--text); font-size:14px; line-height:1.68; overflow-wrap:anywhere; }
.zhlite-c-body p { display:inline; margin:0; }
.zhlite-c-reply { color:var(--accent); font-weight:550; margin-right:3px; }
.zhlite-c-body a { color:var(--accent); text-decoration:underline; }
.zhlite-comments-more { display:flex; justify-content:center; margin-top:8px; }
.zhlite-comments-end, .zhlite-comments-empty { padding:10px 0 2px; text-align:center; font-size:12.5px; color:var(--text-2); }
.zhlite-comment-status { display:flex; align-items:center; justify-content:center; gap:8px; padding:18px 0 8px; color:var(--text-2); font-size:13px; }
.zhlite-comment-gate { display:flex; align-items:center; justify-content:space-between; gap:12px; margin-top:8px; padding:12px 14px; background:var(--surface); border:1px solid var(--border); border-radius:9px; color:var(--text-2); font-size:13px; }
.zhlite-comment-gate p { margin:0; }
.zhlite-comment-error { display:flex; align-items:center; justify-content:center; gap:8px; padding:10px 0 2px; color:var(--text-2); font-size:12.5px; flex-wrap:wrap; }
.zhlite-comment.is-new { margin:0 -8px; padding:10px 8px; background:var(--accent-bg); border-radius:8px; }
.zhlite-c-reply-btn { flex:0 0 auto; padding:2px 6px; margin:-2px 0; border:0; border-radius:5px; background:transparent; color:var(--accent); font-size:12px; font-weight:600; white-space:nowrap; }
.zhlite-c-reply-btn:hover { background:var(--accent-bg); }
.zhlite-composer { margin:10px 0 12px; padding:10px 12px; background:var(--surface); border:1px solid var(--border); border-radius:10px; }
.zhlite-composer.is-reply { border-color:var(--accent); box-shadow:0 0 0 2px var(--accent-bg); }
.zhlite-reply-bar { display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:8px; color:var(--accent); font-size:12.5px; font-weight:600; }
.zhlite-reply-cancel { padding:2px 6px; border:0; border-radius:5px; background:transparent; color:var(--text-2); font-size:12px; }
.zhlite-reply-cancel:hover { background:var(--surface-hover); color:var(--text); }
.zhlite-comment-input { display:block; width:100%; min-height:64px; max-height:220px; resize:vertical; padding:9px 10px; background:var(--panel); border:1px solid var(--border); border-radius:8px; color:var(--text); font:inherit; font-size:13.5px; line-height:1.6; box-sizing:border-box; outline:none; transition:border-color .15s,box-shadow .15s; }
.zhlite-comment-input::placeholder { color:var(--text-2); opacity:.85; }
.zhlite-comment-input:focus { border-color:var(--accent); box-shadow:0 0 0 2px var(--accent-bg); }
.zhlite-comment-input:disabled { opacity:.65; cursor:not-allowed; }
.zhlite-composer-foot { display:flex; align-items:center; gap:10px; margin-top:8px; }
.zhlite-composer-hint { color:var(--text-2); font-size:11.5px; margin-right:auto; }
.zhlite-composer-count { color:var(--text-2); font-size:11.5px; font-variant-numeric:tabular-nums; }
.zhlite-composer-error { margin-top:8px; padding:7px 9px; border-radius:7px; background:var(--accent-bg); color:var(--text); font-size:12.5px; line-height:1.5; }
.zhlite-link-btn { padding:0; border:0; background:transparent; color:var(--accent); font-size:inherit; font-weight:600; text-decoration:underline; text-underline-offset:2px; }

.zhlite-answers-more-wrap { margin-top:16px; }
.zhlite-more-box { display:flex; align-items:center; justify-content:space-between; gap:14px; padding:14px 18px; background:var(--panel); border:1px solid var(--border); border-radius:12px; color:var(--text-2); font-size:13.5px; box-shadow:var(--shadow); }
.zhlite-more-box.is-done { justify-content:center; color:var(--text-2); }
.zhlite-more-info { min-width:0; display:flex; flex-direction:column; gap:2px; }
.zhlite-more-sub { font-size:12px; color:var(--text-2); }
.zhlite-guest-note { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px 16px; padding:15px 18px; background:var(--panel); border:1px solid var(--border); border-left:3px solid var(--accent); border-radius:11px; color:var(--text-2); font-size:13.5px; box-shadow:var(--shadow); }
.zhlite-guest-note .zhlite-link-btn { font-size:13.5px; white-space:nowrap; }
.zhlite-other-hot { margin-top:32px; }
.zhlite-other-title { font-size:13px; font-weight:650; color:var(--text-2); margin:0 2px 10px; letter-spacing:.02em; }
.zhlite-chips { display:flex; flex-wrap:wrap; gap:8px; }
.zhlite-chip { max-width:320px; padding:6px 12px; border:1px solid var(--border); border-radius:999px; background:var(--panel); color:var(--text-2); font-size:13px; line-height:1.5; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; transition:border-color .15s,color .15s,background .15s; }
.zhlite-chip:hover { border-color:var(--accent); color:var(--accent); background:var(--accent-bg); }

.zhlite-loading { display:flex; align-items:center; justify-content:center; gap:10px; padding:58px 20px; color:var(--text-2); font-size:14px; }
.zhlite-empty, .zhlite-error { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; padding:48px 20px; color:var(--text-2); font-size:14px; text-align:center; background:var(--panel); border:1px solid var(--border); border-radius:13px; }
.zhlite-error-title { font-weight:650; color:var(--text); font-size:15px; }
.zhlite-error-sub { font-size:12.5px; color:var(--text-2); }
.zhlite-hot-list > .zhlite-loading, .zhlite-hot-list > .zhlite-empty, .zhlite-hot-list > .zhlite-error { border:0; border-radius:0; background:transparent; }
.zhlite-hot-empty-btn { margin-top:2px; }

.zhlite-toast { position:absolute; left:50%; bottom:26px; transform:translate(-50%,10px); max-width:min(86vw,480px); padding:9px 16px; border-radius:10px; background:#24292f; color:#fff; font-size:13px; line-height:1.5; box-shadow:0 8px 28px rgba(0,0,0,.25); opacity:0; pointer-events:none; transition:opacity .2s, transform .2s; z-index:20; text-align:center; }
html.zhlite-dark .zhlite-toast { background:#e6edf3; color:#0d1117; }
.zhlite-toast.is-show { opacity:1; transform:translate(-50%,0); }

@media (max-width: 780px) {
  .zhlite-topbar { padding:0 12px; gap:8px; }
  .zhlite-tabbar { padding:0 12px; height:44px; }
  .zhlite-tab { padding:0 11px; font-size:14px; }
  .zhlite-tab.is-active::after { left:11px; right:11px; }
  .zhlite-topbar-left, .zhlite-topbar-right { gap:6px; }
  .zhlite-brand-sub { display:none; }
  .zhlite-brand { padding:0 4px; gap:6px; }
  .zhlite-search-form { flex:1 1 140px; }
  #zhlite-filter { width:120px; max-width:24vw; }
  .zhlite-auth-name { max-width:82px; }
  .zhlite-view { padding:20px 14px 56px; }
  .zhlite-question-title { font-size:22px; }
  .zhlite-answer { padding:16px 15px 13px; }
  .zhlite-hot-item { grid-template-columns:28px minmax(0,1fr); gap:8px 10px; padding:14px; }
  .zhlite-hot-side { grid-column:2; flex-direction:row; align-items:center; gap:8px; padding-top:0; }
  .zhlite-hot-excerpt { grid-column:2; }
  .zhlite-ring-list { grid-template-columns:1fr; }
  .zhlite-column-thumb { width:96px; height:72px; }
}
@media (max-width: 560px) {
  .zhlite-brand-name { display:none; }
  .zhlite-search-form { flex:1 1 90px; }
  #zhlite-search { padding-right:10px; }
  .zhlite-search-submit { display:none; }
  #zhlite-filter { width:96px; }
  .zhlite-view { padding:16px 10px 48px; }
  .zhlite-hot-sub { display:none; }
  .zhlite-hot-head h2 { font-size:20px; }
  .zhlite-feed-card { padding:15px 15px 13px; }
  .zhlite-feed-title { font-size:16px; }
  .zhlite-column-card { padding:14px; gap:11px; }
  .zhlite-column-thumb { width:78px; height:62px; }
  .zhlite-answer-head { flex-wrap:wrap; }
  .zhlite-vote-pill { margin-left:49px; }
  .zhlite-more-box, .zhlite-guest-note { flex-direction:column; align-items:flex-start; }
  .zhlite-comment-gate { flex-direction:column; align-items:flex-start; }
  .zhlite-chip { max-width:100%; }
}
`;

  // ---------------------------------------------------------------------------
  // 基础状态
  // ---------------------------------------------------------------------------

  const state = {
    view: '',
    tab: 'hot',
    qid: '',
    targetAid: '',
    currentQuestion: null,
    answers: [],
    loggedInMode: false,
    answersNextUrl: null,
    answersIsEnd: true,
    answerCount: 0,
    answersLoading: false,
    answersAutoPaused: false,
    answersLoadError: false,
    loadSeq: 0,
    hotFilter: '',
    hotScrollTop: 0,
    tabScroll: { follow: 0, recommend: 0, hot: 0, column: 0, circle: 0 }
  };

  const hotState = {
    items: [],
    loading: false,
    loaded: false,
    error: '',
    loadPromise: null
  };

  function makeFeedState() {
    return {
      items: [],
      nextUrl: null,
      isEnd: false,
      loading: false,
      loaded: false,
      error: '',
      loadingMore: false,
      loadMoreError: false,
      promise: null,
      seq: 0
    };
  }

  const feedStates = {
    follow: makeFeedState(),
    recommend: makeFeedState(),
    column: makeFeedState(),
    circle: makeFeedState()
  };

  const columnHotState = {
    items: [],
    loading: false,
    loaded: false,
    error: '',
    promise: null
  };

  const circleSquareState = {
    items: [],
    loading: false,
    loaded: false,
    error: '',
    promise: null
  };

  const commentState = new Map();

  const authState = {
    checked: false,
    loggedIn: false,
    name: '',
    avatarUrl: '',
    urlToken: '',
    promise: null,
    lastCheckedAt: 0
  };

  const headState = {
    desiredTitle: HOT_PAGE_TITLE,
    observer: null,
    observedHead: null,
    rootObserver: null,
    waitTimer: null,
    enforcing: false
  };

  let lastScrollRun = 0;
  let scrollThrottleTimer = null;
  let toastTimer = null;

  // ---------------------------------------------------------------------------
  // 通用工具
  // ---------------------------------------------------------------------------

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toNonNegInt(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.floor(n);
  }

  function formatNumber(value) {
    return toNonNegInt(value).toLocaleString('zh-CN');
  }

  function formatCount(value) {
    const n = toNonNegInt(value);
    if (n >= 100000000) return (n / 100000000).toFixed(1).replace(/\.0$/, '') + ' 亿';
    if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + ' 万';
    return n.toLocaleString('zh-CN');
  }

  function firstChar(name) {
    const chars = Array.from(String(name == null ? '' : name).trim());
    if (!chars.length) return '匿';
    return /[a-z]/i.test(chars[0]) ? chars[0].toUpperCase() : chars[0];
  }

  function toneFor(name) {
    let h = 0;
    for (const ch of String(name || '匿名用户')) h = (h * 31 + ch.codePointAt(0)) >>> 0;
    return h % 6;
  }

  function normalizeNickname(name, emptyFallback) {
    const s = (name && typeof name === 'object' ? cleanPlainText(name) : String(name == null ? '' : name)).trim();
    if (!s) return emptyFallback || '匿名用户';
    return s === '知乎用户' ? '匿名用户' : s;
  }

  function normalizeHttpUrl(raw) {
    let s = String(raw == null ? '' : raw).trim();
    if (!s) return '';
    if (s.startsWith('//')) s = 'https:' + s;
    try {
      const u = new URL(s, SITE_BASE);
      if (u.protocol === 'http:' || u.protocol === 'https:') return u.href;
    } catch (e) { /* ignore */ }
    return '';
  }

  function extractQid(input) {
    const s = String(input == null ? '' : input).trim();
    if (/^\d+$/.test(s)) return s;
    const m = s.match(/(?:questions?\/)?(\d{5,})/);
    return m ? m[1] : '';
  }

  function extractAid(input) {
    const s = String(input == null ? '' : input).trim();
    if (/^\d+$/.test(s)) return s;
    const m = s.match(/answers?\/(\d+)/);
    return m ? m[1] : '';
  }

  function formatRelativeTime(seconds) {
    const sec = Number(seconds);
    if (!Number.isFinite(sec) || sec <= 0) return '';
    const now = Math.floor(Date.now() / 1000);
    const diff = Math.max(0, now - Math.floor(sec));
    if (diff < 60) return '刚刚';
    if (diff < 3600) return Math.floor(diff / 60) + ' 分钟前';
    if (diff < 86400) return Math.floor(diff / 3600) + ' 小时前';
    const d = new Date(sec * 1000);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return mm + '-' + dd;
  }

  function structuredText(value, depth) {
    if (depth > 5 || value == null) return '';
    if (typeof value === 'string' || typeof value === 'number') return String(value);
    if (Array.isArray(value)) {
      const parts = [];
      let images = 0;
      for (const item of value) {
        if (item == null) continue;
        if (typeof item === 'object') {
          const type = String(item.type || '').toLowerCase();
          if (type === 'image' || type === 'img' || type === 'gif') { images += 1; continue; }
          if (type === 'video' || type === 'video_player' || type === 'zvideo') { parts.push('[视频]'); continue; }
          if (type === 'text' || typeof item.content === 'string' || typeof item.text === 'string' || (item.content && typeof item.content === 'object')) {
            const text = structuredText(item.content != null ? item.content : (item.text != null ? item.text : item.title), depth + 1);
            if (text && text.trim()) parts.push(text);
            continue;
          }
        }
        const nested = structuredText(item, depth + 1);
        if (nested && nested.trim()) parts.push(nested);
      }
      let out = parts.join(' ').trim();
      if (images > 0) out += (out ? ' ' : '') + '[图片]';
      return out;
    }
    if (typeof value === 'object') {
      for (const key of ['content', 'text', 'excerpt_new', 'excerpt', 'description', 'title', 'value', 'message']) {
        if (value[key] != null) {
          const text = structuredText(value[key], depth + 1);
          if (text && text.trim()) return text;
        }
      }
      return '';
    }
    return '';
  }

  function cleanPlainText(value) {
    let input = value;
    if (input && typeof input === 'object') input = structuredText(input, 0);
    return String(input == null ? '' : input)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function nativeAwareUrl(raw) {
    const u = normalizeHttpUrl(raw);
    if (!u) return '';
    try {
      const parsed = new URL(u);
      if (parsed.hostname === 'www.zhihu.com' && !/^\/question\/\d+/.test(parsed.pathname) && parsed.searchParams.get('zhlite_native') !== '1') {
        parsed.searchParams.set('zhlite_native', '1');
      }
      return parsed.href;
    } catch (e) {
      return u;
    }
  }

  function tabTitle(tab) {
    if (tab === 'hot') return HOT_PAGE_TITLE;
    return (TAB_TITLES[tab] || '简阅') + ' · 简阅';
  }

  function tabSubtitle(tab) {
    if (tab === 'follow') return '你关注的人与话题';
    if (tab === 'recommend') return '为你推荐';
    if (tab === 'hot') return '点击条目进入阅读';
    if (tab === 'column') return '发现值得订阅的专栏';
    if (tab === 'circle') return '圈子广场与动态';
    return '';
  }

  function parseHomeTabFromRoute() {
    let pathname = '/';
    try { pathname = location.pathname || '/'; } catch (e) { /* ignore */ }
    const fromPath = (p) => {
      if (!p) return '';
      if (/^\/follow(?:\/|$)/.test(p)) return 'follow';
      if (/^\/column-square(?:\/|$)/.test(p)) return 'column';
      if (/^\/ring-feeds(?:\/|$)/.test(p)) return 'circle';
      if (/^\/hot(?:\/|$)/.test(p)) return 'hot';
      if (p === '/' || p === '/index' || /^\/recommend(?:\/|$)/.test(p)) return 'recommend';
      return '';
    };
    const direct = fromPath(pathname);
    if (direct) return direct;
    try {
      const url = new URL(location.href);
      const next = url.searchParams.get('next') || '';
      let nextPath = next;
      if (/^https?:\/\//i.test(nextPath)) nextPath = new URL(nextPath).pathname;
      const fromNext = fromPath(nextPath);
      if (fromNext) return fromNext;
    } catch (e) { /* ignore */ }
    return 'hot';
  }

  function resetFeedState(tab, clearItems) {
    const st = feedStates[tab];
    if (!st) return;
    st.seq += 1;
    st.loading = false;
    st.loaded = false;
    st.error = '';
    st.loadingMore = false;
    st.loadMoreError = false;
    st.promise = null;
    st.nextUrl = null;
    st.isEnd = false;
    if (clearItems !== false) st.items = [];
  }

  // ---------------------------------------------------------------------------
  // 启动前：登录页放行、深色恢复、样式注入、Head 防篡改
  // ---------------------------------------------------------------------------

  function shouldBypassForLoginPage() {
    let pathname = '/';
    try { pathname = location.pathname || '/'; } catch (e) { /* ignore */ }
    const isSignin = pathname === '/signin' || pathname.startsWith('/signin/');

    let flagged = false;
    try { flagged = sessionStorage.getItem(LOGIN_FLAG) === '1'; } catch (e) { /* ignore */ }

    let hasLoginParam = false;
    try { hasLoginParam = new URL(location.href).searchParams.get('zhlite_login') === '1'; } catch (e) { /* ignore */ }

    if (hasLoginParam) {
      try { sessionStorage.setItem(LOGIN_FLAG, '1'); } catch (e) { /* ignore */ }
      return true;
    }
    if (isSignin && flagged) return true;
    if (!isSignin && flagged) {
      try { sessionStorage.removeItem(LOGIN_FLAG); } catch (e) { /* ignore */ }
      return false;
    }
    return false;
  }

  function shouldBypassForNativeParam() {
    try {
      return new URL(location.href).searchParams.get('zhlite_native') === '1';
    } catch (e) {
      return false;
    }
  }

  function restoreDarkClass() {
    let stored = null;
    try { stored = localStorage.getItem(DARK_KEY); } catch (e) { /* ignore */ }
    let prefersDark = false;
    try { prefersDark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches); } catch (e) { /* ignore */ }
    const dark = stored === '1' ? true : stored === '0' ? false : prefersDark;
    if (document.documentElement) document.documentElement.classList.toggle('zhlite-dark', dark);
  }

  function injectStyles() {
    if (document.getElementById('zhlite-style')) return;
    const host = document.head || document.documentElement;
    if (!host) return;
    const style = document.createElement('style');
    style.id = 'zhlite-style';
    style.textContent = CSS;
    host.appendChild(style);
  }

  function ensureStyleInHead() {
    const style = document.getElementById('zhlite-style');
    if (!document.head) return;
    if (!style) {
      injectStyles();
      return;
    }
    if (style.parentNode !== document.head) document.head.insertBefore(style, document.head.firstChild);
  }

  function enforceHead() {
    if (headState.enforcing) return;
    const head = document.head;
    if (!head) return;
    headState.enforcing = true;
    try {
      ensureStyleInHead();

      // 移除其他 icon link（含 shortcut icon / apple-touch-icon / mask-icon）。
      const links = Array.from(head.querySelectorAll('link'));
      for (const link of links) {
        if (link.id === 'zhlite-favicon') continue;
        const rel = String(link.getAttribute('rel') || '').toLowerCase().split(/\s+/).filter(Boolean);
        if (rel.includes('icon') || rel.includes('shortcut') || rel.includes('apple-touch-icon') || rel.includes('apple-touch-icon-precomposed') || rel.includes('mask-icon')) {
          link.remove();
        }
      }

      let fav = document.getElementById('zhlite-favicon');
      if (!fav || fav.tagName !== 'LINK') {
        if (fav) fav.remove();
        fav = document.createElement('link');
        fav.id = 'zhlite-favicon';
        head.appendChild(fav);
      }
      if (fav.getAttribute('rel') !== 'icon') fav.setAttribute('rel', 'icon');
      if (fav.getAttribute('type') !== 'image/svg+xml') fav.setAttribute('type', 'image/svg+xml');
      if (fav.getAttribute('href') !== FAVICON) fav.setAttribute('href', FAVICON);
      if (head.lastElementChild !== fav) head.appendChild(fav);

      if (document.title !== headState.desiredTitle) document.title = headState.desiredTitle;
    } finally {
      headState.enforcing = false;
    }
  }

  function startHeadGuard() {
    const attach = () => {
      const head = document.head;
      if (!head) return false;
      if (headState.observer && headState.observedHead === head) return true;
      if (headState.observer) headState.observer.disconnect();
      headState.observedHead = head;
      headState.observer = new MutationObserver(() => { enforceHead(); });
      headState.observer.observe(head, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['href', 'type', 'rel']
      });
      if (!headState.rootObserver && document.documentElement) {
        headState.rootObserver = new MutationObserver(() => {
          if (document.head && document.head !== headState.observedHead) {
            if (attach()) enforceHead();
          }
        });
        headState.rootObserver.observe(document.documentElement, { childList: true });
      }
      return true;
    };

    if (attach()) {
      enforceHead();
      return;
    }

    if (!headState.waitTimer) {
      headState.waitTimer = setInterval(() => {
        if (attach()) {
          clearInterval(headState.waitTimer);
          headState.waitTimer = null;
          enforceHead();
        }
      }, 20);
    }
  }

  // ---------------------------------------------------------------------------
  // 网络请求
  // ---------------------------------------------------------------------------

  function gmGetJson(url, timeoutMs) {
    return new Promise((resolve, reject) => {
      if (typeof GM_xmlhttpRequest !== 'function') {
        reject(new Error('GM_xmlhttpRequest unavailable'));
        return;
      }
      let settled = false;
      const done = (fn, value) => {
        if (settled) return;
        settled = true;
        fn(value);
      };
      try {
        GM_xmlhttpRequest({
          method: 'GET',
          url,
          timeout: timeoutMs || 12000,
          headers: { Accept: 'application/json, text/plain, */*' },
          onload(res) {
            if (res.status >= 200 && res.status < 300) {
              try { done(resolve, JSON.parse(res.responseText)); }
              catch (e) { done(reject, e); }
            } else {
              done(reject, new Error('HTTP ' + res.status));
            }
          },
          onerror() { done(reject, new Error('network error')); },
          ontimeout() { done(reject, new Error('timeout')); },
          onabort() { done(reject, new Error('aborted')); }
        });
      } catch (e) {
        done(reject, e);
      }
    });
  }

  async function fetchJson(url, timeoutMs) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs || 10000);
    try {
      const res = await fetch(url, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'application/json, text/plain, */*' },
        signal: ctrl.signal
      });
      let text = '';
      let json = null;
      try {
        text = await res.text();
        json = text ? JSON.parse(text) : null;
      } catch (e) { /* non-JSON response */ }
      return { ok: res.ok, status: res.status, json, text };
    } catch (e) {
      return { ok: false, status: 0, json: null, text: '', error: e };
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchHtmlRaw(url, timeoutMs) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), Math.max(800, timeoutMs));
    try {
      const res = await fetch(url, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: {
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
        },
        signal: ctrl.signal
      });
      const text = await res.text();
      return { status: res.status, text };
    } catch (e) {
      return { status: 0, text: '', error: e };
    } finally {
      clearTimeout(timer);
    }
  }

  function waitForChallengeIframe(url, timeoutMs) {
    return new Promise((resolve) => {
      const iframe = document.createElement('iframe');
      iframe.setAttribute('aria-hidden', 'true');
      iframe.setAttribute('tabindex', '-1');
      iframe.title = '';
      iframe.style.cssText = 'position:fixed;left:-20px;top:-20px;width:2px;height:2px;opacity:0;pointer-events:none;border:0;';
      let done = false;
      let timer = null;
      let timeout = null;

      const finish = () => {
        if (done) return;
        done = true;
        if (timer) clearInterval(timer);
        if (timeout) clearTimeout(timeout);
        try { iframe.remove(); } catch (e) { /* ignore */ }
        resolve();
      };

      const check = () => {
        try {
          const doc = iframe.contentDocument;
          if (doc && doc.querySelector('#js-initialData')) finish();
        } catch (e) { /* iframe not ready or cross-origin */ }
      };

      timer = setInterval(check, 400);
      timeout = setTimeout(finish, Math.max(300, timeoutMs));
      iframe.addEventListener('load', check);
      iframe.src = url;
      (document.body || document.documentElement).appendChild(iframe);
      check();
    });
  }

  async function fetchZhihuHtml(url, validator, totalMs) {
    const budget = totalMs || 15000;
    const start = Date.now();
    const deadline = start + budget;

    let first = await fetchHtmlRaw(url, Math.min(6500, budget));
    if (first.status === 200 && validator(first.text)) return first.text;

    // 反爬兜底：隐藏 iframe 让官方脚本刷新 __zse_ck，再重试抓取，最多 4 次，总时长约 15s。
    for (let attempt = 0; attempt < 4; attempt++) {
      const remaining = deadline - Date.now();
      if (remaining < 700) break;
      await waitForChallengeIframe(url, Math.min(2800, remaining - 450));
      const afterWait = deadline - Date.now();
      if (afterWait < 500) break;
      first = await fetchHtmlRaw(url, Math.min(6000, afterWait));
      if (first.status === 200 && validator(first.text)) return first.text;
    }
    throw new Error('页面读取失败');
  }

  function extractInitialState(html) {
    if (typeof html !== 'string' || !html) return null;
    const m = html.match(/<script[^>]*\bid\s*=\s*["']js-initialData["'][^>]*>([\s\S]*?)<\/script>/i);
    if (!m) return null;
    try {
      const data = JSON.parse(m[1].trim());
      return data && data.initialState ? data.initialState : null;
    } catch (e) {
      return null;
    }
  }

  // ---------------------------------------------------------------------------
  // 热榜
  // ---------------------------------------------------------------------------

  function parseHotData(payload) {
    if (!payload || !Array.isArray(payload.data)) throw new Error('热榜数据格式错误');
    const items = [];
    const seen = new Set();
    for (const raw of payload.data) {
      const target = raw && raw.target;
      if (!target) continue;
      const m = String(target.url || '').match(/\/questions\/(\d+)/);
      if (!m) continue;
      const qid = m[1];
      if (seen.has(qid)) continue;
      seen.add(qid);
      const heatText = typeof raw.detail_text === 'string' ? raw.detail_text.trim() : '';
      items.push({
        qid,
        title: String(target.title || '').replace(/\s+/g, ' ').trim(),
        excerpt: String(target.excerpt || '').replace(/\s+/g, ' ').trim(),
        answerCount: toNonNegInt(target.answer_count),
        heat: heatText.includes('热度') ? heatText : ''
      });
    }
    return items;
  }

  async function fetchHotItems() {
    let payload;
    try {
      payload = await gmGetJson(HOT_API, 12000);
    } catch (gmError) {
      const res = await fetchJson(HOT_API, 12000);
      if (!res.ok || !res.json) throw new Error('热榜读取失败');
      payload = res.json;
    }
    return parseHotData(payload);
  }

  function ensureHotLoaded(force) {
    if (!force && hotState.items.length) return Promise.resolve(hotState.items);
    if (hotState.loadPromise) return hotState.loadPromise;

    hotState.loading = true;
    hotState.error = '';
    if (state.view === 'hot' && state.tab === 'hot' && !hotState.items.length) renderHotList();

    hotState.loadPromise = (async () => {
      try {
        const items = await fetchHotItems();
        hotState.items = items;
        hotState.loaded = true;
        hotState.error = '';
        hotState.loading = false;
        if (state.view === 'hot' && state.tab === 'hot') renderHotList();
        return items;
      } catch (e) {
        hotState.error = '热榜读取失败，请稍后重试。';
        hotState.loading = false;
        if (hotState.items.length && state.view === 'hot' && state.tab === 'hot') {
          showToast('热榜刷新失败，已保留上次内容');
        }
        if (state.view === 'hot' && state.tab === 'hot') renderHotList();
        return null;
      } finally {
        hotState.loadPromise = null;
        if (state.view === 'question') renderOtherHotChips();
      }
    })();

    return hotState.loadPromise;
  }

  function renderHotItemHtml(item, rank) {
    const topClass = rank <= 3 ? ' is-top' : '';
    const excerpt = item.excerpt ? `<div class="zhlite-hot-excerpt">${escapeHtml(item.excerpt)}</div>` : '';
    const heat = item.heat ? `<span class="zhlite-heat-tag">${escapeHtml(item.heat)}</span>` : '';
    return `<article class="zhlite-hot-item${topClass}" data-open-qid="${escapeHtml(item.qid)}" tabindex="0" role="button" aria-label="${escapeHtml(item.title)}">` +
      `<div class="zhlite-hot-rank">${rank}</div>` +
      `<div class="zhlite-hot-main"><div class="zhlite-hot-title">${escapeHtml(item.title)}</div>${excerpt}</div>` +
      `<div class="zhlite-hot-side">${heat}<span class="zhlite-hot-answers">${formatNumber(item.answerCount)} 条回答</span></div>` +
      `</article>`;
  }

  function renderHotList() {
    const list = document.getElementById('zhlite-hot-list');
    if (!list) return;

    if (!hotState.items.length) {
      if (hotState.loading) {
        list.innerHTML = `<div class="zhlite-loading"><span class="zhlite-spinner"></span><span>正在读取热榜…</span></div>`;
      } else if (hotState.error) {
        list.innerHTML = `<div class="zhlite-error"><div class="zhlite-error-title">热榜暂时无法读取</div><div class="zhlite-error-sub">${escapeHtml(hotState.error)}</div><button type="button" class="zhlite-btn zhlite-btn-primary" data-action="refresh">重新加载</button></div>`;
      } else {
        list.innerHTML = `<div class="zhlite-empty">暂无热榜内容</div>`;
      }
      return;
    }

    const keyword = state.hotFilter.trim().toLowerCase();
    const filtered = [];
    hotState.items.forEach((item, index) => {
      if (keyword) {
        const haystack = (item.title + ' ' + item.excerpt).toLowerCase();
        if (!haystack.includes(keyword)) return;
      }
      filtered.push({ item, rank: index + 1 });
    });

    if (!filtered.length) {
      list.innerHTML = `<div class="zhlite-empty"><span>没有找到匹配的热榜条目</span><button type="button" class="zhlite-btn zhlite-btn-sm zhlite-hot-empty-btn" data-action="clear-filter">清空筛选</button></div>`;
      return;
    }

    list.innerHTML = filtered.map(({ item, rank }) => renderHotItemHtml(item, rank)).join('');
  }

  function clearHotFilter() {
    state.hotFilter = '';
    const input = document.getElementById('zhlite-filter');
    if (input) {
      input.value = '';
      try { input.focus(); } catch (e) { /* ignore */ }
    }
    if (state.view === 'hot' && state.tab === 'hot') {
      state.hotScrollTop = 0;
      state.tabScroll.hot = 0;
      const scroller = document.getElementById('zhlite-scroll');
      if (scroller) scroller.scrollTop = 0;
      renderHotList();
    }
  }

  // ---------------------------------------------------------------------------
  // 首页 Tab：关注 / 推荐 / 热榜 / 专栏 / 圈子
  // ---------------------------------------------------------------------------

  async function fetchJsonSmart(url, timeoutMs) {
    const preferPage = /^https:\/\/www\.zhihu\.com\//.test(url);
    if (preferPage) {
      const res = await fetchJson(url, timeoutMs);
      if (res.ok && res.json) return res.json;
      return await gmGetJson(url, timeoutMs);
    }
    try {
      return await gmGetJson(url, timeoutMs);
    } catch (e) {
      const res = await fetchJson(url, timeoutMs);
      if (res.ok && res.json) return res.json;
      throw new Error('读取失败');
    }
  }

  function normalizeFeedPayload(payload) {
    const data = payload && Array.isArray(payload.data) ? payload.data : [];
    const items = [];
    const seen = new Set();
    for (const raw of data) {
      const t = raw && raw.target ? raw.target : raw;
      if (!t || typeof t !== 'object') continue;
      const kind = String(t.type || 'feed').toLowerCase();
      const authorName = normalizeNickname(t.author && t.author.name, '匿名用户');
      let qid = '';
      let aid = '';
      let title = '';
      let excerpt = '';
      let url = '';
      let keyId = '';

      if (kind === 'answer') {
        qid = extractQid(t.question && t.question.id) || extractQid(t.question && t.question.url);
        aid = extractAid(t.id) || extractAid(t.url);
        title = cleanPlainText(t.question && t.question.title) || cleanPlainText(t.title);
        excerpt = cleanPlainText(t.excerpt_new || t.excerpt || t.content).slice(0, 320);
        keyId = aid || t.id || qid;
        url = qid ? `https://www.zhihu.com/question/${qid}/answer/${aid || ''}` : nativeAwareUrl(t.url);
      } else if (kind === 'article') {
        title = cleanPlainText(t.title);
        excerpt = cleanPlainText(t.excerpt_new || t.excerpt || t.content).slice(0, 320);
        url = normalizeHttpUrl(t.url);
        const am = String(t.url || '').match(/\/articles\/(\d+)/);
        if (t.id && (!url || /api\.zhihu\.com/.test(url))) url = 'https://zhuanlan.zhihu.com/p/' + t.id;
        else if (am && /api\.zhihu\.com/.test(url)) url = 'https://zhuanlan.zhihu.com/p/' + am[1];
        url = nativeAwareUrl(url);
        keyId = t.id || am && am[1] || url;
      } else if (kind === 'pin') {
        title = cleanPlainText(t.title) || '想法';
        excerpt = cleanPlainText(t.excerpt_new || t.excerpt || t.content || t.text).slice(0, 320);
        url = nativeAwareUrl(t.url) || (t.id ? `https://www.zhihu.com/pin/${t.id}` : '');
        keyId = t.id || url;
      } else if (kind === 'question') {
        qid = extractQid(t.id) || extractQid(t.url);
        title = cleanPlainText(t.title);
        excerpt = cleanPlainText(t.excerpt || t.detail).slice(0, 320);
        keyId = qid;
        url = qid ? `https://www.zhihu.com/question/${qid}` : '';
      } else {
        title = cleanPlainText(t.title) || cleanPlainText(t.question && t.question.title);
        excerpt = cleanPlainText(t.excerpt_new || t.excerpt || t.content).slice(0, 320);
        url = nativeAwareUrl(t.url);
        keyId = t.id || url;
      }

      if (!title && !excerpt) continue;
      if (!title) title = '内容';
      const key = kind + ':' + String(keyId || title);
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({
        key,
        kind,
        id: String(keyId || ''),
        qid,
        aid,
        title,
        excerpt,
        authorName,
        vote: toNonNegInt(t.voteup_count),
        comment: toNonNegInt(t.comment_count),
        createdTime: Number(t.created_time || t.updated_time || 0) || 0,
        url
      });
    }
    const paging = payload && payload.paging ? payload.paging : {};
    const nextUrl = normalizeHttpUrl(paging.next);
    const isEnd = paging.is_end === true || !nextUrl;
    return { items, nextUrl: isEnd ? null : nextUrl, isEnd };
  }

  function normalizeColumnPayload(payload) {
    const data = payload && Array.isArray(payload.data) ? payload.data : [];
    const items = [];
    const seen = new Set();
    for (const raw of data) {
      if (!raw || typeof raw !== 'object') continue;
      const id = String(raw.id || raw.url_token || '');
      const title = cleanPlainText(raw.title);
      if (!title) continue;
      const key = 'column:' + (id || title);
      if (seen.has(key)) continue;
      seen.add(key);
      const author = raw.author || {};
      const stats = raw.stats || {};
      const latest = raw.content_info || {};
      let url = normalizeHttpUrl(raw.url);
      if (!url) url = 'https://zhuanlan.zhihu.com/' + (raw.url_token || raw.id || '');
      url = nativeAwareUrl(url);
      items.push({
        key,
        kind: 'column',
        id,
        title,
        url,
        cover: normalizeHttpUrl(raw.image_url || ''),
        authorName: normalizeNickname(author.name, '匿名用户'),
        authorHeadline: cleanPlainText(author.headline),
        description: cleanPlainText(raw.description || raw.intro || latest.summary).slice(0, 240),
        contentCount: toNonNegInt(stats.content_count),
        subscriberCount: toNonNegInt(stats.subscriber_count),
        latestTitle: cleanPlainText(latest.content_title),
        latestSummary: cleanPlainText(latest.summary).slice(0, 180)
      });
    }
    const paging = payload && payload.paging ? payload.paging : {};
    const nextUrl = normalizeHttpUrl(paging.next);
    const isEnd = paging.is_end === true || !nextUrl;
    return { items, nextUrl: isEnd ? null : nextUrl, isEnd };
  }

  function normalizeColumnHotPayload(payload) {
    const arr = Array.isArray(payload) ? payload : (payload && Array.isArray(payload.data) ? payload.data : []);
    const items = [];
    for (const raw of arr) {
      if (!raw || typeof raw !== 'object') continue;
      const col = raw.column || raw;
      const author = raw.author || {};
      const title = cleanPlainText(col.title);
      if (!title) continue;
      let url = normalizeHttpUrl(col.url);
      if (!url) url = 'https://zhuanlan.zhihu.com/' + (col.url_token || col.id || '');
      items.push({
        key: 'colhot:' + (col.id || col.url_token || title),
        rank: toNonNegInt(raw.rank) || (items.length + 1),
        title,
        url: nativeAwareUrl(url),
        description: cleanPlainText(col.description).slice(0, 180),
        authorName: normalizeNickname(author.name, '匿名用户'),
        authorHeadline: cleanPlainText(author.headline)
      });
    }
    return items;
  }

  function findRingInfo(source) {
    if (!source || typeof source !== 'object') return {};
    const queue = [{ value: source, depth: 0 }];
    const seen = new Set();
    while (queue.length) {
      const { value, depth } = queue.shift();
      if (!value || typeof value !== 'object' || seen.has(value) || depth > 3) continue;
      seen.add(value);
      if (Array.isArray(value)) {
        for (const item of value.slice(0, 12)) {
          if (item && typeof item === 'object') queue.push({ value: item, depth: depth + 1 });
        }
        continue;
      }
      if (value.ringInfo && typeof value.ringInfo === 'object' && cleanPlainText(value.ringInfo.ringName || value.ringInfo.name)) {
        return value.ringInfo;
      }
      if (cleanPlainText(value.ringName || value.name) && (value.ringId || value.ringActionUrl || value.ringAvatar || value.targetUrl)) {
        return value;
      }
      for (const key of ['ringBizData', 'ring', 'ringInfo', 'data', 'pin', 'target']) {
        const next = value[key];
        if (next && typeof next === 'object') queue.push({ value: next, depth: depth + 1 });
      }
    }
    return {};
  }

  function normalizeCircleFeedPayload(payload) {
    const data = payload && Array.isArray(payload.data) ? payload.data : (payload && Array.isArray(payload.feedList) ? payload.feedList : []);
    const items = [];
    const seen = new Set();
    for (const raw of data) {
      if (!raw || typeof raw !== 'object') continue;
      const pin = raw.pin || raw;
      const ring = findRingInfo(pin);
      const ringFallback = Object.keys(ring).length ? ring : findRingInfo(raw);
      const ringName = cleanPlainText(ringFallback.ringName || ringFallback.name || '');
      const author = pin.author || raw.author || {};
      const reaction = pin.reaction || raw.reaction || {};
      const id = String(pin.id || raw.id || pin.token || raw.token || '');
      let body = '';
      for (const candidate of [pin.content, pin.excerpt_new, pin.excerpt, pin.text, pin.content_text, raw.content, raw.excerpt_new, raw.excerpt, raw.text]) {
        body = cleanPlainText(candidate).slice(0, 340);
        if (body) break;
      }
      let title = cleanPlainText(pin.title || raw.title);
      if (!title) title = ringName ? ringName + ' · 新动态' : '圈子动态';
      if (!body && !ringName && !id) continue;
      if (!body) body = '点击查看圈子动态详情。';
      let url = normalizeHttpUrl(pin.url || pin.actionUrl || raw.url || raw.actionUrl);
      if (!url && id) url = 'https://www.zhihu.com/pin/' + id;
      url = nativeAwareUrl(url);
      const key = 'ringfeed:' + (id || title + body.slice(0, 20));
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({
        key,
        kind: 'pin',
        id,
        qid: '',
        aid: '',
        ringName,
        title,
        excerpt: body,
        authorName: normalizeNickname(author.name || pin.authorName, '匿名用户'),
        vote: toNonNegInt(pin.voteup_count || pin.vote_count || reaction.voteup_count || reaction.vote_count || reaction.up_vote_count || raw.voteup_count),
        comment: toNonNegInt(pin.comment_count || pin.commentCount || reaction.comment_count || raw.comment_count),
        createdTime: Number(pin.created_time || pin.created || pin.updated_time || pin.updated || raw.created_time || raw.created || 0) || 0,
        url
      });
    }
    const paging = payload && payload.paging ? payload.paging : {};
    let nextUrl = normalizeHttpUrl(paging.next);
    if (nextUrl && /^https:\/\/www\.zhihu\.com\/rings\//.test(nextUrl)) {
      nextUrl = nextUrl.replace('https://www.zhihu.com/', 'https://api.zhihu.com/');
    }
    const isEnd = paging.is_end === true || !nextUrl;
    return { items, nextUrl: isEnd ? null : nextUrl, isEnd };
  }

  function parseCircleSquareHtml(html) {
    const st = extractInitialState(html);
    const map = st && st.entities && st.entities.rings;
    const vals = Array.isArray(map) ? map : Object.values(map || {});
    const items = [];
    const seen = new Set();
    for (const raw of vals) {
      if (!raw || typeof raw !== 'object') continue;
      const ringName = cleanPlainText(raw.ringName);
      if (!ringName) continue;
      const id = String(raw.ringId || raw.id || ringName);
      if (seen.has(id)) continue;
      seen.add(id);
      let url = normalizeHttpUrl(raw.actionUrl);
      if (!url && raw.ringId) url = `${SITE_BASE}/ring/host/${raw.ringId}`;
      const stats = cleanPlainText(raw.ringStateText) || (toNonNegInt(raw.joinNum) ? formatCount(raw.joinNum) + ' 圈友' : '');
      items.push({
        key: 'ring:' + id,
        id,
        title: ringName,
        description: cleanPlainText(raw.ringDesc).slice(0, 180),
        stats,
        avatar: normalizeHttpUrl(raw.avatar || ''),
        url: nativeAwareUrl(url)
      });
    }
    return items.slice(0, 24);
  }

  function tabApiStartUrl(tab) {
    if (tab === 'recommend') return RECOMMEND_API;
    if (tab === 'follow') return FOLLOW_API;
    if (tab === 'circle') return RING_TAB_FEED_API;
    if (tab === 'column') return COLUMN_RECOMMEND_API;
    return '';
  }

  function tabErrorText(tab) {
    if (tab === 'follow') return '关注动态读取失败，请稍后重试或重新登录。';
    if (tab === 'recommend') return '推荐内容读取失败，请稍后重试。';
    if (tab === 'column') return '专栏读取失败，请稍后重试。';
    if (tab === 'circle') return '圈子动态读取失败，请稍后重试。';
    return '内容读取失败，请稍后重试。';
  }

  function loadFeedTab(tab, force) {
    const st = feedStates[tab];
    if (!st) return Promise.resolve(null);
    if (!force && st.loaded) return Promise.resolve(st.items);
    if (st.promise) return st.promise;

    st.loading = true;
    st.error = '';
    st.loadMoreError = false;
    const seq = ++st.seq;
    if (state.view === 'hot' && state.tab === tab) renderActiveTabBody();

    st.promise = (async () => {
      try {
        const payload = await fetchJsonSmart(tabApiStartUrl(tab), 15000);
        if (seq !== st.seq) return st.items;
        let norm = tab === 'column' ? normalizeColumnPayload(payload)
          : tab === 'circle' ? normalizeCircleFeedPayload(payload)
          : normalizeFeedPayload(payload);
        // 专栏推荐接口单页偶尔只返回 1-2 条，首屏自动多取两页让列表更完整。
        if (tab === 'column' && norm.items.length && norm.items.length < 4 && norm.nextUrl && !norm.isEnd) {
          const merged = norm.items.slice();
          const seen = new Set(merged.map((it) => it.key));
          let nextUrl = norm.nextUrl;
          let isEnd = norm.isEnd;
          for (let extra = 0; extra < 2 && merged.length < 4 && nextUrl && !isEnd; extra++) {
            const prev = nextUrl;
            try {
              const morePayload = await fetchJsonSmart(nextUrl, 12000);
              if (seq !== st.seq) return st.items;
              const moreNorm = normalizeColumnPayload(morePayload);
              for (const item of moreNorm.items) {
                if (seen.has(item.key)) continue;
                seen.add(item.key);
                merged.push(item);
              }
              nextUrl = moreNorm.nextUrl;
              isEnd = moreNorm.isEnd || (nextUrl === prev);
            } catch (e) {
              break;
            }
          }
          norm = { items: merged, nextUrl: isEnd ? null : nextUrl, isEnd };
        }
        st.items = norm.items;
        st.nextUrl = norm.nextUrl;
        st.isEnd = norm.isEnd;
        st.loaded = true;
        st.loading = false;
        st.error = '';
        if (state.view === 'hot' && state.tab === tab) renderActiveTabBody();
        return st.items;
      } catch (e) {
        if (seq !== st.seq) return st.items;
        st.loading = false;
        st.error = tabErrorText(tab);
        if (st.items.length) {
          st.loaded = true;
          if (state.view === 'hot' && state.tab === tab) showToast('刷新失败，已保留上次内容');
        }
        if (state.view === 'hot' && state.tab === tab) renderActiveTabBody();
        return st.items.length ? st.items : null;
      } finally {
        if (seq === st.seq) st.promise = null;
      }
    })();
    return st.promise;
  }

  function ensureColumnHot(force) {
    if (!force && columnHotState.loaded) return Promise.resolve(columnHotState.items);
    if (columnHotState.promise) return columnHotState.promise;
    columnHotState.loading = true;
    columnHotState.error = '';
    if (state.view === 'hot' && state.tab === 'column') renderActiveTabBody();
    columnHotState.promise = (async () => {
      try {
        const payload = await fetchJsonSmart(COLUMN_HOT_API, 15000);
        columnHotState.items = normalizeColumnHotPayload(payload);
        columnHotState.loaded = true;
        columnHotState.loading = false;
        columnHotState.error = '';
        return columnHotState.items;
      } catch (e) {
        columnHotState.loading = false;
        columnHotState.error = '热门专栏读取失败，请稍后重试。';
        return columnHotState.items.length ? columnHotState.items : null;
      } finally {
        columnHotState.promise = null;
        if (state.view === 'hot' && state.tab === 'column') renderActiveTabBody();
      }
    })();
    return columnHotState.promise;
  }

  function ensureColumnData(force) {
    const p1 = ensureColumnHot(force);
    const p2 = loadFeedTab('column', force);
    return Promise.allSettled([p1, p2]).then(() => {
      if (state.view === 'hot' && state.tab === 'column') renderActiveTabBody();
      return feedStates.column.items;
    });
  }

  function ensureCircleSquare(force) {
    if (!force && circleSquareState.loaded) return Promise.resolve(circleSquareState.items);
    if (circleSquareState.promise) return circleSquareState.promise;
    circleSquareState.loading = true;
    circleSquareState.error = '';
    if (state.view === 'hot' && state.tab === 'circle') renderActiveTabBody();
    circleSquareState.promise = (async () => {
      try {
        const html = await fetchZhihuHtml(RING_SQUARE_PAGE, (text) => text.includes('js-initialData') && text.includes('"rings"'), 15000);
        const items = parseCircleSquareHtml(html);
        if (!items.length) throw new Error('empty');
        circleSquareState.items = items;
        circleSquareState.loaded = true;
        circleSquareState.loading = false;
        circleSquareState.error = '';
        return items;
      } catch (e) {
        circleSquareState.loading = false;
        circleSquareState.error = '圈子广场读取失败，请稍后重试。';
        return circleSquareState.items.length ? circleSquareState.items : null;
      } finally {
        circleSquareState.promise = null;
        if (state.view === 'hot' && state.tab === 'circle') renderActiveTabBody();
      }
    })();
    return circleSquareState.promise;
  }

  function ensureCircleData(force) {
    if (!isLoggedIn()) return ensureCircleSquare(force);
    const p1 = loadFeedTab('circle', force);
    const p2 = ensureCircleSquare(false);
    return Promise.allSettled([p1, p2]).then(() => {
      if (state.view === 'hot' && state.tab === 'circle') renderActiveTabBody();
      return feedStates.circle.items;
    });
  }

  function ensureTabLoaded(tab, force) {
    if (!TAB_TITLES[tab]) return Promise.resolve(null);
    if (tab === 'hot') return ensureHotLoaded(force);
    if (tab === 'column') return ensureColumnData(force);
    if (tab === 'recommend' || tab === 'follow' || tab === 'circle') {
      if (!authState.checked) {
        if (state.view === 'hot' && state.tab === tab) renderActiveTabBody();
        return Promise.resolve(null);
      }
    }
    if (tab === 'follow' && !isLoggedIn()) {
      if (state.view === 'hot' && state.tab === 'follow') renderActiveTabBody();
      return Promise.resolve(null);
    }
    if (tab === 'circle') return ensureCircleData(force);
    const p = loadFeedTab(tab, force);
    if (state.view === 'hot' && state.tab === tab) renderActiveTabBody();
    return p;
  }

  async function loadMoreActiveFeed() {
    const tab = state.tab;
    if (!tab || tab === 'hot') return false;
    const st = feedStates[tab];
    if (!st || st.loading || st.loadingMore || st.isEnd || !st.nextUrl) return false;
    st.loadingMore = true;
    st.loadMoreError = false;
    renderActiveTabBodyPreserveScroll();
    try {
      const seen = new Set(st.items.map((it) => it.key));
      let added = 0;
      let extraPages = 0;
      while (!st.isEnd && st.nextUrl && extraPages <= 2) {
        const requestUrl = st.nextUrl;
        const payload = await fetchJsonSmart(requestUrl, 15000);
        const norm = tab === 'column' ? normalizeColumnPayload(payload)
          : tab === 'circle' ? normalizeCircleFeedPayload(payload)
          : normalizeFeedPayload(payload);
        for (const item of norm.items) {
          if (seen.has(item.key)) continue;
          seen.add(item.key);
          st.items.push(item);
          added += 1;
        }
        st.nextUrl = norm.nextUrl;
        st.isEnd = norm.isEnd || !norm.nextUrl || norm.nextUrl === requestUrl;
        // 个别推荐流单页可能为空或全是重复项，自动续取下一页，避免「加载更多」无反应。
        if (added > 0 || st.isEnd) break;
        extraPages += 1;
      }
      st.loadingMore = false;
      st.loaded = true;
    } catch (e) {
      st.loadingMore = false;
      st.loadMoreError = true;
      showToast('加载更多失败，请稍后重试');
    }
    if (state.view === 'hot' && state.tab === tab) renderActiveTabBodyPreserveScroll();
    return true;
  }

  // ---------------------------------------------------------------------------
  // 登录态检测（不使用 Cookie）
  // ---------------------------------------------------------------------------

  function getAuth() {
    return {
      checked: authState.checked,
      loggedIn: authState.loggedIn,
      name: authState.name,
      avatarUrl: authState.avatarUrl,
      urlToken: authState.urlToken,
      checking: !!(authState.promise && !authState.checked),
      lastCheckedAt: authState.lastCheckedAt
    };
  }

  function isLoggedIn() {
    return !!authState.loggedIn;
  }

  async function detectAuth() {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6500);
    try {
      const res = await fetch(ME_API, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'application/json, text/plain, */*' },
        signal: ctrl.signal
      });
      if (res.status === 401 || res.status === 403) return { loggedIn: false };
      if (res.status !== 200) return null;
      let json = null;
      try { json = await res.json(); } catch (e) { return null; }
      if (json && json.id !== undefined && json.id !== null && String(json.id) !== '') {
        return {
          loggedIn: true,
          name: String(json.name || '').trim() || '用户',
          avatarUrl: normalizeHttpUrl(json.avatar_url || ''),
          urlToken: String(json.url_token || '')
        };
      }
      return null;
    } catch (e) {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  function refreshAuth(force) {
    if (authState.promise) return authState.promise;
    if (!force && authState.checked && (Date.now() - authState.lastCheckedAt) < 5000) {
      return Promise.resolve(getAuth());
    }

    const p = (async () => {
      let flip = null;
      let firstResolved = false;
      try {
        const beforeChecked = authState.checked;
        const beforeLogged = authState.loggedIn;
        const me = await detectAuth();
        if (me !== null) {
          authState.checked = true;
          authState.loggedIn = !!me.loggedIn;
          if (me.loggedIn) {
            authState.name = me.name;
            authState.avatarUrl = me.avatarUrl;
            authState.urlToken = me.urlToken;
          } else {
            authState.name = '';
            authState.avatarUrl = '';
            authState.urlToken = '';
          }
          authState.lastCheckedAt = Date.now();
          renderAuthSlot();
          if (!beforeChecked) firstResolved = true;
          if (beforeChecked && beforeLogged !== authState.loggedIn) {
            flip = { prev: beforeLogged, next: authState.loggedIn };
          }
        } else {
          // 网络异常或无法判定的响应：保留上次状态，不误判。
          authState.lastCheckedAt = Date.now();
        }
      } finally {
        authState.promise = null;
      }
      if (flip) queueMicrotask(() => handleAuthFlip(flip.prev, flip.next));
      else if (firstResolved) queueMicrotask(() => handleInitialAuthResolved());
      return getAuth();
    })();

    authState.promise = p;
    return p;
  }

  function handleInitialAuthResolved() {
    renderAuthSlot();
    if (state.view !== 'hot') return;
    const tab = state.tab;
    if (tab === 'follow' || tab === 'recommend' || tab === 'circle') {
      ensureTabLoaded(tab, false);
    }
  }

  function handleAuthFlip(prevLogged, nextLogged) {
    renderAuthSlot();
    if (nextLogged) showToast('登录成功，已同步阅读状态');
    else showToast('登录状态已失效，可重新登录');

    resetFeedState('follow', true);
    resetFeedState('recommend', true);
    resetFeedState('circle', true);

    if (state.view === 'question' && state.qid) {
      const qid = state.qid;
      const aid = state.targetAid;
      openQuestion(qid, aid);
      return;
    }

    if (state.view === 'hot') {
      const tab = state.tab;
      renderActiveTabBody();
      if (tab === 'follow' || tab === 'recommend' || tab === 'circle') {
        ensureTabLoaded(tab, false);
      }
    }
    reloadExpandedComments();
  }

  function buildZhihuSearchUrl(keyword) {
    const q = String(keyword == null ? '' : keyword).replace(/^\s+|\s+$/g, '');
    if (!q) return '';
    return `${SEARCH_PAGE}?type=content&q=${encodeURIComponent(q)}&zhlite_native=1`;
  }

  function openZhihuSearch(keyword) {
    const url = buildZhihuSearchUrl(keyword);
    if (!url) {
      showToast('请输入搜索关键词');
      return false;
    }
    const win = window.open(url, '_blank');
    if (win) {
      try { win.opener = null; } catch (e) { /* ignore */ }
    } else {
      showToast('新窗口被拦截，请允许弹出窗口后重试');
    }
    return true;
  }

  function openLogin() {
    const url = 'https://www.zhihu.com/signin?zhlite_login=1&next=' + encodeURIComponent('/hot');
    const win = window.open(url, '_blank');
    if (win) {
      try { win.opener = null; } catch (e) { /* ignore */ }
    } else {
      showToast('新窗口被拦截，请允许弹出窗口后重试');
    }
  }

  function authSignature() {
    if (!authState.checked) return 'checking';
    if (!authState.loggedIn) return 'guest';
    return 'user|' + authState.name + '|' + authState.avatarUrl;
  }

  function renderAuthSlot() {
    const slot = document.getElementById('zhlite-auth-slot');
    if (!slot) return;
    const sig = authSignature();
    if (slot.dataset.sig === sig) return;
    slot.dataset.sig = sig;

    if (sig === 'checking') {
      slot.innerHTML = '<span class="zhlite-auth-checking"><span class="zhlite-spinner zhlite-spinner-sm"></span><span>状态检测中…</span></span>';
      return;
    }
    if (sig === 'guest') {
      slot.innerHTML = '<button type="button" class="zhlite-btn zhlite-btn-login" data-action="login">登录</button>';
      return;
    }

    const name = authState.name || '用户';
    const initial = escapeHtml(firstChar(name));
    let avatar = `<span class="zhlite-avatar zhlite-avatar-32 zhlite-tone-${toneFor(name)}">${initial}</span>`;
    if (authState.avatarUrl) {
      avatar = `<img class="zhlite-auth-img zhlite-avatar zhlite-avatar-32" src="${escapeHtml(authState.avatarUrl)}" alt="" loading="eager" decoding="async" referrerpolicy="no-referrer"><span class="zhlite-avatar zhlite-avatar-32 zhlite-tone-${toneFor(name)}" hidden>${initial}</span>`;
    }
    slot.innerHTML = avatar +
      `<span class="zhlite-auth-name" title="${escapeHtml(name)}">${escapeHtml(name)}</span>` +
      `<button type="button" class="zhlite-btn zhlite-btn-mini" data-action="login" title="重新登录">重新登录</button>`;
  }

  // ---------------------------------------------------------------------------
  // 富文本清洗
  // ---------------------------------------------------------------------------

  const BLOCKED_RICH_TAGS = 'script, style, link, meta, noscript, iframe, svg, form, button, input, object, embed, canvas, template, textarea, select';
  const BLOCKED_COMMENT_TAGS = 'script, style, link, meta, noscript, iframe, svg, form, button, input, object, embed, canvas, template, textarea, select';
  const ALLOWED_COMMENT_TAGS = new Set(['P', 'BR', 'A', 'B', 'STRONG', 'EM', 'I', 'SPAN', 'U', 'S', 'DEL']);

  function cleanLinkElement(el) {
    let rawHref = el.getAttribute('href') || '';
    if (!rawHref) {
      el.removeAttribute('target');
      el.removeAttribute('rel');
      return;
    }
    if (rawHref.trim().startsWith('#')) {
      el.removeAttribute('href');
      el.removeAttribute('target');
      el.removeAttribute('rel');
      return;
    }
    let u;
    try { u = new URL(rawHref, SITE_BASE); } catch (e) {
      el.removeAttribute('href');
      return;
    }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      el.removeAttribute('href');
      el.removeAttribute('target');
      el.removeAttribute('rel');
      return;
    }
    el.setAttribute('href', u.href);
    const qm = u.pathname.match(/^\/question\/(\d+)(?:\/answer\/(\d+))?/);
    if (qm) {
      el.setAttribute('data-open-qid', qm[1]);
      if (qm[2]) el.setAttribute('data-open-aid', qm[2]);
      else el.removeAttribute('data-open-aid');
      el.removeAttribute('target');
      el.removeAttribute('rel');
    } else {
      el.removeAttribute('data-open-qid');
      el.removeAttribute('data-open-aid');
      el.setAttribute('target', '_blank');
      el.setAttribute('rel', 'noopener noreferrer');
    }
  }

  function sanitizeRichHtml(html) {
    const doc = new DOMParser().parseFromString(String(html == null ? '' : html), 'text/html');
    doc.body.querySelectorAll(BLOCKED_RICH_TAGS).forEach((el) => el.remove());

    const elements = Array.from(doc.body.querySelectorAll('*'));
    for (const el of elements) {
      if (!el.isConnected) continue;
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        if (name.startsWith('on') || name === 'style' || name === 'srcset' || name === 'class' || name === 'id' ||
            name === 'data-action' || name === 'data-aid' || name === 'data-order' || name === 'data-open-qid' || name === 'data-open-aid') {
          el.removeAttribute(attr.name);
        }
      }
      const tag = el.tagName.toUpperCase();
      if (tag === 'IMG') {
        const rawSrc = el.getAttribute('data-original') || el.getAttribute('data-actualsrc') || el.getAttribute('src') || '';
        const src = normalizeHttpUrl(rawSrc);
        if (!src) {
          el.remove();
          continue;
        }
        el.setAttribute('src', src);
        el.setAttribute('loading', 'lazy');
        el.setAttribute('referrerpolicy', 'no-referrer');
        el.removeAttribute('srcset');
        el.removeAttribute('data-original');
        el.removeAttribute('data-actualsrc');
      } else if (tag === 'A') {
        cleanLinkElement(el);
      }
    }

    const text = String(doc.body.textContent || '').replace(/\s+/g, ' ').trim();
    const hasImage = !!doc.body.querySelector('img[src]');
    return {
      html: doc.body.innerHTML.trim(),
      text,
      hasImage
    };
  }

  function sanitizeCommentHtml(html) {
    let source = String(html == null ? '' : html);
    if (!/<[a-z!/][^>]*>/i.test(source)) {
      return escapeHtml(source).replace(/\r?\n/g, '<br>');
    }
    const doc = new DOMParser().parseFromString(source, 'text/html');
    doc.body.querySelectorAll(BLOCKED_COMMENT_TAGS).forEach((el) => el.remove());

    const elements = Array.from(doc.body.querySelectorAll('*'));
    for (const el of elements) {
      if (!el.isConnected) continue;
      const tag = el.tagName.toUpperCase();
      if (!ALLOWED_COMMENT_TAGS.has(tag)) {
        const parent = el.parentNode;
        if (parent) {
          while (el.firstChild) parent.insertBefore(el.firstChild, el);
          el.remove();
        }
        continue;
      }
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        if (name.startsWith('on') || name === 'style' || name === 'srcset' || name === 'class' || name === 'id' ||
            name === 'data-action' || name === 'data-aid' || name === 'data-order' || name === 'data-open-qid' || name === 'data-open-aid') {
          el.removeAttribute(attr.name);
        }
      }
      if (tag === 'A') cleanLinkElement(el);
    }
    return doc.body.innerHTML.trim();
  }

  // ---------------------------------------------------------------------------
  // 回答对象与问题读取
  // ---------------------------------------------------------------------------

  function buildAnswerObj(raw, opts) {
    if (!raw || typeof raw !== 'object') return null;
    const options = opts || {};
    const id = String(raw.id != null ? raw.id : (options.id != null ? options.id : '')).trim();
    if (!id) return null;

    const author = raw.author && typeof raw.author === 'object' ? raw.author : {};
    const authorName = normalizeNickname(author.name || raw.author_name || '');
    const headline = String(author.headline || raw.author_headline || '').replace(/\s+/g, ' ').trim();
    const contentRaw = String(raw.content == null ? '' : raw.content);
    const clean = sanitizeRichHtml(contentRaw);

    // 纯文本不足 5 字且不含图片才丢弃。
    if (clean.text.length < 5 && !clean.hasImage) return null;

    return {
      id,
      authorName,
      headline,
      content: contentRaw,
      contentHtml: clean.html,
      textLength: clean.text.length,
      isLong: clean.text.length > ANSWER_LONG_LIMIT,
      voteupCount: toNonNegInt(raw.voteupCount != null ? raw.voteupCount : (raw.voteup_count != null ? raw.voteup_count : raw.vote_up_count)),
      commentCount: toNonNegInt(raw.commentCount != null ? raw.commentCount : (raw.comment_count != null ? raw.comment_count : raw.comments_count)),
      pinned: options.pinned != null ? !!options.pinned : !!raw.pinned
    };
  }

  function parseQuestionData(html, qid) {
    const st = extractInitialState(html);
    if (!st) return null;
    const entities = st.entities || {};
    const rawQuestion = entities.questions ? entities.questions[qid] : null;
    if (!rawQuestion) return null;

    const question = {
      qid: String(qid),
      title: String(rawQuestion.title || '').replace(/\s+/g, ' ').trim() || '未命名问题',
      detail: String(rawQuestion.detail || ''),
      answerCount: toNonNegInt(rawQuestion.answerCount != null ? rawQuestion.answerCount : rawQuestion.answer_count),
      visitCount: toNonNegInt(rawQuestion.visitCount != null ? rawQuestion.visitCount : rawQuestion.visit_count)
    };

    const answers = [];
    const idEntries = st.question && st.question.answers && st.question.answers[qid] && Array.isArray(st.question.answers[qid].ids)
      ? st.question.answers[qid].ids
      : [];

    for (const entry of idEntries) {
      const target = entry && typeof entry === 'object' && entry.target != null ? entry.target : entry;
      let key = '';
      if (target && typeof target === 'object') {
        key = String(target.id != null ? target.id : (target.url != null ? target.url : ''));
      } else if (target != null) {
        key = String(target);
      }
      if (!key) continue;
      const raw = (entities.answers && entities.answers[key]) ||
        (target && typeof target === 'object' && target.content ? target : null);
      if (!raw) continue;
      const answer = buildAnswerObj(raw, { id: key });
      if (answer) answers.push(answer);
    }

    return { question, answers };
  }

  async function fetchTargetAnswer(qid, aid) {
    const targetAid = String(aid);
    const url = `https://www.zhihu.com/question/${encodeURIComponent(qid)}/answer/${encodeURIComponent(targetAid)}`;
    try {
      const html = await fetchZhihuHtml(url, (text) => {
        const st = extractInitialState(text);
        return !!(st && st.entities && st.entities.answers && st.entities.answers[targetAid]);
      }, 15000);
      const st = extractInitialState(html);
      const raw = st && st.entities && st.entities.answers ? st.entities.answers[targetAid] : null;
      if (!raw) return null;
      const answer = buildAnswerObj(raw, { id: targetAid });
      if (answer) answer.pinned = true;
      return answer;
    } catch (e) {
      return null;
    }
  }

  async function loadQuestionHtml(qid, targetAid) {
    // 必须先确认登录态，再决定回答加载模式。
    await refreshAuth(false);
    const loggedIn = isLoggedIn();
    const qidStr = String(qid);
    const aidStr = targetAid ? String(targetAid) : '';
    const questionUrl = `https://www.zhihu.com/question/${encodeURIComponent(qidStr)}`;

    const html = await fetchZhihuHtml(questionUrl, (text) => {
      const st = extractInitialState(text);
      return !!(st && st.entities && st.entities.questions && st.entities.questions[qidStr]);
    }, 15000);

    const parsed = parseQuestionData(html, qidStr);
    if (!parsed) throw new Error('问题内容解析失败');

    let answers = [];
    let loggedInMode = false;
    let answersNextUrl = null;
    let answersIsEnd = true;
    let answerCount = parsed.question.answerCount;
    let answersApiFailed = false;

    if (loggedIn) {
      // 已登录：必须带 include，才能拿到正文、赞数和作者签名。
      const apiUrl = `https://www.zhihu.com/api/v4/questions/${encodeURIComponent(qidStr)}/answers?limit=20&offset=0&include=${encodeURIComponent(ANSWERS_INCLUDE)}`;
      const res = await fetchJson(apiUrl, 12000);
      loggedInMode = true;
      if (res.ok && res.json && Array.isArray(res.json.data)) {
        answers = res.json.data.map((raw) => buildAnswerObj(raw)).filter(Boolean);
        const paging = res.json.paging || {};
        answersNextUrl = paging.next || null;
        answersIsEnd = paging.is_end === true || !answersNextUrl;
        if (paging.totals != null && Number.isFinite(Number(paging.totals))) {
          answerCount = toNonNegInt(paging.totals);
        }
      } else {
        // 已确认登录但列表接口临时失败：保留已登录模式，不让界面误显示免登录脚注。
        answers = parsed.answers.slice();
        answersNextUrl = null;
        answersIsEnd = true;
        answersApiFailed = true;
      }
    } else {
      // 未登录：只用 SSR 的公开回答，最多 4 条。
      answers = parsed.answers.slice(0, 4);
      loggedInMode = false;
      answersNextUrl = null;
      answersIsEnd = true;
    }

    let pinnedFound = false;
    if (aidStr && !answers.some((a) => a.id === aidStr)) {
      const pinned = await fetchTargetAnswer(qidStr, aidStr);
      if (pinned) {
        answers.unshift(pinned);
        pinnedFound = true;
      }
    } else if (aidStr) {
      pinnedFound = true;
    }

    return {
      question: parsed.question,
      answers,
      loggedInMode,
      answersNextUrl,
      answersIsEnd,
      answerCount,
      pinnedFound,
      answersApiFailed
    };
  }

  // ---------------------------------------------------------------------------
  // 评论
  // ---------------------------------------------------------------------------

  function createCommentState() {
    return {
      expanded: false,
      order: 'normal',
      comments: [],
      nextUrl: null,
      isEnd: false,
      totals: null,
      loaded: false,
      loading: false,
      error: null,
      needLogin: false,
      requestSeq: 0,
      draft: '',
      replyTo: null,
      submitting: false,
      submitError: null,
      pendingPosted: null
    };
  }

  function resetCommentRequestState(st) {
    st.comments = [];
    st.nextUrl = null;
    st.isEnd = false;
    st.totals = null;
    st.loaded = false;
    st.loading = false;
    st.error = null;
    st.needLogin = false;
    st.requestSeq = (st.requestSeq || 0) + 1;
  }

  function normalizeComment(raw) {
    if (!raw || typeof raw !== 'object' || raw.id == null) return null;
    const author = raw.author && typeof raw.author === 'object' ? raw.author : {};
    const memberName = author.member && typeof author.member === 'object' ? author.member.name : '';
    const name = normalizeNickname(memberName || author.name || raw.author_name || '');

    let replyTo = '';
    const rta = raw.reply_to_author;
    if (rta && typeof rta === 'object') {
      const rMember = rta.member && typeof rta.member === 'object' ? rta.member.name : '';
      const rRaw = rMember || rta.name || '';
      if (String(rRaw).trim()) replyTo = normalizeNickname(rRaw);
    }

    return {
      id: String(raw.id),
      name,
      replyTo,
      contentHtml: sanitizeCommentHtml(raw.content == null ? '' : raw.content),
      voteCount: toNonNegInt(raw.vote_count != null ? raw.vote_count : raw.voteCount),
      createdTime: toNonNegInt(raw.created_time != null ? raw.created_time : raw.createdTime),
      address: String(raw.address_text != null ? raw.address_text : (raw.addressText || '')).trim(),
      isAuthor: raw.is_author === true || raw.isAuthor === true,
      allowReply: raw.allow_reply !== false && raw.allowReply !== false
    };
  }

  function renderCommentRowHtml(c, aid, highlightId) {
    const meta = [];
    if (c.address) meta.push(escapeHtml(c.address));
    const timeText = formatRelativeTime(c.createdTime);
    if (timeText) meta.push(escapeHtml(timeText));
    const reply = c.replyTo ? `<span class="zhlite-c-reply">回复 @${escapeHtml(c.replyTo)}：</span>` : '';
    const name = c.name || '匿名用户';
    const replyBtn = isLoggedIn() && c.allowReply !== false
      ? `<button type="button" class="zhlite-c-reply-btn" data-action="reply-comment" data-aid="${escapeHtml(aid)}" data-cid="${escapeHtml(c.id)}" data-name="${escapeHtml(name)}" aria-label="回复 ${escapeHtml(name)}">回复</button>`
      : '';
    const isNew = highlightId != null && String(c.id) === String(highlightId);
    return `<div class="zhlite-comment${isNew ? ' is-new' : ''}" data-cid="${escapeHtml(c.id)}">` +
      `<span class="zhlite-avatar zhlite-avatar-22 zhlite-tone-${toneFor(name)}">${escapeHtml(firstChar(name))}</span>` +
      `<div class="zhlite-c-main">` +
      `<div class="zhlite-c-head">` +
      `<span class="zhlite-c-name">${escapeHtml(name)}</span>` +
      (c.isAuthor ? '<span class="zhlite-author-tag">作者</span>' : '') +
      (meta.length ? `<span class="zhlite-c-meta">${meta.join(' · ')}</span>` : '') +
      `<span class="zhlite-c-likes">赞 ${formatCount(c.voteCount)}</span>` +
      replyBtn +
      `</div>` +
      `<div class="zhlite-c-body">${reply}${c.contentHtml || ''}</div>` +
      `</div>` +
      `</div>`;
  }

  function renderCommentComposerHtml(aid, st) {
    const aidAttr = escapeHtml(aid);
    if (!isLoggedIn()) {
      return `<div class="zhlite-comment-gate zhlite-compose-gate"><p>登录后参与评论与回复。</p><button type="button" class="zhlite-btn zhlite-btn-login" data-action="login">去登录</button></div>`;
    }
    const maxLen = 1000;
    const draft = st.draft || '';
    const replyTo = st.replyTo && st.replyTo.name ? st.replyTo : null;
    const disabled = st.submitting ? ' disabled' : '';
    const label = st.submitting ? '发布中…' : (replyTo ? '发布回复' : '发布评论');
    const replyBar = replyTo
      ? `<div class="zhlite-reply-bar"><span>回复 @${escapeHtml(replyTo.name)}</span><button type="button" class="zhlite-reply-cancel" data-action="cancel-reply" data-aid="${aidAttr}">取消回复</button></div>`
      : '';
    const placeholder = replyTo ? `回复 @${replyTo.name}：` : '写下你的评论…';
    const error = st.submitError
      ? `<div class="zhlite-composer-error" role="alert">${escapeHtml(st.submitError)}</div>`
      : '';
    return `<div class="zhlite-composer${replyTo ? ' is-reply' : ''}" data-aid="${aidAttr}">` +
      replyBar +
      `<textarea class="zhlite-comment-input" data-aid="${aidAttr}" rows="2" maxlength="${maxLen}" placeholder="${escapeHtml(placeholder)}" aria-label="${replyTo ? '回复评论' : '发表评论'}"${disabled}>${escapeHtml(draft)}</textarea>` +
      `<div class="zhlite-composer-foot"><span class="zhlite-composer-hint">Ctrl / ⌘ + Enter 发布</span><span class="zhlite-composer-count">${draft.length}/${maxLen}</span><button type="button" class="zhlite-btn zhlite-btn-primary zhlite-btn-sm" data-action="submit-comment" data-aid="${aidAttr}"${disabled}>${label}</button></div>` +
      error +
      `</div>`;
  }

  function renderCommentPanelHtml(aid, st) {
    const aidAttr = escapeHtml(aid);
    const total = st.totals != null ? st.totals : st.comments.length;
    const toolbar = `<div class="zhlite-comments-toolbar">` +
      `<div class="zhlite-comments-title">${formatNumber(total)} 条评论</div>` +
      `<div class="zhlite-comment-tabs" role="tablist" aria-label="评论排序">` +
      `<button type="button" class="zhlite-comment-tab${st.order === 'normal' ? ' is-active' : ''}" data-action="comment-order" data-order="normal" data-aid="${aidAttr}" role="tab" aria-selected="${st.order === 'normal' ? 'true' : 'false'}">默认</button>` +
      `<button type="button" class="zhlite-comment-tab${st.order === 'updated' ? ' is-active' : ''}" data-action="comment-order" data-order="updated" data-aid="${aidAttr}" role="tab" aria-selected="${st.order === 'updated' ? 'true' : 'false'}">最新</button>` +
      `</div>` +
      `</div>`;

    let body = '';
    if (st.needLogin) {
      body = `<div class="zhlite-comment-gate"><p>登录后即可查看公开评论。</p><button type="button" class="zhlite-btn zhlite-btn-login" data-action="login">去登录后查看</button></div>`;
    } else if (!st.loaded && st.loading && !st.comments.length) {
      body = `<div class="zhlite-comment-status"><span class="zhlite-spinner zhlite-spinner-sm"></span><span>评论加载中…</span></div>`;
    } else {
      if (st.comments.length) {
        body += `<div class="zhlite-comment-list">${st.comments.map((c) => renderCommentRowHtml(c, aid, st.highlightId)).join('')}</div>`;
      }
      if (st.error) {
        body += `<div class="zhlite-comment-error"><span>${st.comments.length ? '加载更多评论失败。' : escapeHtml(st.error)}</span><button type="button" class="zhlite-link-btn" data-action="retry-comments" data-aid="${aidAttr}">重新加载</button></div>`;
      }
      if (!st.error && st.loaded && !st.comments.length && st.isEnd) {
        body += `<div class="zhlite-comments-empty">暂无公开评论</div>`;
      }
      if (!st.isEnd && st.nextUrl) {
        const x = st.comments.length;
        const y = total;
        const label = st.loading ? '评论加载中…' : `加载更多评论（已显示 ${formatNumber(x)} / ${formatNumber(y)} 条）`;
        body += `<div class="zhlite-comments-more"><button type="button" class="zhlite-btn zhlite-btn-sm" data-action="load-more-comments" data-aid="${aidAttr}"${st.loading ? ' disabled' : ''}>${label}</button></div>`;
      } else if (st.loaded && st.isEnd && st.comments.length && !st.error) {
        body += `<div class="zhlite-comments-end">已显示全部公开评论</div>`;
      }
      if (!st.loaded && !st.loading && !st.error && !st.comments.length) {
        body += `<div class="zhlite-comments-empty">暂无公开评论</div>`;
      }
    }

    return toolbar + (st.needLogin ? '' : renderCommentComposerHtml(aid, st)) + body;
  }

  function renderCommentsInto(aid) {
    const key = String(aid);
    const panel = document.getElementById('zhlite-comments-' + key);
    if (!panel) return;
    const st = commentState.get(key);
    if (!st) {
      panel.hidden = true;
      panel.innerHTML = '';
      return;
    }
    panel.hidden = !st.expanded;
    if (st.expanded) panel.innerHTML = renderCommentPanelHtml(key, st);
  }

  function updateCommentToggle(aid) {
    const key = String(aid);
    const st = commentState.get(key);
    const answer = state.answers.find((a) => a.id === key);
    const expanded = !!(st && st.expanded);
    const count = st && st.totals != null ? st.totals : (answer ? answer.commentCount : 0);
    const buttons = document.querySelectorAll('#zhlite-root [data-action="toggle-comments"]');
    for (const btn of buttons) {
      if (btn.getAttribute('data-aid') !== key) continue;
      btn.textContent = expanded ? '收起评论 ▴' : `查看评论 (${formatNumber(count)}) ▾`;
      btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      break;
    }
  }

  async function runCommentFetch(aid, seq, url) {
    const key = String(aid);
    const st = commentState.get(key);
    if (!st || seq !== st.requestSeq) return;

    try {
      const res = await fetchJson(url, 10000);
      if (seq !== st.requestSeq) return;

      const err = res.json && res.json.error ? res.json.error : null;
      const needLogin = !!(err && (
        err.need_login || err.needLogin ||
        err.name === 'need_login' || err.code === 'need_login' ||
        err.reason === 'need_login' || err.message === 'need_login'
      ));

      if (needLogin) {
        st.needLogin = true;
        st.loaded = true;
        st.isEnd = true;
        st.nextUrl = null;
        st.error = null;
      } else if (!res.ok || !res.json || !Array.isArray(res.json.data)) {
        st.error = '评论加载失败，请稍后重试。';
        st.loaded = true;
      } else {
        const seen = new Set(st.comments.map((c) => String(c.id)));
        for (const raw of res.json.data) {
          const c = normalizeComment(raw);
          if (c && !seen.has(String(c.id))) {
            seen.add(String(c.id));
            st.comments.push(c);
          }
        }
        const paging = res.json.paging || {};
        st.nextUrl = paging.next || null;
        st.isEnd = paging.is_end === true || !st.nextUrl;
        if (paging.totals != null && Number.isFinite(Number(paging.totals))) {
          st.totals = toNonNegInt(paging.totals);
        } else if (st.totals == null) {
          st.totals = st.comments.length;
        }
        if (st.pendingPosted) {
          const posted = st.pendingPosted;
          const postedId = String(posted.id);
          if (!st.comments.some((c) => String(c.id) === postedId)) {
            if (st.order === 'updated') st.comments.unshift(posted);
            else st.comments.push(posted);
          }
          if (st.comments.some((c) => String(c.id) === postedId)) st.pendingPosted = null;
          if (st.totals == null || st.totals < st.comments.length) st.totals = st.comments.length;
        }
        st.loaded = true;
        st.error = null;
        st.needLogin = false;
      }
    } catch (e) {
      if (seq !== st.requestSeq) return;
      st.error = '评论加载失败，请稍后重试。';
      st.loaded = true;
    }

    if (seq !== st.requestSeq) return;
    st.loading = false;
    renderCommentsInto(key);
    updateCommentToggle(key);
  }

  async function loadComments(aid, reset) {
    const key = String(aid);
    let st = commentState.get(key);
    if (!st) {
      st = createCommentState();
      st.expanded = true;
      commentState.set(key, st);
    }

    if (reset) {
      resetCommentRequestState(st);
      st.loading = true;
      const seq = st.requestSeq;
      const url = `https://www.zhihu.com/api/v4/answers/${encodeURIComponent(key)}/comments?order=${encodeURIComponent(st.order)}&limit=${COMMENT_PAGE_SIZE}&offset=0&status=open`;
      renderCommentsInto(key);
      updateCommentToggle(key);
      await runCommentFetch(key, seq, url);
      return;
    }

    if (st.loading || st.isEnd || !st.nextUrl) return;
    st.loading = true;
    st.error = null;
    const seq = st.requestSeq;
    const nextUrl = st.nextUrl;
    renderCommentsInto(key);
    await runCommentFetch(key, seq, nextUrl);
  }

  function toggleComments(aid) {
    const key = String(aid);
    let st = commentState.get(key);
    if (!st) {
      st = createCommentState();
      commentState.set(key, st);
    }
    st.expanded = !st.expanded;
    renderCommentsInto(key);
    updateCommentToggle(key);
    if (st.expanded && !st.loaded && !st.loading) {
      loadComments(key, true);
    }
  }

  function setCommentOrder(aid, order) {
    const key = String(aid);
    const st = commentState.get(key);
    if (!st || (order !== 'normal' && order !== 'updated') || st.order === order) return;
    st.order = order;
    st.expanded = true;
    loadComments(key, true);
  }

  function retryComments(aid) {
    const key = String(aid);
    const st = commentState.get(key);
    if (!st) return;
    st.error = null;
    const needReset = !st.comments.length && !st.nextUrl;
    loadComments(key, needReset);
  }

  function reloadExpandedComments() {
    for (const [aid, st] of Array.from(commentState.entries())) {
      if (!st.expanded) continue;
      loadComments(aid, true);
    }
  }

  function getXsrfToken() {
    try {
      const m = document.cookie.match(/(?:^|;\s*)_xsrf=([^;]+)/);
      return m ? decodeURIComponent(m[1]) : '';
    } catch (e) {
      return '';
    }
  }

  function commentPublishErrorText(err) {
    if (!err) return '发布失败，请稍后重试。';
    if (err.status === 429) return '操作过于频繁，请稍后再试。';
    if (err.needLogin || err.status === 401) return '登录状态已失效，请重新登录后再发布。';
    const msg = String(err.message || '').trim();
    if (!msg || /请求头或参数封装错误/.test(msg)) return '发布失败，请稍后重试。';
    if (/频繁|too many|rate.?limit/i.test(msg)) return '操作过于频繁，请稍后再试。';
    return msg.slice(0, 120);
  }

  async function submitCommentToAnswer(aid, content, replyToId) {
    const payload = { content };
    const rid = String(replyToId == null ? '' : replyToId).trim();
    if (rid) payload.reply_to_comment_id = /^\d+$/.test(rid) ? Number(rid) : rid;
    const headers = {
      'Content-Type': 'application/json;charset=UTF-8',
      'Accept': 'application/json, text/plain, */*',
      'X-Requested-With': 'XMLHttpRequest'
    };
    const xsrf = getXsrfToken();
    if (xsrf) headers['x-xsrftoken'] = xsrf;

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 15000) : null;
    let res;
    try {
      res = await fetch(`https://www.zhihu.com/api/v4/answers/${encodeURIComponent(aid)}/comments`, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify(payload),
        signal: controller ? controller.signal : undefined
      });
    } catch (e) {
      const err = new Error(e && e.name === 'AbortError' ? '请求超时，请检查网络后重试。' : '网络异常，评论未发送。');
      err.network = true;
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }

    let json = null;
    try { json = await res.json(); } catch (e) {}
    const apiErr = json && typeof json === 'object' && json.error ? json.error : null;
    if (!res.ok || apiErr) {
      const code = apiErr && apiErr.code != null ? apiErr.code : res.status;
      const errName = apiErr && apiErr.name ? String(apiErr.name) : '';
      const needLogin = res.status === 401 || code === 40353 ||
        !!(apiErr && (apiErr.need_login || apiErr.needLogin || /auth/i.test(errName) || /need_login/i.test(errName)));
      const err = new Error(apiErr && apiErr.message ? String(apiErr.message) : '');
      err.status = res.status;
      err.code = code;
      err.needLogin = needLogin;
      throw err;
    }
    return json;
  }

  function focusCommentComposer(aid) {
    requestAnimationFrame(() => {
      const panel = document.getElementById('zhlite-comments-' + String(aid));
      if (!panel) return;
      const input = panel.querySelector('.zhlite-comment-input');
      if (!input) return;
      try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
      const len = input.value.length;
      try { input.setSelectionRange(len, len); } catch (e) {}
      if (typeof input.scrollIntoView === 'function') {
        input.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  function startReplyToComment(aid, cid, name) {
    const key = String(aid);
    const st = commentState.get(key);
    if (!st) return;
    if (!isLoggedIn()) {
      showToast('登录后才能回复评论');
      return;
    }
    st.replyTo = { id: String(cid || ''), name: String(name || '匿名用户') };
    st.submitError = null;
    renderCommentsInto(key);
    focusCommentComposer(key);
  }

  function cancelReplyToComment(aid) {
    const key = String(aid);
    const st = commentState.get(key);
    if (!st) return;
    st.replyTo = null;
    st.submitError = null;
    renderCommentsInto(key);
    focusCommentComposer(key);
  }

  async function refreshCommentsAfterPost(aid) {
    const key = String(aid);
    const st = commentState.get(key);
    if (!st) return;
    const seq = (st.requestSeq || 0) + 1;
    st.requestSeq = seq;
    try {
      const url = `https://www.zhihu.com/api/v4/answers/${encodeURIComponent(key)}/comments?order=${encodeURIComponent(st.order)}&limit=${COMMENT_PAGE_SIZE}&offset=0&status=open`;
      const res = await fetchJson(url, 10000);
      if (seq !== st.requestSeq) return;
      const err = res.json && res.json.error ? res.json.error : null;
      const needLogin = !!(err && (
        err.need_login || err.needLogin ||
        err.name === 'need_login' || err.code === 'need_login' ||
        err.reason === 'need_login' || err.message === 'need_login'
      ));
      if (needLogin || !res.ok || !res.json || !Array.isArray(res.json.data)) return;

      const seen = new Set(st.comments.map((c) => String(c.id)));
      const fresh = [];
      for (const raw of res.json.data) {
        const c = normalizeComment(raw);
        if (c && !seen.has(String(c.id))) {
          seen.add(String(c.id));
          fresh.push(c);
        }
      }
      if (fresh.length) {
        if (st.order === 'updated') st.comments.unshift(...fresh);
        else st.comments.push(...fresh);
      }
      const paging = res.json.paging || {};
      if (paging.totals != null && Number.isFinite(Number(paging.totals))) {
        const t = toNonNegInt(paging.totals);
        if (st.totals == null || t > st.totals) st.totals = t;
      }
      if (st.totals == null || st.totals < st.comments.length) st.totals = st.comments.length;
      if (!st.nextUrl) {
        st.nextUrl = paging.next || null;
        st.isEnd = paging.is_end === true || !st.nextUrl;
      }
      st.loaded = true;
      st.error = null;
      st.needLogin = false;
    } catch (e) {
      // 发布已成功，首屏刷新失败时保留本地已插入的评论，不打断阅读。
    }
    if (seq !== st.requestSeq) return;
    st.loading = false;
    renderCommentsInto(key);
    updateCommentToggle(key);
  }

  async function publishComment(aid) {
    const key = String(aid);
    const st = commentState.get(key);
    if (!st || st.submitting) return;
    if (!isLoggedIn()) {
      showToast('请先登录后再评论');
      return;
    }
    const draft = st.draft || '';
    const trimmed = draft.replace(/^\s+|\s+$/g, '');
    if (!trimmed) {
      st.submitError = '请输入评论内容。';
      renderCommentsInto(key);
      focusCommentComposer(key);
      return;
    }
    if (trimmed.length > 1000) {
      st.submitError = '评论最多 1000 字。';
      renderCommentsInto(key);
      focusCommentComposer(key);
      return;
    }

    const replyTarget = st.replyTo && st.replyTo.id
      ? { id: String(st.replyTo.id), name: String(st.replyTo.name || '匿名用户') }
      : null;
    const wasReply = !!replyTarget;
    st.submitting = true;
    st.submitError = null;
    renderCommentsInto(key);

    try {
      const json = await submitCommentToAnswer(key, trimmed, replyTarget ? replyTarget.id : '');
      const result = json && typeof json === 'object' && json.data && typeof json.data === 'object' && !Array.isArray(json.data)
        ? json.data
        : json;
      const created = normalizeComment(result);
      if (created) {
        if (!created.replyTo && replyTarget) created.replyTo = replyTarget.name;
        if (!created.name) created.name = authState.name || '匿名用户';
        if (!created.createdTime) created.createdTime = Math.floor(Date.now() / 1000);
      }

      st.submitting = false;
      st.submitError = null;
      st.draft = '';
      st.replyTo = null;
      st.loading = false;
      if (created) {
        if (!st.comments.some((c) => String(c.id) === String(created.id))) {
          if (st.order === 'updated') st.comments.unshift(created);
          else st.comments.push(created);
        }
        st.totals = (st.totals != null ? st.totals : Math.max(0, st.comments.length - 1)) + 1;
        st.highlightId = String(created.id);
      }
      const answer = state.answers.find((a) => a.id === key);
      if (answer) answer.commentCount = toNonNegInt(answer.commentCount) + 1;

      renderCommentsInto(key);
      updateCommentToggle(key);
      showToast(wasReply ? '回复已发布' : '评论已发布');
      if (created && typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => {
          const panel = document.getElementById('zhlite-comments-' + key);
          const row = panel && panel.querySelector(`.zhlite-comment[data-cid="${String(created.id).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`);
          if (row && typeof row.scrollIntoView === 'function') row.scrollIntoView({ block: 'nearest' });
          else focusCommentComposer(key);
        });
      } else {
        focusCommentComposer(key);
      }
      refreshCommentsAfterPost(key);
    } catch (err) {
      st.submitting = false;
      st.submitError = commentPublishErrorText(err);
      renderCommentsInto(key);
      focusCommentComposer(key);
      showToast(st.submitError);
    }
  }

  // ---------------------------------------------------------------------------
  // 界面渲染：热榜 / 问题 / 回答 / 追加
  // ---------------------------------------------------------------------------

  function tabHeading(tab) {
    if (tab === 'hot') return '今日热榜';
    return TAB_TITLES[tab] || '简阅';
  }

  function buildLoginGateHtml(title, desc) {
    return `<div class="zhlite-login-gate"><h3 class="zhlite-login-gate-title">${escapeHtml(title)}</h3><p>${escapeHtml(desc)}</p><button type="button" class="zhlite-btn zhlite-btn-primary" data-action="login">去登录</button></div>`;
  }

  function renderFeedCardHtml(item) {
    const isQuestion = item.kind === 'answer' && item.qid;
    let badge = '内容';
    if (item.kind === 'answer') badge = '回答';
    else if (item.kind === 'article') badge = '文章';
    else if (item.kind === 'pin') badge = item.ringName ? '圈子 · ' + item.ringName : '圈子';
    else if (item.kind === 'question') badge = '问题';
    const time = formatRelativeTime(item.createdTime);
    const metaTime = time ? `<span>${escapeHtml(time)}</span>` : '';
    const clickAttrs = isQuestion
      ? ` data-open-qid="${escapeHtml(item.qid)}"${item.aid ? ` data-open-aid="${escapeHtml(item.aid)}"` : ''} tabindex="0" role="button"`
      : ` data-open-url="${escapeHtml(item.url)}" tabindex="0" role="link"`;
    const excerpt = item.excerpt ? `<p class="zhlite-feed-excerpt">${escapeHtml(item.excerpt)}</p>` : '';
    const openHint = !isQuestion && item.url ? '<span class="zhlite-feed-open">打开原文 ↗</span>' : '';
    return `<article class="zhlite-feed-card"${clickAttrs} aria-label="${escapeHtml(item.title)}">` +
      `<div class="zhlite-feed-kicker"><span class="zhlite-feed-badge">${escapeHtml(badge)}</span><span class="zhlite-feed-author">${escapeHtml(item.authorName)}</span>${metaTime}</div>` +
      `<h3 class="zhlite-feed-title">${escapeHtml(item.title)}</h3>${excerpt}` +
      `<div class="zhlite-feed-meta"><span>赞同 ${formatCount(item.vote)}</span><span>评论 ${formatCount(item.comment)}</span>${openHint}</div>` +
      `</article>`;
  }

  function renderColumnHotItemHtml(item) {
    const topClass = item.rank <= 3 ? ' is-top' : '';
    const desc = item.description ? `<div class="zhlite-column-hot-desc">${escapeHtml(item.description)}</div>` : '';
    const meta = item.authorName + (item.authorHeadline ? ' · ' + item.authorHeadline : '');
    return `<article class="zhlite-column-hot-item${topClass}" data-open-url="${escapeHtml(item.url)}" tabindex="0" role="link" aria-label="${escapeHtml(item.title)}">` +
      `<div class="zhlite-column-hot-rank">${item.rank}</div>` +
      `<div class="zhlite-column-hot-main"><div class="zhlite-column-hot-title">${escapeHtml(item.title)}</div>` +
      `<div class="zhlite-column-hot-meta">${escapeHtml(meta)}</div>${desc}</div>` +
      `</article>`;
  }

  function renderColumnCardHtml(item) {
    const thumb = item.cover
      ? `<img class="zhlite-column-thumb" src="${escapeHtml(item.cover)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
      : '';
    const stats = [];
    if (item.contentCount) stats.push(formatNumber(item.contentCount) + ' 篇文章');
    if (item.subscriberCount) stats.push(formatNumber(item.subscriberCount) + ' 人订阅');
    const meta = item.authorName + (stats.length ? ' · ' + stats.join(' · ') : '');
    const desc = item.description ? `<p class="zhlite-column-desc">${escapeHtml(item.description)}</p>` : '';
    const latest = item.latestTitle
      ? `<div class="zhlite-column-latest"><b>最新：</b>${escapeHtml(item.latestTitle)}${item.latestSummary ? ' — ' + escapeHtml(item.latestSummary) : ''}</div>`
      : '';
    return `<article class="zhlite-column-card" data-open-url="${escapeHtml(item.url)}" tabindex="0" role="link" aria-label="${escapeHtml(item.title)}">` +
      `${thumb}<div class="zhlite-column-main"><h3 class="zhlite-column-title">${escapeHtml(item.title)}</h3>` +
      `<div class="zhlite-column-meta">${escapeHtml(meta)}</div>${desc}${latest}</div>` +
      `</article>`;
  }

  function renderRingCardHtml(item) {
    const initial = escapeHtml(firstChar(item.title));
    const avatar = item.avatar
      ? `<img class="zhlite-ring-avatar" src="${escapeHtml(item.avatar)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
      : `<span class="zhlite-ring-avatar-fallback">${initial}</span>`;
    const desc = item.description ? `<p class="zhlite-ring-desc">${escapeHtml(item.description)}</p>` : '';
    const stats = item.stats ? `<div class="zhlite-ring-stats">${escapeHtml(item.stats)}</div>` : '';
    return `<article class="zhlite-ring-card" data-open-url="${escapeHtml(item.url)}" tabindex="0" role="link" aria-label="${escapeHtml(item.title)}">` +
      `<div class="zhlite-ring-head">${avatar}<div><div class="zhlite-ring-name">${escapeHtml(item.title)}</div>${stats}</div></div>` +
      `${desc}<span class="zhlite-ring-open">进入圈子 ↗</span>` +
      `</article>`;
  }

  function buildMoreHtml(st, tab) {
    if (!st.items.length) return '';
    if (st.loading) {
      return `<div class="zhlite-feed-more"><button type="button" class="zhlite-btn zhlite-btn-primary" disabled><span class="zhlite-spinner zhlite-spinner-sm"></span>正在刷新…</button></div>`;
    }
    if (st.loadingMore) {
      return `<div class="zhlite-feed-more"><button type="button" class="zhlite-btn zhlite-btn-primary" disabled><span class="zhlite-spinner zhlite-spinner-sm"></span>正在加载…</button></div>`;
    }
    if (st.loadMoreError) {
      return `<div class="zhlite-feed-more"><button type="button" class="zhlite-btn zhlite-btn-primary" data-action="load-more-feed" data-tab="${tab}">重试加载更多</button></div>`;
    }
    if (!st.isEnd && st.nextUrl) {
      return `<div class="zhlite-feed-more"><button type="button" class="zhlite-btn zhlite-btn-primary" data-action="load-more-feed" data-tab="${tab}">加载更多</button></div>`;
    }
    return `<div class="zhlite-feed-end">已显示全部内容</div>`;
  }

  function buildFeedErrorHtml(tab, message) {
    return `<div class="zhlite-error"><div class="zhlite-error-title">内容暂时无法读取</div><div class="zhlite-error-sub">${escapeHtml(message)}</div><button type="button" class="zhlite-btn zhlite-btn-primary" data-action="retry-tab">重新加载</button></div>`;
  }

  function buildFeedBodyHtml(tab) {
    if (tab === 'follow' && !authState.checked) {
      return `<div class="zhlite-loading"><span class="zhlite-spinner"></span><span>正在检测登录状态…</span></div>`;
    }
    if (tab === 'follow' && !isLoggedIn()) {
      return buildLoginGateHtml('登录后查看关注动态', '关注页会读取你关注的人与话题的最新动态，请先登录账号。');
    }
    if ((tab === 'recommend' || tab === 'circle') && !authState.checked) {
      return `<div class="zhlite-loading"><span class="zhlite-spinner"></span><span>正在检测登录状态…</span></div>`;
    }
    const st = feedStates[tab];
    if (!st) return '';
    const loadingText = tab === 'follow' ? '正在读取关注动态…' : tab === 'recommend' ? '正在读取推荐内容…' : tab === 'circle' ? '正在读取圈子动态…' : '正在读取专栏…';
    if (st.loading && !st.items.length) {
      return `<div class="zhlite-loading"><span class="zhlite-spinner"></span><span>${loadingText}</span></div>`;
    }
    if (st.error && !st.items.length) return buildFeedErrorHtml(tab, st.error);
    if (!st.items.length && st.loaded) return `<div class="zhlite-empty">暂无内容</div>`;
    if (!st.items.length) {
      return `<div class="zhlite-loading"><span class="zhlite-spinner"></span><span>${loadingText}</span></div>`;
    }
    return `<div class="zhlite-feed-list">${st.items.map(renderFeedCardHtml).join('')}</div>` + buildMoreHtml(st, tab);
  }

  function buildColumnBodyHtml() {
    let html = `<section class="zhlite-column-section"><div class="zhlite-section-title">热门专栏</div>`;
    if (columnHotState.loading && !columnHotState.items.length) {
      html += `<div class="zhlite-loading"><span class="zhlite-spinner"></span><span>正在读取热门专栏…</span></div>`;
    } else if (columnHotState.error && !columnHotState.items.length) {
      html += `<div class="zhlite-inline-error"><span>${escapeHtml(columnHotState.error)}</span><button type="button" class="zhlite-btn zhlite-btn-sm" data-action="retry-tab">重试</button></div>`;
    } else if (columnHotState.items.length) {
      html += `<div class="zhlite-column-hot">${columnHotState.items.map(renderColumnHotItemHtml).join('')}</div>`;
    } else {
      html += `<div class="zhlite-empty">暂无热门专栏</div>`;
    }
    html += `</section>`;

    const st = feedStates.column;
    html += `<section class="zhlite-column-section"><div class="zhlite-section-title">推荐专栏</div>`;
    if (st.loading && !st.items.length) {
      html += `<div class="zhlite-loading"><span class="zhlite-spinner"></span><span>正在读取推荐专栏…</span></div>`;
    } else if (st.error && !st.items.length) {
      html += buildFeedErrorHtml('column', st.error);
    } else if (!st.items.length && st.loaded) {
      html += `<div class="zhlite-empty">${columnHotState.items.length ? '暂无推荐专栏，可先浏览上方热门专栏' : '暂无专栏内容'}</div>`;
    } else if (!st.items.length) {
      html += `<div class="zhlite-loading"><span class="zhlite-spinner"></span><span>正在读取推荐专栏…</span></div>`;
    } else {
      html += `<div class="zhlite-column-list">${st.items.map(renderColumnCardHtml).join('')}</div>` + buildMoreHtml(st, 'column');
    }
    html += `</section>`;
    return html;
  }

  function buildCircleBodyHtml() {
    if (!authState.checked) {
      return `<div class="zhlite-loading"><span class="zhlite-spinner"></span><span>正在检测登录状态…</span></div>`;
    }
    if (isLoggedIn()) {
      const st = feedStates.circle;
      if (st.items.length) {
        return `<div class="zhlite-feed-list">${st.items.map(renderFeedCardHtml).join('')}</div>` + buildMoreHtml(st, 'circle');
      }
      if (st.loading) {
        return `<div class="zhlite-loading"><span class="zhlite-spinner"></span><span>正在读取圈子动态…</span></div>`;
      }
      let html = '';
      if (st.error) {
        html += buildFeedErrorHtml('circle', st.error);
      }
      const sq = circleSquareState;
      if (sq.items.length) {
        html += `<section class="zhlite-column-section"><div class="zhlite-section-title">圈子广场</div><div class="zhlite-ring-list">${sq.items.map(renderRingCardHtml).join('')}</div></section>`;
      } else if (!st.error) {
        html += `<div class="zhlite-loading"><span class="zhlite-spinner"></span><span>正在读取圈子动态…</span></div>`;
      }
      return html;
    }
    const sq = circleSquareState;
    if (sq.loading && !sq.items.length) {
      return `<div class="zhlite-loading"><span class="zhlite-spinner"></span><span>正在读取圈子广场…</span></div>`;
    }
    if (sq.error && !sq.items.length) return buildFeedErrorHtml('circle', sq.error);
    if (!sq.items.length && sq.loaded) return `<div class="zhlite-empty">暂无圈子内容</div>`;
    if (!sq.items.length) {
      return `<div class="zhlite-loading"><span class="zhlite-spinner"></span><span>正在读取圈子广场…</span></div>`;
    }
    return `<div class="zhlite-ring-list">${sq.items.map(renderRingCardHtml).join('')}</div>`;
  }

  function renderActiveTabBody() {
    if (state.view !== 'hot') return;
    if (state.tab === 'hot') {
      renderHotList();
      return;
    }
    const body = document.getElementById('zhlite-tab-body');
    if (!body) return;
    if (state.tab === 'column') body.innerHTML = buildColumnBodyHtml();
    else if (state.tab === 'circle') body.innerHTML = buildCircleBodyHtml();
    else body.innerHTML = buildFeedBodyHtml(state.tab);
  }

  function renderActiveTabBodyPreserveScroll() {
    const scroller = document.getElementById('zhlite-scroll');
    const top = scroller ? scroller.scrollTop : 0;
    renderActiveTabBody();
    if (scroller) scroller.scrollTop = top;
  }

  function renderHomeView(options) {
    const opts = options || {};
    const view = document.getElementById('zhlite-view');
    if (!view) return;
    const tab = state.tab;
    const head = `<div class="zhlite-hot-head"><h2>${escapeHtml(tabHeading(tab))}</h2><span class="zhlite-hot-sub">${escapeHtml(tabSubtitle(tab))}</span></div>`;
    if (tab === 'hot') {
      view.innerHTML = head + `<div id="zhlite-hot-list" class="zhlite-hot-list"></div>`;
      renderHotList();
    } else {
      view.innerHTML = head + `<div id="zhlite-tab-body"></div>`;
      renderActiveTabBody();
    }
    const scroller = document.getElementById('zhlite-scroll');
    if (scroller && typeof opts.scrollTop === 'number') scroller.scrollTop = Math.max(0, opts.scrollTop);
  }

  function renderQuestionLoading() {
    const view = document.getElementById('zhlite-view');
    if (!view) return;
    view.innerHTML = `<div class="zhlite-q-back-row"><button type="button" class="zhlite-back-link" data-action="go-home">← 返回${escapeHtml(returnTabLabel())}</button></div>` +
      `<h1 class="zhlite-question-title">正在读取问题…</h1>` +
      `<div id="zhlite-answers-list" class="zhlite-answers-list"><div class="zhlite-loading"><span class="zhlite-spinner"></span><span>正在读取问题与回答…</span></div></div>` +
      `<div id="zhlite-answers-more-wrap" class="zhlite-answers-more-wrap"></div>` +
      `<div id="zhlite-other-hot" class="zhlite-other-hot"></div>`;
  }

  function buildQuestionMetaHtml() {
    if (!state.currentQuestion) return '';
    const countHtml = `<span class="zhlite-meta-item">共 ${formatNumber(state.answerCount)} 条回答</span>`;
    const visitHtml = `<span class="zhlite-meta-item">浏览次数 ${formatNumber(state.currentQuestion.visitCount)}</span>`;
    const authHtml = state.loggedInMode
      ? `<span class="zhlite-meta-pill is-auth">已登录 · ${escapeHtml(authState.name || '用户')}</span>`
      : `<span class="zhlite-meta-pill">免登录公开阅读</span>`;
    return countHtml + `<span class="zhlite-meta-dot"></span>` + visitHtml + `<span class="zhlite-meta-dot"></span>` + authHtml;
  }

  function renderAnswerCardHtml(answer) {
    const aid = escapeHtml(answer.id);
    const tone = toneFor(answer.authorName);
    const initial = escapeHtml(firstChar(answer.authorName));
    const classes = ['zhlite-answer'];
    if (answer.pinned) classes.push('is-pinned');
    if (state.targetAid && answer.id === state.targetAid) classes.push('is-target');

    const cs = commentState.get(answer.id);
    const expanded = !!(cs && cs.expanded);
    const count = cs && cs.totals != null ? cs.totals : toNonNegInt(answer.commentCount);
    const pinnedTag = answer.pinned ? '<span class="zhlite-pinned-tag">指定回答</span>' : '';
    const headline = answer.headline ? escapeHtml(answer.headline) : '&nbsp;';

    return `<article class="${classes.join(' ')}" id="zhlite-answer-${aid}" data-aid="${aid}">` +
      `<header class="zhlite-answer-head">` +
      `<span class="zhlite-avatar zhlite-avatar-38 zhlite-tone-${tone}">${initial}</span>` +
      `<div class="zhlite-answer-author">` +
      `<div class="zhlite-author-line"><span class="zhlite-author-name">${escapeHtml(answer.authorName)}</span>${pinnedTag}</div>` +
      `<div class="zhlite-answer-headline" title="${answer.headline ? escapeHtml(answer.headline) : ''}">${headline}</div>` +
      `</div>` +
      `<span class="zhlite-vote-pill" title="赞同数（仅展示）">赞同 ${formatCount(answer.voteupCount)}</span>` +
      `</header>` +
      `<div class="zhlite-answer-content${answer.isLong ? ' is-long' : ''}" id="zhlite-answer-content-${aid}" data-aid="${aid}">` +
      `<div class="zhlite-rich">${answer.contentHtml}</div>` +
      `</div>` +
      (answer.isLong ? `<button type="button" class="zhlite-expand-btn" data-action="toggle-answer" data-aid="${aid}" aria-expanded="false">展开全文</button>` : '') +
      `<div class="zhlite-answer-footer">` +
      `<button type="button" class="zhlite-comment-toggle" data-action="toggle-comments" data-aid="${aid}" aria-expanded="${expanded ? 'true' : 'false'}">${expanded ? '收起评论 ▴' : `查看评论 (${formatNumber(count)}) ▾`}</button>` +
      `</div>` +
      `<div class="zhlite-comments" id="zhlite-comments-${aid}" data-aid="${aid}"${expanded ? '' : ' hidden'}></div>` +
      `</article>`;
  }

  function renderAnswersMore() {
    const wrap = document.getElementById('zhlite-answers-more-wrap');
    if (!wrap || !state.currentQuestion) return;
    const shown = state.answers.length;
    const total = Math.max(toNonNegInt(state.answerCount), shown);

    if (state.loggedInMode) {
      if (state.answersLoading) {
        wrap.innerHTML = `<div class="zhlite-more-box"><div class="zhlite-more-info"><span>已显示 ${formatNumber(shown)} / 共 ${formatNumber(total)} 条回答</span></div><button type="button" class="zhlite-btn zhlite-btn-primary" disabled>正在加载回答…</button></div>`;
      } else if (!state.answersIsEnd && state.answersNextUrl) {
        const sub = state.answersLoadError ? '<span class="zhlite-more-sub">加载失败，已暂停自动加载。</span>' : '';
        wrap.innerHTML = `<div class="zhlite-more-box"><div class="zhlite-more-info"><span>已显示 ${formatNumber(shown)} / 共 ${formatNumber(total)} 条回答</span>${sub}</div><button type="button" class="zhlite-btn zhlite-btn-primary" data-action="load-more-answers">${state.answersLoadError ? '重试加载更多回答' : '加载更多回答'}</button></div>`;
      } else {
        wrap.innerHTML = `<div class="zhlite-more-box is-done"><span>已显示全部 ${formatNumber(shown)} 条回答</span></div>`;
      }
      return;
    }

    wrap.innerHTML = `<div class="zhlite-guest-note"><span>当前未登录，公开阅读仅展示前 ${formatNumber(shown)} 条完整回答。</span><button type="button" class="zhlite-link-btn" data-action="login">登录后可加载全部回答</button></div>`;
  }

  function updateQuestionMeta() {
    const meta = document.getElementById('zhlite-question-meta');
    if (!meta || !state.currentQuestion) return;
    meta.innerHTML = buildQuestionMetaHtml();
  }

  function renderOtherHotChips() {
    const wrap = document.getElementById('zhlite-other-hot');
    if (!wrap) return;
    const others = hotState.items.filter((it) => it.qid !== String(state.qid)).slice(0, 6);
    if (!others.length) {
      wrap.innerHTML = '';
      return;
    }
    wrap.innerHTML = `<div class="zhlite-other-title">更多热榜</div><div class="zhlite-chips">` +
      others.map((it) => `<button type="button" class="zhlite-chip" data-open-qid="${escapeHtml(it.qid)}" title="${escapeHtml(it.title)}">${escapeHtml(it.title)}</button>`).join('') +
      `</div>`;
  }

  function renderQuestionLoaded() {
    const view = document.getElementById('zhlite-view');
    const q = state.currentQuestion;
    if (!view || !q) return;

    const detail = sanitizeRichHtml(q.detail || '');
    const detailHtml = detail.html ? `<div class="zhlite-question-detail"><div class="zhlite-rich">${detail.html}</div></div>` : '';
    const answersHtml = state.answers.length
      ? state.answers.map(renderAnswerCardHtml).join('')
      : `<div class="zhlite-empty">${state.loggedInMode ? '暂无回答' : '暂无公开回答'}</div>`;

    view.innerHTML = `<div class="zhlite-q-back-row"><button type="button" class="zhlite-back-link" data-action="go-home">← 返回${escapeHtml(returnTabLabel())}</button></div>` +
      `<h1 class="zhlite-question-title">${escapeHtml(q.title)}</h1>` +
      `<div class="zhlite-question-meta" id="zhlite-question-meta">${buildQuestionMetaHtml()}</div>` +
      detailHtml +
      `<div id="zhlite-answers-list" class="zhlite-answers-list">${answersHtml}</div>` +
      `<div id="zhlite-answers-more-wrap" class="zhlite-answers-more-wrap"></div>` +
      `<div id="zhlite-other-hot" class="zhlite-other-hot"></div>`;

    for (const [aid, st] of commentState.entries()) {
      if (st.expanded) renderCommentsInto(aid);
    }
    renderAnswersMore();
    renderOtherHotChips();
  }

  function renderQuestionError() {
    const view = document.getElementById('zhlite-view');
    if (!view) return;
    view.innerHTML = `<div class="zhlite-q-back-row"><button type="button" class="zhlite-back-link" data-action="go-home">← 返回${escapeHtml(returnTabLabel())}</button></div>` +
      `<div class="zhlite-error"><div class="zhlite-error-title">内容读取失败</div><div class="zhlite-error-sub">可能是网络波动或访问验证未通过，请稍后重试。</div><button type="button" class="zhlite-btn zhlite-btn-primary" data-action="refresh">重新加载</button></div>`;
  }

  function scrollToAnswer(aid, smooth) {
    const key = String(aid);
    const run = () => {
      const el = document.getElementById('zhlite-answer-' + key);
      const scroller = document.getElementById('zhlite-scroll');
      if (!el || !scroller) return;
      const top = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 16;
      try {
        scroller.scrollTo({ top: Math.max(0, top), behavior: smooth ? 'smooth' : 'auto' });
      } catch (e) {
        scroller.scrollTop = Math.max(0, top);
      }
    };
    requestAnimationFrame(() => requestAnimationFrame(run));
    setTimeout(run, 180);
  }

  function toggleAnswer(button) {
    const aid = button.getAttribute('data-aid');
    if (!aid) return;
    const content = document.getElementById('zhlite-answer-content-' + aid);
    if (!content) return;
    const expanded = content.classList.toggle('is-expanded');
    button.textContent = expanded ? '收起' : '展开全文';
    button.setAttribute('aria-expanded', expanded ? 'true' : 'false');
  }

  // ---------------------------------------------------------------------------
  // 视图切换与连续加载
  // ---------------------------------------------------------------------------

  function saveHomeScroll() {
    if (state.view !== 'hot') return;
    const scroller = document.getElementById('zhlite-scroll');
    if (!scroller) return;
    const tab = TAB_TITLES[state.tab] ? state.tab : 'hot';
    state.tabScroll[tab] = scroller.scrollTop;
    if (tab === 'hot') state.hotScrollTop = scroller.scrollTop;
  }

  async function openHome(options) {
    const opts = options || {};
    const tab = TAB_TITLES[opts.tab] ? opts.tab : (TAB_TITLES[state.tab] ? state.tab : 'hot');
    const fromHome = state.view === 'hot';
    const scroller = document.getElementById('zhlite-scroll');
    if (fromHome && !opts.refresh) saveHomeScroll();

    state.view = 'hot';
    state.tab = tab;
    state.qid = '';
    state.targetAid = '';
    state.currentQuestion = null;
    state.answers = [];
    state.loggedInMode = false;
    state.answersNextUrl = null;
    state.answersIsEnd = true;
    state.answerCount = 0;
    state.answersLoading = false;
    state.answersAutoPaused = false;
    state.answersLoadError = false;
    state.loadSeq += 1;
    commentState.clear();

    headState.desiredTitle = tabTitle(tab);
    enforceHead();
    updateTopbarState();

    let targetScroll = 0;
    if (opts.refresh) {
      state.tabScroll[tab] = 0;
      if (tab === 'hot') state.hotScrollTop = 0;
    } else {
      targetScroll = state.tabScroll[tab] || 0;
      if (tab === 'hot') state.hotScrollTop = targetScroll;
    }

    renderHomeView({ scrollTop: targetScroll });
    const filterInput = document.getElementById('zhlite-filter');
    if (filterInput && filterInput.value !== state.hotFilter) filterInput.value = state.hotFilter;

    if (tab === 'hot') {
      if (!hotState.items.length || opts.refresh) {
        await ensureHotLoaded(!!opts.refresh);
        if (state.view === 'hot' && state.tab === 'hot') {
          const sc = document.getElementById('zhlite-scroll');
          if (sc) sc.scrollTop = state.tabScroll.hot || 0;
        }
      }
    } else {
      ensureTabLoaded(tab, !!opts.refresh);
    }
    return getState();
  }

  async function openHot(options) {
    return openHome(Object.assign({}, options || {}, { tab: 'hot' }));
  }

  function returnTabLabel() {
    const tab = TAB_TITLES[state.tab] ? state.tab : 'hot';
    return TAB_TITLES[tab];
  }

  async function openQuestion(qidInput, targetAidInput) {
    const qid = extractQid(qidInput);
    if (!qid) {
      showToast('问题编号无效');
      return getState();
    }
    const targetAid = extractAid(targetAidInput);
    const scroller = document.getElementById('zhlite-scroll');
    if (state.view === 'hot') saveHomeScroll();

    state.view = 'question';
    state.qid = qid;
    state.targetAid = targetAid;
    state.currentQuestion = null;
    state.answers = [];
    state.loggedInMode = false;
    state.answersNextUrl = null;
    state.answersIsEnd = false;
    state.answerCount = 0;
    state.answersLoading = false;
    state.answersAutoPaused = false;
    state.answersLoadError = false;
    commentState.clear();
    const seq = ++state.loadSeq;

    headState.desiredTitle = '加载中 · 简阅';
    enforceHead();
    updateTopbarState();
    renderQuestionLoading();
    if (scroller) scroller.scrollTop = 0;

    ensureHotLoaded();
    if (hotState.items.length) renderOtherHotChips();

    try {
      const data = await loadQuestionHtml(qid, targetAid);
      if (seq !== state.loadSeq || state.view !== 'question' || state.qid !== qid) return getState();

      state.currentQuestion = data.question;
      state.answers = data.answers;
      state.loggedInMode = data.loggedInMode;
      state.answersNextUrl = data.answersNextUrl;
      state.answersIsEnd = data.answersIsEnd;
      state.answerCount = data.answerCount;
      state.answersLoadError = !!data.answersApiFailed;

      headState.desiredTitle = `${data.question.title} · 简阅`;
      enforceHead();
      renderQuestionLoaded();
      updateTopbarState();
      if (scroller) scroller.scrollTop = 0;
      if (targetAid) scrollToAnswer(targetAid, true);
      if (targetAid && !data.pinnedFound) showToast('未找到指定回答，已展示当前问题内容');
    } catch (e) {
      if (seq !== state.loadSeq || state.view !== 'question' || state.qid !== qid) return getState();
      headState.desiredTitle = '读取失败 · 简阅';
      enforceHead();
      renderQuestionError();
    }
    return getState();
  }

  function maybeAutoLoadMore() {
    if (state.view !== 'question' || !state.loggedInMode || state.answersAutoPaused) return;
    if (state.answersLoading || state.answersIsEnd || !state.answersNextUrl) return;
    const scroller = document.getElementById('zhlite-scroll');
    if (!scroller) return;
    const distance = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
    if (distance < 700) loadMoreAnswers(false);
  }

  function onScroll() {
    if (state.view !== 'question' || !state.loggedInMode || state.answersAutoPaused) return;
    const now = Date.now();
    const wait = 400 - (now - lastScrollRun);
    if (wait > 0) {
      if (!scrollThrottleTimer) {
        scrollThrottleTimer = setTimeout(() => {
          scrollThrottleTimer = null;
          lastScrollRun = Date.now();
          maybeAutoLoadMore();
        }, wait);
      }
      return;
    }
    lastScrollRun = now;
    maybeAutoLoadMore();
  }

  async function loadMoreAnswers(manual) {
    if (manual) {
      state.answersAutoPaused = false;
      state.answersLoadError = false;
    }
    if (state.view !== 'question' || !state.loggedInMode || state.answersLoading || state.answersIsEnd || !state.answersNextUrl) return false;
    if (state.answersAutoPaused && !manual) return false;

    const seq = state.loadSeq;
    const url = state.answersNextUrl;
    state.answersLoading = true;
    state.answersLoadError = false;
    renderAnswersMore();

    try {
      const res = await fetchJson(url, 12000);
      if (seq !== state.loadSeq || state.view !== 'question') return false;
      if (!res.ok || !res.json || !Array.isArray(res.json.data)) throw new Error('回答加载失败');

      const seen = new Set(state.answers.map((a) => a.id));
      const fresh = [];
      for (const raw of res.json.data) {
        const answer = buildAnswerObj(raw);
        if (answer && !seen.has(answer.id)) {
          seen.add(answer.id);
          fresh.push(answer);
        }
      }

      const paging = res.json.paging || {};
      const nextUrl = paging.next || null;
      const isEnd = paging.is_end === true || !nextUrl || (!fresh.length && nextUrl === url);

      if (fresh.length) {
        state.answers.push(...fresh);
        const list = document.getElementById('zhlite-answers-list');
        if (list) list.insertAdjacentHTML('beforeend', fresh.map(renderAnswerCardHtml).join(''));
      }
      state.answersNextUrl = isEnd ? null : nextUrl;
      state.answersIsEnd = isEnd;
      if (paging.totals != null && Number.isFinite(Number(paging.totals))) {
        state.answerCount = toNonNegInt(paging.totals);
      }
      state.answersLoading = false;
      state.answersLoadError = false;
      updateQuestionMeta();
      renderAnswersMore();
      return true;
    } catch (e) {
      if (seq !== state.loadSeq) return false;
      state.answersLoading = false;
      state.answersAutoPaused = true;
      state.answersLoadError = true;
      renderAnswersMore();
      return false;
    }
  }

  // ---------------------------------------------------------------------------
  // 顶栏、深色模式、提示
  // ---------------------------------------------------------------------------

  function isDark() {
    return !!(document.documentElement && document.documentElement.classList.contains('zhlite-dark'));
  }

  function renderDarkButton() {
    const btn = document.getElementById('zhlite-dark-btn');
    if (!btn) return;
    const dark = isDark();
    const sig = dark ? 'dark' : 'light';
    if (btn.dataset.sig === sig) return;
    btn.dataset.sig = sig;
    btn.innerHTML = dark ? ICON_SUN : ICON_MOON;
    const label = dark ? '切换到浅色模式' : '切换到深色模式';
    btn.title = label;
    btn.setAttribute('aria-label', label);
  }

  function setDark(value, persist) {
    const on = !!value;
    if (document.documentElement) document.documentElement.classList.toggle('zhlite-dark', on);
    if (persist !== false) {
      try { localStorage.setItem(DARK_KEY, on ? '1' : '0'); } catch (e) { /* ignore */ }
    }
    renderDarkButton();
    return on;
  }

  function toggleDark() {
    return setDark(!isDark());
  }

  function updateTopbarState() {
    const filterWrap = document.getElementById('zhlite-filter-wrap');
    const backBtn = document.getElementById('zhlite-back-hot');
    const tabbar = document.getElementById('zhlite-tabbar');
    if (tabbar) tabbar.hidden = state.view !== 'hot';
    if (filterWrap) filterWrap.hidden = !(state.view === 'hot' && state.tab === 'hot');
    if (backBtn) {
      backBtn.hidden = state.view !== 'question';
      backBtn.textContent = '返回' + returnTabLabel();
    }
    const tabs = document.querySelectorAll('#zhlite-tabbar .zhlite-tab');
    for (const btn of tabs) {
      const active = btn.getAttribute('data-tab') === state.tab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    }
    renderAuthSlot();
    renderDarkButton();
  }

  function showToast(message) {
    const toast = document.getElementById('zhlite-toast');
    if (!toast) return;
    toast.textContent = String(message || '');
    toast.classList.add('is-show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('is-show');
      toastTimer = null;
    }, 2400);
  }

  function refreshCurrent() {
    if (state.view === 'question' && state.qid) {
      openQuestion(state.qid, state.targetAid);
    } else {
      const tab = TAB_TITLES[state.tab] ? state.tab : 'hot';
      openHome({ tab, refresh: true });
    }
  }

  // ---------------------------------------------------------------------------
  // 事件委托与快捷键
  // ---------------------------------------------------------------------------

  function handleRootClick(event) {
    const origin = event.target instanceof Element ? event.target : null;
    if (!origin) return;

    const actionEl = origin.closest('[data-action]');
    if (actionEl) {
      const action = actionEl.getAttribute('data-action');
      if (action === 'open-hot') {
        event.preventDefault();
        if (state.view === 'hot' && state.tab === 'hot') {
          const scroller = document.getElementById('zhlite-scroll');
          if (scroller) scroller.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          openHot();
        }
        return;
      }
      if (action === 'go-home') {
        event.preventDefault();
        if (state.view === 'hot') {
          const scroller = document.getElementById('zhlite-scroll');
          if (scroller) scroller.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          openHome({ tab: state.tab });
        }
        return;
      }
      if (action === 'switch-tab') {
        event.preventDefault();
        const tab = actionEl.getAttribute('data-tab');
        if (!TAB_TITLES[tab]) return;
        if (state.view === 'hot' && state.tab === tab) {
          const scroller = document.getElementById('zhlite-scroll');
          if (scroller) scroller.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          openHome({ tab });
        }
        return;
      }
      if (action === 'retry-tab') {
        event.preventDefault();
        ensureTabLoaded(state.tab, true);
        return;
      }
      if (action === 'load-more-feed') {
        event.preventDefault();
        loadMoreActiveFeed();
        return;
      }
      if (action === 'refresh') {
        event.preventDefault();
        refreshCurrent();
        return;
      }
      if (action === 'login') {
        event.preventDefault();
        openLogin();
        return;
      }
      if (action === 'toggle-dark') {
        event.preventDefault();
        toggleDark();
        return;
      }
      if (action === 'toggle-answer') {
        event.preventDefault();
        toggleAnswer(actionEl);
        return;
      }
      if (action === 'toggle-comments') {
        event.preventDefault();
        const aid = actionEl.getAttribute('data-aid');
        if (aid) toggleComments(aid);
        return;
      }
      if (action === 'comment-order') {
        event.preventDefault();
        const aid = actionEl.getAttribute('data-aid');
        const order = actionEl.getAttribute('data-order');
        if (aid && order) setCommentOrder(aid, order);
        return;
      }
      if (action === 'load-more-comments') {
        event.preventDefault();
        const aid = actionEl.getAttribute('data-aid');
        if (aid) loadComments(aid, false);
        return;
      }
      if (action === 'retry-comments') {
        event.preventDefault();
        const aid = actionEl.getAttribute('data-aid');
        if (aid) retryComments(aid);
        return;
      }
      if (action === 'reply-comment') {
        event.preventDefault();
        const aid = actionEl.getAttribute('data-aid');
        const cid = actionEl.getAttribute('data-cid');
        const name = actionEl.getAttribute('data-name') || '';
        if (aid && cid) startReplyToComment(aid, cid, name);
        return;
      }
      if (action === 'cancel-reply') {
        event.preventDefault();
        const aid = actionEl.getAttribute('data-aid');
        if (aid) cancelReplyToComment(aid);
        return;
      }
      if (action === 'submit-comment') {
        event.preventDefault();
        const aid = actionEl.getAttribute('data-aid');
        if (aid) publishComment(aid);
        return;
      }
      if (action === 'load-more-answers') {
        event.preventDefault();
        loadMoreAnswers(true);
        return;
      }
      if (action === 'clear-filter') {
        event.preventDefault();
        clearHotFilter();
        return;
      }
    }

    const openEl = origin.closest('[data-open-qid]');
    if (openEl) {
      // 正文外链里指向问题的链接：允许 Ctrl / Cmd / Shift / Alt 点击走原生浏览器新标签。
      if (openEl.tagName === 'A' && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0)) return;
      event.preventDefault();
      const qid = openEl.getAttribute('data-open-qid');
      const aid = openEl.getAttribute('data-open-aid') || '';
      if (qid) openQuestion(qid, aid);
      return;
    }

    const openUrlEl = origin.closest('[data-open-url]');
    if (openUrlEl) {
      if (openUrlEl.tagName === 'A' && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0)) return;
      event.preventDefault();
      const url = openUrlEl.getAttribute('data-open-url');
      if (url) {
        const win = window.open(url, '_blank');
        if (win) {
          try { win.opener = null; } catch (e) { /* ignore */ }
        } else {
          showToast('新窗口被拦截，请允许弹出窗口后重试');
        }
      }
    }
  }

  function handleRootInput(event) {
    const el = event.target;
    if (!(el instanceof HTMLTextAreaElement) || !el.classList.contains('zhlite-comment-input')) return;
    const aid = el.getAttribute('data-aid');
    if (!aid) return;
    const st = commentState.get(String(aid));
    if (!st) return;
    st.draft = el.value;
    const box = el.closest('.zhlite-composer');
    if (st.submitError) {
      st.submitError = null;
      const errBox = box && box.querySelector('.zhlite-composer-error');
      if (errBox) errBox.remove();
    }
    const count = box && box.querySelector('.zhlite-composer-count');
    if (count) count.textContent = `${el.value.length}/1000`;
  }

  function handleRootKeydown(event) {
    const origin = event.target instanceof Element ? event.target : null;
    if (!origin) return;
    const inCommentInput = origin.matches('textarea.zhlite-comment-input');
    if (inCommentInput && event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      const aid = origin.getAttribute('data-aid');
      if (aid) publishComment(aid);
      return;
    }
    if (inCommentInput && event.key === 'Escape') {
      const aid = origin.getAttribute('data-aid');
      const st = aid ? commentState.get(String(aid)) : null;
      if (st && st.replyTo) {
        event.preventDefault();
        event.stopPropagation();
        cancelReplyToComment(aid);
      }
      return;
    }
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const target = origin.closest('[data-open-qid], [data-open-url]');
    if (!target) return;
    if (target.matches('a, button')) return;
    event.preventDefault();
    target.click();
  }

  function handleGlobalKeydown(event) {
    if (event.isComposing) return;
    if (event.altKey && !event.ctrlKey && !event.metaKey && (event.code === 'KeyM' || String(event.key || '').toLowerCase() === 'm')) {
      event.preventDefault();
      event.stopPropagation();
      toggleDark();
      return;
    }
    if (event.key === 'Escape') {
      const searchInput = document.getElementById('zhlite-search');
      if (searchInput && event.target === searchInput) {
        event.preventDefault();
        event.stopPropagation();
        if (searchInput.value) searchInput.value = '';
        else searchInput.blur();
        return;
      }
      const filterInput = document.getElementById('zhlite-filter');
      if (state.view === 'hot' && state.tab === 'hot' && filterInput && filterInput.value.trim()) {
        event.preventDefault();
        event.stopPropagation();
        state.hotFilter = '';
        filterInput.value = '';
        state.hotScrollTop = 0;
        state.tabScroll.hot = 0;
        const scroller = document.getElementById('zhlite-scroll');
        if (scroller) scroller.scrollTop = 0;
        renderHotList();
        return;
      }
      if (state.view === 'question') {
        event.preventDefault();
        event.stopPropagation();
        openHome({ tab: state.tab });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 挂载与初始化
  // ---------------------------------------------------------------------------

  function waitForDocumentElement() {
    return new Promise((resolve) => {
      if (document.documentElement) {
        resolve();
        return;
      }
      let done = false;
      const finish = () => {
        if (done || !document.documentElement) return;
        done = true;
        try { observer.disconnect(); } catch (e) { /* ignore */ }
        clearInterval(timer);
        document.removeEventListener('DOMContentLoaded', finish);
        resolve();
      };
      const observer = new MutationObserver(finish);
      try { observer.observe(document, { childList: true, subtree: true }); } catch (e) { /* ignore */ }
      const timer = setInterval(finish, 1);
      document.addEventListener('DOMContentLoaded', finish);
    });
  }

  function waitForBody() {
    return new Promise((resolve) => {
      if (document.body) {
        resolve();
        return;
      }
      const onReady = () => {
        if (document.body) {
          document.removeEventListener('DOMContentLoaded', onReady);
          resolve();
        }
      };
      document.addEventListener('DOMContentLoaded', onReady);
      const timer = setInterval(() => {
        if (document.body) {
          clearInterval(timer);
          document.removeEventListener('DOMContentLoaded', onReady);
          resolve();
        }
      }, 20);
    });
  }

  function mountUI() {
    if (document.getElementById('zhlite-root')) return;
    const root = document.createElement('div');
    root.id = 'zhlite-root';
    root.innerHTML = `<header class="zhlite-topbar">` +
      `<div class="zhlite-topbar-left">` +
      `<button type="button" class="zhlite-brand" data-action="go-home" title="返回列表" aria-label="简阅 阅读，返回列表">${ICON_BOOK}<span class="zhlite-brand-name">简阅</span><span class="zhlite-brand-sub">阅读</span></button>` +
      `<form class="zhlite-search-form" id="zhlite-search-form" role="search" action="${SEARCH_PAGE}" method="get" target="_blank" autocomplete="off">` +
      `${ICON_SEARCH}<input type="hidden" name="type" value="content"><input type="hidden" name="zhlite_native" value="1">` +
      `<input id="zhlite-search" type="search" name="q" autocomplete="off" spellcheck="false" placeholder="搜索问题、回答或文章" aria-label="搜索站内内容" enterkeyhint="search">` +
      `<button type="submit" class="zhlite-search-submit" aria-label="搜索站内内容" title="搜索">搜索</button>` +
      `</form>` +
      `<div class="zhlite-filter-wrap" id="zhlite-filter-wrap" hidden>${ICON_SEARCH}<input id="zhlite-filter" type="text" autocomplete="off" spellcheck="false" placeholder="筛选热榜标题或摘要" aria-label="筛选热榜"></div>` +
      `</div>` +
      `<div class="zhlite-topbar-right">` +
      `<button type="button" class="zhlite-btn zhlite-btn-ghost" id="zhlite-back-hot" data-action="go-home" hidden>返回热榜</button>` +
      `<button type="button" class="zhlite-btn zhlite-btn-ghost" data-action="refresh" title="刷新当前内容">刷新</button>` +
      `<div class="zhlite-auth-slot" id="zhlite-auth-slot" data-sig=""></div>` +
      `<button type="button" class="zhlite-icon-btn" id="zhlite-dark-btn" data-action="toggle-dark" aria-label="切换深色模式" title="切换深色模式"></button>` +
      `</div>` +
      `</header>` +
      `<nav class="zhlite-tabbar" id="zhlite-tabbar" aria-label="首页导航" hidden><div class="zhlite-tabbar-inner" role="tablist">` +
      TAB_ORDER.map((tab) => `<button type="button" class="zhlite-tab${tab === 'hot' ? ' is-active' : ''}" role="tab" data-action="switch-tab" data-tab="${tab}" aria-selected="${tab === 'hot' ? 'true' : 'false'}">${TAB_TITLES[tab]}</button>`).join('') +
      `</div></nav>` +
      `<main id="zhlite-scroll" tabindex="-1"><div id="zhlite-view" class="zhlite-view"></div></main>` +
      `<div id="zhlite-toast" class="zhlite-toast" role="status" aria-live="polite"></div>`;
    document.body.appendChild(root);

    root.addEventListener('click', handleRootClick);
    root.addEventListener('input', handleRootInput);
    root.addEventListener('keydown', handleRootKeydown);
    root.addEventListener('error', (event) => {
      const target = event.target;
      if (target && target.classList && target.classList.contains('zhlite-auth-img')) {
        target.hidden = true;
        const fallback = target.nextElementSibling;
        if (fallback) fallback.hidden = false;
      } else if (target && target.classList && (target.classList.contains('zhlite-column-thumb') || target.classList.contains('zhlite-ring-avatar'))) {
        target.remove();
      }
    }, true);

    const searchForm = document.getElementById('zhlite-search-form');
    if (searchForm) {
      searchForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const input = document.getElementById('zhlite-search');
        openZhihuSearch(input ? input.value : '');
      });
    }

    const filterInput = document.getElementById('zhlite-filter');
    if (filterInput) {
      filterInput.addEventListener('input', () => {
        state.hotFilter = filterInput.value;
        if (state.view === 'hot' && state.tab === 'hot') {
          state.hotScrollTop = 0;
          state.tabScroll.hot = 0;
          const scroller = document.getElementById('zhlite-scroll');
          if (scroller) scroller.scrollTop = 0;
          renderHotList();
        }
      });
    }

    const scroller = document.getElementById('zhlite-scroll');
    if (scroller) scroller.addEventListener('scroll', onScroll, { passive: true });

    updateTopbarState();
  }

  function initAfterMount() {
    window.addEventListener('focus', () => { refreshAuth(false); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') refreshAuth(false);
    });
    setInterval(() => { refreshAuth(false); }, 10000);
  }

  function parseQuestionRoute() {
    try {
      const m = location.pathname.match(/^\/question\/(\d+)(?:\/answer\/(\d+))?/);
      if (!m) return null;
      return { qid: m[1], aid: m[2] || '' };
    } catch (e) {
      return null;
    }
  }

  function getState() {
    const feedInfo = {};
    for (const tab of ['follow', 'recommend', 'column', 'circle']) {
      const st = feedStates[tab];
      feedInfo[tab] = {
        count: st.items.length,
        loading: !!st.loading,
        loaded: !!st.loaded,
        error: st.error || '',
        isEnd: !!st.isEnd,
        hasMore: !!(st.nextUrl && !st.isEnd),
        loadingMore: !!st.loadingMore
      };
    }
    return {
      version: VERSION,
      view: state.view,
      tab: state.tab,
      tabs: TAB_ORDER.slice(),
      qid: state.qid,
      targetAid: state.targetAid,
      hotCount: hotState.items.length,
      hotFilter: state.hotFilter,
      hotLoading: !!hotState.loading,
      hotError: hotState.error || '',
      feeds: feedInfo,
      columnHotCount: columnHotState.items.length,
      circleSquareCount: circleSquareState.items.length,
      question: state.currentQuestion ? {
        qid: state.currentQuestion.qid,
        title: state.currentQuestion.title,
        answerCount: state.currentQuestion.answerCount,
        visitCount: state.currentQuestion.visitCount
      } : null,
      answerCount: state.answerCount,
      answersCount: state.answers.length,
      answersIsEnd: !!state.answersIsEnd,
      answersNextUrl: state.answersNextUrl,
      answersLoading: !!state.answersLoading,
      answersAutoPaused: !!state.answersAutoPaused,
      answersLoadError: !!state.answersLoadError,
      loggedInMode: !!state.loggedInMode,
      answers: state.answers.map((a) => ({
        id: a.id,
        author: a.authorName,
        pinned: !!a.pinned,
        length: a.textLength,
        comments: a.commentCount
      })),
      commentStates: Array.from(commentState.entries()).map(([aid, st]) => ({
        aid,
        expanded: !!st.expanded,
        order: st.order,
        count: st.comments.length,
        totals: st.totals,
        isEnd: !!st.isEnd,
        nextUrl: st.nextUrl,
        needLogin: !!st.needLogin,
        loading: !!st.loading,
        error: st.error || null,
        draft: st.draft || '',
        replyToId: st.replyTo ? st.replyTo.id : '',
        replyToName: st.replyTo ? st.replyTo.name : '',
        submitting: !!st.submitting,
        submitError: st.submitError || null,
        highlightId: st.highlightId || null
      })),
      auth: getAuth(),
      dark: isDark(),
      title: headState.desiredTitle,
      favicon: FAVICON,
      rootMounted: !!document.getElementById('zhlite-root')
    };
  }

  function exposeApi() {
    window.__zhihuLite = {
      version: VERSION,
      openHot,
      openHome,
      openTab: (tab) => openHome({ tab }),
      openQuestion,
      toggleDark,
      setDark: (value) => setDark(value, true),
      isDark,
      isLoggedIn,
      getAuth,
      refreshAuth,
      getState
    };
  }

  // ---------------------------------------------------------------------------
  // 启动
  // ---------------------------------------------------------------------------

  async function boot() {
    // 必须最先执行：原生页放行 / 登录页放行判断（不挂载浮层、不加隔离样式、不改标题图标）。
    if (shouldBypassForNativeParam()) return;
    if (shouldBypassForLoginPage()) return;
    if (document.getElementById('zhlite-root')) return;

    // document-start 时浏览器可能还没有 <html>，先等待根节点再触碰 DOM。
    await waitForDocumentElement();
    if (document.getElementById('zhlite-root')) return;

    // 注入 CSS 前恢复深色 class。
    restoreDarkClass();
    injectStyles();
    if (document.documentElement) document.documentElement.classList.add('zhlite-active');

    window.addEventListener('keydown', handleGlobalKeydown, true);
    startHeadGuard();

    await waitForBody();
    if (document.getElementById('zhlite-root')) return;

    mountUI();
    ensureStyleInHead();
    startHeadGuard();
    const homeTab = parseHomeTabFromRoute();
    headState.desiredTitle = tabTitle(homeTab);
    enforceHead();

    initAfterMount();
    exposeApi();

    // 挂载后立即检测，再决定首屏视图。
    refreshAuth(true);
    ensureHotLoaded();

    const route = parseQuestionRoute();
    if (route) openQuestion(route.qid, route.aid);
    else openHome({ tab: homeTab });
  }

  boot();
})();