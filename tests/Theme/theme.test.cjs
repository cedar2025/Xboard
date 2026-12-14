const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');
const css = require('css-tree');

const root = path.resolve(__dirname, '../../theme/Xboard');
const read = name => fs.readFileSync(path.join(root, `${name}.blade.php`), 'utf8');
const readAsset = rel => fs.readFileSync(path.join(root, 'assets', rel), 'utf8');
const scripts = source => [...source.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(match => match[1]);
// 把 Blade 的 @json(...) 换成占位值；按括号配对找结尾，参数里可以再有括号，如 @json((int) ($x ?? 0))
const stubJson = (source, value = '"sample"') => {
  let out = '';
  let i = 0;
  for (let at; (at = source.indexOf('@json(', i)) !== -1;) {
    let depth = 0;
    let end = at + 5;
    for (; end < source.length; end++) {
      if (source[end] === '(') depth++;
      else if (source[end] === ')' && --depth === 0) break;
    }
    out += source.slice(i, at) + value;
    i = end + 1;
  }
  return out + source.slice(i);
};
const landingScript = scripts(read('landing')).find(script => script.includes('var TOKEN_KEY'));

async function guest(data, { hash = '', fail = false, token = null } = {}) {
  const dom = new JSDOM(read('landing'), { url: `https://example.test/${hash}`, runScripts: 'outside-only' });
  const { window } = dom;
  if (token) window.localStorage.setItem('VUE_NAIVE_ACCESS_TOKEN', token);
  window.fetch = async () => ({ ok: !fail, json: async () => ({ data }) });
  window.eval(landingScript);
  await new Promise(resolve => setImmediate(resolve));
  return dom;
}

async function mountSpa(hash = '#/dashboard', responses = {}, { token = 'Bearer abc' } = {}) {
  const html = read('dashboard')
    .replace(/@json\(\$theme_config\['background_url'\] \?\? ''\)/g, '""')
    .replace(/@json\(\$(\w+)\)/g, '"StarLink"')
    .replace(/\{\{[\s\S]*?\}\}/g, 'Xboard')
    .replace(/\{!![\s\S]*?!!\}/g, '');
  const dom = new JSDOM(html, { url: `https://example.test/${hash}`, runScripts: 'outside-only' });
  const { window } = dom;
  if (token) {
    window.localStorage.setItem('VUE_NAIVE_ACCESS_TOKEN', JSON.stringify({ value: token }));
  }
  window.matchMedia = () => ({ matches: false, addEventListener() {} });
  window.requestAnimationFrame = cb => setTimeout(cb, 0);
  const calls = [];
  window.fetch = async (url, init = {}) => {
    calls.push([url, (init.headers && init.headers.Authorization) || null]);
    const clean = String(url).split('?')[0];
    const key = Object.keys(responses).find(k => clean.endsWith(k));
    const body = key !== undefined ? responses[key] : null;
    if (body === null) {
      return { ok: false, status: 404, json: async () => ({ message: 'not mocked' }) };
    }
    return { ok: true, status: 200, json: async () => ({ data: body }) };
  };
  window.eval(readAsset('ios-qr.js'));
  window.eval(readAsset('ios-app.js'));
  for (let i = 0; i < 8; i++) await new Promise(resolve => setTimeout(resolve, 20));
  return { dom, calls };
}

test('shared CSS and client scripts parse', () => {
  css.parse(readAsset('ios-app.css'));
  new vm.Script(readAsset('ios-qr.js'));
  new vm.Script(readAsset('ios-app.js'));
  for (const name of ['dashboard', 'landing']) {
    for (const block of read(name).matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) {
      css.parse(block[1]);
    }
    for (let script of scripts(read(name))) {
      script = stubJson(script).replace(/\{\{[\s\S]*?\}\}/g, 'sample');
      new vm.Script(script);
    }
  }
});

test('landing base rules do not out-rank component spacing', () => {
  const style = read('landing').match(/<style>([\s\S]*?)<\/style>/)[1];
  const offenders = [];
  css.walk(css.parse(style), {
    visit: 'Rule',
    enter(rule) {
      const sets = rule.block.children.some(d => d.type === 'Declaration' && /^(margin|padding)/.test(d.property));
      if (!sets) return;
      for (const selector of rule.prelude.children) {
        let unwrapped = false;
        css.walk(selector, {
          enter(node) {
            if (node.type === 'PseudoClassSelector' && node.name === 'where') return css.walk.skip;
            if (node.type === 'IdSelector') unwrapped = true;
          }
        });
        if (unwrapped) offenders.push(css.generate(selector));
      }
    }
  });
  assert.deepEqual(offenders, []);
});

test('guest plan cards use real prices including zero and non-monthly periods', async () => {
  const dom = await guest([
    { id: 3, name: '月度', transfer_enable: 50, month_price: 1888, content: '<b>住宅 IP</b>', speed_limit: null, device_limit: 3 },
    { name: '季度', transfer_enable: 100, month_price: null, quarter_price: 5000, speed_limit: 100 },
    { name: '体验', transfer_enable: 1, onetime_price: 0, speed_limit: null, device_limit: null }
  ]);
  try {
    const rows = [...dom.window.document.querySelectorAll('.sl-plan-row')];
    assert.equal(rows.length, 3);
    assert.match(rows[0].textContent, /¥18\.88\/ 月/);
    assert.match(rows[0].textContent, /3 台/);
    assert.match(rows[0].textContent, /不限速/);
    assert.match(rows[1].textContent, /¥50\/ 季/);
    assert.match(rows[1].textContent, /100 Mbps/);
    assert.match(rows[2].textContent, /¥0\/ 一次性/);
    assert.match(rows[2].textContent, /不限设备数量/);
    assert.equal(dom.window.document.querySelector('#sl-plans-body').getAttribute('aria-busy'), 'false');
    assert.equal(rows[0].querySelector('a').getAttribute('href'), '/#/plan/3');
    assert.equal(rows[1].querySelector('a').getAttribute('href'), '/#/plan');
  } finally { dom.window.close(); }
});

test('plan descriptions and names cannot inject executable markup', async () => {
  const dom = await guest([{ id: '1" onclick="x', name: '<img src=x onerror=alert(1)>', month_price: 100,
    content: '<script>alert(1)</script><img src=x onerror=alert(1)><p>说明</p>' }]);
  try {
    const row = dom.window.document.querySelector('.sl-plan-row');
    assert.equal(row.querySelectorAll('img,script,iframe').length, 0);
    assert.match(row.textContent, /说明/);
    assert.equal(row.querySelector('a').getAttribute('href'), '/#/plan');
    assert.equal(row.querySelector('a').hasAttribute('onclick'), false);
  } finally { dom.window.close(); }
});

test('empty and failed guest APIs show explicit states', async () => {
  for (const fail of [false, true]) {
    const dom = await guest([], { fail });
    try {
      assert.match(dom.window.document.querySelector('#sl-plans-body').textContent, fail ? /加载失败/ : /暂无在售/);
      assert.equal(dom.window.document.querySelector('#sl-plans-body').getAttribute('aria-busy'), 'false');
    } finally { dom.window.close(); }
  }
});

test('guest hash navigation boots the iOS SPA once without faking a login cookie', async () => {
  const dom = await guest([]);
  try {
    const { window } = dom;
    const footer = window.document.createElement('div');
    footer.setAttribute('style', 'text-align:center');
    window.document.body.appendChild(footer);
    window.location.hash = '#/login';
    window.dispatchEvent(new window.HashChangeEvent('hashchange'));
    window.location.hash = '#/plan';
    window.dispatchEvent(new window.HashChangeEvent('hashchange'));
    assert.equal(window.document.querySelectorAll('#app').length, 1);
    const app = window.document.querySelector('#app');
    assert.equal(app.previousElementSibling.id, 'sl-landing');
    assert.ok(app.compareDocumentPosition(footer) & window.Node.DOCUMENT_POSITION_FOLLOWING);
    const loadedScripts = [...window.document.querySelectorAll('script[src]')].map(s => s.getAttribute('src'));
    assert.ok(loadedScripts.some(src => src.includes('/ios-qr.js')));
    assert.ok(loadedScripts.some(src => src.includes('/ios-app.js')));
    assert.equal(window.document.querySelector('#sl-landing').style.display, 'none');
    assert.equal(window.document.body.classList.contains('sl-landing-page'), false);
    assert.doesNotMatch(window.document.cookie, /sl_logged_in=1/);
  } finally { dom.window.close(); }
});

test('authenticated guest-shell entry opens the iOS SPA directly', async () => {
  const dom = await guest([], { token: JSON.stringify({ value: 'test-token' }) });
  try {
    assert.ok(dom.window.document.querySelector('#app'));
    assert.match(dom.window.document.cookie, /sl_logged_in=1/);
  } finally { dom.window.close(); }
});

const GB = 1024 ** 3;

test('iOS SPA dashboard renders subscription wallet, traffic, invite and draggable liquid dock', async () => {
  const { dom, calls } = await mountSpa('#/dashboard', {
    'user/getSubscribe': { plan_id: 7, plan: { name: '<img src=x onerror=alert(1)>月付' }, expired_at: null, u: 1 * GB, d: 3 * GB, transfer_enable: 100 * GB, reset_day: 5, subscribe_url: 'https://example.test/s/abc' },
    'user/info': { email: 'user@example.test', balance: 1280, commission_balance: 300, remind_expire: 1, remind_traffic: 1 },
    'user/invite/fetch': { codes: [{ code: 'INV123' }], stat: [4, 1000, 0, 15, 1250] },
    'user/notice/fetch': [],
    'user/server/fetch': [{ id: 1, name: '日本住宅 IP', type: 'vless', rate: '1.0', is_online: true }],
    'user/comm/config': { currency_symbol: '¥', withdraw_methods: ['支付宝'], withdraw_close: 0 },
    'user/getStat': [0, 0, 4]
  });
  try {
    const doc = dom.window.document;
    const appText = doc.querySelector('#app').textContent;
    assert.equal(doc.querySelectorAll('#app img').length, 0);
    assert.match(appText, /<img src=x onerror=alert\(1\)>月付/);
    assert.match(appText, /1\.00 GB/);
    assert.match(appText, /4\.00 GB/);
    assert.match(appText, /4 人/);
    assert.match(appText, /¥12\.50/);
    assert.ok(calls.every(c => c[1] === 'Bearer abc'));

    const dock = doc.getElementById('sl-liquid-dock');
    assert.ok(dock, 'mobile floating liquid dock must exist');
    assert.ok(dock.querySelector('.liquid-lens'), 'liquid lens indicator must exist');
    assert.equal(dock.querySelectorAll('.liquid-tab').length, 5);
  } finally { dom.window.close(); }
});

test('iOS QR generator outputs valid inline SVG without external dependencies', () => {
  const { window } = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only' });
  window.eval(readAsset('ios-qr.js'));
  const svg = window.SLQR.toSvg('https://example.test/s/preview-token', 180);
  assert.match(svg, /^<svg[^>]+width="180"/);
  assert.match(svg, /<path d="M/);

  // Version 7+ (145 chars -> 45x45 + 8 quiet zone = viewBox 53) must keep (6,22) and (22,6) alignment centers
  const v7 = window.SLQR.toSvg('https://qr.alipay.com/' + 'a'.repeat(120), 200);
  assert.match(v7, /viewBox="0 0 53 53"/);
  assert.match(v7, /M26,10h1v1h-1z/, 'alignment center (6,22) shifted by pad=4 must be dark');
  assert.match(v7, /M10,26h1v1h-1z/, 'alignment center (22,6) shifted by pad=4 must be dark');
  window.close();
});

test('knowledge base renders Markdown safely and profile formats ISO session timestamps', async () => {
  const { dom } = await mountSpa('#/knowledge', {
    'user/knowledge/fetch': {
      '开始使用': [{
        id: 1,
        category: '开始使用',
        title: '快速开始',
        updated_at: 1732500000,
        body: '## 快速开始\n\n> 请先登录 **仪表盘**\n\n- 点击 [教程](#)\n- 运行 `<script>alert(1)</script>`'
      }]
    }
  });
  try {
    const doc = dom.window.document;
    doc.querySelector('[data-kb-id="1"]').click();
    const prose = doc.querySelector('.sl-prose');
    assert.ok(prose);
    assert.ok(prose.querySelector('h2'));
    assert.ok(prose.querySelector('blockquote'));
    assert.ok(prose.querySelector('strong'));
    assert.equal(prose.querySelectorAll('script').length, 0);
    assert.ok(prose.querySelector('[data-dead-doc-link="1"]'));
    dom.window.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape' }));
    assert.equal(doc.getElementById('sl-sheet-backdrop'), null);
  } finally { dom.window.close(); }
});

test('dashboard export uses same-origin HTTPS path when subscribe_url is plain HTTP', async () => {
  const { dom, calls } = await mountSpa('#/dashboard', {
    'user/getSubscribe': { plan_id: 1, plan: { name: '月付' }, u: 0, d: 0, transfer_enable: 100 * GB, subscribe_url: 'http://8.138.59.73:8089/s/token123' },
    'user/info': { email: 'u@test.com', balance: 0, commission_balance: 0 },
    'user/invite/fetch': { codes: [], stat: [0, 0, 0, 10, 0] },
    'user/notice/fetch': [{ id: 1, title: '公告', content: '很长一段公告内容'.repeat(20), updated_at: 1732500000 }],
    'user/server/fetch': [],
    'user/comm/config': { currency_symbol: '¥' },
    'user/getStat': [0, 0, 0]
  });
  try {
    const doc = dom.window.document;
    assert.ok(doc.querySelector('.sl-stack-col'));
    // 首页公告在 PR #12 改成了紧凑公告条
    assert.ok(doc.getElementById('sl-notice-bar'));
    doc.querySelector('[data-action="export-yaml"]').click();
    await new Promise(resolve => setTimeout(resolve, 30));
    assert.ok(calls.some(c => String(c[0]).startsWith('https://example.test/s/token123?flag=meta')));
  } finally { dom.window.close(); }
});

test('order checkout renders image payment icons cleanly and lets user switch payment method after clicking pay', async () => {
  const { dom } = await mountSpa('#/order/TR123', {
    'user/order/fetch': [],
    'user/order/detail': {
      trade_no: 'TR123',
      status: 0,
      total_amount: 1788,
      surplus_amount: 100,
      created_at: 1732500000,
      plan: { name: '月付50G' }
    },
    'user/order/getPaymentMethod': [
      { id: 1, name: '支付宝', icon: 'https://example.test/alipay.png', handling_fee_fixed: 0, handling_fee_percent: 0 },
      { id: 2, name: '支付宝-备用', icon: '💙', handling_fee_fixed: 0, handling_fee_percent: 2 }
    ],
    'user/order/checkout': null
  });
  try {
    const doc = dom.window.document;
    // Verify image icon is rendered as <img>, never raw URL text
    const img = doc.querySelector('.sl-pay-icon-img');
    assert.ok(img);
    assert.equal(img.getAttribute('src'), 'https://example.test/alipay.png');
    assert.doesNotMatch(doc.getElementById('sl-sheet-backdrop').textContent, /https:\/\/example\.test\/alipay\.png/);
    assert.match(doc.getElementById('sl-sheet-backdrop').textContent, /旧套餐折抵/);

    // Mock checkout returning QR code (type: 0) and verify back-to-methods button works
    dom.window.fetch = async (url) => {
      if (String(url).includes('order/checkout')) {
        return { ok: true, status: 200, json: async () => ({ type: 0, data: 'https://qr.alipay.com/bax123' }) };
      }
      return { ok: true, status: 200, json: async () => ({ data: 0 }) };
    };
    doc.getElementById('sl-pay-now').click();
    await new Promise(resolve => setTimeout(resolve, 30));
    assert.ok(doc.getElementById('sl-pay-back'), 'must provide button to return and change payment method');
    assert.ok(doc.getElementById('sl-pay-cancel'), 'must provide cancel button on QR screen');
    doc.getElementById('sl-pay-back').click();
    assert.ok(doc.getElementById('sl-pay-now'), 'clicking back must restore payment method selector');
  } finally { dom.window.close(); }
});

test('liquid glass dock persists across route changes without resetting lens to left', async () => {
  const { dom } = await mountSpa('#/node', {
    'user/server/fetch': [],
    'user/plan/fetch': []
  });
  try {
    const doc = dom.window.document;
    const dock = doc.getElementById('sl-liquid-dock');
    const lens = dock.querySelector('.liquid-lens');
    assert.equal(dock.dataset.active, '2');
    assert.match(lens.style.transform, /200%|120px/);

    // Simulate navigating to #/plan (index 1) and verify same DOM node persists without recreation
    dom.window.location.hash = '#/plan';
    dom.window.dispatchEvent(new dom.window.HashChangeEvent('hashchange'));
    await new Promise(resolve => setTimeout(resolve, 30));
    assert.equal(doc.getElementById('sl-liquid-dock'), dock, 'dock DOM node must not be recreated on route change');
    assert.equal(dock.dataset.active, '1');
    assert.match(lens.style.transform, /60px/);
  } finally { dom.window.close(); }
});

test('knowledge base renders GFM tables, images, bare URLs, ordered list starts, dedented code blocks, and cross-doc links', async () => {
  const { dom } = await mountSpa('#/knowledge', {
    'user/knowledge/fetch': {
      '新手入门': [{
        id: 10,
        category: '新手入门',
        title: '快速开始：获取订阅链接',
        updated_at: 1732500000,
        body: [
          '| 地区 | 月费 | 速率 |',
          '|:---|---:|:---:|',
          '| 日本 | ¥50 | 1Gbps |',
          '',
          '![IP检测示意图](https://cdn.example.test/ip.png?a=1&b=2)',
          '',
          '访问 https://ping0.cc/ 检查结果，或阅读 [iOS 使用教程（Shadowrocket）](#) 以及《Android 使用教程（FlClash）》。',
          '',
          '1. 第一步下载',
          '',
          '```conf',
          '   https://blog.sp1128.top/assets/store-shadowrocket.conf',
          '   ',
          '```',
          '',
          '3. 第三步导入'
        ].join('\n')
      }],
      'iOS': [{
        id: 20,
        category: 'iOS',
        title: 'iOS 使用教程（Shadowrocket）',
        updated_at: 1732500000,
        body: '## Shadowrocket 正文'
      }],
      'Android': [{
        id: 30,
        category: 'Android',
        title: 'Android 使用教程（FlClash）',
        updated_at: 1732500000,
        body: '## FlClash 正文'
      }]
    }
  });
  try {
    const doc = dom.window.document;
    doc.querySelector('[data-kb-id="10"]').click();
    const sheet = doc.querySelector('.ios-sheet');
    assert.ok(sheet.classList.contains('ios-sheet-wide'));
    const prose = doc.querySelector('.sl-prose');

    // GFM table with alignments
    const table = prose.querySelector('.sl-table-wrap table');
    assert.ok(table);
    assert.equal(table.querySelectorAll('thead th').length, 3);
    assert.equal(table.querySelectorAll('tbody td').length, 3);
    assert.match(table.querySelectorAll('thead th')[1].getAttribute('style') || '', /text-align:\s*right/);
    assert.match(table.querySelectorAll('thead th')[2].getAttribute('style') || '', /text-align:\s*center/);

    // Markdown image rendered cleanly without leftover '!' or corrupted href
    const img = prose.querySelector('img');
    assert.ok(img);
    assert.equal(img.getAttribute('src'), 'https://cdn.example.test/ip.png?a=1&b=2');
    assert.equal(img.getAttribute('alt'), 'IP检测示意图');
    assert.doesNotMatch(prose.textContent, /!\s*\[|!https:/);

    // Bare URL auto-linked cleanly
    const autoLink = Array.from(prose.querySelectorAll('a')).find(a => a.getAttribute('href') === 'https://ping0.cc/');
    assert.ok(autoLink);

    // Dedented code block with trimmed trailing whitespace-only lines
    const preCode = prose.querySelector('pre code');
    assert.ok(preCode);
    assert.equal(preCode.textContent, 'https://blog.sp1128.top/assets/store-shadowrocket.conf');

    // Interrupted ordered list preserves start="3"
    const ols = prose.querySelectorAll('ol');
    assert.equal(ols.length, 2);
    assert.equal(ols[0].getAttribute('start'), null);
    assert.equal(ols[1].getAttribute('start'), '3');

    // Cross-document [Title](#) opens matching article
    const iosLink = prose.querySelector('[data-dead-doc-link="1"]');
    assert.ok(iosLink);
    iosLink.click();
    assert.match(doc.querySelector('.ios-sheet-body').textContent, /Shadowrocket 正文/);

    // Back to article 10 and test 《Title》 jump
    doc.getElementById('sl-sheet-close').click();
    doc.querySelector('[data-kb-id="10"]').click();
    const bookJump = doc.querySelector('[data-kb-jump="30"]');
    assert.ok(bookJump);
    bookJump.click();
    assert.match(doc.querySelector('.ios-sheet-body').textContent, /FlClash 正文/);
  } finally { dom.window.close(); }
});

test('knowledge HTML body is sanitized with an allowlist', async () => {
  const payloads = [
    '<p>正文<a href="java\tscript:alert(1)">tab</a></p>',
    '<p><a href="https://example.com/doc" onclick="x()">外链</a><a href="#/knowledge/2">站内</a></p>',
    '<p><form action="javascript:alert(1)"><button formaction="javascript:alert(2)">提交</button></form></p>',
    '<p><svg><a xlink:href="javascript:alert(3)"><text>svg</text></a></svg></p>',
    '<p><img src="x" onerror="alert(4)"><img src="https://example.com/a.png"></p>',
    '<p><details open ontoggle="alert(5)"><summary>展开</summary>内容</details></p>',
    '<p style="color:red">红字</p><p style="background:url(https://evil.test/x)">背景</p>'
  ].join('');
  const { dom } = await mountSpa('#/knowledge', {
    'user/knowledge/fetch': {
      '开始使用': [{ id: 1, category: '开始使用', title: '安全测试', updated_at: 1732500000, body: payloads }]
    }
  });
  try {
    const doc = dom.window.document;
    doc.querySelector('[data-kb-id="1"]').click();
    const prose = doc.querySelector('.sl-prose');
    assert.ok(prose);
    for (const el of prose.querySelectorAll('*')) {
      for (const attr of Array.from(el.attributes)) {
        assert.ok(!/^on/i.test(attr.name), `event handler kept: ${attr.name}`);
        assert.ok(!/javascript:/i.test(attr.value.replace(/\s+/g, '')), `javascript url kept: ${attr.name}=${attr.value}`);
      }
    }
    assert.equal(prose.querySelectorAll('form,button,svg,details').length, 0);
    const external = prose.querySelector('a[href="https://example.com/doc"]');
    assert.ok(external);
    assert.equal(external.getAttribute('target'), '_blank');
    assert.equal(external.getAttribute('rel'), 'noopener noreferrer');
    const internal = prose.querySelector('a[href="#/knowledge/2"]');
    assert.ok(internal);
    assert.equal(internal.getAttribute('target'), null);
    assert.equal(prose.querySelectorAll('img[src="x"]').length, 0);
    assert.ok(prose.querySelector('img[src="https://example.com/a.png"]'));
    assert.ok(/展开/.test(prose.textContent));
    const styled = Array.from(prose.querySelectorAll('p[style]')).map(p => p.getAttribute('style'));
    assert.deepEqual(styled, ['color:red']);
  } finally { dom.window.close(); }
});
