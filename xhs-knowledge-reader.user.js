// ==UserScript==
// @name         知识库检索 · 小红书伪装
// @namespace    https://github.com/xhs-stealth/knowledge-reader
// @version      1.0.6
// @description  将小红书网页版伪装为朴素、浅色优先、支持深色模式的在线知识库 / 文档检索与批注阅读器。保留搜索、频道切换、无限加载、笔记阅读、评论与回复能力。
// @author       xhs-stealth
// @match        https://www.xiaohongshu.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

/*
 * 知识库检索 · 小红书伪装  (version 1.0.6)
 *
 * 快捷键：
 *   Alt + X   切换「图一 / 图二」（显示 / 收起阅读器左图）
 *   Alt + M   切换浅色 / 深色模式
 *   Esc       阅读器内：第一次退出批注回复/编辑态（触发原生「取消」），第二次关闭阅读弹窗
 *
 * 控制台 API：
 *   window.__xhsStealth.version
 *   window.__xhsStealth.toggle()        切换整体伪装开关（也可传 true / false）
 *   window.__xhsStealth.toggleDark()    切换深浅色
 *   window.__xhsStealth.setDark(on)     设置深浅色
 *   window.__xhsStealth.isDark()        查询当前是否深色
 *   window.__xhsStealth.toggleMedia()   切换左图显示 / 收起
 *   window.__xhsStealth.loadMore()      手动触发首页加载更多
 *
 * 说明：
 *   1. 纯原生 JavaScript + CSS，无任何外部依赖。
 *   2. 所有评论输入、回复、发送、取消均复用小红书原生 DOM（#content-textarea、.reply、
 *      .btn.submit、.btn.cancel），本脚本不创建、不调用任何评论发送接口。
 *   3. 脚本逻辑幂等：防抖 MutationObserver 驱动 sweep() 反复修补 SPA 新节点，事件监听器
 *      全局只绑定一次。
 */

(function () {
  'use strict';

  var VERSION = '1.0.6';
  var INIT_KEY = '__xhsStealthInit__';
  var API_KEY = '__xhsStealth';

  // 防重复注入：如果同一个页面里已经初始化过，直接复用现有实例。
  if (window[INIT_KEY]) {
    return;
  }
  window[INIT_KEY] = VERSION;

  // ---------------------------------------------------------------------------
  // 常量与基础状态
  // ---------------------------------------------------------------------------

  var STYLE_ID = 'xhs-stealth-style';
  var FAVICON_ID = 'xhs-stealth-favicon';
  var BRAND_ID = 'xhs-stealth-brand';
  var MORE_ID = 'xhs-stealth-home-more';
  var SEARCH_LIST_ID = 'xhs-stealth-search-list';
  var BAR_ID = 'xhs-stealth-home-bar';
  var HISTORY_PANEL_ID = 'xhs-stealth-history-panel';
  var DARK_BTN_ID = 'xhs-stealth-dark-btn';
  var CLOSE_BTN_ID = 'xhs-stealth-close';

  var DARK_STORAGE_KEY = 'xhs-stealth-dark';
  var HISTORY_STORAGE_KEY = 'xhs-stealth-search-history';
  var HISTORY_CLEARED_KEY = 'xhs-stealth-search-history-cleared';
  var DEFAULT_HISTORY = ['Java 并发编程', 'MySQL 索引优化', 'Spring Boot 自动配置', '分布式事务'];
  var GUESS_SEARCHES = ['Java 面试题', 'Redis 缓存设计', '系统架构设计', '前端性能优化', '数据库调优'];

  var SEARCH_PLACEHOLDER = '搜索知识库…';
  var COMMENT_PLACEHOLDER = '添加批注…';
  var UNTITLED_DOC = '未命名文档';
  var HOME_TITLE = '知识库 - 文档中心';

  // 书本 favicon（内联 SVG data URI）
  var FAVICON_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
    '<rect x="3" y="3" width="58" height="58" rx="12" fill="#ffffff" stroke="#d0d7de" stroke-width="2"/>' +
    '<path d="M32 19c-5-3.5-11-4.6-18-4.2v30c7-.4 13 .7 18 4.2 5-3.5 11-4.6 18-4.2v-30c-7-.4-13 .7-18 4.2z" fill="none" stroke="#0969da" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/>' +
    '<path d="M32 19v30M14 24.2c5 .1 9 .9 13 2.6M14 31.2c5 .1 9 .9 13 2.6M50 24.2c-5 .1-9 .9-13 2.6M50 31.2c-5 .1-9 .9-13 2.6" fill="none" stroke="#0969da" stroke-width="2.4" stroke-linecap="round"/>' +
    '</svg>';
  var FAVICON_HREF = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(FAVICON_SVG);

  var DOC_ICON_SVG =
    '<svg class="xhs-stealth-brand-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M6 3.5h7.5L18 8v12.5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-16a1 1 0 0 1 1-1Z"/>' +
    '<path d="M13.5 3.5V8H18M8.5 12.2h6.5M8.5 15.7h6.5"/>' +
    '</svg>';

  var MOON_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M20.5 14.2A8.6 8.6 0 0 1 9.8 3.5a8.7 8.7 0 1 0 10.7 10.7Z"/>' +
    '</svg>';

  var SUN_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<circle cx="12" cy="12" r="4"/>' +
    '<path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/>' +
    '</svg>';

  var state = {
    enabled: true,
    dark: false,
    darkIconState: null,
    sweeping: false,
    dirty: false,
    sweepTimer: null,
    booted: false,
    listenersBound: false,
    observer: null,
    titleObserver: null,
    titleEl: null,
    titleWriting: false,
    originalTitle: '',
    originalIcons: null,
    // 搜索
    searchFocused: false,
    searchBox: null,
    searchInput: null,
    focusOutTimer: null,
    historyPanelKey: '',
    // 首页
    homeSeen: new Set(),
    homeMoreIds: new Set(),
    homeLoading: false,
    homeError: '',
    homeCategory: '',
    homeEpoch: 0,
    homeFirstId: '',
    homeCustomActive: false,
    lastNativeIds: new Set(),
    lastExplore: true,
    // 搜索页（自建静态列表，避免原生虚拟列表回收节点导致滚动条跳动）
    searchKey: '',
    searchFirstId: '',
    searchSeen: new Set(),
    searchLoading: false,
    searchActive: false,
    searchEpoch: 0,
    searchLastLoadAt: 0,
    searchSyncRaf: 0,
    lastRecordedSearchUrl: '',
    // 阅读器
    noteKey: '',
    mediaCollapsed: false,
    mediaManual: false,
    mediaTargetWidth: 636,
    noteScrollRaf: 0,
    // 批注
    reply: null,
    replyKey: '',
    suppressIdle: false,
    // 其它
    posRaf: 0
  };

  // ---------------------------------------------------------------------------
  // 样式：浅色（GitHub 简洁风）+ 深色（GitHub Dark）
  // ---------------------------------------------------------------------------

  var CSS = `
/* ===================== 基础与浅色主题 ===================== */
html, body {
  background: #ffffff !important;
  color: #1f2328 !important;
}
html { color-scheme: light; scroll-padding-top: 76px !important; }
body, #app, .layout, .layout.limit, #mfContainer {
  background: #ffffff !important;
  color: #1f2328 !important;
}
body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif !important;
  -webkit-font-smoothing: antialiased;
}
::selection { background: rgba(9, 105, 218, .16) !important; }
.xhs-stealth-hidden { display: none !important; }
.xhs-stealth-dup { display: none !important; }

/* 滚动条 */
* { scrollbar-width: thin; scrollbar-color: #d0d7de transparent; }
*::-webkit-scrollbar { width: 8px; height: 8px; }
*::-webkit-scrollbar-track { background: transparent; }
*::-webkit-scrollbar-thumb { background: #d0d7de; border-radius: 8px; border: 2px solid transparent; background-clip: padding-box; }
*::-webkit-scrollbar-thumb:hover { background: #afb8c1; background-clip: padding-box; }

/* 隐藏原生品牌、侧边栏、AI 入口、多余导航、社交元素 */
.side-bar,
.sidebar,
.left-side-bar,
.side-bar-container,
.channel-list,
#link-guide,
.header-logo,
.header-container .logo,
.header-dual .logo,
.ai-header-container .logo,
.ai-header-container .header-logo,
.ai-header-container .brand,
.ai-header-container .brand-logo,
header.mask-paper > .right,
.header-container > .right,
.header-dual .right,
.ai-header-container .right,
.ai-header-container .header-right,
.ai-header-container .menu,
.header-container .menu-icon-dropdown-nav,
.header-container .dropdown-nav,
.reds-button-new.channel-btn,
header.mask-paper > button.reds-button-new,
.ai-entry,
.ai-sidebar,
.ai-chat-entry,
.ai-assistant,
.ai-float-btn,
.ai-panel,
.ai-skill-entry,
.ai-skill-capsule,
[class*="ai-entry"],
[class*="ai-assistant"],
[class*="ai-float"],
[class*="ai-panel"]:not(.ai-dropdown-panel),
[class*="ai-skill"],
[class*="ai-guide"],
.note-item .follow-button,
#noteContainer .follow-button,
#noteContainer .note-detail-follow-btn,
#noteContainer .comment-menu,
#noteContainer .delete-dropdown,
#noteContainer .notedetail-menu,
#noteContainer .tips-el,
#noteContainer .close-circle,
.close-circle,
.note-item .play-icon,
.note-item .video-icon,
.note-item .like-lottie,
.note-item .like-icon,
#noteContainer .author-container,
#exploreFeeds .floating-btn-sets,
#exploreFeeds .reload,
#exploreFeeds #image-note-filter-el,
.feeds-loading,
#feeds-replace-loading,
#ssr-skeleton {
  display: none !important;
}

/* ===================== 顶栏 ===================== */
.header-container,
.header-dual,
.ai-header-container,
header.mask-paper {
  position: fixed !important;
  top: 0 !important;
  left: 0 !important;
  right: 0 !important;
  height: 72px !important;
  min-height: 72px !important;
  max-height: 72px !important;
  margin: 0 !important;
  background: #ffffff !important;
  border-bottom: 1px solid #e5e7eb !important;
  box-shadow: none !important;
  z-index: 900 !important;
  transform: none !important;
  filter: none !important;
  -webkit-backdrop-filter: none !important;
  backdrop-filter: none !important;
  box-sizing: border-box !important;
}
.header-container { pointer-events: none !important; }
.header-container > * { pointer-events: auto !important; }
.header-dual,
.ai-header-container,
header.mask-paper {
  display: flex !important;
  align-items: center !important;
}

/* 文档风品牌块 */
.xhs-stealth-brand {
  position: absolute !important;
  left: max(22px, calc((100vw - 1180px) / 2)) !important;
  top: 50% !important;
  transform: translateY(-50%) !important;
  display: inline-flex !important;
  align-items: center !important;
  gap: 8px !important;
  height: 36px !important;
  padding: 0 6px !important;
  margin: 0 !important;
  color: #1f2328 !important;
  text-decoration: none !important;
  background: transparent !important;
  border: 0 !important;
  z-index: 1301 !important;
  cursor: pointer !important;
  user-select: none !important;
  white-space: nowrap !important;
}
.xhs-stealth-brand:hover { color: #0550ae !important; }
.xhs-stealth-brand .xhs-stealth-brand-icon {
  width: 24px !important;
  height: 24px !important;
  flex: 0 0 24px !important;
  color: #0969da !important;
  display: block !important;
}
.xhs-stealth-brand .xhs-stealth-brand-name {
  font-size: 16px !important;
  font-weight: 700 !important;
  letter-spacing: .02em !important;
  color: #1f2328 !important;
  line-height: 1 !important;
  -webkit-text-fill-color: #1f2328 !important;
}
.xhs-stealth-brand .xhs-stealth-brand-sub {
  font-size: 11px !important;
  font-weight: 500 !important;
  letter-spacing: .04em !important;
  color: #656d76 !important;
  line-height: 1 !important;
  margin-left: 1px !important;
  -webkit-text-fill-color: #656d76 !important;
}
.xhs-stealth-brand:hover .xhs-stealth-brand-name { color: #0550ae !important; -webkit-text-fill-color: #0550ae !important; }

/* 搜索框（兼容 header.mask-paper 与 .header-dual / .ai-header-container） */
header.mask-paper .input-box,
.header-dual .input-box,
.ai-header-container .input-box,
.header-container .input-box {
  position: absolute !important;
  left: 50% !important;
  top: 16px !important;
  transform: translateX(-50%) !important;
  width: min(560px, calc(100vw - 300px)) !important;
  max-width: 560px !important;
  height: 40px !important;
  min-height: 40px !important;
  margin: 0 !important;
  padding: 0 42px 0 14px !important;
  box-sizing: border-box !important;
  display: flex !important;
  align-items: center !important;
  background: #f6f8fa !important;
  border: 1px solid #d0d7de !important;
  border-radius: 8px !important;
  box-shadow: none !important;
  overflow: visible !important;
  z-index: 1300 !important;
  transition: background-color .15s ease, border-color .15s ease, box-shadow .15s ease !important;
}
.ai-header-container .input-box {
  justify-content: center !important;
  padding: 0 56px !important;
}
.ai-header-container .input-box > div,
.ai-header-container .input-box .input-content,
.ai-header-container .input-box .search-input-wrapper,
.ai-header-container .input-box .input-row {
  justify-content: center !important;
}
header.mask-paper .input-box:focus-within,
.header-dual .input-box:focus-within,
.ai-header-container .input-box:focus-within,
.header-container .input-box:focus-within {
  background: #ffffff !important;
  border-color: #0969da !important;
  box-shadow: 0 0 0 3px rgba(9, 105, 218, .10) !important;
}
header.mask-paper #search-input,
header.mask-paper .search-input,
.input-box #search-input.search-input {
  flex: 1 1 auto !important;
  width: 100% !important;
  height: 100% !important;
  min-width: 0 !important;
  padding: 0 !important;
  margin: 0 !important;
  border: 0 !important;
  outline: none !important;
  background: transparent !important;
  box-shadow: none !important;
  color: #1f2328 !important;
  font-size: 14px !important;
  line-height: 38px !important;
  caret-color: #0969da !important;
  text-align: left !important;
}
input#search-input.search-input::placeholder,
header.mask-paper .search-input::placeholder,
header.mask-paper .input-box input::placeholder,
.header-dual .input-box input::placeholder,
.ai-header-container .input-box input::placeholder,
.ai-header-container .input-box textarea::placeholder {
  color: #656d76 !important;
  opacity: 1 !important;
  -webkit-text-fill-color: #656d76 !important;
  font-size: 14px !important;
}
input#search-input.search-input:placeholder-shown,
header.mask-paper .search-input:placeholder-shown,
header.mask-paper .input-box input:placeholder-shown,
.header-dual .input-box input:placeholder-shown {
  text-align: center !important;
}
.ai-header-container .input-box textarea,
.ai-header-container .input-box input,
.header-dual .input-box textarea,
.header-dual .input-box input {
  flex: 1 1 auto !important;
  width: 100% !important;
  min-width: 0 !important;
  height: 38px !important;
  padding: 0 !important;
  margin: 0 !important;
  border: 0 !important;
  outline: none !important;
  background: transparent !important;
  box-shadow: none !important;
  color: #1f2328 !important;
  font-size: 14px !important;
  line-height: 38px !important;
  caret-color: #0969da !important;
  text-align: center !important;
  resize: none !important;
  overflow: hidden !important;
}
.ai-header-container .input-box textarea:placeholder-shown,
.header-dual .input-box textarea:placeholder-shown {
  text-align: center !important;
}
header.mask-paper .input-box .input-button,
header.mask-paper .input-box .search-icon,
.header-dual .input-box .input-button,
.header-dual .input-box .search-icon,
.ai-header-container .input-box .input-button,
.ai-header-container .input-box .search-icon {
  position: absolute !important;
  right: 7px !important;
  top: 50% !important;
  transform: translateY(-50%) !important;
  width: 28px !important;
  height: 28px !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  margin: 0 !important;
  padding: 0 !important;
  background: transparent !important;
  border: 0 !important;
  border-radius: 6px !important;
  cursor: pointer !important;
  z-index: 2 !important;
}
header.mask-paper .input-box .input-button:hover,
.ai-header-container .input-box .input-button:hover { background: #eaeef2 !important; }
header.mask-paper .input-box .search-icon img,
header.mask-paper .input-box .standard-search-icon {
  width: 17px !important;
  height: 17px !important;
  opacity: .55 !important;
  filter: grayscale(1) brightness(.35) !important;
  display: block !important;
}
.ai-header-container .input-box .search-icon svg,
.header-dual .input-box .search-icon svg { color: #656d76 !important; width: 18px !important; height: 18px !important; }

/* 深色模式按钮 */
.xhs-stealth-dark-btn {
  position: fixed !important;
  width: 36px !important;
  height: 36px !important;
  margin: 0 !important;
  padding: 0 !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  border: 1px solid #d0d7de !important;
  border-radius: 8px !important;
  background: #ffffff !important;
  color: #656d76 !important;
  cursor: pointer !important;
  box-shadow: none !important;
  box-sizing: border-box !important;
  z-index: 950 !important;
  transition: background-color .12s ease, border-color .12s ease, color .12s ease !important;
}
.xhs-stealth-dark-btn:hover { background: #f6f8fa !important; border-color: #0969da !important; color: #0550ae !important; }
.xhs-stealth-dark-btn svg { width: 18px !important; height: 18px !important; display: block !important; pointer-events: none !important; }

/* ===================== 页面内容区与频道 tabs ===================== */
.main-content,
.main-content.with-side-bar,
.with-side-bar.main-content,
.main-container {
  margin-left: 0 !important;
  padding-left: 0 !important;
  background: #ffffff !important;
}
.feeds-page,
#mfContainer.feeds-page {
  padding-top: 72px !important;
  padding-bottom: 48px !important;
  margin-left: 0 !important;
  margin-right: 0 !important;
  width: 100% !important;
  max-width: none !important;
  box-sizing: border-box !important;
  overflow: visible !important;
  padding-left: max(24px, calc((100vw - 1180px) / 2)) !important;
  padding-right: max(24px, calc((100vw - 1180px) / 2)) !important;
  scroll-padding-top: 76px !important;
  background: #ffffff !important;
}
.channel-container,
#channel-container.channel-container,
#channel-container.scroll-container {
  position: relative !important;
  top: auto !important;
  left: auto !important;
  right: auto !important;
  height: 48px !important;
  min-height: 48px !important;
  margin: 0 0 10px !important;
  padding: 8px 0 6px !important;
  background: transparent !important;
  border: 0 !important;
  box-shadow: none !important;
  overflow-x: auto !important;
  overflow-y: hidden !important;
  z-index: 4 !important;
  scrollbar-width: none !important;
  box-sizing: border-box !important;
}
.channel-container::-webkit-scrollbar { display: none !important; }
#channel-container .content-container {
  display: flex !important;
  align-items: center !important;
  gap: 4px !important;
  width: max-content !important;
  min-width: 100% !important;
  padding: 0 !important;
  margin: 0 !important;
  white-space: nowrap !important;
}
#channel-container .channel {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  height: 32px !important;
  line-height: 30px !important;
  padding: 0 14px !important;
  margin: 0 !important;
  box-sizing: border-box !important;
  border-radius: 6px !important;
  border: 1px solid transparent !important;
  background: transparent !important;
  color: #656d76 !important;
  font-size: 13px !important;
  font-weight: 500 !important;
  cursor: pointer !important;
  white-space: nowrap !important;
  transition: background-color .12s ease, color .12s ease, border-color .12s ease !important;
}
#channel-container .channel.channel--mobile-only,
#channel-container .channel[aria-hidden="true"] { display: none !important; }
#channel-container .channel:hover { background: #f6f8fa !important; color: #1f2328 !important; }
#channel-container .channel.active {
  background: #eaf2fe !important;
  border-color: #dce9fd !important;
  color: #0550ae !important;
  font-weight: 600 !important;
}
#app .channel-list { display: none !important; }

/* ===================== 首页文档列表 ===================== */
#exploreFeeds.feeds-container,
#xhs-stealth-home-more {
  position: static !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 8px !important;
  width: 100% !important;
  max-width: 100% !important;
  height: auto !important;
  min-height: 0 !important;
  max-height: none !important;
  margin: 0 !important;
  padding: 0 !important;
  column-count: 1 !important;
  column-width: auto !important;
  box-sizing: border-box !important;
}
#xhs-stealth-home-more {
  max-width: 1180px !important;
  margin: 8px auto 0 !important;
  padding: 0 !important;
}
#xhs-stealth-home-more:empty { display: none !important; }
/* 首页使用自建静态文档列表时，隐藏原生虚拟瀑布流，避免其回收节点造成页面高度塌缩与滚动条跳动 */
html.xhs-stealth-home-custom #exploreFeeds { display: none !important; }

section.note-item.xhs-stealth-doc,
section.note-item {
  position: relative !important;
  top: auto !important;
  left: auto !important;
  right: auto !important;
  bottom: auto !important;
  display: block !important;
  width: 100% !important;
  max-width: none !important;
  height: auto !important;
  min-height: 0 !important;
  margin: 0 !important;
  padding: 0 !important;
  transform: none !important;
  break-inside: avoid !important;
  box-sizing: border-box !important;
  background: #ffffff !important;
  border: 1px solid #e5e7eb !important;
  border-radius: 8px !important;
  box-shadow: none !important;
  overflow: hidden !important;
  transition: background-color .12s ease, border-color .12s ease !important;
}
section.note-item:hover,
section.note-item.xhs-stealth-doc:hover {
  background: #f6f8fa !important;
  border-color: #d0d7de !important;
}
section.note-item > div,
section.note-item > .xhs-stealth-doc-inner {
  position: relative !important;
  display: flex !important;
  align-items: center !important;
  width: 100% !important;
  min-height: 76px !important;
  height: auto !important;
  padding: 12px 108px 12px 18px !important;
  margin: 0 !important;
  box-sizing: border-box !important;
  background: transparent !important;
}
section.note-item .footer {
  display: flex !important;
  flex-direction: column !important;
  align-items: flex-start !important;
  justify-content: center !important;
  gap: 7px !important;
  width: 100% !important;
  min-width: 0 !important;
  height: auto !important;
  margin: 0 !important;
  padding: 0 !important;
  background: transparent !important;
  position: static !important;
}
section.note-item a.title,
section.note-item .title {
  order: 1 !important;
  display: block !important;
  width: 100% !important;
  max-width: 100% !important;
  margin: 0 !important;
  padding: 0 !important;
  color: #1f2328 !important;
  font-size: 15px !important;
  font-weight: 600 !important;
  line-height: 22px !important;
  text-decoration: none !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  background: transparent !important;
  -webkit-text-fill-color: #1f2328 !important;
}
section.note-item .title span { color: inherit !important; font-size: inherit !important; font-weight: inherit !important; }
section.note-item a.title:hover { color: #0550ae !important; -webkit-text-fill-color: #0550ae !important; }
section.note-item .title img,
section.note-item .title svg,
.xhs-stealth-doc-title img {
  display: none !important;
}
section.note-item a.title[data-xhs-empty="1"],
section.note-item .title[data-xhs-empty="1"] {
  color: #656d76 !important;
  font-weight: 500 !important;
  -webkit-text-fill-color: #656d76 !important;
}
section.note-item a.title[data-xhs-empty="1"]::before,
section.note-item .title[data-xhs-empty="1"]::before {
  content: "未命名文档";
}
section.note-item .author-wrapper {
  order: 2 !important;
  display: flex !important;
  align-items: center !important;
  justify-content: flex-start !important;
  gap: 6px !important;
  width: 100% !important;
  min-width: 0 !important;
  margin: 0 !important;
  padding: 0 !important;
  font-size: 12px !important;
  line-height: 18px !important;
  color: #656d76 !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  background: transparent !important;
  border: 0 !important;
}
section.note-item .author-wrapper .avatar-container,
section.note-item .author-wrapper .author-avatar,
section.note-item .author-wrapper img {
  display: none !important;
}
section.note-item .author-wrapper .author {
  display: inline-flex !important;
  align-items: center !important;
  gap: 0 !important;
  max-width: 58% !important;
  margin: 0 !important;
  padding: 0 !important;
  color: #656d76 !important;
  font-size: 12px !important;
  font-weight: 400 !important;
  line-height: 18px !important;
  text-decoration: none !important;
  background: transparent !important;
  border: 0 !important;
  border-radius: 0 !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  white-space: nowrap !important;
}
section.note-item .author-wrapper .author .name,
section.note-item .author-wrapper .name {
  display: inline !important;
  max-width: 100% !important;
  padding: 0 !important;
  margin: 0 !important;
  background: transparent !important;
  border: 0 !important;
  border-radius: 0 !important;
  color: #656d76 !important;
  font-size: 12px !important;
  font-weight: 400 !important;
  line-height: 18px !important;
  opacity: 1 !important;
  -webkit-text-fill-color: #656d76 !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
}
section.note-item .author-wrapper .like-wrapper {
  display: inline-flex !important;
  align-items: center !important;
  gap: 2px !important;
  flex: none !important;
  margin: 0 !important;
  padding: 0 !important;
  background: transparent !important;
  border: 0 !important;
  color: #656d76 !important;
  font-size: 12px !important;
  line-height: 18px !important;
  pointer-events: none !important;
}
section.note-item .author-wrapper .like-wrapper::before {
  content: "·";
  color: #8c959f !important;
  margin-right: 2px !important;
}
section.note-item .author-wrapper .like-wrapper .count {
  display: inline !important;
  margin: 0 !important;
  padding: 0 !important;
  color: #656d76 !important;
  font-size: 12px !important;
  line-height: 18px !important;
  opacity: 1 !important;
  -webkit-text-fill-color: #656d76 !important;
}
section.note-item .author-wrapper .like-wrapper .count::before { content: "引用 "; }
section.note-item a.cover,
section.note-item .cover {
  position: absolute !important;
  right: 16px !important;
  top: 50% !important;
  left: auto !important;
  bottom: auto !important;
  transform: translateY(-50%) !important;
  width: 80px !important;
  height: 56px !important;
  min-width: 80px !important;
  min-height: 56px !important;
  max-width: 80px !important;
  max-height: 56px !important;
  margin: 0 !important;
  padding: 0 !important;
  display: block !important;
  box-sizing: border-box !important;
  border: 1px solid #d0d7de !important;
  border-radius: 6px !important;
  overflow: hidden !important;
  background: #f6f8fa !important;
  box-shadow: none !important;
}
section.note-item a.cover img,
section.note-item .cover img {
  width: 100% !important;
  height: 100% !important;
  max-width: none !important;
  max-height: none !important;
  object-fit: cover !important;
  display: block !important;
  border-radius: 5px !important;
  opacity: 1 !important;
  margin: 0 !important;
  padding: 0 !important;
}
section.note-item a.cover::after,
section.note-item .cover::after,
section.note-item .cover .mask,
section.note-item .cover .play-icon,
section.note-item .cover .video-icon {
  display: none !important;
  content: none !important;
}
.xhs-stealth-thumb-fallback {
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  width: 100% !important;
  height: 100% !important;
  color: #656d76 !important;
  font-size: 11px !important;
  letter-spacing: .08em !important;
  font-weight: 600 !important;
  background: #f6f8fa !important;
}

/* 首页加载更多条 */
.xhs-stealth-home-bar {
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 14px !important;
  width: 100% !important;
  max-width: 1180px !important;
  margin: 4px auto 0 !important;
  padding: 18px 0 34px !important;
  box-sizing: border-box !important;
  background: transparent !important;
  color: #656d76 !important;
  font-size: 12.5px !important;
  line-height: 20px !important;
}
.xhs-stealth-home-count { color: #656d76 !important; -webkit-text-fill-color: #656d76 !important; }
.xhs-stealth-load-more {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  height: 32px !important;
  padding: 0 16px !important;
  margin: 0 !important;
  box-sizing: border-box !important;
  border: 1px solid #d0d7de !important;
  border-radius: 6px !important;
  background: #ffffff !important;
  color: #1f2328 !important;
  font-family: inherit !important;
  font-size: 12.5px !important;
  font-weight: 500 !important;
  line-height: 30px !important;
  cursor: pointer !important;
  white-space: nowrap !important;
  transition: background-color .12s ease, border-color .12s ease, color .12s ease !important;
}
.xhs-stealth-load-more:hover:not(:disabled) {
  background: #f6f8fa !important;
  border-color: #0969da !important;
  color: #0550ae !important;
}
.xhs-stealth-load-more:disabled { opacity: .65 !important; cursor: wait !important; }

/* ===================== 搜索下拉面板 / 历史记录 chips / 联想 ===================== */
.ai-dropdown-panel,
.sug-container-wrapper,
#xhs-stealth-history-panel {
  position: fixed !important;
  z-index: 2000 !important;
  box-sizing: border-box !important;
  background: #ffffff !important;
  border: 1px solid #d0d7de !important;
  border-radius: 8px !important;
  box-shadow: 0 8px 24px rgba(31, 35, 40, .12), 0 1px 3px rgba(31, 35, 40, .06) !important;
  color: #1f2328 !important;
  overflow-y: auto !important;
  overflow-x: hidden !important;
  padding: 8px !important;
  margin: 0 !important;
}
#xhs-stealth-history-panel { display: none !important; padding: 12px !important; }
#xhs-stealth-history-panel.is-open { display: block !important; }
.ai-dropdown-panel .sug-container,
.sug-container-wrapper .sug-container,
.sug-container-wrapper .sug-box {
  width: 100% !important;
  max-width: 100% !important;
  padding: 0 !important;
  margin: 0 !important;
  background: transparent !important;
  border: 0 !important;
  border-radius: 0 !important;
  box-shadow: none !important;
  box-sizing: border-box !important;
}
.sug-box > .header,
.sug-box .header,
.ai-dropdown-panel .header {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  padding: 6px 8px 5px !important;
  margin: 0 !important;
  background: transparent !important;
  color: #656d76 !important;
  font-size: 12px !important;
  font-weight: 600 !important;
  line-height: 18px !important;
}
.sug-box > .header *,
.sug-box .header *,
.ai-dropdown-panel .header * {
  color: #656d76 !important;
  -webkit-text-fill-color: #656d76 !important;
  opacity: 1 !important;
  font-size: 12px !important;
}
.sug-item {
  display: flex !important;
  align-items: center !important;
  width: 100% !important;
  min-height: 38px !important;
  padding: 8px 10px !important;
  margin: 0 !important;
  box-sizing: border-box !important;
  background: transparent !important;
  border: 0 !important;
  border-radius: 6px !important;
  cursor: pointer !important;
  color: #1f2328 !important;
  font-size: 14px !important;
  line-height: 22px !important;
  text-align: left !important;
  transition: background-color .1s ease !important;
}
.sug-item:hover,
.sug-item.active { background: #f6f8fa !important; }
.sug-item > div { width: 100% !important; min-width: 0 !important; }
.sug-text,
.sug-text-wrapper,
.sug-item span,
.sug-item div,
.sug-box .sug-text-wrapper span {
  color: #1f2328 !important;
  -webkit-text-fill-color: #1f2328 !important;
  opacity: 1 !important;
  font-size: 14px !important;
  line-height: 22px !important;
}
.sug-item .highlight,
.sug-text-wrapper .highlight,
.sug-box .highlight,
.sug-box .sug-text-wrapper span.highlight,
.ai-dropdown-panel .highlight,
[class*="sug"] .highlight {
  color: #0969da !important;
  -webkit-text-fill-color: #0969da !important;
  font-weight: 600 !important;
  opacity: 1 !important;
}
.sug-item .sug-text-wrapper span:not(.highlight) { color: #1f2328 !important; -webkit-text-fill-color: #1f2328 !important; }

.xhs-stealth-panel-head {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  margin: 4px 2px 8px !important;
  color: #656d76 !important;
  font-size: 12px !important;
  font-weight: 600 !important;
  line-height: 18px !important;
  -webkit-text-fill-color: #656d76 !important;
}
.xhs-stealth-clear-history {
  border: 0 !important;
  background: transparent !important;
  color: #0969da !important;
  font-family: inherit !important;
  font-size: 12px !important;
  line-height: 18px !important;
  padding: 0 2px !important;
  margin: 0 !important;
  cursor: pointer !important;
}
.xhs-stealth-chips {
  display: flex !important;
  flex-wrap: wrap !important;
  gap: 8px !important;
  margin: 0 0 12px !important;
  padding: 0 !important;
}
.xhs-stealth-chips:last-child { margin-bottom: 2px !important; }
.xhs-history-chip,
.xhs-guess-chip {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  max-width: 100% !important;
  height: 28px !important;
  padding: 0 11px !important;
  margin: 0 !important;
  box-sizing: border-box !important;
  border: 1px solid #e5e7eb !important;
  border-radius: 999px !important;
  background: #f6f8fa !important;
  color: #1f2328 !important;
  font-family: inherit !important;
  font-size: 12px !important;
  font-weight: 400 !important;
  line-height: 26px !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  cursor: pointer !important;
  transition: background-color .12s ease, color .12s ease, border-color .12s ease !important;
  -webkit-text-fill-color: #1f2328 !important;
}
.xhs-history-chip:hover,
.xhs-guess-chip:hover {
  background: #eaf2fe !important;
  border-color: #c9defc !important;
  color: #0550ae !important;
  -webkit-text-fill-color: #0550ae !important;
}
.xhs-stealth-empty-history {
  padding: 2px 2px 8px !important;
  color: #8c959f !important;
  font-size: 12px !important;
  line-height: 18px !important;
}

/* ===================== 笔记详情阅读器 ===================== */
.note-detail-mask {
  position: fixed !important;
  inset: 0 !important;
  z-index: 1000 !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  padding: 24px !important;
  box-sizing: border-box !important;
  background: rgba(31, 35, 40, .34) !important;
  overflow: hidden !important;
}
#noteContainer.note-container {
  position: relative !important;
  left: auto !important;
  top: auto !important;
  right: auto !important;
  bottom: auto !important;
  transform: none !important;
  display: block !important;
  flex: none !important;
  width: min(1160px, calc(100vw - 48px)) !important;
  max-width: 1160px !important;
  height: min(840px, calc(100vh - 48px)) !important;
  max-height: calc(100vh - 48px) !important;
  min-height: 420px !important;
  margin: 0 auto !important;
  padding: 0 !important;
  box-sizing: border-box !important;
  background: #ffffff !important;
  border: 1px solid #d0d7de !important;
  border-radius: 12px !important;
  box-shadow: 0 18px 52px rgba(31, 35, 40, .18) !important;
  overflow: hidden !important;
  transition: none !important;
  --xhs-media-w: 636px;
}
#noteContainer > .author { display: none !important; }
#noteContainer #pagination-teleport-container,
#noteContainer #copy-img-guide { display: none !important; }

/* 阅读器头部 */
.xhs-stealth-reader-head {
  position: absolute !important;
  top: 0 !important;
  left: 0 !important;
  right: 0 !important;
  height: 48px !important;
  z-index: 20 !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  padding: 0 12px !important;
  box-sizing: border-box !important;
  background: #ffffff !important;
  border-bottom: 1px solid #e5e7eb !important;
}
.xhs-stealth-reader-title {
  display: inline-flex !important;
  align-items: center !important;
  gap: 7px !important;
  color: #1f2328 !important;
  font-size: 13px !important;
  font-weight: 600 !important;
  line-height: 20px !important;
  white-space: nowrap !important;
}
.xhs-stealth-reader-title svg { width: 17px !important; height: 17px !important; color: #0969da !important; flex: none !important; }
.xhs-stealth-reader-badge {
  display: inline-flex !important;
  align-items: center !important;
  height: 20px !important;
  padding: 0 6px !important;
  border-radius: 4px !important;
  background: #eaf2fe !important;
  border: 1px solid #dce9fd !important;
  color: #0550ae !important;
  font-size: 11px !important;
  font-weight: 500 !important;
  line-height: 18px !important;
}
.xhs-stealth-close-btn {
  position: absolute !important;
  left: 12px !important;
  top: 50% !important;
  transform: translateY(-50%) !important;
  width: 30px !important;
  height: 30px !important;
  margin: 0 !important;
  padding: 0 0 2px 0 !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  box-sizing: border-box !important;
  border: 1px solid #d0d7de !important;
  border-radius: 8px !important;
  background: #ffffff !important;
  color: #1f2328 !important;
  font-family: Arial, sans-serif !important;
  font-size: 19px !important;
  font-weight: 400 !important;
  line-height: 1 !important;
  cursor: pointer !important;
  transition: background-color .12s ease, border-color .12s ease, color .12s ease !important;
}
.xhs-stealth-close-btn:hover { background: #f6f8fa !important; border-color: #0969da !important; color: #0550ae !important; }
.xhs-stealth-toggle-media {
  position: absolute !important;
  right: 12px !important;
  top: 50% !important;
  transform: translateY(-50%) !important;
  height: 30px !important;
  padding: 0 12px !important;
  margin: 0 !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  box-sizing: border-box !important;
  border: 1px solid #d0d7de !important;
  border-radius: 6px !important;
  background: #ffffff !important;
  color: #1f2328 !important;
  font-family: inherit !important;
  font-size: 12px !important;
  font-weight: 500 !important;
  line-height: 28px !important;
  white-space: nowrap !important;
  cursor: pointer !important;
  transition: background-color .12s ease, border-color .12s ease, color .12s ease !important;
}
.xhs-stealth-toggle-media:hover { background: #f6f8fa !important; border-color: #0969da !important; color: #0550ae !important; }

/* 左图：用 width + opacity 平滑收起/展开 */
#noteContainer .media-container {
  position: absolute !important;
  top: 48px !important;
  bottom: 0 !important;
  left: 0 !important;
  right: auto !important;
  width: var(--xhs-media-w, 636px) !important;
  max-width: none !important;
  height: auto !important;
  margin: 0 !important;
  padding: 0 !important;
  opacity: 1 !important;
  overflow: hidden !important;
  background: #f6f8fa !important;
  transition: width .28s cubic-bezier(.2, .7, .2, 1), opacity .22s ease !important;
  will-change: width, opacity !important;
  z-index: 2 !important;
}
#noteContainer.xhs-stealth-media-collapsed .media-container { opacity: 0 !important; pointer-events: none !important; }
#noteContainer .media-container .xhs-slider-container,
#noteContainer .media-container .swiper,
#noteContainer .media-container .swiper-wrapper,
#noteContainer .media-container .swiper-slide,
#noteContainer .media-container .player-container,
#noteContainer .media-container .player-el,
#noteContainer .media-container video {
  width: 100% !important;
  height: 100% !important;
  max-width: 100% !important;
  max-height: 100% !important;
}
#noteContainer .media-container img {
  max-width: 100% !important;
  max-height: 100% !important;
  object-fit: contain !important;
}
#noteContainer .media-container .swiper-slide { display: flex !important; align-items: center !important; justify-content: center !important; }

/* 右侧正文与批注滚动区 */
#noteContainer .interaction-container {
  position: absolute !important;
  top: 48px !important;
  bottom: 0 !important;
  left: var(--xhs-media-w, 636px) !important;
  right: 0 !important;
  width: auto !important;
  height: auto !important;
  margin: 0 !important;
  padding: 0 !important;
  display: flex !important;
  flex-direction: column !important;
  min-width: 0 !important;
  background: #ffffff !important;
  transition: left .28s cubic-bezier(.2, .7, .2, 1) !important;
  z-index: 3 !important;
}
#noteContainer .note-scroller {
  flex: 1 1 auto !important;
  height: auto !important;
  min-height: 0 !important;
  width: 100% !important;
  margin: 0 !important;
  padding: 22px 28px 30px !important;
  box-sizing: border-box !important;
  overflow-y: auto !important;
  overflow-x: hidden !important;
  background: #ffffff !important;
  color: #1f2328 !important;
  scrollbar-width: thin !important;
  scrollbar-color: #d0d7de transparent !important;
}
#noteContainer .note-content { padding: 0 !important; margin: 0 !important; }
#noteContainer #detail-title.title,
#noteContainer .note-content > .title {
  display: block !important;
  margin: 0 0 12px !important;
  padding: 0 !important;
  color: #1f2328 !important;
  font-size: 20px !important;
  font-weight: 700 !important;
  line-height: 1.4 !important;
  letter-spacing: 0 !important;
  word-break: break-word !important;
  -webkit-text-fill-color: #1f2328 !important;
}
#noteContainer #detail-title.title img,
#noteContainer .note-content > .title img { display: none !important; }
#noteContainer #detail-title.xhs-stealth-untitled::before,
#noteContainer .note-content > .title.xhs-stealth-untitled::before {
  content: attr(data-xhs-placeholder);
  color: #656d76 !important;
  font-weight: 600 !important;
}
#noteContainer #detail-desc.desc {
  display: block !important;
  margin: 0 0 14px !important;
  padding: 0 !important;
  color: #1f2328 !important;
  font-size: 15px !important;
  line-height: 1.75 !important;
  white-space: pre-wrap !important;
  word-break: break-word !important;
}
#noteContainer #detail-desc .note-text,
#noteContainer #detail-desc .note-text span,
#noteContainer #detail-desc.desc span {
  color: #1f2328 !important;
  font-size: 15px !important;
  line-height: 1.75 !important;
  opacity: 1 !important;
  -webkit-text-fill-color: #1f2328 !important;
}
#noteContainer #detail-desc a.tag,
#noteContainer #detail-desc a#hash-tag,
#noteContainer #detail-desc a.note-content-user {
  display: inline !important;
  padding: 0 2px !important;
  margin: 0 !important;
  color: #0969da !important;
  background: transparent !important;
  font-size: 15px !important;
  line-height: 1.75 !important;
  text-decoration: none !important;
  -webkit-text-fill-color: #0969da !important;
}
#noteContainer #detail-desc a.tag:hover { text-decoration: underline !important; }
#noteContainer .bottom-container {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  margin-top: 8px !important;
  padding: 0 !important;
  min-height: 20px !important;
}
#noteContainer .bottom-container .date {
  color: #656d76 !important;
  font-size: 12px !important;
  line-height: 18px !important;
  -webkit-text-fill-color: #656d76 !important;
}
#noteContainer .divider.interaction-divider {
  height: 1px !important;
  min-height: 1px !important;
  margin: 14px 0 8px !important;
  padding: 0 !important;
  background: #e5e7eb !important;
  border: 0 !important;
}
#noteContainer .comments-el { margin: 0 !important; padding: 0 !important; }

/* ===================== 批注（评论）区 ===================== */
#noteContainer .comments-container { padding: 0 !important; margin: 0 !important; }
#noteContainer .comments-el .total {
  margin: 0 !important;
  padding: 4px 0 9px !important;
  border-bottom: 1px solid #f0f2f5 !important;
  color: #656d76 !important;
  font-size: 13px !important;
  font-weight: 600 !important;
  line-height: 20px !important;
  -webkit-text-fill-color: #656d76 !important;
}
#noteContainer .parent-comment {
  margin: 0 !important;
  padding: 12px 0 10px !important;
  border-bottom: 1px solid #f0f2f5 !important;
  background: transparent !important;
}
#noteContainer .comment-item {
  display: block !important;
  margin: 0 !important;
  padding: 0 !important;
  color: #1f2328 !important;
  background: transparent !important;
}
#noteContainer .comment-inner-container {
  display: flex !important;
  align-items: flex-start !important;
  gap: 9px !important;
  width: 100% !important;
  margin: 0 !important;
  padding: 0 !important;
}
#noteContainer .comment-item .avatar {
  flex: 0 0 32px !important;
  width: 32px !important;
  height: 32px !important;
  margin: 1px 0 0 0 !important;
  padding: 0 !important;
  border-radius: 50% !important;
  overflow: hidden !important;
  background: #f6f8fa !important;
}
#noteContainer .comment-item .avatar a { display: block !important; width: 100% !important; height: 100% !important; }
#noteContainer .comment-item .avatar img {
  display: block !important;
  width: 32px !important;
  height: 32px !important;
  border-radius: 50% !important;
  object-fit: cover !important;
  margin: 0 !important;
  padding: 0 !important;
}
#noteContainer .comment-item .right {
  flex: 1 1 auto !important;
  width: auto !important;
  min-width: 0 !important;
  margin: 0 !important;
  padding: 0 !important;
}
/* 第一行：用户 ID 胶囊徽标 */
#noteContainer .comment-item .author-wrapper {
  display: flex !important;
  align-items: center !important;
  justify-content: flex-start !important;
  gap: 6px !important;
  width: 100% !important;
  margin: 0 0 5px !important;
  padding: 0 !important;
  min-height: 22px !important;
  line-height: 18px !important;
  background: transparent !important;
  border: 0 !important;
}
#noteContainer .comment-item .author-wrapper .author {
  display: flex !important;
  align-items: center !important;
  flex-wrap: wrap !important;
  gap: 6px !important;
  min-width: 0 !important;
  margin: 0 !important;
  padding: 0 !important;
  background: transparent !important;
}
#noteContainer .comment-item .author-wrapper .name,
#noteContainer .comment-item .author-wrapper .nickname,
#noteContainer .comment-item .author .name {
  display: inline-flex !important;
  align-items: center !important;
  max-width: 100% !important;
  height: 22px !important;
  padding: 2px 9px !important;
  margin: 0 !important;
  box-sizing: border-box !important;
  border-radius: 4px !important;
  background: #eaf2fe !important;
  border: 1px solid #dce9fd !important;
  color: #0550ae !important;
  font-size: 12px !important;
  font-weight: 600 !important;
  line-height: 18px !important;
  text-decoration: none !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  opacity: 1 !important;
  -webkit-text-fill-color: #0550ae !important;
}
#noteContainer .comment-item .tag.xhs-tag-author,
#noteContainer .comment-item .tag {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  height: 19px !important;
  padding: 1px 6px !important;
  margin: 0 !important;
  box-sizing: border-box !important;
  border-radius: 4px !important;
  background: #f0f2f5 !important;
  border: 1px solid #d8dee4 !important;
  color: #57606a !important;
  font-size: 11px !important;
  font-weight: 500 !important;
  line-height: 16px !important;
  opacity: 1 !important;
  -webkit-text-fill-color: #57606a !important;
}
/* 第二行：浅灰正文块 */
#noteContainer .comment-item .content {
  display: block !important;
  width: 100% !important;
  margin: 0 0 6px !important;
  padding: 7px 10px !important;
  box-sizing: border-box !important;
  background: #f7f9fc !important;
  border-left: 3px solid #c7d6ea !important;
  border-radius: 0 6px 6px 0 !important;
  color: #1f2328 !important;
  font-size: 14px !important;
  line-height: 1.55 !important;
  word-break: break-word !important;
  opacity: 1 !important;
  -webkit-text-fill-color: #1f2328 !important;
}
#noteContainer .comment-item .content .note-text,
#noteContainer .comment-item .content .note-text span,
#noteContainer .comment-item .content span {
  color: #1f2328 !important;
  font-size: 14px !important;
  line-height: 1.55 !important;
  opacity: 1 !important;
  -webkit-text-fill-color: #1f2328 !important;
}
#noteContainer .comment-item .content a.note-content-user,
#noteContainer .comment-item .content .nickname,
#noteContainer .reply-container .nickname,
#noteContainer .content .nickname {
  color: #0550ae !important;
  -webkit-text-fill-color: #0550ae !important;
  opacity: 1 !important;
  font-weight: 500 !important;
}
/* 日期 / IP 属地 + 赞 / 回复 */
#noteContainer .comment-item .info {
  display: flex !important;
  flex-direction: row !important;
  flex-wrap: nowrap !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 8px !important;
  width: 100% !important;
  margin: 0 !important;
  padding: 0 !important;
  color: #656d76 !important;
  font-size: 12px !important;
  line-height: 18px !important;
}
#noteContainer .comment-item .info .date {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
  margin: 0 !important;
  padding: 0 !important;
  color: #656d76 !important;
  font-size: 12px !important;
  line-height: 18px !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
}
#noteContainer .comment-item .info .date span,
#noteContainer .comment-item .info .location {
  color: #656d76 !important;
  font-size: 12px !important;
  line-height: 18px !important;
  opacity: 1 !important;
  -webkit-text-fill-color: #656d76 !important;
}
#noteContainer .comment-item .info .interactions {
  display: flex !important;
  align-items: center !important;
  gap: 12px !important;
  flex: none !important;
  margin: 0 !important;
  padding: 0 !important;
}
#noteContainer .comment-item .info .interactions > *:not(.like):not(.reply):not(.xhs-stealth-del-comment) { display: none !important; }
/* 自己（或笔记作者）可删除的批注：复用原生删除确认流程，仅提供一个朴素的「删除」文字入口 */
#noteContainer .comment-item .xhs-stealth-del-comment {
  display: inline-flex !important;
  align-items: center !important;
  flex: none !important;
  gap: 4px !important;
  margin: 0 !important;
  padding: 0 !important;
  border: 0 !important;
  background: transparent !important;
  color: #656d76 !important;
  -webkit-text-fill-color: #656d76 !important;
  font-family: inherit !important;
  font-size: 12px !important;
  font-weight: 400 !important;
  line-height: 18px !important;
  white-space: nowrap !important;
  cursor: pointer !important;
  transition: color .12s ease !important;
}
#noteContainer .comment-item .xhs-stealth-del-comment:hover {
  color: #cf222e !important;
  -webkit-text-fill-color: #cf222e !important;
}
/* 触发原生删除菜单时短暂隐藏其下拉层，避免闪现 */
html.xhs-stealth-deleting-comment .dropdown-container.comment-delete-dropdown {
  opacity: 0 !important;
  pointer-events: none !important;
}
#noteContainer .comment-item .like {
  display: inline-flex !important;
  align-items: center !important;
  margin: 0 !important;
  padding: 0 !important;
}
#noteContainer .comment-item .like .like-wrapper {
  display: inline-flex !important;
  align-items: center !important;
  gap: 3px !important;
  margin: 0 !important;
  padding: 0 !important;
  background: transparent !important;
  color: #656d76 !important;
  font-size: 12px !important;
  line-height: 18px !important;
  cursor: pointer !important;
}
#noteContainer .comment-item .like .like-lottie { display: none !important; }
#noteContainer .comment-item .like .like-icon {
  width: 14px !important;
  height: 14px !important;
  color: #656d76 !important;
  fill: currentColor !important;
  display: block !important;
}
#noteContainer .comment-item .like .count { color: #656d76 !important; font-size: 12px !important; -webkit-text-fill-color: #656d76 !important; }
#noteContainer .comment-item .reply {
  display: inline-flex !important;
  align-items: center !important;
  gap: 4px !important;
  margin: 0 !important;
  padding: 0 !important;
  color: #656d76 !important;
  font-size: 12px !important;
  line-height: 18px !important;
  white-space: nowrap !important;
  cursor: pointer !important;
  background: transparent !important;
  border: 0 !important;
}
#noteContainer .comment-item .reply .reply-icon {
  width: 14px !important;
  height: 14px !important;
  color: #656d76 !important;
  fill: currentColor !important;
  display: block !important;
}
#noteContainer .comment-item .reply .count {
  color: #656d76 !important;
  font-size: 12px !important;
  line-height: 18px !important;
  opacity: 1 !important;
  -webkit-text-fill-color: #656d76 !important;
}
#noteContainer .comment-item .reply:hover,
#noteContainer .comment-item .reply:hover .count,
#noteContainer .comment-item .reply:hover .reply-icon { color: #0969da !important; -webkit-text-fill-color: #0969da !important; }
/* 评论内 emoji / 图片 */
#noteContainer .comment-item .note-content-emoji,
#noteContainer .comment-item img.note-content-emoji {
  width: 20px !important;
  height: 20px !important;
  max-width: 20px !important;
  max-height: 20px !important;
  display: inline-block !important;
  vertical-align: -4px !important;
  margin: 0 1px !important;
  padding: 0 !important;
  object-fit: contain !important;
}
#noteContainer .comment-item .comment-picture { display: block !important; margin-top: 6px !important; }
#noteContainer .comment-picture .img-box {
  display: block !important;
  width: auto !important;
  height: auto !important;
  max-width: 96px !important;
  max-height: 72px !important;
  margin: 0 !important;
  padding: 0 !important;
  border-radius: 6px !important;
  overflow: hidden !important;
}
#noteContainer .comment-picture .img-box img {
  display: block !important;
  width: auto !important;
  height: auto !important;
  max-width: 96px !important;
  max-height: 72px !important;
  object-fit: cover !important;
  border-radius: 6px !important;
  margin: 0 !important;
  padding: 0 !important;
}
#noteContainer .comment-picture .img-box.xhs-stealth-empty-media {
  height: 0 !important;
  max-height: 0 !important;
  min-height: 0 !important;
  margin: 0 !important;
  padding: 0 !important;
  border: 0 !important;
  overflow: hidden !important;
}
#noteContainer .comment-picture:not(:has(img)) {
  display: none !important;
  height: 0 !important;
  margin: 0 !important;
  padding: 0 !important;
}
/* 子回复：缩进线与紧凑行高 */
#noteContainer .reply-container {
  margin: 8px 0 0 10px !important;
  padding: 0 0 0 12px !important;
  border-left: 2px solid #e5e7eb !important;
}
#noteContainer .reply-container .comment-item-sub {
  margin: 0 !important;
  padding: 4px 0 !important;
  border: 0 !important;
}
#noteContainer .reply-container .comment-item-sub .avatar {
  flex: 0 0 24px !important;
  width: 24px !important;
  height: 24px !important;
  margin-top: 0 !important;
}
#noteContainer .reply-container .comment-item-sub .avatar img {
  width: 24px !important;
  height: 24px !important;
}
#noteContainer .reply-container .comment-item-sub .comment-inner-container { gap: 8px !important; }
#noteContainer .reply-container .comment-item-sub .author-wrapper {
  margin-bottom: 3px !important;
  min-height: 20px !important;
}
#noteContainer .reply-container .comment-item-sub .author-wrapper .name {
  height: 20px !important;
  padding: 1px 8px !important;
  font-size: 11.5px !important;
  line-height: 17px !important;
}
#noteContainer .reply-container .comment-item-sub .content {
  margin-bottom: 4px !important;
  padding: 5px 9px !important;
  font-size: 13px !important;
  line-height: 1.45 !important;
}
#noteContainer .reply-container .comment-item-sub .content .note-text,
#noteContainer .reply-container .comment-item-sub .content .note-text span,
#noteContainer .reply-container .comment-item-sub .content span { font-size: 13px !important; line-height: 1.45 !important; }
#noteContainer .reply-container .comment-item-sub .info { font-size: 11.5px !important; line-height: 17px !important; }
#noteContainer .reply-container .comment-item-sub .info .date span { font-size: 11.5px !important; line-height: 17px !important; }

/* 底部批注输入栏（仅非 .interactions 的内层 .engage-bar） */
#noteContainer .interactions.engage-bar {
  position: relative !important;
  left: auto !important;
  right: auto !important;
  bottom: auto !important;
  top: auto !important;
  flex: 0 0 auto !important;
  width: 100% !important;
  height: auto !important;
  margin: 0 !important;
  padding: 10px 16px 12px !important;
  box-sizing: border-box !important;
  background: #ffffff !important;
  border-top: 1px solid #e5e7eb !important;
  box-shadow: none !important;
  z-index: 6 !important;
}
#noteContainer .interactions.engage-bar .engage-bar-container {
  width: 100% !important;
  max-width: none !important;
  margin: 0 !important;
  padding: 0 !important;
  box-sizing: border-box !important;
}
#noteContainer .engage-bar:not(.interactions) {
  position: relative !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 8px !important;
  width: 100% !important;
  height: auto !important;
  min-height: 38px !important;
  margin: 0 !important;
  padding: 0 !important;
  background: transparent !important;
  overflow: visible !important;
}
#noteContainer .engage-bar:not(.interactions) .input-box {
  display: flex !important;
  align-items: center !important;
  width: 100% !important;
  height: auto !important;
  min-height: 38px !important;
  margin: 0 !important;
  padding: 4px 10px !important;
  gap: 8px !important;
  box-sizing: border-box !important;
  background: #f6f8fa !important;
  border: 1px solid #d0d7de !important;
  border-radius: 8px !important;
  box-shadow: none !important;
  overflow: visible !important;
  transform: none !important;
  position: static !important;
  transition: background-color .15s ease, border-color .15s ease, box-shadow .15s ease !important;
}
#noteContainer .engage-bar:not(.interactions) .input-box:focus-within {
  background: #ffffff !important;
  border-color: #0969da !important;
  box-shadow: 0 0 0 3px rgba(9, 105, 218, .10) !important;
}
#noteContainer .engage-bar:not(.interactions) .content-edit {
  display: flex !important;
  align-items: center !important;
  flex: 1 1 auto !important;
  width: auto !important;
  min-width: 0 !important;
  height: auto !important;
  min-height: 28px !important;
  margin: 0 !important;
  padding: 0 !important;
  background: transparent !important;
}
#noteContainer #content-textarea.content-input {
  display: block !important;
  width: 100% !important;
  min-height: 28px !important;
  max-height: 116px !important;
  margin: 0 !important;
  padding: 4px 2px !important;
  box-sizing: border-box !important;
  border: 0 !important;
  outline: none !important;
  background: transparent !important;
  color: #1f2328 !important;
  font-family: inherit !important;
  font-size: 13.5px !important;
  line-height: 1.55 !important;
  white-space: pre-wrap !important;
  word-break: break-word !important;
  overflow-y: auto !important;
  caret-color: #0969da !important;
  -webkit-text-fill-color: #1f2328 !important;
}
#noteContainer #content-textarea.content-input:empty::before,
#noteContainer #content-textarea.content-input.xhs-stealth-empty-input::before {
  content: attr(data-placeholder);
  color: #8c959f !important;
  -webkit-text-fill-color: #8c959f !important;
  pointer-events: none !important;
}
#noteContainer .engage-bar:not(.interactions) .interact-container,
#noteContainer .engage-bar:not(.interactions) .buttons,
#noteContainer .engage-bar:not(.interactions) .share-wrapper,
#noteContainer .engage-bar:not(.interactions) .not-active,
#noteContainer .interactions.engage-bar .not-active {
  display: none !important;
}
#noteContainer .engage-bar:not(.interactions) .bottom {
  display: none !important;
  width: 100% !important;
  height: auto !important;
  margin: 0 !important;
  padding: 0 !important;
  overflow: visible !important;
}
#noteContainer .engage-bar:not(.interactions).xhs-stealth-comment-active .bottom {
  display: block !important;
}
#noteContainer .engage-bar:not(.interactions) .bottom-inner {
  display: flex !important;
  align-items: center !important;
  justify-content: flex-end !important;
  width: 100% !important;
  margin: 0 !important;
  padding: 0 !important;
}
#noteContainer .engage-bar:not(.interactions) .left-icon-area { display: none !important; }
#noteContainer .engage-bar:not(.interactions) .right-btn-area {
  display: flex !important;
  align-items: center !important;
  justify-content: flex-end !important;
  gap: 8px !important;
  margin-left: auto !important;
}
#noteContainer .engage-bar:not(.interactions) .btn {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  height: 30px !important;
  min-width: 54px !important;
  margin: 0 !important;
  padding: 0 12px !important;
  box-sizing: border-box !important;
  border-radius: 6px !important;
  font-family: inherit !important;
  font-size: 12.5px !important;
  font-weight: 500 !important;
  line-height: 28px !important;
  cursor: pointer !important;
  opacity: 1 !important;
  transition: background-color .12s ease, border-color .12s ease, color .12s ease !important;
}
#noteContainer .engage-bar:not(.interactions) .btn.submit {
  background: #0969da !important;
  border: 1px solid #0969da !important;
  color: #ffffff !important;
  -webkit-text-fill-color: #ffffff !important;
}
#noteContainer .engage-bar:not(.interactions) .btn.submit:hover:not(:disabled) {
  background: #0550ae !important;
  border-color: #0550ae !important;
}
#noteContainer .engage-bar:not(.interactions) .btn.submit.gray,
#noteContainer .engage-bar:not(.interactions) .btn.submit:disabled,
#noteContainer .engage-bar:not(.interactions) .btn.submit.xhs-stealth-send-disabled {
  background: #f6f8fa !important;
  border: 1px solid #d0d7de !important;
  color: #656d76 !important;
  -webkit-text-fill-color: #656d76 !important;
  opacity: 1 !important;
  cursor: not-allowed !important;
}
#noteContainer .engage-bar:not(.interactions) .btn.cancel {
  background: #ffffff !important;
  border: 1px solid #d0d7de !important;
  color: #1f2328 !important;
  -webkit-text-fill-color: #1f2328 !important;
}
#noteContainer .engage-bar:not(.interactions) .btn.cancel:hover {
  background: #f6f8fa !important;
}

/* 回复态：回复对象 + 内容摘要引用块 */
.xhs-stealth-reply-head {
  display: block !important;
  width: 100% !important;
  box-sizing: border-box !important;
  margin: 0 !important;
  padding: 8px 10px !important;
  background: #ffffff !important;
  border: 1px solid #e5e7eb !important;
  border-radius: 6px !important;
}
.xhs-stealth-reply-label {
  margin: 0 0 6px !important;
  padding: 0 !important;
  color: #656d76 !important;
  font-size: 12px !important;
  line-height: 1.4 !important;
  -webkit-text-fill-color: #656d76 !important;
}
.xhs-stealth-reply-name {
  color: #0550ae !important;
  font-weight: 600 !important;
  opacity: 1 !important;
  -webkit-text-fill-color: #0550ae !important;
}
.xhs-stealth-reply-quote {
  display: block !important;
  max-height: 54px !important;
  margin: 0 !important;
  padding: 6px 9px !important;
  box-sizing: border-box !important;
  background: #f6f8fa !important;
  border-left: 3px solid #d0d7de !important;
  border-radius: 0 4px 4px 0 !important;
  color: #1f2328 !important;
  font-size: 12px !important;
  line-height: 1.5 !important;
  white-space: pre-wrap !important;
  word-break: break-word !important;
  overflow: hidden !important;
  opacity: 1 !important;
  -webkit-text-fill-color: #1f2328 !important;
}
.xhs-stealth-reply-quote * {
  color: #1f2328 !important;
  opacity: 1 !important;
  -webkit-text-fill-color: #1f2328 !important;
}

/* ===================== 新版 AI 首页布局（2026）适配 ===================== */
/* 真实站点（登录态 AI 布局）的 html/body/#app 原生是深色底，且 #global.layout 是限宽 1728 的居中容器：
   不覆盖的话两侧会露出黑边、内容区被压窄到 862px，所以这里用更高优先级强制整页铺满白色 */
html:root,
html:root body,
html:root body.ai-layout-active,
html:root #app,
html:root #app.ai-layout-active {
  background: #ffffff !important;
  color: #1f2328 !important;
}
html body #app #global.layout,
html body #app #global.layout.limit,
html body #app #global.layout.ai-layout,
html body #app .layout.ai-layout.limit,
html body .layout.ai-layout {
  width: 100% !important;
  max-width: none !important;
  margin-left: 0 !important;
  margin-right: 0 !important;
  padding-left: 0 !important;
  padding-right: 0 !important;
  box-sizing: border-box !important;
  background: #ffffff !important;
  color: #1f2328 !important;
}
/* 顶栏各层统一铺满视口（原生 .ai-header-container 带内联 width:1728px，会只盖住中间一段） */
.header-container,
.header-dual,
.ai-header-container,
header.mask-paper {
  width: 100% !important;
  max-width: none !important;
  padding-left: 0 !important;
  padding-right: 0 !important;
  box-sizing: border-box !important;
}
/* 新版 AI 布局下，页面里还同时残留旧版 header-dual-narrow / header-container / header.mask-paper 三层顶栏，
   它们虽被盖住但会拦截点击、撑出横向滚动条，这里在 AI 布局激活时整体隐藏（.header-dual-wide 是 .ai-header-container 的父级，不能隐藏） */
html body.ai-layout-active .header-dual-narrow,
html body.ai-layout-active .header-container,
html body.ai-layout-active header.mask-paper,
html.ai-layout-active .header-dual-narrow,
html.ai-layout-active .header-container,
html.ai-layout-active header.mask-paper {
  display: none !important;
}
/* 首页内容区自带第二个搜索条，与固定顶栏重复且悬在文档列表上方，直接隐藏，只保留顶栏搜索框 */
.feeds-content > .search-area,
.feeds-page .feeds-content > .search-area,
.xhs-feeds-page > .search-area {
  display: none !important;
}
/* 顶栏：清掉原生上下 padding 与渐变/光晕伪元素，内容水平铺满 */
.ai-header-container {
  padding: 0 !important;
  flex-direction: row !important;
  overflow: visible !important;
  background: #ffffff !important;
  background-image: none !important;
}
.ai-header-container::before,
.ai-header-container::after,
.ai-header-container .search-area-in-header::before,
.ai-header-container .search-area-in-header::after {
  display: none !important;
  content: none !important;
  background: none !important;
}
.ai-header-container .search-area-in-header {
  position: static !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  width: 100% !important;
  max-width: none !important;
  height: 100% !important;
  margin: 0 !important;
  padding: 0 !important;
  background: transparent !important;
  background-image: none !important;
  transform: none !important;
  filter: none !important;
  -webkit-backdrop-filter: none !important;
  backdrop-filter: none !important;
}
/* 输入框定位改为 left/right=0 + margin auto，去掉 transform（否则会劫持内部 fixed 下拉面板的定位基准） */
header.mask-paper .input-box,
.header-dual .input-box,
.ai-header-container .input-box,
.header-container .input-box {
  left: 0 !important;
  right: 0 !important;
  margin: 0 auto !important;
  transform: none !important;
}
/* 新版 V2 搜索框：抹平原生大圆角半透明胶囊、隐藏「+」与「问点点 ai」按钮 */
.ai-header-container .input-box .wendian-wrapper,
.input-box.search-box-in-content .wendian-wrapper {
  position: static !important;
  display: flex !important;
  align-items: center !important;
  width: 100% !important;
  height: 100% !important;
  min-height: 0 !important;
  margin: 0 !important;
  padding: 0 !important;
  background: transparent !important;
  background-image: none !important;
  border: 0 !important;
  box-shadow: none !important;
}
.ai-header-container .input-box .textarea-container,
.input-box.search-box-in-content .textarea-container {
  display: flex !important;
  align-items: center !important;
  width: 100% !important;
  height: 100% !important;
  min-height: 0 !important;
  max-height: none !important;
  margin: 0 !important;
  padding: 0 !important;
  background: transparent !important;
  background-image: none !important;
  border: 0 !important;
  border-radius: 0 !important;
  box-shadow: none !important;
  box-sizing: border-box !important;
  overflow: visible !important;
  --ai-input-placeholder-color: #656d76;
}
.ai-header-container .input-box .textarea-container.textarea-container-single-line,
.input-box.search-box-in-content .textarea-container.textarea-container-single-line {
  min-height: 0 !important;
  height: 100% !important;
  max-height: 38px !important;
  padding: 0 !important;
  border-radius: 0 !important;
  background: transparent !important;
  box-shadow: none !important;
}
.ai-header-container .input-box .single-line-row,
.input-box.search-box-in-content .single-line-row {
  display: flex !important;
  align-items: center !important;
  width: 100% !important;
  height: 38px !important;
  min-height: 38px !important;
  max-height: 38px !important;
  margin: 0 !important;
  padding: 0 !important;
  gap: 2px !important;
  box-sizing: border-box !important;
}
.ai-header-container .input-box .single-line-left,
.input-box.search-box-in-content .single-line-left,
.ai-header-container .input-box .wendian-btn,
.ai-header-container .input-box .xhs-wendian-skill-card,
.input-box.search-box-in-content .wendian-btn {
  display: none !important;
}
.ai-header-container .input-box .textarea-wrapper,
.input-box.search-box-in-content .textarea-wrapper {
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  flex: 1 1 auto !important;
  width: auto !important;
  min-width: 0 !important;
  height: 38px !important;
  min-height: 38px !important;
  max-height: 38px !important;
  margin: 0 !important;
  padding: 0 !important;
  background: transparent !important;
  border: 0 !important;
  box-shadow: none !important;
}
.ai-header-container .input-box textarea.textarea,
.input-box.search-box-in-content textarea.textarea {
  display: block !important;
  width: 100% !important;
  height: 24px !important;
  min-height: 24px !important;
  max-height: 24px !important;
  margin: 0 !important;
  padding: 0 !important;
  background: transparent !important;
  border: 0 !important;
  outline: none !important;
  box-shadow: none !important;
  resize: none !important;
  color: #1f2328 !important;
  font-size: 14px !important;
  line-height: 24px !important;
  letter-spacing: 0 !important;
  text-align: center !important;
  caret-color: #0969da !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  white-space: nowrap !important;
  -webkit-text-fill-color: #1f2328 !important;
}
.ai-header-container .input-box textarea.textarea::placeholder,
.input-box.search-box-in-content textarea.textarea::placeholder {
  color: #656d76 !important;
  -webkit-text-fill-color: #656d76 !important;
  opacity: 1 !important;
  font-size: 14px !important;
  text-align: center !important;
}
.ai-header-container .input-box .single-line-right,
.input-box.search-box-in-content .single-line-right {
  display: flex !important;
  align-items: center !important;
  justify-content: flex-end !important;
  flex: 0 0 auto !important;
  gap: 2px !important;
  height: 38px !important;
  margin: 0 !important;
  padding: 0 !important;
}
.ai-header-container .input-box .single-line-clear-btn {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  width: 26px !important;
  height: 26px !important;
  margin: 0 !important;
  padding: 0 !important;
  border: 0 !important;
  border-radius: 6px !important;
  background: transparent !important;
  color: #656d76 !important;
  cursor: pointer !important;
}
.ai-header-container .input-box .single-line-clear-btn:hover { background: #eaeef2 !important; color: #1f2328 !important; }
.ai-header-container .input-box .single-line-clear-btn svg {
  width: 15px !important;
  height: 15px !important;
  color: #656d76 !important;
  fill: currentColor !important;
  display: block !important;
}
.ai-header-container .input-box .single-line-search-btn {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  width: 28px !important;
  height: 28px !important;
  margin: 0 !important;
  padding: 0 !important;
  border: 0 !important;
  border-radius: 6px !important;
  background: transparent !important;
  cursor: pointer !important;
}
.ai-header-container .input-box .single-line-search-btn:hover { background: #eaeef2 !important; }
/* 原生搜索按钮用的是一张“实心黑圆”图标，压灰后像个黑点；隐藏它，改用统一的细线放大镜 */
.ai-header-container .input-box .single-line-search-btn .single-line-search-icon {
  display: none !important;
}
.ai-header-container .input-box .single-line-search-btn::before {
  content: '' !important;
  display: block !important;
  width: 16px !important;
  height: 16px !important;
  background: no-repeat center / 16px 16px url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2357606a' stroke-width='2' stroke-linecap='round'%3E%3Ccircle cx='11' cy='11' r='7'/%3E%3Cpath d='m20 20-3.6-3.6'/%3E%3C/svg%3E") !important;
  opacity: .9 !important;
}
.ai-header-container .input-box .single-line-search-btn:hover::before { opacity: 1 !important; }
/* 新版 AI 下拉面板内部：去掉原生负边距与分隔线，只留我们的历史 chips / 联想列表 */
.ai-dropdown-panel .ai-sug-container {
  display: flex !important;
  flex-direction: column !important;
  width: 100% !important;
  margin: 0 !important;
  padding: 0 !important;
}
.ai-dropdown-panel .ai-sug-history-divider { display: none !important; }
.ai-dropdown-panel.xhs-stealth-has-history > *:not(.xhs-stealth-ai-history) { display: none !important; }
.ai-dropdown-panel .sug-item .sug-text,
.ai-dropdown-panel .sug-item .sug-text span {
  color: #1f2328 !important;
  -webkit-text-fill-color: #1f2328 !important;
  font-size: 14px !important;
  line-height: 22px !important;
}
/* 首页列表容器：新布局的 #exploreFeeds 由原生 JS 写入内联像素宽高，这里一律强制铺满 */
#exploreFeeds {
  position: static !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 8px !important;
  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;
  height: auto !important;
  min-height: 0 !important;
  max-height: none !important;
  margin: 0 auto !important;
  padding: 0 !important;
  visibility: visible !important;
  overflow: visible !important;
  box-sizing: border-box !important;
}
.feeds-content,
.feeds-content__feed-layer {
  width: 100% !important;
  max-width: 1180px !important;
  margin: 0 auto !important;
  padding: 0 !important;
  transform: none !important;
  filter: none !important;
  opacity: 1 !important;
  box-sizing: border-box !important;
}
/* 新版频道 tabs：与文档列表同宽、左对齐，不加多余高度 */
.feeds-page .channel-container {
  display: block !important;
  width: 100% !important;
  max-width: 1180px !important;
  height: auto !important;
  min-height: 0 !important;
  max-height: none !important;
  margin: 0 auto 10px !important;
  padding: 4px 0 0 !important;
  overflow: visible !important;
}
#channel-container.channel-scroll-container {
  display: flex !important;
  align-items: center !important;
  justify-content: flex-start !important;
  gap: 4px !important;
  width: 100% !important;
  max-width: 1180px !important;
  height: 40px !important;
  min-height: 40px !important;
  margin: 0 auto !important;
  padding: 0 !important;
  overflow-x: auto !important;
  overflow-y: hidden !important;
  background: transparent !important;
  scrollbar-width: none !important;
  box-sizing: border-box !important;
}
#channel-container.channel-scroll-container::-webkit-scrollbar { display: none !important; }
/* 真实 AI 布局的频道文字在内部 .channel-content 上（原生是暗色主题的白色字），
   且激活态类 .active 挂在内层 .channel-content 上、控件是 ::after 红色下划线，这里统一改成蓝色文字 + 浅蓝胶囊 */
#channel-container .channel .channel-content {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  height: 30px !important;
  padding: 0 !important;
  margin: 0 !important;
  color: #57606a !important;
  -webkit-text-fill-color: #57606a !important;
  font-size: 13px !important;
  font-weight: 400 !important;
  line-height: 30px !important;
  opacity: 1 !important;
  background: transparent !important;
  text-decoration: none !important;
}
#channel-container .channel:hover { background: #f6f8fa !important; }
#channel-container .channel:hover .channel-content {
  color: #1f2328 !important;
  -webkit-text-fill-color: #1f2328 !important;
}
#channel-container .channel:has(.channel-content.active),
#channel-container .channel.active {
  background: #eaf2fe !important;
  border: 1px solid #dce9fd !important;
  border-radius: 8px !important;
  box-sizing: border-box !important;
  padding-top: 0 !important;
  padding-bottom: 0 !important;
  height: 32px !important;
  line-height: 30px !important;
}
#channel-container .channel:has(.channel-content.active) .channel-content,
#channel-container .channel .channel-content.active {
  color: #0550ae !important;
  -webkit-text-fill-color: #0550ae !important;
  font-weight: 600 !important;
}
#channel-container .channel .channel-content.active::before,
#channel-container .channel .channel-content.active::after {
  display: none !important;
  content: none !important;
}

/* 原生图片预览弹层（评论区/笔记图片点击后的全屏查看）：原生 z-index 只有 99，会被阅读器遮罩(1000)盖住，这里抬到最上层 */
.preview-modal {
  z-index: 3000 !important;
}
html.xhs-stealth-dark .preview-modal {
  background: rgba(1, 4, 9, .9) !important;
}

/* ===================== 搜索结果页（新版 AI 搜索布局 2026）适配 ===================== */
/* 真实站点的 /search_result_ai 原生是「暗色主题」：整页容器 .ai-feeds-page 是 rgb(25,25,30) 黑底，
   筛选标签条 .reds-sticky 也是黑底白字，内容区还是 1962px 全宽卡片。这里统一改成白底、1180 居中、
   与首页一致的知识库文档行（标题 + 作者 · 引用数 + 右侧缩略图），不再有黑白拼接。 */
html body .ai-feeds-page {
  width: 100% !important;
  max-width: none !important;
  min-height: 100vh !important;
  margin: 0 !important;
  padding: 88px max(24px, calc((100vw - 1180px) / 2)) 48px !important;
  box-sizing: border-box !important;
  background: #ffffff !important;
  background-image: none !important;
  color: #1f2328 !important;
  overflow-x: hidden !important;
  scrollbar-width: none !important;
  -ms-overflow-style: none !important;
}
html body .ai-feeds-page::-webkit-scrollbar {
  display: none !important;
  width: 0 !important;
  height: 0 !important;
}
.ai-feeds-page .search-layout-wrapper {
  width: 100% !important;
  max-width: 1180px !important;
  margin: 0 auto !important;
  padding: 0 !important;
  background: transparent !important;
}
.ai-feeds-page .search-layout {
  display: block !important;
  width: 100% !important;
  max-width: 1180px !important;
  margin: 0 auto !important;
  padding: 0 !important;
  background: transparent !important;
  color: #1f2328 !important;
}
/* 顶部：笔记 / 用户 频道 + 右侧「筛选」按钮 */
.ai-feeds-page .search-layout__top {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 12px !important;
  width: 100% !important;
  height: 48px !important;
  margin: 0 0 6px !important;
  padding: 0 !important;
  box-sizing: border-box !important;
  background: transparent !important;
}
.ai-feeds-page .search-layout__top #channel-container {
  display: flex !important;
  align-items: center !important;
  flex: 0 1 auto !important;
  width: auto !important;
  max-width: none !important;
  min-width: 0 !important;
  height: 44px !important;
  min-height: 44px !important;
  margin: 0 !important;
  padding: 0 !important;
  overflow: visible !important;
  background: transparent !important;
}
.ai-feeds-page .search-layout__top #channel-container .content-container {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
  width: auto !important;
  min-width: 0 !important;
  height: 44px !important;
  margin: 0 !important;
  padding: 0 !important;
  overflow: visible !important;
}
.ai-feeds-page .search-layout__top #channel-container .channel {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  height: 34px !important;
  line-height: 32px !important;
  margin: 0 !important;
  padding: 0 14px !important;
  box-sizing: border-box !important;
  border: 1px solid transparent !important;
  border-radius: 8px !important;
  background: transparent !important;
  color: #57606a !important;
  font-size: 14px !important;
}
.ai-feeds-page .search-layout__top #channel-container .channel .channel-content {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  height: 32px !important;
  margin: 0 !important;
  padding: 0 !important;
  color: #57606a !important;
  -webkit-text-fill-color: #57606a !important;
  font-size: 14px !important;
  font-weight: 400 !important;
  line-height: 32px !important;
}
.ai-feeds-page .search-layout__top #channel-container .channel:hover { background: #f6f8fa !important; }
.ai-feeds-page .search-layout__top #channel-container .channel:hover .channel-content {
  color: #1f2328 !important;
  -webkit-text-fill-color: #1f2328 !important;
}
.ai-feeds-page .search-layout__top #channel-container .channel:has(.channel-content.active),
.ai-feeds-page .search-layout__top #channel-container .channel.active {
  background: #eaf2fe !important;
  border-color: #dce9fd !important;
  border-radius: 8px !important;
  height: 34px !important;
  line-height: 32px !important;
}
.ai-feeds-page .search-layout__top #channel-container .channel:has(.channel-content.active) .channel-content,
.ai-feeds-page .search-layout__top #channel-container .channel .channel-content.active {
  color: #0550ae !important;
  -webkit-text-fill-color: #0550ae !important;
  font-weight: 600 !important;
}
.ai-feeds-page .search-layout__top #channel-container #ask_diandian,
.ai-feeds-page .search-layout #ask_diandian { display: none !important; }
.ai-feeds-page .search-layout__top .filter {
  position: static !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  flex: 0 0 auto !important;
  gap: 4px !important;
  height: 34px !important;
  width: auto !important;
  margin: 0 0 0 auto !important;
  padding: 0 12px !important;
  box-sizing: border-box !important;
  border: 1px solid #d0d7de !important;
  border-radius: 6px !important;
  background: #ffffff !important;
  color: #57606a !important;
  font-size: 13px !important;
  font-weight: 400 !important;
  line-height: 32px !important;
  cursor: pointer !important;
  transition: background-color .12s ease, border-color .12s ease, color .12s ease !important;
}
.ai-feeds-page .search-layout__top .filter:hover {
  background: #f6f8fa !important;
  border-color: #afb8c1 !important;
  color: #1f2328 !important;
}
.ai-feeds-page .search-layout__top .filter span {
  color: inherit !important;
  -webkit-text-fill-color: currentColor !important;
  font-size: 13px !important;
  line-height: 32px !important;
}
.ai-feeds-page .search-layout__top .filter svg,
.ai-feeds-page .search-layout__top .filter .filter-icon {
  width: 14px !important;
  height: 14px !important;
  margin: 0 0 0 2px !important;
  color: #656d76 !important;
  fill: currentColor !important;
}
/* 关键词标签条：去掉原生黑底 .reds-sticky，改成浅灰胶囊 + 蓝色激活态 */
.ai-feeds-page .search-layout__middle {
  width: 100% !important;
  height: auto !important;
  margin: 0 0 12px !important;
  padding: 0 !important;
  background: transparent !important;
}
.ai-feeds-page .search-layout__middle .divider.with-filter { display: none !important; }
.ai-feeds-page .reds-sticky-box,
.ai-feeds-page .tag-search-sticky-ai {
  position: static !important;
  width: 100% !important;
  height: auto !important;
  margin: 0 !important;
  padding: 0 !important;
  background: transparent !important;
  box-shadow: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
.ai-feeds-page .reds-sticky {
  position: static !important;
  width: 100% !important;
  height: auto !important;
  margin: 0 !important;
  padding: 0 !important;
  background: transparent !important;
  background-color: transparent !important;
  background-image: none !important;
  box-shadow: none !important;
  border: 0 !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
.ai-feeds-page .reds-sticky .tab-scroll-container {
  position: relative !important;
  display: block !important;
  width: 100% !important;
  height: 36px !important;
  margin: 0 !important;
  padding: 0 !important;
  overflow: hidden !important;
  background: transparent !important;
  scrollbar-width: none !important;
  -ms-overflow-style: none !important;
}
.ai-feeds-page .reds-sticky .tab-scroll-container::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }
.ai-feeds-page .reds-sticky .tab-scroll-container .content-container {
  display: flex !important;
  align-items: center !important;
  flex-wrap: nowrap !important;
  gap: 8px !important;
  width: 100% !important;
  height: 36px !important;
  margin: 0 !important;
  padding: 0 !important;
  box-sizing: border-box !important;
  overflow-x: auto !important;
  overflow-y: hidden !important;
  background: transparent !important;
  scrollbar-width: none !important;
  -ms-overflow-style: none !important;
}
.ai-feeds-page .reds-sticky .tab-scroll-container .content-container::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }
/* 原生标签左右翻页箭头是黑底圆块，改成白底细描边小按钮（深色模式在下方单独覆盖） */
.ai-feeds-page .reds-sticky .tab-scroll-container .btn-next,
.ai-feeds-page .reds-sticky .tab-scroll-container .btn-prev {
  background: transparent !important;
}
.ai-feeds-page .reds-sticky .tab-scroll-container .btn-next .padding-area,
.ai-feeds-page .reds-sticky .tab-scroll-container .btn-prev .padding-area {
  background: transparent !important;
  background-image: none !important;
  opacity: 0 !important;
  box-shadow: none !important;
}
.ai-feeds-page .reds-sticky .tab-scroll-container .btn-next .icon,
.ai-feeds-page .reds-sticky .tab-scroll-container .btn-prev .icon {
  width: 32px !important;
  height: 32px !important;
  background: #ffffff !important;
  background-color: #ffffff !important;
  border: 1px solid #d0d7de !important;
  border-radius: 8px !important;
  color: #57606a !important;
  box-shadow: 0 1px 2px rgba(31, 35, 40, .08) !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
}
.ai-feeds-page .reds-sticky .tab-scroll-container .btn-next .icon svg,
.ai-feeds-page .reds-sticky .tab-scroll-container .btn-prev .icon svg {
  width: 14px !important;
  height: 14px !important;
  color: #57606a !important;
  fill: #57606a !important;
}
.ai-feeds-page .reds-sticky button.tab {
  flex: 0 0 auto !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  height: 32px !important;
  line-height: 30px !important;
  margin: 0 !important;
  padding: 0 12px !important;
  box-sizing: border-box !important;
  border: 1px solid #e5e7eb !important;
  border-radius: 8px !important;
  background: #f6f8fa !important;
  color: #57606a !important;
  -webkit-text-fill-color: #57606a !important;
  font-size: 13px !important;
  font-weight: 400 !important;
  white-space: nowrap !important;
  cursor: pointer !important;
  transition: background-color .12s ease, color .12s ease, border-color .12s ease !important;
}
.ai-feeds-page .reds-sticky button.tab:hover {
  background: #eaeef2 !important;
  color: #1f2328 !important;
  -webkit-text-fill-color: #1f2328 !important;
}
.ai-feeds-page .reds-sticky button.tab.active {
  background: #eaf2fe !important;
  border-color: #dce9fd !important;
  color: #0550ae !important;
  -webkit-text-fill-color: #0550ae !important;
  font-weight: 600 !important;
}
/* 搜索结果列表：1180 居中、卡片间距 8，复用首页文档行视觉 */
/* 搜索页使用自建静态列表时隐藏原生虚拟瀑布流，避免滚动时节点回收导致滚动条上下跳动 */
.ai-feeds-page.xhs-stealth-search-custom .search-layout__main .feeds-wrapper { display: none !important; }
#xhs-stealth-search-list {
  display: flex !important;
  flex-direction: column !important;
  gap: 8px !important;
  width: 100% !important;
  max-width: 1180px !important;
  margin: 0 auto !important;
  padding: 0 !important;
  box-sizing: border-box !important;
}
#xhs-stealth-search-list:empty { display: none !important; }
.ai-feeds-page .search-layout__main,
.ai-feeds-page .search-layout__main .feeds-wrapper {
  width: 100% !important;
  max-width: 1180px !important;
  height: auto !important;
  margin: 0 auto !important;
  padding: 0 !important;
  background: transparent !important;
}
.ai-feeds-page .search-layout .feeds-container {
  position: static !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 8px !important;
  width: 100% !important;
  max-width: 1180px !important;
  height: auto !important;
  min-height: 0 !important;
  max-height: none !important;
  margin: 0 auto !important;
  padding: 0 !important;
  visibility: visible !important;
  overflow: visible !important;
  column-count: 1 !important;
  column-width: auto !important;
  box-sizing: border-box !important;
  background: transparent !important;
}
.ai-feeds-page .search-layout .feeds-container > section.note-item {
  position: relative !important;
  top: auto !important;
  left: auto !important;
  right: auto !important;
  bottom: auto !important;
  display: block !important;
  width: 100% !important;
  max-width: none !important;
  height: auto !important;
  min-height: 0 !important;
  margin: 0 !important;
  padding: 0 !important;
  transform: none !important;
  box-sizing: border-box !important;
  background: #ffffff !important;
  border: 1px solid #e5e7eb !important;
  border-radius: 8px !important;
  box-shadow: none !important;
  overflow: hidden !important;
  transition: background-color .12s ease, border-color .12s ease !important;
}
.ai-feeds-page .search-layout .feeds-container > section.note-item:hover {
  background: #f6f8fa !important;
  border-color: #d0d7de !important;
}
.ai-feeds-page .search-layout .feeds-container > section.note-item > div {
  position: relative !important;
  display: flex !important;
  flex-direction: row !important;
  align-items: center !important;
  gap: 16px !important;
  width: 100% !important;
  min-height: 76px !important;
  height: auto !important;
  margin: 0 !important;
  padding: 12px 16px 12px 18px !important;
  box-sizing: border-box !important;
  background: transparent !important;
}
.ai-feeds-page .search-layout .feeds-container > section.note-item > div > a:not(.cover) { display: none !important; }
.ai-feeds-page .search-layout .feeds-container > section.note-item a.cover,
.ai-feeds-page .search-layout .feeds-container > section.note-item .cover {
  position: static !important;
  top: auto !important;
  right: auto !important;
  left: auto !important;
  bottom: auto !important;
  order: 2 !important;
  flex: 0 0 80px !important;
  width: 80px !important;
  height: 56px !important;
  min-width: 80px !important;
  min-height: 56px !important;
  max-width: 80px !important;
  max-height: 56px !important;
  margin: 0 !important;
  padding: 0 !important;
  display: block !important;
  transform: none !important;
  box-sizing: border-box !important;
  background: #f6f8fa !important;
  border: 1px solid #d0d7de !important;
  border-radius: 6px !important;
  overflow: hidden !important;
  box-shadow: none !important;
}
.ai-feeds-page .search-layout .feeds-container > section.note-item .cover img {
  display: block !important;
  width: 100% !important;
  height: 100% !important;
  max-width: none !important;
  max-height: none !important;
  margin: 0 !important;
  padding: 0 !important;
  object-fit: cover !important;
  border-radius: 5px !important;
}
.ai-feeds-page .search-layout .feeds-container > section.note-item .footer {
  order: 1 !important;
  flex: 1 1 auto !important;
  display: flex !important;
  flex-direction: column !important;
  align-items: flex-start !important;
  justify-content: center !important;
  gap: 6px !important;
  width: auto !important;
  min-width: 0 !important;
  height: auto !important;
  margin: 0 !important;
  padding: 0 !important;
  overflow: hidden !important;
  background: transparent !important;
  position: static !important;
}
.ai-feeds-page .search-layout .feeds-container > section.note-item .footer > .title {
  order: 1 !important;
  display: block !important;
  width: 100% !important;
  max-width: 100% !important;
  height: auto !important;
  margin: 0 !important;
  padding: 0 !important;
  color: #1f2328 !important;
  -webkit-text-fill-color: #1f2328 !important;
  font-size: 15px !important;
  font-weight: 600 !important;
  line-height: 22px !important;
  text-decoration: none !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  background: transparent !important;
}
.ai-feeds-page .search-layout .feeds-container > section.note-item .footer > .title:hover {
  color: #0550ae !important;
  -webkit-text-fill-color: #0550ae !important;
}
.ai-feeds-page .search-layout .feeds-container > section.note-item .footer > .title span {
  color: inherit !important;
  -webkit-text-fill-color: inherit !important;
  font-size: inherit !important;
  font-weight: inherit !important;
}
.ai-feeds-page .search-layout .feeds-container > section.note-item .card-bottom-wrapper {
  order: 2 !important;
  display: flex !important;
  align-items: center !important;
  justify-content: flex-start !important;
  gap: 0 !important;
  width: 100% !important;
  height: 20px !important;
  margin: 0 !important;
  padding: 0 !important;
  background: transparent !important;
  color: #656d76 !important;
  font-size: 12px !important;
  font-weight: 400 !important;
  line-height: 18px !important;
}
.ai-feeds-page .search-layout .feeds-container > section.note-item .card-bottom-wrapper .author {
  display: inline-flex !important;
  align-items: center !important;
  flex: 0 1 auto !important;
  gap: 0 !important;
  min-width: 0 !important;
  height: 18px !important;
  margin: 0 !important;
  padding: 0 !important;
  overflow: hidden !important;
  background: transparent !important;
  border: 0 !important;
  color: #656d76 !important;
  text-decoration: none !important;
}
.ai-feeds-page .search-layout .feeds-container > section.note-item .card-bottom-wrapper .author img,
.ai-feeds-page .search-layout .feeds-container > section.note-item .card-bottom-wrapper .author .author-avatar { display: none !important; }
.ai-feeds-page .search-layout .feeds-container > section.note-item .card-bottom-wrapper .name-time-wrapper {
  display: flex !important;
  align-items: center !important;
  flex: 0 1 auto !important;
  min-width: 0 !important;
  max-width: none !important;
  margin: 0 !important;
  padding: 0 !important;
  overflow: hidden !important;
}
.ai-feeds-page .search-layout .feeds-container > section.note-item .card-bottom-wrapper .name {
  display: inline-block !important;
  max-width: 18em !important;
  margin: 0 !important;
  padding: 0 !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  white-space: nowrap !important;
  color: #656d76 !important;
  -webkit-text-fill-color: #656d76 !important;
  font-size: 12px !important;
  font-weight: 400 !important;
  line-height: 18px !important;
}
.ai-feeds-page .search-layout .feeds-container > section.note-item .card-bottom-wrapper .time { display: none !important; }
.ai-feeds-page .search-layout .feeds-container > section.note-item .card-bottom-wrapper .like-wrapper {
  display: inline-flex !important;
  align-items: center !important;
  flex: none !important;
  gap: 0 !important;
  height: 18px !important;
  margin: 0 !important;
  padding: 0 !important;
  background: transparent !important;
  border: 0 !important;
  color: #656d76 !important;
  font-size: 12px !important;
  line-height: 18px !important;
  pointer-events: none !important;
}
.ai-feeds-page .search-layout .feeds-container > section.note-item .card-bottom-wrapper .like-wrapper svg,
.ai-feeds-page .search-layout .feeds-container > section.note-item .card-bottom-wrapper .like-wrapper .like-icon,
.ai-feeds-page .search-layout .feeds-container > section.note-item .card-bottom-wrapper .like-wrapper .like-lottie { display: none !important; }
.ai-feeds-page .search-layout .feeds-container > section.note-item .card-bottom-wrapper .like-wrapper .count {
  display: inline !important;
  margin: 0 !important;
  padding: 0 !important;
  color: #656d76 !important;
  -webkit-text-fill-color: #656d76 !important;
  font-size: 12px !important;
  line-height: 18px !important;
}
.ai-feeds-page .search-layout .feeds-container > section.note-item .card-bottom-wrapper .like-wrapper .count::before {
  content: "·  引用 " !important;
  white-space: pre !important;
  color: #8c959f !important;
  -webkit-text-fill-color: #8c959f !important;
  font-size: 12px !important;
  font-weight: 400 !important;
}
/* 右下角原生「回到顶部」浮动按钮：原版是黑底块，改成与知识库一致的白底描边 */
.ai-feeds-page .floating-btn-sets .back-top {
  background: transparent !important;
  background-color: transparent !important;
  border: 0 !important;
}
.ai-feeds-page .floating-btn-sets .back-top .btn-wrapper {
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  width: 36px !important;
  height: 36px !important;
  background: #ffffff !important;
  border: 1px solid #d0d7de !important;
  border-radius: 8px !important;
  color: #57606a !important;
  box-shadow: 0 1px 2px rgba(31, 35, 40, .06) !important;
}
.ai-feeds-page .floating-btn-sets .back-top .btn-wrapper:hover {
  background: #f6f8fa !important;
  border-color: #afb8c1 !important;
  color: #1f2328 !important;
}
.ai-feeds-page .floating-btn-sets .back-top .btn-wrapper svg {
  width: 16px !important;
  height: 16px !important;
  fill: currentColor !important;
  color: inherit !important;
}
.ai-feeds-page .floating-btn-sets .back-top .tip-container {
  background: #1f2328 !important;
  color: #ffffff !important;
  border: 0 !important;
}
.ai-feeds-page .floating-btn-sets .back-top .tip-container .tip-text { color: #ffffff !important; }

/* 加载中占位（原生 .feeds-loading 被基础规则隐藏，这里保持空白不露黑底） */

/* 搜索结果页「点点 AI」右侧面板浅色适配：
   原生站点该面板按暗色主题写死了白色/半透明白文字（rgba(255,255,255,.84/.56/.36)）和半透明底，
   在浅色页面里会变成白底白字几乎不可见。这里把面板和内部文字、筛选、引用胶囊、继续对话按钮
   统一改成浅色主题；深色模式仍沿用原生暗色样式，不在此选择器范围内。 */
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section {
  background: #f8fafc !important;
  color: #1f2328 !important;
  border-radius: 8px !important;
}
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section-divider .divider-line {
  background: #e5e7eb !important;
}
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .ai-chat-filter {
  color: #57606a !important;
  -webkit-text-fill-color: #57606a !important;
  border-radius: 6px !important;
}
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .ai-chat-filter:hover {
  background: #eef2f6 !important;
  color: #1f2328 !important;
}
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .ai-chat-filter span {
  color: #57606a !important;
  -webkit-text-fill-color: #57606a !important;
}
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .ai-chat-filter svg,
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .ai-chat-filter svg use {
  color: #6e7781 !important;
  fill: currentColor !important;
}
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .xhs-ai-chat-header__name {
  color: #1f2328 !important;
  -webkit-text-fill-color: #1f2328 !important;
  font-weight: 600 !important;
}
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .xhs-ai-chat-header__tag {
  background: #e6f7f4 !important;
  color: #157d6b !important;
  -webkit-text-fill-color: #157d6b !important;
}
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .xhs-ai-chat-header__close {
  color: #57606a !important;
  -webkit-text-fill-color: #57606a !important;
  border-radius: 6px !important;
}
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .xhs-ai-chat-header__close:hover {
  background: #eef2f6 !important;
  color: #1f2328 !important;
}
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .xhs-ai-chat-header__close svg,
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .xhs-ai-chat-header__close svg use {
  color: inherit !important;
  fill: currentColor !important;
}
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .ai-chat-scroll-body { color: #1f2328 !important; }
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .xhs-thinking-carousel,
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .xhs-spark-source-header {
  color: #57606a !important;
  -webkit-text-fill-color: #57606a !important;
}
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .xhs-spark-source-header-text {
  color: #6e7781 !important;
  -webkit-text-fill-color: #6e7781 !important;
}
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .xhs-ai-md-container,
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .xhs-ai-md-container * {
  color: #1f2328 !important;
  -webkit-text-fill-color: #1f2328 !important;
}
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .xhs-ai-md-container a {
  color: #0969da !important;
  -webkit-text-fill-color: #0969da !important;
}
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .xhs-ai-sentence-quote {
  background: #eef2f6 !important;
  color: #57606a !important;
  -webkit-text-fill-color: #57606a !important;
}
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .xhs-ai-sentence-quote *,
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .xhs-ai-sentence-quote .xhs-ai-sq-title {
  color: #57606a !important;
  -webkit-text-fill-color: #57606a !important;
}
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .xhs-unknown-spark-widget,
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .xhs-unsupported-message-card {
  background: #ffffff !important;
  border-color: #e5e7eb !important;
  color: #6e7781 !important;
  -webkit-text-fill-color: #6e7781 !important;
}
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .xhs-unknown-spark-widget *,
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .xhs-unsupported-message-card * {
  color: #6e7781 !important;
  -webkit-text-fill-color: #6e7781 !important;
}
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .xhs-ai-chat-continue__btn {
  background: #ffffff !important;
  border: 1px solid #d0d7de !important;
  border-radius: 8px !important;
  color: #1f2328 !important;
  -webkit-text-fill-color: #1f2328 !important;
}
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .xhs-ai-chat-continue__btn:hover {
  background: #f3f4f6 !important;
  border-color: #afb8c1 !important;
}
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .xhs-ai-chat-continue__btn .xhs-ai-chat-continue__text,
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .xhs-ai-chat-continue__btn svg,
html:not(.xhs-stealth-dark) .ai-feeds-page .ai-chat-section .xhs-ai-chat-continue__btn path {
  color: #1f2328 !important;
  -webkit-text-fill-color: #1f2328 !important;
  fill: currentColor !important;
}

/* ===================== 深色模式（GitHub Dark） ===================== */
html.xhs-stealth-dark {
  color-scheme: dark;
  --dk-bg: #0d1117;
  --dk-panel: #161b22;
  --dk-surface: #21262d;
  --dk-border: #30363d;
  --dk-border-strong: #484f58;
  --dk-text: #e6edf3;
  --dk-text-2: #8b949e;
  --dk-accent: #58a6ff;
  --dk-accent-strong: #79c0ff;
  --dk-badge-bg: #12263f;
  --dk-badge-border: #1f6feb;
  --dk-body-block: #1c2128;
  --dk-body-rail: #3b4a5f;
}
html.xhs-stealth-dark,
html.xhs-stealth-dark body,
html.xhs-stealth-dark #app,
html.xhs-stealth-dark .layout,
html.xhs-stealth-dark .layout.limit,
html.xhs-stealth-dark .main-content,
html.xhs-stealth-dark .main-container,
html.xhs-stealth-dark #mfContainer {
  background: var(--dk-bg) !important;
  color: var(--dk-text) !important;
}
html.xhs-stealth-dark ::selection { background: rgba(88, 166, 255, .28) !important; }
html.xhs-stealth-dark * { scrollbar-color: #484f58 transparent; }
html.xhs-stealth-dark *::-webkit-scrollbar-thumb { background: #484f58; background-clip: padding-box; }
html.xhs-stealth-dark *::-webkit-scrollbar-thumb:hover { background: #6e7681; background-clip: padding-box; }
html.xhs-stealth-dark .header-container,
html.xhs-stealth-dark .header-dual,
html.xhs-stealth-dark .ai-header-container,
html.xhs-stealth-dark header.mask-paper {
  background: var(--dk-panel) !important;
  border-bottom-color: var(--dk-border) !important;
}
html.xhs-stealth-dark .xhs-stealth-brand { color: var(--dk-text) !important; }
html.xhs-stealth-dark .xhs-stealth-brand .xhs-stealth-brand-icon { color: var(--dk-accent) !important; }
html.xhs-stealth-dark .xhs-stealth-brand .xhs-stealth-brand-name {
  color: var(--dk-text) !important;
  -webkit-text-fill-color: var(--dk-text) !important;
}
html.xhs-stealth-dark .xhs-stealth-brand .xhs-stealth-brand-sub {
  color: var(--dk-text-2) !important;
  -webkit-text-fill-color: var(--dk-text-2) !important;
}
html.xhs-stealth-dark .xhs-stealth-brand:hover .xhs-stealth-brand-name {
  color: var(--dk-accent) !important;
  -webkit-text-fill-color: var(--dk-accent) !important;
}

/* 深色搜索框 */
html.xhs-stealth-dark header.mask-paper .input-box,
html.xhs-stealth-dark .header-dual .input-box,
html.xhs-stealth-dark .ai-header-container .input-box,
html.xhs-stealth-dark .header-container .input-box {
  background: var(--dk-panel) !important;
  border-color: var(--dk-border) !important;
  box-shadow: none !important;
}
html.xhs-stealth-dark header.mask-paper .input-box:focus-within,
html.xhs-stealth-dark .header-dual .input-box:focus-within,
html.xhs-stealth-dark .ai-header-container .input-box:focus-within,
html.xhs-stealth-dark .header-container .input-box:focus-within {
  background: var(--dk-bg) !important;
  border-color: var(--dk-accent) !important;
  box-shadow: 0 0 0 3px rgba(88, 166, 255, .18) !important;
}
html.xhs-stealth-dark header.mask-paper #search-input,
html.xhs-stealth-dark header.mask-paper .search-input,
html.xhs-stealth-dark .input-box #search-input.search-input,
html.xhs-stealth-dark .ai-header-container .input-box textarea,
html.xhs-stealth-dark .ai-header-container .input-box input,
html.xhs-stealth-dark .header-dual .input-box textarea,
html.xhs-stealth-dark .header-dual .input-box input {
  color: var(--dk-text) !important;
  caret-color: var(--dk-accent) !important;
  -webkit-text-fill-color: var(--dk-text) !important;
}
html.xhs-stealth-dark input#search-input.search-input::placeholder,
html.xhs-stealth-dark header.mask-paper .search-input::placeholder,
html.xhs-stealth-dark header.mask-paper .input-box input::placeholder,
html.xhs-stealth-dark .header-dual .input-box input::placeholder,
html.xhs-stealth-dark .ai-header-container .input-box input::placeholder,
html.xhs-stealth-dark .ai-header-container .input-box textarea::placeholder {
  color: var(--dk-text-2) !important;
  -webkit-text-fill-color: var(--dk-text-2) !important;
}
html.xhs-stealth-dark header.mask-paper .input-box .input-button:hover,
html.xhs-stealth-dark .ai-header-container .input-box .input-button:hover { background: var(--dk-surface) !important; }
html.xhs-stealth-dark header.mask-paper .input-box .search-icon img,
html.xhs-stealth-dark header.mask-paper .input-box .standard-search-icon {
  filter: grayscale(1) brightness(1.6) !important;
  opacity: .75 !important;
}
html.xhs-stealth-dark .ai-header-container .input-box .search-icon svg,
html.xhs-stealth-dark .header-dual .input-box .search-icon svg { color: var(--dk-text-2) !important; }
html.xhs-stealth-dark .xhs-stealth-dark-btn {
  background: var(--dk-panel) !important;
  border-color: var(--dk-border) !important;
  color: var(--dk-text) !important;
}
html.xhs-stealth-dark .xhs-stealth-dark-btn:hover {
  background: var(--dk-surface) !important;
  border-color: var(--dk-accent) !important;
  color: var(--dk-accent) !important;
}

/* 深色内容区、tabs、文档行 */
html.xhs-stealth-dark .feeds-page,
html.xhs-stealth-dark #mfContainer.feeds-page { background: var(--dk-bg) !important; }
html.xhs-stealth-dark #channel-container .channel { color: var(--dk-text-2) !important; }
html.xhs-stealth-dark #channel-container .channel:hover { background: var(--dk-surface) !important; color: var(--dk-text) !important; }
html.xhs-stealth-dark #channel-container .channel.active {
  background: var(--dk-badge-bg) !important;
  border-color: var(--dk-badge-border) !important;
  color: var(--dk-accent-strong) !important;
}
html.xhs-stealth-dark section.note-item,
html.xhs-stealth-dark section.note-item.xhs-stealth-doc {
  background: var(--dk-panel) !important;
  border-color: var(--dk-border) !important;
  box-shadow: none !important;
}
html.xhs-stealth-dark section.note-item:hover,
html.xhs-stealth-dark section.note-item.xhs-stealth-doc:hover {
  background: var(--dk-body-block) !important;
  border-color: var(--dk-border-strong) !important;
}
html.xhs-stealth-dark section.note-item a.title,
html.xhs-stealth-dark section.note-item .title {
  color: var(--dk-text) !important;
  -webkit-text-fill-color: var(--dk-text) !important;
}
html.xhs-stealth-dark section.note-item a.title:hover,
html.xhs-stealth-dark section.note-item .title:hover {
  color: var(--dk-accent) !important;
  -webkit-text-fill-color: var(--dk-accent) !important;
}
html.xhs-stealth-dark section.note-item a.title[data-xhs-empty="1"],
html.xhs-stealth-dark section.note-item .title[data-xhs-empty="1"] {
  color: var(--dk-text-2) !important;
  -webkit-text-fill-color: var(--dk-text-2) !important;
}
html.xhs-stealth-dark section.note-item .author-wrapper,
html.xhs-stealth-dark section.note-item .author-wrapper .author,
html.xhs-stealth-dark section.note-item .author-wrapper .author .name,
html.xhs-stealth-dark section.note-item .author-wrapper .name,
html.xhs-stealth-dark section.note-item .author-wrapper .like-wrapper,
html.xhs-stealth-dark section.note-item .author-wrapper .like-wrapper .count {
  color: var(--dk-text-2) !important;
  -webkit-text-fill-color: var(--dk-text-2) !important;
}
html.xhs-stealth-dark section.note-item a.cover,
html.xhs-stealth-dark section.note-item .cover {
  border-color: var(--dk-border) !important;
  background: var(--dk-surface) !important;
}
html.xhs-stealth-dark .xhs-stealth-thumb-fallback {
  background: var(--dk-surface) !important;
  color: var(--dk-text-2) !important;
}
html.xhs-stealth-dark .xhs-stealth-home-count { color: var(--dk-text-2) !important; -webkit-text-fill-color: var(--dk-text-2) !important; }
html.xhs-stealth-dark .xhs-stealth-load-more {
  background: var(--dk-surface) !important;
  border-color: var(--dk-border) !important;
  color: var(--dk-text) !important;
  -webkit-text-fill-color: var(--dk-text) !important;
}
html.xhs-stealth-dark .xhs-stealth-load-more:hover:not(:disabled) {
  background: var(--dk-badge-bg) !important;
  border-color: var(--dk-badge-border) !important;
  color: var(--dk-accent-strong) !important;
}

/* 深色下拉面板、chips、联想词 */
html.xhs-stealth-dark .ai-dropdown-panel,
html.xhs-stealth-dark .sug-container-wrapper,
html.xhs-stealth-dark #xhs-stealth-history-panel {
  background: var(--dk-panel) !important;
  border-color: var(--dk-border) !important;
  box-shadow: 0 10px 28px rgba(0, 0, 0, .45), 0 1px 3px rgba(0, 0, 0, .35) !important;
  color: var(--dk-text) !important;
}
html.xhs-stealth-dark .sug-box > .header,
html.xhs-stealth-dark .sug-box .header,
html.xhs-stealth-dark .ai-dropdown-panel .header { color: var(--dk-text-2) !important; }
html.xhs-stealth-dark .sug-box > .header *,
html.xhs-stealth-dark .sug-box .header *,
html.xhs-stealth-dark .ai-dropdown-panel .header * {
  color: var(--dk-text-2) !important;
  -webkit-text-fill-color: var(--dk-text-2) !important;
}
html.xhs-stealth-dark .sug-item { color: var(--dk-text) !important; }
html.xhs-stealth-dark .sug-item:hover,
html.xhs-stealth-dark .sug-item.active { background: var(--dk-surface) !important; }
html.xhs-stealth-dark .sug-text,
html.xhs-stealth-dark .sug-text-wrapper,
html.xhs-stealth-dark .sug-item span,
html.xhs-stealth-dark .sug-item div,
html.xhs-stealth-dark .sug-box .sug-text-wrapper span,
html.xhs-stealth-dark .sug-item .sug-text-wrapper span:not(.highlight),
html.xhs-stealth-dark .sug-box > .header span,
html.xhs-stealth-dark .ai-dropdown-panel .sug-item span {
  color: #c9d1d9 !important;
  -webkit-text-fill-color: #c9d1d9 !important;
  opacity: 1 !important;
}
html.xhs-stealth-dark .sug-item .highlight,
html.xhs-stealth-dark .sug-text-wrapper .highlight,
html.xhs-stealth-dark .sug-box .highlight,
html.xhs-stealth-dark .sug-box .sug-text-wrapper span.highlight,
html.xhs-stealth-dark .ai-dropdown-panel .highlight,
html.xhs-stealth-dark [class*="sug"] .highlight {
  color: var(--dk-accent) !important;
  -webkit-text-fill-color: var(--dk-accent) !important;
  font-weight: 600 !important;
  opacity: 1 !important;
}
html.xhs-stealth-dark .xhs-stealth-panel-head {
  color: var(--dk-text-2) !important;
  -webkit-text-fill-color: var(--dk-text-2) !important;
}
html.xhs-stealth-dark .xhs-stealth-clear-history { color: var(--dk-accent) !important; -webkit-text-fill-color: var(--dk-accent) !important; }
html.xhs-stealth-dark .xhs-history-chip,
html.xhs-stealth-dark .xhs-guess-chip {
  background: var(--dk-surface) !important;
  border-color: var(--dk-border) !important;
  color: var(--dk-text) !important;
  -webkit-text-fill-color: var(--dk-text) !important;
}
html.xhs-stealth-dark .xhs-history-chip:hover,
html.xhs-stealth-dark .xhs-guess-chip:hover {
  background: var(--dk-badge-bg) !important;
  border-color: var(--dk-badge-border) !important;
  color: var(--dk-accent-strong) !important;
  -webkit-text-fill-color: var(--dk-accent-strong) !important;
}
html.xhs-stealth-dark .xhs-stealth-empty-history { color: var(--dk-text-2) !important; }

/* 深色阅读器 */
html.xhs-stealth-dark .note-detail-mask { background: rgba(1, 4, 9, .72) !important; }
html.xhs-stealth-dark #noteContainer.note-container {
  background: var(--dk-panel) !important;
  border-color: var(--dk-border) !important;
  box-shadow: 0 22px 60px rgba(0, 0, 0, .55) !important;
}
html.xhs-stealth-dark .xhs-stealth-reader-head {
  background: var(--dk-panel) !important;
  border-bottom-color: var(--dk-border) !important;
}
html.xhs-stealth-dark .xhs-stealth-reader-title { color: var(--dk-text) !important; }
html.xhs-stealth-dark .xhs-stealth-reader-title svg { color: var(--dk-accent) !important; }
html.xhs-stealth-dark .xhs-stealth-reader-badge {
  background: var(--dk-badge-bg) !important;
  border-color: var(--dk-badge-border) !important;
  color: var(--dk-accent-strong) !important;
}
html.xhs-stealth-dark .xhs-stealth-close-btn,
html.xhs-stealth-dark .xhs-stealth-toggle-media {
  background: var(--dk-surface) !important;
  border-color: var(--dk-border) !important;
  color: var(--dk-text) !important;
  -webkit-text-fill-color: var(--dk-text) !important;
}
html.xhs-stealth-dark .xhs-stealth-close-btn:hover,
html.xhs-stealth-dark .xhs-stealth-toggle-media:hover {
  background: var(--dk-badge-bg) !important;
  border-color: var(--dk-badge-border) !important;
  color: var(--dk-accent-strong) !important;
  -webkit-text-fill-color: var(--dk-accent-strong) !important;
}
html.xhs-stealth-dark #noteContainer .media-container { background: var(--dk-bg) !important; }
html.xhs-stealth-dark #noteContainer .interaction-container { background: var(--dk-panel) !important; }
html.xhs-stealth-dark #noteContainer .note-scroller {
  background: var(--dk-panel) !important;
  color: var(--dk-text) !important;
  scrollbar-color: #484f58 transparent !important;
}
html.xhs-stealth-dark #noteContainer #detail-title.title,
html.xhs-stealth-dark #noteContainer .note-content > .title {
  color: var(--dk-text) !important;
  -webkit-text-fill-color: var(--dk-text) !important;
}
html.xhs-stealth-dark #noteContainer #detail-title.xhs-stealth-untitled::before,
html.xhs-stealth-dark #noteContainer .note-content > .title.xhs-stealth-untitled::before { color: var(--dk-text-2) !important; }
html.xhs-stealth-dark #noteContainer #detail-desc.desc,
html.xhs-stealth-dark #noteContainer #detail-desc .note-text,
html.xhs-stealth-dark #noteContainer #detail-desc .note-text span,
html.xhs-stealth-dark #noteContainer #detail-desc.desc span {
  color: var(--dk-text) !important;
  -webkit-text-fill-color: var(--dk-text) !important;
}
html.xhs-stealth-dark #noteContainer #detail-desc a.tag,
html.xhs-stealth-dark #noteContainer #detail-desc a#hash-tag,
html.xhs-stealth-dark #noteContainer #detail-desc a.note-content-user {
  color: var(--dk-accent) !important;
  -webkit-text-fill-color: var(--dk-accent) !important;
}
html.xhs-stealth-dark #noteContainer .bottom-container .date {
  color: var(--dk-text-2) !important;
  -webkit-text-fill-color: var(--dk-text-2) !important;
}
html.xhs-stealth-dark #noteContainer .divider.interaction-divider { background: var(--dk-border) !important; }
html.xhs-stealth-dark #noteContainer .comments-el .total {
  color: var(--dk-text-2) !important;
  border-bottom-color: var(--dk-border) !important;
  -webkit-text-fill-color: var(--dk-text-2) !important;
}
html.xhs-stealth-dark #noteContainer .parent-comment { border-bottom-color: var(--dk-border) !important; }
html.xhs-stealth-dark #noteContainer .comment-item .avatar { background: var(--dk-surface) !important; }
html.xhs-stealth-dark #noteContainer .comment-item .author-wrapper .name,
html.xhs-stealth-dark #noteContainer .comment-item .author-wrapper .nickname,
html.xhs-stealth-dark #noteContainer .comment-item .author .name {
  background: var(--dk-badge-bg) !important;
  border-color: var(--dk-badge-border) !important;
  color: var(--dk-accent-strong) !important;
  -webkit-text-fill-color: var(--dk-accent-strong) !important;
}
html.xhs-stealth-dark #noteContainer .comment-item .tag.xhs-tag-author,
html.xhs-stealth-dark #noteContainer .comment-item .tag {
  background: var(--dk-surface) !important;
  border-color: var(--dk-border-strong) !important;
  color: #c9d1d9 !important;
  -webkit-text-fill-color: #c9d1d9 !important;
}
html.xhs-stealth-dark #noteContainer .comment-item .content {
  background: var(--dk-body-block) !important;
  border-left-color: var(--dk-body-rail) !important;
  color: var(--dk-text) !important;
  -webkit-text-fill-color: var(--dk-text) !important;
}
html.xhs-stealth-dark #noteContainer .comment-item .content .note-text,
html.xhs-stealth-dark #noteContainer .comment-item .content .note-text span,
html.xhs-stealth-dark #noteContainer .comment-item .content span {
  color: var(--dk-text) !important;
  -webkit-text-fill-color: var(--dk-text) !important;
}
html.xhs-stealth-dark #noteContainer .comment-item .content a.note-content-user,
html.xhs-stealth-dark #noteContainer .comment-item .content .nickname,
html.xhs-stealth-dark #noteContainer .reply-container .nickname,
html.xhs-stealth-dark #noteContainer .content .nickname {
  color: var(--dk-accent) !important;
  -webkit-text-fill-color: var(--dk-accent) !important;
  opacity: 1 !important;
}
html.xhs-stealth-dark #noteContainer .comment-item .info,
html.xhs-stealth-dark #noteContainer .comment-item .info .date,
html.xhs-stealth-dark #noteContainer .comment-item .info .date span,
html.xhs-stealth-dark #noteContainer .comment-item .info .location {
  color: var(--dk-text-2) !important;
  -webkit-text-fill-color: var(--dk-text-2) !important;
}
html.xhs-stealth-dark #noteContainer .comment-item .like .like-wrapper,
html.xhs-stealth-dark #noteContainer .comment-item .like .like-icon,
html.xhs-stealth-dark #noteContainer .comment-item .like .count,
html.xhs-stealth-dark #noteContainer .comment-item .reply,
html.xhs-stealth-dark #noteContainer .comment-item .reply .reply-icon,
html.xhs-stealth-dark #noteContainer .comment-item .reply .count {
  color: var(--dk-text-2) !important;
  -webkit-text-fill-color: var(--dk-text-2) !important;
}
html.xhs-stealth-dark #noteContainer .comment-item .reply:hover,
html.xhs-stealth-dark #noteContainer .comment-item .reply:hover .count,
html.xhs-stealth-dark #noteContainer .comment-item .reply:hover .reply-icon {
  color: var(--dk-accent) !important;
  -webkit-text-fill-color: var(--dk-accent) !important;
}
html.xhs-stealth-dark #noteContainer .reply-container { border-left-color: var(--dk-border) !important; }
html.xhs-stealth-dark #noteContainer .interactions.engage-bar {
  background: var(--dk-panel) !important;
  border-top-color: var(--dk-border) !important;
}
html.xhs-stealth-dark #noteContainer .engage-bar:not(.interactions) .input-box {
  background: var(--dk-bg) !important;
  border-color: var(--dk-border) !important;
  box-shadow: none !important;
}
html.xhs-stealth-dark #noteContainer .engage-bar:not(.interactions) .input-box:focus-within {
  background: var(--dk-bg) !important;
  border-color: var(--dk-accent) !important;
  box-shadow: 0 0 0 3px rgba(88, 166, 255, .16) !important;
}
html.xhs-stealth-dark #noteContainer #content-textarea.content-input {
  color: var(--dk-text) !important;
  caret-color: var(--dk-accent) !important;
  -webkit-text-fill-color: var(--dk-text) !important;
}
html.xhs-stealth-dark #noteContainer #content-textarea.content-input:empty::before,
html.xhs-stealth-dark #noteContainer #content-textarea.content-input.xhs-stealth-empty-input::before {
  color: var(--dk-text-2) !important;
  -webkit-text-fill-color: var(--dk-text-2) !important;
}
html.xhs-stealth-dark .xhs-stealth-reply-head {
  background: var(--dk-panel) !important;
  border-color: var(--dk-border) !important;
}
html.xhs-stealth-dark .xhs-stealth-reply-label {
  color: var(--dk-text-2) !important;
  -webkit-text-fill-color: var(--dk-text-2) !important;
}
html.xhs-stealth-dark .xhs-stealth-reply-name {
  color: var(--dk-accent-strong) !important;
  -webkit-text-fill-color: var(--dk-accent-strong) !important;
}
html.xhs-stealth-dark .xhs-stealth-reply-quote {
  background: var(--dk-bg) !important;
  border-left-color: var(--dk-border-strong) !important;
  color: var(--dk-text) !important;
  -webkit-text-fill-color: var(--dk-text) !important;
}
html.xhs-stealth-dark .xhs-stealth-reply-quote * {
  color: var(--dk-text) !important;
  opacity: 1 !important;
  -webkit-text-fill-color: var(--dk-text) !important;
}
html.xhs-stealth-dark #noteContainer .engage-bar:not(.interactions) .btn.submit {
  background: var(--dk-badge-border) !important;
  border-color: var(--dk-badge-border) !important;
  color: #ffffff !important;
  -webkit-text-fill-color: #ffffff !important;
}
html.xhs-stealth-dark #noteContainer .engage-bar:not(.interactions) .btn.submit.gray,
html.xhs-stealth-dark #noteContainer .engage-bar:not(.interactions) .btn.submit:disabled,
html.xhs-stealth-dark #noteContainer .engage-bar:not(.interactions) .btn.submit.xhs-stealth-send-disabled {
  background: var(--dk-surface) !important;
  border-color: var(--dk-border) !important;
  color: var(--dk-text-2) !important;
  -webkit-text-fill-color: var(--dk-text-2) !important;
  opacity: 1 !important;
}
html.xhs-stealth-dark #noteContainer .engage-bar:not(.interactions) .btn.cancel {
  background: var(--dk-surface) !important;
  border-color: var(--dk-border) !important;
  color: var(--dk-text) !important;
  -webkit-text-fill-color: var(--dk-text) !important;
}
html.xhs-stealth-dark #noteContainer .engage-bar:not(.interactions) .btn.cancel:hover {
  background: var(--dk-border) !important;
}

/* ===== 深色模式：新版 AI 顶栏 / V2 搜索框 / 新布局 ===== */
html.xhs-stealth-dark .ai-header-container {
  background: var(--dk-panel) !important;
  background-image: none !important;
  border-bottom-color: var(--dk-border) !important;
}
html.xhs-stealth-dark .ai-header-container .search-area-in-header { background: transparent !important; }
html.xhs-stealth-dark .ai-header-container .input-box textarea.textarea,
html.xhs-stealth-dark .input-box.search-box-in-content textarea.textarea {
  color: var(--dk-text) !important;
  -webkit-text-fill-color: var(--dk-text) !important;
  caret-color: var(--dk-accent) !important;
}
html.xhs-stealth-dark .ai-header-container .input-box textarea.textarea::placeholder,
html.xhs-stealth-dark .input-box.search-box-in-content textarea.textarea::placeholder {
  color: var(--dk-text-2) !important;
  -webkit-text-fill-color: var(--dk-text-2) !important;
}
html.xhs-stealth-dark .ai-header-container .input-box .single-line-clear-btn,
html.xhs-stealth-dark .ai-header-container .input-box .single-line-clear-btn svg {
  color: var(--dk-text-2) !important;
  fill: currentColor !important;
}
html.xhs-stealth-dark .ai-header-container .input-box .single-line-clear-btn:hover,
html.xhs-stealth-dark .ai-header-container .input-box .single-line-search-btn:hover { background: var(--dk-surface) !important; }
html.xhs-stealth-dark .ai-header-container .input-box .single-line-search-icon {
  filter: grayscale(1) brightness(1.8) !important;
  opacity: .8 !important;
}
html.xhs-stealth-dark .ai-header-container .input-box .single-line-search-btn::before {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238b949e' stroke-width='2' stroke-linecap='round'%3E%3Ccircle cx='11' cy='11' r='7'/%3E%3Cpath d='m20 20-3.6-3.6'/%3E%3C/svg%3E") !important;
  opacity: .95 !important;
}
html.xhs-stealth-dark .ai-dropdown-panel .sug-item .sug-text,
html.xhs-stealth-dark .ai-dropdown-panel .sug-item .sug-text span {
  color: var(--dk-text) !important;
  -webkit-text-fill-color: var(--dk-text) !important;
}
html.xhs-stealth-dark .ai-dropdown-panel.xhs-stealth-has-history > *:not(.xhs-stealth-ai-history) { display: none !important; }
html.xhs-stealth-dark #exploreFeeds { background: transparent !important; }
html.xhs-stealth-dark:root,
html.xhs-stealth-dark:root body,
html.xhs-stealth-dark:root body.ai-layout-active,
html.xhs-stealth-dark:root #app,
html.xhs-stealth-dark:root #app.ai-layout-active,
html.xhs-stealth-dark body #app #global.layout,
html.xhs-stealth-dark body #app #global.layout.limit,
html.xhs-stealth-dark body #app #global.layout.ai-layout,
html.xhs-stealth-dark body .layout.ai-layout {
  background: var(--dk-bg) !important;
  color: var(--dk-text) !important;
}
html.xhs-stealth-dark .header-dual.header-dual-wide { background: var(--dk-panel) !important; }
html.xhs-stealth-dark #channel-container .channel .channel-content {
  color: var(--dk-text-2) !important;
  -webkit-text-fill-color: var(--dk-text-2) !important;
}
html.xhs-stealth-dark #channel-container .channel:hover { background: var(--dk-surface) !important; }
html.xhs-stealth-dark #channel-container .channel:hover .channel-content {
  color: var(--dk-text) !important;
  -webkit-text-fill-color: var(--dk-text) !important;
}
html.xhs-stealth-dark #channel-container .channel:has(.channel-content.active),
html.xhs-stealth-dark #channel-container .channel.active {
  background: var(--dk-badge-bg) !important;
  border-color: var(--dk-badge-border) !important;
}
html.xhs-stealth-dark #channel-container .channel:has(.channel-content.active) .channel-content,
html.xhs-stealth-dark #channel-container .channel .channel-content.active {
  color: var(--dk-accent-strong) !important;
  -webkit-text-fill-color: var(--dk-accent-strong) !important;
}

/* ===== 深色模式：搜索结果页（新版 AI 搜索布局）与批注删除入口 ===== */
html.xhs-stealth-dark .ai-feeds-page {
  background: var(--dk-bg) !important;
  color: var(--dk-text) !important;
}
html.xhs-stealth-dark .ai-feeds-page .search-layout { background: transparent !important; color: var(--dk-text) !important; }
html.xhs-stealth-dark .ai-feeds-page .search-layout__top #channel-container .channel { color: var(--dk-text-2) !important; }
html.xhs-stealth-dark .ai-feeds-page .search-layout__top #channel-container .channel .channel-content {
  color: var(--dk-text-2) !important;
  -webkit-text-fill-color: var(--dk-text-2) !important;
}
html.xhs-stealth-dark .ai-feeds-page .search-layout__top #channel-container .channel:hover { background: var(--dk-surface) !important; }
html.xhs-stealth-dark .ai-feeds-page .search-layout__top #channel-container .channel:hover .channel-content {
  color: var(--dk-text) !important;
  -webkit-text-fill-color: var(--dk-text) !important;
}
html.xhs-stealth-dark .ai-feeds-page .search-layout__top #channel-container .channel:has(.channel-content.active),
html.xhs-stealth-dark .ai-feeds-page .search-layout__top #channel-container .channel.active {
  background: var(--dk-badge-bg) !important;
  border-color: var(--dk-badge-border) !important;
}
html.xhs-stealth-dark .ai-feeds-page .search-layout__top #channel-container .channel:has(.channel-content.active) .channel-content,
html.xhs-stealth-dark .ai-feeds-page .search-layout__top #channel-container .channel .channel-content.active {
  color: var(--dk-accent-strong) !important;
  -webkit-text-fill-color: var(--dk-accent-strong) !important;
}
html.xhs-stealth-dark .ai-feeds-page .search-layout__top .filter {
  background: var(--dk-panel) !important;
  border-color: var(--dk-border) !important;
  color: var(--dk-text-2) !important;
}
html.xhs-stealth-dark .ai-feeds-page .search-layout__top .filter:hover {
  background: var(--dk-surface) !important;
  border-color: var(--dk-border-strong) !important;
  color: var(--dk-text) !important;
}
html.xhs-stealth-dark .ai-feeds-page .search-layout__top .filter svg,
html.xhs-stealth-dark .ai-feeds-page .search-layout__top .filter .filter-icon { color: var(--dk-text-2) !important; }
html.xhs-stealth-dark .ai-feeds-page .reds-sticky { background: transparent !important; }
html.xhs-stealth-dark .ai-feeds-page .reds-sticky button.tab {
  background: var(--dk-panel) !important;
  border-color: var(--dk-border) !important;
  color: var(--dk-text-2) !important;
  -webkit-text-fill-color: var(--dk-text-2) !important;
}
html.xhs-stealth-dark .ai-feeds-page .reds-sticky button.tab:hover {
  background: var(--dk-surface) !important;
  color: var(--dk-text) !important;
  -webkit-text-fill-color: var(--dk-text) !important;
}
html.xhs-stealth-dark .ai-feeds-page .reds-sticky button.tab.active {
  background: var(--dk-badge-bg) !important;
  border-color: var(--dk-badge-border) !important;
  color: var(--dk-accent-strong) !important;
  -webkit-text-fill-color: var(--dk-accent-strong) !important;
}
html.xhs-stealth-dark .ai-feeds-page .search-layout .feeds-container > section.note-item {
  background: var(--dk-panel) !important;
  border-color: var(--dk-border) !important;
}
html.xhs-stealth-dark .ai-feeds-page .search-layout .feeds-container > section.note-item:hover {
  background: var(--dk-body-block) !important;
  border-color: var(--dk-border-strong) !important;
}
html.xhs-stealth-dark .ai-feeds-page .search-layout .feeds-container > section.note-item .footer > .title {
  color: var(--dk-text) !important;
  -webkit-text-fill-color: var(--dk-text) !important;
}
html.xhs-stealth-dark .ai-feeds-page .search-layout .feeds-container > section.note-item .footer > .title:hover {
  color: var(--dk-accent) !important;
  -webkit-text-fill-color: var(--dk-accent) !important;
}
html.xhs-stealth-dark .ai-feeds-page .search-layout .feeds-container > section.note-item .card-bottom-wrapper,
html.xhs-stealth-dark .ai-feeds-page .search-layout .feeds-container > section.note-item .card-bottom-wrapper .author,
html.xhs-stealth-dark .ai-feeds-page .search-layout .feeds-container > section.note-item .card-bottom-wrapper .name,
html.xhs-stealth-dark .ai-feeds-page .search-layout .feeds-container > section.note-item .card-bottom-wrapper .like-wrapper,
html.xhs-stealth-dark .ai-feeds-page .search-layout .feeds-container > section.note-item .card-bottom-wrapper .like-wrapper .count {
  color: var(--dk-text-2) !important;
  -webkit-text-fill-color: var(--dk-text-2) !important;
}
html.xhs-stealth-dark .ai-feeds-page .search-layout .feeds-container > section.note-item .card-bottom-wrapper .like-wrapper .count::before {
  color: var(--dk-text-2) !important;
  -webkit-text-fill-color: var(--dk-text-2) !important;
  opacity: .75 !important;
}
html.xhs-stealth-dark .ai-feeds-page .search-layout .feeds-container > section.note-item a.cover,
html.xhs-stealth-dark .ai-feeds-page .search-layout .feeds-container > section.note-item .cover {
  background: var(--dk-surface) !important;
  border-color: var(--dk-border) !important;
}
html.xhs-stealth-dark .ai-feeds-page .reds-sticky .tab-scroll-container .btn-next .icon,
html.xhs-stealth-dark .ai-feeds-page .reds-sticky .tab-scroll-container .btn-prev .icon {
  background: var(--dk-panel) !important;
  background-color: var(--dk-panel) !important;
  border-color: var(--dk-border) !important;
  color: var(--dk-text-2) !important;
  box-shadow: 0 1px 2px rgba(1, 4, 9, .4) !important;
}
html.xhs-stealth-dark .ai-feeds-page .reds-sticky .tab-scroll-container .btn-next .icon svg,
html.xhs-stealth-dark .ai-feeds-page .reds-sticky .tab-scroll-container .btn-prev .icon svg {
  color: var(--dk-text-2) !important;
  fill: var(--dk-text-2) !important;
}
html.xhs-stealth-dark .ai-feeds-page .floating-btn-sets .back-top .btn-wrapper {
  background: var(--dk-panel) !important;
  border-color: var(--dk-border) !important;
  color: var(--dk-text-2) !important;
  box-shadow: 0 1px 2px rgba(1, 4, 9, .4) !important;
}
html.xhs-stealth-dark .ai-feeds-page .floating-btn-sets .back-top .btn-wrapper:hover {
  background: var(--dk-body-block) !important;
  border-color: var(--dk-border-strong) !important;
  color: var(--dk-text) !important;
}
html.xhs-stealth-dark .ai-feeds-page .floating-btn-sets .back-top .tip-container {
  background: var(--dk-panel) !important;
  color: var(--dk-text) !important;
  border: 1px solid var(--dk-border) !important;
}
html.xhs-stealth-dark .ai-feeds-page .floating-btn-sets .back-top .tip-container .tip-text { color: var(--dk-text) !important; }
html.xhs-stealth-dark #noteContainer .comment-item .xhs-stealth-del-comment {
  color: var(--dk-text-2) !important;
  -webkit-text-fill-color: var(--dk-text-2) !important;
}
html.xhs-stealth-dark #noteContainer .comment-item .xhs-stealth-del-comment:hover {
  color: #ff7b72 !important;
  -webkit-text-fill-color: #ff7b72 !important;
}
`;

  // ---------------------------------------------------------------------------
  // 工具函数
  // ---------------------------------------------------------------------------

  function logErr(err) {
    try { console.warn('[知识库伪装]', err); } catch (e) {}
  }

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    var rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    var cs = window.getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity || '1') > 0;
  }

  function setTextIfChanged(el, text) {
    if (!el) return false;
    if (el.textContent !== text) {
      el.textContent = text;
      return true;
    }
    return false;
  }

  function setAttrIfChanged(el, name, value) {
    if (!el) return false;
    if (el.getAttribute(name) !== value) {
      el.setAttribute(name, value);
      return true;
    }
    return false;
  }

  function toggleClass(el, name, force) {
    if (!el) return;
    var has = el.classList.contains(name);
    if (force === undefined) {
      if (!has) el.classList.add(name);
    } else if (force && !has) {
      el.classList.add(name);
    } else if (!force && has) {
      el.classList.remove(name);
    }
  }

  function readDarkPref() {
    try {
      var raw = window.localStorage.getItem(DARK_STORAGE_KEY);
      if (raw === '1') return { value: true, stored: true };
      if (raw === '0') return { value: false, stored: true };
    } catch (e) {}
    var prefers = false;
    try {
      prefers = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    } catch (e) {}
    return { value: prefers, stored: false };
  }

  function readStoredDark() {
    try {
      var raw = window.localStorage.getItem(DARK_STORAGE_KEY);
      if (raw === '1') return true;
      if (raw === '0') return false;
    } catch (e) {}
    return null;
  }

  function saveDarkPref(on) {
    try { window.localStorage.setItem(DARK_STORAGE_KEY, on ? '1' : '0'); } catch (e) {}
  }

  function readHistory() {
    try {
      var raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
      if (raw === null) {
        try { window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(DEFAULT_HISTORY)); } catch (e) {}
        return DEFAULT_HISTORY.slice();
      }
      var parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        var list = parsed.filter(function (x) { return typeof x === 'string' && x.trim(); }).slice(0, 10);
        var cleared = false;
        try { cleared = window.localStorage.getItem(HISTORY_CLEARED_KEY) === '1'; } catch (e2) {}
        // 旧版本遗留的空数组 []（未记录主动清空）自动回填默认历史；只有用户点过「清空」才保持为空
        if (!list.length && !cleared) {
          list = DEFAULT_HISTORY.slice();
          try { window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(list)); } catch (e3) {}
        }
        return list;
      }
    } catch (e) {}
    return DEFAULT_HISTORY.slice();
  }

  function rememberSearch(query) {
    var q = String(query || '').replace(/\s+/g, ' ').trim();
    if (!q) return;
    var current = readHistory();
    var wasCleared = false;
    try { wasCleared = window.localStorage.getItem(HISTORY_CLEARED_KEY) === '1'; } catch (e0) {}
    if (current[0] === q && !wasCleared) return;
    var list = current.filter(function (x) { return x !== q; });
    list.unshift(q);
    list = list.slice(0, 10);
    try {
      window.localStorage.removeItem(HISTORY_CLEARED_KEY);
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(list));
    } catch (e) {}
    if (state.historyPanelKey && state.historyPanelKey.indexOf(q) === -1) {
      updateHistoryPanel(true);
    }
  }

  function isHomePage() {
    var p = location.pathname;
    return p === '/' || p === '/explore' || p === '/explore/';
  }

  function isExploreContext() {
    var p = location.pathname;
    return p === '/' || p.indexOf('/explore') === 0;
  }

  function isSearchPage() {
    return location.pathname.indexOf('/search_result') === 0 || location.pathname.indexOf('/search') === 0;
  }

  function safeDecodeKeyword(raw) {
    var cur = String(raw == null ? '' : raw).replace(/\+/g, ' ');
    for (var i = 0; i < 3; i++) {
      if (cur.indexOf('%') === -1) break;
      try {
        var next = decodeURIComponent(cur);
        if (next === cur) break;
        cur = next;
      } catch (e) {
        // 可能是 %25E7... 双重编码，先只还原 %25 再继续尝试
        try {
          var partial = cur.replace(/%25([0-9a-fA-F]{2})/g, '%$1');
          if (partial === cur) break;
          cur = decodeURIComponent(partial);
        } catch (e2) { break; }
      }
    }
    return cur.replace(/\s+/g, ' ').trim();
  }

  function getSearchKeywordFromUrl() {
    try {
      var params = new URLSearchParams(location.search);
      var raw = params.get('keyword') || params.get('q') || params.get('query') || '';
      return safeDecodeKeyword(raw);
    } catch (e) { return ''; }
  }

  function recordSearchFromUrl() {
    if (!state.enabled) return;
    if (!isSearchPage()) {
      if (state.lastRecordedSearchUrl) state.lastRecordedSearchUrl = '';
      return;
    }
    var q = getSearchKeywordFromUrl();
    if (!q) return;
    var urlKey = location.pathname + location.search;
    if (state.lastRecordedSearchUrl === urlKey) return;
    state.lastRecordedSearchUrl = urlKey;
    rememberSearch(q);
  }

  // ---------------------------------------------------------------------------
  // 注入样式、深色模式
  // ---------------------------------------------------------------------------

  function injectStyle() {
    if (!state.enabled) return;
    var style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = CSS;
      var head = document.head || document.documentElement;
      if (head) head.appendChild(style);
    } else if (style.textContent !== CSS) {
      style.textContent = CSS;
    }
  }

  function applyDarkClass() {
    var root = document.documentElement;
    if (!root) return;
    var should = !!(state.enabled && state.dark);
    if (should && !root.classList.contains('xhs-stealth-dark')) {
      root.classList.add('xhs-stealth-dark');
    } else if (!should && root.classList.contains('xhs-stealth-dark')) {
      root.classList.remove('xhs-stealth-dark');
    }
  }

  function setDark(on, opts) {
    opts = opts || {};
    var next = !!on;
    var changed = state.dark !== next;
    state.dark = next;
    if (opts.persist !== false) saveDarkPref(next);
    applyDarkClass();
    updateDarkButton(true);
    if (changed) scheduleSweep(30);
  }

  function toggleDark() {
    if (!state.enabled) return state.dark;
    setDark(!state.dark);
    return state.dark;
  }

  function isDark() {
    return !!state.dark;
  }

  // ---------------------------------------------------------------------------
  // 标题与 favicon 防篡改
  // ---------------------------------------------------------------------------

  function desiredTitle() {
    var note = document.querySelector('#noteContainer');
    if (note) {
      var titleEl = note.querySelector('#detail-title, .note-content > .title');
      var text = titleEl ? (titleEl.textContent || '').replace(/\s+/g, ' ').trim() : '';
      return (text || UNTITLED_DOC) + ' - 知识库';
    }
    if (isSearchPage()) {
      var kw = getSearchKeywordFromUrl();
      if (!kw && state.searchInput) kw = (getInputValue(state.searchInput) || '').trim();
      return (kw || '文档检索') + ' - 知识库';
    }
    return HOME_TITLE;
  }

  function fixTitle() {
    if (!state.enabled || !document.documentElement) return;
    // 绑定 / 更新标题专用观察器
    var titleEl = document.querySelector('title');
    if (titleEl && state.titleEl !== titleEl) {
      if (state.titleObserver) state.titleObserver.disconnect();
      state.titleEl = titleEl;
      try {
        state.titleObserver = new MutationObserver(function () {
          if (!state.enabled || state.titleWriting) return;
          if (document.title !== desiredTitle()) fixTitle();
        });
        state.titleObserver.observe(titleEl, { childList: true, characterData: true, subtree: true });
      } catch (e) {}
    }
    var want = desiredTitle();
    if (document.title !== want) {
      if (!state.originalTitle && document.title) state.originalTitle = document.title;
      state.titleWriting = true;
      try { document.title = want; } catch (e) {}
      state.titleWriting = false;
    }
  }

  function fixFavicon() {
    if (!state.enabled || !document.documentElement) return;
    var head = document.head || document.documentElement;
    if (!head) return;

    if (state.originalIcons === null) {
      try {
        state.originalIcons = Array.prototype.map.call(
          document.querySelectorAll('link[rel]'),
          function (l) { return /icon/i.test(l.getAttribute('rel') || '') ? l.outerHTML : ''; }
        ).filter(Boolean);
      } catch (e) { state.originalIcons = []; }
    }

    var own = document.getElementById(FAVICON_ID);
    if (!own || own.tagName !== 'LINK') {
      if (own && own.parentNode) own.parentNode.removeChild(own);
      own = document.createElement('link');
      own.id = FAVICON_ID;
      own.setAttribute('rel', 'icon');
      own.setAttribute('type', 'image/svg+xml');
      own.setAttribute('href', FAVICON_HREF);
      head.appendChild(own);
    } else {
      if (own.getAttribute('rel') !== 'icon') own.setAttribute('rel', 'icon');
      if (own.getAttribute('type') !== 'image/svg+xml') own.setAttribute('type', 'image/svg+xml');
      if (own.getAttribute('href') !== FAVICON_HREF) own.setAttribute('href', FAVICON_HREF);
    }

    // 移除非自身的所有 icon / shortcut icon / apple-touch-icon / mask-icon
    var links = document.querySelectorAll('link[rel]');
    for (var i = 0; i < links.length; i++) {
      var link = links[i];
      if (link === own) continue;
      var rel = (link.getAttribute('rel') || '').toLowerCase();
      if (rel.indexOf('icon') !== -1) {
        if (link.parentNode) link.parentNode.removeChild(link);
      }
    }

    // 强制把自身放到 <head> 末尾（仅在需要移动时移动，避免观察器死循环）
    if (own.parentNode !== head) {
      head.appendChild(own);
    } else if (own.nextElementSibling) {
      head.appendChild(own);
    }
  }

  // ---------------------------------------------------------------------------
  // 品牌块、深色按钮与顶栏
  // ---------------------------------------------------------------------------

  function getHeaderElement() {
    // 页面可能同时存在隐藏的旧版 header 与可见的新版 AI header：按优先级取第一个可见的
    var sels = ['.ai-header-container', '.header-dual', 'header.mask-paper', '.header-container'];
    var fallback = null;
    for (var s = 0; s < sels.length; s++) {
      var list = document.querySelectorAll(sels[s]);
      for (var i = 0; i < list.length; i++) {
        var el = list[i];
        if (!fallback) fallback = el;
        if (isVisible(el)) return el;
      }
    }
    return fallback;
  }

  function ensureBrand() {
    if (!state.enabled) return;
    var header = getHeaderElement();
    if (!header) return;
    var brand = document.getElementById(BRAND_ID);
    if (!brand) {
      brand = document.createElement('a');
      brand.id = BRAND_ID;
      brand.className = 'xhs-stealth-brand';
      brand.href = '/explore';
      brand.title = '知识库首页';
      brand.setAttribute('aria-label', '知识库 Docs');
      brand.innerHTML = DOC_ICON_SVG + '<span class="xhs-stealth-brand-name">知识库</span><span class="xhs-stealth-brand-sub">Docs</span>';
    }
    // 新版 AI header / .header-dual 直接把品牌块挂在自己身上（内部若嵌有旧版 header.mask-paper 往往是隐藏/被裁切的）
    var host = header;
    if (header.matches('.header-container')) {
      var inner = header.querySelector('header.mask-paper');
      if (inner && isVisible(inner)) host = inner;
    }
    if (brand.parentNode !== host) host.appendChild(brand);
    brand.style.removeProperty('display');
    brand.style.removeProperty('visibility');
  }

  function getVisibleSearchBox() {
    var candidates = [];
    var groups = [
      '.ai-header-container .input-box',
      '.header-dual .input-box',
      'header.mask-paper .input-box',
      '.header-container .input-box'
    ];
    for (var g = 0; g < groups.length; g++) {
      var list = document.querySelectorAll(groups[g]);
      for (var i = 0; i < list.length; i++) candidates.push(list[i]);
    }
    // 再补充 header 内的其它 input-box（不包含弹窗与批注栏）
    var all = document.querySelectorAll('.header-container .input-box, header .input-box');
    for (var j = 0; j < all.length; j++) {
      if (candidates.indexOf(all[j]) === -1) candidates.push(all[j]);
    }
    for (var k = 0; k < candidates.length; k++) {
      var box = candidates[k];
      if (box.closest('#noteContainer') || box.closest('.engage-bar') || box.closest('.login-container') || box.closest('.login-modal')) continue;
      if (isVisible(box)) return box;
    }
    return null;
  }

  function getSearchInputFromBox(box) {
    if (!box) return null;
    return box.querySelector('#search-input, input.search-input, textarea, input[type="search"], input[type="text"], [contenteditable="true"]');
  }

  function getVisibleSearchInput() {
    var box = getVisibleSearchBox();
    return getSearchInputFromBox(box);
  }

  function getInputValue(el) {
    if (!el) return '';
    if ('value' in el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return String(el.value || '');
    return String(el.textContent || '');
  }

  function setInputValue(el, value) {
    if (!el) return false;
    var v = String(value == null ? '' : value);
    try {
      if (el.tagName === 'TEXTAREA') {
        var taDesc = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
        if (taDesc && taDesc.set) taDesc.set.call(el, v); else el.value = v;
      } else if (el.tagName === 'INPUT') {
        var inDesc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
        if (inDesc && inDesc.set) inDesc.set.call(el, v); else el.value = v;
      } else {
        el.textContent = v;
      }
    } catch (e) {
      try { el.value = v; } catch (e2) { el.textContent = v; }
    }
    try { el.dispatchEvent(new Event('input', { bubbles: true, cancelable: false, composed: true })); } catch (e) {}
    try { el.dispatchEvent(new Event('change', { bubbles: true, cancelable: false })); } catch (e) {}
    return true;
  }

  function ensureDarkButton() {
    if (!state.enabled) return null;
    var btn = document.getElementById(DARK_BTN_ID);
    if (!btn) {
      btn = document.createElement('button');
      btn.id = DARK_BTN_ID;
      btn.type = 'button';
      btn.className = 'xhs-stealth-dark-btn';
      document.body.appendChild(btn);
    }
    if (!btn.parentNode) document.body.appendChild(btn);
    var iconState = state.dark ? 'sun' : 'moon';
    if (state.darkIconState !== iconState) {
      btn.innerHTML = state.dark ? SUN_SVG : MOON_SVG;
      state.darkIconState = iconState;
    }
    var label = state.dark ? '切换浅色模式 (Alt+M)' : '切换深色模式 (Alt+M)';
    if (btn.title !== label) btn.title = label;
    setAttrIfChanged(btn, 'aria-label', label);
    setAttrIfChanged(btn, 'aria-pressed', state.dark ? 'true' : 'false');
    return btn;
  }

  function updateDarkButton(force) {
    if (!state.enabled) return;
    var btn = ensureDarkButton();
    if (!btn) return;
    var box = getVisibleSearchBox();
    if (!box) {
      btn.style.display = 'none';
      return;
    }
    var rect = box.getBoundingClientRect();
    var width = 36;
    var left = Math.round(rect.right + 10);
    var maxLeft = window.innerWidth - width - 12;
    if (left > maxLeft) left = Math.max(12, maxLeft);
    var top = Math.round(rect.top + (rect.height - width) / 2);
    if (btn.style.left !== left + 'px') btn.style.left = left + 'px';
    if (btn.style.top !== top + 'px') btn.style.top = top + 'px';
    if (btn.style.display !== 'inline-flex') btn.style.display = 'inline-flex';
  }

  function updatePlaceholders() {
    if (!state.enabled) return;
    var inputs = document.querySelectorAll('header.mask-paper #search-input, header.mask-paper .search-input, .ai-header-container .input-box input, .ai-header-container .input-box textarea, .header-dual .input-box input, .header-dual .input-box textarea, .header-container .input-box #search-input');
    for (var i = 0; i < inputs.length; i++) {
      var el = inputs[i];
      if (el.closest('#noteContainer') || el.closest('.engage-bar')) continue;
      if (el.closest('.login-modal') || el.closest('.login-container')) continue;
      setAttrIfChanged(el, 'placeholder', SEARCH_PLACEHOLDER);
      if (el.getAttribute('aria-label') !== SEARCH_PLACEHOLDER) el.setAttribute('aria-label', SEARCH_PLACEHOLDER);
    }
  }

  function hideBrandNoise() {
    if (!state.enabled) return;
    // 额外隐藏顶栏/侧栏里带 AI 字样的入口
    var candidates = document.querySelectorAll('.side-bar *, .header-container [class*="ai"], .ai-header-container [class*="ai"], .header-dual [class*="ai"]');
    for (var i = 0; i < candidates.length; i++) {
      var el = candidates[i];
      if (!el || !el.classList) continue;
      if (el.matches('.ai-header-container, .ai-dropdown-panel, .xhs-stealth-brand, .xhs-stealth-dark-btn, .input-box, .input-box *')) continue;
      if (el.closest('#noteContainer') || el.closest('.sug-container-wrapper')) continue;
      var cls = typeof el.className === 'string' ? el.className : '';
      if (/ai-(entry|btn|panel|assistant|float|guide|skill|chat)/i.test(cls) || /^ai$/i.test(cls)) {
        toggleClass(el, 'xhs-stealth-hidden', true);
      }
    }
    // 隐藏包含备案号 / 版权信息的页脚，避免底部露出小红书字样
    var all = document.querySelectorAll('footer, .site-footer, .copyright, .icp, [class*="footer"]');
    for (var j = 0; j < all.length; j++) {
      var f = all[j];
      if (f.closest('.note-item') || f.closest('#noteContainer') || f.closest('.engage-bar') || f.closest('.xhs-stealth-doc-row')) continue;
      if (!f.classList.contains('xhs-stealth-hidden')) {
        var txt = (f.textContent || '').slice(0, 500);
        if (/沪ICP备|©\s*2014|营业执照|用户协议/.test(txt)) toggleClass(f, 'xhs-stealth-hidden', true);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 搜索下拉定位、历史记录面板与联想
  // ---------------------------------------------------------------------------

  function placePanelBelowBox(panel, box) {
    if (!panel || !box) return;
    var br = box.getBoundingClientRect();
    if (br.width <= 0) return;
    // 先设为 fixed，再读取 offsetParent 处理被 transform 祖先偏移的情况
    panel.style.setProperty('position', 'fixed', 'important');
    panel.style.setProperty('box-sizing', 'border-box', 'important');
    panel.style.setProperty('width', br.width + 'px', 'important');
    panel.style.setProperty('right', 'auto', 'important');
    panel.style.setProperty('z-index', '2000', 'important');
    var op = panel.offsetParent;
    var left = br.left;
    var top = br.bottom + 8;
    if (op && op !== document.documentElement && op !== document.body) {
      var or = op.getBoundingClientRect();
      var cs = window.getComputedStyle(op);
      var bl = parseFloat(cs.borderLeftWidth) || 0;
      var bt = parseFloat(cs.borderTopWidth) || 0;
      left -= (or.left + bl);
      top -= (or.top + bt);
    } else if (op === document.body) {
      var bcs = window.getComputedStyle(document.body);
      left -= (parseFloat(bcs.marginLeft) || 0) + (parseFloat(bcs.borderLeftWidth) || 0);
      top -= (parseFloat(bcs.marginTop) || 0) + (parseFloat(bcs.borderTopWidth) || 0);
    }
    left = Math.round(left * 100) / 100;
    top = Math.round(top * 100) / 100;
    panel.style.setProperty('left', left + 'px', 'important');
    panel.style.setProperty('top', top + 'px', 'important');
    var maxH = Math.max(140, Math.min(420, window.innerHeight - br.bottom - 24));
    panel.style.setProperty('max-height', maxH + 'px', 'important');
  }

  function getOpenNativePanels() {
    var list = [];
    var els = document.querySelectorAll('.ai-dropdown-panel, .sug-container-wrapper');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.closest('#noteContainer') || el.closest('.engage-bar')) continue;
      if (isVisible(el) && el.getBoundingClientRect().height > 0) list.push(el);
    }
    return list;
  }

  function buildHistorySectionHtml() {
    var history = readHistory();
    var html = '<div class="xhs-stealth-panel-head"><span>历史记录</span>' +
      (history.length ? '<button type="button" class="xhs-stealth-clear-history" data-xhs-clear-history="1">清空</button>' : '') +
      '</div><div class="xhs-stealth-chips xhs-stealth-history-chips">';
    if (history.length) {
      for (var i = 0; i < history.length; i++) {
        html += '<button type="button" class="xhs-history-chip" data-xhs-query="' + escapeAttr(history[i]) + '">' + escapeHtml(history[i]) + '</button>';
      }
    } else {
      html += '<span class="xhs-stealth-empty-history">暂无搜索记录</span>';
    }
    html += '</div><div class="xhs-stealth-panel-head"><span>猜你想搜</span></div><div class="xhs-stealth-chips xhs-stealth-guess-chips">';
    for (var j = 0; j < GUESS_SEARCHES.length; j++) {
      html += '<button type="button" class="xhs-guess-chip" data-xhs-query="' + escapeAttr(GUESS_SEARCHES[j]) + '">' + escapeHtml(GUESS_SEARCHES[j]) + '</button>';
    }
    html += '</div>';
    return html;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function escapeAttr(s) {
    return escapeHtml(s).replace(/\n/g, ' ');
  }

  function getHistoryPanel() {
    var p = document.getElementById(HISTORY_PANEL_ID);
    if (!p) {
      p = document.createElement('div');
      p.id = HISTORY_PANEL_ID;
      p.className = 'xhs-stealth-panel xhs-stealth-history-panel';
      p.setAttribute('role', 'listbox');
      document.body.appendChild(p);
    }
    return p;
  }

  function updateHistoryPanel(force) {
    var p = getHistoryPanel();
    var history = readHistory();
    var key = history.join('\u0001') + '\u0002' + GUESS_SEARCHES.join('\u0001');
    if (force || state.historyPanelKey !== key || !p.firstChild) {
      state.historyPanelKey = key;
      p.innerHTML = buildHistorySectionHtml();
    }
    return p;
  }

  function showHistoryPanel() {
    if (!state.enabled || !state.searchBox) return;
    var box = state.searchBox;
    var nativeAi = document.querySelector('.ai-dropdown-panel');
    if (nativeAi && isVisible(nativeAi) && nativeAi.getBoundingClientRect().width > 0) {
      // 首页 AI 下拉存在时，把历史记录注入该原生面板
      var section = nativeAi.querySelector(':scope > .xhs-stealth-ai-history');
      if (!section) {
        section = document.createElement('div');
        section.className = 'xhs-stealth-ai-history';
        nativeAi.insertBefore(section, nativeAi.firstChild);
      }
      var key = readHistory().join('\u0001') + '\u0002' + GUESS_SEARCHES.join('\u0001');
      if (section.dataset.key !== key) {
        section.dataset.key = key;
        section.innerHTML = buildHistorySectionHtml();
      }
      toggleClass(nativeAi, 'xhs-stealth-has-history', true);
      placePanelBelowBox(nativeAi, box);
      hideCustomHistoryPanel();
      return;
    }
    var p = updateHistoryPanel(false);
    toggleClass(p, 'is-open', true);
    placePanelBelowBox(p, box);
  }

  function hideCustomHistoryPanel() {
    var p = document.getElementById(HISTORY_PANEL_ID);
    if (p) toggleClass(p, 'is-open', false);
  }

  function removeAiHistoryInjection() {
    var ai = document.querySelectorAll('.ai-dropdown-panel.xhs-stealth-has-history');
    for (var i = 0; i < ai.length; i++) {
      toggleClass(ai[i], 'xhs-stealth-has-history', false);
      var sec = ai[i].querySelector(':scope > .xhs-stealth-ai-history');
      if (sec && sec.parentNode) sec.parentNode.removeChild(sec);
    }
  }

  function updateSearchDropdown() {
    if (!state.enabled) { hideCustomHistoryPanel(); return; }
    if (!state.searchFocused || !state.searchBox) {
      hideCustomHistoryPanel();
      return;
    }
    var input = state.searchInput || getSearchInputFromBox(state.searchBox);
    if (!input) { hideCustomHistoryPanel(); return; }
    var q = (getInputValue(input) || '').trim();
    if (!q) {
      showHistoryPanel();
    } else {
      hideCustomHistoryPanel();
      removeAiHistoryInjection();
      positionOverlays();
    }
  }

  function positionOverlays() {
    if (!state.enabled) return;
    var box = getVisibleSearchBox();
    if (!box) return;
    // 历史记录自定义面板
    var hp = document.getElementById(HISTORY_PANEL_ID);
    if (hp && hp.classList.contains('is-open')) placePanelBelowBox(hp, box);
    // 原生下拉框（联想 / AI 下拉）
    var natives = getOpenNativePanels();
    for (var i = 0; i < natives.length; i++) placePanelBelowBox(natives[i], box);
    // 历史面板打开时同步原生下拉（如果存在）
    updateDarkButton(false);
  }

  function schedulePosition() {
    if (state.posRaf) return;
    state.posRaf = window.requestAnimationFrame(function () {
      state.posRaf = 0;
      try { positionOverlays(); } catch (e) { logErr(e); }
    });
  }

  function submitSearch() {
    var input = state.searchInput || getVisibleSearchInput();
    if (!input) return;
    var q = (getInputValue(input) || '').trim();
    if (!q) return;
    rememberSearch(q);
    try { input.focus({ preventScroll: true }); } catch (e) { try { input.focus(); } catch (e2) {} }
    var beforeHref = location.href;
    var hadLogin = !!document.querySelector('.login-modal');
    try {
      var down = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true, view: window });
      input.dispatchEvent(down);
      input.dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true, view: window }));
      input.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true, view: window }));
    } catch (e) {}
    window.setTimeout(function () {
      if (!state.enabled) return;
      if (location.href !== beforeHref) return;
      var loginOpen = !!document.querySelector('.login-modal');
      if (loginOpen && !hadLogin) return; // 原生登录弹窗已响应
      var box = state.searchBox || getVisibleSearchBox();
      var btn = box && box.querySelector('.single-line-search-btn, .single-line-search-icon, .input-button, .search-icon, button');
      if (btn) {
        try { btn.click(); } catch (e) {}
      }
    }, 140);
  }

  function handleChipClick(chip) {
    var q = chip.getAttribute('data-xhs-query') || (chip.textContent || '').trim();
    if (!q) return;
    var input = state.searchInput || getVisibleSearchInput();
    if (input) {
      setInputValue(input, q);
      state.searchBox = input.closest('.input-box') || state.searchBox;
      state.searchInput = input;
      state.searchFocused = true;
    }
    rememberSearch(q);
    updateSearchDropdown();
    submitSearch();
  }

  // ---------------------------------------------------------------------------
  // 首页：原生文档行修补 + Pinia 无限加载
  // ---------------------------------------------------------------------------

  function getNoteId(el) {
    if (!el) return '';
    var id = el.getAttribute('data-note-id');
    if (id) return id;
    var cover = el.querySelector('a.cover, a[href*="/explore/"]');
    var href = cover ? cover.getAttribute('href') || '' : '';
    var m = href.match(/\/explore\/([0-9a-zA-Z]+)/);
    return m ? m[1] : '';
  }

  function enhanceFeedItem(item) {
    if (!item || item.classList.contains('xhs-stealth-dup')) return;
    toggleClass(item, 'xhs-stealth-doc', true);
    var footer = item.querySelector(':scope > div > .footer, .footer');
    if (!footer) return;
    var title = footer.querySelector('a.title, .title');
    if (!title) {
      title = document.createElement('a');
      title.className = 'title';
      title.href = (item.querySelector('a.cover') && item.querySelector('a.cover').getAttribute('href')) || '';
      title.textContent = ''; // 由 data-xhs-empty + ::before 渲染「未命名文档」
      footer.insertBefore(title, footer.firstChild);
    }
    // 标题只含图片 / 为空时隐藏图片并显示占位文字
    var imgs = title.querySelectorAll('img, svg');
    for (var i = 0; i < imgs.length; i++) toggleClass(imgs[i], 'xhs-stealth-hidden', true);
    var text = (title.textContent || '').replace(/\s+/g, '').trim();
    if (!text) {
      setAttrIfChanged(title, 'data-xhs-empty', '1');
    } else if (title.hasAttribute('data-xhs-empty')) {
      title.removeAttribute('data-xhs-empty');
    }
  }

  function getFeedStore() {
    var app = document.querySelector('#app');
    if (!app || !app.__vue_app__) return null;
    var gp = app.__vue_app__.config && app.__vue_app__.config.globalProperties;
    var pinia = gp && gp.$pinia;
    if (!pinia) return null;
    var seen = [];
    var found = null;
    function visit(obj, depth) {
      if (!obj || found || depth > 6) return;
      if (typeof obj !== 'object' && typeof obj !== 'function') return;
      if (seen.indexOf(obj) !== -1) return;
      seen.push(obj);
      try {
        if (obj.$id === 'feed' && typeof obj.fetchFeeds === 'function') { found = obj; return; }
      } catch (e) {}
      var map = null;
      try { map = obj._s; } catch (e) {}
      if (map && typeof map.forEach === 'function') {
        try { map.forEach(function (v) { visit(v, depth + 1); }); } catch (e) {}
      }
      if (found) return;
      var map2 = null;
      try { map2 = obj._map; } catch (e) {}
      if (map2 && typeof map2.forEach === 'function') {
        try { map2.forEach(function (v) { visit(v, depth + 1); }); } catch (e) {}
      }
      if (found) return;
      // 某些测试桩 / 旧版 Pinia 直接挂 store
      try {
        if (obj.feed && typeof obj.feed === 'object') visit(obj.feed, depth + 1);
      } catch (e) {}
    }
    visit(pinia, 0);
    return found;
  }

  function getPiniaInstance() {
    var app = document.querySelector('#app');
    if (!app || !app.__vue_app__) return null;
    var gp = app.__vue_app__.config && app.__vue_app__.config.globalProperties;
    return (gp && gp.$pinia) || null;
  }

  function getSearchStore() {
    var pinia = getPiniaInstance();
    if (!pinia) return null;
    try {
      if (pinia._s && typeof pinia._s.get === 'function') {
        var direct = pinia._s.get('search');
        if (direct) return direct;
      }
    } catch (e) {}
    var found = null;
    try {
      if (pinia._s && typeof pinia._s.forEach === 'function') {
        pinia._s.forEach(function (v) {
          if (found) return;
          try {
            if (v && v.$id === 'search' && Array.isArray(v.feeds) && typeof v.loadMore === 'function') found = v;
          } catch (e2) {}
        });
      }
    } catch (e3) {}
    return found;
  }

  function ensureMoreContainer() {
    var more = document.getElementById(MORE_ID);
    if (!more) {
      more = document.createElement('div');
      more.id = MORE_ID;
      more.className = 'xhs-stealth-home-more';
    }
    var explore = document.querySelector('#exploreFeeds');
    var feedsPage = document.querySelector('.feeds-page');
    // 首页 DOM 还没挂载时不要退回 body，否则列表会先按视口全宽闪一下再跳回 1180 居中
    var host = explore ? explore.parentElement : feedsPage;
    if (!host) return null;
    if (more.parentNode !== host) host.appendChild(more);
    return more;
  }

  function ensureHomeBar() {
    if (!state.enabled) return;
    var bar = document.getElementById(BAR_ID);
    if (!isExploreContext()) {
      if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
      return;
    }
    var more = ensureMoreContainer();
    if (!more) return;
    var host = more.parentNode;
    if (!host) return;
    if (!bar) {
      bar = document.createElement('div');
      bar.id = BAR_ID;
      bar.className = 'xhs-stealth-home-bar';
      bar.innerHTML = '<span class="xhs-stealth-home-count"></span><button type="button" class="xhs-stealth-load-more">加载更多</button>';
    }
    if (!bar.parentNode) host.appendChild(bar);
    if (more.parentNode !== host || more.nextElementSibling !== bar) {
      host.insertBefore(more, bar);
    }
    var count = getDocCount();
    var countEl = bar.querySelector('.xhs-stealth-home-count');
    var label = state.homeLoading ? ('正在加载… 已收录 ' + count + ' 篇文档') : ('已收录 ' + count + ' 篇文档');
    setTextIfChanged(countEl, label);
    var btn = bar.querySelector('.xhs-stealth-load-more');
    if (btn) {
      var btnText = state.homeLoading ? '加载中…' : (state.homeError ? '重试加载' : '加载更多');
      setTextIfChanged(btn, btnText);
      if (btn.disabled !== !!state.homeLoading) btn.disabled = !!state.homeLoading;
    }
  }

  function getDocCount() {
    var moreCount = document.querySelectorAll('#' + MORE_ID + ' > .xhs-stealth-doc-row').length;
    if (document.documentElement.classList.contains('xhs-stealth-home-custom')) return moreCount;
    var nativeCount = document.querySelectorAll('#exploreFeeds > section.note-item:not(.xhs-stealth-dup)').length;
    return nativeCount + moreCount;
  }

  function resetHomeCustom() {
    state.homeEpoch += 1;
    state.homeSeen = new Set();
    state.homeMoreIds = new Set();
    state.homeError = '';
    state.homeLoading = false;
    state.homeFirstId = '';
    state.homeCustomActive = false;
    var more = document.getElementById(MORE_ID);
    if (more) while (more.firstChild) more.removeChild(more.firstChild);
  }

  function syncHomeFeedState() {
    if (!isExploreContext()) {
      if (state.lastExplore) {
        state.lastExplore = false;
        resetHomeCustom();
        document.documentElement.classList.remove('xhs-stealth-home-custom');
      }
      return;
    }
    state.lastExplore = true;
    var store = getFeedStore();
    var feeds = null;
    try { feeds = store && Array.isArray(store.feeds) ? store.feeds : null; } catch (e) { feeds = null; }
    if (!feeds || !feeds.length) {
      // 没有可用的 Pinia 数据时退回原生列表
      document.documentElement.classList.remove('xhs-stealth-home-custom');
      state.homeCustomActive = false;
      return;
    }
    var firstEntry = feeds[0] || {};
    var firstId = firstEntry.id || (firstEntry.noteCard && firstEntry.noteCard.noteId) || '';
    if (!firstId) return;
    var cat = store && store.query && store.query.category ? String(store.query.category) : '';
    var more = ensureMoreContainer();
    if (!more) return;
    var catChanged = !!(state.homeCategory && cat && cat !== state.homeCategory);
    var needRebuild = !more.children.length || !state.homeFirstId || state.homeFirstId !== firstId || catChanged;
    if (needRebuild) {
      // 首次渲染 / 切换频道 / 首条变化（原生刷新重置）：按 store.feeds 顺序重建静态列表
      resetHomeCustom();
      state.homeFirstId = firstId;
      state.homeCategory = cat;
      var epoch = state.homeEpoch;
      renderNewFeeds(feeds, epoch);
    } else {
      renderNewFeeds(feeds, state.homeEpoch);
    }
    if (cat) state.homeCategory = cat;
    if (more.children.length) {
      document.documentElement.classList.add('xhs-stealth-home-custom');
      state.homeCustomActive = true;
    } else {
      document.documentElement.classList.remove('xhs-stealth-home-custom');
      state.homeCustomActive = false;
    }
  }

  function cssEscape(str) {
    if (window.CSS && typeof window.CSS.escape === 'function') return window.CSS.escape(str);
    return String(str).replace(/["\\]/g, '\\$&');
  }

  function buildDocRow(entry, index) {
    var card = entry.noteCard || entry.note_card || entry.note || {};
    var id = entry.id || card.noteId || card.note_id || entry.noteId || '';
    if (!id) return null;
    var token = entry.xsecToken || card.xsecToken || card.xsec_token || '';
    var rawTitle = String(card.displayTitle || card.title || card.display_title || '').trim();
    var title = rawTitle || UNTITLED_DOC;
    var user = card.user || card.userInfo || {};
    var author = String(user.nickname || user.nickName || user.name || '').trim() || '未知作者';
    var interact = card.interactInfo || card.interact_info || {};
    var liked = interact.likedCount != null ? interact.likedCount : (interact.liked_count != null ? interact.liked_count : (card.likeCount != null ? card.likeCount : '0'));
    var coverObj = card.cover || {};
    var cover = coverObj.urlDefault || coverObj.url_default || coverObj.urlPre || coverObj.url_pre || coverObj.url || '';
    if (!cover && Array.isArray(coverObj.infoList) && coverObj.infoList.length) {
      cover = coverObj.infoList[0].url || '';
    }
    if (cover && cover.indexOf('http://') === 0) cover = 'https://' + cover.slice(7);
    var href = '/explore/' + encodeURIComponent(id) + (token ? ('?xsec_token=' + encodeURIComponent(token) + '&xsec_source=pc_feed') : '');

    var section = document.createElement('section');
    section.className = 'note-item xhs-stealth-doc xhs-stealth-doc-row';
    section.setAttribute('data-note-id', id);
    section.setAttribute('data-index', String(entry.index != null ? entry.index : index));

    var inner = document.createElement('div');
    inner.className = 'xhs-stealth-doc-inner';

    var coverA = document.createElement('a');
    coverA.className = 'cover xhs-stealth-doc-cover';
    coverA.href = href;
    coverA.setAttribute('target', '_self');
    if (cover) {
      var img = document.createElement('img');
      img.src = cover;
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      coverA.appendChild(img);
    } else {
      var fb = document.createElement('span');
      fb.className = 'xhs-stealth-thumb-fallback';
      fb.textContent = 'DOC';
      coverA.appendChild(fb);
    }

    var footer = document.createElement('div');
    footer.className = 'footer';

    var titleA = document.createElement('a');
    titleA.className = 'title';
    titleA.href = href;
    titleA.setAttribute('target', '_self');
    var titleSpan = document.createElement('span');
    // 空标题时由 CSS ::before 渲染占位文字「未命名文档」，这里不再写入文本，避免出现两份占位词
    titleSpan.textContent = rawTitle ? title : '';
    titleA.appendChild(titleSpan);
    if (!rawTitle) titleA.setAttribute('data-xhs-empty', '1');

    var authorWrap = document.createElement('div');
    authorWrap.className = 'author-wrapper';
    var authorEl = document.createElement('span');
    authorEl.className = 'author';
    var nameEl = document.createElement('span');
    nameEl.className = 'name';
    nameEl.textContent = author;
    authorEl.appendChild(nameEl);
    var likeWrap = document.createElement('span');
    likeWrap.className = 'like-wrapper';
    var countEl = document.createElement('span');
    countEl.className = 'count';
    countEl.textContent = String(liked == null || liked === '' ? '0' : liked);
    likeWrap.appendChild(countEl);
    authorWrap.appendChild(authorEl);
    authorWrap.appendChild(likeWrap);

    footer.appendChild(titleA);
    footer.appendChild(authorWrap);
    inner.appendChild(coverA);
    inner.appendChild(footer);
    section.appendChild(inner);
    return section;
  }

  function renderNewFeeds(feeds, epoch) {
    var more = ensureMoreContainer();
    if (!more) return 0;
    var added = 0;
    if (!Array.isArray(feeds)) return 0;
    for (var i = 0; i < feeds.length; i++) {
      if (epoch !== state.homeEpoch) break;
      var entry = feeds[i];
      if (!entry) continue;
      var card = entry.noteCard || entry.note_card || entry.note || {};
      var id = entry.id || card.noteId || card.note_id || entry.noteId || '';
      if (!id || state.homeSeen.has(id) || state.homeMoreIds.has(id)) continue;
      if (more.querySelector(':scope > .xhs-stealth-doc-row[data-note-id="' + cssEscape(id) + '"]')) {
        state.homeSeen.add(id);
        state.homeMoreIds.add(id);
        continue;
      }
      var row = buildDocRow(entry, i);
      if (!row) continue;
      more.appendChild(row);
      state.homeSeen.add(id);
      state.homeMoreIds.add(id);
      added += 1;
    }
    return added;
  }

  function nextPaint() {
    return new Promise(function (resolve) {
      window.setTimeout(resolve, 80);
    });
  }

  function entryDocId(entry) {
    if (!entry) return '';
    var card = entry.noteCard || entry.note_card || entry.note || {};
    return entry.id || card.noteId || card.note_id || entry.noteId || '';
  }

  function deactivateSearchCustom() {
    var page = document.querySelector('.ai-feeds-page');
    var list = document.getElementById(SEARCH_LIST_ID);
    var had = state.searchActive || state.searchSeen.size > 0 || !!list || !!(page && page.classList.contains('xhs-stealth-search-custom'));
    if (!had) return;
    if (page) page.classList.remove('xhs-stealth-search-custom');
    if (list && list.parentNode) list.parentNode.removeChild(list);
    state.searchActive = false;
    state.searchSeen = new Set();
    state.searchKey = '';
    state.searchFirstId = '';
    state.searchLoading = false;
    state.searchEpoch += 1;
    if (state.searchSyncRaf) {
      try { window.cancelAnimationFrame(state.searchSyncRaf); } catch (e) {}
      state.searchSyncRaf = 0;
    }
  }

  function syncSearchFeedState() {
    if (!state.enabled) return;
    var page = document.querySelector('.ai-feeds-page');
    if (!isSearchPage() || !page) { deactivateSearchCustom(); return; }
    var main = page.querySelector('.search-layout__main');
    var wrapper = main && main.querySelector('.feeds-wrapper');
    var store = getSearchStore();
    var feeds = null;
    try { feeds = store && Array.isArray(store.feeds) ? store.feeds : null; } catch (e) { feeds = null; }
    if (!main || !wrapper || !store || !feeds || !feeds.length || !wrapper.querySelector('.feeds-container')) {
      deactivateSearchCustom();
      return;
    }
    var keyword = '';
    try { keyword = (store.searchContext && store.searchContext.keyword) || store.searchValue || ''; } catch (e1) {}
    if (!keyword) keyword = getSearchKeywordFromUrl();
    var type = 'all';
    try { type = String(store.currentSearchType || 'all'); } catch (e2) {}
    var sort = '';
    var noteType = '';
    try {
      sort = String((store.searchContext && store.searchContext.sort) || '');
      noteType = String((store.searchContext && store.searchContext.noteType != null) ? store.searchContext.noteType : '');
    } catch (e3) {}
    var key = String(keyword) + '\u0001' + type + '\u0001' + sort + '\u0001' + noteType;
    var firstId = entryDocId(feeds[0] || {});
    if (!firstId) { deactivateSearchCustom(); return; }

    var list = document.getElementById(SEARCH_LIST_ID);
    if (!list) {
      list = document.createElement('div');
      list.id = SEARCH_LIST_ID;
      list.className = 'xhs-stealth-search-list';
    }
    if (list.parentNode !== main) {
      main.insertBefore(list, wrapper.nextSibling);
    }
    var keyChanged = !!state.searchKey && state.searchKey !== key;
    var needRebuild = state.searchKey !== key || !list.children.length || !state.searchFirstId || state.searchFirstId !== firstId || state.searchSeen.size > feeds.length;
    if (needRebuild) {
      state.searchEpoch += 1;
      state.searchKey = key;
      state.searchFirstId = firstId;
      state.searchSeen = new Set();
      while (list.firstChild) list.removeChild(list.firstChild);
      if (keyChanged) {
        try { wrapper.scrollTop = 0; } catch (e4) {}
      }
    }
    var epoch = state.searchEpoch;
    var added = 0;
    for (var i = 0; i < feeds.length; i++) {
      if (epoch !== state.searchEpoch) break;
      var entry = feeds[i];
      if (!entry) continue;
      var id = entryDocId(entry);
      if (!id || state.searchSeen.has(id)) continue;
      var row = buildDocRow(entry, i);
      if (!row) continue;
      list.appendChild(row);
      state.searchSeen.add(id);
      added += 1;
    }
    if (list.children.length) {
      page.classList.add('xhs-stealth-search-custom');
      state.searchActive = true;
    } else {
      deactivateSearchCustom();
    }
    return added;
  }

  function loadMoreSearchFeeds() {
    if (!state.enabled || !state.searchActive || state.searchLoading) return Promise.resolve({ ok: false, reason: 'busy' });
    var now = Date.now();
    if (state.searchLastLoadAt && now - state.searchLastLoadAt < 500) return Promise.resolve({ ok: false, reason: 'cooldown' });
    var store = getSearchStore();
    if (!store || typeof store.loadMore !== 'function') return Promise.resolve({ ok: false, reason: 'no-store' });
    try {
      if (store.state === 'loading' || store.state === 'pending' || store.isFetching === true || store.isLoading === true) {
        return Promise.resolve({ ok: false, reason: 'native-loading' });
      }
    } catch (e0) {}
    state.searchLoading = true;
    state.searchLastLoadAt = now;
    var ret;
    try {
      ret = store.loadMore();
    } catch (e) {
      state.searchLoading = false;
      return Promise.resolve({ ok: false, reason: 'error' });
    }
    return Promise.resolve(ret)
      .catch(function (e) { return { __error: e }; })
      .then(function () { return nextPaint(); })
      .then(function () {
        syncSearchFeedState();
        // 原生分页请求可能晚于 nextPaint 返回，补一次延迟同步
        window.setTimeout(function () {
          if (state.enabled && state.searchActive) {
            try { syncSearchFeedState(); } catch (e2) { logErr(e2); }
          }
        }, 700);
        var total = document.querySelectorAll('#' + SEARCH_LIST_ID + ' > .xhs-stealth-doc-row').length;
        return { ok: true, total: total };
      })
      .then(function (res) {
        state.searchLoading = false;
        return res;
      }, function () {
        state.searchLoading = false;
        return { ok: false, total: 0 };
      });
  }

  function loadMoreFeeds() {
    if (!state.enabled) return Promise.resolve({ ok: false, reason: 'disabled' });
    if (state.homeLoading) return Promise.resolve({ ok: false, reason: 'busy' });
    if (!isHomePage()) return Promise.resolve({ ok: false, reason: 'not-home' });
    var store = getFeedStore();
    if (!store || typeof store.fetchFeeds !== 'function') {
      state.homeError = '未找到列表状态';
      ensureHomeBar();
      return Promise.resolve({ ok: false, reason: 'no-store', total: getDocCount() });
    }
    state.homeLoading = true;
    state.homeError = '';
    var epoch = state.homeEpoch;
    var beforeCount = getDocCount();
    ensureHomeBar();
    return Promise.resolve()
      .then(function () {
        var ret;
        try {
          ret = store.fetchFeeds(false);
        } catch (e) {
          state.homeError = String(e && e.message ? e.message : e);
          return { __error: true, ret: null };
        }
        if (ret && typeof ret.then === 'function') {
          return ret.then(function (v) {
            return { __error: false, ret: v };
          }, function (e) {
            state.homeError = String(e && e.message ? e.message : e);
            return { __error: true, ret: null };
          });
        }
        return { __error: false, ret: ret };
      })
      .then(function (pack) {
        return nextPaint().then(function () { return pack; });
      })
      .then(function (pack) {
        if (!state.enabled || epoch !== state.homeEpoch) {
          return { ok: false, reason: 'reset', total: getDocCount() };
        }
        // store.feeds 已被 fetchFeeds 更新，交给 syncHomeFeedState 按顺序补齐静态列表
        syncHomeFeedState();
        var total = getDocCount();
        var added = Math.max(0, total - beforeCount);
        return { ok: added > 0 || !state.homeError, added: added, total: total, error: state.homeError || '' };
      })
      .catch(function (e) {
        state.homeError = String(e && e.message ? e.message : e);
        return { ok: false, added: 0, total: getDocCount(), error: state.homeError };
      })
      .then(function (res) {
        state.homeLoading = false;
        ensureHomeBar();
        scheduleSweep(60);
        return res;
      });
  }

  // ---------------------------------------------------------------------------
  // 阅读器弹窗与图一 / 图二
  // ---------------------------------------------------------------------------

  function getNoteContainer() {
    return document.querySelector('#noteContainer');
  }

  function injectReaderHeader(note) {
    var head = note.querySelector(':scope > .xhs-stealth-reader-head');
    if (!head) {
      head = document.createElement('div');
      head.className = 'xhs-stealth-reader-head';
      head.innerHTML =
        '<button type="button" id="' + CLOSE_BTN_ID + '" class="xhs-stealth-close-btn" aria-label="关闭文档" title="关闭 (Esc)">×</button>' +
        '<div class="xhs-stealth-reader-title">' + DOC_ICON_SVG + '<span>文档阅读</span><span class="xhs-stealth-reader-badge">批注</span></div>' +
        '<button type="button" class="xhs-stealth-toggle-media" aria-label="显示或收起左图" title="切换 图一 / 图二 (Alt+X)">收起左图</button>';
      note.insertBefore(head, note.firstChild);
    }
    return head;
  }

  function getNoteKey(note) {
    var m = location.pathname.match(/\/explore\/([0-9a-zA-Z]+)/);
    if (m) return m[1];
    var title = note.querySelector('#detail-title');
    return 'note:' + ((title && title.textContent.trim()) || '') + ':' + location.pathname;
  }

  function applyMediaState(note, resetScroll) {
    if (!note) return;
    var containerWidth = note.clientWidth || 1160;
    var expanded = Math.max(300, Math.min(636, Math.round(containerWidth * 0.56)));
    if (containerWidth >= 1080) expanded = 636;
    state.mediaTargetWidth = expanded;
    var w = state.mediaCollapsed ? 0 : expanded;
    note.style.setProperty('--xhs-media-w', w + 'px');
    toggleClass(note, 'xhs-stealth-media-collapsed', !!state.mediaCollapsed);
    note.setAttribute('data-xhs-media', state.mediaCollapsed ? '0' : '1');
    toggleClass(note, 'xhs-stealth-media-expanded', !state.mediaCollapsed);
    var btn = note.querySelector('.xhs-stealth-toggle-media');
    if (btn) {
      var label = state.mediaCollapsed ? '显示左图' : '收起左图';
      setTextIfChanged(btn, label);
      setAttrIfChanged(btn, 'aria-label', label);
      setAttrIfChanged(btn, 'aria-pressed', state.mediaCollapsed ? 'true' : 'false');
    }
    if (state.mediaCollapsed && resetScroll) {
      var scroller = note.querySelector('.note-scroller');
      if (scroller) scroller.scrollTop = 0;
    }
  }

  function setMediaCollapsed(collapsed, opts) {
    opts = opts || {};
    var note = getNoteContainer();
    if (!note) return false;
    state.mediaCollapsed = !!collapsed;
    if (opts.manual) {
      state.mediaManual = true;
      note.setAttribute('data-xhs-manual', '1');
    }
    applyMediaState(note, opts.resetScroll !== false && state.mediaCollapsed);
    return true;
  }

  function toggleMedia(manual) {
    if (!state.enabled) return false;
    var note = getNoteContainer();
    if (!note) return false;
    var next = !state.mediaCollapsed;
    state.mediaManual = manual !== false;
    note.setAttribute('data-xhs-manual', '1');
    state.mediaCollapsed = next;
    applyMediaState(note, next);
    return true;
  }

  function closeReaderNative(note) {
    note = note || getNoteContainer();
    if (!note) return;
    var scopes = [];
    if (note.parentElement) scopes.push(note.parentElement);
    scopes.push(document);
    var close = null;
    for (var i = 0; i < scopes.length && !close; i++) {
      close = scopes[i].querySelector('.close.close-mask-dark, .close-circle .close, .close-mask-dark');
    }
    state.reply = null;
    state.suppressIdle = false;
    if (close) {
      try { close.click(); } catch (e) {}
    } else {
      var ours = note.querySelector('#' + CLOSE_BTN_ID);
      if (ours) ours.click();
    }
  }

  function enhanceReader(note) {
    if (!note) return;
    toggleClass(note, 'xhs-stealth-reader', true);
    var key = getNoteKey(note);
    if (state.noteKey !== key) {
      state.noteKey = key;
      state.mediaCollapsed = false;
      state.mediaManual = false;
      state.reply = null;
      state.suppressIdle = false;
      note.removeAttribute('data-xhs-manual');
    }
    injectReaderHeader(note);

    // 空标题补「未命名文档」
    var content = note.querySelector('.note-content');
    var title = note.querySelector('#detail-title, .note-content > .title');
    if (!title && content) {
      title = document.createElement('h1');
      title.id = 'detail-title';
      title.className = 'title';
      content.insertBefore(title, content.firstChild);
    }
    if (title) {
      var timgs = title.querySelectorAll('img, svg');
      for (var ti = 0; ti < timgs.length; ti++) toggleClass(timgs[ti], 'xhs-stealth-hidden', true);
      var ttxt = (title.textContent || '').replace(/\s+/g, '').trim();
      if (!ttxt) {
        toggleClass(title, 'xhs-stealth-untitled', true);
        setAttrIfChanged(title, 'data-xhs-placeholder', UNTITLED_DOC);
      } else {
        toggleClass(title, 'xhs-stealth-untitled', false);
      }
    }

    // 初始化或同步左图状态
    if (!note.hasAttribute('data-xhs-media')) {
      note.style.setProperty('--xhs-media-w', state.mediaTargetWidth + 'px');
      applyMediaState(note, false);
    } else {
      var btn = note.querySelector('.xhs-stealth-toggle-media');
      if (btn) {
        var lab = state.mediaCollapsed ? '显示左图' : '收起左图';
        if (btn.textContent !== lab) btn.textContent = lab;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 批注（评论）区伪装
  // ---------------------------------------------------------------------------

  function getCommentName(item) {
    if (!item) return '匿名用户';
    var el = item.querySelector('.author-wrapper .name, .author .name, .nickname, .author-wrapper .nickname');
    return (el && el.textContent.trim()) || '匿名用户';
  }

  function getCommentSnippet(item) {
    if (!item) return '';
    var el = item.querySelector('.content');
    if (!el) return '';
    var t = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
    if (t.length > 120) t = t.slice(0, 120) + '…';
    return t;
  }

  function replaceCommentWord(root) {
    if (!root) return;
    var total = root.querySelector('.comments-el .total, .comments-container > .total');
    if (total && /评论/.test(total.textContent || '')) {
      setTextIfChanged(total, (total.textContent || '').replace(/评论/g, '批注').replace(/\s+/g, ' ').trim());
    }
    var loginText = root.querySelector('.comments-login-text');
    if (loginText && /评论/.test(loginText.textContent || '')) {
      setTextIfChanged(loginText, (loginText.textContent || '').replace(/评论/g, '批注'));
    }
  }

  function getCurrentUserId() {
    try {
      var ui = window.__INITIAL_STATE__ && window.__INITIAL_STATE__.user && window.__INITIAL_STATE__.user.userInfo;
      var val = ui && (ui._rawValue || (typeof ui.value !== 'undefined' ? ui.value : null) || ui);
      if (val && val.userId) return String(val.userId);
      if (ui && ui._rawValue && ui._rawValue.userId) return String(ui._rawValue.userId);
    } catch (e) {}
    try {
      var links = document.querySelectorAll('.side-bar a.link-wrapper[href*="/user/profile/"], .side-bar a.bottom-channel[href*="/user/profile/"], a.link-wrapper[href*="/user/profile/"]');
      for (var i = 0; i < links.length; i++) {
        var m = String(links[i].getAttribute('href') || '').match(/\/user\/profile\/([0-9a-zA-Z]+)/);
        if (m) return m[1];
      }
    } catch (e2) {}
    return '';
  }

  function getNoteOwnerId() {
    try {
      var st = window.__INITIAL_STATE__;
      var map = st && st.note && st.note.noteDetailMap;
      if (map) {
        var keys = [];
        var pm = String(location.pathname || '').match(/\/explore\/([0-9a-zA-Z]+)/);
        if (pm) keys.push(pm[1]);
        if (state.noteKey && keys.indexOf(state.noteKey) === -1) keys.push(state.noteKey);
        try { Object.keys(map).forEach(function (k) { if (keys.indexOf(k) === -1) keys.push(k); }); } catch (e1) {}
        for (var i = 0; i < keys.length; i++) {
          var d = map[keys[i]];
          if (!d) continue;
          var raw = d._rawValue || (typeof d.value !== 'undefined' && d.value) || d;
          var n = raw && (raw.note || raw.noteCard || raw.note_card);
          var u = n && (n.user || n.userInfo);
          if (u && u.userId) return String(u.userId);
        }
      }
    } catch (e) {}
    return '';
  }

  function getCommentInner(item) {
    if (!item) return null;
    return item.querySelector(':scope > .comment-inner-container') || item.querySelector('.comment-inner-container');
  }

  // 只为「自己的批注」或「自己是笔记作者」的批注补一个朴素「删除」入口；
  // 点击后复用原生下拉菜单 + 原生确认弹窗 + 原生删除接口，不自行调用任何接口。
  function ensureCommentDeleteButton(item, myUid, ownerUid) {
    var inner = getCommentInner(item);
    if (!inner) return;
    var inter = inner.querySelector('.info .interactions');
    if (!inter) return;
    var existing = inter.querySelector(':scope > .xhs-stealth-del-comment');
    var authorEl = inner.querySelector('.author-wrapper .name, .author-wrapper a[href*="/user/profile/"]');
    var commentUid = '';
    if (authorEl) {
      commentUid = String(authorEl.getAttribute('data-user-id') || '').trim();
      if (!commentUid) {
        var m = String(authorEl.getAttribute('href') || '').match(/\/user\/profile\/([0-9a-zA-Z]+)/);
        if (m) commentUid = m[1];
      }
    }
    var canDelete = !!(myUid && commentUid && (commentUid === myUid || ownerUid === myUid));
    if (!canDelete) {
      if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
      return;
    }
    if (existing) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'xhs-stealth-del-comment';
    btn.setAttribute('aria-label', '删除批注');
    btn.setAttribute('title', '删除这条批注');
    btn.textContent = '删除';
    inter.appendChild(btn);
  }

  function handleCommentDeleteClick(btn) {
    if (!btn) return;
    var item = btn.closest('.comment-item');
    if (!item) return;
    var inner = getCommentInner(item);
    var trigger = inner && inner.querySelector('.comment-menu .xhs-comment-more-trigger');
    if (!trigger) return;
    var root = document.documentElement;
    toggleClass(root, 'xhs-stealth-deleting-comment', true);
    try { trigger.click(); } catch (e) {}
    var tries = 0;
    var timer = window.setInterval(function () {
      tries++;
      var target = null;
      var drops = document.querySelectorAll('.dropdown-container.comment-delete-dropdown');
      for (var i = 0; i < drops.length && !target; i++) {
        var d = drops[i];
        var itemsEl = d.querySelector('.dropdown-items');
        if (itemsEl && window.getComputedStyle(itemsEl).display === 'none') continue;
        var mis = d.querySelectorAll('.menu-item');
        for (var j = 0; j < mis.length; j++) {
          if ((mis[j].textContent || '').indexOf('删除评论') !== -1) { target = mis[j]; break; }
        }
      }
      if (target) {
        window.clearInterval(timer);
        try { target.click(); } catch (e2) {}
        window.setTimeout(function () { toggleClass(root, 'xhs-stealth-deleting-comment', false); }, 120);
      } else if (tries >= 16) {
        window.clearInterval(timer);
        toggleClass(root, 'xhs-stealth-deleting-comment', false);
        scheduleSweep(20);
      }
    }, 40);
  }

  function enhanceComments(note) {
    replaceCommentWord(note);

    var myUid = getCurrentUserId();
    var ownerUid = getNoteOwnerId();
    var items = note.querySelectorAll('.comment-item');
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      toggleClass(item, 'xhs-stealth-comment', true);
      ensureCommentDeleteButton(item, myUid, ownerUid);
      var authorWrap = item.querySelector('.author-wrapper');
      if (authorWrap) toggleClass(authorWrap, 'xhs-stealth-comment-author-row', true);
      var names = item.querySelectorAll('.author-wrapper .name, .author .name, .nickname');
      for (var n = 0; n < names.length; n++) {
        toggleClass(names[n], 'xhs-stealth-comment-name', true);
        if (names[n].classList.contains('nickname')) {
          // 内容中的 @昵称 直接设置行内优先级，防止原生透明/白色
          names[n].style.setProperty('color', state.dark ? '#58a6ff' : '#0550ae', 'important');
          names[n].style.setProperty('-webkit-text-fill-color', state.dark ? '#58a6ff' : '#0550ae', 'important');
          names[n].style.setProperty('opacity', '1', 'important');
        }
      }
      var tags = item.querySelectorAll('.tag');
      for (var tg = 0; tg < tags.length; tg++) {
        if ((tags[tg].textContent || '').trim() === '作者') toggleClass(tags[tg], 'xhs-tag-author', true);
      }
      var content = item.querySelector('.content');
      if (content) toggleClass(content, 'xhs-stealth-comment-content', true);

      // 回复按钮文字统一为「回复」
      var replies = item.querySelectorAll('.reply');
      for (var r = 0; r < replies.length; r++) {
        var rep = replies[r];
        toggleClass(rep, 'xhs-stealth-reply-link', true);
        if (rep.getAttribute('aria-label') !== '回复') rep.setAttribute('aria-label', '回复');
        var count = rep.querySelector('.count');
        if (count) {
          setTextIfChanged(count, '回复');
        } else if ((rep.textContent || '').trim() !== '回复') {
          var span = document.createElement('span');
          span.className = 'count';
          span.textContent = '回复';
          rep.appendChild(span);
        }
      }

      // 评论图片容器：没有 img 时收起高度为 0
      var boxes = item.querySelectorAll('.comment-picture .img-box');
      for (var b = 0; b < boxes.length; b++) {
        toggleClass(boxes[b], 'xhs-stealth-empty-media', !boxes[b].querySelector('img'));
      }
    }

    var subs = note.querySelectorAll('.reply-container');
    for (var s = 0; s < subs.length; s++) toggleClass(subs[s], 'xhs-stealth-reply-container', true);

    // 评论内昵称（含子回复）强制显式颜色，防止透明/白色导致不可见
    var nicknames = note.querySelectorAll('.reply-container .nickname, .content .nickname');
    for (var k = 0; k < nicknames.length; k++) {
      nicknames[k].style.setProperty('color', state.dark ? '#58a6ff' : '#0550ae', 'important');
      nicknames[k].style.setProperty('-webkit-text-fill-color', state.dark ? '#58a6ff' : '#0550ae', 'important');
      nicknames[k].style.setProperty('opacity', '1', 'important');
    }
  }

  function ensureReplyHead(bar, reply) {
    if (!bar || !reply) return;
    var head = bar.querySelector(':scope > .xhs-stealth-reply-head');
    var key = reply.name + '\u0001' + reply.snippet;
    if (!head) {
      head = document.createElement('div');
      head.className = 'xhs-stealth-reply-head';
      head.innerHTML = '<div class="xhs-stealth-reply-label">回复 <strong class="xhs-stealth-reply-name"></strong></div><blockquote class="xhs-stealth-reply-quote"></blockquote>';
      bar.insertBefore(head, bar.firstChild);
    }
    if (state.replyKey !== key || head.dataset.key !== key) {
      state.replyKey = key;
      head.dataset.key = key;
      var nm = head.querySelector('.xhs-stealth-reply-name');
      var quote = head.querySelector('.xhs-stealth-reply-quote');
      if (nm) nm.textContent = reply.name || '匿名用户';
      if (quote) quote.textContent = reply.snippet || '（无正文）';
    }
  }

  function removeReplyHead(bar) {
    if (!bar) return;
    var heads = bar.querySelectorAll(':scope > .xhs-stealth-reply-head');
    for (var i = 0; i < heads.length; i++) {
      if (heads[i].parentNode) heads[i].parentNode.removeChild(heads[i]);
    }
    state.replyKey = '';
  }

  function getVisibleCancel(note) {
    if (!note) return null;
    var list = note.querySelectorAll('.engage-bar .btn.cancel, .interactions .btn.cancel');
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      // 仅取内层批注输入栏（.engage-bar:not(.interactions)）里的按钮：
      // 判断所属的最近 .engage-bar 是否为外层 .interactions 容器，避免误排除内层按钮
      var owner = el.closest('.engage-bar');
      if (!owner || owner.classList.contains('interactions')) continue;
      var rect = el.getBoundingClientRect();
      var cs = window.getComputedStyle(el);
      if (rect.width > 0 && rect.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden') return el;
    }
    return null;
  }

  function isInnerEngageControl(el) {
    if (!el) return false;
    var owner = el.closest('.engage-bar');
    return !!owner && !owner.classList.contains('interactions');
  }

  function updateCommentInput() {
    if (!state.enabled) return;
    var note = getNoteContainer();
    if (!note) return;
    var outer = note.querySelector('.interactions.engage-bar');
    var bars = note.querySelectorAll('.engage-bar');
    var bar = null;
    for (var i = 0; i < bars.length; i++) {
      if (!bars[i].classList.contains('interactions')) { bar = bars[i]; break; } // 排除 .engage-bar.interactions
    }
    if (!bar) return;
    var ta = note.querySelector('#content-textarea');
    var text = ta ? (ta.textContent || '').replace(/\u200b/g, '').trim() : '';
    var focused = false;
    if (!state.suppressIdle && ta) {
      try {
        focused = document.activeElement === ta || bar.contains(document.activeElement);
      } catch (e) { focused = false; }
    }
    var replyMode = !!state.reply;
    var active = replyMode || focused || text.length > 0;

    toggleClass(bar, 'xhs-stealth-comment-active', active);
    if (outer) toggleClass(outer, 'xhs-stealth-comment-active', active);
    toggleClass(bar, 'xhs-stealth-reply-mode', replyMode);
    if (outer) toggleClass(outer, 'xhs-stealth-reply-mode', replyMode);

    if (ta) {
      setAttrIfChanged(ta, 'data-placeholder', COMMENT_PLACEHOLDER);
      setAttrIfChanged(ta, 'placeholder', COMMENT_PLACEHOLDER);
      if (ta.getAttribute('aria-label') !== COMMENT_PLACEHOLDER) ta.setAttribute('aria-label', COMMENT_PLACEHOLDER);
      toggleClass(ta, 'xhs-stealth-empty-input', text.length === 0);
    }

    if (replyMode) {
      ensureReplyHead(bar, state.reply);
    } else {
      removeReplyHead(bar);
    }

    var submit = bar.querySelector('.btn.submit');
    var cancel = bar.querySelector('.btn.cancel');
    if (submit) {
      var disable = text.length === 0;
      if (submit.disabled !== disable) submit.disabled = disable;
      toggleClass(submit, 'xhs-stealth-send-disabled', disable);
      setAttrIfChanged(submit, 'aria-disabled', disable ? 'true' : 'false');
    }
    if (cancel) toggleClass(cancel, 'xhs-stealth-send-disabled', false);
  }

  function clearReplyStateWithoutNative() {
    state.reply = null;
    state.suppressIdle = true;
    var note = getNoteContainer();
    if (!note) return;
    var ta = note.querySelector('#content-textarea');
    if (ta && (ta.textContent || '').trim()) {
      ta.textContent = '';
      try { ta.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward' })); } catch (e) {
        try { ta.dispatchEvent(new Event('input', { bubbles: true })); } catch (e2) {}
      }
    }
    if (ta) {
      try { if (document.activeElement === ta) ta.blur(); } catch (e) {}
    }
    var bar = null;
    var bars = note.querySelectorAll('.engage-bar');
    for (var i = 0; i < bars.length; i++) if (!bars[i].classList.contains('interactions')) { bar = bars[i]; break; }
    if (bar) removeReplyHead(bar);
    updateCommentInput();
    scheduleSweep(20);
  }

  function cancelCommentViaNative(note) {
    var cancel = getVisibleCancel(note);
    state.reply = null;
    state.suppressIdle = true;
    if (cancel) {
      try { cancel.click(); } catch (e) {}
    }
    // 原生取消后同步清理，保证第一次 Esc 立刻退出回复/编辑态
    var ta = note.querySelector('#content-textarea');
    if (ta && (ta.textContent || '').trim()) {
      ta.textContent = '';
      try { ta.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward' })); } catch (e) {
        try { ta.dispatchEvent(new Event('input', { bubbles: true })); } catch (e2) {}
      }
    }
    if (ta) {
      try { if (document.activeElement === ta) ta.blur(); } catch (e) {}
    }
    updateCommentInput();
    scheduleSweep(30);
  }

  function handleNoteScroll(scroller) {
    if (!scroller || !state.enabled) return;
    var note = getNoteContainer();
    if (!note) return;
    if (state.mediaManual || note.getAttribute('data-xhs-manual') === '1') return;
    var top = scroller.scrollTop;
    if (!state.mediaCollapsed && top > 96) {
      state.mediaCollapsed = true;
      applyMediaState(note, false);
    } else if (state.mediaCollapsed && top <= 4) {
      state.mediaCollapsed = false;
      applyMediaState(note, false);
    }
  }

  // ---------------------------------------------------------------------------
  // sweep()：统一修补 SPA 动态节点
  // ---------------------------------------------------------------------------

  function sweep() {
    if (!state.enabled || !document.documentElement) return;

    injectStyle();
    applyDarkClass();

    // 1) 标题 / favicon 防篡改
    fixTitle();
    fixFavicon();

    if (!document.body) return;

    // 2) 品牌区 / 深色按钮 / placeholder / 隐藏噪音
    ensureBrand();
    ensureDarkButton();
    updateDarkButton(false);
    updatePlaceholders();
    hideBrandNoise();

    // 3) 首页文档行与 Pinia 加载状态
    var homeCustom = document.documentElement.classList.contains('xhs-stealth-home-custom');
    if (!homeCustom) {
      var nativeItems = document.querySelectorAll('#exploreFeeds > section.note-item');
      for (var i = 0; i < nativeItems.length; i++) enhanceFeedItem(nativeItems[i]);
    }
    syncHomeFeedState();
    ensureHomeBar();

    // 4) 搜索结果页静态列表
    syncSearchFeedState();
    recordSearchFromUrl();

    // 5) 搜索框 placeholder / 下拉面板
    if (state.searchFocused && state.searchBox) {
      if (!state.searchBox.isConnected) { state.searchFocused = false; state.searchBox = null; state.searchInput = null; }
    }
    updateSearchDropdown();
    positionOverlays();

    // 6) 阅读器弹窗与批注
    var note = getNoteContainer();
    if (note) {
      enhanceReader(note);
      enhanceComments(note);
      updateCommentInput();
    } else {
      if (state.noteKey) {
        state.noteKey = '';
        state.mediaCollapsed = false;
        state.mediaManual = false;
        state.reply = null;
        state.replyKey = '';
        state.suppressIdle = false;
      }
    }

    // 6) 标题最后再对一次（笔记标题可能刚刚补全）
    fixTitle();
  }

  function runSweepSafely() {
    if (state.sweeping) { state.dirty = true; return; }
    state.sweeping = true;
    try {
      sweep();
    } catch (e) {
      logErr(e);
    } finally {
      state.sweeping = false;
      if (state.dirty) {
        state.dirty = false;
        scheduleSweep(70);
      }
    }
  }

  function scheduleSweep(delay) {
    if (!state.enabled) return;
    if (state.sweepTimer) return;
    var ms = typeof delay === 'number' ? delay : 60;
    state.sweepTimer = window.setTimeout(function () {
      state.sweepTimer = null;
      runSweepSafely();
    }, ms);
  }

  function onMutations(mutations) {
    if (!state.enabled) return;
    // 原生虚拟列表被隐藏后仍会随滚动回收/重建节点，这些变更与被隐藏列表无关，不必触发 sweep
    var homeCustom = document.documentElement.classList.contains('xhs-stealth-home-custom');
    var searchCustom = !!document.querySelector('.ai-feeds-page.xhs-stealth-search-custom');
    if (mutations && (homeCustom || searchCustom)) {
      var relevant = false;
      for (var i = 0; i < mutations.length; i++) {
        var target = mutations[i].target;
        var el = target && target.nodeType === 1 ? target : (target && target.parentElement);
        if (!el || !el.closest) { relevant = true; break; }
        if (homeCustom && el.closest('#exploreFeeds')) continue;
        if (searchCustom && el.closest('.search-layout__main .feeds-wrapper')) continue;
        relevant = true;
        break;
      }
      if (!relevant) return;
    }
    if (state.sweeping) { state.dirty = true; return; }
    scheduleSweep(60);
  }

  function observeDom() {
    if (state.observer || !document.documentElement) return;
    state.observer = new MutationObserver(onMutations);
    state.observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['href', 'rel', 'type', 'placeholder']
    });
  }

  // ---------------------------------------------------------------------------
  // 全局事件（只绑定一次）
  // ---------------------------------------------------------------------------

  function isSearchInputTarget(target) {
    if (!target || !target.closest) return false;
    if (target.closest('#noteContainer') || target.closest('.engage-bar')) return false;
    var box = target.closest('.input-box');
    if (!box) return false;
    if (box.closest('.login-modal') || box.closest('.login-container')) return false;
    if (!box.closest('header, .header-container, .header-dual, .ai-header-container')) return false;
    return !!target.closest('#search-input, input.search-input, textarea, input[type="search"], input[type="text"], [contenteditable="true"]');
  }

  function isInsideSearchArea(target) {
    if (!target || !target.closest) return false;
    return !!(target.closest('#xhs-stealth-history-panel') ||
      target.closest('.ai-dropdown-panel') ||
      target.closest('.sug-container-wrapper') ||
      (state.searchBox && state.searchBox.contains(target)));
  }

  function onFocusIn(e) {
    if (!state.enabled) return;
    var t = e.target;
    if (isSearchInputTarget(t)) {
      if (state.focusOutTimer) { clearTimeout(state.focusOutTimer); state.focusOutTimer = null; }
      state.searchFocused = true;
      state.searchBox = t.closest('.input-box');
      state.searchInput = t;
      schedulePosition();
      updateSearchDropdown();
      return;
    }
    if (t && t.id === 'content-textarea' && t.closest('#noteContainer')) {
      state.suppressIdle = false;
      updateCommentInput();
      scheduleSweep(20);
    }
  }

  function onFocusOut(e) {
    if (!state.enabled) return;
    var t = e.target;
    if (isSearchInputTarget(t)) {
      if (state.focusOutTimer) clearTimeout(state.focusOutTimer);
      state.focusOutTimer = window.setTimeout(function () {
        state.focusOutTimer = null;
        if (!state.searchFocused) return;
        var active = document.activeElement;
        if (active && isInsideSearchArea(active)) return;
        state.searchFocused = false;
        hideCustomHistoryPanel();
        removeAiHistoryInjection();
      }, 160);
      return;
    }
    if (t && t.id === 'content-textarea' && t.closest('#noteContainer')) {
      window.setTimeout(function () {
        if (!state.enabled) return;
        var note = getNoteContainer();
        if (!note) return;
        var ta = note.querySelector('#content-textarea');
        if (ta && document.activeElement === ta) return;
        if (state.reply) return;
        if (ta && (ta.textContent || '').trim()) return;
        updateCommentInput();
      }, 80);
    }
  }

  function onInput(e) {
    if (!state.enabled) return;
    var t = e.target;
    if (isSearchInputTarget(t)) {
      state.searchFocused = true;
      state.searchBox = t.closest('.input-box');
      state.searchInput = t;
      schedulePosition();
      updateSearchDropdown();
      return;
    }
    if (t && t.id === 'content-textarea') {
      state.suppressIdle = false;
      updateCommentInput();
      return;
    }
  }

  function onKeydownCapture(e) {
    if (!state.enabled) return;
    var key = e.key || '';
    var code = e.code || '';
    if (e.altKey && !e.ctrlKey && !e.metaKey && (code === 'KeyX' || key === 'x' || key === 'X')) {
      e.preventDefault();
      e.stopPropagation();
      toggleMedia(true);
      return;
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey && (code === 'KeyM' || key === 'm' || key === 'M')) {
      e.preventDefault();
      e.stopPropagation();
      toggleDark();
      return;
    }
    // 搜索框内直接按 Enter 也记录历史（不拦截原生提交）
    if ((key === 'Enter' || code === 'Enter' || key === 'NumpadEnter') && !e.isComposing && e.keyCode !== 229 && isSearchInputTarget(e.target)) {
      var enterQ = (getInputValue(e.target) || '').trim();
      if (enterQ) rememberSearch(enterQ);
    }
    if (key === 'Escape' || key === 'Esc' || code === 'Escape') {
      var note = getNoteContainer();
      if (!note) return;
      var cancel = getVisibleCancel(note);
      if (cancel) {
        e.preventDefault();
        e.stopPropagation();
        try { e.stopImmediatePropagation(); } catch (err) {}
        cancelCommentViaNative(note);
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      try { e.stopImmediatePropagation(); } catch (err2) {}
      closeReaderNative(note);
    }
  }

  function onDocumentClickCapture(e) {
    if (!state.enabled) return;
    var t = e.target;
    if (!t || !t.closest) return;

    // 深色模式按钮
    var darkBtn = t.closest('.xhs-stealth-dark-btn');
    if (darkBtn) {
      e.preventDefault();
      e.stopPropagation();
      try { e.stopImmediatePropagation(); } catch (err) {}
      toggleDark();
      return;
    }

    // 删除自己的批注：复用原生删除确认流程
    var delCommentBtn = t.closest('#noteContainer .comment-item .xhs-stealth-del-comment');
    if (delCommentBtn) {
      e.preventDefault();
      e.stopPropagation();
      try { e.stopImmediatePropagation(); } catch (errDel) {}
      handleCommentDeleteClick(delCommentBtn);
      return;
    }

    // 历史记录 / 猜你想搜 chips
    var chip = t.closest('.xhs-history-chip, .xhs-guess-chip');
    if (chip) {
      e.preventDefault();
      e.stopPropagation();
      try { e.stopImmediatePropagation(); } catch (err2) {}
      handleChipClick(chip);
      return;
    }

    // 清空历史
    var clearBtn = t.closest('[data-xhs-clear-history]');
    if (clearBtn) {
      e.preventDefault();
      e.stopPropagation();
      try {
        window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify([]));
        window.localStorage.setItem(HISTORY_CLEARED_KEY, '1');
      } catch (err3) {}
      updateHistoryPanel(true);
      if (state.searchFocused) showHistoryPanel();
      return;
    }

    // 首页加载更多按钮
    var loadBtn = t.closest('.xhs-stealth-load-more');
    if (loadBtn) {
      e.preventDefault();
      e.stopPropagation();
      try { e.stopImmediatePropagation(); } catch (err4) {}
      loadMoreFeeds();
      return;
    }

    // 阅读器关闭按钮
    var closeBtn = t.closest('#' + CLOSE_BTN_ID + ', .xhs-stealth-close-btn');
    if (closeBtn) {
      e.preventDefault();
      e.stopPropagation();
      try { e.stopImmediatePropagation(); } catch (err5) {}
      closeReaderNative(closeBtn.closest('#noteContainer'));
      return;
    }

    // 阅读器 图一 / 图二 按钮
    var mediaBtn = t.closest('.xhs-stealth-toggle-media');
    if (mediaBtn) {
      e.preventDefault();
      e.stopPropagation();
      try { e.stopImmediatePropagation(); } catch (err6) {}
      toggleMedia(true);
      return;
    }

    // 原生搜索按钮点击时记录搜索历史
    var searchBtn = t.closest('.input-box .search-icon, .input-box .input-button, .input-box .single-line-search-btn, .input-box .single-line-search-icon');
    if (searchBtn && !searchBtn.closest('#noteContainer') && !searchBtn.closest('.engage-bar')) {
      var sbox = searchBtn.closest('.input-box');
      var sinp = getSearchInputFromBox(sbox);
      if (sinp) rememberSearch(getInputValue(sinp));
    }

    // 批注「回复」点击：记录回复对象，保持原生 click 继续执行
    var replyLink = t.closest('#noteContainer .comment-item .reply');
    if (replyLink) {
      var item = replyLink.closest('.comment-item');
      var name = getCommentName(item);
      var snippet = getCommentSnippet(item);
      state.reply = { name: name, snippet: snippet || '（无正文）', id: item ? (item.id || '') : '' };
      state.suppressIdle = false;
      updateCommentInput();
      scheduleSweep(30);
      return;
    }

    // 批注「取消」点击：清理回复态（不阻止原生取消 click）
    var cancelBtn = t.closest('#noteContainer .engage-bar .btn.cancel, #noteContainer .interactions .btn.cancel');
    if (cancelBtn && isInnerEngageControl(cancelBtn)) {
      window.setTimeout(function () {
        if (!state.enabled) return;
        state.reply = null;
        state.suppressIdle = true;
        var note = getNoteContainer();
        if (note) {
          var ta = note.querySelector('#content-textarea');
          if (ta && (ta.textContent || '').trim()) {
            ta.textContent = '';
            try { ta.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward' })); } catch (err7) {}
          }
          updateCommentInput();
        }
        scheduleSweep(20);
      }, 0);
      return;
    }

    // 点击搜索区域之外：关闭历史面板
    if (state.searchFocused && !isInsideSearchArea(t)) {
      state.searchFocused = false;
      hideCustomHistoryPanel();
      removeAiHistoryInjection();
    }
  }

  function onDocumentClickBubble(e) {
    if (!state.enabled) return;
    var t = e.target;
    if (!t || !t.closest) return;
    // 点击原生取消按钮：ack 回复态并确保聚焦输入框时清掉 suppressIdle
    if (t.closest('#noteContainer #content-textarea')) {
      state.suppressIdle = false;
      updateCommentInput();
    }
  }

  function onWindowResize() {
    if (!state.enabled) return;
    updateDarkButton(false);
    schedulePosition();
    var note = getNoteContainer();
    if (note) applyMediaState(note, false);
  }

  function onScrollCapture(e) {
    if (!state.enabled) return;
    var t = e.target;
    if (t && t.classList && t.classList.contains('note-scroller')) {
      if (state.noteScrollRaf) return;
      var scroller = t;
      state.noteScrollRaf = window.requestAnimationFrame(function () {
        state.noteScrollRaf = 0;
        try { handleNoteScroll(scroller); } catch (err) { logErr(err); }
      });
      return;
    }
    // 首页接近底部自动加载更多（新版 layout 的滚动容器是 .feeds-page 而不是 window）
    if (isHomePage() && !state.homeLoading && document.getElementById(BAR_ID)) {
      var nearBottom = false;
      if (t && t.nodeType === 1 && t !== document.documentElement && t !== document.body && t.scrollHeight > t.clientHeight + 80) {
        var isFeedScroller = t.id === 'mfContainer' || (t.classList && (t.classList.contains('feeds-page') || t.classList.contains('feeds-content'))) || (t.closest && !!t.closest('.feeds-page'));
        if (isFeedScroller) nearBottom = (t.scrollTop + t.clientHeight) >= (t.scrollHeight - 420);
      }
      if (!nearBottom && (!t || t === document || t === document.documentElement || t === window)) {
        var doc = document.documentElement;
        nearBottom = (window.innerHeight + window.scrollY) >= (doc.scrollHeight - 420);
      }
      if (nearBottom && !state.homeLoading && state.homeSeen.size > 0) {
        loadMoreFeeds();
      }
    }
    // 搜索结果页：窄屏（带 AI 面板）内部滚动容器是 .search-layout-wrapper；宽屏可能改为页面 window 滚动
    if (isSearchPage() && state.searchActive) {
      var sw = (t && t.nodeType === 1 && t.classList && t.classList.contains('search-layout-wrapper')) ? t : null;
      var searchWindowScroll = !sw && (!t || t === document || t === document.documentElement || t === window);
      if (sw || searchWindowScroll) {
        if (!state.searchSyncRaf) {
          state.searchSyncRaf = window.requestAnimationFrame(function () {
            state.searchSyncRaf = 0;
            try { syncSearchFeedState(); } catch (errSearch) { logErr(errSearch); }
          });
        }
        var searchNearBottom = false;
        if (sw) {
          searchNearBottom = (sw.scrollTop + sw.clientHeight) >= (sw.scrollHeight - 420);
        } else {
          var sdoc = document.documentElement;
          searchNearBottom = (window.innerHeight + window.scrollY) >= (sdoc.scrollHeight - 420);
        }
        if (searchNearBottom && !state.searchLoading) {
          loadMoreSearchFeeds();
        }
      }
    }
  }

  function bindGlobalOnce() {
    if (state.listenersBound) return;
    state.listenersBound = true;
    document.addEventListener('keydown', onKeydownCapture, true);
    document.addEventListener('click', onDocumentClickCapture, true);
    document.addEventListener('click', onDocumentClickBubble, false);
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('focusout', onFocusOut, true);
    document.addEventListener('input', onInput, true);
    document.addEventListener('mousedown', function (e) {
      if (e.target && e.target.closest && e.target.closest('.xhs-stealth-panel, .ai-dropdown-panel, .sug-container-wrapper')) {
        // 保持输入框焦点，确保 chip 点击时面板不会先消失
        e.preventDefault();
      }
    }, true);
    window.addEventListener('resize', onWindowResize, { passive: true });
    // 捕获阶段监听滚动（scroll 不冒泡）
    document.addEventListener('scroll', onScrollCapture, { capture: true, passive: true });
    // 未设置偏好时跟随系统深浅色变化
    try {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (mq && typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', function (ev) {
          if (!state.enabled) return;
          if (readStoredDark() === null) setDark(!!ev.matches, { persist: false });
        });
      }
    } catch (e) {}
  }

  // ---------------------------------------------------------------------------
  // 总开关 / API
  // ---------------------------------------------------------------------------

  function removeClassesFromAll() {
    var els = document.querySelectorAll('[class*="xhs-stealth-"]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (!el.classList) continue;
      var toRemove = [];
      for (var j = 0; j < el.classList.length; j++) {
        if (el.classList[j].indexOf('xhs-stealth-') === 0) toRemove.push(el.classList[j]);
      }
      for (var k = 0; k < toRemove.length; k++) el.classList.remove(toRemove[k]);
    }
  }

  function disableDisguise() {
    state.enabled = false;
    if (state.sweepTimer) { clearTimeout(state.sweepTimer); state.sweepTimer = null; }
    var root = document.documentElement;
    if (root) root.classList.remove('xhs-stealth-dark', 'xhs-stealth-home-custom');

    // 移除自建 DOM
    var ids = [STYLE_ID, FAVICON_ID, BRAND_ID, MORE_ID, SEARCH_LIST_ID, BAR_ID, HISTORY_PANEL_ID, DARK_BTN_ID];
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      if (el && el.parentNode) el.parentNode.removeChild(el);
    }
    var heads = document.querySelectorAll('.xhs-stealth-reader-head, .xhs-stealth-reply-head');
    for (var h = 0; h < heads.length; h++) if (heads[h].parentNode) heads[h].parentNode.removeChild(heads[h]);

    // 清理原生节点上的标记类与自定义属性
    var marked = document.querySelectorAll('[class*="xhs-stealth-"]');
    for (var m = 0; m < marked.length; m++) {
      var node = marked[m];
      if (node.nodeType !== 1) continue;
      if (node.id === 'noteContainer') {
        node.style.removeProperty('--xhs-media-w');
        node.removeAttribute('data-xhs-media');
        node.removeAttribute('data-xhs-manual');
      }
      if (node.classList) {
        var rem = [];
        for (var c = 0; c < node.classList.length; c++) {
          if (node.classList[c].indexOf('xhs-stealth-') === 0) rem.push(node.classList[c]);
        }
        for (var r = 0; r < rem.length; r++) node.classList.remove(rem[r]);
      }
    }
    // 清理内联样式（评论昵称等）
    var inlineColored = document.querySelectorAll('#noteContainer .nickname');
    for (var n = 0; n < inlineColored.length; n++) {
      inlineColored[n].style.removeProperty('color');
      inlineColored[n].style.removeProperty('-webkit-text-fill-color');
      inlineColored[n].style.removeProperty('opacity');
    }
    // 恢复原生标题与 favicon
    state.titleWriting = true;
    try { document.title = state.originalTitle || '小红书 - 你的生活兴趣社区'; } catch (e) {}
    state.titleWriting = false;
    state.titleEl = null;
    if (state.titleObserver) { state.titleObserver.disconnect(); state.titleObserver = null; }
    if (state.originalIcons && document.head) {
      for (var oi = 0; oi < state.originalIcons.length; oi++) {
        try {
          var tmp = document.createElement('div');
          tmp.innerHTML = state.originalIcons[oi];
          if (tmp.firstChild) document.head.appendChild(tmp.firstChild);
        } catch (e2) {}
      }
      state.originalIcons = null;
    }
    state.darkIconState = null;
    state.searchFocused = false;
    state.homeLoading = false;
    state.homeCustomActive = false;
    state.searchActive = false;
    state.searchSeen = new Set();
    state.searchKey = '';
    state.searchFirstId = '';
    state.searchLoading = false;
  }

  function enableDisguise() {
    state.enabled = true;
    state.originalTitle = document.title || state.originalTitle;
    injectStyle();
    applyDarkClass();
    state.darkIconState = null;
    state.titleEl = null;
    state.originalIcons = null;
    bindGlobalOnce();
    observeDom();
    ensureDarkButton();
    updateDarkButton(true);
    scheduleSweep(0);
  }

  function toggleDisguise(on) {
    var next = typeof on === 'boolean' ? on : !state.enabled;
    if (next === state.enabled) return state.enabled;
    if (next) enableDisguise(); else disableDisguise();
    return state.enabled;
  }

  // ---------------------------------------------------------------------------
  // 启动
  // ---------------------------------------------------------------------------

  function boot() {
    if (state.booted) return;
    state.booted = true;
    var pref = readDarkPref();
    state.dark = pref.value;
    // 在注入 CSS 之前先给 <html> 加 class，防止深色闪烁
    try {
      if (document.documentElement) {
        if (state.dark) document.documentElement.classList.add('xhs-stealth-dark');
        else document.documentElement.classList.remove('xhs-stealth-dark');
      }
    } catch (e) {}
    injectStyle();
    bindGlobalOnce();
    observeDom();
    try { ensureDarkButton(); updateDarkButton(true); } catch (e) {}
    try { fixFavicon(); } catch (e) {}
    scheduleSweep(0);
  }

  // 暴露控制 API
  window[API_KEY] = {
    version: VERSION,
    toggle: toggleDisguise,
    setEnabled: function (on) { return toggleDisguise(!!on); },
    isEnabled: function () { return !!state.enabled; },
    toggleDark: toggleDark,
    setDark: function (on) { setDark(!!on); return state.dark; },
    isDark: isDark,
    toggleMedia: function () { return toggleMedia(true); },
    setMedia: function (collapsed) { return setMediaCollapsed(!!collapsed, { manual: true, resetScroll: true }); },
    loadMore: loadMoreFeeds,
    loadMoreSearch: loadMoreSearchFeeds,
    getFeedStore: getFeedStore,
    sweep: function () { scheduleSweep(0); },
    _state: state
  };

  if (document.documentElement) {
    boot();
  } else {
    var bootWait = new MutationObserver(function () {
      if (document.documentElement) {
        bootWait.disconnect();
        boot();
      }
    });
    bootWait.observe(document, { childList: true });
  }
})();