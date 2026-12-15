/* ==========================================================================
   星屿 StarLink · iOS 26 Liquid Glass Console SPA
   Zero-build ES5/ES6 module speaking directly to Xboard /api/v1/*
   ========================================================================== */
(function () {
  'use strict';

  var TOKEN_KEY = 'VUE_NAIVE_ACCESS_TOKEN';
  var THEME_KEY = 'SL_IOS_THEME';
  var ACCENT_KEY = 'SL_IOS_ACCENT';
  var INVITE_KEY = 'SL_INVITE_CODE';
  var PAYING_KEY = 'SL_PAYING_TRADE_NO';
  var NOTICE_READ_KEY = 'SL_NOTICE_READ';

  var PERIODS = [
    ['month_price', '月付', '月'],
    ['quarter_price', '季付', '季'],
    ['half_year_price', '半年付', '半年'],
    ['year_price', '年付', '年'],
    ['two_year_price', '两年付', '两年'],
    ['three_year_price', '三年付', '三年'],
    ['onetime_price', '一次性', '一次性'],
    ['reset_price', '重置流量包', '次']
  ];

  // 各周期对应的月数，用于结算页显示折合月价和优惠比例
  var PERIOD_MONTHS = { quarter_price: 3, half_year_price: 6, year_price: 12, two_year_price: 24, three_year_price: 36 };

  var ORDER_STATUS = {
    0: ['待支付', 'ios-pill-orange'],
    1: ['开通中', 'ios-pill-blue'],
    2: ['已取消', 'ios-pill-gray'],
    3: ['已完成', 'ios-pill-green'],
    4: ['已折抵', 'ios-pill-gray']
  };

  var ICONS = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5V20a1.5 1.5 0 0 1-1.5 1.5h-4.5v-6h-6v6H4.5A1.5 1.5 0 0 1 3 20z"/></svg>',
    bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M6 7h12l1.5 13h-15z"/><path d="M9 7V5.5a3 3 0 0 1 6 0V7"/></svg>',
    globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.4 0-2.7-.3-3.9-.9L3 21l1.9-5.2A8.5 8.5 0 1 1 21 11.5z"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/></svg>',
    receipt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h4"/></svg>',
    gift: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    activity: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h9l-1 8 10-12h-9z"/></svg>',
    chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg>',
    palette: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r="1.2"/><circle cx="17.5" cy="10.5" r="1.2"/><circle cx="8.5" cy="7.5" r="1.2"/><path d="M12 2a10 10 0 0 0 0 20c1 0 1.7-.8 1.7-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.7-1.7H16a6 6 0 0 0 6-6C22 5.8 17.5 2 12 2z"/></svg>',
    gauge: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M12 14l4-4"/><path d="M3.3 19a10 10 0 1 1 17.4 0"/></svg>',
    key: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.7 12.3 21 2M16 7l3 3M14 9l2 2"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/></svg>',
    logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/></svg>',
    wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M20 7H5a2 2 0 0 1 0-4h13v4"/><path d="M3 5v14a2 2 0 0 0 2 2h15V7"/><circle cx="16" cy="14" r="1.3"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    sparkle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>',
    qr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/></svg>',
    phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/></svg>',
    laptop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="11" rx="1.5"/><path d="M2 19h20"/></svg>',
    android: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M5 10a7 7 0 0 1 14 0v7H5z"/><path d="M8 3l1.5 2.5M16 3l-1.5 2.5M9 8h.01M15 8h.01M5 20v-3M19 20v-3"/></svg>',
    rocket: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 16.5c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2.1-.1-2.9a2.2 2.2 0 0 0-2.9-.1z"/><path d="M12 15l-3-3a22 22 0 0 1 2-3.9A12.9 12.9 0 0 1 22 2c0 2.7-.8 7.5-6 11a22.4 22.4 0 0 1-4 2z"/><path d="M9 12H4s.6-3 2-4c1.6-1.1 5 0 5 0M12 15v5s3-.6 4-2c1.1-1.6 0-5 0-5"/></svg>',
    megaphone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11v2a1 1 0 0 0 1 1h3l6 4V6L7 10H4a1 1 0 0 0-1 1z"/><path d="M17 9a4 4 0 0 1 0 6M19.5 6.5a8 8 0 0 1 0 11"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>',
    cart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4a2 2 0 0 0 2 1.6h7.6a2 2 0 0 0 2-1.6L21 7H6"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>',
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>',
    calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M9 14.5l2 2 4-4"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>'
  };

  var DOCK_TABS = [
    { key: 'dashboard', label: '首页', icon: 'home', hash: '#/dashboard' },
    { key: 'plan', label: '套餐', icon: 'bag', hash: '#/plan' },
    { key: 'node', label: '节点', icon: 'globe', hash: '#/node' },
    { key: 'ticket', label: '工单', icon: 'chat', hash: '#/ticket' },
    { key: 'profile', label: '我的', icon: 'user', hash: '#/profile' }
  ];

  var state = {
    scrollPos: {},
    route: 'dashboard',
    param: null,
    sub: null,
    info: null,
    invite: null,
    inviteRewards: null,
    inviteRewardsPage: 1,
    inviteDetailsTotal: 0,
    inviteDetailsPage: 1,
    inviteTab: 'all',
    notices: [],
    plans: null,
    servers: null,
    orders: null,
    tickets: null,
    knowledge: null,
    trafficLogs: null,
    guestConfig: null,
    userConfig: null,
    paymentMethods: null,
    giftHistory: null,
    sessions: null,
    stat: null,
    planPeriod: null,
    nodeFilter: 'all',
    nodeSearch: '',
    knowledgeSearch: '',
    selectedNotice: 0,
    loadingRoute: false,
    routeError: null,
    dashLoadedAt: 0,
    pollTimer: null,
    noticeTotal: 0,
    noticePage: 1,
    noticeTickerIdx: 0,
    noticeTickerTimer: null,
    noticeTickerRestart: null,
    noticeTickerShow: null,
    sheetOpen: false,
    checkoutPeriod: null
  };

  /* -------------------- Utilities -------------------- */
  function settings() { return window.settings || {}; }
  function siteTitle() { return settings().title || '星屿StarLink'; }
  function currencySymbol() { return (state.userConfig && state.userConfig.currency_symbol) || '¥'; }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // 后台写的公告/知识库/套餐说明是 HTML，渲染前按白名单清洗：
  // 只保留排版类标签和少数安全属性，链接/图片地址只允许 http(s)、站内路径、锚点和 mailto。
  var SANITIZE_TAGS = {
    a: 1, abbr: 1, b: 1, blockquote: 1, br: 1, code: 1, del: 1, div: 1, em: 1, figcaption: 1, figure: 1,
    h1: 1, h2: 1, h3: 1, h4: 1, h5: 1, h6: 1, hr: 1, i: 1, img: 1, kbd: 1, li: 1, mark: 1, ol: 1, p: 1,
    pre: 1, s: 1, small: 1, span: 1, strong: 1, sub: 1, sup: 1, table: 1, tbody: 1, td: 1, tfoot: 1,
    th: 1, thead: 1, tr: 1, u: 1, ul: 1
  };
  var SANITIZE_DROP_WITH_CONTENT = { script: 1, style: 1, iframe: 1, object: 1, embed: 1, template: 1, noscript: 1, svg: 1, math: 1, form: 1, textarea: 1, select: 1, button: 1, link: 1, meta: 1, base: 1 };
  var SANITIZE_ATTRS = { title: 1, alt: 1, colspan: 1, rowspan: 1, align: 1, width: 1, height: 1, start: 1, 'class': 1, 'data-lang': 1 };

  function sanitizeHtml(raw) {
    try {
      var doc = new DOMParser().parseFromString(String(raw || ''), 'text/html');
      var walk = function (parent) {
        Array.from(parent.childNodes).forEach(function (node) {
          if (node.nodeType === 3) return; // 文本
          if (node.nodeType !== 1) { node.remove(); return; } // 注释等
          var tag = node.nodeName.toLowerCase();
          if (SANITIZE_DROP_WITH_CONTENT[tag]) { node.remove(); return; }
          if (!SANITIZE_TAGS[tag]) {
            // 不认识的标签：去掉标签本身，保留（清洗后的）子内容
            walk(node);
            while (node.firstChild) parent.insertBefore(node.firstChild, node);
            node.remove();
            return;
          }
          Array.from(node.attributes).forEach(function (attr) {
            var name = attr.name.toLowerCase();
            var keep = SANITIZE_ATTRS[name] ||
              (name === 'href' && tag === 'a' && isSafeUrl(attr.value)) ||
              (name === 'src' && tag === 'img' && isSafeUrl(attr.value) && !/^mailto:/i.test(String(attr.value).trim())) ||
              // 保留排版用的内联样式，但不允许加载外部资源或旧 IE 表达式
              (name === 'style' && !/url\s*\(|expression\s*\(|@import|behavior\s*:|javascript:/i.test(attr.value));
            if (!keep) node.removeAttribute(attr.name);
          });
          if (tag === 'a' && /^https?:\/\//i.test(node.getAttribute('href') || '')) {
            node.setAttribute('target', '_blank');
            node.setAttribute('rel', 'noopener noreferrer');
          }
          walk(node);
        });
      };
      walk(doc.body);
      return doc.body.innerHTML;
    } catch (e) {
      return esc(raw);
    }
  }

  function plainText(raw) {
    try {
      var doc = new DOMParser().parseFromString(String(raw || ''), 'text/html').body;
      doc.querySelectorAll('script,style,iframe,object').forEach(function (el) { el.remove(); });
      return (doc.textContent || '').replace(/\s+/g, ' ').trim();
    } catch (e) {
      return String(raw || '');
    }
  }

  function money(cents) {
    var n = (Number(cents) || 0) / 100;
    return currencySymbol() + (Number.isInteger(n) ? String(n) : n.toFixed(2));
  }

  function gb(bytes) {
    var n = Number(bytes) || 0;
    if (n >= 1073741824) return (n / 1073741824).toFixed(2) + ' GB';
    if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
    return (n / 1024).toFixed(0) + ' KB';
  }

  function fmtDate(ts, withTime) {
    if (!ts) return '长期有效';
    var d;
    if (typeof ts === 'string' && !/^\d+(\.\d+)?$/.test(ts.trim())) {
      d = new Date(ts);
    } else {
      var ms = Number(ts) > 1e12 ? Number(ts) : Number(ts) * 1000;
      d = new Date(ms);
    }
    if (isNaN(d.getTime())) return '-';
    var p = function (v) { return ('0' + v).slice(-2); };
    var date = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    return withTime ? date + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) : date;
  }

  function isSafeUrl(url) {
    var s = String(url || '').trim();
    if (!s) return false;
    if (/^(?:javascript|vbscript|data):/i.test(s)) return false;
    return /^(?:https?:\/\/|\/|#|mailto:)/i.test(s);
  }

  function normalizeCodeBlock(rawCode) {
    var lines = String(rawCode || '').split('\n');
    while (lines.length && /^\s*$/.test(lines[0])) lines.shift();
    while (lines.length && /^\s*$/.test(lines[lines.length - 1])) lines.pop();
    var minIndent = Infinity;
    lines.forEach(function (ln) {
      if (!/^\s*$/.test(ln)) {
        var m = ln.match(/^[ \t]*/);
        if (m && m[0].length < minIndent) minIndent = m[0].length;
      }
    });
    if (minIndent > 0 && minIndent < Infinity) {
      lines = lines.map(function (ln) { return ln.slice(minIndent); });
    }
    return lines.join('\n');
  }

  function renderMarkdown(raw) {
    var text = String(raw || '').replace(/\r\n?/g, '\n');
    if (/^\s*<(?:h[1-6]|p|div|ul|ol|table|blockquote)\b/i.test(text)) {
      return sanitizeHtml(text);
    }
    var codeBlocks = [];
    text = text.replace(/```([a-zA-Z0-9_-]*)[ \t]*\n([\s\S]*?)```/g, function (_, lang, code) {
      var idx = codeBlocks.length;
      var cleaned = normalizeCodeBlock(code);
      codeBlocks.push('<pre' + (lang ? ' data-lang="' + esc(lang) + '"' : '') + '><code>' + esc(cleaned) + '</code></pre>');
      return '\n\x00CODEBLOCK' + idx + '\x00\n';
    });

    function formatEmphasis(s) {
      return s
        .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
    }

    function inlineMd(s) {
      var tokens = [];
      function putToken(val) {
        var idx = tokens.length;
        tokens.push(val);
        return '\x00INL' + idx + '\x00';
      }

      var out = esc(s);
      out = out.replace(/`([^`\n]+)`/g, function (_, c) {
        return putToken('<code>' + c + '</code>');
      });
      out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, function (_, alt, src) {
        var cleanSrc = src.replace(/&amp;/g, '&').trim();
        if (!isSafeUrl(cleanSrc)) return alt;
        return putToken('<img src="' + esc(cleanSrc) + '" alt="' + alt + '" loading="lazy" />');
      });
      out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, label, href) {
        var cleanHref = href.replace(/&amp;/g, '&').trim();
        var renderedLabel = formatEmphasis(label);
        if (cleanHref === '#' || cleanHref === '') {
          return putToken('<a href="#/knowledge" data-dead-doc-link="1">' + renderedLabel + '</a>');
        }
        if (!isSafeUrl(cleanHref)) return renderedLabel;
        return putToken('<a href="' + esc(cleanHref) + '" target="_blank" rel="noopener">' + renderedLabel + '</a>');
      });
      out = out.replace(/(^|[\s(>（\[【：:])((?:https?:\/\/)[^\s<>"')\]）】》，。；：\x00]+)/gi, function (_, prefix, rawUrl) {
        var cleanEscaped = rawUrl;
        var trailing = '';
        var pMatch = cleanEscaped.match(/[.,;:!?。，；：！？]+$/);
        if (pMatch) {
          trailing = pMatch[0];
          cleanEscaped = cleanEscaped.slice(0, cleanEscaped.length - trailing.length);
        }
        var cleanHref = cleanEscaped.replace(/&amp;/g, '&');
        if (!isSafeUrl(cleanHref)) return prefix + rawUrl;
        return prefix + putToken('<a href="' + esc(cleanHref) + '" target="_blank" rel="noopener">' + esc(cleanHref) + '</a>') + trailing;
      });
      out = formatEmphasis(out);
      while (/\x00INL(\d+)\x00/.test(out)) {
        out = out.replace(/\x00INL(\d+)\x00/g, function (_, idx) { return tokens[Number(idx)]; });
      }
      return out;
    }

    function splitTableRow(rowLine) {
      var masked = String(rowLine || '').trim().replace(/\\\|/g, '\x00PIPE\x00');
      masked = masked.replace(/^\|/, '').replace(/\|$/, '');
      return masked.split('|').map(function (cell) {
        return cell.replace(/\x00PIPE\x00/g, '|').trim();
      });
    }

    function parseTableAligns(sepLine) {
      if (!sepLine || sepLine.indexOf('|') === -1) return null;
      var cells = splitTableRow(sepLine);
      if (!cells.length) return null;
      var aligns = [];
      for (var c = 0; c < cells.length; c++) {
        var cell = cells[c];
        if (!/^:?-{1,}:?$/.test(cell)) return null;
        if (/^:-+:$/.test(cell)) aligns.push('center');
        else if (/^-+:$/.test(cell)) aligns.push('right');
        else aligns.push('left');
      }
      return aligns;
    }

    var lines = text.split('\n');
    var html = [];
    var listType = null;
    function closeList() {
      if (listType) { html.push('</' + listType + '>'); listType = null; }
    }

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var trim = line.trim();
      if (!trim) { closeList(); continue; }
      var cbMatch = trim.match(/^\x00CODEBLOCK(\d+)\x00$/);
      if (cbMatch) { closeList(); html.push(codeBlocks[Number(cbMatch[1])]); continue; }
      var hMatch = trim.match(/^(#{1,4})\s+(.+)$/);
      if (hMatch) {
        closeList();
        var lvl = hMatch[1].length;
        html.push('<h' + lvl + '>' + inlineMd(hMatch[2]) + '</h' + lvl + '>');
        continue;
      }
      if (/^---+$/.test(trim)) { closeList(); html.push('<hr />'); continue; }
      if (/^>\s?/.test(trim)) {
        closeList();
        html.push('<blockquote>' + inlineMd(trim.replace(/^>\s?/, '')) + '</blockquote>');
        continue;
      }
      if (trim.indexOf('|') !== -1 && i + 1 < lines.length) {
        var aligns = parseTableAligns(lines[i + 1].trim());
        if (aligns) {
          closeList();
          var headers = splitTableRow(trim);
          var tHtml = '<div class="sl-table-wrap"><table><thead><tr>';
          for (var hi = 0; hi < aligns.length; hi++) {
            var thStyle = aligns[hi] !== 'left' ? ' style="text-align:' + aligns[hi] + '"' : '';
            tHtml += '<th' + thStyle + '>' + inlineMd(headers[hi] || '') + '</th>';
          }
          tHtml += '</tr></thead><tbody>';
          var j = i + 2;
          while (j < lines.length) {
            var rTrim = lines[j].trim();
            if (!rTrim || rTrim.indexOf('|') === -1 || /^\x00CODEBLOCK\d+\x00$/.test(rTrim) || /^(#{1,4}\s+|---+$)/.test(rTrim)) break;
            var rowCells = splitTableRow(rTrim);
            tHtml += '<tr>';
            for (var ci = 0; ci < aligns.length; ci++) {
              var tdStyle = aligns[ci] !== 'left' ? ' style="text-align:' + aligns[ci] + '"' : '';
              tHtml += '<td' + tdStyle + '>' + inlineMd(rowCells[ci] || '') + '</td>';
            }
            tHtml += '</tr>';
            j++;
          }
          tHtml += '</tbody></table></div>';
          html.push(tHtml);
          i = j - 1;
          continue;
        }
      }
      var ulMatch = trim.match(/^[-*]\s+(.+)$/);
      if (ulMatch) {
        if (listType !== 'ul') { closeList(); listType = 'ul'; html.push('<ul>'); }
        html.push('<li>' + inlineMd(ulMatch[1]) + '</li>');
        continue;
      }
      var olMatch = trim.match(/^(\d+)\.\s+(.+)$/);
      if (olMatch) {
        var olStart = parseInt(olMatch[1], 10);
        if (listType !== 'ol') {
          closeList();
          listType = 'ol';
          html.push(olStart !== 1 ? '<ol start="' + olStart + '">' : '<ol>');
        }
        html.push('<li>' + inlineMd(olMatch[2]) + '</li>');
        continue;
      }
      closeList();
      html.push('<p>' + inlineMd(trim) + '</p>');
    }
    closeList();
    return html.join('');
  }

  // 节点名 → 国旗。节点名自带国旗 emoji 时直接用它（列表里再把名字中的国旗去掉，避免显示两个）；
  // 英文代码/城市按整词匹配，避免 "Node" 被识别成 DE、"Linode" 被识别成 IN 之类的误判
  var FLAG_RULES = [
    ['🇭🇰', /香港|港/, ['HK', 'HKG', 'Hong ?Kong']],
    ['🇹🇼', /台湾|台北|臺/, ['TW', 'TWN', 'Taiwan', 'Taipei']],
    ['🇯🇵', /日本|东京|大阪/, ['JP', 'JPN', 'Japan', 'Tokyo', 'Osaka']],
    ['🇸🇬', /新加坡|狮城/, ['SG', 'SGP', 'Singapore']],
    ['🇰🇷', /韩国|首尔/, ['KR', 'KOR', 'Korea', 'Seoul']],
    ['🇺🇸', /美国|洛杉矶|西雅图|圣何塞|纽约|硅谷/, ['US', 'USA', 'United ?States', 'Los ?Angeles', 'Seattle', 'San ?Jose', 'New ?York']],
    ['🇬🇧', /英国|伦敦/, ['UK', 'GB', 'GBR', 'London']],
    ['🇩🇪', /德国|法兰克福/, ['DE', 'DEU', 'Germany', 'Frankfurt']],
    ['🇨🇦', /加拿大|多伦多/, ['CA', 'CAN', 'Canada', 'Toronto']],
    ['🇮🇳', /印度|孟买/, ['IN', 'IND', 'India', 'Mumbai']],
    ['🇫🇷', /法国|巴黎/, ['FR', 'FRA', 'France', 'Paris']],
    ['🇳🇱', /荷兰|阿姆斯特丹/, ['NL', 'NLD', 'Netherlands', 'Amsterdam']],
    ['🇦🇺', /澳大利亚|澳洲|悉尼/, ['AU', 'AUS', 'Australia', 'Sydney']],
    ['🇷🇺', /俄罗斯|莫斯科/, ['RU', 'RUS', 'Russia', 'Moscow']],
    ['🇹🇷', /土耳其|伊斯坦布尔/, ['TR', 'TUR', 'Turkey', 'Istanbul']],
    ['🇲🇾', /马来西亚|吉隆坡/, ['MYS', 'Malaysia', 'Kuala ?Lumpur']],
    ['🇹🇭', /泰国|曼谷/, ['TH', 'THA', 'Thailand', 'Bangkok']],
    ['🇻🇳', /越南|胡志明|河内/, ['VN', 'VNM', 'Vietnam', 'Hanoi']],
    ['🇵🇭', /菲律宾|马尼拉/, ['PH', 'PHL', 'Philippines', 'Manila']]
  ].map(function (r) {
    // 整词：前后不能紧挨英文字母（数字、空格、符号、中文都算边界），如 "HK01"、"香港-HK"、"US 02" 都能识别
    return { flag: r[0], zh: r[1], en: new RegExp('(^|[^A-Za-z])(' + r[2].join('|') + ')(?=[^A-Za-z]|$)', 'i') };
  });
  var FLAG_EMOJI_RE = /[\uD83C][\uDDE6-\uDDFF][\uD83C][\uDDE6-\uDDFF]/;

  function flagOf(name) {
    var s = String(name || '');
    var m = s.match(FLAG_EMOJI_RE);
    if (m) return m[0];
    for (var i = 0; i < FLAG_RULES.length; i++) if (FLAG_RULES[i].zh.test(s)) return FLAG_RULES[i].flag;
    for (var k = 0; k < FLAG_RULES.length; k++) if (FLAG_RULES[k].en.test(s)) return FLAG_RULES[k].flag;
    return '🌐';
  }
  // 列表显示用的节点名：去掉名字里的国旗 emoji（已经单独显示在左侧）
  function nodeDisplayName(name) {
    var out = String(name || '').replace(new RegExp(FLAG_EMOJI_RE.source, 'g'), '').replace(/^[\s\-_|·]+/, '').trim();
    return out || String(name || '');
  }

  // 国旗 → 地区名，节点页按地区分组用；识别不出的归到「其他地区」
  var REGION_NAME = {
    '🇭🇰': '香港', '🇹🇼': '台湾', '🇯🇵': '日本', '🇸🇬': '新加坡', '🇰🇷': '韩国', '🇺🇸': '美国', '🇬🇧': '英国',
    '🇩🇪': '德国', '🇨🇦': '加拿大', '🇮🇳': '印度', '🇫🇷': '法国', '🇳🇱': '荷兰', '🇦🇺': '澳大利亚', '🇷🇺': '俄罗斯',
    '🇹🇷': '土耳其', '🇲🇾': '马来西亚', '🇹🇭': '泰国', '🇻🇳': '越南', '🇵🇭': '菲律宾'
  };
  function regionOf(name) {
    var f = flagOf(name);
    return { flag: f, name: REGION_NAME[f] || (f === '🌐' ? '其他地区' : f) };
  }

  // 节点收藏：只存在本机浏览器（节点 id 列表），首页「常用节点」优先显示收藏的
  var NODE_FAV_KEY = 'SL_NODE_FAV';
  function nodeFavs() {
    try {
      var v = JSON.parse(localStorage.getItem(NODE_FAV_KEY) || '[]');
      return Array.isArray(v) ? v.map(String) : [];
    } catch (e) { return []; }
  }
  function isNodeFav(id) { return nodeFavs().indexOf(String(id)) !== -1; }
  function toggleNodeFav(id) {
    var list = nodeFavs();
    var k = String(id);
    var i = list.indexOf(k);
    if (i === -1) list.push(k); else list.splice(i, 1);
    try { localStorage.setItem(NODE_FAV_KEY, JSON.stringify(list)); } catch (e) {}
    return i === -1;
  }
  // 首页常用节点：收藏的排前面，不足 4 个用其余节点补齐
  function dashboardNodes() {
    var all = Array.isArray(state.servers) ? state.servers : [];
    var favs = nodeFavs();
    var fav = all.filter(function (s) { return favs.indexOf(String(s.id)) !== -1; });
    var rest = all.filter(function (s) { return favs.indexOf(String(s.id)) === -1; });
    return { list: fav.concat(rest).slice(0, 4), hasFav: fav.length > 0 };
  }

  // 离线节点的「最后在线」：last_check_at 是节点最后一次上报的时间
  function lastSeenText(ts) {
    var t = Number(ts) || 0;
    if (!t) return '暂无在线记录';
    var sec = Math.max(0, Math.floor(Date.now() / 1000) - t);
    if (sec < 60) return '刚刚还在线';
    if (sec < 3600) return Math.floor(sec / 60) + ' 分钟前在线';
    if (sec < 86400) return Math.floor(sec / 3600) + ' 小时前在线';
    if (sec < 86400 * 30) return Math.floor(sec / 86400) + ' 天前在线';
    return '最后在线 ' + fmtDate(t);
  }

  // 手机/平板：触屏为主的设备或窄屏
  function isMobileLike() {
    try {
      if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true;
    } catch (e) {}
    return /Android|iPhone|iPad|iPod|MicroMessenger|Mobile/i.test(navigator.userAgent || '');
  }

  /* -------------------- Token & Cookie -------------------- */
  function getToken() {
    try {
      var raw = localStorage.getItem(TOKEN_KEY);
      if (!raw || raw === 'null' || raw === 'undefined') return null;
      var val = raw;
      try {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') val = o.value || null;
        else if (o === null) return null;
      } catch (e) {}
      if (!val || val === 'null' || val === 'undefined') return null;
      return val;
    } catch (e) { return null; }
  }

  function setToken(authData) {
    try {
      localStorage.setItem(TOKEN_KEY, JSON.stringify({
        value: authData,
        time: Date.now(),
        expire: Date.now() + 86400000 * 30
      }));
      document.cookie = 'sl_logged_in=1;path=/;max-age=2592000';
    } catch (e) {}
  }

  function clearToken() {
    try {
      localStorage.removeItem(TOKEN_KEY);
      document.cookie = 'sl_logged_in=;path=/;max-age=0';
    } catch (e) {}
  }

  function syncCookie() {
    var t = getToken();
    var has = document.cookie.indexOf('sl_logged_in=1') !== -1;
    try {
      if (t && !has) document.cookie = 'sl_logged_in=1;path=/;max-age=2592000';
      else if (!t && has) document.cookie = 'sl_logged_in=;path=/;max-age=0';
    } catch (e) {}
  }

  /* -------------------- Theme & Accent -------------------- */
  function defaultAccentFromConfig() {
    var c = (settings().theme && settings().theme.color) || 'blue';
    if (c === 'darkblue') return 'indigo';
    return 'blue';
  }

  function applyAppearance() {
    var savedTheme = localStorage.getItem(THEME_KEY) || 'auto';
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var isDark = savedTheme === 'dark' || (savedTheme === 'auto' && prefersDark);
    document.documentElement.setAttribute('data-sl-theme', isDark ? 'dark' : 'light');
    document.documentElement.classList.toggle('dark', isDark);
    var accent = localStorage.getItem(ACCENT_KEY) || defaultAccentFromConfig();
    document.documentElement.setAttribute('data-sl-accent', accent);
  }

  // 外观模式：auto（跟随系统）/ light / dark。auto 时系统切换深浅色会实时跟随
  function themeMode() {
    var v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : 'auto';
  }
  function setThemeMode(mode) {
    if (mode === 'auto') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, mode);
    applyAppearance();
    render();
  }
  function watchSystemTheme() {
    if (!window.matchMedia) return;
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var onChange = function () {
      if (themeMode() !== 'auto') return;
      applyAppearance();
      render();
    };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  }

  function toggleDarkMode() {
    var cur = document.documentElement.getAttribute('data-sl-theme') === 'dark';
    localStorage.setItem(THEME_KEY, cur ? 'light' : 'dark');
    applyAppearance();
    render();
  }

  function setAccent(accent) {
    localStorage.setItem(ACCENT_KEY, accent);
    applyAppearance();
    render();
  }

  /* -------------------- Toast & Sheet -------------------- */
  function toast(msg, isError) {
    var wrap = document.getElementById('sl-toast-wrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'sl-toast-wrap';
      wrap.className = 'ios-toast-wrap';
      document.body.appendChild(wrap);
    }
    var item = document.createElement('div');
    item.className = 'ios-toast';
    item.innerHTML = '<span style="color:' + (isError ? 'var(--ios-red)' : 'var(--ios-green)') + '">' + (isError ? '●' : '✓') + '</span><span>' + esc(msg) + '</span>';
    wrap.appendChild(item);
    setTimeout(function () { item.remove(); }, 2800);
  }

  // 按钮提交中状态：禁用 + 换文案，fn 返回的 Promise 结束后恢复，防止重复点击重复提交。
  // fn 里要自己 catch 掉错误（toast），这里只负责按钮状态。按钮已被重渲染掉时不再恢复。
  function runBusy(btn, busyText, fn) {
    if (!btn || btn.disabled) return Promise.resolve();
    var orig = btn.innerHTML;
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    if (busyText) btn.textContent = busyText;
    var p;
    try { p = Promise.resolve(fn()); } catch (e) { p = Promise.reject(e); }
    return p.catch(function (e) { toast((e && e.message) || '操作失败', true); }).finally(function () {
      if (!document.body.contains(btn)) return;
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
      btn.innerHTML = orig;
    });
  }

  // 危险操作二次确认：第一次点击把按钮变成「再点一次确认」，3 秒内再点才执行，超时自动复原
  function confirmTap(btn, confirmText, onConfirm) {
    if (btn.getAttribute('data-confirming') === '1') {
      clearTimeout(btn._confirmTimer);
      btn.removeAttribute('data-confirming');
      btn.classList.remove('is-confirming');
      if (btn._confirmOrig != null) btn.innerHTML = btn._confirmOrig;
      onConfirm();
      return;
    }
    btn._confirmOrig = btn.innerHTML;
    btn.setAttribute('data-confirming', '1');
    btn.classList.add('is-confirming');
    btn.textContent = confirmText;
    btn._confirmTimer = setTimeout(function () {
      if (btn.getAttribute('data-confirming') !== '1') return;
      btn.removeAttribute('data-confirming');
      btn.classList.remove('is-confirming');
      btn.innerHTML = btn._confirmOrig;
    }, 3000);
  }

  // 确认弹窗：说明 + 危险按钮，确认后执行 onOk（可返回 Promise，期间按钮显示处理中）
  function confirmSheet(title, message, okText, onOk, okClass) {
    openSheet(title,
      '<p class="sl-muted" style="font-size:13.5px;margin:0 0 16px;line-height:1.6">' + esc(message) + '</p>' +
      '<div style="display:flex;gap:10px">' +
        '<button type="button" id="sl-confirm-cancel" class="ios-btn ios-btn-gray" style="flex:1">取消</button>' +
        '<button type="button" id="sl-confirm-ok" class="ios-btn ' + (okClass || 'ios-btn-danger') + '" style="flex:1">' + esc(okText) + '</button>' +
      '</div>',
      function (root) {
        root.querySelector('#sl-confirm-cancel').addEventListener('click', closeSheet);
        var ok = root.querySelector('#sl-confirm-ok');
        ok.addEventListener('click', function () { runBusy(ok, '处理中...', onOk); });
      });
  }

  var sheetReturnFocus = null;
  var FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

  function onSheetKeydown(e) {
    if (e.key === 'Escape') { closeSheet(); return; }
    // Tab 焦点锁在弹窗内循环，不会跑到背后的页面上
    if (e.key !== 'Tab') return;
    var sheet = document.querySelector('#sl-sheet-backdrop .ios-sheet');
    if (!sheet) return;
    var items = Array.prototype.filter.call(sheet.querySelectorAll(FOCUSABLE), function (el) { return el.offsetParent !== null; });
    if (!items.length) { e.preventDefault(); sheet.focus(); return; }
    var first = items[0], last = items[items.length - 1];
    var inside = sheet.contains(document.activeElement);
    if (e.shiftKey && (document.activeElement === first || !inside)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !inside)) { e.preventDefault(); first.focus(); }
  }

  // 手机底部弹窗：按住顶栏往下拖超过 90px（或快速下滑）关闭，拖得不够就弹回
  function bindSheetSwipe(backdrop) {
    var sheet = backdrop.querySelector('.ios-sheet');
    var head = backdrop.querySelector('.ios-sheet-head');
    if (!sheet || !head || !window.matchMedia || !window.matchMedia('(max-width: 767px)').matches) return;
    var startY = 0, startT = 0, dy = 0, dragging = false, pid = null;
    head.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' || e.target.closest('button,a,input')) return;
      dragging = true; pid = e.pointerId; startY = e.clientY; startT = Date.now(); dy = 0;
      sheet.style.transition = 'none';
      try { head.setPointerCapture(pid); } catch (err) {}
    });
    head.addEventListener('pointermove', function (e) {
      if (!dragging || e.pointerId !== pid) return;
      dy = Math.max(0, e.clientY - startY);
      sheet.style.transform = 'translateY(' + dy + 'px)';
    });
    function end(e) {
      if (!dragging || (e && e.pointerId !== pid)) return;
      dragging = false;
      var fast = dy > 40 && dy / Math.max(1, Date.now() - startT) > 0.6;
      sheet.style.transition = 'transform .22s cubic-bezier(.22, 1, .36, 1)';
      if (dy > 90 || fast) {
        sheet.style.transform = 'translateY(100%)';
        setTimeout(closeSheet, 180);
      } else {
        sheet.style.transform = '';
      }
    }
    head.addEventListener('pointerup', end);
    head.addEventListener('pointercancel', end);

    // 内容已经滚到顶时，在内容区往下拉也能关闭（往上滑仍然是正常滚动）
    var body = backdrop.querySelector('.ios-sheet-body');
    if (!body) return;
    var tY = 0, tT = 0, pulling = false, tracking = false;
    body.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1 || body.scrollTop > 0) { tracking = false; return; }
      if (e.target.closest && e.target.closest('input,textarea,select,[contenteditable]')) { tracking = false; return; }
      tracking = true; pulling = false; tY = e.touches[0].clientY; tT = Date.now(); dy = 0;
    }, { passive: true });
    body.addEventListener('touchmove', function (e) {
      if (!tracking) return;
      var d = e.touches[0].clientY - tY;
      if (!pulling) {
        if (d <= 4 || body.scrollTop > 0) { if (d < -4) tracking = false; return; }
        pulling = true; startT = tT;
        sheet.style.transition = 'none';
      }
      if (e.cancelable) e.preventDefault();
      dy = Math.max(0, d);
      sheet.style.transform = 'translateY(' + dy + 'px)';
    }, { passive: false });
    function tEnd() {
      if (!tracking) return;
      tracking = false;
      if (!pulling) return;
      pulling = false; dragging = true; pid = null;
      end();
    }
    body.addEventListener('touchend', tEnd);
    body.addEventListener('touchcancel', tEnd);
  }

  /* ---- 弹窗与返回键：打开弹窗时压一条历史记录，返回键 / 侧滑返回只关弹窗，不让背后页面跳走 ---- */
  var sheetHist = { backPending: false, pendingNav: null, pushAfterBack: false };
  function isSheetEntry() { return !!(window.history && history.state && history.state.slSheet); }
  function pushSheetHistory() {
    if (!window.history || !history.pushState) return;
    if (sheetHist.backPending) { sheetHist.pushAfterBack = true; return; }
    if (isSheetEntry()) return;
    try { history.pushState({ slSheet: 1 }, '', location.href); } catch (e) {}
  }
  function popSheetHistory() {
    if (!isSheetEntry() || sheetHist.backPending) return;
    sheetHist.backPending = true;
    history.back();
  }
  function onHistoryPop() {
    if (sheetHist.backPending) {
      // 关闭弹窗时自己发起的 back 完成了：补上期间被推迟的跳转 / 新弹窗的历史记录
      sheetHist.backPending = false;
      var nav = sheetHist.pendingNav;
      sheetHist.pendingNav = null;
      if (sheetHist.pushAfterBack) { sheetHist.pushAfterBack = false; if (state.sheetOpen) pushSheetHistory(); }
      if (nav) navigateTo(nav);
      return;
    }
    if (state.sheetOpen) { closeSheet(false, true); return; }
    // 前进 / 后退（站内点击跳转也会触发 popstate，靠 appNavAt 区分）：紧接着的 hashchange 恢复该页上次的滚动位置
    if (Date.now() - (state.appNavAt || 0) > 400) state.historyNavAt = Date.now();
    // 落到一条已经没有弹窗的旧记录上（比如弹窗里点链接跳走后再返回）：当普通记录处理
    if (isSheetEntry()) { try { history.replaceState(null, '', location.href); } catch (e) {} }
  }

  /* ---- 弹窗打开时锁住背后页面（iOS 上 body overflow:hidden 锁不住，用 position:fixed） ---- */
  var lockedScrollY = null;
  function lockPageScroll() {
    if (lockedScrollY !== null) return;
    lockedScrollY = window.pageYOffset || 0;
    var bs = document.body.style;
    bs.position = 'fixed'; bs.top = (-lockedScrollY) + 'px'; bs.left = '0'; bs.right = '0'; bs.width = '100%';
  }
  function unlockPageScroll() {
    if (lockedScrollY === null) return;
    var y = lockedScrollY;
    lockedScrollY = null;
    var bs = document.body.style;
    bs.position = ''; bs.top = ''; bs.left = ''; bs.right = ''; bs.width = '';
    if (window.scrollTo) window.scrollTo(0, y);
  }

  /* ---- 软键盘：弹窗跟随可视区域（visualViewport），输入框获得焦点时滚到可见位置 ---- */
  var sheetVV = null;
  function bindSheetViewport(backdrop) {
    unbindSheetViewport();
    var vv = window.visualViewport;
    var fit = function () {
      if (!vv) return;
      backdrop.style.top = vv.offsetTop + 'px';
      backdrop.style.bottom = 'auto';
      backdrop.style.height = vv.height + 'px';
    };
    var onFocus = function (e) {
      var t = e.target;
      if (!t || !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      setTimeout(function () {
        if (!document.body.contains(t)) return;
        try { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (err) { t.scrollIntoView(); }
      }, 300);
    };
    backdrop.addEventListener('focusin', onFocus);
    if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit(); }
    sheetVV = { vv: vv, fit: fit };
  }
  function unbindSheetViewport() {
    if (!sheetVV) return;
    if (sheetVV.vv) { sheetVV.vv.removeEventListener('resize', sheetVV.fit); sheetVV.vv.removeEventListener('scroll', sheetVV.fit); }
    sheetVV = null;
  }

  function openSheet(title, bodyHtml, onMount, opts) {
    opts = opts || {};
    // 连续开弹窗（如订单 → 支付）时保留最初触发的元素，关闭后焦点回到它
    var firstOpen = !state.sheetOpen;
    if (firstOpen) sheetReturnFocus = document.activeElement;
    closeSheet('chain');
    state.sheetOpen = true;
    if (firstOpen) { lockPageScroll(); pushSheetHistory(); }
    var backdrop = document.createElement('div');
    backdrop.id = 'sl-sheet-backdrop';
    backdrop.className = 'ios-sheet-backdrop';
    backdrop.innerHTML =
      '<div class="ios-sheet' + (opts.wide ? ' ios-sheet-wide' : '') + '" role="dialog" aria-modal="true" aria-labelledby="sl-sheet-title" tabindex="-1">' +
        '<div class="ios-sheet-head">' +
          '<span class="ios-sheet-grabber" aria-hidden="true"></span>' +
          '<strong id="sl-sheet-title" style="font-size:16px">' + esc(title) + '</strong>' +
          '<button type="button" id="sl-sheet-close" class="ios-btn ios-btn-gray ios-btn-sm">关闭</button>' +
        '</div>' +
        '<div class="ios-sheet-body">' + bodyHtml + '</div>' +
      '</div>';
    document.body.classList.add('sl-sheet-open');
    document.body.appendChild(backdrop);
    bindSheetViewport(backdrop);
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) closeSheet();
    });
    backdrop.querySelector('#sl-sheet-close').addEventListener('click', closeSheet);
    window.addEventListener('keydown', onSheetKeydown);
    bindSheetSwipe(backdrop);
    if (typeof onMount === 'function') onMount(backdrop);
    // 焦点移进弹窗（不自动聚焦输入框，免得手机上一打开就弹键盘）
    var sheetEl = backdrop.querySelector('.ios-sheet');
    if (sheetEl && !sheetEl.contains(document.activeElement)) { try { sheetEl.focus({ preventScroll: true }); } catch (e) { sheetEl.focus(); } }
  }

  // keepFocus === true：路由切换时关闭，不恢复焦点、不动历史记录；'chain'：openSheet 连续开弹窗，连滚动锁也保留。
  // fromHistory：由返回键触发，历史记录已经退回，不再 back。
  function closeSheet(keepFocus, fromHistory) {
    var chain = keepFocus === 'chain';
    if (chain) keepFocus = true;
    if (state.pollTimer) { clearInterval(state.pollTimer); state.pollTimer = null; }
    window.removeEventListener('keydown', onSheetKeydown);
    document.body.classList.remove('sl-sheet-open');
    var wasOpen = state.sheetOpen;
    state.sheetOpen = false;
    unbindSheetViewport();
    var el = document.getElementById('sl-sheet-backdrop');
    if (el) el.remove();
    // 连续开弹窗时 openSheet 会马上再锁一次，这里只在真正关闭时解锁
    if (wasOpen && !chain) unlockPageScroll();
    if (wasOpen && keepFocus !== true && fromHistory !== true) popSheetHistory();
    if (el && keepFocus !== true && sheetReturnFocus && document.body.contains(sheetReturnFocus)) {
      try { sheetReturnFocus.focus({ preventScroll: true }); } catch (e) {}
    }
    if (keepFocus !== true) sheetReturnFocus = null;
    // 关弹窗后把公告条的滚动倒计时重打满，避免刚关掉就立刻切走、用户还没看清当前这条
    if (el && state.noticeTickerRestart) state.noticeTickerRestart();
  }

  /* -------------------- API Client -------------------- */
  // 后端 User 中间件对无效/已注销的令牌返回 403「未登录或登陆已过期」（不是 401），两种都按登录失效处理；
  // 其它 403（如业务拒绝）带的是别的提示，不受影响
  function isAuthExpired(status, json) {
    if (status === 401) return true;
    if (status !== 403) return false;
    var msg = (json && json.message) || '';
    return /未登录|登[陆录]已过期/.test(msg);
  }

  function api(path, opts) {
    opts = opts || {};
    var base = (window.routerBase || '/').replace(/\/?$/, '/');
    var headers = { 'Accept': 'application/json' };
    var token = getToken();
    if (token && !opts.noAuth) headers['Authorization'] = token;
    var fetchOpts = { method: opts.method || 'GET', headers: headers };
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      fetchOpts.body = JSON.stringify(opts.body);
    }
    return fetch(base + 'api/v1/' + path, fetchOpts).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (json) {
        if (isAuthExpired(res.status, json) && !opts.noAuth) {
          // 登录态失效（被其它设备「登出其他设备」、会话被后台删除、令牌过期等）：清掉本地令牌并回到登录页，
          // 否则令牌一直留在本地，每个页面都报「未登录或登陆已过期」，连「退出登录」所在的个人页都打不开
          clearToken();
          state.sub = null; state.info = null;
          if (!isAuthRoute(state.route)) {
            if (!state.authExpiredToastAt || Date.now() - state.authExpiredToastAt > 3000) {
              state.authExpiredToastAt = Date.now();
              toast('登录已失效，请重新登录', true);
            }
            navigate('login');
          }
          var authErr = new Error((json && json.message) || '登录已过期，请重新登录');
          authErr.status = res.status;
          authErr.authExpired = true;
          throw authErr;
        }
        if (!res.ok) {
          var firstErr = json && json.errors && Object.values(json.errors)[0];
          var msg = (Array.isArray(firstErr) ? firstErr[0] : null) || (json && json.message) || ('请求失败 (' + res.status + ')');
          var err = new Error(msg);
          err.status = res.status;
          err.data = json && json.data;
          throw err;
        }
        return json;
      });
    });
  }

  function copyText(text, okMsg) {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast(okMsg || '已复制到剪贴板');
      }, function () {
        fallbackCopy(text, okMsg);
      });
    } else {
      fallbackCopy(text, okMsg);
    }
  }

  function fallbackCopy(text, okMsg) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast(okMsg || '已复制到剪贴板'); }
    catch (e) { toast('复制失败，请手动复制', true); }
    ta.remove();
  }

  /* -------------------- Routing -------------------- */
  function parseHash() {
    var h = location.hash || '';
    var qIdx = h.indexOf('?');
    var queryStr = qIdx !== -1 ? h.slice(qIdx + 1) : '';
    var clean = (qIdx !== -1 ? h.slice(0, qIdx) : h).replace(/^#\/?/, '');
    var parts = clean.split('/').filter(Boolean);
    var route = parts[0] || (getToken() ? 'dashboard' : 'login');
    var param = parts[1] || null;
    var query = {};
    if (queryStr) {
      queryStr.split('&').forEach(function (kv) {
        var pair = kv.split('=');
        if (pair[0]) query[decodeURIComponent(pair[0])] = decodeURIComponent(pair[1] || '');
      });
    }
    return { route: route, param: param, query: query };
  }

  function navigate(route, param) {
    navigateTo('#/' + route + (param ? '/' + encodeURIComponent(param) : ''));
  }

  function navigateTo(target) {
    // 刚关弹窗、历史记录还在退回中：等退回完成再跳，否则新页面会被这次 back 退掉
    if (sheetHist.backPending) { sheetHist.pendingNav = target; return; }
    if (location.hash === target) { onRouteChange(); return; }
    // 弹窗开着直接跳页：替换掉弹窗那条记录，免得返回时多停一下
    state.appNavAt = Date.now();
    if (state.sheetOpen && isSheetEntry()) { location.replace(target); return; }
    location.hash = target;
  }

  function isAuthRoute(r) {
    return r === 'login' || r === 'register' || r === 'reset-password';
  }

  function activeDockKey(route) {
    if (route === 'dashboard' || route === 'traffic' || route === 'activity' || route === 'lottery') return 'dashboard';
    if (route === 'plan') return 'plan';
    if (route === 'node') return 'node';
    if (route === 'ticket') return 'ticket';
    return 'profile';
  }

  /* -------------------- Data Loaders -------------------- */
  var dashboardInFlight = null;
  function loadDashboardData(force) {
    if (!force && state.sub) return Promise.resolve();
    if (!force && dashboardInFlight) return dashboardInFlight;
    dashboardInFlight = Promise.all([
      api('user/getSubscribe').then(function (r) { state.sub = r.data; }),
      api('user/info').then(function (r) { state.info = r.data; }).catch(function () {}),
      api('user/invite/fetch').then(function (r) { state.invite = r.data; }).catch(function () {}),
      api('user/notice/fetch').then(function (r) {
        state.notices = Array.isArray(r.data) ? r.data : [];
        state.noticeTotal = Number(r.total) || state.notices.length;
        state.noticePage = 1;
        if (state.noticeTickerIdx >= state.notices.length) state.noticeTickerIdx = 0;
      }).catch(function () {}),
      api('user/server/fetch').then(function (r) { state.servers = Array.isArray(r.data) ? r.data : []; }).catch(function () {}),
      api('user/activity/fetch').then(function (r) { state.activities = Array.isArray(r.data) ? r.data : []; }).catch(function () {}),
      api('user/checkin/status').then(function (r) { state.checkin = r.data || null; }).catch(function () {}),
      api('user/lottery/status').then(function (r) { state.lottery = r.data || null; }).catch(function () {}),
      api('user/comm/config').then(function (r) { state.userConfig = r.data; }).catch(function () {}),
      api('user/getStat').then(function (r) { state.stat = r.data; }).catch(function () {}),
      api('user/stat/getTrafficLog').then(function (r) { state.trafficLogs = Array.isArray(r.data) ? r.data : []; }).catch(function () {})
    ]).then(function () {
      state.dashLoadedAt = Date.now();
    }).finally(function () {
      dashboardInFlight = null;
    });
    return dashboardInFlight;
  }

  // 该路由是否已有可直接显示的缓存数据：有就先渲染缓存、后台刷新，没有才显示骨架屏
  function hasRouteData(route) {
    if (route === 'dashboard') return !!state.sub;
    if (route === 'plan') return !!(state.sub && state.plans);
    if (route === 'node') return state.servers != null;
    if (route === 'order') return state.orders != null;
    if (route === 'ticket') return state.tickets != null;
    if (route === 'invite') return !!(state.sub && state.invite && state.inviteDetails);
    if (route === 'traffic') return !!(state.sub && state.trafficLogs);
    if (route === 'knowledge') return state.knowledge != null;
    if (route === 'activity') return state.activities != null;
    if (route === 'lottery') return state.lottery != null;
    if (route === 'profile') return !!(state.sub && state.sessions);
    return false;
  }

  var DASH_STALE_MS = 60 * 1000;          // 切回首页时超过 1 分钟就后台刷新一次
  var DASH_AUTO_REFRESH_MS = 5 * 60 * 1000; // 停在页面上时每 5 分钟刷新一次（页面在后台时不刷）

  // 后台刷新完成后重渲染当前页；用户正在页面里的输入框打字时不打断，等下次再刷
  function softRender(route) {
    if (state.route !== route || state.loadingRoute) return;
    var ae = document.activeElement;
    var app = document.getElementById('app');
    if (ae && app && app.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
    var y = window.scrollY;
    render();
    if (y && window.scrollTo) window.scrollTo(0, y);
  }

  function refreshDashboardInBackground() {
    if (dashboardInFlight || !getToken()) return;
    loadDashboardData(true).then(function () { softRender(state.route); }).catch(function () {});
  }

  function loadRouteData(route) {
    if (route === 'dashboard') {
      // 未开通订阅时首页要展示推荐套餐和待支付订单，顺带拉一次
      return loadDashboardData(false).then(function () {
        if (planState() !== 'none') return;
        return Promise.all([
          state.plans ? null : api('user/plan/fetch').then(function (r) { state.plans = Array.isArray(r.data) ? r.data : []; }).catch(function () {}),
          api('user/order/fetch').then(function (r) { state.orders = Array.isArray(r.data) ? r.data : []; }).catch(function () {})
        ]);
      });
    }
    if (route === 'plan') {
      return Promise.all([
        loadDashboardData(false),
        api('user/plan/fetch').then(function (r) { state.plans = Array.isArray(r.data) ? r.data : []; }),
        // 顺带拉订单列表，套餐页顶部提示未支付订单
        api('user/order/fetch').then(function (r) { state.orders = Array.isArray(r.data) ? r.data : []; }).catch(function () {})
      ]);
    }
    if (route === 'node') {
      return api('user/server/fetch').then(function (r) { state.servers = Array.isArray(r.data) ? r.data : []; });
    }
    if (route === 'order') {
      return api('user/order/fetch').then(function (r) { state.orders = Array.isArray(r.data) ? r.data : []; });
    }
    if (route === 'ticket') {
      return api('user/ticket/fetch').then(function (r) { state.tickets = Array.isArray(r.data) ? r.data : []; });
    }
    if (route === 'invite') {
      return Promise.all([
        loadDashboardData(false),
        api('user/invite/fetch').then(function (r) { state.invite = r.data; }),
        api('user/invite/details').then(function (r) {
          state.inviteDetails = Array.isArray(r.data) ? r.data : [];
          state.inviteDetailsTotal = Number(r.total) || state.inviteDetails.length;
          state.inviteDetailsPage = 1;
        }).catch(function () {}),
        api('user/invite/rewards').then(function (r) { state.inviteRewards = r.data || null; state.inviteRewardsPage = 1; }).catch(function () {})
      ]);
    }
    if (route === 'traffic') {
      return Promise.all([
        loadDashboardData(false),
        api('user/stat/getTrafficLog').then(function (r) { state.trafficLogs = Array.isArray(r.data) ? r.data : []; })
      ]);
    }
    if (route === 'activity') {
      return Promise.all([
        loadDashboardData(false),
        api('user/activity/fetch').then(function (r) { state.activities = Array.isArray(r.data) ? r.data : []; }),
        api('user/checkin/status').then(function (r) { state.checkin = r.data || null; }).catch(function () {}),
        api('user/lottery/status').then(function (r) { state.lottery = r.data || null; }).catch(function () {})
      ]);
    }
    if (route === 'lottery') {
      resetLotteryFx();
      return Promise.all([
        loadDashboardData(false),
        api('user/lottery/status').then(function (r) { state.lottery = r.data || null; })
      ]);
    }
    if (route === 'knowledge') {
      return api('user/knowledge/fetch?language=zh-CN').then(function (r) { state.knowledge = r.data || {}; });
    }
    if (route === 'profile') {
      return Promise.all([
        loadDashboardData(false),
        api('user/getActiveSession').then(function (r) { state.sessions = Array.isArray(r.data) ? r.data : []; }).catch(function () {}),
        api('user/gift-card/history').then(function (r) { state.giftHistory = Array.isArray(r.data) ? r.data : []; }).catch(function () {})
      ]);
    }
    return Promise.resolve();
  }

  /* -------------------- Actions & Sheets -------------------- */
  function resolveSubscribeFetchUrl(subUrl) {
    var baseUrl = String(subUrl || '').trim();
    if (!baseUrl) return '';
    try {
      var parsed = new URL(baseUrl, location.origin);
      // Avoid Mixed Content or cross-origin blocks when subscribe_url uses http:// or another origin
      if ((location.protocol === 'https:' && parsed.protocol === 'http:') || parsed.origin !== location.origin) {
        baseUrl = location.origin + parsed.pathname + parsed.search;
      }
    } catch (e) {}
    return baseUrl + (baseUrl.indexOf('?') === -1 ? '?flag=meta' : '&flag=meta');
  }

  function planState() {
    var s = state.sub || {};
    if (!s.plan_id || !s.plan) return 'none';
    if (s.expired_at && Number(s.expired_at) * 1000 <= Date.now()) return 'expired';
    return 'ok';
  }
  function needPlan() {
    if (planState() === 'expired') toast('订阅已到期，请先续费', true);
    else toast('请先订阅套餐', true);
    navigate('plan');
  }

  function exportClashConfig() {
    if (planState() !== 'ok') {
      if (!state.sub) {
        api('user/getSubscribe').then(function (r) { state.sub = r.data; exportClashConfig(); }).catch(function (e) { toast(e.message, true); });
        return;
      }
      needPlan();
      return;
    }
    var subUrl = state.sub && state.sub.subscribe_url;
    if (!subUrl) {
      api('user/getSubscribe').then(function (r) {
        state.sub = r.data;
        if (state.sub && state.sub.subscribe_url) exportClashConfig();
        else toast('暂无订阅链接', true);
      }).catch(function (e) { toast(e.message, true); });
      return;
    }
    var dlUrl = resolveSubscribeFetchUrl(subUrl);
    fetch(dlUrl).then(function (r) {
      if (!r.ok) throw new Error('配置文件获取失败');
      return r.text();
    }).then(function (text) {
      if (!text || text.indexOf('proxies') === -1) throw new Error('暂未获取到有效配置');
      var blob = new Blob([text], { type: 'text/yaml' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'StarLink.yaml';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      toast('已导出 StarLink.yaml');
    }).catch(function () {
      toast('导出失败，请复制订阅链接手动导入', true);
    });
  }

  function openSubscribeSheet() {
    if (planState() !== 'ok') {
      if (!state.sub) {
        api('user/getSubscribe').then(function (r) { state.sub = r.data; openSubscribeSheet(); }).catch(function (e) { toast(e.message, true); });
        return;
      }
      needPlan();
      return;
    }
    var url = (state.sub && state.sub.subscribe_url) || '';
    if (!url) { toast('当前暂无有效订阅链接', true); return; }
    var enc = encodeURIComponent(url);
    var b64 = btoa(unescape(encodeURIComponent(url)));
    var qrSvg = window.SLQR ? window.SLQR.toSvg(url, 176) : '';
    var nameEnc = encodeURIComponent(siteTitle());

    var html =
      '<div style="text-align:center;margin-bottom:16px">' +
        '<div style="display:inline-block;padding:10px;background:#fff;border-radius:16px;box-shadow:var(--ios-shadow)">' + qrSvg + '</div>' +
        '<div class="sl-muted" style="font-size:12px;margin-top:8px">使用 Shadowrocket / 客户端扫码导入</div>' +
      '</div>' +
      '<div class="ios-group" style="margin-bottom:14px">' +
        '<div class="ios-row ios-row-clickable" data-action="copy-sub">' +
          '<div class="ios-badge-icon" style="background:var(--ios-accent)">' + ICONS.copy + '</div>' +
          '<div style="flex:1;min-width:0"><div style="font-size:14px;font-weight:600">复制订阅链接</div><div class="sl-muted" style="font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(url) + '</div></div>' +
          '<span class="sl-faint">›</span>' +
        '</div>' +
        // 一键导入按当前系统排序：对应客户端放最前并标「推荐」
        (function () {
          var pf = userPlatform();
          var rows = [
            { best: ['ios'], html: '<a class="ios-row ios-row-clickable" href="shadowrocket://add/sub://' + esc(b64) + '?remark=' + nameEnc + '">' +
                '<div class="ios-badge-icon" style="background:#5856d6">' + ICONS.rocket + '</div>' +
                '<div style="flex:1"><div style="font-size:14px;font-weight:600">导入到 Shadowrocket</div><div class="sl-muted" style="font-size:12px">iOS / iPadOS 一键拉起</div></div>' +
                '<span class="sl-faint">›</span>' +
              '</a>' },
            { best: ['windows', 'mac', 'android', 'linux'], html: '<a class="ios-row ios-row-clickable" href="clash://install-config?url=' + enc + '&name=' + nameEnc + '">' +
                '<div class="ios-badge-icon" style="background:var(--ios-green)">' + ICONS.laptop + '</div>' +
                '<div style="flex:1"><div style="font-size:14px;font-weight:600">导入到 Clash Verge / FlClash</div><div class="sl-muted" style="font-size:12px">Windows / macOS / Android</div></div>' +
                '<span class="sl-faint">›</span>' +
              '</a>' },
            { best: [], html: '<a class="ios-row ios-row-clickable" href="surge:///install-config?url=' + enc + '">' +
                '<div class="ios-badge-icon" style="background:var(--ios-orange)">' + ICONS.bolt + '</div>' +
                '<div style="flex:1"><div style="font-size:14px;font-weight:600">导入到 Surge / Loon</div><div class="sl-muted" style="font-size:12px">Apple 生态专业客户端</div></div>' +
                '<span class="sl-faint">›</span>' +
              '</a>' }
          ];
          rows.forEach(function (r, i) { r.i = i; r.rec = !!pf && r.best.indexOf(pf) !== -1; });
          rows.sort(function (a, b) { return (b.rec - a.rec) || (a.i - b.i); });
          return rows.map(function (r) { return r.rec ? r.html.replace('<span class="sl-faint">›</span>', '<span class="ios-pill ios-pill-blue" style="font-size:10.5px">推荐</span><span class="sl-faint">›</span>') : r.html; }).join('');
        })() +
        '<div class="ios-row ios-row-clickable" data-action="export-yaml">' +
          '<div class="ios-badge-icon" style="background:var(--ios-teal)">' + ICONS.download + '</div>' +
          '<div style="flex:1"><div style="font-size:14px;font-weight:600">导出配置文件 (StarLink.yaml)</div><div class="sl-muted" style="font-size:12px">Clash Meta 标准 YAML 直接下载</div></div>' +
          '<span class="sl-faint">›</span>' +
        '</div>' +
      '</div>';

    openSheet('一键导入订阅', html, function (root) {
      root.querySelector('[data-action="copy-sub"]').addEventListener('click', function () {
        copyText(url, '订阅链接已复制');
      });
      root.querySelector('[data-action="export-yaml"]').addEventListener('click', exportClashConfig);
    });
  }

  /* -------------------- 公告：已读记录 / 公告中心 -------------------- */
  // 已读按 id + updated_at 记在本地：管理员改了公告内容会重新变成未读
  function noticeKey(n) { return String(n && n.id) + ':' + String((n && (n.updated_at || n.created_at)) || ''); }
  function readNoticeKeys() {
    try {
      var arr = JSON.parse(localStorage.getItem(NOTICE_READ_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function isNoticeRead(n) { return readNoticeKeys().indexOf(noticeKey(n)) !== -1; }
  function unreadNoticeCount() {
    var keys = readNoticeKeys();
    return (state.notices || []).filter(function (n) { return keys.indexOf(noticeKey(n)) === -1; }).length;
  }
  function markNoticesRead(list) {
    var keys = readNoticeKeys();
    var changed = false;
    (list || []).forEach(function (n) {
      var k = noticeKey(n);
      if (keys.indexOf(k) === -1) { keys.push(k); changed = true; }
    });
    if (!changed) return;
    if (keys.length > 200) keys = keys.slice(-200);
    try { localStorage.setItem(NOTICE_READ_KEY, JSON.stringify(keys)); } catch (e) {}
    syncNoticeUnreadUi();
  }
  // 只改未读标记，不整页重渲染（弹窗开着时首页还在背后）
  function syncNoticeUnreadUi() {
    var keys = readNoticeKeys();
    document.querySelectorAll('[data-notice-key]').forEach(function (el) {
      el.classList.toggle('is-unread', keys.indexOf(el.getAttribute('data-notice-key')) === -1);
    });
    var unread = unreadNoticeCount();
    document.querySelectorAll('[data-notice-unread-count]').forEach(function (el) {
      el.textContent = unread > 0 ? (unread + ' 条未读') : '';
      el.hidden = unread === 0;
    });
    var bar = document.getElementById('sl-notice-bar');
    if (bar) bar.classList.toggle('has-unread', unread > 0);
  }

  function noticeTags(n) {
    var t = n && n.tags;
    if (typeof t === 'string') {
      try { t = JSON.parse(t); } catch (e) { t = t ? [t] : []; }
    }
    return Array.isArray(t) ? t.filter(function (x) { return x != null && String(x).trim() !== ''; }).slice(0, 3) : [];
  }
  function noticeTagsHtml(n) {
    return noticeTags(n).map(function (t) { return '<span class="sl-notice-tag">' + esc(t) + '</span>'; }).join('');
  }
  // 公告时间：今天 / 昨天 / N 天前 / 具体日期
  function noticeTime(n) {
    var ts = n && (n.updated_at || n.created_at);
    if (!ts) return '';
    var ms = Number(ts) > 1e12 ? Number(ts) : Number(ts) * 1000;
    if (!Number.isFinite(ms)) return fmtDate(ts);
    var d0 = new Date(); d0.setHours(0, 0, 0, 0);
    var d1 = new Date(ms); d1.setHours(0, 0, 0, 0);
    var days = Math.round((d0 - d1) / 86400000);
    if (days <= 0) return '今天';
    if (days === 1) return '昨天';
    if (days < 7) return days + ' 天前';
    return fmtDate(ts);
  }
  function noticeIconHtml(n, cls) {
    return n.img_url
      ? '<img class="' + cls + '" src="' + esc(n.img_url) + '" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'">'
      : '<span class="' + cls + ' sl-notice-icon-fallback">📢</span>';
  }

  function loadMoreNotices() {
    var next = (state.noticePage || 1) + 1;
    return api('user/notice/fetch?current=' + next).then(function (r) {
      var list = Array.isArray(r.data) ? r.data : [];
      var seen = {};
      state.notices.forEach(function (n) { seen[n.id] = true; });
      list.forEach(function (n) { if (!seen[n.id]) state.notices.push(n); });
      state.noticePage = next;
      if (r.total != null) state.noticeTotal = Number(r.total) || state.noticeTotal;
      if (!list.length) state.noticeTotal = state.notices.length;
    });
  }

  // 公告中心：一个弹窗里两种视图——列表（全部公告、未读标记、加载更多）和详情（上一条/下一条）
  // 从首页公告条点进来直接看详情；从「全部」点进来先看列表
  function openNoticeSheet(idx, startInList) {
    var notices = state.notices || [];
    if (!notices.length) return;
    var view = startInList ? { mode: 'list' } : { mode: 'detail', idx: Math.max(0, Math.min(notices.length - 1, idx || 0)), fromList: false };
    var listScroll = 0;
    var root = null;
    var loadingMore = false;

    function body() { return root && root.querySelector('.ios-sheet-body'); }
    function setTitle(t) { var el = root && root.querySelector('.ios-sheet-head strong'); if (el) el.textContent = t; }

    function listHtml() {
      var keys = readNoticeKeys();
      var unread = unreadNoticeCount();
      var hasMore = state.noticeTotal > state.notices.length;
      return (
        '<div class="sl-notice-list-head">' +
          '<span class="sl-muted">共 ' + Math.max(state.noticeTotal, state.notices.length) + ' 条' + (unread ? ' · <b style="color:var(--ios-red)">' + unread + ' 条未读</b>' : '') + '</span>' +
          (unread ? '<button type="button" class="ios-btn ios-btn-tinted ios-btn-sm" data-notice-act="read-all">全部标为已读</button>' : '') +
        '</div>' +
        '<div class="ios-group sl-notice-list">' +
          state.notices.map(function (n, i) {
            var isUnread = keys.indexOf(noticeKey(n)) === -1;
            return '<button type="button" class="sl-notice-item' + (isUnread ? ' is-unread' : '') + '" data-notice-key="' + esc(noticeKey(n)) + '" data-notice-open="' + i + '">' +
              noticeIconHtml(n, 'sl-notice-item-icon') +
              '<span class="sl-notice-item-main">' +
                '<span class="sl-notice-item-title"><i class="sl-notice-dot-unread" aria-hidden="true"></i>' + esc(n.title) + '</span>' +
                '<span class="sl-notice-item-meta">' + noticeTagsHtml(n) + '<span>' + esc(noticeTime(n)) + '</span></span>' +
                '<span class="sl-notice-item-sum">' + esc(plainText(n.content)) + '</span>' +
              '</span>' +
              '<span class="sl-faint" aria-hidden="true">›</span>' +
            '</button>';
          }).join('') +
        '</div>' +
        (hasMore ? '<button type="button" class="ios-btn ios-btn-gray ios-btn-block" style="margin-top:14px" data-notice-act="more">' + (loadingMore ? '加载中…' : '加载更多') + '</button>' : '')
      );
    }

    function detailHtml(i) {
      var n = state.notices[i];
      var total = state.notices.length;
      return (
        (view.fromList || total > 1 ? '<div class="sl-notice-detail-top">' +
          '<button type="button" class="sl-notice-link" data-notice-act="list">‹ 全部公告</button>' +
          (total > 1 ? '<span class="sl-faint sl-tabular">' + (i + 1) + ' / ' + Math.max(total, state.noticeTotal) + '</span>' : '') +
        '</div>' : '') +
        '<h2 class="sl-notice-detail-title">' + esc(n.title) + '</h2>' +
        '<div class="sl-notice-item-meta" style="margin-bottom:14px">' + noticeTagsHtml(n) + '<span>' + fmtDate(n.updated_at || n.created_at, true) + '</span></div>' +
        (n.img_url ? '<img src="' + esc(n.img_url) + '" alt="" class="sl-notice-detail-img">' : '') +
        '<div class="sl-prose">' + sanitizeHtml(n.content || '') + '</div>' +
        (total > 1 ?
          '<div class="sl-notice-pager">' +
            '<button type="button" class="ios-btn ios-btn-gray ios-btn-sm" data-notice-step="-1"' + (i === 0 ? ' disabled' : '') + '>‹ 上一条</button>' +
            '<button type="button" class="ios-btn ios-btn-gray ios-btn-sm" data-notice-step="1"' + (i >= total - 1 ? ' disabled' : '') + '>下一条 ›</button>' +
          '</div>' : '')
      );
    }

    function paint() {
      var b = body();
      if (!b) return;
      if (view.mode === 'list') {
        setTitle('公告中心');
        b.innerHTML = listHtml();
        b.scrollTop = listScroll;
      } else {
        setTitle('公告');
        var n = state.notices[view.idx];
        if (!n) { view = { mode: 'list' }; paint(); return; }
        b.innerHTML = detailHtml(view.idx);
        b.scrollTop = 0;
        markNoticesRead([n]);
        // 详情看到哪条，首页公告条就停在哪条（公告条只滚前 5 条，超出的不动）
        if (state.noticeTickerShow) state.noticeTickerShow(view.idx);
      }
    }

    function step(d) {
      if (view.mode !== 'detail') return;
      var target = view.idx + d;
      if (target < 0 || target >= state.notices.length) return;
      view.idx = target;
      paint();
    }

    function onKey(e) {
      // 弹窗关掉（或被别的弹窗替换）后自己解绑
      if (!root || !root.isConnected) { window.removeEventListener('keydown', onKey); return; }
      if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowRight') step(1);
    }

    openSheet(view.mode === 'list' ? '公告中心' : '公告', '', function (r) {
      root = r;
      r.querySelector('.ios-sheet').classList.add('sl-notice-sheet');
      r.querySelector('.ios-sheet-body').addEventListener('click', function (e) {
        var t = e.target.closest('[data-notice-open],[data-notice-act],[data-notice-step]');
        if (!t || t.disabled) return;
        if (t.hasAttribute('data-notice-open')) {
          listScroll = body().scrollTop;
          view = { mode: 'detail', idx: Number(t.getAttribute('data-notice-open')), fromList: true };
          paint();
        } else if (t.hasAttribute('data-notice-step')) {
          step(Number(t.getAttribute('data-notice-step')));
        } else {
          var act = t.getAttribute('data-notice-act');
          if (act === 'list') { view = { mode: 'list' }; paint(); }
          else if (act === 'read-all') { markNoticesRead(state.notices); paint(); }
          else if (act === 'more' && !loadingMore) {
            loadingMore = true; listScroll = body().scrollTop; paint();
            loadMoreNotices().catch(function (err) { toast(err.message || '加载失败', true); })
              .then(function () { loadingMore = false; if (view.mode === 'list') { listScroll = body().scrollTop; paint(); } });
          }
        }
      });
      window.addEventListener('keydown', onKey);
      paint();
    });
  }

  function renderPaymentIcon(icon) {
    var raw = String(icon || '').trim();
    if (!raw) return '<span class="sl-pay-icon-emoji">💳</span>';
    if (/^(https?:\/\/|\/|data:image\/)/i.test(raw)) {
      return '<img class="sl-pay-icon-img" src="' + esc(raw) + '" alt="" onerror="this.style.display=\'none\'" />';
    }
    if (/^<svg[\s>]/i.test(raw)) {
      return '<span class="sl-pay-icon-emoji">' + sanitizeHtml(raw) + '</span>';
    }
    return '<span class="sl-pay-icon-emoji">' + esc(raw) + '</span>';
  }

  function planPeriods(plan) {
    return PERIODS.filter(function (p) {
      var v = plan[p[0]];
      return v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) && Number(v) >= 0;
    });
  }

  // 优惠码券面：8 折 / 立减 ¥5
  function couponFace(c) {
    var v = Number(c && c.value) || 0;
    if (Number(c && c.type) === 2) {
      var zhe = (100 - v) / 10;
      return { big: (Number.isInteger(zhe) ? String(zhe) : zhe.toFixed(1)) + '折', small: '折扣券' };
    }
    return { big: money(v), small: '立减券' };
  }

  // 按失败原因给一句「接下来怎么办」
  function couponErrHint(msg) {
    msg = String(msg || '');
    if (/无效|Invalid/i.test(msg)) return '请核对大小写，以及字母 O 和数字 0、字母 I 和数字 1 有没有输反。';
    if (/过期|expired/i.test(msg)) return '这个码的活动已经结束了，可以问问客服有没有新的码。';
    if (/未到|not yet/i.test(msg)) return '活动还没开始，到了开始时间再来用。';
    if (/无可用次数|no longer/i.test(msg)) return '这个码的名额已经被用完了。';
    if (/每人|per person/i.test(msg)) return '你已经用过这个码了，每个码有每人使用次数限制。';
    if (/自己/.test(msg)) return '你生成的邀请优惠码是给好友用的，自己下单不能用。';
    return '';
  }

  function openPlanCheckoutSheet(plan) {
    var available = planPeriods(plan);
    if (!available.length) { toast('该套餐暂无可用购买周期', true); return; }
    var selectedPeriod = available[0][0];
    if (state.checkoutPeriod && available.some(function (p) { return p[0] === state.checkoutPeriod; })) selectedPeriod = state.checkoutPeriod;
    state.checkoutPeriod = null;
    // 从活动「去下单」进来时预填活动优惠码，打开后自动验证一次
    var couponInputVal = state.checkoutCoupon || '';
    state.checkoutCoupon = null;
    var couponInfo = null;
    // 验证失败：{ msg, alternatives（券有效但不适用当前套餐/周期时，后端给出的可用组合）, coupon }
    var couponErr = null;
    var couponBusy = false;
    var pendingOrders = null;
    // 服务端试算（user/order/preview）：含旧套餐折抵、会员折扣和余额抵扣；拿不到时退回本地只算优惠券
    var quote = null;
    var quoteErr = '';
    var quoteSeq = 0;
    var sheetRoot = null;

    // 验证优惠码。silent：换周期/换套餐后的自动重验，成功不打扰
    function verifyCoupon(code, silent) {
      var root = sheetRoot;
      couponInputVal = code;
      if (!code) { couponErr = { msg: '请先输入优惠码' }; renderCheckout(root); return Promise.resolve(false); }
      couponBusy = true;
      couponErr = null;
      renderCheckout(root);
      return api('user/coupon/check', {
        method: 'POST',
        body: { code: code, plan_id: plan.id, period: selectedPeriod }
      }).then(function (r) {
        couponBusy = false;
        couponInfo = r.data || {};
        couponInfo._code = code;
        couponErr = null;
        fetchQuote();
        renderCheckout(root);
        if (!silent && navigator.vibrate) { try { navigator.vibrate(12); } catch (err) { /* 不支持就算了 */ } }
        return true;
      }).catch(function (e) {
        couponBusy = false;
        couponInfo = null;
        var d = e && e.data && typeof e.data === 'object' ? e.data : null;
        couponErr = {
          msg: (e && e.message) || '验证失败',
          alternatives: d && d.reason === 'not_applicable' && Array.isArray(d.alternatives) ? d.alternatives : null,
          coupon: d && d.coupon
        };
        fetchQuote();
        renderCheckout(root);
        var box = root.querySelector('.sl-coupon-err');
        if (box && box.scrollIntoView) box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        return false;
      });
    }

    // 换到别的套餐/周期（来自「换这个」），带着优惠码重新验证
    function switchTo(nextPlan, period) {
      var code = couponInputVal;
      if (nextPlan && Number(nextPlan.id) !== Number(plan.id)) {
        plan = nextPlan;
        available = planPeriods(plan);
        var head = sheetRoot && sheetRoot.querySelector('.ios-sheet-body');
        if (head) head.scrollTop = 0;
      }
      if (available.some(function (p) { return p[0] === period; })) selectedPeriod = period;
      couponInfo = null;
      fetchQuote();
      return verifyCoupon(code, true);
    }

    function fetchQuote() {
      var seq = ++quoteSeq;
      quote = null;
      quoteErr = '';
      api('user/order/preview', {
        method: 'POST',
        body: { plan_id: plan.id, period: selectedPeriod, coupon_code: couponInfo ? couponInfo._code : undefined }
      }).then(function (r) {
        if (seq !== quoteSeq) return;
        quote = r && r.data && typeof r.data === 'object' ? r.data : null;
        if (quote) quote._code = couponInfo ? couponInfo._code : null;
        if (sheetRoot) renderCheckout(sheetRoot);
      }).catch(function (e) {
        if (seq !== quoteSeq) return;
        var msg = String((e && e.message) || '');
        // 网络失败或后端还没有这个接口（404）就静默退回本地估算，不挡下单
        if (!(e instanceof TypeError) && msg.indexOf('(404)') === -1) quoteErr = msg;
        if (sheetRoot) renderCheckout(sheetRoot);
      });
    }

    function quoteBreakdown(q) {
      var parts = [];
      if (Number(q.coupon_amount) > 0) parts.push('优惠券 -' + money(q.coupon_amount));
      if (Number(q.vip_amount) > 0) parts.push('会员折扣 -' + money(q.vip_amount));
      if (Number(q.surplus_amount) > 0) parts.push('旧套餐折抵 -' + money(q.surplus_amount));
      if (Number(q.balance_amount) > 0) parts.push('余额 -' + money(q.balance_amount));
      return parts.join(' · ');
    }

    function calcFinal(baseCents) {
      if (!couponInfo) return baseCents;
      if (Number(couponInfo.type) === 1) return Math.max(0, baseCents - Number(couponInfo.value || 0));
      if (Number(couponInfo.type) === 2) return Math.max(0, Math.round(baseCents * (100 - Number(couponInfo.value || 0)) / 100));
      return baseCents;
    }

    function couponSaving() {
      if (!couponInfo) return 0;
      if (quote && Number(quote.coupon_amount) >= 0 && quote._code === couponInfo._code) return Number(quote.coupon_amount) || 0;
      var base = Number(plan[selectedPeriod]) || 0;
      return base - calcFinal(base);
    }

    function couponTicketHtml() {
      var c = couponInfo;
      var face = couponFace(c);
      var meta = [];
      if (c.ended_at) meta.push('有效期至 ' + fmtDate(c.ended_at));
      if (c.limit_use_with_user) meta.push('每人限用 ' + Number(c.limit_use_with_user) + ' 次');
      if (Array.isArray(c.limit_period) && c.limit_period.length) {
        var names = c.limit_period.map(function (k) { var hit = PERIODS.find(function (p) { return p[0] === k; }); return hit ? hit[1] : null; }).filter(Boolean);
        if (names.length) meta.push('仅限' + names.join('/'));
      }
      if (Array.isArray(c.limit_plan_ids) && c.limit_plan_ids.length) meta.push('限指定套餐');
      var saving = couponSaving();
      return '<div class="sl-ticket" role="status">' +
          '<div class="sl-ticket-stub"><b class="sl-tabular">' + esc(face.big) + '</b><small>' + face.small + '</small></div>' +
          '<div class="sl-ticket-main">' +
            '<div class="sl-ticket-top"><div class="sl-ticket-name">' + esc(c.name || '优惠码') + '</div>' +
              '<button type="button" id="sl-coupon-change" class="sl-ticket-change">更换</button></div>' +
            '<span class="sl-ticket-code">' + esc(c._code) + '</span>' +
            (saving > 0 ? '<div class="sl-ticket-save sl-tabular">本单立省 ' + money(saving) + '</div>' : '') +
            (meta.length ? '<div class="sl-ticket-meta">' + esc(meta.join(' · ')) + '</div>' : '') +
          '</div>' +
        '</div>';
    }

    function couponErrHtml() {
      var e = couponErr;
      var alts = Array.isArray(e.alternatives) ? e.alternatives : null;
      var title = e.msg;
      var desc = '';
      if (alts) {
        var name = e.coupon && e.coupon.name ? '「' + e.coupon.name + '」' : '这个码';
        title = name + '不能用于当前' + (alts.some(function (a) { return Number(a.plan_id) === Number(plan.id); }) ? '周期' : '套餐');
        desc = alts.length ? '它可以用在下面这些套餐，点「换这个」直接切过去并带上优惠：' : '目前没有在售的套餐能用这个码。';
      } else {
        desc = couponErrHint(e.msg);
      }
      return '<div class="sl-coupon-err" role="alert">' +
          '<div class="sl-coupon-err-t">' + ICONS.alert + '<span>' + esc(title) + '</span></div>' +
          (desc ? '<div class="sl-coupon-err-d">' + esc(desc) + '</div>' : '') +
          (alts && alts.length ? '<div class="sl-coupon-alts">' + alts.map(function (a, idx) {
            var pname = (PERIODS.find(function (p) { return p[0] === a.period; }) || [a.period, a.period])[1];
            var same = Number(a.plan_id) === Number(plan.id);
            return '<div class="sl-coupon-alt">' +
                '<div class="sl-coupon-alt-info"><b>' + esc(same ? pname : a.plan_name) + '</b><small>' + esc(same ? '当前套餐' : pname) + ' · 原价 ' + money(a.price) + '</small></div>' +
                '<em class="sl-tabular">' + money(a.payable) + '</em>' +
                '<button type="button" class="sl-coupon-alt-go" data-coupon-alt="' + idx + '">' + (same ? '换周期' : '换这个') + '</button>' +
              '</div>';
          }).join('') + '</div>' : '') +
        '</div>';
    }

    function buildCouponHtml() {
      if (couponInfo) return '<div style="margin-bottom:14px">' + couponTicketHtml() + '</div>';
      return '<div style="margin-bottom:14px">' +
          '<div class="sl-coupon-row">' +
            '<input id="sl-coupon-input" class="ios-field-box sl-coupon-input' + (couponErr ? ' is-err' : '') + '" placeholder="有优惠码就填在这里" value="' + esc(couponInputVal) + '"' +
              ' autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-invalid="' + (couponErr ? 'true' : 'false') + '" />' +
            '<button type="button" id="sl-coupon-btn" class="ios-btn ios-btn-tinted"' + (couponBusy ? ' disabled' : '') + '>' + (couponBusy ? '验证中' : '验证') + '</button>' +
          '</div>' +
          (couponErr ? couponErrHtml() : '') +
        '</div>';
    }

    function buildBodyHtml() {
      var userBal = state.info ? Number(state.info.balance || 0) : 0;
      return (
        '<div class="ios-card ios-card-pad" style="margin-bottom:14px">' +
          '<div style="font-size:18px;font-weight:700">' + esc(plan.name) + '</div>' +
          '<div class="sl-prose" style="font-size:12.5px;margin-top:6px">' + renderMarkdown(plan.content || '') + '</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;font-size:12.5px">' +
            '<span class="ios-pill ios-pill-blue">流量 ' + (plan.transfer_enable == null ? '不限' : esc(plan.transfer_enable) + ' GB') + '</span>' +
            '<span class="ios-pill ios-pill-gray">' + (plan.speed_limit ? esc(plan.speed_limit) + ' Mbps' : '不限速') + '</span>' +
            '<span class="ios-pill ios-pill-gray">' + (plan.device_limit ? esc(plan.device_limit) + ' 台设备' : '不限设备') + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="ios-section-title">选择订阅周期</div>' +
        '<div class="sl-period-grid" style="margin-bottom:14px">' +
          available.map(function (p) {
            var active = p[0] === selectedPeriod;
            // 多月周期：显示折合月价；有月付价时再算相对月付省了多少
            var months = PERIOD_MONTHS[p[0]];
            var perMonth = months ? Number(plan[p[0]]) / months : null;
            var monthly = Number(plan.month_price);
            var save = (months && plan.month_price != null && monthly > 0) ? Math.round((1 - perMonth / monthly) * 100) : 0;
            return '<button type="button" class="sl-period-pill ' + (active ? 'is-active' : '') + '" data-period="' + esc(p[0]) + '">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:12px;color:var(--ios-muted)"><span>' + esc(p[1]) + '</span>' +
                (save >= 1 ? '<span class="sl-period-save">省 ' + save + '%</span>' : '') + '</div>' +
              '<div class="sl-tabular" style="font-size:16px;font-weight:700;margin-top:2px;color:' + (active ? 'var(--ios-accent)' : 'var(--ios-text)') + '">' + money(plan[p[0]]) + '</div>' +
              (perMonth != null ? '<div class="sl-muted sl-tabular" style="font-size:11px;margin-top:1px">折合 ' + money(Math.round(perMonth)) + '/月</div>' : '') +
            '</button>';
          }).join('') +
        '</div>' +
        (quote && Number(quote.type) === 3 ?
          '<div class="sl-quote-card" style="margin:0 0 14px">' +
            '<span class="sl-quote-ic">' + ICONS.sparkle + '</span>' +
            '<div><div class="sl-quote-title">升级换套餐' + (Number(quote.surplus_amount) > 0 ? '，旧套餐折抵 ' + money(quote.surplus_amount) : '') + '</div>' +
            '<div class="sl-quote-text">' + (Number(quote.surplus_amount) > 0 ? '当前套餐还没用完的部分已折算抵扣（最多抵新套餐价的一半）。' : '当前套餐没有可折抵的剩余价值。') +
            '付款后立即换成新套餐，到期时间从付款当天起按所选周期计算。</div></div>' +
          '</div>' : '') +
        '<div class="ios-section-title">优惠码（可选）</div>' +
        buildCouponHtml() +
        (userBal > 0 && !quote ? '<div class="sl-muted" style="font-size:12px;padding-left:4px">当前账户余额 ' + money(userBal) + '，下单时将自动抵扣</div>' : '') +
        (pendingOrders && pendingOrders.length ?
          '<div class="ios-card ios-card-pad" style="margin-top:12px;border:1px solid var(--ios-orange)">' +
            '<div style="font-size:13.5px;font-weight:700;color:var(--ios-orange)">存在未付款订单</div>' +
            '<div class="sl-muted" style="font-size:12px;margin-top:4px">' + esc((pendingOrders[0].plan && pendingOrders[0].plan.name) || '待支付订单') + ' · ' + money(pendingOrders[0].total_amount) + '</div>' +
            '<div style="display:flex;gap:8px;margin-top:10px">' +
              '<button type="button" id="sl-go-pending" class="ios-btn ios-btn-primary ios-btn-sm" style="flex:1">去支付</button>' +
              '<button type="button" id="sl-cancel-pending" class="ios-btn ios-btn-danger ios-btn-sm" style="flex:1">取消旧订单</button>' +
            '</div>' +
          '</div>' : '')
      );
    }

    function buildFootHtml() {
      var base = Number(plan[selectedPeriod]) || 0;
      var finalAmt = quote ? Number(quote.payable_amount) || 0 : calcFinal(base);
      var detail = quote ? quoteBreakdown(quote) : '';
      var label = quote ? (detail ? '实付' : '应付金额') : '预估金额' + (finalAmt < base ? ' · 已优惠 ' + money(base - finalAmt) : '');
      return (
        (quoteErr ?
          '<div class="sl-quote-warn">' + ICONS.alert + '<span>' + esc(quoteErr) + '</span></div>' : '') +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px">' +
          '<div style="min-width:0">' +
            '<div class="sl-muted" style="font-size:11.5px">' + label + '</div>' +
            '<div style="display:flex;align-items:baseline;gap:6px">' +
              '<strong class="sl-tabular" style="font-size:22px;color:var(--ios-accent)">' + money(finalAmt) + '</strong>' +
              (finalAmt < base ? '<del class="sl-muted sl-tabular" style="font-size:13px">' + money(base) + '</del>' : '') +
            '</div>' +
            (detail ? '<div class="sl-quote-detail sl-tabular">' + esc(detail) + '</div>' : '') +
          '</div>' +
          '<button type="button" id="sl-order-submit" class="ios-btn ios-btn-primary" style="flex:1;max-width:240px"' + (quoteErr ? ' disabled' : '') + '>' + (quoteErr ? '暂不可购买' : '提交订单并支付') + '</button>' +
        '</div>'
      );
    }

    function renderCheckout(root) {
      sheetRoot = root;
      // 试算异步回来会重绘，先保住用户正在输入的优惠码
      var liveInp = root.querySelector('#sl-coupon-input');
      if (liveInp) couponInputVal = liveInp.value;
      var sheet = root.querySelector('.ios-sheet');
      root.querySelector('.ios-sheet-body').innerHTML = buildBodyHtml();
      var foot = sheet.querySelector('.ios-sheet-foot');
      if (!foot) {
        foot = document.createElement('div');
        foot.className = 'ios-sheet-foot';
        sheet.appendChild(foot);
      }
      foot.innerHTML = buildFootHtml();
      mountSheet(root);
    }

    function mountSheet(root) {
      root.querySelectorAll('[data-period]').forEach(function (el) {
        el.addEventListener('click', function () {
          var inp = root.querySelector('#sl-coupon-input');
          if (inp) couponInputVal = inp.value;
          selectedPeriod = el.getAttribute('data-period');
          var code = couponInfo ? couponInfo._code : (couponErr ? String(couponInputVal || '').trim() : '');
          couponInfo = null;
          couponErr = null;
          fetchQuote();
          if (code) verifyCoupon(code, true);
          else renderCheckout(root);
        });
      });
      var changeCoupon = root.querySelector('#sl-coupon-change');
      if (changeCoupon) {
        changeCoupon.addEventListener('click', function () {
          couponInputVal = couponInfo ? couponInfo._code : couponInputVal;
          couponInfo = null;
          couponErr = null;
          fetchQuote();
          renderCheckout(root);
          var ci = root.querySelector('#sl-coupon-input');
          if (ci) { ci.focus(); ci.select(); }
        });
      }
      var couponInp = root.querySelector('#sl-coupon-input');
      if (couponInp) {
        couponInp.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter') { ev.preventDefault(); verifyCoupon(couponInp.value.trim()); }
        });
        // 改了码就把上一次的失败提示收起来，免得红框一直挂着
        couponInp.addEventListener('input', function () {
          if (!couponErr) return;
          couponErr = null;
          couponInp.classList.remove('is-err');
          couponInp.setAttribute('aria-invalid', 'false');
          var box = root.querySelector('.sl-coupon-err');
          if (box) box.remove();
        });
      }
      var couponBtn = root.querySelector('#sl-coupon-btn');
      if (couponBtn) {
        couponBtn.addEventListener('click', function () {
          verifyCoupon(root.querySelector('#sl-coupon-input').value.trim());
        });
      }
      root.querySelectorAll('[data-coupon-alt]').forEach(function (b) {
        b.addEventListener('click', function () {
          var alts = couponErr && couponErr.alternatives;
          var a = alts && alts[Number(b.getAttribute('data-coupon-alt'))];
          if (!a) return;
          b.disabled = true;
          var known = (state.plans || []).find(function (x) { return Number(x.id) === Number(a.plan_id); });
          if (Number(a.plan_id) === Number(plan.id)) known = plan;
          var getPlan = known ? Promise.resolve(known) : api('user/plan/fetch?id=' + encodeURIComponent(a.plan_id)).then(function (r) { return r.data; });
          getPlan.then(function (np) {
            if (!np) throw new Error('套餐不存在');
            return switchTo(np, a.period);
          }).catch(function (e) {
            b.disabled = false;
            toast(e.message || '切换失败', true);
          });
        });
      });
      var goPend = root.querySelector('#sl-go-pending');
      if (goPend && pendingOrders && pendingOrders[0]) {
        goPend.addEventListener('click', function () {
          openOrderDetailSheet(pendingOrders[0].trade_no);
        });
      }
      var cancelPend = root.querySelector('#sl-cancel-pending');
      if (cancelPend && pendingOrders && pendingOrders[0]) {
        cancelPend.addEventListener('click', function () {
          runBusy(cancelPend, '取消中...', function () { return api('user/order/cancel', { method: 'POST', body: { trade_no: pendingOrders[0].trade_no } }).then(function () {
            toast('旧订单已取消，请重新提交');
            pendingOrders = null;
            state.orders = null;
            renderCheckout(root);
          }); });
        });
      }
      root.querySelector('#sl-order-submit').addEventListener('click', function () {
        var btn = root.querySelector('#sl-order-submit');
        var inp = root.querySelector('#sl-coupon-input');
        var typed = inp ? inp.value.trim() : '';
        // 填了码却没点验证：先帮他验证，让他看清优惠后的金额再提交
        if (!couponInfo && typed) {
          verifyCoupon(typed).then(function (ok) {
            if (ok) toast('优惠码已用上，确认金额后再提交');
          });
          return;
        }
        var code = couponInfo ? couponInfo._code : '';
        btn.disabled = true;
        btn.textContent = '创建订单中...';
        api('user/order/save', {
          method: 'POST',
          body: { plan_id: plan.id, period: selectedPeriod, coupon_code: code || undefined }
        }).then(function (r) {
          var tradeNo = r.data;
          toast('订单创建成功');
          state.orders = null;
          openOrderDetailSheet(tradeNo);
        }).catch(function (e) {
          btn.disabled = false;
          btn.textContent = '提交订单并支付';
          toast(e.message, true);
          if (String(e.message || '').indexOf('未付款') !== -1) {
            api('user/order/fetch?status=0').then(function (ord) {
              pendingOrders = Array.isArray(ord.data) ? ord.data : [];
              renderCheckout(root);
            }).catch(function () {});
          }
        });
      });
    }

    openSheet('确认订阅方案', '', function (root) {
      renderCheckout(root);
      fetchQuote();
      if (couponInputVal) verifyCoupon(couponInputVal.trim(), true);
    });
  }

  // 手机端跳去支付页后再回来（网关 return_url 是站点首页）：查一次订单，已付款就提示并刷新，没付就重新打开订单详情
  function resumePendingPayment() {
    var tradeNo = null;
    try { tradeNo = sessionStorage.getItem(PAYING_KEY); sessionStorage.removeItem(PAYING_KEY); } catch (e) {}
    if (!tradeNo) return;
    api('user/order/check?trade_no=' + encodeURIComponent(tradeNo)).then(function (chk) {
      if (chk.data === 3 || chk.data === 1) {
        toast('支付已确认，订阅已更新');
        state.sub = null; state.orders = null;
        loadRouteData(state.route).then(render);
      } else if (chk.data === 0) {
        toast('暂未收到支付结果，如已付款请稍候点「刷新订单状态」');
        openOrderDetailSheet(tradeNo);
      }
    }).catch(function () {});
  }

  function openOrderDetailSheet(tradeNo) {
    openSheet('订单详情', '<div class="sl-muted" style="text-align:center;padding:24px">正在加载订单信息...</div>');
    Promise.all([
      api('user/order/detail?trade_no=' + encodeURIComponent(tradeNo)),
      api('user/order/getPaymentMethod?trade_no=' + encodeURIComponent(tradeNo)).catch(function () { return { data: [] }; })
    ]).then(function (res) {
      var order = res[0].data;
      var methods = Array.isArray(res[1].data) ? res[1].data : [];
      var st = ORDER_STATUS[order.status] || ['未知', 'ios-pill-gray'];
      var selectedMethod = methods[0] ? methods[0].id : null;
      var payResult = null;

      function renderOrderBody(root) {
        var body = root.querySelector('.ios-sheet-body');
        var fee = 0;
        var mObj = methods.find(function (m) { return m.id === selectedMethod; });
        if (mObj && (mObj.handling_fee_fixed || mObj.handling_fee_percent)) {
          fee = Math.round((Number(order.total_amount) * (Number(mObj.handling_fee_percent || 0) / 100)) + Number(mObj.handling_fee_fixed || 0));
        }

        var breakdown = [];
        if (Number(order.discount_amount) > 0) breakdown.push(['优惠抵扣', '-' + money(order.discount_amount)]);
        if (Number(order.surplus_amount) > 0) breakdown.push(['旧套餐折抵', '-' + money(order.surplus_amount)]);
        if (Number(order.balance_amount) > 0) breakdown.push(['余额抵扣', '-' + money(order.balance_amount)]);
        if (fee > 0) breakdown.push(['通道手续费', '+' + money(fee)]);

        var html =
          '<div class="ios-card ios-card-pad" style="margin-bottom:14px">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">' +
              '<span style="font-size:16px;font-weight:700">' + esc((order.plan && order.plan.name) || '订阅订单') + '</span>' +
              '<span class="ios-pill ' + st[1] + '">' + st[0] + '</span>' +
            '</div>' +
            '<div class="sl-muted" style="font-size:12px">订单号：' + esc(order.trade_no) + '</div>' +
            '<div class="sl-muted" style="font-size:12px;margin-top:2px">创建时间：' + fmtDate(order.created_at, true) + '</div>' +
            (breakdown.length ? '<div style="margin-top:10px;padding-top:10px;border-top:0.5px solid var(--ios-line);display:grid;gap:4px;font-size:12.5px">' +
              breakdown.map(function (b) {
                return '<div style="display:flex;justify-content:space-between"><span class="sl-muted">' + b[0] + '</span><span class="sl-tabular">' + b[1] + '</span></div>';
              }).join('') +
            '</div>' : '') +
            '<div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:12px;padding-top:12px;border-top:0.5px solid var(--ios-line)">' +
              '<span class="sl-muted" style="font-size:13px">实付金额</span>' +
              '<strong class="sl-tabular" style="font-size:22px;color:var(--ios-accent)">' + money(Number(order.total_amount) + fee) + '</strong>' +
            '</div>' +
          '</div>';

        var footHtml = '';
        if (order.status === 0) {
          if (payResult && (payResult.type === 0 || payResult.type === 1)) {
            if (payResult.type === 0) {
              var qr = window.SLQR ? window.SLQR.toSvg(payResult.data, 188) : '';
              html +=
                '<div class="ios-card ios-card-pad" style="text-align:center;margin-bottom:14px">' +
                  '<div style="display:inline-block;padding:10px;background:#fff;border-radius:16px;box-shadow:var(--ios-shadow)">' + qr + '</div>' +
                  '<div style="font-size:13.5px;font-weight:700;margin-top:10px">请使用对应 App 扫码完成支付</div>' +
                  '<div class="sl-muted" style="font-size:12px;margin-top:4px">支付完成后页面每 3 秒自动检查一次；若已付款未刷新，可点下方刷新状态或返回「我的订阅」确认。</div>' +
                  (String(payResult.data).indexOf('http') === 0 ? '<a class="ios-btn ios-btn-tinted ios-btn-sm" style="margin-top:10px" href="' + esc(payResult.data) + '" target="_blank" rel="noopener">直接打开支付链接</a>' : '') +
                '</div>';
            } else {
              html +=
                '<div class="ios-card ios-card-pad" style="text-align:center;margin-bottom:14px">' +
                  '<div style="font-size:14.5px;font-weight:700">已生成支付页面</div>' +
                  '<div class="sl-muted" style="font-size:12.5px;margin-top:6px">若浏览器未自动打开新窗口，请点击下方按钮前往支付；支付完成后会自动确认。</div>' +
                  (payResult.data ? '<a class="ios-btn ios-btn-primary ios-btn-block" style="margin-top:12px" href="' + esc(payResult.data) + '" target="_blank" rel="noopener">前往支付页面 ↗</a>' : '') +
                '</div>';
            }
            html += '<button type="button" id="sl-pay-refresh" class="ios-btn ios-btn-tinted ios-btn-block">我已完成支付，刷新订单状态</button>';
            footHtml =
              '<div style="display:flex;gap:10px">' +
                '<button type="button" id="sl-pay-back" class="ios-btn ios-btn-gray" style="flex:1">← 更换支付方式</button>' +
                '<button type="button" id="sl-pay-cancel" class="ios-btn ios-btn-danger" style="flex:1">取消订单</button>' +
              '</div>';
          } else {
            if (methods.length) {
              html += '<div class="ios-section-title">选择支付方式</div><div class="ios-group" style="margin-bottom:8px">' +
                methods.map(function (m) {
                  var active = m.id === selectedMethod;
                  var feeText = [];
                  if (Number(m.handling_fee_percent) > 0) feeText.push(Number(m.handling_fee_percent) + '%');
                  if (Number(m.handling_fee_fixed) > 0) feeText.push(money(m.handling_fee_fixed));
                  return '<div class="ios-row ios-row-clickable no-inset ' + (active ? 'sl-pay-row-active' : '') + '" data-mid="' + m.id + '">' +
                    renderPaymentIcon(m.icon) +
                    '<div style="flex:1;min-width:0">' +
                      '<div style="font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(m.name) + '</div>' +
                      (feeText.length ? '<div class="sl-muted" style="font-size:11.5px">手续费 +' + esc(feeText.join(' + ')) + '</div>' : '') +
                    '</div>' +
                    '<span style="width:22px;text-align:right;color:var(--ios-accent);font-weight:700">' + (active ? '✓' : '') + '</span>' +
                  '</div>';
                }).join('') +
              '</div>';
            } else if (Number(order.total_amount) > 0) {
              html += '<div class="ios-card ios-card-pad sl-muted" style="text-align:center;font-size:13px">暂无可用支付方式，请联系客服</div>';
            }
            footHtml =
              '<div style="display:flex;gap:10px">' +
                '<button type="button" id="sl-pay-cancel" class="ios-btn ios-btn-danger" style="flex:1">取消订单</button>' +
                '<button type="button" id="sl-pay-now" class="ios-btn ios-btn-primary" style="flex:2">立即支付</button>' +
              '</div>';
          }
        }
        body.innerHTML = html;
        var sheet = root.querySelector('.ios-sheet');
        var foot = sheet.querySelector('.ios-sheet-foot');
        if (footHtml) {
          if (!foot) {
            foot = document.createElement('div');
            foot.className = 'ios-sheet-foot';
            sheet.appendChild(foot);
          }
          foot.innerHTML = footHtml;
        } else if (foot) {
          foot.remove();
        }

        body.querySelectorAll('[data-mid]').forEach(function (el) {
          el.addEventListener('click', function () {
            selectedMethod = Number(el.getAttribute('data-mid'));
            renderOrderBody(root);
          });
        });

        var backBtn = root.querySelector('#sl-pay-back');
        if (backBtn) {
          backBtn.addEventListener('click', function () {
            if (state.pollTimer) { clearInterval(state.pollTimer); state.pollTimer = null; }
            payResult = null;
            renderOrderBody(root);
          });
        }

        var refreshBtn = body.querySelector('#sl-pay-refresh');
        if (refreshBtn) {
          refreshBtn.addEventListener('click', function () {
            refreshBtn.disabled = true;
            refreshBtn.textContent = '正在查询...';
            api('user/order/check?trade_no=' + encodeURIComponent(order.trade_no)).then(function (chk) {
              if (chk.data === 3 || chk.data === 1) {
                if (state.pollTimer) { clearInterval(state.pollTimer); state.pollTimer = null; }
                toast('支付已确认！');
                state.sub = null; state.orders = null;
                closeSheet();
                loadRouteData(state.route).then(render);
              } else {
                refreshBtn.disabled = false;
                refreshBtn.textContent = '我已完成支付，刷新订单状态';
                toast('暂未收到支付回调，如已付款请稍候再试');
              }
            }).catch(function (e) {
              refreshBtn.disabled = false;
              refreshBtn.textContent = '我已完成支付，刷新订单状态';
              toast(e.message, true);
            });
          });
        }

        var cancelBtn = root.querySelector('#sl-pay-cancel');
        if (cancelBtn) {
          cancelBtn.addEventListener('click', function () {
            if (cancelBtn.disabled) return;
            confirmTap(cancelBtn, '再点一次确认取消', function () { runBusy(cancelBtn, '取消中...', function () { return api('user/order/cancel', { method: 'POST', body: { trade_no: order.trade_no } }).then(function () {
              toast('订单已取消');
              state.orders = null;
              closeSheet();
              if (state.route === 'order') loadRouteData('order').then(render);
            }); }); });
          });
        }

        var payBtn = root.querySelector('#sl-pay-now');
        if (payBtn) {
          payBtn.addEventListener('click', function () {
            if (Number(order.total_amount) > 0 && !selectedMethod) {
              toast('暂无可用支付方式', true);
              return;
            }
            payBtn.disabled = true;
            payBtn.textContent = '拉起支付中...';
            api('user/order/checkout', {
              method: 'POST',
              body: { trade_no: order.trade_no, method: selectedMethod }
            }).then(function (resPay) {
              if (resPay.type === -1) {
                toast('支付成功，订阅已生效');
                state.sub = null; state.orders = null;
                closeSheet();
                navigate('dashboard');
                return;
              }
              if (resPay.type === 1 && resPay.data) {
                // 支付地址要等接口返回才拿到，这时已不在点击事件里：iOS Safari、微信内置浏览器会把 window.open 当弹窗拦掉。
                // 手机上直接在当前页跳转，并记下单号：网关付完回到站点首页时，resumePendingPayment 接着查单/打开订单；
                // 桌面端开新窗口，被拦截时提示用下面的「前往支付页面」按钮（真实点击的链接不会被拦）。
                if (isMobileLike()) {
                  try { sessionStorage.setItem(PAYING_KEY, order.trade_no); } catch (e) {}
                  toast('正在跳转到支付页面...');
                  location.href = resPay.data;
                  return;
                }
                var payWin = null;
                // 不传 noopener（传了会恒返回 null，没法判断是否被拦截），打开后手动断开 opener
                try { payWin = window.open(resPay.data, '_blank'); if (payWin) payWin.opener = null; } catch (e) {}
                toast(payWin ?'已打开支付页面，等待回调确认' : '如未自动打开支付页面，请点击「前往支付页面」');
              }
              payResult = resPay;
              renderOrderBody(root);
              if (state.pollTimer) clearInterval(state.pollTimer);
              state.pollTimer = setInterval(function () {
                api('user/order/check?trade_no=' + encodeURIComponent(order.trade_no)).then(function (chk) {
                  if (chk.data === 3 || chk.data === 1) {
                    clearInterval(state.pollTimer);
                    state.pollTimer = null;
                    toast('支付已确认！');
                    state.sub = null; state.orders = null;
                    closeSheet();
                    loadRouteData(state.route).then(render);
                  }
                }).catch(function () {});
              }, 3000);
            }).catch(function (e) {
              payBtn.disabled = false;
              payBtn.textContent = '立即支付';
              toast(e.message, true);
            });
          });
        }
      }

      var backdrop = document.getElementById('sl-sheet-backdrop');
      if (backdrop) renderOrderBody(backdrop);
    }).catch(function (e) {
      toast(e.message, true);
      closeSheet();
    });
  }

  // 工单问题分类：标题自动加前缀方便客服分拣，并给出「需要写清楚什么」的提示和匹配文档的关键词
  var TICKET_CATS = [
    { key: 'connect', label: '无法连接', icon: 'globe', color: 'var(--ios-red)', level: 1,
      hint: '请写明：使用的系统和客户端、哪个节点连不上（全部还是个别）、报错提示或截图。',
      placeholder: '例如：Windows + Clash Verge，日本节点都超时，香港正常',
      kw: ['连接', '连不上', '超时', '节点', '客户端', '导入', '订阅', '更新', '延迟', 'clash', 'shadowrocket', 'v2ray', '教程'] },
    { key: 'pay', label: '支付 / 订单', icon: 'wallet', color: 'var(--ios-orange)', level: 1,
      hint: '请写明：订单号（在「我的订单」里可复制）、支付方式、付款时间；已扣款未开通请附付款截图。',
      placeholder: '例如：订单 2026121400001 已用支付宝付款，套餐未开通',
      kw: ['支付', '付款', '订单', '开通', '续费', '退款', '优惠', '余额'] },
    { key: 'route', label: '线路定制', icon: 'rocket', color: 'var(--ios-indigo)', level: 0,
      hint: '请写明：所在地区和运营商（电信/联通/移动）、主要用途、想要的节点地区。',
      placeholder: '例如：上海电信，晚上看视频卡，想要日本住宅线路',
      kw: ['三网', '线路', '定制', '优化', '运营商', '电信', '联通', '移动', '住宅'] },
    { key: 'other', label: '账号 / 其他', icon: 'chat', color: 'var(--ios-teal)', level: 0,
      hint: '把遇到的情况和期望的结果写清楚，客服能更快处理。',
      placeholder: '请详细描述遇到的问题或需求...',
      kw: ['账号', '邮箱', '密码', '邀请', '佣金', '设备'] }
  ];
  // 关闭弹窗去看文档后再回来，已填内容不丢
  var ticketDraft = null;

  // 按分类关键词 + 标题里的词给文档打分，标题命中权重高于正文，取前 3 篇
  function matchTicketArticles(cat, subject) {
    var groups = state.knowledge && typeof state.knowledge === 'object' ? state.knowledge : {};
    var all = [];
    Object.keys(groups).forEach(function (k) { if (Array.isArray(groups[k])) all = all.concat(groups[k]); });
    if (!all.length) return [];
    var subj = normDocTitle(subject);
    var grams = [];
    for (var i = 0; i + 2 <= subj.length; i++) grams.push(subj.slice(i, i + 2));
    var kws = (cat ? cat.kw : []);
    return all.map(function (a) {
      var t = normDocTitle(a.title);
      var b = String(a.body || '').toLowerCase().slice(0, 2000);
      var score = 0;
      kws.forEach(function (w) { if (t.indexOf(w) !== -1) score += 3; else if (b.indexOf(w) !== -1) score += 1; });
      grams.forEach(function (g) { if (t.indexOf(g) !== -1) score += 2; else if (b.indexOf(g) !== -1) score += 0.5; });
      return { a: a, score: score };
    }).filter(function (x) { return x.score >= 3; })
      .sort(function (x, y) { return y.score - x.score; })
      .slice(0, 3)
      .map(function (x) { return x.a; });
  }

  function openNewTicketSheet() {
    var d = ticketDraft || { cat: null, subject: '', message: '', level: 0 };
    ticketDraft = null;
    var cat = TICKET_CATS.find(function (c) { return c.key === d.cat; }) || null;
    var lv = d.level;
    var html =
      '<div style="display:grid;gap:14px">' +
        '<div><div class="ios-section-title" style="padding-left:4px">遇到了什么问题</div>' +
          '<div class="sl-tk-cats" id="sl-tk-cats">' +
            TICKET_CATS.map(function (c) {
              return '<button type="button" class="sl-tk-cat' + (cat && cat.key === c.key ? ' is-active' : '') + '" data-tk-cat="' + c.key + '">' +
                '<span class="sl-tk-cat-ic" style="background:' + c.color + '">' + ICONS[c.icon] + '</span><span>' + esc(c.label) + '</span></button>';
            }).join('') +
          '</div>' +
        '</div>' +
        '<div id="sl-tk-kb"></div>' +
        '<div><div class="ios-section-title" style="padding-left:4px">工单标题</div><input id="sl-tk-subject" class="ios-field-box" placeholder="一句话说明问题，例如：日本节点全部超时" value="' + esc(d.subject) + '" /></div>' +
        '<div><div class="ios-section-title" style="padding-left:4px">优先级</div><div class="ios-seg" id="sl-tk-level">' +
          ['低', '中', '高'].map(function (t, i) { return '<button type="button" data-lv="' + i + '" class="' + (lv === i ? 'is-active' : '') + '">' + t + '</button>'; }).join('') +
        '</div></div>' +
        '<div><div class="ios-section-title" style="padding-left:4px">问题描述</div>' +
          '<div id="sl-tk-hint" class="sl-tk-hint"' + (cat ? '' : ' hidden') + '>' + ICONS.sparkle + '<span>' + esc(cat ? cat.hint : '') + '</span></div>' +
          '<textarea id="sl-tk-msg" class="ios-field-box" rows="5" placeholder="' + esc(cat ? cat.placeholder : '请详细描述遇到的问题或定制需求...') + '">' + esc(d.message) + '</textarea></div>' +
        '<button type="button" id="sl-tk-submit" class="ios-btn ios-btn-primary ios-btn-block">提交工单</button>' +
      '</div>';
    openSheet('发起工单', html, function (root) {
      var subjEl = root.querySelector('#sl-tk-subject');
      var msgEl = root.querySelector('#sl-tk-msg');
      var kbEl = root.querySelector('#sl-tk-kb');
      var kbTimer = null;

      function setLevel(v) {
        lv = v;
        root.querySelectorAll('#sl-tk-level button').forEach(function (x) { x.classList.toggle('is-active', Number(x.getAttribute('data-lv')) === v); });
      }
      function renderKb() {
        var list = (cat || subjEl.value.trim().length >= 2) ? matchTicketArticles(cat, subjEl.value) : [];
        if (!list.length) { kbEl.innerHTML = ''; return; }
        kbEl.innerHTML = '<div class="sl-tk-kb">' +
          '<div class="sl-tk-kb-head">' + ICONS.book + '<span>这些文档可能直接解决你的问题</span></div>' +
          list.map(function (a) {
            return '<button type="button" class="sl-tk-kb-item" data-tk-kb="' + esc(a.id) + '"><span>' + esc(a.title) + '</span><span class="sl-faint">›</span></button>';
          }).join('') +
        '</div>';
        kbEl.querySelectorAll('[data-tk-kb]').forEach(function (b) {
          b.addEventListener('click', function () {
            var id = String(b.getAttribute('data-tk-kb'));
            var art = list.find(function (a) { return String(a.id) === id; });
            if (!art) return;
            ticketDraft = { cat: cat ? cat.key : null, subject: subjEl.value, message: msgEl.value, level: lv };
            openKnowledgeSheet(art, { backToTicket: true });
          });
        });
      }

      root.querySelectorAll('[data-tk-cat]').forEach(function (b) {
        b.addEventListener('click', function () {
          cat = TICKET_CATS.find(function (c) { return c.key === b.getAttribute('data-tk-cat'); });
          root.querySelectorAll('[data-tk-cat]').forEach(function (x) { x.classList.toggle('is-active', x === b); });
          var hint = root.querySelector('#sl-tk-hint');
          hint.hidden = false;
          hint.querySelector('span').textContent = cat.hint;
          msgEl.setAttribute('placeholder', cat.placeholder);
          setLevel(cat.level);
          renderKb();
        });
      });
      root.querySelectorAll('#sl-tk-level button').forEach(function (b) {
        b.addEventListener('click', function () { setLevel(Number(b.getAttribute('data-lv'))); });
      });
      subjEl.addEventListener('input', function () {
        clearTimeout(kbTimer);
        kbTimer = setTimeout(renderKb, 250);
      });
      // 文档列表没加载过就补拉一次，拿到后再匹配
      if (state.knowledge == null) {
        api('user/knowledge/fetch?language=zh-CN').then(function (r) { state.knowledge = r.data || {}; renderKb(); }).catch(function () {});
      } else {
        renderKb();
      }

      root.querySelector('#sl-tk-submit').addEventListener('click', function () {
        var subject = subjEl.value.trim();
        var message = msgEl.value.trim();
        if (!cat) { toast('请先选择问题类型', true); return; }
        if (!subject || !message) { toast('请填写标题和问题描述', true); return; }
        var fullSubject = '[' + cat.label.replace(/\s*\/\s*/g, '/') + '] ' + subject;
        runBusy(root.querySelector('#sl-tk-submit'), '提交中...', function () { return api('user/ticket/save', { method: 'POST', body: { subject: fullSubject, level: lv, message: message } }).then(function () {
          toast('工单已提交');
          closeSheet();
          loadRouteData('ticket').then(render);
        }); });
      });
    });
  }

  // 工单消息：纯文本转义后把 http(s) 链接变成可点链接（气泡本身 white-space: pre-wrap，换行原样保留）
  function linkifyText(raw) {
    var html = esc(raw == null ? '' : String(raw));
    return html.replace(/(^|[\s(（\[【：:])(https?:\/\/[^\s<>"'）】，。；]+)/g, function (_, pre, url) {
      var trail = '';
      var m = url.match(/[.,;:!?)\]]+$/);
      if (m) { trail = m[0]; url = url.slice(0, -trail.length); }
      return pre + '<a href="' + url + '" target="_blank" rel="noopener noreferrer">' + url + '</a>' + trail;
    });
  }

  function ticketBubbleHtml(m) {
    return '<div class="ios-msg-bubble ' + (m.is_me ? 'ios-msg-me' : 'ios-msg-staff') + '">' +
      '<div>' + linkifyText(m.message) + '</div>' +
      '<div style="font-size:11px;opacity:.7;margin-top:4px">' + fmtDate(m.created_at, true) + '</div>' +
    '</div>';
  }

  function openTicketChatSheet(ticketId) {
    openSheet('工单对话', '<div class="sl-muted" style="text-align:center;padding:24px">加载对话中...</div>');
    api('user/ticket/fetch?id=' + encodeURIComponent(ticketId)).then(function (r) {
      var t = r.data;
      var msgs = Array.isArray(t.message) ? t.message : [];
      var closed = Number(t.status) === 1;
      var isMac = /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || '');
      var html =
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px">' +
          '<div style="font-size:15px;font-weight:700;min-width:0;overflow-wrap:anywhere">' + esc(t.subject) + '</div>' +
          (closed ? '<span class="ios-pill ios-pill-gray">已关闭</span>' : '<button type="button" id="sl-tk-close" class="ios-btn ios-btn-danger ios-btn-sm" style="flex:none">关闭工单</button>') +
        '</div>' +
        '<div class="ios-msg-list" id="sl-tk-msgs">' + msgs.map(ticketBubbleHtml).join('') + '</div>';
      var footHtml = closed ? '' :
        '<div class="sl-tk-compose">' +
          '<textarea id="sl-tk-reply" class="ios-field-box" rows="1" placeholder="输入回复内容…" aria-label="回复内容"></textarea>' +
          '<button type="button" id="sl-tk-send" class="ios-btn ios-btn-primary">发送</button>' +
        '</div>' +
        '<div class="sl-faint sl-tk-hint">' + (isMac ? '⌘' : 'Ctrl') + ' + Enter 发送，Enter 换行</div>';

      var backdrop = document.getElementById('sl-sheet-backdrop');
      if (!backdrop) return;
      var sheet = backdrop.querySelector('.ios-sheet');
      var body = backdrop.querySelector('.ios-sheet-body');
      body.innerHTML = html;
      // 输入框放在弹窗底栏，长对话滚动时一直可见
      if (footHtml) {
        var foot = document.createElement('div');
        foot.className = 'ios-sheet-foot';
        foot.innerHTML = footHtml;
        sheet.appendChild(foot);
      }
      function scrollToBottom() { body.scrollTop = body.scrollHeight; }
      scrollToBottom();

      var closeBtn = backdrop.querySelector('#sl-tk-close');
      if (closeBtn) {
        closeBtn.addEventListener('click', function () {
          if (closeBtn.disabled) return;
          confirmTap(closeBtn, '再点一次确认关闭', function () { runBusy(closeBtn, '关闭中...', function () { return api('user/ticket/close', { method: 'POST', body: { id: t.id } }).then(function () {
            toast('工单已关闭');
            closeSheet();
            loadRouteData('ticket').then(render);
          }); }); });
        });
      }
      var sendBtn = backdrop.querySelector('#sl-tk-send');
      var input = backdrop.querySelector('#sl-tk-reply');
      if (sendBtn && input) {
        var autoSize = function () {
          input.style.height = 'auto';
          input.style.height = Math.min(input.scrollHeight + 2, 160) + 'px';
        };
        input.addEventListener('input', autoSize);
        var send = function () {
          var msg = input.value.trim();
          if (!msg) { input.focus(); return; }
          runBusy(sendBtn, '发送中', function () {
            return api('user/ticket/reply', { method: 'POST', body: { id: t.id, message: msg } }).then(function () {
              // 发送成功直接把消息追加到对话里，不再整窗重载；失败时输入内容保留
              var list = backdrop.querySelector('#sl-tk-msgs');
              if (list) list.insertAdjacentHTML('beforeend', ticketBubbleHtml({ is_me: true, message: msg, created_at: Math.floor(Date.now() / 1000) }));
              input.value = '';
              autoSize();
              scrollToBottom();
              if (state.route === 'ticket') loadRouteData('ticket').then(function () { softRender('ticket'); }, function () {}); // 列表的「待回复」状态同步刷新
            });
          });
        };
        sendBtn.addEventListener('click', send);
        input.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.isComposing) { e.preventDefault(); send(); }
        });
      }
    }).catch(function (e) {
      toast(e.message, true);
      closeSheet();
    });
  }

  // 绑定 Telegram：后端机器人插件用「/bind 订阅链接」绑定，这里只负责引导（打开机器人 + 复制命令）
  function telegramEnabled() {
    return !!(state.userConfig && Number(state.userConfig.is_telegram) === 1);
  }
  function openTelegramSheet() {
    var bot = state.tgBot || null;
    var loading = !bot;
    var failed = false;

    function bodyHtml() {
      var info = state.info || {};
      var bound = !!info.telegram_id;
      var subUrl = (state.sub && state.sub.subscribe_url) || '';
      var cmd = '/bind ' + subUrl;
      var discuss = state.userConfig && state.userConfig.telegram_discuss_link;
      var botUrl = bot ? 'https://t.me/' + encodeURIComponent(bot) : '';
      if (loading) return '<div class="sl-muted" style="text-align:center;padding:40px 0">正在获取机器人信息…</div>';
      if (failed) return '<div class="sl-muted" style="text-align:center;padding:40px 0">机器人暂时不可用，请稍后再试或提交工单</div>';
      var benefits =
        '<div class="sl-tg-ben">' +
          '<div><i style="background:var(--ios-red)">' + ICONS.bell + '</i>到期提醒<small>提前几天和当天</small></div>' +
          '<div><i style="background:var(--ios-teal)">' + ICONS.chart + '</i>随时查流量<small>发送 /traffic</small></div>' +
          '<div><i style="background:var(--ios-indigo)">' + ICONS.link + '</i>找回订阅链接<small>发送 /getlatesturl</small></div>' +
          (discuss ? '<a href="' + esc(discuss) + '" target="_blank" rel="noopener"><i style="background:var(--ios-orange)">' + ICONS.chat + '</i>加入用户群<small>点这里加入</small></a>' : '') +
        '</div>';
      var head =
        '<div class="sl-tg-head">' +
          '<div class="sl-tg-logo" aria-hidden="true">' + ICONS.send + '</div>' +
          '<div class="sl-tg-bot">@' + esc(bot) + '</div>' +
          (bound
            ? '<span class="ios-pill ios-pill-green" style="margin-top:6px">已绑定</span>'
            : '<div class="sl-muted" style="font-size:13px;margin-top:4px">绑定后到期提醒会发到 Telegram，还能随时查流量</div>') +
        '</div>';
      if (bound) {
        return head + benefits +
          '<a class="ios-btn ios-btn-block sl-tg-open" href="' + esc(botUrl) + '" target="_blank" rel="noopener">在 Telegram 中打开</a>' +
          '<div class="sl-muted" style="font-size:12px;margin-top:10px;line-height:1.6;text-align:center">要解绑，在机器人里发送 /unbind</div>';
      }
      return head + benefits +
        '<div class="sl-tg-step">第 1 步 · 打开机器人</div>' +
        '<a class="ios-btn ios-btn-block sl-tg-open" href="' + esc(botUrl) + '" target="_blank" rel="noopener">在 Telegram 中打开</a>' +
        '<div class="sl-tg-step">第 2 步 · 复制下面这条命令发给它</div>' +
        (subUrl
          ? '<div class="sl-tg-cmd"><code>' + esc(cmd) + '</code><button type="button" class="ios-btn ios-btn-tinted ios-btn-sm" data-copy="' + esc(cmd) + '" data-copy-msg="绑定命令已复制，发给机器人即可">' + ICONS.copy + '复制</button></div>'
          : '<div class="sl-muted" style="font-size:13px">暂时拿不到订阅链接，请刷新页面后再试</div>') +
        '<div class="sl-muted" style="font-size:12px;margin:10px 4px 0;line-height:1.6">命令里有你的订阅链接，只发给上面这个机器人，不要发到群里。</div>' +
        '<button type="button" class="ios-btn ios-btn-gray ios-btn-block" id="sl-tg-refresh" style="margin-top:14px;min-height:44px">我已发送，刷新绑定状态</button>';
    }
    function mount(root) {
      root.querySelectorAll('[data-copy]').forEach(function (el) {
        el.addEventListener('click', function () { copyText(el.getAttribute('data-copy'), el.getAttribute('data-copy-msg') || undefined); });
      });
      var refresh = root.querySelector('#sl-tg-refresh');
      if (refresh) refresh.addEventListener('click', function () {
        runBusy(refresh, '刷新中...', function () {
          return api('user/info').then(function (r) {
            state.info = r.data;
            if (state.info && state.info.telegram_id) toast('绑定成功');
            else toast('还没有绑定成功，发送命令后稍等几秒再试', true);
            paint(root);
            if (state.route === 'profile') render();
          });
        });
      });
    }
    function paint(root) {
      var body = root.querySelector('.ios-sheet-body');
      if (!body) return;
      body.innerHTML = bodyHtml();
      mount(root);
    }
    openSheet('绑定 Telegram', bodyHtml(), function (root) {
      mount(root);
      if (!loading) return;
      api('user/telegram/getBotInfo').then(function (r) {
        bot = r && r.data && r.data.username;
        if (!bot) throw new Error('no bot');
        state.tgBot = bot;
      }).catch(function () { failed = true; }).then(function () {
        loading = false;
        if (document.body.contains(root)) paint(root);
      });
    });
  }

  function openGiftCardSheet() {
    var html =
      '<div style="display:grid;gap:12px">' +
        '<input id="sl-gc-code" class="ios-field-box" placeholder="输入礼品卡兑换码" />' +
        '<div id="sl-gc-preview"></div>' +
        '<div style="display:flex;gap:10px">' +
          '<button type="button" id="sl-gc-check" class="ios-btn ios-btn-tinted" style="flex:1">查询预览</button>' +
          '<button type="button" id="sl-gc-redeem" class="ios-btn ios-btn-primary" style="flex:1">立即兑换</button>' +
        '</div>' +
        '<div id="sl-gc-history"></div>' +
      '</div>';
    function historyHtml() {
      var list = Array.isArray(state.giftHistory) ? state.giftHistory : null;
      if (list === null) return '<div class="ios-section-title" style="margin-top:6px">兑换记录</div><div class="sl-muted" style="font-size:12.5px;padding:4px">加载中…</div>';
      if (!list.length) return '';
      return '<div class="ios-section-title" style="margin-top:6px">兑换记录</div><div class="ios-group">' +
        list.slice(0, 20).map(function (h) {
          return '<div class="ios-row no-inset"><div style="flex:1;min-width:0">' +
            '<div style="font-size:14px;font-weight:600">' + esc(h.template_name || '礼品卡') + (h.template_type_name ? ' <span class="ios-pill ios-pill-gray" style="font-size:10.5px">' + esc(h.template_type_name) + '</span>' : '') + '</div>' +
            '<div class="sl-muted sl-tabular" style="font-size:12px">' + esc(h.code || '') + ' · ' + fmtDate(h.created_at, true) + '</div>' +
          '</div></div>';
        }).join('') + '</div>';
    }
    function paintHistory(root) {
      var box = root.querySelector('#sl-gc-history');
      if (box) box.innerHTML = historyHtml();
    }
    openSheet('礼品卡兑换', html, function (root) {
      paintHistory(root);
      if (state.giftHistory == null) {
        api('user/gift-card/history').then(function (r) {
          state.giftHistory = Array.isArray(r.data) ? r.data : [];
        }).catch(function () { state.giftHistory = []; }).then(function () {
          if (document.body.contains(root)) paintHistory(root);
        });
      }
      root.querySelector('#sl-gc-check').addEventListener('click', function () {
        var code = root.querySelector('#sl-gc-code').value.trim();
        if (!code) { toast('请输入兑换码', true); return; }
        runBusy(root.querySelector('#sl-gc-check'), '查询中...', function () { return api('user/gift-card/check', { method: 'POST', body: { code: code } }).then(function (r) {
          var d = r.data || {};
          root.querySelector('#sl-gc-preview').innerHTML =
            '<div class="ios-card ios-card-pad" style="font-size:13px">' +
              '<div><strong>' + esc((d.code_info && d.code_info.template_name) || '礼品卡') + '</strong></div>' +
              '<div class="sl-muted" style="margin-top:4px">' + (d.can_redeem ? '✓ 当前账号满足兑换条件' : esc(d.reason || '暂不可兑换')) + '</div>' +
            '</div>';
        }); });
      });
      root.querySelector('#sl-gc-redeem').addEventListener('click', function () {
        var code = root.querySelector('#sl-gc-code').value.trim();
        if (!code) { toast('请输入兑换码', true); return; }
        runBusy(root.querySelector('#sl-gc-redeem'), '兑换中...', function () { return api('user/gift-card/redeem', { method: 'POST', body: { code: code } }).then(function (r) {
          toast((r.data && r.data.message) || '兑换成功');
          state.sub = null; state.info = null; state.giftHistory = null;
          closeSheet();
          loadRouteData(state.route).then(render);
        }); });
      });
    });
  }

  function openPasswordSheet() {
    var html =
      '<div style="display:grid;gap:12px">' +
        '<input id="sl-pw-old" type="password" class="ios-field-box" placeholder="当前密码" />' +
        '<input id="sl-pw-new" type="password" class="ios-field-box" placeholder="新密码（至少 8 位）" />' +
        '<button type="button" id="sl-pw-save" class="ios-btn ios-btn-primary ios-btn-block">更新密码</button>' +
      '</div>';
    openSheet('修改登录密码', html, function (root) {
      root.querySelector('#sl-pw-save').addEventListener('click', function () {
        var old_password = root.querySelector('#sl-pw-old').value;
        var new_password = root.querySelector('#sl-pw-new').value;
        if (!old_password || !new_password) { toast('请填写完整', true); return; }
        runBusy(root.querySelector('#sl-pw-save'), '保存中...', function () { return api('user/changePassword', { method: 'POST', body: { old_password: old_password, new_password: new_password } }).then(function () {
          toast('密码修改成功');
          closeSheet();
        }); });
      });
    });
  }

  function normDocTitle(s) {
    return String(s || '').trim().toLowerCase().replace(/[《》()（）\s·\-_:：]/g, '');
  }

  function findKnowledgeArticle(queryTitle, currentId) {
    var rawQ = String(queryTitle || '').trim();
    var normQ = normDocTitle(rawQ);
    if (!normQ) return null;
    var groups = state.knowledge || {};
    var all = [];
    Object.keys(groups).forEach(function (k) {
      if (Array.isArray(groups[k])) {
        groups[k].forEach(function (a) { if (a && a.id !== currentId) all.push(a); });
      }
    });
    for (var i = 0; i < all.length; i++) {
      if (String(all[i].title || '').trim() === rawQ) return all[i];
    }
    for (var j = 0; j < all.length; j++) {
      if (normDocTitle(all[j].title) === normQ) return all[j];
    }
    if (normQ.length >= 3) {
      for (var m = 0; m < all.length; m++) {
        var normT = normDocTitle(all[m].title);
        if (normT && (normT.indexOf(normQ) !== -1 || normQ.indexOf(normT) !== -1)) return all[m];
      }
    }
    return null;
  }

  function linkBookTitleRefs(node, currentId) {
    if (!node) return;
    if (node.nodeType === 3) {
      var val = node.nodeValue || '';
      var re = /《([^》\n]{2,40})》/g;
      if (!re.test(val)) return;
      re.lastIndex = 0;
      var frag = document.createDocumentFragment();
      var lastIdx = 0;
      var matchedAny = false;
      var m;
      while ((m = re.exec(val)) !== null) {
        if (m.index > lastIdx) frag.appendChild(document.createTextNode(val.slice(lastIdx, m.index)));
        var target = findKnowledgeArticle(m[1], currentId);
        if (target) {
          matchedAny = true;
          var link = document.createElement('a');
          link.href = '#/knowledge';
          link.setAttribute('data-kb-jump', String(target.id));
          link.textContent = m[0];
          (function (t) {
            link.addEventListener('click', function (ev) {
              ev.preventDefault();
              openKnowledgeSheet(t);
            });
          })(target);
          frag.appendChild(link);
        } else {
          frag.appendChild(document.createTextNode(m[0]));
        }
        lastIdx = m.index + m[0].length;
      }
      if (!matchedAny) return;
      if (lastIdx < val.length) frag.appendChild(document.createTextNode(val.slice(lastIdx)));
      if (node.parentNode) node.parentNode.replaceChild(frag, node);
      return;
    }
    if (node.nodeType === 1 && !/^(?:PRE|CODE|A|SCRIPT|STYLE)$/i.test(node.tagName)) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        linkBookTitleRefs(child, currentId);
      });
    }
  }

  function openKnowledgeSheet(article, opts) {
    opts = opts || {};
    var html =
      '<div style="font-size:18px;font-weight:700;margin-bottom:6px">' + esc(article.title) + '</div>' +
      '<div class="sl-muted" style="font-size:12px;margin-bottom:14px">' + esc(article.category || '文档') + ' · 更新于 ' + fmtDate(article.updated_at, false) + '</div>' +
      '<div class="sl-prose">' + renderMarkdown(article.body || '') + '</div>' +
      // 从发工单弹窗点进来的：看完没解决可以直接回去接着填
      (opts.backToTicket ? '<div class="sl-tk-back"><div class="sl-muted" style="font-size:12.5px">按文档操作后还是不行？</div><button type="button" id="sl-tk-back" class="ios-btn ios-btn-tinted ios-btn-block">继续提交工单</button></div>' : '');
    openSheet('使用文档', html, function (root) {
      var back = root.querySelector('#sl-tk-back');
      if (back) back.addEventListener('click', openNewTicketSheet);
      var prose = root.querySelector('.sl-prose');
      linkBookTitleRefs(prose, article.id);
      root.querySelectorAll('[data-dead-doc-link]').forEach(function (a) {
        a.addEventListener('click', function (e) {
          e.preventDefault();
          var target = findKnowledgeArticle(a.textContent, article.id);
          if (target) {
            openKnowledgeSheet(target);
            return;
          }
          toast('请在文档列表中选择对应客户端教程');
          closeSheet();
        });
      });
    }, { wide: true });
  }

  /* -------------------- View Renderers -------------------- */
  var EYE_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  var EYE_OFF_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  // 常见邮箱的网页版入口：发送验证码后给一个「打开邮箱」按钮，少一步找邮箱的麻烦
  var MAILBOX_LINKS = [
    { re: /^(gmail|googlemail)\.com$/, name: 'Gmail', url: 'https://mail.google.com/' },
    { re: /^(qq|foxmail|vip\.qq)\.com$/, name: 'QQ 邮箱', url: 'https://mail.qq.com/' },
    { re: /^163\.com$/, name: '163 邮箱', url: 'https://mail.163.com/' },
    { re: /^126\.com$/, name: '126 邮箱', url: 'https://mail.126.com/' },
    { re: /^yeah\.net$/, name: 'Yeah 邮箱', url: 'https://mail.yeah.net/' },
    { re: /^(outlook|hotmail|live|msn)\.(com|jp|cn)$/, name: 'Outlook', url: 'https://outlook.live.com/mail/' },
    { re: /^yahoo\.(com|co\.jp)$/, name: 'Yahoo 邮箱', url: 'https://mail.yahoo.com/' },
    { re: /^(icloud|me|mac)\.com$/, name: 'iCloud 邮件', url: 'https://www.icloud.com/mail/' },
    { re: /^sina\.(com|cn)$/, name: '新浪邮箱', url: 'https://mail.sina.com.cn/' },
    { re: /^139\.com$/, name: '139 邮箱', url: 'https://mail.10086.cn/' },
    { re: /^aliyun\.com$/, name: '阿里邮箱', url: 'https://mail.aliyun.com/' },
    { re: /^(proton\.me|protonmail\.com)$/, name: 'Proton Mail', url: 'https://mail.proton.me/' }
  ];
  function mailboxOf(email) {
    var domain = String(email).split('@')[1] || '';
    domain = domain.toLowerCase();
    for (var i = 0; i < MAILBOX_LINKS.length; i++) if (MAILBOX_LINKS[i].re.test(domain)) return MAILBOX_LINKS[i];
    return null;
  }
  function maskEmail(email) {
    var at = email.indexOf('@');
    if (at < 1) return email;
    var local = email.slice(0, at);
    var keep = local.length > 4 ? 3 : 1;
    return local.slice(0, keep) + '***' + email.slice(at);
  }
  function svgIcon(paths, size) {
    return '<svg viewBox="0 0 24 24" width="' + (size || 18) + '" height="' + (size || 18) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + '</svg>';
  }
  var AUTH_ICONS = {
    moon: svgIcon('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/>'),
    sun: svgIcon('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>'),
    back: svgIcon('<path d="M15 18l-6-6 6-6"/>', 16),
    check: svgIcon('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 14),
    mail: svgIcon('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 7 8.5 6 8.5-6"/>', 30)
  };

  /* -------------------- 人机验证（发送邮箱验证码前） -------------------- */
  // 后台「系统配置 → 安全」开启人机验证后，发送邮箱验证码（注册 / 找回密码）前要先过验证；
  // 没开邮箱验证时改在注册提交时验证。只是页面里的一个组件，不影响支付回调等其它接口。
  // 首选 Cloudflare Turnstile（Managed 模式多数人自动通过，只有可疑时才需要点一下），
  // 也兼容 reCAPTCHA v2 / v3（走 recaptcha.net，大陆可访问）。令牌只能用一次，每次请求后都要重置。
  var captcha = { conf: null, el: null, id: null, token: '', waiters: [], failed: '' };
  var captchaScriptP = {};

  function captchaConf() {
    var cfg = state.guestConfig || {};
    if (!cfg.is_captcha) return null;
    var type = cfg.captcha_type || 'recaptcha';
    var key = type === 'turnstile' ? cfg.turnstile_site_key : (type === 'recaptcha-v3' ? cfg.recaptcha_v3_site_key : cfg.recaptcha_site_key);
    return key ? { type: type, key: key } : null;
  }

  function loadCaptchaScript(conf) {
    var id = conf.type === 'recaptcha-v3' ? 'v3:' + conf.key : conf.type;
    if (captchaScriptP[id]) return captchaScriptP[id];
    captchaScriptP[id] = new Promise(function (resolve, reject) {
      var cb = '__slCaptchaReady' + Object.keys(captchaScriptP).length;
      window[cb] = function () { resolve(); };
      var src = conf.type === 'turnstile'
        ? 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=' + cb
        : 'https://www.recaptcha.net/recaptcha/api.js?hl=zh-CN&onload=' + cb + '&render=' + (conf.type === 'recaptcha-v3' ? encodeURIComponent(conf.key) : 'explicit');
      var sc = document.createElement('script');
      sc.src = src; sc.async = true; sc.defer = true;
      sc.onerror = function () { delete captchaScriptP[id]; reject(new Error('人机验证加载失败，请检查网络后重试')); };
      document.head.appendChild(sc);
    });
    return captchaScriptP[id];
  }

  function captchaSettle(token, err) {
    var ws = captcha.waiters; captcha.waiters = [];
    ws.forEach(function (w) { if (token) w.resolve(token); else w.reject(err); });
  }

  function captchaStatus(text, isErr) {
    if (!captcha.el) return;
    var st = captcha.el.querySelector('.sl-captcha-status');
    if (st) { st.textContent = text || ''; st.classList.toggle('is-error', !!isErr); }
    captcha.el.classList.toggle('is-error', !!isErr);
  }

  // 拆掉上一个组件（页面重渲染、换步骤、切深浅色时都会重新挂载）
  function destroyCaptcha() {
    if (captcha.id != null && captcha.conf) {
      try {
        if (captcha.conf.type === 'turnstile' && window.turnstile) window.turnstile.remove(captcha.id);
      } catch (e) { /* 元素可能已不在页面上 */ }
    }
    captcha.id = null; captcha.el = null; captcha.token = ''; captcha.failed = '';
    captchaSettle('', new Error('人机验证已重置，请重试'));
  }

  function mountCaptcha(el) {
    destroyCaptcha();
    var conf = captchaConf();
    if (!el || !conf) return;
    captcha.conf = conf; captcha.el = el;
    el.hidden = false;
    if (conf.type === 'recaptcha-v3') { el.classList.add('is-invisible'); return; }
    var box = el.querySelector('.sl-captcha-box');
    captchaStatus('正在加载人机验证…');
    loadCaptchaScript(conf).then(function () {
      if (captcha.el !== el || !document.body.contains(el)) return;
      var dark = document.documentElement.getAttribute('data-sl-theme') === 'dark';
      var onToken = function (t) { captcha.token = t; captcha.failed = ''; el.classList.add('is-done'); captchaStatus(''); captchaSettle(t); };
      var onExpired = function () { captcha.token = ''; el.classList.remove('is-done'); };
      var onError = function () {
        captcha.token = ''; captcha.failed = '人机验证出错，请刷新页面重试';
        captchaStatus(captcha.failed, true);
        captchaSettle('', new Error(captcha.failed));
      };
      if (conf.type === 'turnstile') {
        captcha.id = window.turnstile.render(box, {
          sitekey: conf.key,
          theme: dark ? 'dark' : 'light',
          size: box.clientWidth >= 300 ? 'flexible' : 'compact',
          language: 'zh-cn',
          callback: onToken,
          'expired-callback': onExpired,
          'timeout-callback': onExpired,
          'error-callback': function () { onError(); return true; }
        });
      } else {
        captcha.id = window.grecaptcha.render(box, {
          sitekey: conf.key, theme: dark ? 'dark' : 'light',
          callback: onToken, 'expired-callback': onExpired, 'error-callback': onError
        });
      }
      el.classList.add('is-ready');
      captchaStatus('');
    }).catch(function (e) {
      if (captcha.el !== el) return;
      captcha.failed = e.message;
      captchaStatus(e.message, true);
      captchaSettle('', e);
    });
  }

  // 拿一次性令牌，返回要合并进请求体的字段；没开人机验证时返回空对象。
  // 组件还没出结果（加载中，或需要用户点一下）就等着，出结果后自动继续，按钮保持「请稍候」状态。
  function captchaPayload(action) {
    var conf = captcha.conf;
    if (!conf || !captcha.el) return Promise.resolve({});
    if (conf.type === 'recaptcha-v3') {
      return loadCaptchaScript(conf).then(function () {
        return new Promise(function (resolve, reject) {
          window.grecaptcha.ready(function () {
            window.grecaptcha.execute(conf.key, { action: action || 'submit' }).then(function (t) { resolve({ recaptcha_v3_token: t }); }, reject);
          });
        });
      });
    }
    var field = conf.type === 'turnstile' ? 'turnstile_token' : 'recaptcha_data';
    var wrap = function (t) { var o = {}; o[field] = t; return o; };
    if (captcha.token) return Promise.resolve(wrap(captcha.token));
    if (captcha.failed) return Promise.reject(new Error(captcha.failed));
    captchaStatus('请先完成上方的人机验证');
    return new Promise(function (resolve, reject) { captcha.waiters.push({ resolve: resolve, reject: reject }); }).then(wrap);
  }

  // 令牌用过一次就作废：请求结束后（不论成败）重置组件，下一次请求重新取
  function captchaReset() {
    if (!captcha.conf || captcha.id == null) { captcha.token = ''; return; }
    captcha.token = '';
    if (captcha.el) captcha.el.classList.remove('is-done');
    try {
      if (captcha.conf.type === 'turnstile') window.turnstile.reset(captcha.id);
      else if (captcha.conf.type === 'recaptcha') window.grecaptcha.reset(captcha.id);
    } catch (e) { /* 忽略 */ }
  }

  function captchaSlot(hidden) {
    return '<div id="sl-captcha" class="sl-captcha"' + (hidden ? ' hidden' : '') + '>' +
      '<div class="sl-captcha-box"></div><p class="sl-captcha-status" role="status" aria-live="polite"></p></div>';
  }

  // 注册 / 找回密码是分步流程：填邮箱 → 查收邮件填验证码 → 设置密码。登录只有一屏。
  // 流程状态放在内存里，切换深浅色等重渲染不会丢；换了页面（登录/注册/找回）就从第一步重新开始。
  var authFlow = { mode: '', step: 'email', email: '', code: '', invite: '', cooldownUntil: 0, codeError: '' };
  var authCooldownTimer = null;

  function authSteps(mode) {
    var cfg = state.guestConfig || {};
    if (mode === 'login') return ['email'];
    if (mode === 'register' && !cfg.is_email_verify) return ['email', 'password'];
    return ['email', 'code', 'password'];
  }
  function authCooldownLeft() { return Math.max(0, Math.ceil((authFlow.cooldownUntil - Date.now()) / 1000)); }

  function authField(id, label, input, aside) {
    return '<div class="sl-af">' +
      '<div class="sl-af-head"><label for="' + id + '">' + label + '</label>' + (aside || '') + '</div>' + input +
    '</div>';
  }

  function renderAuthStep(mode, step) {
    var cfg = state.guestConfig || {};
    var isReset = mode === 'reset';
    var emailInput = '<input id="sl-auth-email" class="sl-af-input" type="email" required autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" placeholder="name@example.com" value="' + esc(authFlow.email) + '" />';
    var pwdInput = function (isNew) {
      return '<div class="sl-af-pwd"><input id="sl-auth-pwd" class="sl-af-input" type="password" required autocomplete="' + (isNew ? 'new-password' : 'current-password') + '"' + (isNew ? ' minlength="8"' : '') + ' placeholder="' + (isNew ? '至少 8 位' : '输入登录密码') + '" />' +
        '<button type="button" id="sl-pwd-eye" class="sl-pwd-eye" aria-label="显示密码" aria-pressed="false">' + EYE_ICON + '</button></div>';
    };

    if (mode === 'login') {
      return '<h1 class="sl-auth-title">欢迎回来</h1><p class="sl-auth-sub">登录后管理订阅、流量和账户</p>' +
        authField('sl-auth-email', '邮箱', emailInput) +
        authField('sl-auth-pwd', '密码', pwdInput(false), '<button type="button" class="sl-af-link" data-auth-nav="reset-password">忘记密码？</button>') +
        '<button type="submit" id="sl-auth-submit" class="sl-auth-submit">登录</button>';
    }

    if (step === 'email') {
      var needCode = authSteps(mode).indexOf('code') >= 0;
      return '<h1 class="sl-auth-title">' + (isReset ? '找回密码' : '创建账号') + '</h1>' +
        '<p class="sl-auth-sub">' + (isReset ? '输入注册时用的邮箱，我们会发送验证码' : (needCode ? '先填写邮箱，我们会发送一个验证码' : '先填写你的邮箱')) + '</p>' +
        authField('sl-auth-email', '邮箱', emailInput) +
        (needCode && captchaConf() ? captchaSlot(false) : '') +
        '<button type="submit" id="sl-auth-submit" class="sl-auth-submit">' + (needCode ? '发送验证码' : '下一步') + '</button>';
    }

    if (step === 'code') {
      var box = mailboxOf(authFlow.email);
      var left = authCooldownLeft();
      var cells = '';
      for (var i = 0; i < 6; i++) {
        var ch = authFlow.code.charAt(i);
        cells += '<span class="sl-otp-cell' + (ch ? ' is-filled' : '') + (i === Math.min(authFlow.code.length, 5) ? ' is-cur' : '') + '">' + esc(ch) + '</span>';
      }
      return '<div class="sl-mail-badge">' + AUTH_ICONS.mail + '<i>' + AUTH_ICONS.check + '</i></div>' +
        '<h1 class="sl-auth-title">查收你的邮箱</h1>' +
        '<p class="sl-auth-sub">6 位验证码已发送至 <b>' + esc(authFlow.email) + '</b><span class="sl-auth-sub-line">5 分钟内有效，输入后自动进入下一步</span></p>' +
        '<div class="sl-otp' + (authFlow.codeError ? ' is-error' : '') + '">' +
          '<input id="sl-auth-code" class="sl-otp-input" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*" aria-label="6 位邮箱验证码" value="' + esc(authFlow.code) + '" />' +
          '<div class="sl-otp-cells" aria-hidden="true">' + cells + '</div>' +
        '</div>' +
        (authFlow.codeError ? '<p class="sl-otp-err">' + esc(authFlow.codeError) + '</p>' : '') +
        (box ? '<a class="sl-open-mail" href="' + box.url + '" target="_blank" rel="noopener">打开 ' + esc(box.name) + ' ↗</a>' : '') +
        '<button type="submit" id="sl-auth-submit" class="sl-auth-submit"' + (authFlow.code.length === 6 ? '' : ' disabled') + '>下一步：' + (isReset ? '设置新密码' : '设置密码') + '</button>' +
        (captchaConf() ? captchaSlot(true) : '') +
        '<p class="sl-auth-hint">没收到？<button type="button" id="sl-resend" class="sl-af-link"' + (left ? ' disabled' : '') + '>' + (left ? left + ' 秒后可重新发送' : '重新发送') + '</button></p>' +
        '<p class="sl-auth-hint sl-auth-hint-sub">请检查垃圾邮件，或在邮箱里搜索「' + esc(siteTitle()) + '」</p>';
    }

    // step === 'password'
    var showInvite = mode === 'register';
    return '<h1 class="sl-auth-title">' + (isReset ? '设置新密码' : '设置密码') + '</h1>' +
      '<p class="sl-auth-sub">' + (isReset ? '为 <b>' + esc(authFlow.email) + '</b> 设置一个新密码' : '最后一步，设置登录密码就好') + '</p>' +
      authField('sl-auth-pwd', isReset ? '新密码' : '密码', pwdInput(true)) +
      (showInvite ? authField('sl-auth-invite', '邀请码' + (cfg.is_invite_force ? '' : '<span class="sl-af-opt">选填</span>'),
        '<input id="sl-auth-invite" class="sl-af-input" type="text" value="' + esc(authFlow.invite || localStorage.getItem(INVITE_KEY) || '') + '" placeholder="' + (cfg.is_invite_force ? '必填' : '有就填，没有可以留空') + '" />') : '') +
      (showInvite && authSteps(mode).indexOf('code') < 0 && captchaConf() ? captchaSlot(false) : '') +
      '<button type="submit" id="sl-auth-submit" class="sl-auth-submit">' + (isReset ? '重置密码' : '注册并登录') + '</button>';
  }

  function renderAuth(route) {
    var mode = route === 'register' ? 'register' : (route === 'reset-password' ? 'reset' : 'login');
    if (authFlow.mode !== mode) { authFlow.mode = mode; authFlow.step = 'email'; authFlow.code = ''; authFlow.codeError = ''; }
    var steps = authSteps(mode);
    if (steps.indexOf(authFlow.step) < 0) authFlow.step = 'email';
    var stepIdx = steps.indexOf(authFlow.step);
    var isDark = document.documentElement.getAttribute('data-sl-theme') === 'dark';

    var top;
    if (stepIdx > 0) {
      var prev = steps[stepIdx - 1];
      top = '<button type="button" class="sl-auth-back" data-auth-step="' + prev + '">' + AUTH_ICONS.back + (prev === 'email' ? '更换邮箱' : '上一步') + '</button>';
    } else if (mode === 'reset') {
      top = '<button type="button" class="sl-auth-back" data-auth-nav="login">' + AUTH_ICONS.back + '返回登录</button>';
    } else {
      top = '<div class="sl-auth-seg" role="tablist">' +
        '<button type="button" role="tab" data-auth-nav="login" aria-selected="' + (mode === 'login') + '" class="' + (mode === 'login' ? 'is-active' : '') + '">登录</button>' +
        '<button type="button" role="tab" data-auth-nav="register" aria-selected="' + (mode === 'register') + '" class="' + (mode === 'register' ? 'is-active' : '') + '">注册</button>' +
      '</div>';
    }
    var bar = '';
    if (steps.length > 1) {
      bar = '<div class="sl-auth-steps" aria-label="第 ' + (stepIdx + 1) + ' 步，共 ' + steps.length + ' 步">';
      for (var i = 0; i < steps.length; i++) bar += '<i class="' + (i <= stepIdx ? 'is-on' : '') + '"></i>';
      bar += '</div>';
    }

    return (
      '<div class="sl-auth">' +
        '<div class="sl-auth-bg" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' +
        '<button type="button" id="sl-auth-theme" class="sl-auth-theme" aria-label="' + (isDark ? '切换到浅色模式' : '切换到深色模式') + '">' + (isDark ? AUTH_ICONS.sun : AUTH_ICONS.moon) + '</button>' +
        '<div class="sl-auth-card">' +
          '<div class="sl-auth-brand"><span class="sl-auth-logo">✦</span><span>' + esc(siteTitle()) + '</span></div>' +
          bar + top +
          '<form id="sl-auth-form" class="sl-auth-form sl-auth-step-' + authFlow.step + '" data-step="' + authFlow.step + '">' +
            renderAuthStep(mode, authFlow.step) +
          '</form>' +
          (mode === 'login' ? '<p class="sl-auth-foot">还没有账号？<button type="button" data-auth-nav="register">免费注册</button></p>'
            : (mode === 'register' && stepIdx === 0 ? '<p class="sl-auth-foot">已有账号？<button type="button" data-auth-nav="login">直接登录</button></p>' : '')) +
        '</div>' +
        '<a class="sl-auth-home" href="/">' + AUTH_ICONS.back + '返回首页</a>' +
      '</div>'
    );
  }

  /* -------------------- 流量柱状图（单序列，强调色） -------------------- */
  function dayKey(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }

  // 流量用完预测：按最近几天（最多 7 个整天，不含今天，乘节点倍率，和订阅扣量口径一致）的日均用量估算剩余流量还能用几天
  function trafficForecast() {
    var s = state.sub || {};
    if (planState() !== 'ok') return null;
    var total = Number(s.transfer_enable) || 0;
    var used = (Number(s.u) || 0) + (Number(s.d) || 0);
    if (total <= 0 || used >= total) return null;
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var from = new Date(today.getTime() - 7 * 86400000);
    var byDay = {};
    (state.trafficLogs || []).forEach(function (l) {
      var ts = Number(l.record_at); if (!ts) return;
      var d = new Date(ts > 1e12 ? ts : ts * 1000);
      if (d < from || d >= today) return;
      var k = dayKey(d);
      byDay[k] = (byDay[k] || 0) + ((Number(l.u) || 0) + (Number(l.d) || 0)) * (Number(l.server_rate) || 1);
    });
    var keys = Object.keys(byDay);
    // 统计从有记录的第一天到昨天（中间没用流量的天也算进去），至少 3 天才估算
    if (!keys.length) return null;
    var first = keys.map(function (k) { return new Date(k.replace(/-/g, '/')).getTime(); }).reduce(function (a, b) { return Math.min(a, b); });
    var span = Math.round((today.getTime() - first) / 86400000);
    if (span < 3) return null;
    var sum = keys.reduce(function (a, k) { return a + byDay[k]; }, 0);
    var avg = sum / span;
    if (avg <= 0) return null;
    var days = Math.floor((total - used) / avg);
    // 本期还剩几天：流量重置和到期取先到的
    var ends = [];
    if (s.reset_day != null && s.reset_day !== '') ends.push({ days: Number(s.reset_day), word: '流量重置' });
    if (s.expired_at) ends.push({ days: Math.ceil((Number(s.expired_at) * 1000 - Date.now()) / 86400000), word: '到期' });
    ends.sort(function (a, b) { return a.days - b.days; });
    var end = ends[0] || null;
    return { avg: avg, days: days, end: end, short: !!end && days < end.days };
  }

  function trafficForecastHtml() {
    var f = trafficForecast();
    if (!f) return '';
    var s = state.sub || {};
    var avgText = gb(f.avg).replace(/\.0+ /, ' ');
    if (!f.short) {
      return '<div class="sl-forecast">' + ICONS.check + '<span>按近期日均 ' + esc(avgText) + '，本期流量够用' + (f.end ? '' : '，约 ' + f.days + ' 天后用完') + '</span></div>';
    }
    var hasReset = !!(s.plan && s.plan.reset_price != null && s.plan.reset_price !== '');
    var canRenew = subCanRenew(s);
    var btn = hasReset
      ? '<button type="button" class="sl-forecast-btn" data-nav="plan" data-param="' + esc(s.plan_id) + '" data-checkout-period="reset_price">买重置包</button>'
      : '<button type="button" class="sl-forecast-btn" data-nav="plan">' + (canRenew ? '升级套餐' : '看看套餐') + '</button>';
    return '<div class="sl-forecast is-short">' + ICONS.alert +
      '<span>按近期日均 ' + esc(avgText) + '，约 <b>' + (f.days <= 0 ? '1 天内' : f.days + ' 天后') + '</b>用完，比' + esc(f.end.word) + '早 ' + (f.end.days - Math.max(0, f.days)) + ' 天</span>' + btn + '</div>';
  }

  // 把流量记录按天汇总（同一天可能有多条不同倍率的记录），返回 [{ key, date, u, d, total }]。
  // 接口只返回本月数据，所以起点不早于本月 1 日；days 为空时取本月 1 日到今天
  function trafficByDay(logs, days) {
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    var start = days ? new Date(today.getTime() - (days - 1) * 86400000) : monthStart;
    if (start < monthStart) start = monthStart;
    var map = {};
    (logs || []).forEach(function (l) {
      var ts = Number(l.record_at); if (!ts) return;
      var k = dayKey(new Date(ts > 1e12 ? ts : ts * 1000));
      var row = map[k] || (map[k] = { u: 0, d: 0 });
      row.u += Number(l.u) || 0; row.d += Number(l.d) || 0;
    });
    var out = [];
    for (var t = new Date(start); t <= today; t = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1)) {
      var key = dayKey(t); var r = map[key] || { u: 0, d: 0 };
      out.push({ key: key, date: new Date(t), u: r.u, d: r.d, total: r.u + r.d });
    }
    return out;
  }

  // 柱状图：柱顶圆角、柱间留缝，悬停/聚焦显示当天数值；只标注最高那天，其余靠悬停提示
  function trafficBarsHtml(rows, height, labelEvery) {
    if (!rows.length) return '';
    var max = 0, maxIdx = -1;
    rows.forEach(function (r, i) { if (r.total > max) { max = r.total; maxIdx = i; } });
    var todayKey = dayKey(new Date());
    return '<div class="sl-bars" style="height:' + height + 'px" role="list" aria-label="每日流量">' +
      rows.map(function (r, i) {
        // 按百分比画在柱区里，最高那根占 82%，上方留出峰值标注的位置
        var pctH = max > 0 ? (r.total > 0 ? Math.max(3, r.total / max * 82) : 0) : 0;
        var label = (r.date.getMonth() + 1) + '/' + r.date.getDate();
        var tip = label + ' · ' + gb(r.total) + '（↑' + gb(r.u) + ' ↓' + gb(r.d) + '）';
        var showLabel = !labelEvery || i === rows.length - 1 || i % labelEvery === 0;
        return '<div class="sl-bar' + (r.key === todayKey ? ' is-today' : '') + '" role="listitem" tabindex="0" data-tip="' + esc(tip) + '" aria-label="' + esc(tip) + '">' +
          '<div class="sl-bar-track">' +
            (i === maxIdx && max > 0 ? '<span class="sl-bar-peak sl-tabular" style="bottom:calc(' + pctH.toFixed(1) + '% + 2px)">' + esc(gb(r.total)) + '</span>' : '') +
            '<i style="height:' + pctH.toFixed(1) + '%"></i>' +
          '</div>' +
          '<span class="sl-bar-x' + (showLabel ? '' : ' is-hidden') + '">' + (r.key === todayKey ? '今天' : label) + '</span>' +
        '</div>';
      }).join('') +
    '</div>';
  }

  function renderDashboard() {
    var s = state.sub || {};
    var used = (Number(s.u) || 0) + (Number(s.d) || 0);
    var total = Number(s.transfer_enable) || 0;
    var pct = total > 0 ? Math.min(100, (used / total) * 100) : 0;
    var remain = Math.max(0, total - used);

    var expiryText = '暂未开通订阅';
    var daysLeft = null;
    if (s.plan_id && s.plan) {
      if (!s.expired_at) expiryText = '长期有效';
      else {
        var ms = Number(s.expired_at) * 1000;
        daysLeft = Math.ceil((ms - Date.now()) / 86400000);
        expiryText = ms > Date.now() ? ('于 ' + fmtDate(s.expired_at) + ' 到期 · 剩余 ' + daysLeft + ' 天') : ('已于 ' + fmtDate(s.expired_at) + ' 到期');
      }
      if (s.reset_day != null && s.reset_day !== '' && planState() !== 'expired') expiryText += ' · ' + s.reset_day + ' 天后重置流量';
    }

    // 订阅状态：未订阅 / 已过期 / 流量已用尽 / 生效中。过期优先于流量用尽（续费会一并恢复流量）
    var pst = planState();
    var exhausted = pst === 'ok' && total > 0 && used >= total;
    var subStatus = pst === 'none' ? 'none' : (pst === 'expired' ? 'expired' : (exhausted ? 'exhausted' : 'ok'));
    var STATUS_BADGE = {
      none: ['未订阅', 'rgba(255,255,255,.2)'],
      ok: ['生效中', 'rgba(255,255,255,.2)'],
      expired: ['已过期', 'rgba(255,59,48,.85)'],
      exhausted: ['流量已用尽', 'rgba(255,149,0,.9)']
    };
    var canRenew = subCanRenew(s);
    var hasReset = !!(s.plan && s.plan.reset_price != null && s.plan.reset_price !== '');
    var renewBtn = canRenew
      ? '<button type="button" class="ios-btn ios-btn-sm" style="background:#fff;color:var(--ios-accent)" data-nav="plan" data-param="' + esc(s.plan_id) + '">' + (subStatus === 'expired' ? '立即续费' : '续费订阅') + '</button>'
      : '<button type="button" class="ios-btn ios-btn-sm" style="background:#fff;color:var(--ios-accent)" data-nav="plan">' + (subStatus === 'expired' ? '重新选购' : '升级套餐') + '</button>';

    // 预警条：已过期 / 流量用尽 / 7 天内到期 / 流量用到 90% 时显示在订阅卡上方
    var alertHtml = '';
    var alertText = '';
    var alertBtn = '';
    if (subStatus === 'expired') {
      alertText = '订阅已过期，节点已暂停使用，续费后立即恢复';
      alertBtn = canRenew ? '立即续费' : '重新选购';
    } else if (subStatus === 'exhausted') {
      alertText = '本期流量已用尽' + (s.reset_day ? '，' + s.reset_day + ' 天后自动重置' : '') + (hasReset ? '，也可以购买流量重置包立即恢复' : '');
      alertBtn = hasReset ? '购买重置包' : (canRenew ? '续费 / 升级' : '升级套餐');
    } else if (subStatus === 'ok' && daysLeft != null && daysLeft <= 7) {
      alertText = '订阅将在 ' + (daysLeft <= 1 ? '1 天内' : daysLeft + ' 天后') + '到期，续费后时长顺延，不影响使用';
      alertBtn = canRenew ? '去续费' : '升级套餐';
    } else if (subStatus === 'ok' && pct >= 90) {
      alertText = '本期流量已用 ' + Math.floor(pct) + '%，仅剩 ' + gb(remain);
      alertBtn = hasReset ? '购买重置包' : '';
    }
    if (alertText) {
      alertHtml =
        '<div class="sl-sub-alert ' + (subStatus === 'expired' ? 'is-danger' : 'is-warn') + '" role="status">' +
          '<span class="sl-sub-alert-icon" aria-hidden="true">' + ICONS.alert + '</span>' +
          '<span class="sl-sub-alert-text">' + esc(alertText) + '</span>' +
          (alertBtn ? '<button type="button" class="ios-btn ios-btn-sm sl-sub-alert-btn" data-nav="plan"' + ((canRenew || hasReset) ? ' data-param="' + esc(s.plan_id) + '"' : '') + (alertBtn === '购买重置包' ? ' data-checkout-period="reset_price"' : '') + '>' + esc(alertBtn) + '</button>' : '') +
        '</div>';
    }

    var inviteStat = (state.invite && Array.isArray(state.invite.stat)) ? state.invite.stat : null;
    var notices = Array.isArray(state.notices) ? state.notices : [];
    var dashNodes = dashboardNodes();
    var servers = dashNodes.list;

    // 首页公告条：一行高的紧凑横幅，多条公告时标题上下滚动（5s），点标题看这条详情，点「全部」进公告中心
    var noticeHtml = '';
    if (notices.length) {
      var tickList = notices.slice(0, 5);
      var tickIdx = state.noticeTickerIdx < tickList.length ? state.noticeTickerIdx : 0;
      state.noticeTickerIdx = tickIdx;
      var readKeys = readNoticeKeys();
      var unreadCount = unreadNoticeCount();
      noticeHtml =
        '<div class="ios-card sl-notice-bar' + (unreadCount ? ' has-unread' : '') + '" id="sl-notice-bar">' +
          '<button type="button" class="sl-notice-bar-main" data-action="open-notice" aria-label="查看公告详情">' +
            '<span class="sl-notice-bar-icon" aria-hidden="true">' + ICONS.megaphone + '<i></i></span>' +
            '<span class="sl-notice-ticker" id="sl-notice-ticker" aria-live="polite">' +
              tickList.map(function (n, i) {
                return '<span class="sl-notice-tick' + (readKeys.indexOf(noticeKey(n)) === -1 ? ' is-unread' : '') + (i === tickIdx ? ' is-active' : '') + '" data-notice-key="' + esc(noticeKey(n)) + '" data-index="' + i + '"' + (i === tickIdx ? '' : ' aria-hidden="true"') + '>' +
                  '<span class="sl-notice-tick-title">' + noticeTagsHtml(n) + '<b>' + esc(n.title) + '</b></span>' +
                  '<span class="sl-notice-tick-sub"><span class="sl-notice-tick-time">' + esc(noticeTime(n)) + '</span>' + esc(plainText(n.content)) + '</span>' +
                '</span>';
              }).join('') +
            '</span>' +
          '</button>' +
          '<button type="button" class="sl-notice-bar-all" data-action="open-notice-list">' +
            '<span class="sl-notice-bar-unread" data-notice-unread-count' + (unreadCount ? '' : ' hidden') + '>' + (unreadCount ? unreadCount + ' 条未读' : '') + '</span>' +
            '<span>' + (Math.max(state.noticeTotal, notices.length) > 1 ? '全部 ' + Math.max(state.noticeTotal, notices.length) : '详情') + ' ›</span>' +
          '</button>' +
        '</div>';
    }

    var activityHtml = renderHomeActivities();
    if (pst === 'none') return renderOnboarding(noticeHtml + activityHtml);

    return (
      '<div class="sl-stack-col">' +
        noticeHtml +
        alertHtml +
        activityHtml +

        '<div class="sl-bento">' +
          // Apple Wallet Subscription Card
          '<div class="ios-wallet">' +
            '<div class="ios-wallet-inner">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;opacity:.85">' +
                '<span>我的订阅</span>' +
                '<span style="padding:3px 10px;border-radius:9999px;background:' + STATUS_BADGE[subStatus][1] + '">' + STATUS_BADGE[subStatus][0] + '</span>' +
              '</div>' +
              '<div style="font-size:23px;font-weight:700;margin-top:8px">' + esc((s.plan && s.plan.name) || '暂无订阅套餐') + '</div>' +
              '<div style="font-size:12.5px;opacity:.84;margin-top:4px">' + esc(expiryText) + '</div>' +
              (s.plan ?
                '<div class="ios-wallet-bar"><i style="width:' + pct.toFixed(1) + '%"></i></div>' +
                '<div class="sl-tabular" style="display:flex;justify-content:space-between;font-size:12px;opacity:.9;margin-top:8px">' +
                  '<span>已用 ' + gb(used) + '（剩余 ' + gb(remain) + '）</span>' +
                  '<span>总计 ' + gb(total) + '</span>' +
                '</div>' : '') +
              trafficForecastHtml() +
              '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:16px">' +
                (subStatus === 'none'
                  ? '<button type="button" class="ios-btn ios-btn-sm" style="background:#fff;color:var(--ios-accent)" data-nav="plan">选购套餐</button>'
                  : renewBtn +
                    // 过期后订阅链接拉不到节点，复制/导入没意义，只留续费
                    (subStatus === 'expired' ? '' :
                      '<button type="button" class="ios-btn ios-btn-sm" style="background:rgba(255,255,255,.2);color:#fff" data-action="copy-sub">复制链接</button>' +
                      '<button type="button" class="ios-btn ios-btn-sm" style="background:rgba(255,255,255,.2);color:#fff" data-action="open-sub-sheet">一键导入</button>')) +
              '</div>' +
            '</div>' +
          '</div>' +

          // Traffic Breakdown
          '<div class="ios-card ios-card-pad" style="display:flex;flex-direction:column;justify-content:space-between">' +
            '<div style="display:flex;justify-content:space-between;align-items:center">' +
              '<strong style="font-size:15px">每日流量</strong>' +
              '<a href="#/traffic" class="sl-accent" style="font-size:12.5px;text-decoration:none">明细 ›</a>' +
            '</div>' +
            // 订阅卡已经有已用/剩余/总量，这里改为近 7 天每日用量，避免重复
            (function () {
              var week = trafficByDay(state.trafficLogs, 7);
              var weekTotal = week.reduce(function (a, r) { return a + r.total; }, 0);
              return '<div class="sl-muted" style="font-size:12px;margin-top:10px">近 ' + week.length + ' 天 · 共 <strong class="sl-tabular" style="color:var(--ios-text)">' + gb(weekTotal) + '</strong></div>' +
                (weekTotal > 0 ? '<div style="margin:12px 0 10px">' + trafficBarsHtml(week, 92) + '</div>'
                  : '<div class="sl-muted" style="font-size:12.5px;padding:26px 0;text-align:center">近几天还没有流量记录</div>');
            })() +
            '<div class="sl-muted sl-tabular" style="font-size:12px;display:flex;justify-content:space-between;gap:8px;padding:8px 12px;border-radius:12px;background:var(--ios-fill-2)"><span>本期 ↑ ' + gb(s.u) + '</span><span>↓ ' + gb(s.d) + '</span></div>' +
          '</div>' +

          // 邀请卡：邀请码 / 9 折码点一下复制，分享按钮与邀请页一致
          '<div class="ios-card sl-dinv">' +
            '<div style="display:flex;justify-content:space-between;align-items:center">' +
              '<strong style="font-size:15px">邀请好友</strong>' +
              '<a href="#/invite" class="sl-accent" style="font-size:12.5px;text-decoration:none">管理 ›</a>' +
            '</div>' +
            (function () {
              var inv = state.invite || {};
              var st = Array.isArray(inv.stat) ? inv.stat : null;
              var code = Array.isArray(inv.codes) && inv.codes.length ? inv.codes[0].code : '';
              var coupon = inv.coupon && inv.coupon.code ? inv.coupon : null;
              if (!st) return '<div class="sl-muted" style="font-size:13px;padding:20px 0">邀请数据暂不可用</div>';
              var rule = inviteRuleInfo();
              return '<div class="sl-dinv-line">' + (coupon ? '好友 9 折，' : '') + '你拿 ' + esc(rule.rate) + '% 返佣 + ' + esc(rule.rewardWord) + '</div>' +
                (code
                  ? '<div class="sl-dinv-chips">' +
                      '<button type="button" class="sl-dinv-chip" data-copy="' + esc(inviteLink(code)) + '" data-copy-msg="邀请链接已复制"><span>邀请码</span><b class="sl-tabular">' + esc(code) + '</b>' + ICONS.copy + '</button>' +
                      (coupon ? '<button type="button" class="sl-dinv-chip" data-copy="' + esc(coupon.code) + '" data-copy-msg="9 折码已复制"><span>9 折码</span><b class="sl-tabular">' + esc(coupon.code) + '</b>' + ICONS.copy + '</button>' : '') +
                    '</div>' +
                    '<button type="button" id="sl-inv-share" class="ios-btn ios-btn-tinted ios-btn-block sl-dinv-share">' + ICONS.share + '分享邀请链接</button>'
                  : '<button type="button" data-nav="invite" class="ios-btn ios-btn-tinted ios-btn-block sl-dinv-share">生成我的邀请链接</button>') +
                '<div class="sl-dinv-stats sl-tabular"><span>已邀请 <b>' + esc(st[0]) + '</b> 人</span><span>可用佣金 <b>' + money(st[4]) + '</b></span></div>';
            })() +
          '</div>' +
        '</div>' +

        '<div class="sl-grid-2">' +
          '<div>' +
            '<div class="ios-section-title">快捷操作</div>' +
            '<div class="ios-group">' +
              (planState() === 'ok'
                ? '<div class="ios-row ios-row-clickable" data-action="open-sub-sheet">' +
                  '<div class="ios-badge-icon" style="background:var(--ios-accent)">' + ICONS.qr + '</div>' +
                  '<div style="flex:1"><div style="font-size:14px;font-weight:600">一键导入 / 二维码订阅</div><div class="sl-muted" style="font-size:12px">Shadowrocket / Clash / Surge / Loon</div></div>' +
                  '<span class="sl-faint">›</span>' +
                '</div>' +
                '<div class="ios-row ios-row-clickable" data-action="export-yaml">' +
                  '<div class="ios-badge-icon" style="background:var(--ios-teal)">' + ICONS.download + '</div>' +
                  '<div style="flex:1"><div style="font-size:14px;font-weight:600">导出配置文件 (StarLink.yaml)</div><div class="sl-muted" style="font-size:12px">Clash Meta 标准 YAML 直接下载</div></div>' +
                  '<span class="sl-faint">›</span>' +
                '</div>'
                : '<div class="ios-row ios-row-clickable" data-nav="plan">' +
                  '<div class="ios-badge-icon" style="background:var(--ios-accent)">' + ICONS.cart + '</div>' +
                  '<div style="flex:1"><div style="font-size:14px;font-weight:600">选购套餐，开始使用</div><div class="sl-muted" style="font-size:12px">订阅后可一键导入与导出配置</div></div>' +
                  '<span class="sl-faint">›</span>' +
                '</div>') +
              '<div class="ios-row ios-row-clickable" data-nav="knowledge">' +
                '<div class="ios-badge-icon" style="background:var(--ios-green)">' + ICONS.book + '</div>' +
                '<div style="flex:1"><div style="font-size:14px;font-weight:600">客户端配置教程</div><div class="sl-muted" style="font-size:12px">手把手图文使用指南</div></div>' +
                '<span class="sl-faint">›</span>' +
              '</div>' +
              '<div class="ios-row ios-row-clickable" data-nav="ticket">' +
                '<div class="ios-badge-icon" style="background:var(--ios-indigo)">' + ICONS.chat + '</div>' +
                '<div style="flex:1"><div style="font-size:14px;font-weight:600">工单支持 / 定制三网优化</div><div class="sl-muted" style="font-size:12px">需要更稳定线路可提交工单定制</div></div>' +
                '<span class="sl-faint">›</span>' +
              '</div>' +
            '</div>' +
          '</div>' +

          '<div>' +
            '<div style="display:flex;justify-content:space-between;align-items:center">' +
              '<div class="ios-section-title">' + (dashNodes.hasFav ? '收藏节点' : '常用节点状态') + '</div>' +
              '<a href="#/node" class="sl-accent" style="font-size:12px;padding:0 10px 7px;text-decoration:none">全部 ›</a>' +
            '</div>' +
            '<div class="ios-group">' +
              (servers.length ? servers.map(function (srv) {
                return '<div class="ios-row">' +
                  '<span style="font-size:20px">' + flagOf(srv.name) + '</span>' +
                  '<div style="flex:1;min-width:0"><div style="font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + (isNodeFav(srv.id) ? '<span class="sl-node-fav-mark">' + ICONS.star + '</span>' : '') + esc(nodeDisplayName(srv.name)) + '</div>' +
                  '<div class="sl-muted" style="font-size:12px">' + (srv.is_online ? esc(String(srv.type || '').toUpperCase()) + ' · ' + esc(srv.rate || '1.0') + 'x 倍率' : esc(lastSeenText(srv.last_check_at))) + '</div></div>' +
                  '<span class="ios-pill ' + (srv.is_online ? 'ios-pill-green' : 'ios-pill-red') + '">' + (srv.is_online ? '● 在线' : '● 离线') + '</span>' +
                '</div>';
              }).join('') : '<div class="ios-row no-inset"><span class="sl-muted" style="font-size:13px">开通订阅后即可查看可用节点列表</span></div>') +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div>' +
          '<div class="ios-section-title">客户端下载' + (PLATFORM_NAME[userPlatform()] ? ' · 已为你的 ' + PLATFORM_NAME[userPlatform()] + ' 推荐' : '') + '</div>' +
          '<div class="sl-grid-4">' +
            sortedClients().map(function (c) { return clientCard(c.name, c.sub, c.url, c.emoji, c.grad, c.recommended); }).join('') +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  // 新用户（从未开通订阅）首页：三步上手引导，替代空的订阅卡/流量图/邀请卡
  function renderOnboarding(noticeHtml) {
    var pend = pendingOrderList();
    var plans = Array.isArray(state.plans) ? state.plans.filter(function (p) { return !planSoldOut(p); }) : [];
    var reco = plans.find(function (p) { return Array.isArray(p.tags) && p.tags.indexOf('推荐') !== -1; }) || plans[0];
    var client = sortedClients()[0];
    var pf = userPlatform();
    var recoHtml = '';
    if (reco) {
      var k = PLAN_TAB_PERIODS.find(function (x) { return hasPrice(reco, x); });
      var unit = k === 'month_price' ? '/ 月' : (k === 'onetime_price' ? '/ 一次性' : '/ ' + periodLabel(k).replace('付', ''));
      var feat = planFeatureLines(reco.content)[0] || '';
      recoHtml = '<div><div class="ios-section-title">' + (plans.length > 1 ? '大家都在用' : '可选套餐') + '</div>' +
        '<button type="button" class="ios-card sl-onb-reco" data-buy-plan="' + esc(reco.id) + '">' +
          '<span class="sl-onb-reco-ic" aria-hidden="true">' + ICONS.sparkle + '</span>' +
          '<span class="sl-onb-reco-t"><b>' + esc(reco.name) + '</b><span>' + esc([planTraffic(reco).replace(/&[^;]+;/g, ''), feat].filter(Boolean).join(' · ')) + '</span></span>' +
          '<span class="sl-onb-reco-p sl-tabular"><b>' + (k ? money(reco[k]) : '') + '</b><span>' + esc(unit) + '</span></span>' +
        '</button></div>';
    }
    return (
      '<div class="sl-stack-col sl-onb">' +
        noticeHtml +
        '<div class="sl-onb-hero">' +
          '<h2>欢迎来到' + esc(siteTitle()) + '</h2>' +
          '<p>' + (pend.length ? '还差一步：完成支付就能开始使用' : '3 步就能开始使用，大约 3 分钟') + '</p>' +
          '<div class="sl-onb-prog" aria-hidden="true"><i class="is-on"></i><i></i><i></i></div>' +
        '</div>' +
        '<ol class="ios-card sl-onb-steps">' +
          '<li class="is-cur"><span class="sl-onb-num">1</span><div class="sl-onb-b">' +
            (pend.length
              ? '<b>完成支付</b><div>你有 1 笔待支付订单：' + esc((pend[0].plan && pend[0].plan.name) || '订阅订单') + ' · ' + money(pend[0].total_amount) + '</div>' +
                '<div class="sl-onb-act"><button type="button" class="ios-btn ios-btn-primary ios-btn-sm" data-order="' + esc(pend[0].trade_no) + '">去支付</button><button type="button" class="ios-btn ios-btn-gray ios-btn-sm" data-nav="plan">换个套餐</button></div>'
              : '<b>选一个套餐</b><div>付款后自动开通，下单时可以填优惠码。</div>' +
                '<div class="sl-onb-act"><button type="button" class="ios-btn ios-btn-primary ios-btn-sm" data-nav="plan">去选套餐</button>' +
                (plans.length > 1 ? '<button type="button" class="ios-btn ios-btn-gray ios-btn-sm" id="sl-onb-compare">对比套餐</button>' : '') + '</div>') +
          '</div></li>' +
          '<li><span class="sl-onb-num">2</span><div class="sl-onb-b"><b>安装客户端</b><div>' +
            (pf && client.recommended ? '已为你的 ' + esc(PLATFORM_NAME[pf]) + ' 推荐 ' + esc(client.name) + '，可以先装好' : '先装好客户端，推荐 ' + esc(client.name)) + '</div>' +
            '<div class="sl-onb-act"><a class="ios-btn ios-btn-gray ios-btn-sm" href="' + esc(client.url) + '" target="_blank" rel="noopener">下载 ' + esc(client.name) + '</a></div>' +
          '</div></li>' +
          '<li class="is-dim"><span class="sl-onb-num">3</span><div class="sl-onb-b"><b>一键导入订阅</b><div>开通后在首页点「一键导入」，也可以扫码</div></div></li>' +
        '</ol>' +
        recoHtml +
        '<div><div class="ios-section-title">遇到问题</div><div class="ios-group">' +
          '<div class="ios-row ios-row-clickable" data-nav="knowledge"><div class="ios-badge-icon" style="background:var(--ios-green)">' + ICONS.book + '</div><span style="flex:1;font-size:14.5px;font-weight:500">新手教程</span><span class="sl-faint">›</span></div>' +
          '<div class="ios-row ios-row-clickable" data-nav="ticket"><div class="ios-badge-icon" style="background:var(--ios-indigo)">' + ICONS.chat + '</div><span style="flex:1;font-size:14.5px;font-weight:500">联系客服 / 提交工单</span><span class="sl-faint">›</span></div>' +
        '</div></div>' +
      '</div>'
    );
  }

  // 用户当前系统：ios / android / windows / mac / linux / ''（识别不出）
  function userPlatform() {
    var ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
    if (/Android/i.test(ua)) return 'android';
    if (/Windows/i.test(ua)) return 'windows';
    if (/Macintosh|Mac OS X/i.test(ua)) return 'mac';
    if (/Linux|X11/i.test(ua)) return 'linux';
    return '';
  }
  var PLATFORM_NAME = { ios: 'iPhone / iPad', android: 'Android', windows: 'Windows', mac: 'Mac', linux: 'Linux' };
  var CLIENTS = [
    { name: 'Shadowrocket', sub: 'iOS / iPadOS', url: 'https://apps.apple.com/us/app/shadowrocket/id932747118', emoji: ICONS.rocket, grad: 'linear-gradient(135deg,#007aff,#5856d6)', best: ['ios'] },
    { name: 'Clash Verge', sub: 'Windows / macOS', url: 'https://github.com/clash-verge-rev/clash-verge-rev/releases', emoji: ICONS.laptop, grad: 'linear-gradient(135deg,#34c759,#0099b8)', best: ['windows', 'mac', 'linux'] },
    { name: 'FlClash', sub: '全平台通用', url: 'https://github.com/chen08209/FlClash/releases', emoji: ICONS.phone, grad: 'linear-gradient(135deg,#ff9500,#ff3b30)', best: ['android'] },
    { name: 'v2rayNG', sub: 'Android 轻量', url: 'https://github.com/2dust/v2rayNG/releases', emoji: ICONS.bolt, grad: 'linear-gradient(135deg,#af52de,#5856d6)', best: [] }
  ];
  // 当前系统对应的客户端排第一并标「推荐」，其余保持原顺序
  function sortedClients() {
    var pf = userPlatform();
    var list = CLIENTS.map(function (c, i) { return { c: c, i: i, rec: !!pf && c.best.indexOf(pf) !== -1 }; });
    list.sort(function (a, b) { return (b.rec - a.rec) || (a.i - b.i); });
    return list.map(function (x) { var o = {}; for (var k in x.c) o[k] = x.c[k]; o.recommended = x.rec; return o; });
  }

  function clientCard(name, sub, url, emoji, grad, recommended) {
    return '<a class="ios-card ios-card-pad sl-client-card' + (recommended ? ' is-recommended' : '') + '" href="' + esc(url) + '" target="_blank" rel="noopener">' +
      '<div class="sl-client-icon" style="background:' + grad + '">' + emoji + '</div>' +
      '<div style="min-width:0;flex:1"><div class="sl-client-name">' + esc(name) + '</div>' +
        '<div class="sl-muted" style="font-size:11.5px;display:flex;align-items:center;gap:6px;flex-wrap:wrap">' + esc(sub) + (recommended ? '<span class="ios-pill ios-pill-blue sl-client-rec">推荐</span>' : '') + '</div></div>' +
    '</a>';
  }

  // 套餐说明 → 要点列表：按换行、<br>、段落、列表项拆行，去掉行首的 - * • ✓ 等符号
  function planFeatureLines(raw) {
    var html = String(raw || '')
      .replace(/<\s*br\s*\/?>/gi, '\n')
      .replace(/<\/\s*(p|li|div|h[1-6]|tr)\s*>/gi, '\n');
    var text = plainTextKeepLines(html);
    return text.split(/\n+/).map(function (l) {
      return l.replace(/^\s*(?:[-*•·●▪✓✔☑√]|\d+[.、)]|[（(]\d+[)）])\s*/, '').trim();
    }).filter(function (l) { return l.length > 0; });
  }
  function plainTextKeepLines(raw) {
    try {
      var doc = new DOMParser().parseFromString(String(raw || ''), 'text/html').body;
      doc.querySelectorAll('script,style,iframe,object').forEach(function (el) { el.remove(); });
      return (doc.textContent || '').replace(/[ \t ]+/g, ' ');
    } catch (e) {
      return String(raw || '');
    }
  }

  // 套餐页可选的周期：只列出至少一个套餐卖的周期（重置包不算）
  var PLAN_TAB_PERIODS = ['month_price', 'quarter_price', 'half_year_price', 'year_price', 'two_year_price', 'three_year_price', 'onetime_price'];
  function hasPrice(p, key) {
    var v = p[key];
    return v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) && Number(v) >= 0;
  }
  function periodLabel(key) {
    var p = PERIODS.find(function (x) { return x[0] === key; });
    return p ? p[1] : key;
  }
  function periodSave(p, key) {
    var months = PERIOD_MONTHS[key];
    var monthly = Number(p.month_price);
    if (!months || !hasPrice(p, 'month_price') || !(monthly > 0) || !hasPrice(p, key)) return 0;
    return Math.round((1 - Number(p[key]) / months / monthly) * 100);
  }
  function planTabs(list) {
    return PLAN_TAB_PERIODS.filter(function (k) {
      return list.some(function (p) { return hasPrice(p, k); });
    }).map(function (k) {
      var best = 0;
      list.forEach(function (p) { best = Math.max(best, periodSave(p, k)); });
      return { key: k, label: periodLabel(k), save: best };
    });
  }
  function currentPlanPeriod(list) {
    var tabs = planTabs(list);
    if (!tabs.length) return null;
    if (state.planPeriod && tabs.some(function (t) { return t.key === state.planPeriod; })) return state.planPeriod;
    // 默认选月付；没有月付时选第一个
    return tabs.some(function (t) { return t.key === 'month_price'; }) ? 'month_price' : tabs[0].key;
  }
  // 当前套餐能否续费：套餐关了续费，或是买过一次就不能再买的体验套餐（后端 plan_renewable=false）
  function subCanRenew(s) {
    if (!s) return true;
    if (s.plan && s.plan.renew === false) return false;
    return s.plan_renewable !== false;
  }

  function planSoldOut(p) {
    return p.capacity_limit === 0 || p.capacity_limit === '0' || p.capacity_limit === 'Sold out' || p.capacity_limit === '已售罄';
  }
  function planTraffic(p) { return p.transfer_enable == null ? '不限流量' : esc(p.transfer_enable) + ' GB'; }
  function planSpeed(p) { return p.speed_limit ? esc(p.speed_limit) + ' Mbps' : '不限速'; }
  function planDevices(p) { return p.device_limit ? esc(p.device_limit) + ' 台设备' : '不限设备'; }
  function isCurrentPlan(p) {
    var s = state.sub || {};
    return planState() !== 'none' && String(s.plan_id) === String(p.id);
  }

  function renderPlans() {
    var list = Array.isArray(state.plans) ? state.plans : [];
    var tabs = planTabs(list);
    var period = currentPlanPeriod(list);
    var shown = list.filter(function (p) { return period && hasPrice(p, period); });
    var hidden = list.length - shown.length;
    var s = state.sub || {};
    var pst = planState();
    var curPlan = pst !== 'none' ? list.find(function (p) { return String(p.id) === String(s.plan_id); }) : null;
    var curRenewable = !!curPlan && subCanRenew(s) && !planSoldOut(curPlan);

    // 顶部：当前在用的套餐
    var curHtml = '';
    if (pst !== 'none' && s.plan) {
      var used = (Number(s.u) || 0) + (Number(s.d) || 0);
      var total = Number(s.transfer_enable) || 0;
      var sub;
      if (pst === 'expired') sub = '已于 ' + fmtDate(s.expired_at) + ' 到期';
      else if (!s.expired_at) sub = '长期有效';
      else sub = '剩 ' + Math.max(0, Math.ceil((Number(s.expired_at) * 1000 - Date.now()) / 86400000)) + ' 天到期';
      if (total > 0) sub += ' · 已用 ' + gb(used).replace(/\.0+ /, ' ') + ' / ' + gb(total).replace(/\.0+ /, ' ');
      curHtml = '<div class="sl-plan-cur' + (pst === 'expired' ? ' is-expired' : '') + '">' +
        '<span class="sl-plan-cur-ic" aria-hidden="true">' + ICONS.bolt + '</span>' +
        '<div class="sl-plan-cur-t"><strong>' + (pst === 'expired' ? '已过期：' : '你正在使用：') + esc(s.plan.name) + '</strong><div>' + esc(sub) + '</div></div>' +
        (curRenewable ? '<button type="button" class="ios-btn ios-btn-primary ios-btn-sm" data-buy-plan="' + esc(curPlan.id) + '">续费</button>' : '') +
      '</div>';
    }

    var cards = shown.map(function (p) {
      var tags = Array.isArray(p.tags) ? p.tags : [];
      var hot = tags.indexOf('推荐') !== -1;
      var cur = isCurrentPlan(p);
      var soldOut = planSoldOut(p);
      var otherTag = tags.filter(function (t) { return t !== '推荐'; })[0] || '';
      var months = PERIOD_MONTHS[period];
      var price = Number(p[period]);
      var bigPrice, unit, strike = '', bill = '';
      if (period === 'onetime_price') {
        bigPrice = money(price); unit = '/ 一次性'; bill = '一次付款，无需续费';
      } else if (months) {
        bigPrice = money(Math.round(price / months)); unit = '/ 月';
        var save = periodSave(p, period);
        if (save >= 1) {
          strike = '<s>' + money(p.month_price) + '</s>';
          bill = periodLabel(period) + ' ' + money(price) + '，比月付省 ' + money(Number(p.month_price) * months - price);
        } else {
          bill = periodLabel(period) + ' ' + money(price) + '，一次付清';
        }
      } else {
        bigPrice = money(price); unit = '/ 月';
      }
      var feats = planFeatureLines(p.content);
      var more = feats.length > 4;
      feats = feats.slice(0, more ? 3 : 4);
      var btnText, btnCls;
      if (soldOut) { btnText = '已售罄'; btnCls = 'ios-btn-gray'; }
      else if (cur && subCanRenew(s)) { btnText = '续费此套餐'; btnCls = 'ios-btn-primary'; }
      else { btnText = '选择此套餐'; btnCls = (hot && !curPlan) ? 'ios-btn-primary' : 'ios-btn-tinted'; }
      return '<div class="ios-card sl-plan-card' + (cur ? ' is-current' : (hot ? ' is-hot' : '')) + '">' +
        (hot ? '<span class="sl-plan-ribbon">推荐</span>' : '') +
        '<div class="sl-plan-top"><strong class="sl-plan-name">' + esc(p.name) + '</strong>' +
          (cur ? '<span class="ios-pill ios-pill-green">使用中</span>' : (otherTag ? '<span class="ios-pill ios-pill-gray">' + esc(otherTag) + '</span>' : '')) +
        '</div>' +
        '<div class="sl-plan-price sl-tabular"><b>' + bigPrice + '</b><span>' + unit + '</span>' + strike + '</div>' +
        (bill ? '<div class="sl-plan-bill sl-tabular">' + esc(bill) + '</div>' : '') +
        (feats.length ? '<ul class="sl-plan-feat">' + feats.map(function (f) {
          return '<li><i aria-hidden="true">' + ICONS.check + '</i><span>' + esc(f) + '</span></li>';
        }).join('') + (more ? '<li class="is-more"><button type="button" data-plan-detail="' + esc(p.id) + '">查看完整说明 ›</button></li>' : '') + '</ul>' : '') +
        '<div class="sl-plan-chips"><span>' + planTraffic(p) + '</span><span>' + planSpeed(p) + '</span><span>' + planDevices(p) + '</span></div>' +
        '<button type="button" data-buy-plan="' + esc(p.id) + '" class="ios-btn ' + btnCls + ' ios-btn-block sl-plan-buy"' + (soldOut ? ' disabled' : '') + '>' + btnText + '</button>' +
      '</div>';
    }).join('');

    return (
      '<div class="sl-stack-col">' +
        '<div class="sl-plan-head"><h2 class="sl-view-title" style="margin:0;font-size:22px;font-weight:700">订阅商店</h2><div class="sl-muted" style="font-size:13px">付款后自动开通，可使用优惠码</div></div>' +
        pendingOrderBannerHtml() +
        curHtml +
        (tabs.length > 1 ? '<div class="sl-plan-toolbar"><div class="sl-plan-seg" role="radiogroup" aria-label="付费周期" style="--n:' + tabs.length + '">' + tabs.map(function (t) {
          var on = t.key === period;
          return '<button type="button" role="radio" aria-checked="' + on + '" data-plan-period="' + t.key + '" class="' + (on ? 'is-active' : '') + '">' +
            '<span>' + esc(t.label) + '</span>' + (t.save >= 1 ? '<small>省 ' + t.save + '%</small>' : '') + '</button>';
        }).join('') + '</div></div>' : '') +
        (shown.length ? '<div class="sl-grid-3 sl-plan-grid">' + cards + '</div>' : '<div class="ios-card ios-card-pad sl-muted" style="text-align:center">暂无可用订阅套餐</div>') +
        (hidden > 0 && shown.length ? '<div class="sl-muted" style="text-align:center;font-size:12.5px">另有 ' + hidden + ' 个套餐没有' + esc(periodLabel(period)) + '，切换上方周期查看</div>' : '') +
        (list.length > 1 ? '<button type="button" class="sl-plan-compare-btn" id="sl-plan-compare">对比全部套餐 ›</button>' : '') +
        '<div class="sl-plan-trust"><span>' + ICONS.shield + '付款后自动开通</span><span>' + ICONS.shield + '支持优惠码</span><span>' + ICONS.shield + '有问题提工单</span></div>' +
      '</div>'
    );
  }

  // 对比全部套餐：套餐为列，各周期价格、流量、速度、设备、套餐说明为行；首列固定，横向滑动
  function openPlanCompareSheet() {
    var list = (Array.isArray(state.plans) ? state.plans : []).filter(function (p) { return !planSoldOut(p); });
    if (!list.length) return;
    var periods = PLAN_TAB_PERIODS.concat(['reset_price']).filter(function (k) { return list.some(function (p) { return hasPrice(p, k); }); });
    var curIdx = list.findIndex(function (p) { return isCurrentPlan(p); });
    var hotIdx = list.findIndex(function (p) { return Array.isArray(p.tags) && p.tags.indexOf('推荐') !== -1; });
    var sel = curIdx >= 0 ? curIdx : (hotIdx >= 0 ? hotIdx : 0);
    var selPeriod = state.planPeriod && hasPrice(list[sel], state.planPeriod) ? state.planPeriod : null;

    function cell(i, html) { return '<td class="' + (i === sel ? 'is-sel' : '') + '">' + html + '</td>'; }
    function tableHtml() {
      var head = '<tr><th scope="col"><span class="sl-visually-hidden">项目</span></th>' + list.map(function (p, i) {
        var tags = Array.isArray(p.tags) ? p.tags : [];
        return '<th scope="col" class="' + (i === sel ? 'is-sel' : '') + '"><button type="button" class="sl-cmp-pick" data-cmp-pick="' + i + '" aria-pressed="' + (i === sel) + '">' +
          '<span class="sl-cmp-radio" aria-hidden="true"></span><span class="sl-cmp-name">' + esc(p.name) + '</span>' +
          (isCurrentPlan(p) ? '<span class="ios-pill ios-pill-green">使用中</span>' : (tags.indexOf('推荐') !== -1 ? '<span class="ios-pill ios-pill-blue">推荐</span>' : '')) +
        '</button></th>';
      }).join('') + '</tr>';
      var rows = periods.map(function (k) {
        return '<tr><th scope="row">' + esc(periodLabel(k)) + '</th>' + list.map(function (p, i) {
          if (!hasPrice(p, k)) return cell(i, '<span class="sl-cmp-no">—</span>');
          var m = PERIOD_MONTHS[k];
          return cell(i, '<b class="sl-tabular">' + money(p[k]) + '</b>' + (m ? '<div class="sl-cmp-sub sl-tabular">折合 ' + money(Math.round(Number(p[k]) / m)) + '/月</div>' : ''));
        }).join('') + '</tr>';
      }).join('');
      rows += '<tr><th scope="row">流量</th>' + list.map(function (p, i) { return cell(i, '<b>' + planTraffic(p) + '</b>'); }).join('') + '</tr>';
      rows += '<tr><th scope="row">速度</th>' + list.map(function (p, i) { return cell(i, planSpeed(p)); }).join('') + '</tr>';
      rows += '<tr><th scope="row">设备</th>' + list.map(function (p, i) { return cell(i, planDevices(p)); }).join('') + '</tr>';
      rows += '<tr class="is-feat"><th scope="row">套餐说明</th>' + list.map(function (p, i) {
        var f = planFeatureLines(p.content);
        return cell(i, f.length ? '<ul>' + f.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>' : '<span class="sl-cmp-no">—</span>');
      }).join('') + '</tr>';
      return '<div class="sl-cmp-wrap"><table class="sl-cmp"><thead>' + head + '</thead><tbody>' + rows + '</tbody></table></div>';
    }
    function barHtml() {
      var p = list[sel];
      var k = selPeriod && hasPrice(p, selPeriod) ? selPeriod : PLAN_TAB_PERIODS.find(function (x) { return hasPrice(p, x); });
      return '<div class="sl-cmp-bar"><div><div class="sl-muted" style="font-size:12px">已选 ' + esc(p.name) + (k ? ' · ' + esc(periodLabel(k)) : '') + '</div>' +
        '<strong class="sl-tabular" style="font-size:18px">' + (k ? money(p[k]) : '—') + '</strong></div>' +
        '<button type="button" class="ios-btn ios-btn-primary" id="sl-cmp-go"' + (k ? '' : ' disabled') + '>去下单</button></div>';
    }
    function mount(root) {
      root.querySelectorAll('[data-cmp-pick]').forEach(function (b) {
        b.addEventListener('click', function () {
          sel = Number(b.getAttribute('data-cmp-pick'));
          var body = root.querySelector('.sl-cmp-root');
          var sx = body.querySelector('.sl-cmp-wrap').scrollLeft;
          body.innerHTML = tableHtml() + barHtml();
          body.querySelector('.sl-cmp-wrap').scrollLeft = sx;
          mount(root);
        });
      });
      var go = root.querySelector('#sl-cmp-go');
      if (go) go.addEventListener('click', function () {
        var p = list[sel];
        state.checkoutPeriod = selPeriod && hasPrice(p, selPeriod) ? selPeriod : null;
        openPlanCheckoutSheet(p);
      });
    }
    openSheet('对比全部套餐', '<div class="sl-cmp-root">' + tableHtml() + barHtml() + '</div>', mount, { wide: true });
  }

  function nodeRowHtml(s) {
    var tags = Array.isArray(s.tags) && s.tags.length ? ' · ' + s.tags.join(' / ') : '';
    var fav = isNodeFav(s.id);
    return '<div class="ios-row sl-node-row' + (s.is_online ? '' : ' is-off') + '">' +
      '<span style="font-size:22px">' + flagOf(s.name) + '</span>' +
      '<div style="flex:1;min-width:0">' +
        '<div style="font-size:14.5px;font-weight:600">' + esc(nodeDisplayName(s.name)) + '</div>' +
        '<div class="sl-muted" style="font-size:12px">' + esc(String(s.type || '').toUpperCase()) + ' · ' + esc(s.rate || '1.0') + 'x 倍率' + esc(tags) + '</div>' +
      '</div>' +
      '<div class="sl-node-status">' +
        '<span class="ios-pill ' + (s.is_online ? 'ios-pill-green' : 'ios-pill-red') + '">' + (s.is_online ? '● 在线' : '● 离线') + '</span>' +
        (s.is_online ? '' : '<span class="sl-node-seen">' + esc(lastSeenText(s.last_check_at)) + '</span>') +
      '</div>' +
      '<button type="button" class="sl-node-fav' + (fav ? ' is-on' : '') + '" data-node-fav="' + esc(s.id) + '" aria-pressed="' + (fav ? 'true' : 'false') + '" aria-label="' + (fav ? '取消收藏' : '收藏') + '">' + ICONS.star + '</button>' +
    '</div>';
  }

  // 节点列表：收藏的单独一组置顶，其余按地区分组（组内在线的排前面），搜索时也能搜地区名
  function renderNodeListItems() {
    var list = Array.isArray(state.servers) ? state.servers : [];
    var q = state.nodeSearch.trim().toLowerCase();
    var filtered = list.filter(function (s) {
      if (state.nodeFilter === 'online' && !s.is_online) return false;
      if (state.nodeFilter === 'residential' && String(s.name || '').indexOf('住宅') === -1) return false;
      if (q && (String(s.name || '') + ' ' + regionOf(s.name).name).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    if (!filtered.length) {
      return '<div class="ios-group"><div class="ios-row no-inset"><span class="sl-muted">暂无匹配的节点（未订阅或订阅已过期时节点列表为空）</span></div></div>';
    }
    var favs = nodeFavs();
    var groups = [];
    var byName = {};
    var favList = filtered.filter(function (s) { return favs.indexOf(String(s.id)) !== -1; });
    filtered.forEach(function (s) {
      var r = regionOf(s.name);
      if (!byName[r.name]) { byName[r.name] = { flag: r.flag, name: r.name, items: [] }; groups.push(byName[r.name]); }
      byName[r.name].items.push(s);
    });
    // 「其他地区」放最后，其余保持接口顺序（即后台排序）
    groups.sort(function (a, b) { return (a.name === '其他地区') - (b.name === '其他地区'); });
    function section(title, items, extra) {
      var on = items.filter(function (s) { return s.is_online; }).length;
      var sorted = items.filter(function (s) { return s.is_online; }).concat(items.filter(function (s) { return !s.is_online; }));
      return '<div class="sl-node-sec">' +
        '<div class="sl-node-sec-head">' + title + '<span class="sl-node-sec-count">' + on + '/' + items.length + ' 在线</span>' + (extra || '') + '</div>' +
        '<div class="ios-group">' + sorted.map(nodeRowHtml).join('') + '</div>' +
      '</div>';
    }
    var html = '';
    if (favList.length) html += section('<span class="sl-node-sec-ic is-fav">' + ICONS.star + '</span>我的收藏', favList);
    // 只有一个地区时不分组标题，避免多余层级
    if (groups.length === 1 && !favList.length) return '<div class="ios-group">' + filtered.map(nodeRowHtml).join('') + '</div>';
    html += groups.map(function (g) { return section('<span class="sl-node-sec-flag">' + g.flag + '</span>' + esc(g.name), g.items); }).join('');
    return html;
  }

  function renderNodes() {
    var list = Array.isArray(state.servers) ? state.servers : [];
    var onlineCount = list.filter(function (s) { return s.is_online; }).length;
    return (
      '<div class="sl-stack-col">' +
        '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px">' +
          '<div><h2 class="sl-view-title" style="margin:0;font-size:22px;font-weight:700">节点状态</h2><div class="sl-muted" style="font-size:13px">共 ' + list.length + ' 个节点 · ' + onlineCount + ' 个在线</div></div>' +
          '<div class="ios-seg">' +
            '<button type="button" data-node-filter="all" class="' + (state.nodeFilter === 'all' ? 'is-active' : '') + '">全部</button>' +
            '<button type="button" data-node-filter="online" class="' + (state.nodeFilter === 'online' ? 'is-active' : '') + '">在线</button>' +
            '<button type="button" data-node-filter="residential" class="' + (state.nodeFilter === 'residential' ? 'is-active' : '') + '">住宅 IP</button>' +
          '</div>' +
        '</div>' +
        '<input id="sl-node-search" class="ios-field-box" placeholder="搜索节点地区或名称..." value="' + esc(state.nodeSearch) + '" />' +
        (nodeFavs().length ? '' : '<div class="sl-muted sl-node-tip">' + ICONS.star + '<span>点节点右侧的星标收藏，首页会优先显示收藏的节点</span></div>') +
        '<div id="sl-node-list" class="sl-node-list">' + renderNodeListItems() + '</div>' +
      '</div>'
    );
  }

  function pendingOrderList() {
    return (Array.isArray(state.orders) ? state.orders : []).filter(function (o) { return Number(o.status) === 0; });
  }

  // 未支付订单提示条：套餐页顶部
  function pendingOrderBannerHtml() {
    var pend = pendingOrderList();
    if (!pend.length) return '';
    var o = pend[0];
    return '<div class="sl-sub-alert is-warn" role="status">' +
      '<span class="sl-sub-alert-icon" aria-hidden="true">' + ICONS.receipt + '</span>' +
      '<span class="sl-sub-alert-text">你有 ' + pend.length + ' 笔待支付订单：' + esc((o.plan && o.plan.name) || '订阅订单') + ' · ' + money(o.total_amount) + '</span>' +
      '<button type="button" class="ios-btn ios-btn-sm sl-sub-alert-btn" data-order="' + esc(o.trade_no) + '">去支付</button>' +
    '</div>';
  }

  function renderOrders() {
    // 待支付订单置顶，其余保持接口原顺序（按时间倒序）
    var all = Array.isArray(state.orders) ? state.orders : [];
    var list = all.filter(function (o) { return Number(o.status) === 0; }).concat(all.filter(function (o) { return Number(o.status) !== 0; }));
    return (
      '<div class="sl-stack-col">' +
        '<div style="display:flex;justify-content:space-between;align-items:center">' +
          '<h2 class="sl-view-title" style="margin:0;font-size:22px;font-weight:700">我的订单</h2>' +
          '<button type="button" data-action="go-back" class="ios-btn ios-btn-gray ios-btn-sm">返回</button>' +
        '</div>' +
        '<div class="ios-group">' +
          (list.length ? list.map(function (o) {
            var st = ORDER_STATUS[o.status] || ['未知', 'ios-pill-gray'];
            var pending = Number(o.status) === 0;
            return '<div class="ios-row ios-row-clickable no-inset' + (pending ? ' sl-order-pending' : '') + '" data-order="' + esc(o.trade_no) + '">' +
              '<div style="flex:1;min-width:0">' +
                '<div style="font-size:14.5px;font-weight:600">' + esc((o.plan && o.plan.name) || '订阅订单') + '</div>' +
                '<div class="sl-muted" style="font-size:12px">' + esc(o.trade_no) + ' · ' + fmtDate(o.created_at, true) + '</div>' +
                (pending ?
                  '<div style="display:flex;gap:8px;margin-top:8px">' +
                    '<button type="button" class="ios-btn ios-btn-primary ios-btn-sm" data-order-pay="' + esc(o.trade_no) + '">去支付</button>' +
                    '<button type="button" class="ios-btn ios-btn-danger ios-btn-sm" data-order-cancel="' + esc(o.trade_no) + '">取消订单</button>' +
                  '</div>' : '') +
              '</div>' +
              '<div style="text-align:right;margin-right:4px">' +
                '<div class="sl-tabular" style="font-size:14.5px;font-weight:700">' + money(o.total_amount) + '</div>' +
                '<span class="ios-pill ' + st[1] + '" style="margin-top:2px">' + st[0] + '</span>' +
              '</div>' +
              '<span class="sl-faint">›</span>' +
            '</div>';
          }).join('') : '<div class="ios-row no-inset"><span class="sl-muted">暂无历史订单</span></div>') +
        '</div>' +
      '</div>'
    );
  }

  // 标题开头的「[分类]」显示成小标签
  function ticketSubjectHtml(subject) {
    var m = String(subject || '').match(/^\[([^\]]{1,12})\]\s*/);
    if (!m) return esc(subject);
    return '<span class="sl-tk-tag">' + esc(m[1]) + '</span>' + esc(String(subject).slice(m[0].length));
  }

  function renderTickets() {
    var list = Array.isArray(state.tickets) ? state.tickets : [];
    return (
      '<div class="sl-stack-col">' +
        '<div style="display:flex;justify-content:space-between;align-items:center">' +
          '<div><h2 class="sl-view-title" style="margin:0;font-size:22px;font-weight:700">我的工单</h2><div class="sl-muted" style="font-size:13px">技术支持与三网优化线路定制</div></div>' +
          '<button type="button" id="sl-new-ticket" class="ios-btn ios-btn-primary ios-btn-sm">＋ 新建工单</button>' +
        '</div>' +
        '<div class="ios-group">' +
          (list.length ? list.map(function (t) {
            var closed = Number(t.status) === 1;
            var replied = Number(t.reply_status) === 1;
            return '<div class="ios-row ios-row-clickable no-inset" data-ticket="' + esc(t.id) + '">' +
              '<div style="flex:1;min-width:0">' +
                '<div style="font-size:14.5px;font-weight:600">' + ticketSubjectHtml(t.subject) + '</div>' +
                '<div class="sl-muted" style="font-size:12px">更新于 ' + fmtDate(t.updated_at || t.created_at, true) + '</div>' +
              '</div>' +
              '<span class="ios-pill ' + (closed ? 'ios-pill-gray' : (replied ? 'ios-pill-green' : 'ios-pill-orange')) + '">' + (closed ? '已关闭' : (replied ? '已回复' : '待回复')) + '</span>' +
              '<span class="sl-faint">›</span>' +
            '</div>';
          }).join('') : '<div class="ios-row no-inset"><span class="sl-muted">暂无工单记录，点击右上角即可发起咨询</span></div>') +
        '</div>' +
      '</div>'
    );
  }

  /* -------------------- 我的邀请 -------------------- */
  // 金额固定两位小数（¥3.00），邀请页的钱都用这个，避免「¥3」看着像整数积分
  function money2(cents) {
    return currencySymbol() + ((Number(cents) || 0) / 100).toFixed(2);
  }

  function inviteLink(code) {
    return (location.origin || '') + '/#/register?code=' + encodeURIComponent(code);
  }

  // 剩余天数文案：3 天内过期标红
  function inviteExpiryHtml(ts) {
    var days = Math.ceil(((Number(ts) || 0) * 1000 - Date.now()) / 86400000);
    var text = days <= 0 ? '今天过期' : (days === 1 ? '明天过期' : days + ' 天后过期');
    return '<span class="sl-inv-exp' + (days <= 3 ? ' is-soon' : '') + '">' + text + '</span>';
  }

  function inviteShortDate(ts, withTime) {
    var s = fmtDate(ts, withTime);
    return /^\d{4}-/.test(s) ? s.slice(5) : s;
  }

  var INV_ICON_QR = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/></svg>';
  var INV_ICON_COPY = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>';
  var INV_ICON_RESET = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>';

  // 规则相关的数字：奖励接口给了就用接口的，接口没回来时用保守的通用说法
  function inviteRuleInfo() {
    var inv = state.invite || {};
    var stat = Array.isArray(inv.stat) ? inv.stat : [0, 0, 0, 10, 0];
    var sum = (state.inviteRewards && state.inviteRewards.summary) || {};
    var nextType = sum.next_reward_type === 'topup' ? 'topup' : 'reset';
    var minPaid = sum.min_paid_amount != null ? Number(sum.min_paid_amount) : null;
    return {
      rate: stat[3],
      nextType: nextType,
      rewardWord: nextType === 'topup' ? '流量加油包' : '重置卡',
      threshold: minPaid ? '首单实付满 ' + money(minPaid) : '完成首单',
      sum: sum
    };
  }

  function inviteTicketHtml(r, sum) {
    var isTopup = r.type === 'topup';
    var left = isTopup
      ? '<div class="sl-inv-ticket-big sl-tabular">' + esc(r.amount_gb) + '<small>GB</small></div><div class="sl-inv-ticket-kind">流量加油包</div>'
      : '<div class="sl-inv-ticket-icon">' + INV_ICON_RESET + '</div><div class="sl-inv-ticket-kind">重置卡</div>';
    var sub, btn;
    if (isTopup) {
      sub = (r.invitee_email ? '来自 ' + esc(r.invitee_email) + ' · ' : '') + inviteExpiryHtml(r.expires_at);
      btn = '<button type="button" class="ios-btn ios-btn-primary ios-btn-sm" data-use-reward="' + esc(r.id) + '" data-reward-type="topup">使用</button>';
    } else {
      var limit = sum.reset_monthly_limit != null ? Number(sum.reset_monthly_limit) : 1;
      var remain = Math.max(0, limit - (Number(sum.reset_used_this_month) || 0));
      sub = '本月还可用 ' + remain + ' 张 · ' + inviteExpiryHtml(r.expires_at);
      btn = remain > 0
        ? '<button type="button" class="ios-btn ios-btn-primary ios-btn-sm" data-use-reward="' + esc(r.id) + '" data-reward-type="reset">使用</button>'
        : '<button type="button" class="ios-btn ios-btn-gray ios-btn-sm" disabled>本月已用完</button>';
    }
    return '<div class="sl-inv-ticket is-' + (isTopup ? 'topup' : 'reset') + '">' +
      '<div class="sl-inv-ticket-l">' + left + '</div>' +
      '<div class="sl-inv-ticket-r">' +
        '<div style="flex:1;min-width:0"><div class="sl-inv-ticket-title">' + (isTopup ? '直接加到当前套餐' : '已用流量清零') + '</div><div class="sl-inv-ticket-sub">' + sub + '</div></div>' +
        btn +
      '</div>' +
    '</div>';
  }

  function inviteRecordsHtml() {
    var tab = state.inviteTab || 'all';
    var details = Array.isArray(state.inviteDetails) ? state.inviteDetails : [];
    var rewards = (state.inviteRewards && Array.isArray(state.inviteRewards.list)) ? state.inviteRewards.list : [];
    var items = [];
    if (tab !== 'reward') {
      details.forEach(function (d) {
        var tn = String(d.trade_no || d.id || '');
        items.push({ ts: Number(d.created_at) || 0, html:
          '<div class="sl-inv-rec">' +
            '<div class="sl-inv-rec-ico is-money" aria-hidden="true">¥</div>' +
            '<div style="flex:1;min-width:0"><div class="sl-inv-rec-title">好友下单 <span class="sl-tabular">' + money2(d.order_amount) + '</span></div>' +
            '<div class="sl-inv-rec-sub sl-tabular">' + inviteShortDate(d.created_at, true) + (tn ? ' · 订单尾号 ' + esc(tn.slice(-4)) : '') + '</div></div>' +
            '<strong class="sl-tabular" style="color:var(--ios-green)">+' + money2(d.get_amount) + '</strong>' +
          '</div>' });
      });
    }
    if (tab !== 'commission') {
      rewards.forEach(function (r) {
        var st = Number(r.status);
        var name = r.type === 'topup' ? esc(r.amount_gb) + 'GB 加油包' : '重置卡';
        items.push({ ts: Number(r.created_at) || 0, html:
          '<div class="sl-inv-rec' + (st === 0 ? '' : ' is-done') + '">' +
            '<div class="sl-inv-rec-ico is-gift" aria-hidden="true">' + ICONS.gift + '</div>' +
            '<div style="flex:1;min-width:0"><div class="sl-inv-rec-title">获得 ' + name + '</div>' +
            '<div class="sl-inv-rec-sub">' + inviteShortDate(r.created_at) + (r.invitee_email ? ' · 好友 ' + esc(r.invitee_email) + ' 首单' : '') + '</div></div>' +
            '<span class="sl-inv-tag' + (st === 0 ? ' is-on' : '') + '">' + esc(r.status_name || (st === 0 ? '未使用' : '已失效')) + '</span>' +
          '</div>' });
      });
    }
    items.sort(function (a, b) { return b.ts - a.ts; });
    var more = (tab !== 'reward' && (Number(state.inviteDetailsTotal) || 0) > details.length) ||
      (tab !== 'commission' && state.inviteRewards && (Number(state.inviteRewards.total) || 0) > rewards.length);
    var empty = { all: '还没有记录。分享给好友后，返佣和奖励都会出现在这里', commission: '还没有返佣。好友通过你的链接或 9 折码下单后到账', reward: '还没有奖励。好友首单完成后发放' }[tab];
    return '<div class="ios-card sl-inv-recs">' +
      (items.length ? items.map(function (i) { return i.html; }).join('') : '<div class="sl-inv-empty">' + empty + '</div>') +
      (more ? '<button type="button" id="sl-inv-more" class="ios-btn ios-btn-gray ios-btn-sm ios-btn-block" style="margin:6px 0 10px">加载更多</button>' : '') +
    '</div>';
  }

  function renderInvite() {
    var inv = state.invite || {};
    var stat = Array.isArray(inv.stat) ? inv.stat : [0, 0, 0, 10, 0];
    var codes = Array.isArray(inv.codes) ? inv.codes : [];
    var code = codes.length ? codes[0].code : '';
    var coupon = inv.coupon && inv.coupon.code ? inv.coupon : null;
    var rule = inviteRuleInfo();
    var rw = state.inviteRewards;
    var unused = rw && Array.isArray(rw.list) ? rw.list.filter(function (r) { return Number(r.status) === 0; }) : [];
    unused.sort(function (a, b) { return (Number(a.expires_at) || 0) - (Number(b.expires_at) || 0); });
    var tab = state.inviteTab || 'all';

    var hero =
      '<section class="sl-inv-hero">' +
        '<div class="sl-inv-eyebrow">邀请好友 · 一起用</div>' +
        '<h2 class="sl-inv-headline">' + (coupon ? '好友立享 9 折' : '邀请好友一起用') + '<br>你拿 ' + esc(rule.rate) + '% 返佣 + ' + rule.rewardWord + '</h2>' +
        '<div class="sl-inv-sub">好友' + rule.threshold + ' 即发奖励，体验包不算</div>' +
        '<div class="sl-inv-actions">' +
          (code
            ? '<button type="button" id="sl-inv-share" class="ios-btn sl-inv-share">分享邀请链接</button>' +
              '<button type="button" id="sl-inv-qr" class="ios-btn sl-inv-qr" aria-label="邀请二维码">' + INV_ICON_QR + '</button>'
            : '<button type="button" id="sl-gen-invite" class="ios-btn sl-inv-share">生成我的邀请链接</button>') +
        '</div>' +
        '<div class="sl-inv-chips">' +
          (code ? '<button type="button" class="sl-inv-chip" data-copy="' + esc(inviteLink(code)) + '" data-copy-msg="邀请链接已复制"><span>邀请码</span><b class="sl-tabular">' + esc(code) + '</b>' + INV_ICON_COPY + '</button>' : '') +
          (coupon
            ? '<button type="button" class="sl-inv-chip" data-copy="' + esc(coupon.code) + '" data-copy-msg="9 折码已复制"><span>9 折码</span><b class="sl-tabular">' + esc(coupon.code) + '</b>' + INV_ICON_COPY + '</button>'
            : '<button type="button" id="sl-gen-coupon" class="sl-inv-chip"><span>9 折码</span><b>点此生成</b></button>') +
        '</div>' +
      '</section>';

    var steps =
      '<div class="ios-card sl-inv-steps">' +
        '<div class="sl-inv-step"><b>1</b><strong>发给好友</strong><div>' + (coupon ? '链接注册，或下单用 9 折码' : '用你的链接注册') + '</div></div>' +
        '<div class="sl-inv-step"><b>2</b><strong>好友下单</strong><div>' + rule.threshold + '</div></div>' +
        '<div class="sl-inv-step"><b>3</b><strong>你拿奖励</strong><div>' + esc(rule.rate) + '% 返佣 + ' + rule.rewardWord + '</div></div>' +
      '</div>';

    var stats =
      '<div class="ios-card sl-inv-stats">' +
        '<div class="sl-inv-stat"><strong class="sl-tabular">' + esc(stat[0]) + '</strong><span>已邀请</span></div>' +
        '<div class="sl-inv-stat"><strong class="sl-tabular" style="color:var(--ios-green)">' + money2(stat[1]) + '</strong><span>累计返佣</span></div>' +
        '<button type="button" id="sl-inv-wallet" class="sl-inv-stat"><strong class="sl-tabular" style="color:var(--ios-accent)">' + money2(stat[4]) + '</strong><span>可用佣金 ›</span></button>' +
      '</div>' +
      (Number(stat[2]) > 0 ? '<div class="sl-faint sl-tabular" style="font-size:12px;margin:-6px 4px 0">另有 ' + money2(stat[2]) + ' 确认中，好友订单确认后到账</div>' : '');

    var rewards =
      '<div>' +
        '<div class="sl-inv-sec"><span>我的奖励' + (unused.length ? ' · ' + unused.length + ' 张可用' : '') + '</span><button type="button" id="sl-inv-rules" class="sl-inv-link">奖励规则</button></div>' +
        (rw == null
          ? '<div class="ios-card ios-card-pad sl-muted" style="font-size:13px">奖励暂时没加载出来，稍后刷新再看</div>'
          : (unused.length
            ? '<div class="sl-inv-tickets">' + unused.map(function (r) { return inviteTicketHtml(r, rule.sum); }).join('') + '</div>'
            : '<div class="sl-inv-ticket is-empty"><div class="sl-inv-ticket-l">' + (rule.nextType === 'topup' ? '<div class="sl-inv-ticket-big">GB</div>' : '<div class="sl-inv-ticket-icon">' + INV_ICON_RESET + '</div>') + '<div class="sl-inv-ticket-kind">' + rule.rewardWord + '</div></div>' +
              '<div class="sl-inv-ticket-r"><div><div class="sl-inv-ticket-title">还没有可用奖励</div><div class="sl-inv-ticket-sub">好友' + rule.threshold + ' 后，这里会出现一张' + rule.rewardWord + '</div></div></div></div>')) +
      '</div>';

    var records =
      '<div>' +
        '<div class="ios-seg sl-inv-tabs" role="tablist">' +
          [['all', '全部记录'], ['commission', '返佣'], ['reward', '奖励']].map(function (t) {
            return '<button type="button" role="tab" aria-selected="' + (tab === t[0]) + '" data-inv-tab="' + t[0] + '" class="' + (tab === t[0] ? 'is-active' : '') + '">' + t[1] + '</button>';
          }).join('') +
        '</div>' +
        '<div id="sl-inv-recs">' + inviteRecordsHtml() + '</div>' +
      '</div>';

    return (
      '<div class="sl-inv-layout">' +
        '<div class="sl-stack-col">' +
          '<h2 class="sl-view-title" style="margin:0;font-size:22px;font-weight:700">我的邀请</h2>' +
          hero + steps + stats +
        '</div>' +
        '<div class="sl-stack-col">' + rewards + records + '</div>' +
      '</div>'
    );
  }

  function inviteShareText(link) {
    var coupon = state.invite && state.invite.coupon && state.invite.coupon.code;
    return '我在用' + siteTitle() + '，用我的链接注册' + (coupon ? '，下单时填 9 折码 ' + coupon + ' 立减' : '') + '：' + link;
  }

  function openInviteQrSheet(code) {
    var link = inviteLink(code);
    var coupon = state.invite && state.invite.coupon && state.invite.coupon.code;
    var qrSvg = window.SLQR ? window.SLQR.toSvg(link, 196) : '';
    openSheet('邀请二维码',
      '<div style="text-align:center">' +
        '<div style="display:inline-block;padding:12px;background:#fff;border-radius:18px;box-shadow:var(--ios-shadow);line-height:0">' + qrSvg + '</div>' +
        '<div class="sl-muted" style="font-size:12.5px;margin-top:10px">好友用手机相机扫码注册，自动绑定为你的邀请用户</div>' +
        '<div class="sl-inv-qr-codes">' +
          '<div><span class="sl-muted">邀请码</span><b class="sl-tabular">' + esc(code) + '</b></div>' +
          (coupon ? '<div><span class="sl-muted">9 折码</span><b class="sl-tabular">' + esc(coupon) + '</b></div>' : '') +
        '</div>' +
        '<button type="button" id="sl-inv-qr-copy" class="ios-btn ios-btn-tinted ios-btn-block">复制邀请链接</button>' +
        '<div class="sl-faint" style="font-size:11.5px;margin-top:8px">想发到群里，可以直接截图这张二维码</div>' +
      '</div>',
      function (root) {
        root.querySelector('#sl-inv-qr-copy').addEventListener('click', function () { copyText(link, '邀请链接已复制'); });
      });
  }

  function openInviteRulesSheet() {
    var rule = inviteRuleInfo();
    var s = rule.sum;
    var coupon = state.invite && state.invite.coupon;
    var validDays = s.valid_days || 30;
    var item = function (title, body) {
      return '<div class="sl-inv-rule"><strong>' + title + '</strong><div>' + body + '</div></div>';
    };
    openSheet('邀请奖励规则',
      '<div class="sl-inv-rules">' +
        item('怎么邀请', '把邀请链接发给好友，好友通过链接注册就会绑定为你的邀请用户。也可以把 9 折码发给好友，好友首单用了这个码也会自动绑定。') +
        item('好友得到', '用你的 9 折码下单立享 9 折，每位好友限用 1 次，体验包不能用。' + (coupon ? '你的码已被用 ' + (Number(coupon.used_count) || 0) + ' 次。' : '')) +
        item('你得到：返佣', '好友下单后你拿 ' + esc(rule.rate) + '% 返佣，订单确认后到账，可以转入余额买套餐，或申请提现。') +
        item('你得到：奖励', '好友' + rule.threshold + '（体验包、流量重置包不算），再送你一份奖励：' +
          '<ul>' +
            '<li><b>月付套餐或还没套餐</b>：重置卡。套餐有效期内把已用流量清零，每月限用 ' + (s.reset_monthly_limit != null ? esc(s.reset_monthly_limit) : 1) + ' 张。</li>' +
            '<li><b>流量包套餐</b>：流量加油包。额度是好友所买套餐流量的 ' + esc(s.topup_rate_percent != null ? s.topup_rate_percent : 10) + '%，最多 ' + esc(s.topup_cap_gb != null ? s.topup_cap_gb : 100) + 'GB，直接加到你的套餐。</li>' +
          '</ul>' +
          '你现在的套餐会拿到<b>' + rule.rewardWord + '</b>。') +
        item('有效期和上限', '奖励发放后 ' + esc(validDays) + ' 天内有效，过期作废。每种奖励最多同时持有 ' + esc(s.max_hold || 3) + ' 张，满了要先用掉才会发新的。') +
      '</div>');
  }

  function openInviteWalletSheet() {
    var stat = (state.invite && Array.isArray(state.invite.stat)) ? state.invite.stat : [0, 0, 0, 10, 0];
    var cfg = state.userConfig || {};
    var avail = Number(stat[4]) || 0;
    var limit = cfg.commission_withdraw_limit != null ? Number(cfg.commission_withdraw_limit) : null;
    var canWithdraw = limit == null || avail / 100 >= limit;
    openSheet('我的佣金',
      '<div class="sl-inv-wallet-head">' +
        '<div class="sl-muted" style="font-size:12.5px">可用佣金</div>' +
        '<div class="sl-tabular" style="font-size:32px;font-weight:800;letter-spacing:-.5px">' + money2(avail) + '</div>' +
        '<div class="sl-muted sl-tabular" style="font-size:12px">累计返佣 ' + money2(stat[1]) + (Number(stat[2]) > 0 ? ' · 确认中 ' + money2(stat[2]) : '') + '</div>' +
      '</div>' +
      '<div class="ios-section-title" style="padding-left:2px">转入账户余额</div>' +
      '<div style="margin-bottom:10px">' +
        '<label class="sl-money-field"><span class="sl-money-cur">¥</span><input id="sl-tr-amt" type="text" inputmode="decimal" autocomplete="off" class="sl-money-input sl-tabular" placeholder="0.00" aria-label="转入金额（元）" />' +
        '<button type="button" id="sl-tr-all" class="sl-money-all"' + (avail > 0 ? '' : ' disabled') + '>全部</button></label>' +
      '</div>' +
      '<button type="button" id="sl-tr-ok" class="ios-btn ios-btn-primary ios-btn-block"' + (avail > 0 ? '' : ' disabled') + '>转入余额</button>' +
      '<div class="sl-faint" style="font-size:12px;margin:8px 2px 0">转入后可以直接用来买套餐、续费</div>' +
      (!cfg.withdraw_close
        ? '<div class="sl-inv-wallet-wd">' +
            '<div style="flex:1;min-width:0"><div style="font-size:14px;font-weight:600">提现到你的收款账户</div><div class="sl-muted" style="font-size:12px">' +
              (limit != null ? (canWithdraw ? '满 ' + money(limit * 100) + ' 可提现，提交后客服处理' : '满 ' + money(limit * 100) + ' 可提现，还差 ' + money2(Math.round(limit * 100) - avail)) : '提交后客服处理') +
            '</div></div>' +
            '<button type="button" id="sl-wd-open" class="ios-btn ios-btn-tinted ios-btn-sm"' + (canWithdraw ? '' : ' disabled') + '>申请提现</button>' +
          '</div>'
        : ''),
      function (root) {
        var amt = root.querySelector('#sl-tr-amt');
        root.querySelector('#sl-tr-all').addEventListener('click', function () { amt.value = (avail / 100).toFixed(2); });
        var ok = root.querySelector('#sl-tr-ok');
        ok.addEventListener('click', function () {
          var cents = Math.round(Number(amt.value) * 100);
          if (!cents || cents <= 0) { toast('请输入转入金额', true); return; }
          if (cents > avail) { toast('最多可转入 ' + money2(avail), true); return; }
          runBusy(ok, '转入中...', function () { return api('user/transfer', { method: 'POST', body: { transfer_amount: cents } }).then(function () {
            toast('已转入余额 ' + money2(cents));
            state.info = null;
            closeSheet();
            loadRouteData('invite').then(render);
          }); });
        });
        var wd = root.querySelector('#sl-wd-open');
        if (wd) wd.addEventListener('click', function () { openWithdrawSheet(avail); });
      });
  }

  /* 单选卡片组：替代原生 select。选项少时平铺，多于 maxInline 个时折成一行，点开底部列表 */
  function choiceGroup(name, options, value) {
    return '<div class="sl-choice" role="radiogroup" data-choice="' + esc(name) + '">' + options.map(function (o) {
      var on = o.value === value;
      return '<button type="button" role="radio" aria-checked="' + on + '" data-value="' + esc(o.value) + '" class="sl-choice-item' + (on ? ' is-on' : '') + '">' +
        (o.icon || '') + '<span class="sl-choice-text">' + esc(o.label) + '</span><span class="sl-choice-dot" aria-hidden="true"></span></button>';
    }).join('') + '</div>';
  }
  function choiceValue(root, name) {
    var on = root.querySelector('[data-choice="' + name + '"] .is-on');
    return on ? on.getAttribute('data-value') : '';
  }
  function payIcon(m) {
    var c = /支付宝|alipay/i.test(m) ? ['#1677ff', '支'] : /微信|wechat/i.test(m) ? ['#07c160', '微'] : /usdt|trc|erc/i.test(m) ? ['#26a17b', '₮'] : /银行|bank/i.test(m) ? ['#c2410c', '银'] : ['var(--ios-accent)', String(m).charAt(0)];
    return '<span class="sl-choice-ico" style="background:' + c[0] + '">' + esc(c[1]) + '</span>';
  }
  document.addEventListener('click', function (e) {
    var it = e.target.closest && e.target.closest('.sl-choice-item');
    if (!it) return;
    var g = it.parentElement;
    Array.prototype.forEach.call(g.children, function (b) { var on = b === it; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
  });

  function openWithdrawSheet(avail) {
    var methods = (state.userConfig && state.userConfig.withdraw_methods) || ['支付宝'];
    openSheet('申请佣金提现',
      '<div style="display:grid;gap:12px">' +
        '<div class="sl-muted sl-tabular" style="font-size:13px">本次提现 ' + money2(avail) + '（全部可用佣金），提交后会生成一张工单，客服处理后打款</div>' +
        '<div class="sl-label">收款方式</div>' + choiceGroup('sl-wd-method', methods.map(function (m) { return { value: m, label: m, icon: payIcon(m) }; }), methods[0]) +
        '<input id="sl-wd-acc" class="ios-field-box" placeholder="收款账号" />' +
        '<button type="button" id="sl-wd-ok" class="ios-btn ios-btn-primary ios-btn-block">提交提现申请</button>' +
      '</div>',
      function (root) {
        root.querySelector('#sl-wd-ok').addEventListener('click', function () {
          var m = choiceValue(root, 'sl-wd-method');
          var acc = root.querySelector('#sl-wd-acc').value.trim();
          if (!acc) { toast('请输入收款账号', true); return; }
          runBusy(root.querySelector('#sl-wd-ok'), '提交中...', function () { return api('user/ticket/withdraw', { method: 'POST', body: { withdraw_method: m, withdraw_account: acc } }).then(function () {
            toast('提现申请已提交，可在工单里查看进度');
            state.tickets = null;
            closeSheet();
          }); });
        });
      });
  }

  function useInviteReward(id, type) {
    var isTopup = type === 'topup';
    confirmSheet(isTopup ? '使用流量加油包' : '使用重置卡',
      isTopup ? '加油包的流量会直接加到你当前的套餐里，用掉后不能退回。' : '你当前已用的流量会清零，套餐到期时间不变。本月可用张数减 1，用掉后不能退回。',
      isTopup ? '确认使用' : '确认清零',
      function () {
        return api('user/invite/rewards/' + (isTopup ? 'use-topup' : 'use-reset'), { method: 'POST', body: { id: Number(id) } }).then(function (r) {
          toast((r && r.data && r.data.message) || '使用成功');
          state.sub = null;
          closeSheet();
          loadRouteData('invite').then(render);
        });
      }, 'ios-btn-primary');
  }

  function loadMoreInviteRecords(btn) {
    var tab = state.inviteTab || 'all';
    var jobs = [];
    var details = state.inviteDetails || [];
    if (tab !== 'reward' && (Number(state.inviteDetailsTotal) || 0) > details.length) {
      var dp = (state.inviteDetailsPage || 1) + 1;
      jobs.push(api('user/invite/details?current=' + dp).then(function (r) {
        state.inviteDetails = details.concat(Array.isArray(r.data) ? r.data : []);
        state.inviteDetailsPage = dp;
      }));
    }
    var rw = state.inviteRewards;
    if (tab !== 'commission' && rw && (Number(rw.total) || 0) > (rw.list || []).length) {
      var rp = (state.inviteRewardsPage || 1) + 1;
      jobs.push(api('user/invite/rewards?current=' + rp).then(function (r) {
        var d = r.data || {};
        rw.list = (rw.list || []).concat(Array.isArray(d.list) ? d.list : []);
        state.inviteRewardsPage = rp;
      }));
    }
    runBusy(btn, '加载中...', function () { return Promise.all(jobs).then(function () { softRender('invite'); }); });
  }

  function renderTraffic() {
    var list = Array.isArray(state.trafficLogs) ? state.trafficLogs : [];
    return (
      '<div class="sl-stack-col">' +
        '<div style="display:flex;justify-content:space-between;align-items:center">' +
          '<h2 class="sl-view-title" style="margin:0;font-size:22px;font-weight:700">本月流量明细</h2>' +
          '<button type="button" data-action="go-back" class="ios-btn ios-btn-gray ios-btn-sm">返回</button>' +
        '</div>' +
        (list.length ? (function () {
          var month = trafficByDay(list);
          var sum = month.reduce(function (a, r) { return a + r.total; }, 0);
          return '<div class="ios-card ios-card-pad">' +
            '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><strong style="font-size:15px">本月每日流量</strong><span class="sl-muted sl-tabular" style="font-size:12.5px">合计 ' + gb(sum) + '</span></div>' +
            '<div style="margin-top:14px">' + trafficBarsHtml(month, 120, month.length > 10 ? 5 : 0) + '</div>' +
            '<div class="sl-faint" style="font-size:11.5px;margin-top:8px">按节点实际上下行统计（未乘倍率）；悬停或点按柱子查看当天数值</div>' +
          '</div>';
        })() : '') +
        '<div class="ios-group">' +
          (list.length ? list.map(function (l) {
            var totalDay = (Number(l.u) || 0) + (Number(l.d) || 0);
            return '<div class="ios-row no-inset">' +
              '<div style="flex:1"><div style="font-size:14px;font-weight:600">' + fmtDate(l.record_at, false) + '</div><div class="sl-muted" style="font-size:12px">↑ ' + gb(l.u) + ' · ↓ ' + gb(l.d) + ' · 倍率 ' + esc(l.server_rate || 1) + 'x</div></div>' +
              '<strong class="sl-tabular">' + gb(totalDay) + '</strong>' +
            '</div>';
          }).join('') : '<div class="ios-row no-inset"><span class="sl-muted">本月暂无流量消耗记录</span></div>') +
        '</div>' +
      '</div>'
    );
  }

  function renderKnowledgeListItems() {
    var groups = state.knowledge && typeof state.knowledge === 'object' ? state.knowledge : {};
    var q = state.knowledgeSearch.trim().toLowerCase();
    var cats = Object.keys(groups);
    var blocks = cats.map(function (cat) {
      var items = (groups[cat] || []).filter(function (a) {
        return !q || String(a.title || '').toLowerCase().indexOf(q) !== -1;
      });
      if (!items.length) return '';
      return '<div><div class="ios-section-title">' + esc(cat) + '</div><div class="ios-group">' +
        items.map(function (a) {
          return '<div class="ios-row ios-row-clickable no-inset" data-kb-id="' + esc(a.id) + '">' +
            '<div style="flex:1;min-width:0"><div style="font-size:14.5px;font-weight:600">' + esc(a.title) + '</div><div class="sl-muted" style="font-size:12px">更新于 ' + fmtDate(a.updated_at, false) + '</div></div>' +
            '<span class="sl-faint">›</span>' +
          '</div>';
        }).join('') +
      '</div></div>';
    }).filter(Boolean);
    return blocks.length ? blocks.join('') : '<div class="ios-card ios-card-pad sl-muted" style="text-align:center">暂无匹配的使用文档</div>';
  }

  function renderKnowledge() {
    return (
      '<div class="sl-stack-col">' +
        '<div><h2 class="sl-view-title" style="margin:0;font-size:22px;font-weight:700">使用文档</h2><div class="sl-muted" style="font-size:13px">客户端下载、导入步骤与常见问题</div></div>' +
        '<input id="sl-kb-search" class="ios-field-box" placeholder="搜索文档关键字..." value="' + esc(state.knowledgeSearch) + '" />' +
        '<div id="sl-kb-list" class="sl-stack-col">' + renderKnowledgeListItems() + '</div>' +
      '</div>'
    );
  }

  function sortedSessions(list) {
    function ts(v) { if (!v) return 0; var n = Number(v); if (!isNaN(n)) return n > 1e12 ? n : n * 1000; var d = Date.parse(v); return isNaN(d) ? 0 : d; }
    return list.slice().sort(function (a, b) { return ts(b.last_used_at || b.created_at) - ts(a.last_used_at || a.created_at); });
  }

  function profileRow(attr, bg, icon, label, valueHtml) {
    return '<div class="ios-row ios-row-clickable" ' + attr + ' role="button" tabindex="0"><div class="ios-badge-icon" style="background:' + bg + '">' + icon + '</div>' +
      '<span style="flex:1;font-size:14.5px;font-weight:500">' + label + '</span>' + (valueHtml || '') + '<span class="sl-faint">›</span></div>';
  }
  function accountPlanPill() {
    var s = state.sub || {};
    var pst = planState();
    if (pst === 'none') return '<span class="ios-pill ios-pill-gray">未订阅</span>';
    if (pst === 'expired') return '<span class="ios-pill ios-pill-red">' + esc(s.plan.name) + ' · 已过期</span>';
    var left = s.expired_at ? Math.max(0, Math.ceil((Number(s.expired_at) * 1000 - Date.now()) / 86400000)) : null;
    return '<span class="ios-pill ios-pill-green">' + esc(s.plan.name) + (left != null ? ' · 剩 ' + left + ' 天' : ' · 长期有效') + '</span>';
  }

  function renderProfile() {
    var info = state.info || {};
    var isDark = document.documentElement.getAttribute('data-sl-theme') === 'dark';
    var accent = document.documentElement.getAttribute('data-sl-accent') || 'blue';
    var sessions = Array.isArray(state.sessions) ? state.sessions : [];
    var pendingCount = Array.isArray(state.stat) ? Number(state.stat[0]) || 0 : 0;
    var inviteCount = (state.invite && Array.isArray(state.invite.stat)) ? state.invite.stat[0] : (Array.isArray(state.stat) ? state.stat[2] : 0);

    return (
      '<div class="sl-stack-col">' +
        // 账户卡：头像、邮箱、套餐状态，余额 / 可用佣金 / 已邀请三格
        '<div class="ios-card sl-acc">' +
          '<div class="sl-acc-top">' +
            '<div class="sl-acc-av" aria-hidden="true">' + esc((info.email || 'S').charAt(0).toUpperCase()) + '</div>' +
            '<div style="flex:1;min-width:0">' +
              '<div class="sl-acc-mail">' + esc(info.email || '已登录用户') + '</div>' +
              '<div style="margin-top:4px">' + accountPlanPill() + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="sl-acc-stats sl-tabular">' +
            '<div><b>' + money(info.balance) + '</b><span>账户余额</span></div>' +
            '<button type="button" data-nav="invite"><b>' + money(info.commission_balance) + '</b><span>可用佣金</span></button>' +
            '<button type="button" data-nav="invite"><b>' + esc(inviteCount) + '</b><span>已邀请</span></button>' +
          '</div>' +
        '</div>' +

        '<div><div class="ios-section-title">常用</div><div class="ios-group">' +
          profileRow('data-nav="order"', 'var(--ios-accent)', ICONS.receipt, '我的订单', pendingCount ? '<span class="sl-row-val is-warn">' + pendingCount + ' 笔待支付</span>' : '') +
          profileRow('data-nav="activity"', '#ff2d55', ICONS.sparkle, '活动中心', activityList().some(function (a) { return activityStatus(a) === 'ongoing'; }) ? '<span class="sl-row-val">' + activityList().filter(function (a) { return activityStatus(a) === 'ongoing'; }).length + ' 个进行中</span>' : '') +
          profileRow('data-nav="invite"', 'var(--ios-green)', ICONS.gift, '邀请返佣与提现') +
          profileRow('id="sl-gift-btn"', 'var(--ios-orange)', ICONS.wallet, '礼品卡兑换') +
          profileRow('data-nav="traffic"', 'var(--ios-teal)', ICONS.chart, '本月流量明细') +
          profileRow('data-nav="knowledge"', 'var(--ios-indigo)', ICONS.book, '使用文档与教程') +
        '</div></div>' +

        // 通知
        '<div><div class="ios-section-title">通知</div><div class="ios-group">' +
          (telegramEnabled() ? profileRow('id="sl-tg-btn"', '#229ed9', ICONS.send, '绑定 Telegram', info.telegram_id ? '<span class="sl-row-val is-ok">已绑定</span>' : '<span class="sl-row-val"><i class="sl-dot-red" aria-hidden="true"></i>未绑定</span>') : '') +
          '<div class="ios-row">' +
            '<div class="ios-badge-icon" style="background:var(--ios-orange)">' + ICONS.bell + '</div>' +
            '<div style="flex:1"><div style="font-size:14.5px;font-weight:500">到期提醒</div><div class="sl-muted" style="font-size:12px">' + (info.telegram_id ? '邮件 + Telegram' : '邮件') + '</div></div>' +
            '<button type="button" data-pref="remind_expire" role="switch" aria-checked="' + !!info.remind_expire + '" aria-label="到期提醒" class="ios-switch ' + (info.remind_expire ? 'is-on' : '') + '"></button>' +
          '</div>' +
          '<div class="ios-row">' +
            '<div class="ios-badge-icon" style="background:var(--ios-orange)">' + ICONS.gauge + '</div>' +
            '<div style="flex:1"><div style="font-size:14.5px;font-weight:500">流量耗尽邮件提醒</div></div>' +
            '<button type="button" data-pref="remind_traffic" role="switch" aria-checked="' + !!info.remind_traffic + '" aria-label="流量耗尽邮件提醒" class="ios-switch ' + (info.remind_traffic ? 'is-on' : '') + '"></button>' +
          '</div>' +
        '</div></div>' +

        // Appearance Group
        '<div><div class="ios-section-title">外观</div><div class="ios-group">' +
          '<div class="ios-row" style="flex-wrap:wrap;row-gap:8px">' +
            '<div class="ios-badge-icon" style="background:#636366">' + (isDark ? ICONS.moon : ICONS.sun) + '</div>' +
            '<div style="flex:1;min-width:120px"><div style="font-size:14.5px;font-weight:500">外观</div><div class="sl-muted" style="font-size:12px">' + (themeMode() === 'auto' ? '跟随系统，当前为' + (isDark ? '深色' : '浅色') : '已固定为' + (isDark ? '深色' : '浅色')) + '</div></div>' +
            '<div class="ios-seg" role="radiogroup" aria-label="外观模式">' +
              [['auto', '跟随系统'], ['light', '浅色'], ['dark', '深色']].map(function (m) {
                var on = themeMode() === m[0];
                return '<button type="button" role="radio" aria-checked="' + on + '" data-theme-mode="' + m[0] + '" class="' + (on ? 'is-active' : '') + '">' + m[1] + '</button>';
              }).join('') +
            '</div>' +
          '</div>' +
          '<div class="ios-row">' +
            '<div class="ios-badge-icon" style="background:var(--ios-purple)">' + ICONS.palette + '</div>' +
            '<div style="flex:1;font-size:14.5px;font-weight:500">主题强调色</div>' +
            '<div class="sl-accent-dots" style="display:flex;gap:8px">' +
              ['blue', 'indigo', 'teal', 'purple'].map(function (c) {
                var colorMap = { blue: '#007aff', indigo: '#5856d6', teal: '#0099b8', purple: '#af52de' };
                var nameMap = { blue: '蓝色', indigo: '靛蓝', teal: '青色', purple: '紫色' };
                return '<button type="button" data-pick-accent="' + c + '" aria-label="强调色：' + nameMap[c] + '" aria-pressed="' + (accent === c) + '" style="width:22px;height:22px;border-radius:50%;border:2px solid ' + (accent === c ? 'var(--ios-text)' : 'transparent') + ';background:' + colorMap[c] + ';cursor:pointer"></button>';
              }).join('') +
            '</div>' +
          '</div>' +
        '</div></div>' +

        // Security Group
        '<div><div class="ios-section-title">安全与账号</div><div class="ios-group">' +
          '<div class="ios-row ios-row-clickable" id="sl-pwd-btn"><div class="ios-badge-icon" style="background:var(--ios-indigo)">' + ICONS.key + '</div><span style="flex:1;font-size:14.5px;font-weight:500">修改登录密码</span><span class="sl-faint">›</span></div>' +
          '<div class="ios-row ios-row-clickable" id="sl-reset-sub"><div class="ios-badge-icon" style="background:var(--ios-red)">' + ICONS.refresh + '</div><div style="flex:1"><div style="font-size:14.5px;font-weight:500">重置订阅链接与 UUID</div><div class="sl-muted" style="font-size:12px">订阅链接泄露时使用</div></div><span class="sl-faint">›</span></div>' +
          '<div class="ios-row ios-row-clickable" id="sl-logout-btn"><div class="ios-badge-icon" style="background:#8e8e93">' + ICONS.logout + '</div><span style="flex:1;font-size:14.5px;font-weight:600;color:var(--ios-red)">退出登录</span></div>' +
        '</div></div>' +

        (sessions.length ? '<div><div class="ios-section-title">当前活跃会话 (' + sessions.length + ')</div><div class="ios-group">' +
          sortedSessions(sessions).slice(0, 10).map(function (sess, i) {
            // 列表按最近使用倒序，第一条就是本次请求用的会话（Sanctum 每次请求都会更新 last_used_at）
            var isCurrent = i === 0;
            return '<div class="ios-row no-inset"><div style="flex:1;min-width:0">' +
                '<div style="font-size:13.5px;font-weight:600">登录设备 #' + esc(sess.id) + (isCurrent ? ' <span class="ios-pill ios-pill-green" style="font-size:10.5px">本机</span>' : '') + '</div>' +
                '<div class="sl-muted" style="font-size:11.5px">登录于 ' + esc(fmtDate(sess.created_at, true)) + ' · 最近使用 ' + esc(fmtDate(sess.last_used_at || sess.created_at, true)) + '</div>' +
              '</div>' +
              (isCurrent ? '' : '<button type="button" class="ios-btn ios-btn-danger ios-btn-sm" data-kick-session="' + esc(sess.id) + '">下线</button>') +
            '</div>';
          }).join('') +
        '</div>' +
        '<div class="sl-muted" style="font-size:11.5px;padding:6px 16px 0">发现陌生设备时可以将它下线，并及时修改密码</div>' +
        '</div>' : '') +
      '</div>'
    );
  }

  /* -------------------- 活动（首页「限时活动」票券、活动中心、活动详情） -------------------- */
  // 配色键与后台 admin-ui/src/pages/content/activityShared.tsx 的 ACTIVITY_COLORS 一致
  var ACTIVITY_COLORS = {
    sunset: ['linear-gradient(135deg,#ff6a3d 0%,#ff3d77 55%,#c03bff 100%)', '#ff3d77'],
    ocean: ['linear-gradient(135deg,#2a6bff 0%,#4f46e5 55%,#8b5cf6 100%)', '#4f46e5'],
    mint: ['linear-gradient(135deg,#00b894 0%,#00a3c4 60%,#3f7bff 100%)', '#00a3c4'],
    amber: ['linear-gradient(135deg,#f7b733 0%,#fc6767 100%)', '#f08a3c'],
    violet: ['linear-gradient(160deg,#5b2cff 0%,#b12cff 55%,#ff4d8d 100%)', '#8b2cff'],
    rose: ['linear-gradient(135deg,#ff758c 0%,#ff7eb3 100%)', '#f0507a'],
    slate: ['linear-gradient(135deg,#64748b 0%,#334155 100%)', '#475569']
  };
  var ACTIVITY_TYPES = { coupon: '优惠', invite: '邀请', giftcard: '礼品卡', node: '新节点', general: '活动' };
  var ACTIVITY_POPUP_KEY = 'SL_ACTIVITY_POPUP';

  function activityColor(a) { return ACTIVITY_COLORS[a && a.color] || ACTIVITY_COLORS.sunset; }

  // 状态以本地时间实时计算（接口给的是加载那一刻的状态，页面开久了会过时）
  function activityStatus(a) {
    var now = Date.now() / 1000;
    if (Number(a.start_at) > now) return 'upcoming';
    if (a.end_at && Number(a.end_at) <= now) return 'ended';
    return 'ongoing';
  }

  function activityLeftText(a) {
    var st = activityStatus(a);
    if (st === 'upcoming') {
      var d = new Date(Number(a.start_at) * 1000);
      return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日开始';
    }
    if (st === 'ended') return '已结束';
    if (!a.end_at) return '长期有效';
    var s = Math.max(0, Number(a.end_at) - Date.now() / 1000);
    var days = Math.floor(s / 86400);
    var hours = Math.floor((s % 86400) / 3600);
    if (days >= 3) return '剩 ' + days + ' 天';
    if (days >= 1) return '剩 ' + days + ' 天 ' + hours + ' 时';
    if (hours >= 1) return '剩 ' + hours + ' 小时';
    return '剩 ' + Math.max(1, Math.floor(s / 60)) + ' 分钟';
  }

  function activityList() { return Array.isArray(state.activities) ? state.activities : []; }
  function findActivity(id) { return activityList().find(function (a) { return String(a.id) === String(id); }) || null; }

  function activityHasCta(a) { return activityStatus(a) === 'ongoing' && a.action_type && a.action_type !== 'none' && !!a.action_text; }

  function activityTicketHtml(a, opts) {
    opts = opts || {};
    var c = activityColor(a);
    var st = activityStatus(a);
    return (
      '<button type="button" class="sl-act-ticket' + (st === 'ended' ? ' is-ended' : '') + (opts.wide ? ' is-wide' : '') + '" data-action="open-activity" data-activity-id="' + esc(a.id) + '">' +
        '<span class="sl-act-stub" style="background:' + c[0] + '"><b>' + esc(a.badge_value || '惠') + '</b>' + (a.badge_unit ? '<span>' + esc(a.badge_unit) + '</span>' : '') + '</span>' +
        '<span class="sl-act-main">' +
          '<span class="sl-act-info">' +
            '<span class="sl-act-type" style="color:' + c[1] + ';background:' + c[1] + '1f">' + esc(ACTIVITY_TYPES[a.type] || '活动') + '</span>' +
            '<span class="sl-act-title">' + esc(a.title) + '</span>' +
            (opts.sub && a.subtitle ? '<span class="sl-act-sub">' + esc(a.subtitle) + '</span>' : '') +
          '</span>' +
          '<span class="sl-act-row">' +
            '<span class="sl-act-left is-' + st + '">' + ICONS.clock + esc(activityLeftText(a)) + '</span>' +
            (activityHasCta(a) ? '<span class="sl-act-btn" style="background:' + c[1] + '">' + esc(a.action_text) + '</span>' : '') +
          '</span>' +
        '</span>' +
      '</button>'
    );
  }

  // 首页「限时活动」：进行中且勾了「首页展示」的活动，一排横滑票券；没有就整块不显示
  function renderHomeActivities() {
    var list = activityList().filter(function (a) { return a.home && activityStatus(a) === 'ongoing'; }).slice(0, 8);
    var checkinRow = renderHomeCheckin();
    var lotteryTicket = lotteryVisible() && state.lottery.running ? lotteryTicketHtml({}) : '';
    if (!list.length && !checkinRow && !lotteryTicket) return '';
    var cnt = list.length + (lotteryTicket ? 1 : 0);
    var total = activityList().filter(function (a) { return activityStatus(a) !== 'ended'; }).length;
    return (
      '<section class="sl-act-home" aria-label="限时活动">' +
        '<div class="sl-act-sec"><b>' + (cnt ? '限时活动' : '每日签到') + '</b><button type="button" data-nav="activity">活动中心' + (total > list.length ? ' ' + total : '') + ' ›</button></div>' +
        checkinRow +
        (cnt ?
          '<div class="sl-act-scroll' + (cnt === 1 ? ' is-single' : '') + '">' +
            (lotteryTicket ? lotteryTicketHtml({ wide: cnt === 1 }) : '') +
            list.map(function (a) { return activityTicketHtml(a, { wide: cnt === 1 }); }).join('') +
          '</div>' : '') +
      '</section>'
    );
  }

  /* ---- 幸运抽奖 ---- */
  function lotteryVisible() {
    var l = state.lottery;
    if (!l || !l.enable || !(l.prizes || []).length) return false;
    var now = Date.now() / 1000;
    return !(l.end_at && l.end_at <= now);
  }

  function lotteryTimeText(l) {
    var now = Date.now() / 1000;
    if (l.start_at && l.start_at > now) return activityLeftText({ start_at: l.start_at, end_at: l.end_at });
    if (!l.end_at) return '长期有效';
    var d = new Date(l.end_at * 1000);
    return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ' 结束';
  }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function lotteryTicketHtml(opts) {
    var l = state.lottery;
    var c = ACTIVITY_COLORS.violet;
    var left = l.chance ? l.chance.left : 0;
    var upcoming = l.start_at && l.start_at > Date.now() / 1000;
    var sub = (l.free_per_day ? '每天 ' + l.free_per_day + ' 次免费' : '签到、下单可得抽奖机会') + '，' + lotteryTopPrize(l);
    return (
      '<button type="button" class="sl-act-ticket' + (opts.wide ? ' is-wide' : '') + '" data-nav="lottery">' +
        '<span class="sl-act-stub" style="background:' + c[0] + '"><b>×' + esc(upcoming ? 0 : left) + '</b><span>次机会</span></span>' +
        '<span class="sl-act-main">' +
          '<span class="sl-act-info">' +
            '<span class="sl-act-type" style="color:' + c[1] + ';background:' + c[1] + '1f">抽奖</span>' +
            '<span class="sl-act-title">' + esc(l.title || '幸运抽奖') + '</span>' +
            (opts.sub ? '<span class="sl-act-sub">' + esc(sub) + '</span>' : '') +
          '</span>' +
          '<span class="sl-act-row">' +
            '<span class="sl-act-left is-' + (upcoming ? 'upcoming' : 'ongoing') + '">' + ICONS.clock + esc(l.end_at || upcoming ? activityLeftText({ start_at: l.start_at || 0, end_at: l.end_at }) : '长期有效') + '</span>' +
            (upcoming ? '' : '<span class="sl-act-btn" style="background:' + c[1] + '">去抽奖</span>') +
          '</span>' +
        '</span>' +
      '</button>'
    );
  }

  // 抽奖格子的线性图标（流量、会员时长、优惠券、余额、谢谢参与）
  var LOTTERY_ICONS = {
    traffic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4v14M3.5 14.5 7 18l3.5-3.5M17 20V6M13.5 9.5 17 6l3.5 3.5"/></svg>',
    days: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/></svg>',
    coupon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14 6v12" stroke-dasharray="2 2"/></svg>',
    balance: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M16 15h2"/></svg>',
    none: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.5c1 1.2 2.1 1.8 3.5 1.8s2.5-.6 3.5-1.8M9 9.5h.01M15 9.5h.01"/></svg>'
  };
  var LOTTERY_LABELS = { traffic: '抵扣流量', days: '会员时长', coupon: '优惠券', balance: '余额' };

  // 格子主文字：「10 GB」「7 天」「8 折」「¥5」
  function lotteryValueText(p) {
    var big = lotteryPrizeBig(p);
    return big[0] + (big[1] ? ' ' + big[1] : '');
  }

  function lotteryPrizeBig(p) {
    if (!p) return ['谢谢', '', '参与'];
    var v = Number(p.value) || 0;
    if (p.type === 'traffic') return v >= 1024 ? [String(Math.round(v / 102.4) / 10), 'GB', '抵扣流量'] : [String(v), 'MB', '抵扣流量'];
    if (p.type === 'days') return [String(v), '天', '会员'];
    if (p.type === 'balance') return ['¥' + (Math.round(v) / 100), '', '余额'];
    if (p.type === 'coupon') {
      if (Number(p.coupon_type) === 1) return ['¥' + (Math.round(v) / 100), '', '优惠券'];
      var z = (100 - v) / 10;
      return [String(z).replace(/\.0$/, ''), '折', '优惠券'];
    }
    return [p.name, '', ''];
  }

  function lotteryTopPrize(l) {
    var ps = (l.prizes || []).filter(function (p) { return !p.sold_out; }).sort(function (a, b) {
      var rank = { days: 3, traffic: 2, coupon: 1, balance: 0 };
      return (rank[b.type] || 0) - (rank[a.type] || 0) || b.value - a.value;
    });
    if (!ps.length) return '好礼等你拿';
    var big = lotteryPrizeBig(ps[0]);
    return '最高 ' + big[0] + big[1] + big[2];
  }

  // 稀有度（后端按中奖概率自动分档）
  var LOTTERY_RARITY = { common: '普通', rare: '稀有', epic: '史诗', legendary: '传说' };
  function lotteryPrizeById(id) {
    if (!id) return null;
    return (state.lottery && state.lottery.prizes || []).find(function (x) { return x.id === id; }) || null;
  }
  function lotteryRarity(p) { return p && LOTTERY_RARITY[p.rarity] ? p.rarity : ''; }
  function lotteryTagHtml(p) {
    var r = lotteryRarity(p);
    return r ? '<em class="sl-lt-tag r-' + r + '">' + LOTTERY_RARITY[r] + '</em>' : '';
  }

  // 两种玩法：翻牌 / 九宫格，共用次数和奖池；记住用户上次选的
  var LOTTERY_MODE_KEY = 'SL_LOTTERY_MODE';
  function lotteryMode() {
    try { return localStorage.getItem(LOTTERY_MODE_KEY) === 'grid' ? 'grid' : 'flip'; } catch (e) { return 'flip'; }
  }
  // 本次进入抽奖页后的揭晓状态（重新渲染时保持翻开的牌 / 中奖格子和结果卡片）
  var lotteryFx = { phase: 'idle', rec: null, traffic: null, others: null, picked: -1, win: -1 };
  function resetLotteryFx() { lotteryFx = { phase: 'idle', rec: null, traffic: null, others: null, picked: -1, win: -1 }; }
  var lotteryBusy = false;
  function lotteryReduce() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function lotteryVibrate(rarity) {
    if (!navigator.vibrate) return;
    var pat = { legendary: [20, 50, 30, 50, 40], epic: [18, 40, 28], rare: [16, 40, 16], common: [14] }[rarity] || [10];
    try { navigator.vibrate(pat); } catch (e) { /* 不支持就算了 */ }
  }

  // 8 格奖品：后台配的奖品按顺序排，不足 8 个用「谢谢参与」补齐
  function lotteryCells(l) {
    var cells = (l.prizes || []).slice(0, 8);
    var i = 0;
    while (cells.length < 8) cells.splice(Math.min(cells.length, 1 + i++ * 3), 0, null);
    return cells;
  }
  // 九宫格外圈顺时针对应的格子位置（中间 4 是按钮）
  var LOTTERY_RING = [0, 1, 2, 5, 8, 7, 6, 3];

  function lotteryCanDraw(l) { return !l.reason && l.chance && l.chance.left > 0; }

  function renderLottery() {
    var l = state.lottery;
    if (!l || !l.enable) {
      return '<div class="ios-card ios-card-pad sl-act-empty"><div class="sl-act-empty-icon" aria-hidden="true">' + ICONS.gift + '</div>' +
        '<div style="font-weight:600">抽奖活动暂未开启</div><div class="sl-muted" style="font-size:13px;margin-top:4px">去活动中心看看其他活动吧。</div>' +
        '<button type="button" class="ios-btn ios-btn-primary ios-btn-sm" style="margin-top:14px" data-nav="activity">活动中心</button></div>';
    }
    var mode = lotteryMode();
    var left = l.chance ? l.chance.left : 0;
    var canDraw = lotteryCanDraw(l);
    var pill = l.reason ? l.reason : (left > 0 ? '剩余 ' + left + ' 次机会' : '今天的机会用完了，明天再来');
    var src = l.sources || {};
    var tasks = [];
    if (src.checkin > 0) tasks.push(['每日签到', src.checkin, 'activity']);
    if (src.order > 0) tasks.push(['下单任意套餐', src.order, 'plan']);
    if (src.invite > 0) tasks.push(['邀请好友首单', src.invite, 'invite']);
    var records = (l.records || []);
    var recHtml = records.length ? records.map(function (r) {
      var code = r.type === 'coupon' && r.detail ? r.detail.replace(/^优惠码\s*/, '') : '';
      return '<div class="sl-lt-rec' + (r.type === 'none' ? ' is-none' : '') + '">' +
        '<div class="sl-lt-rec-main"><b>' + esc(r.name) + lotteryTagHtml(lotteryPrizeById(r.prize_id)) + '</b>' + (r.detail ? '<span>' + esc(r.detail) + '</span>' : '') + '</div>' +
        (code ? '<button type="button" class="ios-btn ios-btn-sm sl-act-copy" data-action="lottery-copy" data-code="' + esc(code) + '">' + ICONS.copy + '复制</button>' : '<time>' + esc(formatRelTime(r.created_at)) + '</time>') +
      '</div>';
    }).join('') : '<div class="sl-lt-empty">还没有抽过，试试手气吧</div>';
    return (
      '<div class="sl-stack-col sl-lt-stage">' +
        '<section class="sl-lt-hero is-' + mode + '" aria-label="' + esc(l.title) + '">' +
          '<div class="sl-lt-top">' +
            '<div><h2 class="sl-lt-title">' + esc(l.title) + '</h2>' +
            '<div class="sl-lt-sub">' + (l.free_per_day ? '每天免费 ' + esc(l.free_per_day) + ' 次 · ' : '') + esc(lotteryTimeText(l)) + '</div>' +
            '<div class="sl-lt-status' + (canDraw ? '' : ' is-off') + '">' + esc(pill) + '</div></div>' +
          '</div>' +
          '<div class="sl-lt-seg" role="tablist" aria-label="抽奖玩法">' +
            '<button type="button" role="tab" data-lt-mode="flip" aria-selected="' + (mode === 'flip') + '">翻牌</button>' +
            '<button type="button" role="tab" data-lt-mode="grid" aria-selected="' + (mode === 'grid') + '">九宫格</button>' +
          '</div>' +
          renderLotteryTicker(l) +
          (mode === 'flip' ? renderLotteryDeck(l) : renderLotteryGrid(l)) +
          (lotteryFx.phase === 'revealed' && lotteryFx.rec ? lotteryResultHtml(lotteryFx.rec, lotteryFx.traffic) : '') +
          (mode === 'flip' ? renderLotteryFlipBtn(l) : '') +
        '</section>' +
        renderLotteryPool(l) +
        (tasks.length ? '<div><div class="sl-lt-sec">获得更多机会</div><div class="sl-lt-list">' + tasks.map(function (t) {
          return '<button type="button" class="sl-lt-task" data-nav="' + t[2] + '"><span>' + esc(t[0]) + '</span><b>+' + esc(t[1]) + ' 次</b><i aria-hidden="true">›</i></button>';
        }).join('') + '</div></div>' : '') +
        renderLotteryRules(l) +
        '<div><div class="sl-lt-sec">我的抽奖记录<small>最近 10 次</small></div><section class="sl-lt-list sl-lt-records">' + recHtml + '</section></div>' +
      '</div>'
    );
  }

  // 最近中奖播报（邮箱已在后端打码），一条一条往上滚
  function renderLotteryTicker(l) {
    var wins = l.recent_wins || [];
    if (!wins.length) return '';
    return '<div class="sl-lt-ticker" aria-label="最近中奖"><span class="sl-lt-ticker-dot" aria-hidden="true"></span>' +
      '<div class="sl-lt-ticker-win"><div class="sl-lt-ticker-list" id="sl-lt-ticker">' + wins.map(function (w) {
        return '<div>' + esc(w.user) + ' 抽中 <b>' + esc(w.name) + '</b><time>' + esc(formatRelTime(w.created_at)) + '</time></div>';
      }).join('') + '</div></div></div>';
  }
  var lotteryTickerTimer = null;
  function bindLotteryTicker() {
    if (lotteryTickerTimer) { clearInterval(lotteryTickerTimer); lotteryTickerTimer = null; }
    var list = document.getElementById('sl-lt-ticker');
    if (!list || list.children.length < 2 || lotteryReduce()) return;
    var i = 0;
    lotteryTickerTimer = setInterval(function () {
      var el = document.getElementById('sl-lt-ticker');
      if (!el || el !== list) { clearInterval(lotteryTickerTimer); lotteryTickerTimer = null; return; }
      i = (i + 1) % el.children.length;
      el.style.transform = 'translateY(' + (-i * 100 / el.children.length) + '%)';
    }, 3200);
  }

  // 奖池：按稀有度从高到低列出，翻牌模式看不到格子，靠这里知道能抽到什么
  function renderLotteryPool(l) {
    var order = { legendary: 0, epic: 1, rare: 2, common: 3 };
    var ps = (l.prizes || []).slice().sort(function (a, b) { return (order[a.rarity] || 0) - (order[b.rarity] || 0); });
    if (!ps.length) return '';
    return '<div><div class="sl-lt-sec">奖池<small>稀有度按中奖概率划分</small></div><div class="sl-lt-pool">' + ps.map(function (p) {
      var r = lotteryRarity(p);
      return '<div class="sl-lt-pz r-' + (r || 'common') + (p.sold_out ? ' is-out' : '') + '" title="' + esc(p.name) + '">' +
        '<i aria-hidden="true">' + (LOTTERY_ICONS[p.type] || LOTTERY_ICONS.none) + '</i>' +
        '<b>' + esc(lotteryValueText(p)) + '</b>' +
        '<span>' + (p.sold_out ? '已抽完' : esc(LOTTERY_LABELS[p.type] || '')) + '</span>' + lotteryTagHtml(p) +
      '</div>';
    }).join('') + '</div></div>';
  }

  // 牌面（翻开后那一面）
  function lotteryFaceHtml(p) {
    var ty = p ? p.type : 'none';
    return '<i aria-hidden="true">' + (LOTTERY_ICONS[ty] || LOTTERY_ICONS.none) + '</i>' +
      (p ? '<b>' + esc(lotteryValueText(p)) + '</b><span>' + esc(LOTTERY_LABELS[ty] || '') + '</span>' + lotteryTagHtml(p) : '<b>谢谢参与</b>');
  }

  /* ---- 翻牌 ---- */
  function renderLotteryDeck(l) {
    var revealed = lotteryFx.phase === 'revealed' && lotteryFx.rec;
    var faces = [null, null, null];
    if (revealed) {
      var o = (lotteryFx.others || []).slice();
      for (var k = 0; k < 3; k++) faces[k] = k === lotteryFx.picked ? lotteryPrizeById(lotteryFx.rec.prize_id) : (o.shift() || null);
    }
    var cards = '';
    for (var i = 0; i < 3; i++) {
      var cls = 'sl-fc';
      if (revealed) {
        cls += ' is-flipped' + (i === lotteryFx.picked ? ' is-win r-' + (lotteryRarity(faces[i]) || 'none') : ' is-dim');
      }
      cards += '<button type="button" class="' + cls + '" data-card="' + i + '" aria-label="第 ' + (i + 1) + ' 张牌"' + (revealed ? ' disabled' : '') + '>' +
        '<span class="sl-fc-in">' +
          '<span class="sl-fc-back" aria-hidden="true"><span class="sl-fc-mark">?</span></span>' +
          '<span class="sl-fc-front">' + (revealed ? lotteryFaceHtml(faces[i]) : '') + '</span>' +
        '</span></button>';
    }
    var hint = revealed ? '其余两张也给你翻开看看' : (lotteryCanDraw(l) ? '洗牌后选一张翻开' : '');
    return '<div class="sl-fc-deck' + (revealed ? ' is-revealed' : '') + (lotteryCanDraw(l) || revealed ? '' : ' is-off') + '" id="sl-fc-deck">' + cards + '</div>' +
      '<div class="sl-fc-hint" id="sl-fc-hint">' + esc(hint) + '</div>';
  }
  function renderLotteryFlipBtn(l) {
    var left = l.chance ? l.chance.left : 0;
    var can = lotteryCanDraw(l);
    var text = l.reason ? l.reason : !can ? '今天的机会用完了' : lotteryFx.phase === 'revealed' ? '再翻一次（剩 ' + left + ' 次）' : '洗牌开抽（剩 ' + left + ' 次）';
    return '<button type="button" class="sl-lt-btn' + (can ? '' : ' is-off') + '" data-action="lottery-shuffle"' + (can ? '' : ' aria-disabled="true"') + '>' + esc(text) + '</button>';
  }

  function lotteryDrawGuard() {
    var l = state.lottery;
    if (lotteryBusy || !l) return false;
    if (l.reason) { toast(l.reason, true); return false; }
    if (!l.chance || l.chance.left <= 0) { toast('今天的抽奖机会用完了，签到或下单可以获得更多机会', true); return false; }
    return true;
  }

  // 第一拍：洗牌。牌收拢到中间再摊开，然后等用户选
  function doLotteryShuffle() {
    if (!lotteryDrawGuard()) return;
    if (lotteryFx.phase === 'revealed') { resetLotteryFx(); render(); }
    var deck = document.getElementById('sl-fc-deck');
    if (!deck) return;
    lotteryBusy = true;
    var btn = document.querySelector('[data-action="lottery-shuffle"]');
    if (btn) { btn.classList.add('is-busy'); btn.textContent = '洗牌中…'; }
    var done = function () {
      lotteryBusy = false;
      lotteryFx.phase = 'pick';
      deck.classList.remove('is-shuffling');
      deck.classList.add('is-pick');
      var hint = document.getElementById('sl-fc-hint');
      if (hint) hint.textContent = '凭感觉，选一张';
      if (btn) { btn.classList.remove('is-busy'); btn.classList.add('is-off'); btn.textContent = '选一张牌翻开'; }
    };
    if (lotteryReduce()) { done(); return; }
    deck.classList.remove('is-pick');
    void deck.offsetWidth;
    deck.classList.add('is-shuffling');
    setTimeout(done, 900);
  }

  // 第二拍：选中的牌抬起、轻晃等结果；第三拍：翻开，稀有度亮边，再翻开另外两张
  function doLotteryPick(idx) {
    if (lotteryFx.phase !== 'pick') { doLotteryShuffle(); return; }
    if (!lotteryDrawGuard()) return;
    var deck = document.getElementById('sl-fc-deck');
    if (!deck) return;
    lotteryBusy = true;
    var cards = deck.querySelectorAll('.sl-fc');
    var reduce = lotteryReduce();
    deck.classList.remove('is-pick');
    deck.classList.add('is-drawing');
    cards.forEach(function (c, i) { c.classList.add(i === idx ? 'is-picked' : 'is-dim'); c.disabled = true; });
    var hint = document.getElementById('sl-fc-hint');
    if (hint) hint.textContent = '揭晓中…';
    var btn = document.querySelector('[data-action="lottery-shuffle"]');
    if (btn) btn.textContent = '揭晓中…';
    var started = Date.now();
    api('user/lottery/draw', { method: 'POST', body: {} }).then(function (r) {
      var res = r.data || {};
      var wait = reduce ? 0 : Math.max(0, 700 - (Date.now() - started));
      setTimeout(function () { revealCards(res); }, wait);
    }).catch(function (e) {
      lotteryBusy = false;
      resetLotteryFx();
      toast((e && e.message) || '抽奖失败，请稍后再试', true);
      api('user/lottery/status').then(function (r) { state.lottery = r.data || null; render(); }).catch(function () { render(); });
    });
    function revealCards(res) {
      var rec = res.record || {};
      var won = lotteryPrizeById(rec.prize_id) || (res.status && (res.status.prizes || []).find(function (x) { return x.id === rec.prize_id; })) || null;
      var others = (res.others || [null, null]).slice();
      var rarity = lotteryRarity(won) || 'none';
      var faces = [];
      cards.forEach(function (c, i) {
        faces[i] = i === idx ? won : (others.shift() || null);
        c.querySelector('.sl-fc-front').innerHTML = lotteryFaceHtml(faces[i]);
      });
      var finish = function () {
        lotteryBusy = false;
        lotteryFx = { phase: 'revealed', rec: rec, traffic: res.traffic || null, others: res.others || [], picked: idx, win: -1 };
        state.lottery = res.status || state.lottery;
        render();
        scrollLotteryResult();
        if (rec.type === 'traffic' || rec.type === 'days' || rec.type === 'balance') loadDashboardData(true).catch(function () {});
      };
      var picked = cards[idx];
      picked.classList.remove('is-picked');
      picked.classList.add('is-flipped', 'is-win', 'r-' + rarity);
      lotteryVibrate(rarity);
      if (reduce) { finish(); return; }
      setTimeout(function () {
        cards.forEach(function (c, i) { if (i !== idx) c.classList.add('is-flipped'); });
      }, 900);
      setTimeout(finish, 1700);
    }
  }

  /* ---- 九宫格 ---- */
  // 中间按钮的星芒图标（一大一小两颗四角星）
  var LOTTERY_GO_ICON = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M10 3.5c.4 3.6 2.4 5.6 6 6-3.6.4-5.6 2.4-6 6-.4-3.6-2.4-5.6-6-6 3.6-.4 5.6-2.4 6-6z"/><path d="M18 13.5c.2 1.8 1.2 2.8 3 3-1.8.2-2.8 1.2-3 3-.2-1.8-1.2-2.8-3-3 1.8-.2 2.8-1.2 3-3z" opacity=".7"/></svg>';
  function renderLotteryGrid(l) {
    var cells = lotteryCells(l);
    var byPos = {};
    LOTTERY_RING.forEach(function (pos, idx) { byPos[pos] = idx; });
    var left = l.chance ? l.chance.left : 0;
    var canDraw = lotteryCanDraw(l);
    var revealed = lotteryFx.phase === 'revealed' && lotteryFx.win >= 0;
    var grid = '';
    for (var pos = 0; pos < 9; pos++) {
      if (pos === 4) {
        var btnSub = l.reason ? (l.reason.length > 8 ? '暂不可抽' : l.reason) : (left > 0 ? '剩余 ' + left + ' 次' : '明天再来');
        grid += '<button type="button" class="sl-lt-go' + (canDraw ? '' : ' is-off') + '" data-action="lottery-draw"' + (canDraw ? '' : ' aria-disabled="true"') + '><i class="sl-lt-go-ic" aria-hidden="true">' + LOTTERY_GO_ICON + '</i><b>' + (revealed && canDraw ? '再抽' : '抽奖') + '</b><span>' + esc(btnSub) + '</span></button>';
        continue;
      }
      var ri = byPos[pos];
      var p = cells[ri];
      var ty = p ? p.type : 'none';
      var r = lotteryRarity(p);
      var win = revealed && ri === lotteryFx.win;
      grid += '<div class="sl-lt-cell is-' + ty + (r ? ' r-' + r : '') + (p && p.sold_out ? ' is-out' : '') + (win ? ' is-win' : revealed ? ' is-dim' : '') + '" data-ring="' + ri + '"' + (p ? ' title="' + esc(p.name) + '"' : '') + '>' +
        '<i aria-hidden="true">' + (LOTTERY_ICONS[ty] || LOTTERY_ICONS.none) + '</i>' +
        (p ? '<b>' + esc(lotteryValueText(p)) + '</b><span>' + (p.sold_out ? '已抽完' : (r ? '<em>' + LOTTERY_RARITY[r] + '</em> · ' : '') + esc(LOTTERY_LABELS[ty] || '')) + '</span>' : '<b>谢谢参与</b>') +
      '</div>';
    }
    return '<div class="sl-lt-grid" id="sl-lt-grid">' + grid + '</div>';
  }

  function doLotteryDraw() {
    if (!lotteryDrawGuard()) return;
    if (lotteryFx.phase === 'revealed') { resetLotteryFx(); render(); }
    var gridEl = document.getElementById('sl-lt-grid');
    if (!gridEl) return;
    lotteryBusy = true;
    var cellsEl = {};
    gridEl.querySelectorAll('[data-ring]').forEach(function (el) { cellsEl[el.getAttribute('data-ring')] = el; });
    var go = gridEl.querySelector('.sl-lt-go');
    if (go) {
      go.classList.add('is-spinning');
      var goLabel = go.querySelector('b');
      if (goLabel) goLabel.textContent = '抽奖中';
    }
    gridEl.classList.add('is-spinning');
    var reduce = lotteryReduce();
    var idx = 0;
    var result = null;
    var failed = null;
    var steps = 0;
    var target = -1;
    var total = -1;
    // 亮当前格，前两格留一道渐隐的拖尾
    function light(i) {
      Object.keys(cellsEl).forEach(function (k) {
        var n = Number(k);
        var back = (i - n + 8) % 8;
        cellsEl[k].classList.toggle('is-lit', i >= 0 && back === 0);
        cellsEl[k].classList.toggle('is-trail1', i >= 0 && back === 1);
        cellsEl[k].classList.toggle('is-trail2', i >= 0 && back === 2);
      });
    }
    function finish() {
      if (go) go.classList.remove('is-spinning');
      gridEl.classList.remove('is-spinning');
      if (failed) {
        lotteryBusy = false;
        light(-1);
        toast((failed && failed.message) || '抽奖失败，请稍后再试', true);
        api('user/lottery/status').then(function (r) { state.lottery = r.data || null; render(); }).catch(function () {});
        return;
      }
      var rec = result.record || {};
      var rarity = lotteryRarity(lotteryPrizeById(rec.prize_id)) || 'none';
      // 停下：中奖格按稀有度亮边，其余变暗
      light(-1);
      Object.keys(cellsEl).forEach(function (k) {
        var on = Number(k) === target;
        cellsEl[k].classList.toggle('is-win', on);
        cellsEl[k].classList.toggle('is-dim', !on);
      });
      lotteryVibrate(rarity);
      setTimeout(function () {
        lotteryBusy = false;
        lotteryFx = { phase: 'revealed', rec: rec, traffic: result.traffic || null, others: null, picked: -1, win: target };
        state.lottery = result.status || state.lottery;
        render();
        scrollLotteryResult();
        if (rec.type === 'traffic' || rec.type === 'days' || rec.type === 'balance') loadDashboardData(true).catch(function () {});
      }, reduce ? 0 : 650);
    }
    function pickTarget(rec) {
      var cells = lotteryCells(state.lottery);
      var match = [];
      cells.forEach(function (p, i) {
        if (rec.prize_id ? (p && p.id === rec.prize_id) : !p) match.push(i);
      });
      if (!match.length && !rec.prize_id) cells.forEach(function (p, i) { if (p && p.sold_out) match.push(i); });
      return match.length ? match[Math.floor(Math.random() * match.length)] : 0;
    }
    function tick() {
      if (result && target < 0) {
        target = pickTarget(result.record);
        // 至少再转 2 圈后停在目标格
        total = steps + 16 + ((target - idx + 8) % 8);
      }
      if (failed) { finish(); return; }
      idx = (idx + 1) % 8;
      steps++;
      light(idx);
      if (total >= 0 && steps >= total) { finish(); return; }
      var remain = total >= 0 ? total - steps : 99;
      // 匀速转，最后 8 格逐格减速
      var delay = remain > 8 ? 65 : 65 + Math.pow(8 - remain, 2) * 9;
      setTimeout(tick, delay);
    }
    api('user/lottery/draw', { method: 'POST', body: {} }).then(function (r) {
      result = r.data || {};
      if (reduce) { target = pickTarget(result.record); finish(); }
    }).catch(function (e) {
      failed = e || {};
      if (reduce) finish();
    });
    if (!reduce) { light(0); setTimeout(tick, 65); }
  }

  /* ---- 结果卡片（两种玩法共用，嵌在页面里，不再弹窗） ---- */
  function lotteryResultHtml(rec, traffic) {
    var none = rec.type === 'none';
    var p = lotteryPrizeById(rec.prize_id);
    var r = lotteryRarity(p);
    var code = rec.type === 'coupon' && rec.detail ? rec.detail.replace(/^优惠码\s*/, '') : '';
    return '<div class="sl-lt-res' + (none ? ' is-none' : '') + (r ? ' r-' + r : '') + '" id="sl-lt-res" aria-live="polite">' +
      '<div class="sl-lt-res-name">' + (none ? '差一点点，下次好运' : '抽中 ' + esc(rec.name)) + lotteryTagHtml(p) + '</div>' +
      (rec.detail && !code ? '<div class="sl-lt-res-detail">' + esc(rec.detail) + '</div>' : '') +
      (none ? '<div class="sl-lt-res-detail">签到、下单都能拿到更多机会</div>' : '') +
      (rec.type === 'traffic' ? lotteryTrafficBox(traffic) : '') +
      (code ? '<div class="sl-act-code sl-lt-code"><div><small>你的专属优惠码，下单时填写</small><b>' + esc(code) + '</b></div>' +
        '<button type="button" class="ios-btn ios-btn-sm sl-act-copy" data-action="lottery-copy" data-code="' + esc(code) + '">' + ICONS.copy + '复制</button></div>' +
        '<button type="button" class="sl-act-cta sl-lt-cta" data-action="lottery-use-coupon" data-code="' + esc(code) + '">用这个码去下单</button>' : '') +
    '</div>';
  }
  function scrollLotteryResult() {
    var el = document.getElementById('sl-lt-res');
    if (!el || !el.getBoundingClientRect) return;
    var rect = el.getBoundingClientRect();
    if (rect.bottom > window.innerHeight - 16) {
      try { el.scrollIntoView({ block: 'nearest', behavior: lotteryReduce() ? 'auto' : 'smooth' }); } catch (e) { el.scrollIntoView(false); }
    }
  }

  // 抽奖页的交互绑定（render 之后调用）
  function bindLotteryPage() {
    bindLotteryTicker();
    document.querySelectorAll('[data-lt-mode]').forEach(function (el) {
      el.addEventListener('click', function () {
        var m = el.getAttribute('data-lt-mode');
        if (lotteryBusy || m === lotteryMode()) return;
        try { localStorage.setItem(LOTTERY_MODE_KEY, m); } catch (e) { /* 存不了就只本次生效 */ }
        resetLotteryFx();
        render();
      });
    });
    document.querySelectorAll('[data-action="lottery-draw"]').forEach(function (el) {
      el.addEventListener('click', function () { doLotteryDraw(); });
    });
    document.querySelectorAll('[data-action="lottery-shuffle"]').forEach(function (el) {
      el.addEventListener('click', function () { if (lotteryFx.phase !== 'pick') doLotteryShuffle(); });
    });
    document.querySelectorAll('#sl-fc-deck .sl-fc').forEach(function (el) {
      el.addEventListener('click', function () { doLotteryPick(Number(el.getAttribute('data-card'))); });
    });
    document.querySelectorAll('.sl-lt-stage [data-action="lottery-copy"]').forEach(function (el) {
      el.addEventListener('click', function () { copyText(el.getAttribute('data-code'), '优惠码已复制'); });
    });
    document.querySelectorAll('[data-action="lottery-use-coupon"]').forEach(function (el) {
      el.addEventListener('click', function () {
        state.checkoutCoupon = el.getAttribute('data-code');
        navigate('plan');
      });
    });
  }

  // 抽奖规则：按实际配置的奖品类型列出怎么发放，流量奖品必须讲清是抵扣已用
  function renderLotteryRules(l) {
    var types = {};
    (l.prizes || []).forEach(function (p) { types[p.type] = true; });
    var items = [];
    if (l.free_per_day) items.push('每天免费抽 ' + esc(l.free_per_day) + ' 次' + (l.daily_max ? '，每天最多抽 ' + esc(l.daily_max) + ' 次' : '') + '；免费次数当天有效。');
    items.push('翻牌和九宫格共用抽奖次数和奖池，中奖概率完全一样，结果都由服务器决定。');
    items.push('稀有度按中奖概率划分：概率 20% 及以上为普通，5% 及以上为稀有，1% 及以上为史诗，低于 1% 为传说。');
    if (types.traffic) items.push('<strong>流量奖品用来抵扣本期已用流量，不会增加套餐流量上限</strong>；已用不足时只抵扣到 0。');
    if (types.days) items.push('会员天数奖品直接延长当前套餐的到期时间。');
    if (types.balance) items.push('余额奖品直接到账，可用于购买或续费。');
    if (types.coupon) items.push('优惠券奖品会生成一个只能用 1 次的专属优惠码，见下方记录。');
    items.push('奖品库存抽完后会变成「谢谢参与」。翻牌时另外两张牌只用来展示奖池里还有什么。');
    return '<div><div class="sl-lt-sec">活动规则</div><ul class="sl-lt-rules">' +
      items.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul></div>';
  }

  function formatRelTime(ts) {
    var d = new Date(ts * 1000);
    var now = new Date();
    var diff = (now - d) / 1000;
    if (diff < 60) return '刚刚';
    if (diff < 3600) return Math.floor(diff / 60) + ' 分钟前';
    if (d.toDateString() === now.toDateString()) return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    return (d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function lotteryTrafficBox(t) {
    var html = '<div class="sl-ac-tipbox is-inline"><b>' + ICONS.alert + '这份流量怎么用</b>' +
      '<p>流量奖励会抵扣你本期<strong>已用流量</strong>，不会增加套餐流量上限，相当于把用掉的流量还给你。</p></div>';
    if (t && t.used_before_mb != null) {
      html += '<div class="sl-ac-flow3">' +
        '<div><span>已用流量</span><b>' + esc(checkinMbText(Math.round(t.used_before_mb), true)) + '</b></div>' +
        '<i aria-hidden="true">→</i>' +
        '<div><span>抵扣后</span><b class="is-good">' + esc(checkinMbText(Math.round(t.used_after_mb), true)) + '</b></div>' +
        (t.limit_mb ? '<div><span>套餐上限</span><b>' + esc(checkinMbText(Math.round(t.limit_mb), true)) + '</b><small>不变</small></div>' : '') +
      '</div>';
    }
    return html;
  }

  /* ---- 每日签到 ---- */
  function checkinMbText(mb, spaced) {
    mb = Number(mb) || 0;
    var sp = spaced ? ' ' : '';
    if (mb >= 1024) return (Math.round(mb / 102.4) / 10) + sp + 'G' + (spaced ? 'B' : '');
    return mb + sp + 'M' + (spaced ? 'B' : '');
  }

  // 首页：今天还能签到时显示一条，签完就收起
  function renderHomeCheckin() {
    var c = state.checkin;
    if (!c || !c.enable || !c.can_checkin) return '';
    return (
      '<div class="sl-ck-home">' +
        '<span class="sl-ck-home-icon" aria-hidden="true">' + ICONS.calendar + '<i class="sl-ck-dot"></i></span>' +
        '<span class="sl-ck-home-text"><b>今日签到可领 ' + esc(checkinMbText(c.today_reward_mb, true)) + '</b>' +
          '<span>抵扣已用流量 · ' + (c.streak > 0 ? '已连续 ' + esc(c.streak) + ' 天，别断哦' : '连续签到奖励递增') + '</span></span>' +
        '<button type="button" class="sl-ck-home-btn" data-action="do-checkin">签到</button>' +
      '</div>'
    );
  }

  function checkinNextHint(c) {
    var days = c.days || [];
    if (!days.length) return '';
    var max = days.reduce(function (m, d) { return d.mb > m.mb ? d : m; }, days[0]);
    if (c.streak > 0) return '已连续签到 <b>' + esc(c.streak) + '</b> 天，第 ' + esc(max.day) + ' 天领 ' + esc(checkinMbText(max.mb, true));
    return '连续签到奖励递增，第 ' + esc(max.day) + ' 天领 ' + esc(checkinMbText(max.mb, true));
  }

  var checkinBusy = false;
  function doCheckin(btn) {
    if (checkinBusy) return;
    checkinBusy = true;
    if (btn) { btn.disabled = true; btn.classList.add('is-loading'); }
    api('user/checkin', { method: 'POST', body: {} }).then(function (r) {
      var d = r.data || {};
      if (d.status) state.checkin = d.status;
      toast(d.message || '签到成功');
      if (navigator.vibrate) { try { navigator.vibrate(15); } catch (err) { /* 不支持就算了 */ } }
      render();
      // 已用流量变了，后台刷新首页数据
      loadDashboardData(true).then(function () { render(); }).catch(function () {});
    }).catch(function (e) {
      toast((e && e.message) || '签到失败，请稍后再试', true);
      api('user/checkin/status').then(function (r) { state.checkin = r.data || null; render(); }).catch(function () {});
      if (btn) { btn.disabled = false; btn.classList.remove('is-loading'); }
    }).finally(function () { checkinBusy = false; });
  }

  // 流量奖励（签到、抽奖）都是抵扣已用流量，不加流量上限：统一一句话，到处复用
  var TRAFFIC_REWARD_TIP = '流量奖励用来抵扣本期已用流量，不会增加套餐流量上限';

  function openTrafficRewardTip() {
    var c = state.checkin || {};
    var used = c.used_mb != null ? Number(c.used_mb) : null;
    openSheet('流量奖励怎么用', (
      '<div class="sl-ac-tipsheet">' +
        '<div class="sl-ac-tipbox"><b>' + ICONS.alert + '是「抵扣已用」，不是「加上限」</b>' +
          '<p>签到和抽奖得到的流量，会从你本期<strong>已用流量</strong>里扣掉，相当于把用掉的流量还给你；套餐的流量上限不变。</p></div>' +
        '<ul class="sl-ac-tiplist">' +
          '<li>例：已用 38.6 GB、上限 100 GB，领 1 GB 后已用变成 37.6 GB，上限还是 100 GB。</li>' +
          '<li>本期已用不足时，只抵扣到 0，多出的部分不保留。</li>' +
          '<li>下次流量重置时，已用流量本来就会清零。</li>' +
        '</ul>' +
        (used != null ? '<div class="sl-ac-tipnow">你本期已用 <b>' + esc(checkinMbText(Math.round(used), true)) + '</b></div>' : '') +
        '<button type="button" class="ios-btn ios-btn-gray sl-act-later" data-action="close-sheet">知道了</button>' +
      '</div>'
    ), function (root) {
      var ok = root.querySelector('[data-action="close-sheet"]');
      if (ok) ok.addEventListener('click', function () { closeSheet(); });
    });
  }

  /* ---- 活动中心：福利概览 + 每日福利 + 活动流 ---- */
  var ACTIVITY_REMIND_KEY = 'SL_ACTIVITY_REMIND';
  function remindList() {
    try { return (JSON.parse(localStorage.getItem(ACTIVITY_REMIND_KEY) || '[]') || []).map(String); } catch (e) { return []; }
  }
  function saveRemindList(list) {
    try { localStorage.setItem(ACTIVITY_REMIND_KEY, JSON.stringify(list.slice(-30))); } catch (e) {}
  }
  function toggleActivityRemind(id) {
    var list = remindList();
    var i = list.indexOf(String(id));
    if (i === -1) { list.push(String(id)); toast('活动开始后，打开首页时会提醒你'); }
    else { list.splice(i, 1); toast('已取消提醒'); }
    saveRemindList(list);
    render();
  }

  function mbBig(mb) {
    mb = Number(mb) || 0;
    if (mb >= 1024) return [String(Math.round(mb / 102.4) / 10), 'GB'];
    return [String(Math.round(mb * 10) / 10), 'MB'];
  }

  function renderActivityHero(ck, lt, ongoing) {
    var todo = 0;
    var stats = [];
    if (ck) {
      if (ck.can_checkin) todo++;
      var t = mbBig(ck.today_reward_mb);
      stats.push(ck.can_checkin ? [t[0], t[1], '今日签到可领'] : (ck.checked_today ? ['✓', '', '今日已签到'] : ['—', '', '暂不可签到']));
    }
    if (lt) {
      var left = lt.running && lt.chance ? lt.chance.left : 0;
      if (left > 0 && !lt.reason) todo++;
      stats.push([String(left), '次', '抽奖机会']);
    }
    if (ck) {
      var m = mbBig(ck.month_granted_mb);
      stats.push([m[0], m[1], '本月已抵扣流量']);
    }
    if (stats.length < 3) stats.push([String(ongoing), '个', '进行中活动']);
    var title = todo > 0 ? '今天还有 ' + todo + ' 份福利没领' : (ck || lt ? '今天的福利都领完了' : '限时活动');
    var sub = todo > 0 ? '签到领流量、抽奖赢好礼，限时优惠别错过' : (ck || lt ? '明天 0 点刷新，记得再来' : (ongoing ? '站内正在进行的优惠和活动都在这里' : '暂时没有进行中的活动'));
    return (
      '<section class="sl-ac-hero">' +
        '<div class="sl-ac-hero-t">' + esc(title) + '</div>' +
        '<div class="sl-ac-hero-s">' + esc(sub) + '</div>' +
        '<div class="sl-ac-stats">' + stats.slice(0, 3).map(function (s) {
          return '<div class="sl-ac-stat"><b>' + esc(s[0]) + (s[1] ? '<small>' + esc(s[1]) + '</small>' : '') + '</b><span>' + esc(s[2]) + '</span></div>';
        }).join('') + '</div>' +
      '</section>'
    );
  }

  // 每日福利：签到卡
  function renderCheckinTile(c) {
    var days = c.days || [];
    var max = days.length ? days.reduce(function (m, d) { return d.mb > m.mb ? d : m; }, days[0]) : null;
    var sub = c.streak > 0 ? '连续 ' + c.streak + ' 天' : '连续签到递增';
    if (max) sub += ' · 第 ' + max.day + ' 天 ' + checkinMbText(max.mb, true);
    var dots = days.map(function (d) {
      var cls = d.state === 'done' || d.state === 'done_today' ? 'is-done' : (d.state === 'today' ? 'is-today' : '');
      if (d === max && d.state === 'todo') cls = 'is-max';
      return '<span class="' + cls + '" title="第 ' + d.day + ' 天 ' + esc(checkinMbText(d.mb, true)) + '">' + (d.state === 'done' || d.state === 'done_today' ? '✓' : d.day) + '</span>';
    }).join('');
    var big;
    var btn;
    if (c.can_checkin) {
      big = '今天可领 <b>' + esc(mbBig(c.today_reward_mb)[0]) + '</b> ' + esc(mbBig(c.today_reward_mb)[1]);
      btn = '<button type="button" class="sl-ac-go is-orange" data-action="do-checkin">签到领取</button>';
    } else if (c.checked_today) {
      var idx = days.findIndex(function (d) { return d.state === 'done_today'; });
      var next = days.length ? days[(idx + 1) % days.length] : null;
      var g = c.today_granted_mb != null ? Number(c.today_granted_mb) : Number(c.today_reward_mb);
      big = '今天已抵扣 <b>' + esc(mbBig(g)[0]) + '</b> ' + esc(mbBig(g)[1]);
      btn = '<button type="button" class="sl-ac-go is-done" disabled>' + (next ? '明天可领 ' + esc(checkinMbText(next.mb, true)) : '今日已签到') + '</button>';
    } else if (c.reason === 'no_plan') {
      big = '<span class="sl-ac-dim">' + esc(c.reason_text || '开通订阅后即可签到') + '</span>';
      btn = '<button type="button" class="sl-ac-go is-soft" data-nav="plan">去开通 ›</button>';
    } else {
      big = '<span class="sl-ac-dim">' + esc(c.reason_text || '暂不可签到') + '</span>';
      btn = '<button type="button" class="sl-ac-go is-done" disabled>暂不可签到</button>';
    }
    var short = c.checked_today && c.today_granted_mb != null && c.today_granted_mb < c.today_reward_mb;
    return (
      '<section class="sl-ac-tile" aria-label="每日签到">' +
        '<div class="sl-ac-tile-h"><i style="background:linear-gradient(135deg,#ffb340,#ff6b35)">' + ICONS.calendar + '</i>每日签到</div>' +
        '<div class="sl-ac-tile-sub">' + esc(sub) + '</div>' +
        '<div class="sl-ac-dots" style="--n:' + days.length + '">' + dots + '</div>' +
        '<div class="sl-ac-big">' + big + '</div>' +
        '<button type="button" class="sl-ac-tip" data-action="traffic-tip">' + ICONS.alert + (short ? '已用流量不足，只抵扣到 0' : '抵扣已用流量，不加上限') + '</button>' +
        btn +
      '</section>'
    );
  }

  // 每日福利：抽奖卡
  function renderLotteryTile(l) {
    var upcoming = l.start_at && l.start_at > Date.now() / 1000;
    var left = l.chance ? l.chance.left : 0;
    var mini = '';
    for (var i = 0; i < 9; i++) mini += '<span></span>';
    var big = upcoming ? '<span class="sl-ac-dim">' + esc(activityLeftText({ start_at: l.start_at, end_at: l.end_at })) + '</span>' :
      (l.reason ? '<span class="sl-ac-dim">' + esc(l.reason) + '</span>' : '剩余 <b>' + esc(left) + '</b> 次');
    var src = l.sources || {};
    var hint = left > 0 || upcoming ? (l.free_per_day ? '每天免费 ' + l.free_per_day + ' 次' : '') :
      (src.checkin > 0 ? '签到可再得 ' + src.checkin + ' 次' : (src.order > 0 ? '下单可得 ' + src.order + ' 次' : '明天再来'));
    return (
      '<section class="sl-ac-tile is-lottery" aria-label="' + esc(l.title || '幸运抽奖') + '">' +
        '<div class="sl-ac-mini9" aria-hidden="true">' + mini + '</div>' +
        '<div class="sl-ac-tile-h"><i style="background:' + ACTIVITY_COLORS.violet[0] + '">' + ICONS.star + '</i>' + esc(l.title || '幸运抽奖') + '</div>' +
        '<div class="sl-ac-tile-sub">' + esc(lotteryTopPrize(l)) + '</div>' +
        '<div class="sl-ac-big is-lt">' + big + '</div>' +
        '<div class="sl-ac-tile-hint">' + esc(hint) + '</div>' +
        '<button type="button" class="sl-ac-go is-violet" data-nav="lottery">' + (upcoming ? '看看奖品' : (left > 0 ? '去抽奖' : '查看记录')) + '</button>' +
      '</section>'
    );
  }

  function activityCtaHtml(a, extraCls) {
    var c = activityColor(a);
    return activityHasCta(a) ? '<span class="sl-ac-btn' + (extraCls || '') + '" style="background:' + c[1] + '">' + esc(a.action_text) + '</span>' :
      '<span class="sl-ac-btn is-ghost' + (extraCls || '') + '">详情</span>';
  }

  // 精选：进行中活动里排第一的，大横幅 + 倒计时
  function renderActivityFeature(a) {
    var c = activityColor(a);
    var cover = a.img_url && isSafeUrl(a.img_url) ? 'center / cover no-repeat url(&quot;' + esc(a.img_url) + '&quot;), ' + c[0] : c[0];
    var timer;
    if (a.end_at) {
      var s = Math.max(0, Number(a.end_at) - Date.now() / 1000);
      timer = '<span class="sl-ac-timer">距结束 <b>' + pad2(Math.floor(s / 86400)) + '</b>天<b>' + pad2(Math.floor(s % 86400 / 3600)) + '</b>时<b>' + pad2(Math.floor(s % 3600 / 60)) + '</b>分</span>';
    } else {
      timer = '<span class="sl-ac-timer">长期有效</span>';
    }
    return (
      '<button type="button" class="sl-ac-feature" data-action="open-activity" data-activity-id="' + esc(a.id) + '">' +
        '<span class="sl-ac-feature-top" style="background:' + cover + '">' +
          '<span class="sl-ac-feature-tag">' + esc(ACTIVITY_TYPES[a.type] || '活动') + ' · 精选</span>' +
          (a.img_url ? '' : '<span class="sl-ac-feature-k">' + esc(a.badge_value || '惠') + (a.badge_unit ? '<small>' + esc(a.badge_unit) + '</small>' : '') + '</span>') +
          '<span class="sl-ac-feature-t">' + esc(a.title) + '</span>' +
          (a.subtitle ? '<span class="sl-ac-feature-s">' + esc(a.subtitle) + '</span>' : '') +
        '</span>' +
        '<span class="sl-ac-feature-bot">' + timer + activityCtaHtml(a, ' is-lg') + '</span>' +
      '</button>'
    );
  }

  function activityRowHtml(a) {
    var c = activityColor(a);
    var st = activityStatus(a);
    return (
      '<button type="button" class="sl-ac-row' + (st === 'ended' ? ' is-ended' : '') + '" data-action="open-activity" data-activity-id="' + esc(a.id) + '">' +
        '<span class="sl-ac-ico" style="background:' + c[0] + '"><b>' + esc(a.badge_value || '惠') + '</b>' + (a.badge_unit ? '<span>' + esc(a.badge_unit) + '</span>' : '') + '</span>' +
        '<span class="sl-ac-row-m">' +
          '<b>' + esc(a.title) + '</b>' +
          (a.subtitle ? '<span class="sl-ac-row-sub">' + esc(a.subtitle) + '</span>' : '') +
          '<span class="sl-act-left is-' + st + '">' + ICONS.clock + esc(activityLeftText(a)) + '</span>' +
        '</span>' +
        (st === 'ongoing' ? activityCtaHtml(a) : '') +
      '</button>'
    );
  }

  function activitySoonHtml(a, reminded) {
    var c = activityColor(a);
    return (
      '<div class="sl-ac-soon">' +
        '<button type="button" class="sl-ac-soon-main" data-action="open-activity" data-activity-id="' + esc(a.id) + '">' +
          '<span class="sl-ac-ico" style="background:' + c[0] + '"><b>' + esc(a.badge_value || '新') + '</b>' + (a.badge_unit ? '<span>' + esc(a.badge_unit) + '</span>' : '') + '</span>' +
          '<span class="sl-ac-row-m"><b>' + esc(a.title) + '</b><span class="sl-ac-soon-when">' + esc(activityLeftText(a)) + '</span></span>' +
        '</button>' +
        '<button type="button" class="sl-ac-bell' + (reminded ? ' is-on' : '') + '" data-action="activity-remind" data-activity-id="' + esc(a.id) + '" aria-pressed="' + reminded + '">' +
          (reminded ? ICONS.check + '已提醒' : ICONS.bell + '提醒我') + '</button>' +
      '</div>'
    );
  }

  function renderActivities() {
    var all = activityList();
    var ck = state.checkin && state.checkin.enable ? state.checkin : null;
    var lt = lotteryVisible() ? state.lottery : null;
    var ongoing = all.filter(function (a) { return activityStatus(a) === 'ongoing'; });
    var upcoming = all.filter(function (a) { return activityStatus(a) === 'upcoming'; });
    var ended = all.filter(function (a) { return activityStatus(a) === 'ended'; });
    if (!ck && !lt && !all.length) {
      return '<div class="ios-card ios-card-pad sl-act-empty">' +
        '<div class="sl-act-empty-icon" aria-hidden="true">' + ICONS.sparkle + '</div>' +
        '<div style="font-weight:600">暂时没有活动</div>' +
        '<div class="sl-muted" style="font-size:13px;margin-top:4px">有新活动时会出现在这里和首页，记得常来看看。</div>' +
      '</div>';
    }
    // 精选：优先勾了「首页展示」的，其次第一个进行中的
    var feature = ongoing.find(function (a) { return a.home; }) || ongoing[0] || null;
    var rest = ongoing.filter(function (a) { return a !== feature; });
    var reminds = remindList();
    var daily = (ck ? renderCheckinTile(ck) : '') + (lt ? renderLotteryTile(lt) : '');
    var endedOpen = !!state.activityEndedOpen;
    return (
      '<div class="sl-stack-col sl-ac">' +
        renderActivityHero(ck, lt, ongoing.length) +
        (daily ? '<div class="sl-ac-sec"><b>每日福利</b><small>每天 0 点刷新</small></div>' +
          '<div class="sl-ac-daily' + (ck && lt ? '' : ' is-single') + '">' + daily + '</div>' : '') +
        (ongoing.length ? '<div class="sl-ac-sec"><b>限时活动</b><small>' + ongoing.length + ' 个进行中</small></div>' +
          '<div class="sl-ac-flow">' + renderActivityFeature(feature) +
            (rest.length ? '<div class="sl-ac-list">' + rest.map(activityRowHtml).join('') + '</div>' : '') +
          '</div>' : '') +
        (upcoming.length ? '<div class="sl-ac-sec"><b>即将开始</b><small>设提醒，开始时首页告诉你</small></div>' +
          '<div class="sl-ac-soons">' + upcoming.map(function (a) { return activitySoonHtml(a, reminds.indexOf(String(a.id)) !== -1); }).join('') + '</div>' : '') +
        (ended.length ? '<button type="button" class="sl-ac-ended" data-action="toggle-ended" aria-expanded="' + endedOpen + '"><span>已结束的活动 · ' + ended.length + '</span><span>' + (endedOpen ? '收起' : '展开') + ' ›</span></button>' +
          (endedOpen ? '<div class="sl-ac-list">' + ended.map(activityRowHtml).join('') + '</div>' : '') : '') +
      '</div>'
    );
  }

  function activityTrack(a, ev) {
    api('user/activity/track', { method: 'POST', body: { id: a.id, event: ev } }).catch(function () {});
  }

  function activityCountdownHtml(a) {
    var st = activityStatus(a);
    if (st === 'ongoing' && a.end_at) {
      return '<div class="sl-act-cd" data-act-countdown="' + esc(a.end_at) + '" aria-label="距结束"><span>距结束</span>' +
        '<b data-cd="d">00</b><i>天</i><b data-cd="h">00</b><i>时</i><b data-cd="m">00</b><i>分</i><b data-cd="s">00</b><i>秒</i></div>';
    }
    return '<div class="sl-act-cd is-text"><span class="sl-act-left is-' + st + '">' + ICONS.clock + esc(activityLeftText(a)) + '</span></div>';
  }

  function tickActivityCountdown() {
    var el = document.querySelector('[data-act-countdown]');
    if (!el) return false;
    var s = Math.max(0, Math.floor(Number(el.getAttribute('data-act-countdown')) - Date.now() / 1000));
    var parts = { d: Math.floor(s / 86400), h: Math.floor(s % 86400 / 3600), m: Math.floor(s % 3600 / 60), s: s % 60 };
    Object.keys(parts).forEach(function (k) {
      var b = el.querySelector('[data-cd="' + k + '"]');
      if (b) b.textContent = (parts[k] < 10 ? '0' : '') + parts[k];
    });
    return s > 0;
  }

  function openActivitySheet(a, fromPopup) {
    var c = activityColor(a);
    var st = activityStatus(a);
    var cover = a.img_url && isSafeUrl(a.img_url) ? 'center / cover no-repeat url(&quot;' + esc(a.img_url) + '&quot;), ' + c[0] : c[0];
    var ctaText = a.action_text || '';
    if (a.action_type === 'plan' && a.coupon_code) ctaText += '，自动填入优惠码';
    var html =
      '<div class="sl-act-detail">' +
        '<div class="sl-act-cover" style="background:' + cover + '">' +
          '<span class="sl-act-cover-big">' + esc(a.badge_value || '') + '<small>' + esc(a.badge_unit || '') + '</small></span>' +
          '<span class="sl-act-chip">' + esc(ACTIVITY_TYPES[a.type] || '活动') + '</span>' +
          '<span class="sl-act-cover-title">' + esc(a.title) + '</span>' +
          (a.subtitle ? '<span class="sl-act-cover-sub">' + esc(a.subtitle) + '</span>' : '') +
        '</div>' +
        activityCountdownHtml(a) +
        (a.coupon_code ?
          '<div class="sl-act-code" style="border-color:' + c[1] + '73;background:' + c[1] + '0f">' +
            '<div><small>活动优惠码</small><b style="color:' + c[1] + '">' + esc(a.coupon_code) + '</b></div>' +
            '<button type="button" class="ios-btn ios-btn-sm sl-act-copy" style="color:' + c[1] + '" data-copy="' + esc(a.coupon_code) + '" data-copy-msg="优惠码已复制">' + ICONS.copy + '复制</button>' +
          '</div>' : '') +
        (a.content ? '<div class="sl-act-rules"><div class="sl-act-rules-h">活动规则</div><div class="sl-prose">' + renderMarkdown(a.content) + '</div></div>' : '') +
        (activityHasCta(a) ? '<button type="button" class="sl-act-cta" style="background:' + c[0] + '" data-action="activity-cta">' + esc(ctaText) + '</button>' : '') +
        (st === 'upcoming' ? '<div class="sl-act-note">活动还没开始，开始后这里会出现参加按钮</div>' : '') +
        (st === 'ended' ? '<div class="sl-act-note">活动已结束，感谢参与</div>' : '') +
        (a.joined ? '<div class="sl-act-note">已有 ' + esc(a.joined) + ' 人参与</div>' : '') +
        (fromPopup ? '<button type="button" class="ios-btn ios-btn-gray sl-act-later" data-action="activity-later">稍后再看</button>' : '') +
      '</div>';
    openSheet(fromPopup ? '限时活动' : '活动详情', html, function (root) {
      activityTrack(a, 'view');
      if (root.querySelector('[data-act-countdown]')) {
        tickActivityCountdown();
        // 复用弹窗的轮询计时器：closeSheet 会统一清掉
        state.pollTimer = setInterval(function () { if (!tickActivityCountdown()) { clearInterval(state.pollTimer); state.pollTimer = null; } }, 1000);
      }
      root.querySelectorAll('[data-copy]').forEach(function (el) {
        el.addEventListener('click', function () { copyText(el.getAttribute('data-copy'), el.getAttribute('data-copy-msg') || undefined); });
      });
      var later = root.querySelector('[data-action="activity-later"]');
      if (later) later.addEventListener('click', function () { closeSheet(); });
      var cta = root.querySelector('[data-action="activity-cta"]');
      if (cta) cta.addEventListener('click', function () { runActivityAction(a); });
    });
  }

  function runActivityAction(a) {
    activityTrack(a, 'click');
    var t = a.action_type;
    if (t === 'url') {
      if (a.action_value && isSafeUrl(a.action_value)) window.open(a.action_value, '_blank', 'noopener');
      return;
    }
    if (t === 'giftcard') { openGiftCardSheet(); return; }
    closeSheet();
    if (t === 'invite') { navigate('invite'); return; }
    if (t === 'plan') {
      // 下单弹窗打开时预填优惠码并自动验证、预选周期（openPlanCheckoutSheet 用完即清周期，码保留到刷新页面）
      if (a.coupon_code) state.checkoutCoupon = a.coupon_code;
      state.checkoutPeriod = a.action_period || null;
      // 去套餐列表时把列表也切到这个周期，用户点哪个套餐都默认选它
      if (a.action_period && !a.action_value) state.planPeriod = a.action_period;
      navigate('plan', a.action_value || undefined);
    }
  }

  // 首页打开时弹一次重点活动：每个活动（按 id + 更新时间）每人只弹一次，弹窗、引导开着时不弹
  function maybePopupActivity() {
    if (state.route !== 'dashboard' || state.sheetOpen || state.activityPopupDone) return;
    var seen = [];
    try { seen = JSON.parse(localStorage.getItem(ACTIVITY_POPUP_KEY) || '[]') || []; } catch (e) { seen = []; }
    // 用户在「即将开始」点过「提醒我」的活动，开始后优先弹一次
    var reminds = remindList();
    var a = activityList().find(function (x) { return reminds.indexOf(String(x.id)) !== -1 && activityStatus(x) === 'ongoing'; });
    if (a) {
      saveRemindList(reminds.filter(function (id) { return id !== String(a.id); }));
    } else {
      a = activityList().find(function (x) {
        return x.popup && activityStatus(x) === 'ongoing' && seen.indexOf(x.id + ':' + x.updated_at) === -1;
      });
    }
    if (!a) return;
    state.activityPopupDone = true;
    seen.push(a.id + ':' + a.updated_at);
    try { localStorage.setItem(ACTIVITY_POPUP_KEY, JSON.stringify(seen.slice(-50))); } catch (e) {}
    setTimeout(function () {
      if (state.route === 'dashboard' && !state.sheetOpen) openActivitySheet(a, true);
    }, 700);
  }

  /* -------------------- Shell & Liquid Glass Draggable Dock -------------------- */
  // 二级页 → 返回目标（手机端顶栏显示「‹ 目标页名」，没有站内历史时直接跳过去）
  var SUB_ROUTES = { order: 'profile', invite: 'profile', traffic: 'dashboard', knowledge: 'profile', activity: 'dashboard', lottery: 'activity' };

  function pageTitle(route) {
    var map = {
      dashboard: '仪表盘',
      plan: '订阅商店',
      node: '节点状态',
      order: '我的订单',
      ticket: '我的工单',
      invite: '我的邀请',
      traffic: '流量明细',
      knowledge: '使用文档',
      activity: '活动中心',
      lottery: (state.lottery && state.lottery.title) || '幸运抽奖',
      profile: '我的'
    };
    return map[route] || siteTitle();
  }

  function renderShell(mainHtml) {
    var r = state.route;
    var activeDock = activeDockKey(r);
    var activeIdx = Math.max(0, DOCK_TABS.findIndex(function (t) { return t.key === activeDock; }));
    var isDark = document.documentElement.getAttribute('data-sl-theme') === 'dark';
    var hasEmail = !!((state.info && state.info.email) || (state.sub && state.sub.email));
    var email = (state.info && state.info.email) || (state.sub && state.sub.email) || '控制台';
    var bal = state.info ? money(state.info.balance) : '';
    var onlineNodes = Array.isArray(state.servers) ? state.servers.filter(function (s) { return s.is_online; }).length : null;

    var navItem = function (key, label, icon, badge) {
      return '<button type="button" class="sl-nav-item ' + (r === key ? 'is-active' : '') + '" data-nav="' + key + '">' +
        ICONS[icon] + '<span>' + label + '</span>' +
        (badge != null ? '<span class="ios-pill ios-pill-green" style="margin-left:auto;font-size:11px">' + badge + '</span>' : '') +
      '</button>';
    };

    return (
      '<div class="sl-shell">' +
        '<aside class="sl-sidebar">' +
          '<div>' +
            '<a class="sl-brand" href="#/dashboard"><span class="sl-brand-mark">✦</span><span>' + esc(siteTitle()) + '</span></a>' +
            '<div class="sl-nav-group">概览</div>' +
            navItem('dashboard', '仪表盘', 'home') +
            navItem('activity', '活动中心', 'sparkle') +
            navItem('knowledge', '使用文档', 'book') +
            '<div class="sl-nav-group">订阅与节点</div>' +
            navItem('plan', '购买订阅', 'bag') +
            navItem('node', '节点状态', 'globe', onlineNodes != null ? onlineNodes + ' 在线' : null) +
            navItem('order', '我的订单', 'receipt') +
            '<div class="sl-nav-group">账户与支持</div>' +
            navItem('invite', '我的邀请', 'gift') +
            navItem('ticket', '我的工单', 'chat') +
            navItem('traffic', '流量明细', 'activity') +
          '</div>' +
          '<div class="ios-card ios-row-clickable" data-nav="profile" style="padding:10px 12px;display:flex;align-items:center;gap:10px;cursor:pointer;margin-top:16px">' +
            '<div style="width:32px;height:32px;border-radius:50%;background:linear-gradient(135deg,var(--ios-accent),var(--ios-purple));color:#fff;display:grid;place-items:center;font-size:13px;font-weight:700;flex:none">' + esc(email.charAt(0).toUpperCase()) + '</div>' +
            '<div style="flex:1;min-width:0"><div style="font-size:12.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(email) + '</div>' +
            (bal ? '<div class="sl-muted sl-tabular" style="font-size:11px">余额 ' + bal + '</div>' : '') + '</div>' +
            '<span class="sl-faint">›</span>' +
          '</div>' +
        '</aside>' +

        '<div class="sl-main">' +
          '<header class="sl-topbar">' +
            '<strong style="font-size:15.5px">' + esc(pageTitle(r)) + '</strong>' +
            '<div style="display:flex;align-items:center;gap:8px">' +
              '<button type="button" id="sl-top-theme" class="ios-btn ios-btn-gray ios-btn-sm" title="切换深浅模式">' + (isDark ? ICONS.moon + '深色' : ICONS.sun + '浅色') + '</button>' +
              '<button type="button" data-action="open-sub-sheet" class="ios-btn ios-btn-primary ios-btn-sm">一键导入订阅</button>' +
            '</div>' +
          '</header>' +

          // 手机端：一级页（底栏五项）用大标题 + 头像；二级页用吸顶导航栏（左上返回、标题居中）。
          // 深浅模式切换放在「我的 → 外观」，顶栏不再放按钮。
          (SUB_ROUTES[r]
            ? '<div class="sl-mobile-header is-sub">' +
                '<button type="button" data-action="go-back" class="sl-navbar-back" aria-label="返回">' +
                  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
                  '<span>' + esc(pageTitle(SUB_ROUTES[r])) + '</span>' +
                '</button>' +
                '<h1 class="sl-mobile-title">' + esc(pageTitle(r)) + '</h1>' +
                '<span aria-hidden="true"></span>' +
              '</div>'
            : '<div class="sl-mobile-header">' +
                '<h1 class="sl-mobile-title">' + esc(pageTitle(r)) + '</h1>' +
                '<button type="button" data-nav="profile" class="sl-mobile-avatar' + (hasEmail ? '' : ' is-empty') + '" aria-label="我的">' + (hasEmail ? esc(email.charAt(0).toUpperCase()) : '') + '</button>' +
              '</div>') +

          '<main class="sl-content">' + mainHtml + '</main>' +
        '</div>' +
      '</div>'
    );
  }

  var dockApi = null;

  function ensureLiquidDock(activeIdx) {
    var host = document.getElementById('sl-dock-host');
    if (!host) {
      host = document.createElement('div');
      host.id = 'sl-dock-host';
      host.innerHTML =
        '<div class="sl-dock-fade" aria-hidden="true"></div>' +
        '<div class="sl-dock-wrap">' +
          '<nav id="sl-liquid-dock" class="liquid-dock" data-active="' + activeIdx + '" aria-label="底部导航">' +
            '<div class="liquid-lens"></div>' +
            DOCK_TABS.map(function (t, i) {
              return '<div class="liquid-tab ' + (i === activeIdx ? 'is-active' : '') + '" data-index="' + i + '" data-route="' + t.key + '">' +
                ICONS[t.icon] + '<span>' + t.label + '</span>' +
              '</div>';
            }).join('') +
          '</nav>' +
        '</div>';
      document.body.appendChild(host);
      dockApi = bindLiquidDock(host.querySelector('#sl-liquid-dock'), activeIdx);
    }
    host.style.display = '';
    if (dockApi) dockApi.sync(activeIdx);
  }

  function hideLiquidDock() {
    var host = document.getElementById('sl-dock-host');
    if (host) host.style.display = 'none';
  }

  function bindLiquidDock(dock, initialIdx) {
    var lens = dock.querySelector('.liquid-lens');
    var tabs = Array.from(dock.querySelectorAll('.liquid-tab'));
    var activeIdx = Math.max(0, Math.min(tabs.length - 1, Number(initialIdx || 0)));
    var dragging = false;
    var hasDragged = false;
    var startX = 0;

    function slotWidth() {
      var inner = dock.clientWidth - 8;
      return inner > 0 ? inner / tabs.length : 60;
    }

    function applyImmediate(idx) {
      var w = slotWidth();
      lens.style.transition = 'none';
      lens.style.width = w > 0 ? w + 'px' : 'calc((100% - 8px) / ' + tabs.length + ')';
      lens.style.transform = w > 0
        ? 'translate3d(' + (idx * w) + 'px, 0, 0) scale(1)'
        : 'translate3d(' + (idx * 100) + '%, 0, 0) scale(1)';
      tabs.forEach(function (t, i) { t.classList.toggle('is-active', i === idx); });
      void lens.offsetWidth;
      lens.style.transition = '';
    }

    function setVisual(x, scale, previewIdx) {
      var w = slotWidth();
      lens.style.width = w + 'px';
      lens.style.transform = 'translate3d(' + x + 'px, 0, 0) scale(' + scale + ')';
      tabs.forEach(function (t, i) { t.classList.toggle('is-active', i === previewIdx); });
    }

    function snapTo(idx, shouldNav) {
      activeIdx = Math.max(0, Math.min(tabs.length - 1, idx));
      dock.dataset.active = String(activeIdx);
      setVisual(activeIdx * slotWidth(), 1, activeIdx);
      if (shouldNav) {
        var target = tabs[activeIdx] && tabs[activeIdx].dataset.route;
        if (target && target !== state.route) navigate(target);
      }
    }

    function locate(clientX) {
      var rect = dock.getBoundingClientRect();
      var w = slotWidth();
      var rel = clientX - rect.left - 4;
      var maxX = (tabs.length - 1) * w;
      var clampedCenter = Math.max(w / 2, Math.min(rect.width - 8 - w / 2, rel));
      var idx = Math.max(0, Math.min(tabs.length - 1, Math.floor(rel / w)));
      var rawX = Math.max(-4, Math.min(maxX + 4, clampedCenter - w / 2));
      return { idx: idx, rawX: rawX };
    }

    dock.addEventListener('pointerdown', function (e) {
      dragging = true;
      hasDragged = false;
      startX = e.clientX;
      if (dock.setPointerCapture && e.pointerId != null) {
        try { dock.setPointerCapture(e.pointerId); } catch (err) {}
      }
    });

    dock.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      if (!hasDragged && Math.abs(e.clientX - startX) > 6) {
        hasDragged = true;
        dock.classList.add('is-dragging');
      }
      if (!hasDragged) return;
      var pos = locate(e.clientX);
      setVisual(pos.rawX, 1.08, pos.idx);
    });

    function finish(e) {
      if (!dragging) return;
      dragging = false;
      dock.classList.remove('is-dragging');
      var pos = locate(e.clientX);
      snapTo(pos.idx, true);
    }

    dock.addEventListener('pointerup', finish);
    dock.addEventListener('pointercancel', finish);
    window.addEventListener('resize', function () {
      if (!dragging) applyImmediate(activeIdx);
    });

    // Position synchronously without transition on initial mount so it never flies in from the left
    applyImmediate(activeIdx);

    return {
      sync: function (idx) {
        var next = Math.max(0, Math.min(tabs.length - 1, idx));
        if (dragging) return;
        if (next === activeIdx && dock.dataset.active === String(next)) return;
        snapTo(next, false);
      }
    };
  }

  /* -------------------- Render & Event Binding -------------------- */
  // 首次进入某页时的骨架屏：大致还原页面结构，避免整页「正在加载...」白闪
  function renderSkeleton(route) {
    function bar(w, h) { return '<i class="sl-skel" style="width:' + w + ';height:' + (h || 12) + 'px"></i>'; }
    function rows(n) {
      var out = '';
      for (var i = 0; i < n; i++) {
        out += '<div class="ios-row no-inset" style="gap:12px"><i class="sl-skel" style="width:34px;height:34px;border-radius:10px;flex:none"></i>' +
          '<div style="flex:1;display:grid;gap:7px">' + bar((55 + (i * 17) % 35) + '%', 13) + bar((30 + (i * 23) % 30) + '%', 10) + '</div></div>';
      }
      return '<div class="ios-group">' + out + '</div>';
    }
    var head = route === 'dashboard' ? '' : '<div style="display:grid;gap:8px">' + bar('38%', 22) + bar('56%', 12) + '</div>';
    var body;
    if (route === 'dashboard') {
      body = '<div class="sl-bento">' +
        '<div class="ios-card ios-card-pad sl-skel-card" style="min-height:190px"></div>' +
        '<div class="ios-card ios-card-pad" style="display:grid;gap:14px">' + bar('40%', 15) + bar('100%') + bar('100%') + bar('100%') + '</div>' +
        '<div class="ios-card ios-card-pad" style="display:grid;gap:14px">' + bar('40%', 15) + bar('100%') + bar('100%') + bar('100%') + '</div>' +
      '</div>' + rows(3);
    } else if (route === 'plan') {
      var cards = '';
      for (var j = 0; j < 3; j++) cards += '<div class="ios-card ios-card-pad" style="display:grid;gap:12px">' + bar('50%', 16) + bar('40%', 26) + bar('100%') + bar('80%') + bar('100%', 34) + '</div>';
      body = '<div class="sl-grid-3">' + cards + '</div>';
    } else {
      body = rows(route === 'profile' ? 4 : 5);
    }
    return '<div class="sl-stack-col" aria-busy="true" aria-label="正在加载">' + head + body + '</div>';
  }

  function render() {
    var root = document.getElementById('app');
    if (!root) return;
    // 首页公告条的滚动计时器随 DOM 一起销毁，重渲染前先清掉，避免泄漏/多计时器叠加
    if (state.noticeTickerTimer) { clearInterval(state.noticeTickerTimer); state.noticeTickerTimer = null; }
    state.noticeTickerRestart = null;
    state.noticeTickerShow = null;
    document.body.classList.add('sl-ios-body');
    // 登录/注册页没有侧栏：后台「自定义 HTML」页脚要居中并叠在光斑背景上（样式见 ios-app.css 登录段）
    document.body.classList.toggle('sl-auth-mode', isAuthRoute(state.route));

    if (isAuthRoute(state.route)) {
      hideLiquidDock();
      root.innerHTML = renderAuth(state.route);
      bindAuthEvents();
      return;
    }

    var bodyHtml = '';
    if (state.loadingRoute) {
      bodyHtml = renderSkeleton(state.route);
    } else if (state.routeError) {
      bodyHtml =
        '<div class="ios-card ios-card-pad" style="text-align:center;padding:40px 20px">' +
          '<div style="font-size:30px">⚠️</div>' +
          '<div style="font-size:15px;font-weight:600;margin-top:8px">页面加载失败</div>' +
          '<div class="sl-muted" style="font-size:12.5px;margin-top:4px">' + esc(state.routeError) + '</div>' +
          '<button type="button" id="sl-route-retry" class="ios-btn ios-btn-primary ios-btn-sm" style="margin-top:14px">重新加载</button>' +
          // 兜底：任何原因卡在加载失败时都能退出重新登录，不必先打开个人页
          '<div style="margin-top:12px"><button type="button" id="sl-route-relogin" class="sl-link-btn" style="background:none;border:0;padding:4px 8px;font-size:12.5px;color:var(--ios-muted);text-decoration:underline;cursor:pointer">退出并重新登录</button></div>' +
        '</div>';
    } else if (state.route === 'dashboard') bodyHtml = renderDashboard();
    else if (state.route === 'plan') bodyHtml = renderPlans();
    else if (state.route === 'node') bodyHtml = renderNodes();
    else if (state.route === 'order') bodyHtml = renderOrders();
    else if (state.route === 'ticket') bodyHtml = renderTickets();
    else if (state.route === 'invite') bodyHtml = renderInvite();
    else if (state.route === 'traffic') bodyHtml = renderTraffic();
    else if (state.route === 'knowledge') bodyHtml = renderKnowledge();
    else if (state.route === 'activity') bodyHtml = renderActivities();
    else if (state.route === 'lottery') bodyHtml = renderLottery();
    else if (state.route === 'profile') bodyHtml = renderProfile();
    else bodyHtml = renderDashboard();

    root.innerHTML = renderShell(bodyHtml);
    // 换页时内容区轻量淡入；同一页面的重渲染（筛选、加载完成、刷新）不播放
    if (state.animatedRoute !== state.route) {
      state.animatedRoute = state.route;
      var mainEl = root.querySelector('.sl-content');
      if (mainEl) mainEl.classList.add('sl-page-enter');
    }
    var activeDock = activeDockKey(state.route);
    var activeIdx = Math.max(0, DOCK_TABS.findIndex(function (t) { return t.key === activeDock; }));
    ensureLiquidDock(activeIdx);
    bindShellEvents();
  }

  function bindAuthEvents() {
    var mode = authFlow.mode;
    var steps = authSteps(mode);
    var finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    // 人机验证组件：当前这一步要发受保护的请求时直接显示；验证码页的组件等点「重新发送」才出现
    var capEl = document.getElementById('sl-captcha');
    if (capEl && !capEl.hidden) mountCaptcha(capEl);
    else destroyCaptcha();
    function withCaptcha(body, action, btn, busyText) {
      // 组件还没出结果时按钮写明在等什么，出结果后换回原来的「发送中」
      if (btn && captcha.el && !captcha.token && captcha.conf && captcha.conf.type !== 'recaptcha-v3') btn.textContent = '等待人机验证…';
      return captchaPayload(action).then(function (extra) {
        if (btn && busyText && document.body.contains(btn)) btn.textContent = busyText;
        for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) body[k] = extra[k];
        return body;
      });
    }

    document.querySelectorAll('[data-auth-nav]').forEach(function (b) {
      b.addEventListener('click', function () { navigate(b.getAttribute('data-auth-nav')); });
    });
    document.querySelectorAll('[data-auth-step]').forEach(function (b) {
      b.addEventListener('click', function () { authFlow.step = b.getAttribute('data-auth-step'); authFlow.codeError = ''; render(); });
    });
    var themeBtn = document.getElementById('sl-auth-theme');
    if (themeBtn) themeBtn.addEventListener('click', function () {
      // 重渲染前先记下输入中的内容
      var e = document.getElementById('sl-auth-email'); if (e) authFlow.email = e.value.trim();
      var inv = document.getElementById('sl-auth-invite'); if (inv) authFlow.invite = inv.value.trim();
      toggleDarkMode();
    });

    var eye = document.getElementById('sl-pwd-eye');
    if (eye) {
      eye.addEventListener('click', function () {
        var pwd = document.getElementById('sl-auth-pwd');
        var show = pwd.type === 'password';
        pwd.type = show ? 'text' : 'password';
        eye.innerHTML = show ? EYE_OFF_ICON : EYE_ICON;
        eye.setAttribute('aria-pressed', String(show));
        eye.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
      });
    }

    function goStep(step) { authFlow.step = step; render(); }
    function nextOf(step) { return steps[steps.indexOf(step) + 1]; }

    function tickCooldown() {
      if (authCooldownTimer) clearInterval(authCooldownTimer);
      authCooldownTimer = setInterval(function () {
        var btn = document.getElementById('sl-resend');
        var left = authCooldownLeft();
        if (!btn) { if (!left) { clearInterval(authCooldownTimer); authCooldownTimer = null; } return; }
        btn.disabled = left > 0;
        btn.textContent = left ? left + ' 秒后可重新发送' : '重新发送';
        if (!left) { clearInterval(authCooldownTimer); authCooldownTimer = null; }
      }, 1000);
    }

    function sendCode(btn, busyText, isResend) {
      return runBusy(btn, busyText, function () {
        return withCaptcha({ email: authFlow.email }, 'email_verify', btn, busyText).then(function (body) {
          return api('passport/comm/sendEmailVerify', { method: 'POST', noAuth: true, body: body });
        }).then(function () {
          authFlow.cooldownUntil = Date.now() + 60000;
          authFlow.code = '';
          authFlow.codeError = '';
          goStep('code');
          tickCooldown();
          if (isResend) toast('已重新发送验证码');
        }, function (err) { captchaReset(); throw err; });
      });
    }

    var resend = document.getElementById('sl-resend');
    if (resend) {
      if (authCooldownLeft()) tickCooldown();
      resend.addEventListener('click', function () {
        // 重新发送也要过人机验证：先在按钮上方展开组件，验证通过后自动发送
        if (capEl && capEl.hidden) mountCaptcha(capEl);
        sendCode(resend, '发送中…', true);
      });
    }

    // 验证码：一个真实输入框盖在 6 个格子上，粘贴、系统自动填充都能用；填满 6 位自动进入下一步
    var codeEl = document.getElementById('sl-auth-code');
    if (codeEl) {
      var cellsEl = document.querySelectorAll('.sl-otp-cell');
      var paint = function () {
        var v = codeEl.value;
        cellsEl.forEach(function (c, i) {
          c.textContent = v.charAt(i);
          c.classList.toggle('is-filled', !!v.charAt(i));
          c.classList.toggle('is-cur', document.activeElement === codeEl && i === Math.min(v.length, 5));
        });
      };
      codeEl.addEventListener('input', function () {
        codeEl.value = codeEl.value.replace(/\D/g, '').slice(0, 6);
        authFlow.code = codeEl.value;
        if (authFlow.codeError) { authFlow.codeError = ''; var otp = codeEl.closest('.sl-otp'); if (otp) otp.classList.remove('is-error'); var er = document.querySelector('.sl-otp-err'); if (er) er.remove(); }
        var sub = document.getElementById('sl-auth-submit');
        if (sub) sub.disabled = codeEl.value.length !== 6;
        paint();
        if (codeEl.value.length === 6) setTimeout(function () { if (authFlow.step === 'code' && authFlow.code.length === 6) goStep(nextOf('code')); }, 250);
      });
      codeEl.addEventListener('focus', paint);
      codeEl.addEventListener('blur', paint);
      if (finePointer) codeEl.focus();
    }

    var first = document.querySelector('#sl-auth-form .sl-af-input');
    if (first && finePointer && !first.value) first.focus();

    var form = document.getElementById('sl-auth-form');
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = document.getElementById('sl-auth-submit');
      var step = authFlow.step;
      var emailEl = document.getElementById('sl-auth-email');
      if (emailEl) {
        var email = emailEl.value.trim();
        if (!EMAIL_RE.test(email)) { toast('邮箱格式不正确', true); emailEl.focus(); return; }
        authFlow.email = email;
      }

      if (mode !== 'login' && step === 'email') {
        if (nextOf('email') === 'code') sendCode(btn, '正在发送…');
        else goStep(nextOf('email'));
        return;
      }
      if (step === 'code') {
        if (authFlow.code.length !== 6) { toast('请输入 6 位验证码', true); return; }
        goStep(nextOf('code'));
        return;
      }

      var password = document.getElementById('sl-auth-pwd').value;
      if (mode !== 'login' && password.length < 8) { toast('密码至少需要 8 位', true); document.getElementById('sl-auth-pwd').focus(); return; }
      var invEl = document.getElementById('sl-auth-invite');
      if (invEl) authFlow.invite = invEl.value.trim();

      var endpoint = 'passport/auth/login';
      var payload = { email: authFlow.email, password: password };
      if (mode === 'register') {
        endpoint = 'passport/auth/register';
        if (steps.indexOf('code') >= 0) payload.email_code = authFlow.code;
        if (authFlow.invite) payload.invite_code = authFlow.invite;
      } else if (mode === 'reset') {
        endpoint = 'passport/auth/forget';
        payload.email_code = authFlow.code;
      }

      var needCaptcha = mode === 'register' && steps.indexOf('code') < 0;
      runBusy(btn, mode === 'login' ? '登录中…' : '请稍候…', function () {
        return (needCaptcha ? withCaptcha(payload, 'register', btn, '请稍候…') : Promise.resolve(payload)).then(function (body) {
          return api(endpoint, { method: 'POST', noAuth: true, body: body });
        }).then(function (r) {
          if (mode === 'reset') {
            authFlow.step = 'email'; authFlow.code = '';
            toast('密码已重置，请登录');
            navigate('login');
            return;
          }
          var authData = r.data && r.data.auth_data;
          if (!authData) throw new Error('登录响应异常');
          authFlow.step = 'email'; authFlow.code = ''; authFlow.invite = '';
          setToken(authData);
          toast(mode === 'register' ? '注册成功，欢迎加入' : '欢迎回来');
          navigate('dashboard');
        }).catch(function (err) {
          if (needCaptcha) captchaReset();
          // 验证码错误/过期：回到验证码那一步并标红，而不是停在密码页让人摸不着头脑
          if (steps.indexOf('code') >= 0 && /验证码/.test(err.message || '')) {
            authFlow.code = '';
            authFlow.codeError = err.message;
            goStep('code');
            return;
          }
          throw err;
        });
      });
    });
  }

  // 首页公告条滚动：≥2 条时每 5s 换下一条标题（上滑淡入）。悬停/键盘聚焦/弹窗打开/页面切到后台时暂停；
  // 系统开启「减少动态效果」时不自动滚动。没有箭头和圆点，想挑着看就点「全部」进公告中心。
  function bindNoticeTicker() {
    if (state.noticeTickerTimer) { clearInterval(state.noticeTickerTimer); state.noticeTickerTimer = null; }
    state.noticeTickerRestart = null;
    state.noticeTickerShow = null;
    var bar = document.getElementById('sl-notice-bar');
    var ticker = document.getElementById('sl-notice-ticker');
    if (!bar || !ticker) return;
    var items = Array.prototype.slice.call(ticker.children);
    if (items.length < 2) return;
    var hovering = false;
    var focused = false;
    function show(i) {
      var prev = state.noticeTickerIdx;
      var idx = ((i % items.length) + items.length) % items.length;
      if (idx === prev || !document.body.contains(ticker)) return;
      items.forEach(function (el, j) {
        el.classList.toggle('is-active', j === idx);
        el.classList.toggle('is-leaving', j === prev);
        if (j === idx) el.removeAttribute('aria-hidden'); else el.setAttribute('aria-hidden', 'true');
      });
      state.noticeTickerIdx = idx;
    }
    function start() {
      if (state.noticeTickerTimer) clearInterval(state.noticeTickerTimer);
      state.noticeTickerTimer = setInterval(function () {
        if (hovering || focused || state.sheetOpen || document.hidden) return;
        if (!document.body.contains(ticker)) { clearInterval(state.noticeTickerTimer); state.noticeTickerTimer = null; return; }
        show(state.noticeTickerIdx + 1);
      }, 5000);
    }
    state.noticeTickerShow = function (i) { if (i >= 0 && i < items.length) show(i); };
    // 系统开启「减少动态效果」时不自动滚动，但详情翻页时仍同步停在对应那条
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    state.noticeTickerRestart = start;
    bar.addEventListener('mouseenter', function () { hovering = true; });
    bar.addEventListener('mouseleave', function () { hovering = false; start(); });
    bar.addEventListener('focusin', function () { focused = true; });
    bar.addEventListener('focusout', function () { focused = false; });
    start();
  }

  function bindShellEvents() {
    document.querySelectorAll('[data-nav]').forEach(function (el) {
      el.addEventListener('click', function () {
        // 预选结算周期（如流量预警条的「购买重置包」），openPlanCheckoutSheet 用完即清
        state.checkoutPeriod = el.getAttribute('data-checkout-period') || null;
        navigate(el.getAttribute('data-nav'), el.getAttribute('data-param') || undefined);
      });
    });

    var retryBtn = document.getElementById('sl-route-retry');
    if (retryBtn) retryBtn.addEventListener('click', onRouteChange);
    var reloginBtn = document.getElementById('sl-route-relogin');
    if (reloginBtn) reloginBtn.addEventListener('click', function () {
      clearToken();
      state.sub = null; state.info = null;
      navigate('login');
    });

    var topTheme = document.getElementById('sl-top-theme');
    if (topTheme) topTheme.addEventListener('click', toggleDarkMode);
    var mobTheme = document.getElementById('sl-mob-theme');
    if (mobTheme) mobTheme.addEventListener('click', toggleDarkMode);

    document.querySelectorAll('[data-action="open-sub-sheet"]').forEach(function (el) {
      el.addEventListener('click', openSubscribeSheet);
    });
    document.querySelectorAll('[data-action="export-yaml"]').forEach(function (el) {
      el.addEventListener('click', exportClashConfig);
    });
    document.querySelectorAll('[data-action="copy-sub"]').forEach(function (el) {
      el.addEventListener('click', function () {
        copyText(state.sub && state.sub.subscribe_url, '订阅链接已复制');
      });
    });
    document.querySelectorAll('[data-action="open-notice"]').forEach(function (el) {
      el.addEventListener('click', function () {
        var idx = parseInt(el.getAttribute('data-index') || String(state.noticeTickerIdx || 0), 10);
        openNoticeSheet(isNaN(idx) ? 0 : idx);
      });
    });
    document.querySelectorAll('[data-action="open-activity"]').forEach(function (el) {
      el.addEventListener('click', function () {
        var a = findActivity(el.getAttribute('data-activity-id'));
        if (a) openActivitySheet(a);
      });
    });
    bindLotteryPage();
    document.querySelectorAll('[data-action="do-checkin"]').forEach(function (el) {
      el.addEventListener('click', function (ev) { ev.stopPropagation(); doCheckin(el); });
    });
    document.querySelectorAll('[data-action="activity-remind"]').forEach(function (el) {
      el.addEventListener('click', function () { toggleActivityRemind(el.getAttribute('data-activity-id')); });
    });
    document.querySelectorAll('[data-action="toggle-ended"]').forEach(function (el) {
      el.addEventListener('click', function () { state.activityEndedOpen = !state.activityEndedOpen; render(); });
    });
    document.querySelectorAll('[data-action="traffic-tip"]').forEach(function (el) {
      el.addEventListener('click', function (ev) { ev.stopPropagation(); openTrafficRewardTip(); });
    });
    if (state.route === 'dashboard' && !state.loadingRoute) maybePopupActivity();
    document.querySelectorAll('[data-action="open-notice-list"]').forEach(function (el) {
      el.addEventListener('click', function () {
        // 只有 1 条公告时「详情」直接打开这条，不多绕一层列表
        if ((state.notices || []).length <= 1 && state.noticeTotal <= 1) openNoticeSheet(0);
        else openNoticeSheet(0, true);
      });
    });
    document.querySelectorAll('[data-copy]').forEach(function (el) {
      el.addEventListener('click', function () { copyText(el.getAttribute('data-copy'), el.getAttribute('data-copy-msg') || undefined); });
    });

    document.querySelectorAll('[data-action="go-back"]').forEach(function (el) {
      el.addEventListener('click', function () {
        // 只有在站内跳转过才 back，否则（从外部链接直接打开二级页）back 会离开网站
        if (state.routeCount > 1 && history.length > 1) history.back();
        else navigate(SUB_ROUTES[state.route] || 'dashboard');
      });
    });

    // Plans
    document.querySelectorAll('[data-plan-period]').forEach(function (b) {
      b.addEventListener('click', function () { state.planPeriod = b.getAttribute('data-plan-period'); render(); });
    });
    document.querySelectorAll('[data-buy-plan]').forEach(function (b) {
      b.addEventListener('click', function () {
        var pid = Number(b.getAttribute('data-buy-plan'));
        var p = (state.plans || []).find(function (x) { return Number(x.id) === pid; });
        // 结算弹窗默认选中套餐页当前的周期
        if (p) { state.checkoutPeriod = state.planPeriod || null; openPlanCheckoutSheet(p); }
      });
    });
    document.querySelectorAll('[data-plan-detail]').forEach(function (b) {
      b.addEventListener('click', function () {
        var pid = Number(b.getAttribute('data-plan-detail'));
        var p = (state.plans || []).find(function (x) { return Number(x.id) === pid; });
        if (p) { state.checkoutPeriod = state.planPeriod || null; openPlanCheckoutSheet(p); }
      });
    });
    // 首页活动横滑条：右边还有没露出来的票券时加 has-more（电脑端淡出提示）
    document.querySelectorAll('.sl-act-scroll').forEach(function (el) {
      var sync = function () { el.classList.toggle('has-more', el.scrollLeft + el.clientWidth < el.scrollWidth - 2); };
      sync();
      el.addEventListener('scroll', sync, { passive: true });
    });
    var onbCmp = document.getElementById('sl-onb-compare');
    if (onbCmp) onbCmp.addEventListener('click', openPlanCompareSheet);
    var cmpBtn = document.getElementById('sl-plan-compare');
    if (cmpBtn) cmpBtn.addEventListener('click', openPlanCompareSheet);

    // Nodes
    document.querySelectorAll('[data-node-filter]').forEach(function (b) {
      b.addEventListener('click', function () { state.nodeFilter = b.getAttribute('data-node-filter'); render(); });
    });
    var nodeListEl = document.getElementById('sl-node-list');
    if (nodeListEl) {
      // 列表会因搜索局部重绘，收藏按钮用事件委托
      nodeListEl.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('[data-node-fav]') : null;
        if (!btn) return;
        var added = toggleNodeFav(btn.getAttribute('data-node-fav'));
        toast(added ? '已收藏，首页会优先显示' : '已取消收藏');
        render();
      });
    }
    var nodeSearch = document.getElementById('sl-node-search');
    if (nodeSearch) {
      nodeSearch.addEventListener('input', function () {
        state.nodeSearch = nodeSearch.value;
        var listEl = document.getElementById('sl-node-list');
        if (listEl) listEl.innerHTML = renderNodeListItems();
      });
    }

    // Orders
    document.querySelectorAll('[data-order]').forEach(function (el) {
      el.addEventListener('click', function () { openOrderDetailSheet(el.getAttribute('data-order')); });
    });
    document.querySelectorAll('[data-order-pay]').forEach(function (b) {
      b.addEventListener('click', function (e) { e.stopPropagation(); openOrderDetailSheet(b.getAttribute('data-order-pay')); });
    });
    document.querySelectorAll('[data-order-cancel]').forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        if (b.disabled) return;
        confirmTap(b, '再点一次确认', function () {
          runBusy(b, '取消中...', function () {
            return api('user/order/cancel', { method: 'POST', body: { trade_no: b.getAttribute('data-order-cancel') } }).then(function () {
              toast('订单已取消');
              return loadRouteData(state.route).then(render);
            });
          });
        });
      });
    });

    // Tickets
    var newTk = document.getElementById('sl-new-ticket');
    if (newTk) newTk.addEventListener('click', openNewTicketSheet);
    document.querySelectorAll('[data-ticket]').forEach(function (el) {
      el.addEventListener('click', function () { openTicketChatSheet(el.getAttribute('data-ticket')); });
    });

    // Invite
    var genInv = document.getElementById('sl-gen-invite');
    if (genInv) {
      genInv.addEventListener('click', function () {
        runBusy(genInv, '生成中...', function () { return api('user/invite/save').then(function () {
          toast('邀请链接已生成');
          loadRouteData('invite').then(render);
        }); });
      });
    }
    var genCoupon = document.getElementById('sl-gen-coupon');
    if (genCoupon) {
      genCoupon.addEventListener('click', function () {
        runBusy(genCoupon, '生成中...', function () { return api('user/invite/coupon').then(function () {
          toast('9 折码已生成，点它就能复制');
          loadRouteData('invite').then(render);
        }); });
      });
    }
    var invShare = document.getElementById('sl-inv-share');
    if (invShare) {
      invShare.addEventListener('click', function () {
        var codes = (state.invite && state.invite.codes) || [];
        if (!codes.length) return;
        var link = inviteLink(codes[0].code);
        var text = inviteShareText(link);
        // 手机上优先调系统分享面板；电脑或不支持时复制整段文案
        if (navigator.share && isMobileLike()) {
          navigator.share({ title: siteTitle(), text: text }).catch(function (e) {
            if (e && e.name === 'AbortError') return;
            copyText(text, '邀请文案已复制，粘贴发给好友即可');
          });
        } else {
          copyText(text, '邀请文案已复制，粘贴发给好友即可');
        }
      });
    }
    var invQr = document.getElementById('sl-inv-qr');
    if (invQr) {
      invQr.addEventListener('click', function () {
        var codes = (state.invite && state.invite.codes) || [];
        if (codes.length) openInviteQrSheet(codes[0].code);
      });
    }
    var invRules = document.getElementById('sl-inv-rules');
    if (invRules) invRules.addEventListener('click', openInviteRulesSheet);
    var invWallet = document.getElementById('sl-inv-wallet');
    if (invWallet) invWallet.addEventListener('click', openInviteWalletSheet);
    document.querySelectorAll('[data-use-reward]').forEach(function (el) {
      el.addEventListener('click', function () { useInviteReward(el.getAttribute('data-use-reward'), el.getAttribute('data-reward-type')); });
    });
    document.querySelectorAll('[data-inv-tab]').forEach(function (el) {
      el.addEventListener('click', function () {
        state.inviteTab = el.getAttribute('data-inv-tab');
        document.querySelectorAll('[data-inv-tab]').forEach(function (b) {
          var on = b === el;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        var box = document.getElementById('sl-inv-recs');
        if (box) { box.innerHTML = inviteRecordsHtml(); bindInviteMore(); }
      });
    });
    function bindInviteMore() {
      var more = document.getElementById('sl-inv-more');
      if (more) more.addEventListener('click', function () { loadMoreInviteRecords(more); });
    }
    bindInviteMore();

    // Knowledge
    function bindKnowledgeItems() {
      document.querySelectorAll('[data-kb-id]').forEach(function (el) {
        el.addEventListener('click', function () {
          var id = Number(el.getAttribute('data-kb-id'));
          var groups = state.knowledge || {};
          var found = null;
          Object.keys(groups).some(function (k) {
            found = (groups[k] || []).find(function (a) { return Number(a.id) === id; });
            return !!found;
          });
          if (found) openKnowledgeSheet(found);
        });
      });
    }
    var kbSearch = document.getElementById('sl-kb-search');
    if (kbSearch) {
      kbSearch.addEventListener('input', function () {
        state.knowledgeSearch = kbSearch.value;
        var listEl = document.getElementById('sl-kb-list');
        if (listEl) {
          listEl.innerHTML = renderKnowledgeListItems();
          bindKnowledgeItems();
        }
      });
    }
    bindKnowledgeItems();

    // Profile
    var giftBtn = document.getElementById('sl-gift-btn');
    if (giftBtn) giftBtn.addEventListener('click', openGiftCardSheet);
    var tgBtn = document.getElementById('sl-tg-btn');
    if (tgBtn) tgBtn.addEventListener('click', openTelegramSheet);
    document.querySelectorAll('[data-theme-mode]').forEach(function (b) {
      b.addEventListener('click', function () { setThemeMode(b.getAttribute('data-theme-mode')); });
    });
    document.querySelectorAll('[data-pick-accent]').forEach(function (b) {
      b.addEventListener('click', function () { setAccent(b.getAttribute('data-pick-accent')); });
    });
    document.querySelectorAll('[data-pref]').forEach(function (sw) {
      sw.addEventListener('click', function () {
        var key = sw.getAttribute('data-pref');
        var next = sw.classList.contains('is-on') ? 0 : 1;
        var body = {};
        body[key] = next;
        runBusy(sw, '', function () { return api('user/update', { method: 'POST', body: body }).then(function () {
          if (state.info) state.info[key] = next;
          toast('设置已保存');
          render();
        }); });
      });
    });
    document.querySelectorAll('[data-kick-session]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.disabled) return;
        confirmTap(b, '确认下线', function () {
          runBusy(b, '下线中', function () {
            return api('user/removeActiveSession', { method: 'POST', body: { session_id: b.getAttribute('data-kick-session') } }).then(function () {
              toast('该设备已下线');
              return api('user/getActiveSession').then(function (r) {
                state.sessions = Array.isArray(r.data) ? r.data : [];
                softRender('profile');
              });
            });
          });
        });
      });
    });
    var pwdBtn = document.getElementById('sl-pwd-btn');
    if (pwdBtn) pwdBtn.addEventListener('click', openPasswordSheet);
    var resetBtn = document.getElementById('sl-reset-sub');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        openSheet('重置订阅安全信息',
          '<p class="sl-muted" style="font-size:13.5px;margin:0 0 16px">重置后，原订阅链接和节点 UUID 将立即失效，需要在客户端重新导入新订阅链接。</p>' +
          '<button type="button" id="sl-reset-confirm" class="ios-btn ios-btn-danger ios-btn-block">确认重置订阅链接</button>',
          function (root) {
            root.querySelector('#sl-reset-confirm').addEventListener('click', function () {
              runBusy(root.querySelector('#sl-reset-confirm'), '重置中...', function () { return api('user/resetSecurity').then(function (r) {
                if (state.sub && r.data) state.sub.subscribe_url = r.data;
                toast('订阅链接已重置');
                closeSheet();
                render();
              }); });
            });
          });
      });
    }
    var logoutBtn = document.getElementById('sl-logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', function () {
        confirmSheet('退出登录', '退出后需要重新输入邮箱和密码登录。已导入客户端的订阅不受影响，可以继续使用。', '确认退出', function () {
          clearToken();
          state.sub = null; state.info = null;
          location.href = '/';
        });
      });
    }
    bindNoticeTicker();
  }

  /* -------------------- Lifecycle -------------------- */
  function onRouteChange() {
    // 换页时关掉还开着的弹窗（返回键、弹窗里的链接、外部改 hash 都走这里）
    if (state.sheetOpen) closeSheet(true);
    state.routeCount = (state.routeCount || 0) + 1;
    // 记住离开页面的滚动位置；返回键回来时恢复，点击跳转则回到顶部
    if (state.lastHash != null && state.lastHash !== location.hash) state.scrollPos[state.lastHash] = window.pageYOffset || 0;
    var restoreY = (Date.now() - (state.historyNavAt || 0) < 400) ? (state.scrollPos[location.hash] || 0) : 0;
    state.historyNavAt = 0;
    state.lastHash = location.hash;
    var parsed = parseHash();
    if (parsed.query && parsed.query.code) {
      try { localStorage.setItem(INVITE_KEY, parsed.query.code); } catch (e) {}
      api('passport/comm/pv', { method: 'POST', noAuth: true, body: { invite_code: parsed.query.code } }).catch(function () {});
    }
    if (parsed.route === 'login' && parsed.query && parsed.query.verify) {
      api('passport/auth/token2Login?verify=' + encodeURIComponent(parsed.query.verify), { noAuth: true }).then(function (r) {
        if (r.data && r.data.auth_data) {
          setToken(r.data.auth_data);
          navigate(parsed.query.redirect || 'dashboard');
        }
      }).catch(function (e) { toast(e.message, true); });
      return;
    }

    var token = getToken();
    if (!token && !isAuthRoute(parsed.route)) {
      state.route = 'login';
      state.param = null;
      api('guest/comm/config', { noAuth: true }).then(function (r) { state.guestConfig = r.data; render(); }).catch(render);
      return;
    }
    if (token && isAuthRoute(parsed.route)) {
      navigate('dashboard');
      return;
    }

    state.route = parsed.route;
    state.param = parsed.param;
    syncCookie();
    if (window.scrollTo) window.scrollTo(0, 0);
    var restoreScroll = function () { if (restoreY && window.scrollTo) window.scrollTo(0, restoreY); };

    if (isAuthRoute(state.route)) {
      if (!state.guestConfig) {
        api('guest/comm/config', { noAuth: true }).then(function (r) { state.guestConfig = r.data; render(); }).catch(render);
      } else render();
      return;
    }

    var route = state.route;
    var cached = hasRouteData(route);
    state.routeError = null;
    state.loadingRoute = !cached;
    render();
    if (cached) restoreScroll();
    if (cached && route !== 'dashboard') {
      // 有缓存：先显示缓存，后台静默刷新（首页数据另按时间判断，避免每次切回首页都打 7 个接口）
      var dashStale = Date.now() - state.dashLoadedAt > DASH_STALE_MS;
      Promise.all([loadRouteData(route), dashStale ? loadDashboardData(true) : null])
        .then(function () { softRender(route); }, function () {});
      afterRouteLoaded();
      return;
    }
    if (cached) {
      if (Date.now() - state.dashLoadedAt > DASH_STALE_MS) refreshDashboardInBackground();
      afterRouteLoaded();
      return;
    }
    loadRouteData(route).then(function () {
      if (state.route !== route) return;
      state.loadingRoute = false;
      render();
      restoreScroll();
      afterRouteLoaded();
    }).catch(function (e) {
      if (state.route !== route) return;
      state.loadingRoute = false;
      state.routeError = (e && e.message) || '加载失败';
      render();
    });
  }

  function afterRouteLoaded() {
    // 路由数据就绪后：带参数的套餐/订单路由自动打开对应弹窗；其它页面检查是否有从支付页回来的待确认订单
    if (state.route === 'plan' && state.param) {
      var target = (state.plans || []).find(function (p) { return String(p.id) === String(state.param); });
      if (target) openPlanCheckoutSheet(target);
    } else if (state.route === 'order' && state.param) {
      openOrderDetailSheet(state.param);
    } else {
      resumePendingPayment();
    }
  }

  function boot() {
    applyAppearance();
    watchSystemTheme();
    try {
      var sp = new URLSearchParams(location.search);
      var code = sp.get('code');
      if (code) localStorage.setItem(INVITE_KEY, code);
    } catch (e) {}
    syncCookie();
    window.addEventListener('hashchange', onRouteChange);
    window.addEventListener('popstate', onHistoryPop);
    // 页面里的 <a href="#/..."> 也算站内点击跳转（回到顶部，不恢复滚动位置）
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest && e.target.closest('a[href^="#/"]');
      if (a) state.appNavAt = Date.now();
    }, true);
    // 首页数据（流量、到期、余额）：页面切回前台时超过 1 分钟就刷新，停留时每 5 分钟刷新一次
    document.addEventListener('visibilitychange', function () {
      if (document.hidden || isAuthRoute(state.route) || !state.sub) return;
      if (Date.now() - state.dashLoadedAt > DASH_STALE_MS) refreshDashboardInBackground();
    });
    setInterval(function () {
      if (document.hidden || isAuthRoute(state.route) || !state.sub || state.sheetOpen) return;
      if (Date.now() - state.dashLoadedAt >= DASH_AUTO_REFRESH_MS) refreshDashboardInBackground();
    }, 30000);
    setInterval(syncCookie, 5000);
    onRouteChange();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
