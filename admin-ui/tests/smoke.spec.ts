import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import { vpsFetch } from './vps-fixture';

// 用接口桩把页面跑起来，检查：能渲染、没有脚本错误、关键操作发出的请求参数与旧后台约定一致。


/** 新后台的下拉是 Ark UI 组件：点开触发按钮，再点对应的选项 */
async function pick(trigger: Locator, value: string) {
  await trigger.click();
  await trigger.page().locator(`[data-scope=select][data-part=content][data-state=open] [data-part=item][data-value="${value}"]`).click();
}

/** 日期时间选择：点开日历，翻到对应月份点日期，再点时、分，最后点确定 */
async function pickDateTime(trigger: Locator, date: string, hour: number, minute: number) {
  const page = trigger.page();
  await trigger.click();
  const pop = page.locator('[data-scope=date-picker][data-part=content][data-state=open]');
  const cell = pop.locator(`[data-part=table-cell-trigger][data-value="${date}"]:not([data-outside-range])`);
  for (let i = 0; i < 3 && !(await cell.count()); i++) await pop.locator('[data-part=next-trigger]').first().click();
  await cell.click();
  await pop.locator('.pk-time-col[aria-label="时"] button', { hasText: new RegExp(`^${String(hour).padStart(2, '0')}$`) }).click();
  await pop.locator('.pk-time-col[aria-label="分"] button', { hasText: new RegExp(`^${String(minute).padStart(2, '0')}$`) }).click();
  await pop.getByRole('button', { name: '确定' }).click();
}

const NOW = Math.floor(Date.now() / 1000);

const users = [
  {
    id: 7, email: 'alice@example.com', uuid: 'u-7', token: 't7', invite_user_id: 2, invite_user: { id: 2, email: 'boss@example.com' },
    plan_id: 1, plan: { id: 1, name: '标准套餐' }, group_id: 1, group: { id: 1, name: '基础组' },
    transfer_enable: 100 * 1024 ** 3, u: 3 * 1024 ** 3, d: 7 * 1024 ** 3, speed_limit: null, device_limit: 3, online_count: 1,
    banned: 0, is_admin: 0, is_staff: 0, expired_at: NOW + 30 * 86400, balance: 12.5, commission_balance: 3, commission_type: 0,
    commission_rate: null, discount: null, remarks: '老客户', t: NOW - 60, last_login_at: NOW - 3600, next_reset_at: null, last_reset_at: null,
    subscribe_url: 'https://example.com/s/t7', created_at: NOW - 86400 * 40, updated_at: NOW,
  },
  {
    id: 8, email: 'bob@example.com', uuid: 'u-8', token: 't8', invite_user_id: null, invite_user: null,
    plan_id: null, plan: null, group_id: null, group: null, transfer_enable: 0, u: 0, d: 0, speed_limit: null, device_limit: null, online_count: 0,
    banned: 1, is_admin: 0, is_staff: 0, expired_at: null, balance: 0, commission_balance: 0, commission_type: 0,
    commission_rate: null, discount: null, remarks: null, t: null, last_login_at: null, next_reset_at: null, last_reset_at: null,
    subscribe_url: 'https://example.com/s/t8', created_at: NOW - 86400, updated_at: NOW,
  },
];

const orders = [
  { id: 1, user_id: 7, plan_id: 1, plan: { id: 1, name: '标准套餐' }, trade_no: 'aaaaaaaaaaaaaaaa1111', period: 'month_price', type: 1, status: 0, total_amount: 2500, commission_balance: 0, commission_status: 0, invite_user_id: null, created_at: NOW - 600, updated_at: NOW },
  { id: 2, user_id: 7, plan_id: 1, plan: { id: 1, name: '标准套餐' }, trade_no: 'bbbbbbbbbbbbbbbb2222', period: 'year_price', type: 2, status: 3, total_amount: 20000, commission_balance: 2000, commission_status: 0, invite_user_id: 2, created_at: NOW - 7200, updated_at: NOW },
];

const plans = [
  { id: 1, name: '标准套餐', group_id: 1, group: { id: 1, name: '基础组' }, prices: { monthly: 25, yearly: 200 }, transfer_enable: 100, speed_limit: null, device_limit: 3,
    capacity_limit: null, reset_traffic_method: null, tags: ['热门'], content: '', show: true, sell: true, renew: true, sort: 1, users_count: 5, active_users_count: 4 },
];

const nodes = [
  { id: 11, type: 'vless', name: '香港 01', code: null, host: 'hk1.example.com', port: 443, server_port: 443, group_ids: ['1'], groups: [{ id: 1, name: '基础组' }],
    route_ids: [], parent_id: null, machine_id: 3, tags: ['IPLC'], rate: '1', show: 1, enabled: true, sort: 1, u: 1024 ** 3, d: 2 * 1024 ** 3, transfer_enable: null,
    online: 6, is_online: 1, available_status: 2, last_check_at: NOW - 30, last_push_at: NOW - 30,
    rate_time_enable: false, rate_time_ranges: [], custom_outbounds: [], custom_routes: [], cert_config: null,
    protocol_settings: { tls: 1, network: 'ws', network_settings: { path: '/ws' }, flow: '', fixed_uuid: 'fixed-uuid-1', tls_settings: { server_name: 'hk1.example.com', allow_insecure: false, ech: { enabled: false } } } },
  { id: 12, type: 'trojan', name: '日本 02', code: 'jp2', host: 'jp2.example.com', port: 8443, server_port: 8443, group_ids: ['1'], groups: [{ id: 1, name: '基础组' }],
    route_ids: [], parent_id: 11, machine_id: null, tags: [], rate: '1.5', show: 0, enabled: true, sort: 2, u: 0, d: 0, transfer_enable: 0,
    online: 0, is_online: 0, available_status: 0, last_check_at: null, last_push_at: null },
];

const machines = [
  { id: 3, name: '香港机房 A', notes: 'CN2', is_active: true, last_seen_at: NOW - 20, servers_count: 1, created_at: NOW - 86400,
    load_status: { cpu: 37.5, mem: { total: 8 * 1024 ** 3, used: 6 * 1024 ** 3 }, disk: { total: 100 * 1024 ** 3, used: 20 * 1024 ** 3 }, updated_at: NOW - 20 } },
];

const routes = [{ id: 5, remarks: '屏蔽广告', match: ['geosite:category-ads-all'], action: 'block', action_value: null }];

const tickets = [
  { id: 31, user_id: 7, subject: '节点连不上', level: 2, status: 0, reply_status: 0, user: users[0], created_at: NOW - 7200, updated_at: NOW - 600 },
  { id: 32, user_id: 8, subject: '发票开具', level: 0, status: 1, reply_status: 1, user: users[1], created_at: NOW - 86400, updated_at: NOW - 80000 },
];
const notices = [
  { id: 41, title: '春节活动', content: '**全场八折**', img_url: null, tags: ['活动'], show: true, sort: 1, created_at: NOW - 86400, updated_at: NOW },
  { id: 42, title: '维护通知', content: '今晚维护', img_url: null, tags: [], show: false, sort: 2, created_at: NOW - 3600, updated_at: NOW },
];
const knowledge = [
  { id: 51, title: 'Windows 教程', category: '使用教程', show: true, updated_at: NOW - 3600 },
  { id: 52, title: '常见问题', category: '帮助', show: false, updated_at: NOW - 7200 },
];
const coupons = [
  { id: 61, code: 'NEWYEAR', name: '新年券', type: 2, value: 20, show: true, limit_use: 100, limit_use_with_user: 1, limit_plan_ids: ['1'], limit_period: ['monthly'], started_at: NOW - 86400, ended_at: NOW + 86400 * 6, created_at: NOW - 86400, effect: { orders: 38, paid: 91200, discount: 22800, users: 35, new_orders: 29 } },
  { id: 62, code: 'VIP50', name: '老客回归券', type: 1, value: 500, show: true, limit_use: null, limit_use_with_user: 1, limit_plan_ids: [], limit_period: [], started_at: NOW - 86400 * 10, ended_at: NOW + 86400 * 20, created_at: NOW - 86400 * 10, effect: { orders: 0, paid: 0, discount: 0, users: 0, new_orders: 0 } },
];

const timelineMock = [
  { type: 'admin', at: NOW - 600, title: 'admin@example.com 批量操作', detail: '延长到期 7 天', tone: 'warning', ref: null },
  { type: 'mail', at: NOW - 3600, title: '收到邮件：您的订阅将在 3 天后到期', detail: '', tone: 'neutral', ref: null },
  { type: 'ticket', at: NOW - 86400, title: '提交工单：香港节点晚上很慢', detail: '已回复', tone: 'warning', ref: '12' },
  { type: 'traffic_reset', at: NOW - 3 * 86400, title: '流量清零：按月重置', detail: '清零前已用 182.4 GB', tone: 'info', ref: null },
  { type: 'commission', at: NOW - 5 * 86400, title: '获得邀请佣金 ¥3.00', detail: '被邀请人 #30 下单 ¥30.00', tone: 'success', ref: 'T2' },
  { type: 'order', at: NOW - 12 * 86400, title: '续费 · 标准套餐 · 季付', detail: '¥88.00 · 已付款 · 用了优惠券，优惠 ¥12.00', tone: 'success', ref: '2026120209301158842' },
  { type: 'order', at: NOW - 40 * 86400, title: '新购 · 标准套餐 · 月付', detail: '¥30.00 · 已付款', tone: 'success', ref: '2026110509301158842' },
  { type: 'register', at: NOW - 40 * 86400 - 600, title: '注册账号', detail: '通过邀请注册（邀请人 #2）', tone: 'accent', ref: null },
];

function monthlyMock(year: number) {
  const thisYear = new Date().getFullYear();
  const months = year === thisYear ? new Date().getMonth() + 1 : 12;
  return Array.from({ length: months }, (_, i) => {
    const income = 2_800_000 + i * 180_000 + ((i * 37) % 5) * 90_000;
    const commission = Math.round(income * 0.08);
    return {
      month: `${year}-${String(i + 1).padStart(2, '0')}`, income, new: Math.round(income * 0.42), renew: Math.round(income * 0.46), upgrade: Math.round(income * 0.05), reset: Math.round(income * 0.07),
      orders: 610 + i * 21, paying_users: 540 + i * 18, first_payers: 160 + (i % 4) * 12, registered: 420 + (i % 5) * 30, discount: 120_000 + i * 4000, balance: 60_000 + i * 2500, commission, net: income - commission,
    };
  });
}

const schedulesMock = [
  { id: 3, subject: '【星链加速】双十二续费 8 折，今晚 0 点截止', content: '您好，{{user.email}}……', scope: 'filtered', scope_text: '按筛选条件：到期时间 7 天内（发送时重新计算）', send_at: NOW + 5 * 3600, status: 0, sent_count: 0, error: null, admin_email: 'admin@example.com', created_at: NOW - 600 },
  { id: 2, subject: '【星链加速】新节点上线：日本大阪 IPLC', content: '新节点已上线', scope: 'all', scope_text: '全部用户', send_at: NOW - 86400, status: 2, sent_count: 1284, error: null, admin_email: 'admin@example.com', created_at: NOW - 2 * 86400 },
  { id: 1, subject: '【星链加速】周末维护通知', content: '维护', scope: 'all', scope_text: '全部用户', send_at: NOW - 3 * 86400, status: 3, sent_count: 0, error: null, admin_email: 'admin@example.com', created_at: NOW - 4 * 86400 },
];
const giftTemplates = [
  { id: 71, name: '新人礼包', description: null, type: 1, status: true, conditions: [], rewards: { balance: 1000, transfer_enable: 10 * 1024 ** 3, random_rewards: [] }, limits: [], special_config: [], icon: null, background_image: null, theme_color: '#1890ff', sort: 0, created_at: NOW, updated_at: NOW },
];

function analyticsOverview(startDate: string, endDate: string) {
  const days: Array<{ date: string; new: number; renew: number; upgrade: number; reset: number }> = [];
  const d = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  for (let i = 0; d <= end; i++, d.setDate(d.getDate() + 1)) {
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    days.push({ date, new: 52000 + Math.round(Math.sin(i / 3) * 12000) + i * 600, renew: 38000 + Math.round(Math.cos(i / 4) * 9000) + i * 400, upgrade: 9000 + (i % 5) * 2000, reset: 6000 + (i % 7) * 1200 });
  }
  const summary = (k: number) => ({ income: Math.round(3842000 * k), order_count: Math.round(1530 * k), paying_users: Math.round(1286 * k), arpu: 2988, registered: Math.round(2010 * k), converted: Math.round(436 * k), conversion_rate: 21.7 + (1 - k) * 10, commission: Math.round(312000 * k), commission_rate: 8.1, renewed: Math.round(281 * k), churned: Math.round(131 * k), renewal_rate: 68.2 - (1 - k) * 20 });
  return {
    current: summary(1), previous: summary(0.89), daily: days,
    by_plan: [
      { plan_id: 1, name: '标准套餐', period: 'monthly', amount: 1421000, count: 568 },
      { plan_id: 2, name: '高级套餐', period: 'quarterly', amount: 1006000, count: 201 },
      { plan_id: 3, name: '住宅 IP', period: 'monthly', amount: 693000, count: 231 },
      { plan_id: 1, name: '标准套餐', period: 'yearly', amount: 486000, count: 27 },
      { plan_id: null, name: '流量重置包', period: 'reset_traffic', amount: 236000, count: 236 },
    ],
    by_payment: [
      { payment_id: 1, name: '支付宝', amount: 2728000, count: 1102 },
      { payment_id: 2, name: 'USDT', amount: 845000, count: 301 },
      { payment_id: null, name: '余额或后台开通', amount: 269000, count: 127 },
    ],
  };
}

function analyticsRetention() {
  const days = Array.from({ length: 30 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { date, count: Math.round(6 + Math.abs(Math.sin(i * 1.7)) * 22 + (i % 7 === 0 ? 14 : 0)) };
  });
  const month = (k: number) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  return {
    calendar: { days, within_7: 96, within_7_remind: 81 },
    cohorts: [
      { month: month(5), users: 388, rates: { 1: 74.2, 2: 61.3, 3: 55.9, 6: 41.0 }, eligible: { 1: 388, 2: 388, 3: 388, 6: 120 } },
      { month: month(4), users: 412, rates: { 1: 71.4, 2: 58.0, 3: 49.3, 6: null }, eligible: { 1: 412, 2: 412, 3: 412, 6: 0 } },
      { month: month(3), users: 468, rates: { 1: 69.0, 2: 55.1, 3: 47.8, 6: null }, eligible: { 1: 468, 2: 468, 3: 300, 6: 0 } },
      { month: month(2), users: 503, rates: { 1: 72.6, 2: 57.4, 3: null, 6: null }, eligible: { 1: 503, 2: 260, 3: 0, 6: 0 } },
      { month: month(1), users: 476, rates: { 1: 70.1, 2: null, 3: null, 6: null }, eligible: { 1: 240, 2: 0, 3: 0, 6: 0 } },
      { month: month(0), users: 221, rates: { 1: null, 2: null, 3: null, 6: null }, eligible: { 1: 0, 2: 0, 3: 0, 6: 0 } },
    ],
  };
}

const churnRows = [
  { id: 201, email: 'li***@gmail.com', plan_id: 2, plan_name: '高级套餐', expired_at: NOW - 3 * 86400, total_paid: 35600, paid_count: 4, last_paid_at: NOW - 95 * 86400 },
  { id: 202, email: 'wang@qq.com', plan_id: 1, plan_name: '标准套餐', expired_at: NOW - 5 * 86400, total_paid: 15000, paid_count: 6, last_paid_at: NOW - 35 * 86400 },
  { id: 203, email: 'chen@outlook.com', plan_id: 3, plan_name: '住宅 IP', expired_at: NOW - 9 * 86400, total_paid: 8800, paid_count: 1, last_paid_at: NOW - 39 * 86400 },
  { id: 204, email: 'zhao@163.com', plan_id: null, plan_name: null, expired_at: NOW - 12 * 86400, total_paid: 4500, paid_count: 1, last_paid_at: NOW - 42 * 86400 },
];


function analyticsFunnel(startDate: string, endDate: string) {
  const days = Math.round((Number(new Date(endDate)) - Number(new Date(startDate))) / 86400000) + 1;
  return {
    groups: {
      all: { registered: 486, paid: 172, paid_7d: 131, repeat: 64 },
      invite: { registered: 138, paid: 61, paid_7d: 49, repeat: 27 },
      organic: { registered: 348, paid: 111, paid_7d: 82, repeat: 37 },
    },
    median_days_to_first: 0.4,
    same_day_share: 58.1,
    daily: Array.from({ length: days }, (_, i) => ({ date: startDate, registered: 10 + (i % 7), converted: 3 + (i % 4) })),
  };
}

function serverTrend() {
  const hourStart = NOW - (NOW % 3600) - 23 * 3600;
  const wave = (base: number, amp: number) => Array.from({ length: 24 }, (_, i) => Math.round(base + amp * Math.sin(((i + 6) / 24) * Math.PI * 2) + amp));
  const days = (base: number) => Array.from({ length: 14 }, (_, i) => Math.round((base + ((i * 37) % 11) * base * 0.08) * 1024 ** 3));
  const node = (o: Partial<Record<string, unknown>>) => ({
    type: 'vless', parent_id: null, enabled: true, is_online: 1, last_check_at: NOW - 20, samples_7d: 2016, offline_minutes_7d: 0,
    u: 0, d: 0, transfer_enable: 0, ...o,
  });
  const mk = (id: number, name: string, base: number, onl: number, extra: Record<string, unknown> = {}) => {
    const t14 = days(base);
    return node({ id, name, online: onl, online_24h: wave(onl * 0.6, onl * 0.35), traffic_14d: t14, traffic_today: t14[13], traffic_7d: t14.slice(7).reduce((a, b) => a + b, 0), traffic_month: t14.reduce((a, b) => a + b, 0), ...extra });
  };
  return {
    hour_start: hourStart,
    day_start: NOW - (NOW % 86400) - 13 * 86400,
    nodes: [
      mk(1, '香港 01 · IPLC', 180, 62, { u: 300 * 1024 ** 3, d: 1620 * 1024 ** 3, transfer_enable: 2048 * 1024 ** 3 }),
      mk(2, '日本 东京 02', 120, 41, { offline_minutes_7d: 35 }),
      mk(3, '美国 洛杉矶 住宅', 60, 18, { type: 'trojan', u: 80 * 1024 ** 3, d: 300 * 1024 ** 3, transfer_enable: 1024 * 1024 ** 3 }),
      mk(4, '新加坡 03', 75, 0, { is_online: 0, last_check_at: NOW - 2 * 3600, offline_minutes_7d: 185, online_24h: [...wave(12, 6).slice(0, 22), null, null] }),
      mk(5, '香港 01 · 备用端口', 30, 62, { parent_id: 1, type: 'vmess' }),
    ],
  };
}

const alertsMock = [
  { key: 'server_offline', level: 'danger', title: '1 个节点掉线', detail: '启用中的主节点超过 10 分钟没有心跳。', count: 1, link: '/server-trend', items: ['新加坡 03（2 小时前掉线）'] },
  { key: 'server_traffic', level: 'warning', title: '1 个节点流量将用完', detail: '已用流量达到节点流量上限的 90%，用完后节点会被停用。', count: 1, link: '/server-trend', items: ['香港 01 · IPLC 已用 94%'] },
  { key: 'mail_failed', level: 'warning', title: '近 24 小时 3 封邮件发送失败', detail: '共发送 128 封。验证码邮件失败会直接导致用户无法注册。', count: 3, link: '/mail-log', items: [] },
  { key: 'ticket_waiting', level: 'warning', title: '2 个工单超过 24 小时未回复', detail: '', count: 2, link: '/tickets', items: [] },
  { key: 'commission_pending', level: 'info', title: '5 笔佣金待确认', detail: '已关闭佣金自动确认，需要手动确认后才会发放。', count: 5, link: '/commission', items: [] },
];

const mailRows = [
  { id: 905, email: 'li***@gmail.com', subject: '【星链加速】邮箱验证码', template_name: 'verify', error: null, created_at: NOW - 120 },
  { id: 904, email: 'wang@qq.com', subject: '【星链加速】邮箱验证码', template_name: 'verify', error: 'Expected response code "250" but got code "550", with message "550 5.1.1 The email account that you tried to reach does not exist. Please try double-checking the recipient\'s email address for typos or unnecessary spaces."', created_at: NOW - 900 },
  { id: 903, email: 'chen@outlook.com', subject: '【星链加速】您的订阅将在 3 天后到期', template_name: 'remindExpire', error: null, created_at: NOW - 3600 },
  { id: 902, email: 'zhao@163.com', subject: '【星链加速】好久不见，您的订阅已到期', template_name: 'notify', error: 'Connection could not be established with host "smtp.resend.com:465": stream_socket_client(): Connection timed out', created_at: NOW - 5400 },
  { id: 901, email: 'alice@example.com', subject: '【星链加速】佣金到账通知', template_name: 'commissionEarned', error: null, created_at: NOW - 7200 },
];

const commissionPending = [
  { id: 501, trade_no: '2026121409301158842', status: 3, total_amount: 3000, commission_balance: 300, commission_status: 0, user_email: 'wang@qq.com', invite_user_id: 7, inviter_email: 'alice@example.com', created_at: NOW - 3 * 3600 },
  { id: 502, trade_no: '2026121408115563201', status: 3, total_amount: 8800, commission_balance: 880, commission_status: 0, user_email: 'chen@outlook.com', invite_user_id: 7, inviter_email: 'alice@example.com', created_at: NOW - 5 * 3600 },
  { id: 503, trade_no: '2026121407220014430', status: 1, total_amount: 1500, commission_balance: 150, commission_status: 0, user_email: 'zhao@163.com', invite_user_id: 9, inviter_email: 'kevin@gmail.com', created_at: NOW - 6 * 3600 },
];

const commissionStats = {
  paid: 128650, paid_count: 214, inviters: 37, income: 1286400, rate: 10, pending_count: 3, pending_amount: 1330, approved_count: 1, approved_amount: 450,
  top: [
    { invite_user_id: 7, email: 'alice@example.com', amount: 28600, count: 41, order_amount: 286000 },
    { invite_user_id: 9, email: 'kevin@gmail.com', amount: 19800, count: 30, order_amount: 198000 },
    { invite_user_id: 12, email: 'yuki@yahoo.co.jp', amount: 12450, count: 18, order_amount: 124500 },
    { invite_user_id: 15, email: 'tom@proton.me', amount: 8800, count: 9, order_amount: 88000 },
    { invite_user_id: 21, email: 'linda@qq.com', amount: 5100, count: 6, order_amount: 51000 },
  ],
};

const activities = [
  { id: 71, title: '年付限时 8 折', subtitle: '全部套餐年付可用，每人限 1 次', type: 'coupon', badge_value: '8', badge_unit: '折', color: 'sunset', img_url: null,
    content: '- 任意套餐选「年付」下单立享 8 折', start_at: NOW - 86400, end_at: NOW + 2 * 86400 + 14 * 3600, show: true, home: true, popup: true, audience: 'all', plan_ids: null,
    action_type: 'plan', action_text: '领券购买', action_value: null, action_period: 'year_price', coupon_id: 61, coupon: { id: 61, name: '新年券', code: 'NEWYEAR', started_at: NOW - 86400, ended_at: NOW + 86400 * 6, show: true },
    sort: 0, views: 1284, clicks: 312, status: 'ongoing', effect: { orders: 38, users: 35, paid: 91200 }, created_at: NOW - 86400, updated_at: NOW },
  { id: 72, title: '邀请返佣翻倍', subtitle: '本月邀请好友首单，返佣 10% → 20%', type: 'invite', badge_value: '×2', badge_unit: '返佣', color: 'ocean', img_url: null,
    content: null, start_at: NOW - 3 * 86400, end_at: NOW + 16 * 86400, show: true, home: true, popup: false, audience: 'active', plan_ids: null,
    action_type: 'invite', action_text: '去邀请', action_value: null, action_period: null, coupon_id: null, coupon: null,
    sort: 1, views: 806, clicks: 97, status: 'ongoing', effect: { orders: 0, users: 0, paid: 0 }, created_at: NOW - 86400 * 3, updated_at: NOW },
  { id: 73, title: '日本住宅新节点免费体验', subtitle: '上线首周所有套餐可用，不计流量', type: 'node', badge_value: '新', badge_unit: '节点', color: 'amber', img_url: null,
    content: null, start_at: NOW + 5 * 86400, end_at: NOW + 12 * 86400, show: true, home: true, popup: false, audience: 'all', plan_ids: [1],
    action_type: 'none', action_text: null, action_value: null, action_period: null, coupon_id: null, coupon: null,
    sort: 2, views: 0, clicks: 0, status: 'upcoming', effect: { orders: 0, users: 0, paid: 0 }, created_at: NOW - 3600, updated_at: NOW },
  { id: 74, title: '双十二季付立减 12 元', subtitle: '季付立减 12 元', type: 'coupon', badge_value: '12', badge_unit: '元', color: 'rose', img_url: null,
    content: null, start_at: NOW - 10 * 86400, end_at: NOW - 2 * 86400, show: false, home: true, popup: false, audience: 'all', plan_ids: null,
    action_type: 'plan', action_text: '去购买', action_value: '1', action_period: 'quarter_price', coupon_id: 62, coupon: { id: 62, name: '老客回归券', code: 'VIP50', started_at: NOW - 86400 * 10, ended_at: NOW + 86400 * 20, show: true },
    sort: 3, views: 2210, clicks: 640, status: 'ended', effect: { orders: 318, users: 301, paid: 1240000 }, created_at: NOW - 86400 * 10, updated_at: NOW },
];

interface Captured { path: string; body: any }

async function mockApi(page: Page): Promise<Captured[] & { gets: Array<{ path: string; query: Record<string, string> }> }> {
  const captured = [] as unknown as Captured[] & { gets: Array<{ path: string; query: Record<string, string> }> };
  captured.gets = [];
  await page.route('**/api/v2/**', async (route: Route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace('/api/v2', '').replace(/^\/admin/, '');
    let body: any = null;
    try {
      body = req.postData() ? JSON.parse(req.postData()!) : null;
    } catch {
      body = req.postData(); // 上传文件（multipart）
    }
    if (req.method() === 'POST') captured.push({ path, body });
    else captured.gets.push({ path, query: Object.fromEntries(url.searchParams) });
    const json = (data: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
    switch (path) {
      case '/passport/auth/login':
        return json({ data: { auth_data: 'Bearer test-token', is_admin: true } });
      case '/user/info':
        return json({ data: { email: 'admin@example.com' } });
      case '/stat/getStats':
        return json({ data: {
          todayIncome: 12300, dayIncomeGrowth: 12.5, currentMonthIncome: 456700, lastMonthIncome: 400000, monthIncomeGrowth: 14, lastMonthIncomeGrowth: 0,
          currentMonthCommissionPayout: 1000, lastMonthCommissionPayout: 800, commissionGrowth: 25, commissionPendingTotal: 2,
          currentMonthNewUsers: 12, totalUsers: 340, activeUsers: 210, userGrowth: -5, onlineUsers: 33, onlineDevices: 51,
          ticketPendingTotal: 1, onlineNodes: 4,
          todayTraffic: { upload: 1, download: 2, total: 3 * 1024 ** 3 }, monthTraffic: { upload: 1, download: 2, total: 80 * 1024 ** 3 }, totalTraffic: { upload: 1, download: 2, total: 900 * 1024 ** 3 },
        } });
      case '/stat/getOrder':
        return json({ data: { list: [
          { date: '2026-12-01', paid_total: 10000, paid_count: 3, commission_total: 500, commission_count: 1 },
          { date: '2026-12-02', paid_total: 25000, paid_count: 6, commission_total: 0, commission_count: 0 },
        ], summary: { paid_total: 35000, paid_count: 9, avg_paid_amount: 3888.89, commission_total: 500, commission_rate: 1.43 } } });
      case '/stat/getTrafficRank':
        return json({ data: [{ id: '1', name: '香港 01', value: 5 * 1024 ** 3, change: 10 }] });
      case '/analytics/overview':
        return json({ data: analyticsOverview(url.searchParams.get('start_date')!, url.searchParams.get('end_date')!) });
      case '/analytics/retention':
        return json({ data: analyticsRetention() });
      case '/analytics/churn':
        if (url.searchParams.get('ids_only')) return json({ data: churnRows.map((r) => r.id) });
        return json({ data: churnRows, total: churnRows.length });
      case '/analytics/funnel':
        return json({ data: analyticsFunnel(url.searchParams.get('start_date')!, url.searchParams.get('end_date')!) });
      case '/commission/stats':
        return json({ data: commissionStats });
      case '/commission/pending':
        return url.searchParams.get('status') === '1'
          ? json({ data: [{ ...commissionPending[0], id: 510, commission_status: 1, commission_balance: 450 }], total: 1 })
          : json({ data: commissionPending, total: commissionPending.length });
      case '/commission/logs':
        return json({ data: [{ id: 1, invite_user_id: 7, inviter_email: 'alice@example.com', user_id: 30, user_email: 'wang@qq.com', trade_no: '2026121209301158842', order_amount: 3000, get_amount: 300, created_at: NOW - 86400 }], total: 1 });
      case '/commission/batchUpdate':
        return json({ data: { updated: body.ids.length, skipped: 0 } });
      case '/server/trend/overview':
        return json({ data: serverTrend() });
      case '/mail/log/fetch':
        return json({ data: url.searchParams.get('failed') ? mailRows.filter((r) => r.error) : mailRows, total: url.searchParams.get('failed') ? 2 : 128 });
      case '/mail/log/stats':
        return json({ data: { sent_24h: 128, failed_24h: 3, sent_7d: 846, failed_7d: 9, templates: [
          { template_name: 'verify', total: 512, failed: 6 }, { template_name: 'remindExpire', total: 188, failed: 0 }, { template_name: 'notify', total: 120, failed: 3 }, { template_name: 'commissionEarned', total: 26, failed: 0 },
        ], last_error: { error: mailRows[1].error, created_at: NOW - 900 } } });
      case '/alert/fetch':
        return json({ data: alertsMock });
      case '/vps/fetch':
        return json({ data: vpsFetch() });
      case '/vps/save':
        return json({ data: { id: body?.id ?? 99 } });
      case '/coupon/stats':
        return json({ data: { orders: 52, paid: 128400, discount: 31600, users: 47, new_orders: 39, income_share: 12.6, discount_rate: 19.8, top: [{ coupon_id: 61, name: '新年券', code: 'NEWYEAR', orders: 38, paid: 91200, discount: 22800 }] } });
      case '/user/timeline':
        return json({ data: timelineMock });
      case '/analytics/monthly':
        return json({ data: monthlyMock(Number(url.searchParams.get('year'))) });
      case '/mail/schedule/fetch':
        return json({ data: schedulesMock });
      case '/user/batchUpdate':
        return json({ data: { matched: 2, updated: 2 } });
      case '/risk/shared':
        return json({ data: [{ id: 7, email: 'alice@example.com', plan_name: '标准套餐', banned: 0, device_limit: 2, threshold: 2, peak: 6, peak_date: '2026-12-14', peak_at: NOW - 3600, over_days: 5, ips: ['1.2.3.4', '5.6.7.8', '9.9.9.9', '10.0.0.1', '36.112.3.4', '120.1.1.1'], subnets: 6, online_count: 4 }] });
      case '/risk/traffic':
        return json({ data: [{ id: 8, email: 'bob@example.com', plan_name: null, banned: 0, speed_limit: null, day_usage: 80 * 1024 ** 3, avg_7d: 2 * 1024 ** 3, ratio: 40, transfer_enable: 200 * 1024 ** 3, used: 120 * 1024 ** 3 }] });
      case '/risk/invite':
        return json({ data: [
          { id: 2, email: 'boss@example.com', banned: 0, invitees: 12, paid_invitees: 0, same_ip_max: 9, same_as_inviter: 3, ip_known: 12, rewards: 0, commission: 0, flags: ['same_ip', 'inviter_ip', 'no_pay'] },
          { id: 7, email: 'alice@example.com', banned: 0, invitees: 4, paid_invitees: 3, same_ip_max: 1, same_as_inviter: 0, ip_known: 4, rewards: 3, commission: 1500, flags: [] },
        ] });
      case '/risk/register-ip':
        return json({ data: [{ ip: '5.5.5.5', count: 9, first_at: NOW - 86400 * 3, last_at: NOW - 3600, paid: 0, invited: 9, inviter_ids: [2], banned: 0, users: [{ id: 30, email: 'a1@mail.com', banned: 0 }, { id: 31, email: 'a2@mail.com', banned: 0 }, { id: 32, email: 'a3@mail.com', banned: 0 }, { id: 33, email: 'a4@mail.com', banned: 0 }] }] });
      case '/system/getQueueStats':
        return json({ data: { status: true, jobsPerMinute: 3, recentJobs: 10, failedJobs: 0, processes: 2, periods: { recentJobs: 60, failedJobs: 10080 } } });
      case '/plan/fetch':
        return json({ data: plans });
      case '/server/group/fetch':
        return json({ data: [{ id: 1, name: '基础组', users_count: 5, server_count: 2 }] });
      case '/server/manage/getNodes':
        return json({ data: nodes });
      case '/server/machine/fetch':
        return json({ data: machines });
      case '/server/machine/save':
        return json({ data: body.id ? true : { id: 4, token: 'tok-new', install_command: 'curl -fsSL x | sudo bash -s -- --token tok-new' } });
      case '/server/machine/nodes':
        return json({ data: [] });
      case '/server/machine/history':
        return json({ data: [] });
      case '/server/route/fetch':
        return json({ data: routes });
      case '/user/fetch': {
        const idFilter = body?.filter?.find((f: any) => f.id === 'id');
        let list = users;
        if (idFilter && typeof idFilter.value === 'string') list = users.filter((u) => `eq:${u.id}` === idFilter.value);
        if (idFilter && Array.isArray(idFilter.value)) list = users.filter((u) => idFilter.value.includes(u.id));
        return json({ data: list, total: list.length });
      }
      case '/order/fetch':
        return json({ data: orders, total: orders.length });
      case '/order/detail':
        return json({ data: { ...orders.find((o) => o.id === body.id), user: { id: 7, email: 'alice@example.com' } } });
      case '/order/assign':
        return json({ data: 'newtradeno' });
      case '/ticket/fetch':
        if (url.searchParams.get('id')) {
          const t = tickets.find((x) => String(x.id) === url.searchParams.get('id'))!;
          return json({ data: { ...t, messages: [
            { id: 1, ticket_id: t.id, user_id: t.user_id, message: '香港节点一直超时', is_from_admin: false, is_from_user: true, created_at: NOW - 7200 },
            { id: 2, ticket_id: t.id, user_id: 1, message: '请问用的是哪个客户端？', is_from_admin: true, is_from_user: false, created_at: NOW - 3600 },
          ] } });
        }
        return json({ data: tickets, total: tickets.length });
      case '/notice/fetch':
        return json({ data: notices });
      case '/knowledge/fetch':
        if (url.searchParams.get('id')) return json({ data: { ...knowledge[0], language: 'zh-CN', body: '# 第一步\n下载客户端' } });
        return json({ data: knowledge });
      case '/coupon/fetch':
        return json({ data: coupons, total: coupons.length });
      case '/coupon/update':
        return route.fulfill({ status: 200, contentType: 'text/html', body: '' });
      case '/gift-card/templates':
        return json({ data: giftTemplates, total: 1, current_page: 1, last_page: 1, per_page: 1000 });
      case '/gift-card/codes':
        return json({ data: [{ id: 81, template_id: 71, template: giftTemplates[0], code: 'GCABC123', batch_id: 'batch-1', status: 0, user_id: null, user: null, used_at: null, expires_at: null, usage_count: 0, max_usage: 1, created_at: NOW }], total: 1, current_page: 1, last_page: 1, per_page: 20 });
      case '/gift-card/generate-codes':
        return json({ data: { batch_id: 'batch-2', count: body.count, message: '生成成功' } });
      case '/traffic-reset/logs':
        return json({ data: [{ id: 91, user_id: 7, user_email: 'alice@example.com', reset_type: 'manual', reset_type_name: '手动重置', reset_time: new Date().toISOString(), old_traffic: { upload: 1024 ** 3, download: 4 * 1024 ** 3, total: 5 * 1024 ** 3, formatted: '5 GB' }, new_traffic: { upload: 0, download: 0, total: 0, formatted: '0 B' }, trigger_source: 'manual', trigger_source_name: '手动触发', metadata: { reason: '用户反馈' } }], pagination: { current_page: 1, last_page: 1, per_page: 20, total: 1 } });
      case '/traffic-reset/stats':
        return json({ data: { total_resets: 3, auto_resets: 1, manual_resets: 1, cron_resets: 1 } });
      case '/invite-reward/fetch':
        return json({ data: [{ id: 101, user_id: 7, user_email: 'alice@example.com', invitee_email: 'bob@example.com', order_id: 2, type: 'reset', type_name: '重置卡', amount: 0, amount_gb: 0, status: 0, status_name: '未使用', created_at: NOW - 86400, expires_at: NOW + 86400 * 29, used_at: null }], pagination: { current_page: 1, last_page: 1, per_page: 20, total: 1 } });
      case '/invite-reward/stats':
        return json({ data: { total: 1, unused_reset: 1, unused_topup: 0, used: 0, expired: 0 } });
      case '/invite-reward/config':
        return json({ data: { max_hold: 3, valid_days: 30, monthly_reset_limit: 2, topup_rate_percent: 20, topup_cap_gb: 100, min_paid_amount_yuan: 10, trial_plan_id: 0, fixed_credential_excluded_plan_ids: [] }, message: '保存成功' });
      case '/invite-reward/grant':
        return json({ message: '发放成功', data: { id: 102 } });
      case '/config/fetch': {
        const all: Record<string, unknown> = {
          site: { app_name: 'Xboard', app_description: 'best', app_url: 'https://a.example.com', logo: null, force_https: 0, stop_register: 0, subscribe_url: null, tos_url: null, try_out_plan_id: 0, try_out_hour: 1, currency: 'CNY', currency_symbol: '¥', ticket_must_wait_reply: false },
          safe: { email_verify: false, safe_mode_enable: false, secure_path: 'admin', email_whitelist_enable: false, email_whitelist_suffix: ['gmail.com'], email_gmail_limit_enable: false, captcha_enable: true, captcha_type: 'turnstile', recaptcha_key: '', recaptcha_site_key: '', recaptcha_v3_secret_key: '', recaptcha_v3_site_key: '', recaptcha_v3_score_threshold: 0.5, turnstile_secret_key: '****************', turnstile_site_key: 'site-old', register_limit_by_ip_enable: false, register_limit_count: 3, register_limit_expire: 60, password_limit_enable: true, password_limit_count: 5, password_limit_expire: 60, recaptcha_enable: true },
          invite: { invite_force: false, invite_commission: 10, invite_gen_limit: 5, invite_never_expire: false, commission_first_time_enable: true, commission_auto_check_enable: true, commission_withdraw_limit: 100, commission_withdraw_method: ['支付宝', 'USDT'], withdraw_close_enable: false, commission_distribution_enable: false, commission_distribution_l1: null, commission_distribution_l2: null, commission_distribution_l3: null },
          subscribe: { plan_change_enable: true, reset_traffic_method: 0, surplus_enable: true, new_order_event_id: 0, renew_order_event_id: 0, change_order_event_id: 0, show_info_to_server_enable: false, show_protocol_to_server_enable: false, default_remind_expire: true, default_remind_traffic: true, subscribe_path: 's' },
          server: { server_token: '****************', server_pull_interval: 60, server_push_interval: 60, device_limit_mode: 0, server_ws_enable: true, server_ws_url: '' },
          email: { email_host: null, email_port: null, email_username: null, email_password: '', email_encryption: null, email_from_address: null, remind_mail_enable: false },
          telegram: { telegram_bot_enable: false, telegram_bot_token: '', telegram_webhook_url: null, telegram_discuss_link: null },
          app: { windows_version: '', windows_download_url: '', macos_version: '', macos_download_url: '', android_version: '', android_download_url: '' },
          subscribe_template: { subscribe_template_singbox: '{}', subscribe_template_clash: 'mixed-port: 7890', subscribe_template_clashmeta: 'a', subscribe_template_stash: 'b', subscribe_template_surge: 'c', subscribe_template_surfboard: 'd' },
        };
        const key = url.searchParams.get('key');
        return json({ data: key ? { [key]: all[key] } : all });
      }
      case '/payment/fetch':
        return json({ data: [
          { id: 1, uuid: 'u1', payment: 'EPay', name: '支付宝', icon: null, config: { url: 'https://pay.example.com', pid: '1001', key: '****************' }, notify_domain: null, notify_url: 'https://a.example.com/api/v1/guest/payment/notify/EPay/u1', handling_fee_fixed: 29, handling_fee_percent: '1.50', enable: true, sort: 1 },
          { id: 2, uuid: 'u2', payment: 'EPay', name: '微信支付', icon: null, config: {}, notify_domain: null, notify_url: 'https://a.example.com/api/v1/guest/payment/notify/EPay/u2', handling_fee_fixed: null, handling_fee_percent: null, enable: false, sort: 2 },
        ] });
      case '/payment/getPaymentMethods':
        return json({ data: ['EPay'] });
      case '/payment/getPaymentForm':
        return json({ data: {
          url: { type: 'string', label: '支付网关地址', placeholder: '', description: '', value: body.id ? 'https://pay.example.com' : '', options: [] },
          pid: { type: 'string', label: '商户ID', placeholder: '', description: '', value: body.id ? '1001' : '', options: [] },
          key: { type: 'string', label: '通信密钥', placeholder: '', description: '', value: body.id ? '****************' : '', options: [] },
        } });
      case '/plugin/getPlugins':
        return json({ data: [
          { code: 'telegram', name: 'Telegram Bot 集成', version: '1.0.1', description: 'Telegram Bot 消息处理', author: 'XBoard Team', type: 'feature', is_installed: true, is_enabled: true, is_protected: true, can_be_deleted: false, config: {}, readme: '# 说明', need_upgrade: false },
          { code: 'epay', name: 'EPay', version: '1.0.0', description: '易支付', author: 'XBoard', type: 'payment', is_installed: false, is_enabled: false, is_protected: true, can_be_deleted: false, config: {}, readme: '', need_upgrade: false },
        ] });
      case '/plugin/config':
        if (req.method() === 'POST') return json({ message: '配置更新成功' });
        return json({ data: {
          enable_ticket_notify: { type: 'boolean', label: '开启工单通知', description: '', value: true, options: [] },
          start_welcome_title: { type: 'string', label: '欢迎标题', description: '', value: '欢迎', options: [] },
        } });
      case '/plugin/install':
        return json({ message: '插件安装成功' });
      case '/theme/getThemes':
        return json({ data: { active: 'Xboard', themes: { Xboard: { name: 'Xboard', description: '默认主题', version: '1.0.0', images: '', can_delete: false, is_system: true, configs: [{ label: '主题色', field_name: 'theme_color', field_type: 'select', select_options: { default: '默认', blue: '蓝色' }, default_value: 'default' }, { label: '背景', field_name: 'background_url', field_type: 'input' }] } } } });
      case '/theme/getThemeConfig':
        return json({ data: { theme_color: 'default', background_url: '' } });
      case '/mail/template/list':
        return json({ data: [{ name: 'verify', label: '邮箱验证码', customized: false, subject: null, updated_at: null }, { name: 'notify', label: '站点通知', customized: true, subject: '通知', updated_at: NOW }, { name: 'trialUpgrade', label: '体验包升级（流量 80%）', customized: false, subject: null, updated_at: null }] });
      case '/mail/template/trial-upgrade':
        return json({ data: { coupon: 'TRIALUP8', plan_id: 0, trial_plan_id: 1, valid: false, problem: '优惠码已过期', coupon_expire: NOW - 60, coupon_desc: '8 折', price_text: '' } });
      case '/mail/template/get':
        return json({ data: { name: url.searchParams.get('name'), label: '邮箱验证码', required_vars: ['code'], optional_vars: ['name', 'url'], customized: false, subject: 'Xboard - 邮箱验证码', content: '<p>您的验证码是：{{code}}</p>' } });
      case '/system/getSystemStatus':
        return json({ data: { schedule: true, horizon: false, schedule_last_runtime: NOW - 30 } });
      case '/system/getQueueWorkload':
        return json({ data: [{ name: 'default', length: 3, wait: 1, processes: 2 }] });
      case '/system/getQueueMasters':
        return json([]);
      case '/system/getHorizonFailedJobs':
        return json({ data: [{ id: 'job-1', queue: 'send_email', name: 'App\\Jobs\\SendEmailJob', exception: 'Connection refused\n#0 trace', payload: '{"a":1}', failed_at: String(NOW - 60) }], total: 1, current: 1, page_size: 20 });
      case '/system/getAuditLog':
        return json({ data: [{ id: 1, admin_id: 1, admin: { id: 1, email: 'admin@example.com' }, action: 'payment.save', method: 'POST', uri: '/api/v2/admin/payment/save', request_data: '{"name":"支付宝"}', ip: '127.0.0.1', created_at: NOW }], total: 1 });
      case '/activity/fetch':
        return json({ data: activities });
      case '/activity/coupons':
        return json({ data: coupons });
      case '/checkin/config':
      case '/checkin/config/save':
        return json({ data: { enable: true, rewards: [100, 100, 200, 200, 300, 300, 1024], plan_ids: [] } });
      case '/lottery/config':
      case '/lottery/save':
        return json({ data: {
          settings: { enable: true, title: '幸运九宫格', start_at: 0, end_at: NOW + 9 * 86400, free_per_day: 1, daily_max: 10, chance_checkin: 1, chance_order: 3, chance_invite: 2, chance_register: 0,
            rate_newbie: 2, rate_trial_coupon: 3, rate_trial_balance: 0.5, test_user_ids: '1' },
          prizes: [
            { id: 1, name: '10 GB流量', type: 'traffic', value: 10240, rate: 200, stock: 20, sent: 6, coupon_type: null, coupon_days: null, coupon_plan_ids: null, coupon_period: null },
            { id: 2, name: '7 天会员', type: 'days', value: 7, rate: 300, stock: null, sent: 12, coupon_type: null, coupon_days: null, coupon_plan_ids: null, coupon_period: null },
            { id: 3, name: '8折优惠券', type: 'coupon', value: 20, rate: 1500, stock: null, sent: 40, coupon_type: 2, coupon_days: 30, coupon_plan_ids: null, coupon_period: ['year_price'] },
            { id: 4, name: '¥5余额', type: 'balance', value: 500, rate: 500, stock: 100, sent: 9, coupon_type: null, coupon_days: null, coupon_plan_ids: null, coupon_period: null },
            { id: 5, name: '1 GB流量', type: 'traffic', value: 1024, rate: 3000, stock: null, sent: 88, coupon_type: null, coupon_days: null, coupon_plan_ids: null, coupon_period: null },
            { id: 6, name: '30 天会员', type: 'days', value: 30, rate: 50, stock: 0, sent: 2, coupon_type: null, coupon_days: null, coupon_plan_ids: null, coupon_period: null },
          ],
        } });
      case '/lottery/stats':
        return json({ data: { today_draws: 186, today_users: 97, today_wins: 74, total_draws: 2310, total_wins: 861, chances_left: 143 } });
      case '/lottery/records':
        return json({ data: [
          { id: 9, user_id: 12, email: 'alice@example.com', prize_id: 3, name: '8折优惠券', type: 'coupon', detail: '优惠码 LTK2Q9XW7A', free: true, created_at: NOW - 120, rate_group: 'trial+newbie', is_test: false },
          { id: 8, user_id: 15, email: 'bob@example.com', prize_id: 5, name: '1 GB流量', type: 'traffic', detail: '已抵扣 1024 MB 已用流量', free: false, created_at: NOW - 600, rate_group: 'standard', is_test: true },
        ], total: 2 });
      case '/checkin/stats':
        return json({ data: { today: 38, today_granted_mb: 6420, week_users: 214, week_granted_mb: 40960, max_streak: 23,
          series: [21, 26, 30, 28, 35, 41, 38].map((users, i) => ({ date: `2026-12-${String(8 + i).padStart(2, '0')}`, users, granted_mb: users * 170 })) } });
      case '/checkin/logs':
        return json({ data: [
          { id: 3, user_id: 12, email: 'alice@example.com', date: '2026-12-14', streak: 7, reward_bytes: 1024 * 1048576, granted_bytes: 1024 * 1048576, created_at: NOW - 300 },
          { id: 2, user_id: 15, email: 'bob@example.com', date: '2026-12-14', streak: 3, reward_bytes: 200 * 1048576, granted_bytes: 52 * 1048576, created_at: NOW - 900 },
          { id: 1, user_id: 18, email: 'carol@example.com', date: '2026-12-14', streak: 1, reward_bytes: 100 * 1048576, granted_bytes: 100 * 1048576, created_at: NOW - 3600 },
        ], total: 3 });
      default:
        return json({ data: true });
    }
  });
  return captured;
}

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
}

async function login(page: Page) {
  await page.goto('/assets/admin-next/');
  await page.getByLabel('邮箱').fill('admin@example.com');
  await page.getByLabel('密码', { exact: true }).fill('secret123');
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page.getByRole('heading', { name: '仪表盘' })).toBeVisible();
}

test('登录后仪表盘正常显示 @mobile', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  expect(captured[0]).toEqual({ path: '/passport/auth/login', body: { email: 'admin@example.com', password: 'secret123' } });
  await expect(page.getByText('¥4567.00')).toBeVisible();
  await expect(page.getByText('香港 01').first()).toBeVisible();
  // 登录态与旧后台共用同一个 localStorage 键
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('XBOARD_ACCESS_TOKEN') || '{}'));
  expect(stored.value).toBe('Bearer test-token');
  expect(errors).toEqual([]);
});

test('用户列表、编辑只提交改动字段并保留邀请人', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/users');
  await expect(page.getByText('alice@example.com', { exact: true })).toBeVisible();
  await expect(page.getByText('bob@example.com')).toBeVisible();

  await page.getByText('alice@example.com', { exact: true }).click();
  await page.getByRole('tab', { name: '编辑资料' }).click();
  await page.locator('.drawer label:has-text("设备限制") input').fill('5');
  await page.getByRole('button', { name: '保存' }).click();
  await expect(page.getByText('保存成功')).toBeVisible();

  const update = captured.find((c) => c.path === '/user/update');
  expect(update?.body).toEqual({ id: 7, invite_user_email: 'boss@example.com', device_limit: 5 });
  expect(errors).toEqual([]);
});

test('用户筛选参数与旧后台格式一致', async ({ page }) => {
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/users?status=banned&plan=1&expire=expired');
  await expect(page.getByText('alice@example.com', { exact: true })).toBeVisible();
  const fetches = captured.filter((c) => c.path === '/user/fetch' && c.body.pageSize !== 1);
  const last = fetches[fetches.length - 1].body;
  expect(last.filter).toEqual(expect.arrayContaining([
    { id: 'banned', value: 'eq:1' },
    { id: 'plan_id', value: 'eq:1' },
    expect.objectContaining({ id: 'expired_at', value: expect.stringMatching(/^lt:\d+$/) }),
  ]));
});

test('订单：分配订单金额按分提交、周期用旧版键；标记已支付', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/orders');
  await expect(page.getByText('alice@example.com', { exact: true }).first()).toBeVisible();

  await page.getByRole('button', { name: '分配订单' }).click();
  await page.locator('.modal label:has-text("用户邮箱") input').fill('alice@example.com');
  await pick(page.locator('.modal label:has-text("套餐") [data-part=trigger]'), '1');
  await pick(page.locator('.modal label:has-text("周期") [data-part=trigger]'), 'year_price');
  await expect(page.locator('.modal label:has-text("支付金额") input')).toHaveValue('200');
  await page.getByRole('button', { name: '创建订单' }).click();
  expect(captured.find((c) => c.path === '/order/assign')?.body).toEqual({ email: 'alice@example.com', plan_id: 1, period: 'year_price', total_amount: 20000 });

  await page.getByRole('button', { name: '处理订单' }).first().click();
  await page.getByRole('menuitem', { name: '标记为已支付' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '标记已支付' }).click();
  await expect.poll(() => captured.find((c) => c.path === '/order/paid')?.body).toEqual({ trade_no: 'aaaaaaaaaaaaaaaa1111' });

  await page.getByRole('button', { name: '处理佣金' }).click();
  await page.getByRole('menuitem', { name: '确认发放' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '确认发放' }).click();
  await expect.poll(() => captured.find((c) => c.path === '/order/update')?.body).toEqual({ trade_no: 'bbbbbbbbbbbbbbbb2222', commission_status: 1 });
  expect(errors).toEqual([]);
});

test('手机上能打开菜单和用户详情 @mobile', async ({ page, isMobile }) => {
  test.skip(!isMobile, '仅手机');
  await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/users');
  await page.getByRole('button', { name: '打开菜单' }).click();
  await expect(page.getByRole('link', { name: '订单管理' })).toBeVisible();
  await page.getByRole('link', { name: '用户管理' }).click();
  await page.getByText('alice@example.com', { exact: true }).click();
  await expect(page.getByRole('tab', { name: '编辑资料' })).toBeVisible();
});

test('手机上返回键先关浮层，不离开当前页面 @mobile', async ({ page, isMobile }) => {
  test.skip(!isMobile, '仅手机');
  const errors = collectErrors(page);
  await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/orders');
  await page.goto('/assets/admin-next/#/users');
  // 详情抽屉
  await page.getByText('alice@example.com', { exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL(/#\/users$/);
  // 抽屉上再叠确认框：返回只关最上面的一层
  await page.getByText('alice@example.com', { exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: '删除用户' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(2);
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  // 用关闭按钮关掉后，历史里不留空记录：再按一次返回就回到上一页
  await page.getByRole('dialog').getByRole('button', { name: '关闭' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.waitForTimeout(100);
  // 侧边菜单
  await page.getByRole('button', { name: '打开菜单' }).click();
  await expect(page.locator('.sidebar.is-open')).toHaveCount(1);
  await page.goBack();
  await expect(page.locator('.sidebar.is-open')).toHaveCount(0);
  await expect(page).toHaveURL(/#\/users$/);
  await page.goBack();
  await expect(page).toHaveURL(/#\/orders$/);
  expect(errors).toEqual([]);
});

test('手机上：列表可全选、可排序，「更多操作」是底部动作面板，返回键能关 @mobile', async ({ page, isMobile }) => {
  test.skip(!isMobile, '仅手机');
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/users');
  await expect(page.getByText('alice@example.com', { exact: true })).toBeVisible();
  // 排序：卡片视图没有表头，用下拉框
  await pick(page.getByRole('combobox', { name: '排序' }), 'expired_at:asc');
  await expect.poll(() => captured.filter((c) => c.path === '/user/fetch').at(-1)?.body.sort).toEqual([{ id: 'expired_at', desc: false }]);
  // 全选本页后批量操作作用于已选
  await page.getByText('全选本页').click();
  await expect(page.getByText('已选 2 项')).toBeVisible();
  await page.getByRole('button', { name: '批量操作' }).click();
  await expect(page.locator('.action-sheet')).toBeVisible();
  await expect(page.locator('.action-sheet').getByRole('menuitem').first()).toContainText('已选 2 个');
  await page.locator('.action-sheet').getByRole('button', { name: '取消' }).click();
  await expect(page.locator('.action-sheet')).toHaveCount(0);
  // 行内「…」：底部动作面板，返回键关闭且不离开页面
  await page.getByRole('button', { name: '更多操作' }).first().click();
  await expect(page.locator('.action-sheet')).toBeVisible();
  await page.goBack();
  await expect(page.locator('.action-sheet')).toHaveCount(0);
  await expect(page).toHaveURL(/#\/users/);
  // 动作面板里的操作照常执行
  await page.getByRole('button', { name: '更多操作' }).first().click();
  await page.locator('.action-sheet').getByRole('menuitem', { name: '查看详情' }).click();
  await expect(page.getByRole('tab', { name: '编辑资料' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('手机底部导航：常用页面直达、待回复工单数、「更多」打开菜单，返回列表时恢复滚动位置 @mobile', async ({ page, isMobile }) => {
  test.skip(!isMobile, '仅手机');
  const errors = collectErrors(page);
  await mockApi(page);
  await login(page);
  const tabbar = page.getByRole('navigation', { name: '常用页面' });
  await expect(tabbar).toBeVisible();
  await expect(tabbar.locator('.tabbar-badge')).toHaveText('2');
  await tabbar.getByRole('link', { name: '用户' }).click();
  await expect(page).toHaveURL(/#\/users$/);
  await expect(page.getByText('alice@example.com', { exact: true })).toBeVisible();
  // 滚到下面，去别的页面再返回，回到原来的位置
  await page.setViewportSize({ width: 412, height: 420 });
  await page.evaluate(() => window.scrollTo(0, 300));
  await page.waitForTimeout(100);
  await tabbar.getByRole('link', { name: '订单' }).click();
  await expect(page).toHaveURL(/#\/orders$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.goBack();
  await expect(page).toHaveURL(/#\/users$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(300);
  await tabbar.getByRole('button', { name: '更多页面' }).click();
  await expect(page.locator('.sidebar.is-open')).toHaveCount(1);
  await page.goBack();
  // 正在输入时收起底部导航
  await page.getByRole('textbox', { name: '搜索邮箱' }).focus();
  await expect(tabbar).toHaveCSS('opacity', '0');
  await page.getByRole('textbox', { name: '搜索邮箱' }).blur();
  await expect(tabbar).toHaveCSS('opacity', '1');
  // 页面里再宽的内容也不能把整页撑宽（iOS 会因此把整页缩小、右侧露出空白）
  const widths = await page.evaluate(() => {
    const d = document.createElement('div');
    d.style.width = '900px';
    d.style.height = '2px';
    document.querySelector('.content')!.appendChild(d);
    return [document.documentElement.scrollWidth, document.documentElement.clientWidth];
  });
  expect(widths[0]).toBe(widths[1]);
  expect(errors).toEqual([]);
});

test('调整顺序：按住把手拖动排序', async ({ page }) => {
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/notices');
  await page.getByRole('button', { name: '调整顺序' }).click();
  const grip = page.locator('.sort-grip').first();
  const box = (await grip.boundingBox())!;
  const rowH = (await page.locator('.sort-list li').first().boundingBox())!.height;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + rowH * 0.5, { steps: 4 });
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + rowH * 1.1, { steps: 4 });
  await page.mouse.up();
  await page.getByRole('button', { name: '保存排序' }).click();
  await expect.poll(() => captured.find((c) => c.path === '/notice/sort')?.body).toEqual({ ids: [42, 41] });
});

test('手机上输入框字号不小于 16px（iOS 不会自动放大），弹窗不自动弹出键盘 @mobile', async ({ page, isMobile }) => {
  test.skip(!isMobile, '仅手机');
  await mockApi(page);
  await login(page);
  for (const path of ['/users', '/orders', '/settings/site', '/tickets']) {
    await page.goto('/assets/admin-next/#' + path);
    await expect(page.locator('.input').first()).toBeVisible();
    const sizes = await page.locator('input:visible, textarea:visible, select:visible').evaluateAll((els) =>
      els.filter((e) => !['checkbox', 'radio', 'color', 'file'].includes((e as HTMLInputElement).type)).map((e) => parseFloat(getComputedStyle(e).fontSize)),
    );
    expect(Math.min(...sizes), path).toBeGreaterThanOrEqual(16);
  }
  await page.goto('/assets/admin-next/#/users');
  await page.getByRole('button', { name: '创建用户' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('INPUT');
});

test('界面风格可切换并记住；快速跳转能按邮箱搜用户', async ({ page }) => {
  const errors = collectErrors(page);
  await mockApi(page);
  await login(page);
  // 默认是「活泼柔和」
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'soft');
  await page.getByRole('button', { name: '切换界面风格' }).click();
  await page.getByRole('menuitem', { name: /暗色科技/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.keyboard.press('Control+k');
  await page.getByRole('dialog', { name: '快速跳转' }).getByLabel('搜索').fill('alice');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/users\?q=alice/);
  await expect(page.getByText('alice@example.com', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('套餐：编辑提交与旧后台一致的字段；开关只改单个字段', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/plans');
  await expect(page.getByText('标准套餐', { exact: true })).toBeVisible();

  await page.locator('label.switch').filter({ has: page.getByRole('switch', { name: '标准套餐 新购' }) }).click();
  await expect.poll(() => captured.find((c) => c.path === '/plan/update')?.body).toEqual({ id: 1, sell: false });

  await page.getByText('标准套餐', { exact: true }).click();
  await page.locator('.drawer label:has-text("月付") input').fill('30');
  await page.getByRole('button', { name: '按月付价自动计算' }).click();
  await expect(page.locator('.drawer label:has-text("季付") input')).toHaveValue('85.5');
  await page.getByRole('button', { name: '保存' }).click();
  await expect.poll(() => captured.find((c) => c.path === '/plan/save')?.body).toEqual({
    id: 1, name: '标准套餐', group_id: 1, tags: ['热门'], content: '', transfer_enable: 100,
    prices: { monthly: 30, quarterly: 85.5, half_yearly: 162, yearly: 306, two_yearly: 576, three_yearly: 810, onetime: null, reset_traffic: null },
    speed_limit: null, capacity_limit: null, device_limit: 3, reset_traffic_method: null, force_update: false,
  });
  expect(errors).toEqual([]);
});

test('节点：开关、批量操作和排序的请求格式', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/nodes');
  await expect(page.getByText('hk1.example.com:443')).toBeVisible();
  await expect(page.getByText('ID 11 → 12 · jp2')).toBeVisible();

  await page.locator('label.switch').filter({ has: page.getByRole('switch', { name: '日本 02 显示' }) }).click();
  await expect.poll(() => captured.find((c) => c.path === '/server/manage/update')?.body).toEqual({ id: 12, show: 1 });

  await page.locator('thead .pk-box').click();
  await page.locator('.bulk-bar').getByRole('button', { name: '停用' }).click();
  await expect.poll(() => captured.find((c) => c.path === '/server/manage/batchUpdate')?.body).toEqual({ ids: [11, 12], enabled: false });

  await page.getByRole('button', { name: '调整顺序' }).click();
  await page.getByRole('button', { name: '下移' }).first().click();
  await page.getByRole('button', { name: '保存排序' }).click();
  await expect.poll(() => captured.find((c) => c.path === '/server/manage/sort')?.body).toEqual([{ id: 12, order: 1 }, { id: 11, order: 2 }]);
  expect(errors).toEqual([]);
});

test('服务器、路由、权限组：保存请求格式', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);

  await page.goto('/assets/admin-next/#/machines');
  await expect(page.getByText('香港机房 A')).toBeVisible();
  await page.getByRole('button', { name: '添加服务器' }).click();
  await page.locator('.modal label:has-text("名称") input').fill('东京 01');
  await page.locator('.modal').getByRole('button', { name: '添加' }).click();
  await expect(page.getByText('curl -fsSL x | sudo bash -s -- --token tok-new')).toBeVisible();
  expect(captured.find((c) => c.path === '/server/machine/save')?.body).toEqual({ name: '东京 01', notes: null, is_active: true });
  await page.getByRole('button', { name: '完成' }).click();

  await page.goto('/assets/admin-next/#/routes');
  await expect(page.getByText('屏蔽广告')).toBeVisible();
  await page.getByRole('button', { name: '添加路由' }).click();
  await page.locator('.modal label:has-text("备注") input').fill('走代理');
  await page.locator('.modal label:has-text("匹配规则") textarea').fill('google.com\n\n  youtube.com ');
  await page.locator('.modal').getByRole('radio', { name: '转发', exact: true }).click();
  await page.locator('.modal label:has-text("转发标签") input').fill('proxy-hk');
  await page.locator('.modal').getByRole('button', { name: '添加' }).click();
  await expect.poll(() => captured.find((c) => c.path === '/server/route/save')?.body).toEqual({
    remarks: '走代理', match: ['google.com', 'youtube.com'], action: 'proxy', action_value: 'proxy-hk',
  });

  await page.goto('/assets/admin-next/#/server-groups');
  await page.getByText('基础组').first().click();
  await page.locator('.modal label:has-text("组名") input').fill('基础组 A');
  await page.locator('.modal').getByRole('button', { name: '保存' }).click();
  await expect.poll(() => captured.find((c) => c.path === '/server/group/save')?.body).toEqual({ id: 1, name: '基础组 A' });
  expect(errors).toEqual([]);
});

test('节点表单：新建 Reality 节点、编辑时保留原有协议配置', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/nodes');
  await expect(page.getByText('hk1.example.com:443')).toBeVisible();

  // 编辑：只改名称，其余字段和 protocol_settings 原样带回
  await page.getByText('香港 01', { exact: true }).click();
  await page.locator('.drawer label:has-text("节点名称") input').fill('香港 01 改');
  await page.getByRole('button', { name: '保存' }).click();
  await expect.poll(() => captured.find((c) => c.path === '/server/manage/save')?.body).toMatchObject({
    id: 11, type: 'vless', name: '香港 01 改', host: 'hk1.example.com', port: '443', server_port: '443', rate: '1',
    group_ids: ['1'], tags: ['IPLC'], parent_id: null, machine_id: 3, show: true, enabled: true, transfer_enable: 0,
    protocol_settings: { tls: 1, network: 'ws', network_settings: { path: '/ws' }, fixed_uuid: 'fixed-uuid-1', tls_settings: { server_name: 'hk1.example.com' } },
  });

  // 新建：VLESS + Reality，传输配置写错 JSON 时不能提交
  captured.length = 0;
  await page.getByRole('button', { name: '添加节点' }).click();
  await page.locator('.drawer label:has-text("节点名称") input').fill('新加坡 R');
  await page.locator('.drawer label:has-text("节点地址") input').fill('sg.example.com');
  await page.locator('.drawer label:has-text("连接端口") input').fill('443');
  await page.locator('.drawer label:has-text("服务端口") input').fill('8443');
  await page.locator('.drawer .check-item', { hasText: '基础组' }).click();
  await page.getByRole('tab', { name: 'VLESS 配置' }).click();
  await pick(page.locator('.drawer label:has-text("安全性") [data-part=trigger]'), '2');
  await page.locator('.drawer label:has-text("伪装站点（dest）") input').fill('www.microsoft.com');
  await page.locator('.drawer label:has-text("私钥") input').fill('priv');
  await page.locator('.drawer label:has-text("公钥") input').fill('pub');
  await pick(page.locator('.drawer label:has-text("流控") [data-part=trigger]'), 'xtls-rprx-vision');
  await page.getByRole('textbox', { name: '传输配置（network_settings）' }).fill('{bad');
  await page.getByRole('button', { name: '添加', exact: true }).click();
  await expect(page.locator('.overlay-foot .form-error')).toContainText('JSON');
  expect(captured.find((c) => c.path === '/server/manage/save')).toBeUndefined();
  await page.getByRole('textbox', { name: '传输配置（network_settings）' }).fill('');
  await page.getByRole('button', { name: '添加', exact: true }).click();
  await expect.poll(() => captured.find((c) => c.path === '/server/manage/save')?.body).toMatchObject({
    type: 'vless', name: '新加坡 R', host: 'sg.example.com', port: '443', server_port: '8443', group_ids: ['1'], parent_id: null, machine_id: null,
    show: false, enabled: true, rate: '1', transfer_enable: 0,
    protocol_settings: { tls: 2, flow: 'xtls-rprx-vision', network: 'tcp', network_settings: {}, reality_settings: { server_name: 'www.microsoft.com', server_port: 443, private_key: 'priv', public_key: 'pub' } },
  });
  expect(captured.find((c) => c.path === '/server/manage/save')?.body).not.toHaveProperty('id');
  expect(errors).toEqual([]);
});

test('工单：默认看待回复、回车发送回复（手机上回车换行、点按钮发送）、关闭工单 @mobile', async ({ page, isMobile }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/tickets');
  await expect(page.getByText('节点连不上', { exact: true })).toBeVisible();
  expect(captured.find((c) => c.path === '/ticket/fetch' && c.body.pageSize === 20)?.body).toEqual({ pageSize: 20, current: 1, filter: [{ id: 'status', value: [0] }, { id: 'reply_status', value: [0] }], sort: [] });
  await page.getByRole('button', { name: /节点连不上/ }).click();
  await expect(page.getByText('请问用的是哪个客户端？')).toBeVisible();
  const box = page.getByRole('textbox', { name: '回复内容' });
  await box.fill('请换成 443 端口再试');
  if (isMobile) {
    // 手机键盘没有 Shift，回车只换行，不能误发
    await box.press('Enter');
    await expect(box).toHaveValue('请换成 443 端口再试\n');
    expect(captured.find((c) => c.path === '/ticket/reply')).toBeUndefined();
    await box.fill('请换成 443 端口再试');
    await page.getByRole('button', { name: '发送' }).click();
  } else {
    await box.press('Enter');
  }
  await expect.poll(() => captured.find((c) => c.path === '/ticket/reply')?.body).toEqual({ id: 31, message: '请换成 443 端口再试' });
  await page.getByRole('button', { name: '关闭工单' }).click();
  await page.locator('.modal').getByRole('button', { name: '关闭工单' }).click();
  await expect.poll(() => captured.find((c) => c.path === '/ticket/close')?.body).toEqual({ id: 31 });
  expect(errors).toEqual([]);
});

test('公告与知识库：保存、显示开关和排序的请求格式', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/notices');
  await expect(page.getByText('春节活动', { exact: true })).toBeVisible();
  await page.locator('label.switch').filter({ has: page.getByRole('switch', { name: '维护通知 显示' }) }).click();
  await expect.poll(() => captured.find((c) => c.path === '/notice/show')?.body).toEqual({ id: 42 });
  await page.getByRole('button', { name: '添加公告' }).click();
  await page.locator('.drawer label:has-text("标题") input').fill('新节点上线');
  await page.getByRole('textbox', { name: '公告内容' }).fill('新加坡节点已上线');
  await page.locator('.drawer .tag-input input').fill('上新');
  await page.locator('.drawer .tag-input input').press('Enter');
  await page.getByRole('button', { name: '发布' }).click();
  await expect.poll(() => captured.find((c) => c.path === '/notice/save')?.body).toEqual({ title: '新节点上线', content: '新加坡节点已上线', img_url: null, tags: ['上新'], show: true, publish_at: null });
  await page.getByRole('button', { name: '调整顺序' }).click();
  await page.getByRole('button', { name: '下移' }).first().click();
  await page.getByRole('button', { name: '保存排序' }).click();
  await expect.poll(() => captured.find((c) => c.path === '/notice/sort')?.body).toEqual({ ids: [42, 41] });

  await page.goto('/assets/admin-next/#/knowledge');
  await page.getByText('Windows 教程', { exact: true }).click();
  await expect(page.getByRole('textbox', { name: '内容' })).toHaveValue('# 第一步\n下载客户端');
  expect(captured.gets.find((g) => g.path === '/knowledge/fetch' && g.query.id)?.query).toEqual({ id: '51' });
  await page.locator('.drawer label:has-text("标题") input').fill('Windows 使用教程');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect.poll(() => captured.find((c) => c.path === '/knowledge/save')?.body).toEqual({ id: 51, title: 'Windows 使用教程', category: '使用教程', language: 'zh-CN', body: '# 第一步\n下载客户端', show: true });
  expect(errors).toEqual([]);
});

test('优惠券：金额按分提交、启用开关走 coupon/update', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/coupons');
  await expect(page.getByText('新年券', { exact: true })).toBeVisible();
  await page.locator('label.switch').filter({ has: page.getByRole('switch', { name: '新年券 启用' }) }).click();
  await expect.poll(() => captured.find((c) => c.path === '/coupon/update')?.body).toEqual({ id: 61, show: false });
  await expect(page.getByText('已停用')).toBeVisible();
  await page.getByRole('button', { name: '添加优惠券' }).click();
  await page.locator('.drawer label:has-text("优惠券名称") input').fill('立减 5 元');
  await page.locator('.drawer label:has-text("优惠金额") input').fill('5.5');
  await page.locator('.drawer label:has-text("最大使用次数") input').fill('50');
  await page.locator('.drawer .check-item', { hasText: '标准套餐' }).click();
  await page.locator('.drawer .check-item').filter({ hasText: /^年付$/ }).click();
  await page.getByRole('button', { name: '创建', exact: true }).click();
  await expect.poll(() => captured.find((c) => c.path === '/coupon/generate')?.body).toMatchObject({
    name: '立减 5 元', type: 1, value: 550, limit_use: 50, limit_use_with_user: null, limit_plan_ids: [1], limit_period: ['yearly'], code: null,
  });
  expect(errors).toEqual([]);
});

test('礼品卡：模板奖励按分和字节提交、生成兑换码', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/gift-cards');
  await page.getByText('新人礼包', { exact: true }).click();
  await expect(page.locator('.drawer label:has-text("奖励余额") input')).toHaveValue('10');
  await expect(page.locator('.drawer label:has-text("奖励流量") input')).toHaveValue('10');
  await page.locator('.drawer label:has-text("增加设备数") input').fill('1');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect.poll(() => captured.find((c) => c.path === '/gift-card/update-template')?.body).toMatchObject({
    id: 71, name: '新人礼包', type: 1, status: true, rewards: { balance: 1000, transfer_enable: 10 * 1024 ** 3, device_limit: 1, random_rewards: [] },
    conditions: { new_user_only: false, paid_user_only: false, require_invite: false }, limits: {}, special_config: {},
  });
  await page.getByRole('button', { name: '生成兑换码' }).first().click();
  await page.locator('.modal label:has-text("生成数量") input').fill('5');
  await page.locator('.modal').getByRole('button', { name: '生成', exact: true }).click();
  await expect.poll(() => captured.find((c) => c.path === '/gift-card/generate-codes')?.body).toEqual({ template_id: 71, count: 5, prefix: 'GC', max_usage: 1 });
  await expect(page.getByText('GCABC123')).toBeVisible();
  expect(captured.filter((c) => c.path === '/gift-card/codes').pop()?.body).toEqual({ page: 1, per_page: 20, batch_id: 'batch-2' });
  expect(errors).toEqual([]);
});

test('邀请奖励与流量重置记录：发放、规则保存、作废、筛选参数', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/invite-rewards');
  await expect(page.getByText('alice@example.com', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '手动发放' }).click();
  await page.locator('.modal label:has-text("用户邮箱") input').fill('bob@example.com');
  await page.locator('.modal').getByRole('radio', { name: '流量加油包' }).click();
  await page.locator('.modal label:has-text("加油包额度") input').fill('20');
  await page.getByRole('button', { name: '确认发放' }).click();
  await expect.poll(() => captured.find((c) => c.path === '/invite-reward/grant')?.body).toEqual({ user_email: 'bob@example.com', type: 'topup', amount_gb: 20 });
  await page.getByRole('button', { name: '作废', exact: true }).click();
  await page.locator('.modal').getByRole('button', { name: '作废', exact: true }).click();
  await expect.poll(() => captured.find((c) => c.path === '/invite-reward/void')?.body).toEqual({ id: 101 });
  await page.getByRole('button', { name: '奖励规则' }).click();
  await page.locator('.drawer label:has-text("奖励有效期") input').fill('45');
  await page.locator('.drawer .check-item', { hasText: '标准套餐' }).click();
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect.poll(() => captured.find((c) => c.path === '/invite-reward/config')?.body).toEqual({
    max_hold: 3, valid_days: 45, monthly_reset_limit: 2, topup_rate_percent: 20, topup_cap_gb: 100, min_paid_amount_yuan: 10, trial_plan_id: 0, fixed_credential_excluded_plan_ids: [1],
  });

  await page.goto('/assets/admin-next/#/traffic-reset-logs');
  await expect(page.getByText('用户反馈', { exact: true })).toBeVisible();
  await pick(page.getByRole('combobox', { name: '触发方式' }), 'cron');
  await expect.poll(() => captured.gets.filter((g) => g.path === '/traffic-reset/logs').pop()?.query).toEqual({ trigger_source: 'cron', page: '1', per_page: '20' });
  expect(errors).toEqual([]);
});

test('系统配置：只提交改动字段，敏感字段不改不提交，0/1 开关保持数字', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/settings/site');
  await page.locator('label:has-text("站点名称") input').fill('星屿加速');
  await page.locator('.setting-switch').filter({ hasText: '停止新用户注册' }).locator('label.switch').click();
  await expect(page.getByText('有 2 项修改尚未保存')).toBeVisible();
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect.poll(() => captured.find((c) => c.path === '/config/save')?.body).toEqual({ app_name: '星屿加速', stop_register: 1 });

  captured.length = 0;
  await page.getByRole('tab', { name: '安全设置' }).click();
  await expect(page.getByText('已设置', { exact: true })).toBeVisible();
  await page.locator('label:has-text("Turnstile 站点密钥") input').fill('site-new');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect.poll(() => captured.find((c) => c.path === '/config/save')?.body).toEqual({ turnstile_site_key: 'site-new' });

  captured.length = 0;
  await page.getByRole('textbox', { name: 'Turnstile 密钥' }).fill('new-secret');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect.poll(() => captured.find((c) => c.path === '/config/save')?.body).toEqual({ turnstile_secret_key: 'new-secret' });

  // 未保存时切换分组要确认
  await page.getByRole('tab', { name: '邀请与佣金' }).click();
  await page.getByRole("textbox", { name: "提现方式" }).fill('支付宝,USDT,微信');
  await page.getByRole('tab', { name: '节点通信' }).click();
  await expect(page.getByText('放弃未保存的修改？')).toBeVisible();
  await page.locator('.modal').getByRole('button', { name: '取消' }).click();
  captured.length = 0;
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect.poll(() => captured.find((c) => c.path === '/config/save')?.body).toEqual({ commission_withdraw_method: ['支付宝', 'USDT', '微信'] });
  expect(errors).toEqual([]);
});

test('支付：固定手续费元转分，编辑时密钥掩码原样发回', async ({ page }) => {
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/payments');
  await expect(page.getByText('1.5% + ¥0.29')).toBeVisible();
  await page.getByRole('button', { name: '添加支付方式' }).click();
  await page.locator('.drawer label:has-text("显示名称") input').fill('USDT');
  await pick(page.locator('.drawer label:has-text("支付接口") [data-part=trigger]'), 'EPay');
  await page.locator('.drawer label:has-text("支付网关地址") input').fill('https://p.example.com');
  await page.locator('.drawer label:has-text("商户ID") input').fill('9');
  await page.locator('.drawer label:has-text("通信密钥") input').fill('k-123');
  await page.locator('.drawer label:has-text("固定手续费") input').fill('0.29');
  await page.locator('.drawer label:has-text("百分比手续费") input').fill('2');
  await page.locator('.drawer').getByRole('button', { name: '保存' }).click();
  await expect.poll(() => captured.find((c) => c.path === '/payment/save')?.body).toEqual({
    name: 'USDT', icon: null, payment: 'EPay', config: { url: 'https://p.example.com', pid: '9', key: 'k-123' }, notify_domain: null, handling_fee_fixed: 29, handling_fee_percent: 2,
  });

  captured.length = 0;
  await page.locator('.pay-card').filter({ hasText: '支付宝' }).getByRole('button', { name: '编辑' }).click();
  await expect(page.locator('.drawer .secret-set')).toBeVisible();
  await page.locator('.drawer').getByRole('button', { name: '保存' }).click();
  await expect.poll(() => captured.find((c) => c.path === '/payment/save')?.body).toEqual({
    id: 1, name: '支付宝', icon: null, payment: 'EPay', config: { url: 'https://pay.example.com', pid: '1001', key: '****************' }, notify_domain: null, handling_fee_fixed: 29, handling_fee_percent: 1.5,
  });
  await page.locator('label.switch').filter({ has: page.getByRole('switch', { name: '微信支付 启用' }) }).click();
  await expect.poll(() => captured.find((c) => c.path === '/payment/show')?.body).toEqual({ id: 2 });
});

test('插件、主题、邮件模板：请求格式', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/plugins');
  await page.locator('.plugin-list > li').filter({ hasText: 'EPay' }).getByRole('button', { name: '安装' }).click();
  await expect.poll(() => captured.find((c) => c.path === '/plugin/install')?.body).toEqual({ code: 'epay' });
  await page.locator('.plugin-list > li').filter({ hasText: 'Telegram' }).getByRole('button', { name: '配置' }).click();
  await page.locator('.drawer label:has-text("欢迎标题") input').fill('你好');
  await page.locator('.drawer').getByRole('button', { name: '保存' }).click();
  await expect.poll(() => captured.find((c) => c.path === '/plugin/config')?.body).toEqual({ code: 'telegram', config: { enable_ticket_notify: true, start_welcome_title: '你好' } });

  await page.goto('/assets/admin-next/#/themes');
  await page.getByRole('button', { name: '主题设置' }).click();
  await pick(page.locator('.drawer label:has-text("主题色") [data-part=trigger]'), 'blue');
  await page.locator('.drawer').getByRole('button', { name: '保存' }).click();
  await expect.poll(() => captured.find((c) => c.path === '/theme/saveThemeConfig')?.body).toEqual({ name: 'Xboard', config: { theme_color: 'blue', background_url: '' } });

  await page.goto('/assets/admin-next/#/mail-templates');
  const ta = page.getByRole('textbox', { name: '模板内容' });
  await ta.fill('<p>验证码</p>');
  await page.getByRole('button', { name: '保存' }).click();
  await expect(page.getByText('模板缺少必须的占位符')).toBeVisible();
  await ta.click();
  await page.getByRole('button', { name: /\{\{code\}\}/ }).click();
  await page.getByRole('button', { name: '保存' }).click();
  await expect.poll(() => captured.find((c) => c.path === '/mail/template/save')?.body).toEqual({ name: 'verify', subject: 'Xboard - 邮箱验证码', content: '<p>验证码</p>{{code}}' });

  // 体验包升级邮件：显示码状态，可改升级码
  await page.getByRole('button', { name: /体验包升级/ }).click();
  await expect(page.getByText('优惠码已过期，体验包用户收到的是不带码的普通版')).toBeVisible();
  await page.getByLabel('升级优惠码').fill('UPGRADE30');
  await page.getByRole('button', { name: '保存设置' }).click();
  await expect.poll(() => captured.find((c) => c.path === '/mail/template/trial-upgrade' && c.body)?.body).toEqual({ coupon: 'UPGRADE30', plan_id: 0 });
  expect(errors).toEqual([]);
});

test('系统状态：运行状态、失败任务、操作日志 @mobile', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/system');
  await expect(page.getByText('运行中').first()).toBeVisible();
  await expect(page.getByText('没有检测到运行中的 Horizon')).toBeVisible();
  await page.getByRole('tab', { name: '失败任务' }).click();
  await page.getByText('send_email').click();
  await expect(page.locator('.job-detail')).toContainText('Connection refused');
  await page.getByRole('tab', { name: '操作日志' }).click();
  await page.locator('.link-btn').filter({ hasText: 'payment.save' }).click();
  await expect.poll(() => captured.gets.filter((g) => g.path === '/system/getAuditLog').pop()?.query).toEqual({ current: '1', page_size: '20', action: 'payment.save' });
  expect(errors).toEqual([]);
});

test('旧版后台的页面地址会跳到新版对应页面', async ({ page }) => {
  await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/config/system/email');
  await expect(page).toHaveURL(/#\/settings\/email$/);
  await expect(page.getByRole('heading', { name: '系统配置' })).toBeVisible();
  await page.goto('/assets/admin-next/#/user/manage');
  await expect(page).toHaveURL(/#\/users$/);
});

test('经营分析：时间段参数、KPI 对比、到期未续召回邮件发给名单里的人 @mobile', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/analytics');
  await expect(page.getByRole('heading', { name: '经营分析' })).toBeVisible();
  await expect(page.getByText('¥38420.00')).toBeVisible();
  await expect(page.getByText('68.2%')).toBeVisible();
  const last = () => captured.gets.filter((g) => g.path === '/analytics/overview').at(-1)?.query;
  expect(Number(new Date(last()!.end_date)) - Number(new Date(last()!.start_date))).toBe(29 * 86400000);

  await page.getByRole('radio', { name: '7 天' }).click();
  await expect.poll(() => Number(new Date(last()!.end_date)) - Number(new Date(last()!.start_date))).toBe(6 * 86400000);

  await expect(page.getByText('wang@qq.com')).toBeVisible();
  await page.getByRole('button', { name: '给全部发召回邮件' }).click();
  await expect(page.getByText('收件人：近 30 天到期未续的 4 人')).toBeVisible();
  await page.getByRole('button', { name: '发送', exact: true }).click();
  await page.getByRole('button', { name: '发送', exact: true }).last().click();
  await expect.poll(() => captured.find((c) => c.path === '/user/sendMail')?.body).toMatchObject({ scope: 'selected', user_ids: [201, 202, 203, 204] });
  expect(errors).toEqual([]);
});

test('用户批量操作：延长到期、更换套餐的请求格式', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/users');
  await expect(page.getByText('alice@example.com', { exact: true })).toBeVisible();
  await page.locator('tbody .pk-box').first().click();
  await page.getByRole('button', { name: '批量操作' }).click();
  await page.getByRole('menuitem', { name: /延长到期：已选 1 个/ }).click();
  await page.getByRole('button', { name: '7 天' }).click();
  await page.getByRole('button', { name: '执行' }).click();
  await page.getByRole('button', { name: '确认执行' }).click();
  await expect.poll(() => captured.find((c) => c.path === '/user/batchUpdate')?.body).toEqual({ scope: 'selected', user_ids: [7], action: 'extend', days: 7, include_expired: false });

  await page.getByRole('button', { name: '批量操作' }).click();
  await page.getByRole('menuitem', { name: /更换套餐：全部用户/ }).click();
  await pick(page.getByRole('combobox').last(), '1');
  await page.getByRole('button', { name: '执行' }).click();
  await page.getByRole('textbox').last().fill('全部用户');
  await page.getByRole('button', { name: '确认执行' }).click();
  await expect.poll(() => captured.filter((c) => c.path === '/user/batchUpdate').at(-1)?.body).toEqual({ scope: 'all', action: 'set_plan', plan_id: 1 });
  expect(errors).toEqual([]);
});

test('异常用户：四类列表、封禁邀请人连同被邀请人、按注册 IP 跳到用户筛选 @mobile', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/risk');
  await expect(page.getByRole('heading', { name: '异常用户' })).toBeVisible();
  await expect(page.getByText('alice@example.com')).toBeVisible();
  await expect(page.getByText('限 2 台')).toBeVisible();

  await page.getByRole('button', { name: /流量突增/ }).click();
  await expect(page.getByText('40 倍')).toBeVisible();
  await page.getByRole('radio', { name: '昨天' }).click();
  await expect.poll(() => captured.gets.filter((g) => g.path === '/risk/traffic').length).toBeGreaterThan(1);

  await page.getByRole('button', { name: /邀请异常/ }).click();
  await expect(page.getByText('被邀请人同 IP 注册', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '更多操作' }).first().click();
  await page.getByRole('menuitem', { name: '封禁邀请人和 TA 邀请的 12 人' }).click();
  await page.getByRole('button', { name: '确认封禁' }).click();
  await expect.poll(() => captured.filter((c) => c.path === '/user/ban').map((c) => c.body)).toEqual([
    { scope: 'selected', user_ids: [2] },
    { scope: 'filtered', filter: [{ id: 'invite_user_id', value: 'eq:2' }] },
  ]);

  await page.getByRole('button', { name: /同 IP 批量注册/ }).click();
  await page.getByRole('button', { name: '更多操作' }).first().click();
  await page.getByRole('menuitem', { name: '在用户管理中查看' }).click();
  await expect(page.getByText('注册 IP 等于 5.5.5.5')).toBeVisible();
  await expect.poll(() => captured.filter((c) => c.path === '/user/fetch').at(-1)?.body?.filter).toContainEqual({ id: 'register_ip', value: 'eq:5.5.5.5' });
  expect(errors).toEqual([]);
});

test('经营分析：注册转化漏斗按来源切换 @mobile', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/analytics');
  await expect(page.getByText('注册转化漏斗')).toBeVisible();
  await expect(page.getByText('35.4%', { exact: true })).toBeVisible();
  await expect(page.getByText('58.1% 的人注册当天就付了款')).toBeVisible();
  await page.getByRole('radio', { name: '邀请', exact: true }).click();
  await expect(page.getByText('44.2%').first()).toBeVisible();
  await page.getByRole('radio', { name: '7 天' }).click();
  await expect.poll(() => captured.gets.filter((g) => g.path === '/analytics/funnel').length).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});

test('佣金管理：确认发放只提交已完成订单，切换发放中和流水 @mobile', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/commission');
  await expect(page.getByRole('heading', { name: '佣金管理' })).toBeVisible();
  await expect(page.getByText('¥1286.50')).toBeVisible();
  await expect(page.getByText('kevin@gmail.com').first()).toBeVisible();
  // 全选时未完成的订单（开通中）不会被选上
  await page.locator('.pk-check:has(input[aria-label="全选本页"]) .pk-box:visible').first().click();
  await expect(page.getByText('已选 2 笔')).toBeVisible();
  await page.getByRole('button', { name: '确认发放' }).click();
  await page.getByRole('button', { name: '确认发放' }).last().click();
  await expect.poll(() => captured.find((c) => c.path === '/commission/batchUpdate')?.body).toEqual({ ids: [501, 502], commission_status: 1 });

  await page.getByRole('radio', { name: '发放流水' }).click();
  await expect.poll(() => captured.gets.some((g) => g.path === '/commission/logs')).toBe(true);
  await expect(page.getByText('¥3.00')).toBeVisible();
  expect(errors).toEqual([]);
});

test('节点趋势、邮件记录、告警中心与仪表盘告警横幅 @mobile', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await expect(page.getByText('4 项需要处理')).toBeVisible();
  await page.getByText('4 项需要处理').click();
  await expect(page.getByRole('heading', { name: '告警中心' })).toBeVisible();
  await expect(page.getByText('新加坡 03（2 小时前掉线）')).toBeVisible();
  await page.getByRole('button', { name: /去处理/ }).first().click();

  await expect(page.getByRole('heading', { name: '节点趋势' })).toBeVisible();
  await expect(page.getByText('3 小时 5 分')).toBeVisible();
  await expect(page.getByText('同主节点')).toBeVisible();

  await page.goto('/assets/admin-next/#/mail-log');
  await expect(page.getByRole('heading', { name: '邮件记录' })).toBeVisible();
  await expect(page.getByText('邮箱验证码').first()).toBeVisible();
  await page.getByRole('button', { name: /近 24 小时失败/ }).click();
  await expect.poll(() => captured.gets.filter((g) => g.path === '/mail/log/fetch').at(-1)?.query.failed).toBe('1');
  await expect(page.getByText('发送失败').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('优惠券效果、月度报表导出 CSV @mobile', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/coupons');
  await expect(page.getByText('¥1284.00')).toBeVisible();
  await expect(page.getByText('占同期收入 12.6%')).toBeVisible();
  await expect(page.getByText('还没人用')).toBeVisible();
  await page.getByRole('radio', { name: '90 天' }).click();
  await expect.poll(() => captured.gets.filter((g) => g.path === '/coupon/stats').length).toBeGreaterThan(1);

  await page.goto('/assets/admin-next/#/analytics');
  await expect(page.getByText('月度报表')).toBeVisible();
  const year = new Date().getFullYear();
  await expect(page.getByText(`${year}-01`, { exact: true })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出 CSV' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(`monthly-report-${year}.csv`);
  await page.getByRole('radio', { name: String(year - 1) }).click();
  await expect.poll(() => captured.gets.filter((g) => g.path === '/analytics/monthly').at(-1)?.query.year).toBe(String(year - 1));
  expect(errors).toEqual([]);
});

test('用户时间线、定时群发与取消', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/users');
  await page.getByText('alice@example.com', { exact: true }).click();
  await page.getByRole('tab', { name: '时间线' }).click();
  await expect(page.getByText('续费 · 标准套餐 · 季付')).toBeVisible();
  await expect.poll(() => captured.gets.find((g) => g.path === '/user/timeline')?.query.id).toBe('7');
  await page.getByRole('radio', { name: '后台操作' }).click();
  await expect(page.getByText('延长到期 7 天')).toBeVisible();
  await expect(page.getByText('续费 · 标准套餐 · 季付')).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.locator('tbody .pk-box').first().click();
  await page.getByRole('button', { name: '批量操作' }).click();
  await page.getByRole('menuitem', { name: /发送邮件：已选 1 个/ }).click();
  await page.getByLabel('主题').fill('活动');
  await page.locator('.modal textarea').fill('你好');
  await page.getByRole('radio', { name: '定时发送' }).click();
  const at = new Date(Date.now() + 2 * 86400_000);
  const p = (n: number) => String(n).padStart(2, '0');
  await pickDateTime(page.getByLabel('发送时间'), `${at.getFullYear()}-${p(at.getMonth() + 1)}-${p(at.getDate())}`, 10, 0);
  await page.getByRole('button', { name: '定时发送' }).last().click();
  await page.getByRole('button', { name: '定时发送' }).last().click();
  await expect.poll(() => captured.find((c) => c.path === '/user/sendMail')?.body).toMatchObject({ scope: 'selected', user_ids: [7], subject: '活动', content: '你好', send_at: Date.UTC(at.getFullYear(), at.getMonth(), at.getDate(), 2) / 1000 }); // 浏览器时区是 Asia/Shanghai，10:00 = UTC 02:00

  await page.goto('/assets/admin-next/#/mail-log?view=schedule');
  await expect(page.getByText('双十二续费 8 折')).toBeVisible();
  await expect(page.getByText('已排队 1284 封')).toBeVisible();
  await page.getByRole('button', { name: '取消', exact: true }).first().click();
  await page.getByRole('button', { name: '取消发送' }).click();
  await expect.poll(() => captured.find((c) => c.path === '/mail/schedule/cancel')?.body).toEqual({ id: 3 });
  expect(errors).toEqual([]);
});

test('VPS 资产：卡片、到期颜色、筛选、编辑提交和删除二次确认 @mobile', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/vps');
  await expect(page.getByRole('heading', { name: 'VPS 资产' })).toBeVisible();
  // 已退订不计入总数；30 天内到期 4 台
  await expect(page.locator('.vps-kpi').first()).toContainText('7');
  await expect(page.locator('.vps-kpi').nth(2)).toContainText('4');

  const card = (name: string) => page.locator('.vps-card', { has: page.getByText(name, { exact: true }) });
  await expect(card('日本住宅出口').locator('.vps-expiry')).toHaveClass(/is-danger/);
  await expect(card('香港入口机').locator('.vps-expiry')).toHaveClass(/is-warn/);
  await expect(card('美西住宅出口').locator('.vps-expiry')).toHaveClass(/is-expired/);
  await expect(card('美西住宅出口')).toContainText('已过期 3 天');
  await expect(card('商城主站')).toContainText('自动续费');
  await expect(card('洛杉矶中转')).toContainText('约 $3.83/月');

  await pick(page.getByLabel('按商家筛选'), 'vps.cat');
  await expect(page.locator('.vps-card')).toHaveCount(2);
  await pick(page.getByLabel('按商家筛选'), '');
  await page.getByRole('radio', { name: /备用/ }).click();
  await expect(page.locator('.vps-card')).toHaveCount(1);
  await page.getByRole('radio', { name: /全部/ }).click();

  await card('香港入口机').getByRole('button', { name: '香港入口机 的操作' }).click();
  await page.getByRole('menuitem', { name: '编辑' }).click();
  await page.locator('.modal label:has-text("本月已用") input').fill('950');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect.poll(() => captured.find((c) => c.path === '/vps/save')?.body).toMatchObject({
    id: 1, name: '香港入口机', provider: 'RakSmart', traffic_used_gb: '950', machine_id: '3', status: 'active', auto_renew: false,
    expires_at: vpsFetch().items[0].expires_at, // 没改日期时保留原时间戳
  });

  // 菜单遇到滚动会自动关闭：先把卡片滚到视口中间再打开
  // 弹窗关闭后焦点会回到原来的菜单按钮（页面会滚回去），等弹窗完全关掉再操作
  await expect(page.locator('.modal')).toHaveCount(0);
  await expect(page.getByText('已保存')).toBeVisible();
  // 「已保存」提示会盖住手机底部的动作面板，等它消失
  await expect(page.getByText('已保存')).toBeHidden({ timeout: 10_000 });
  // 滚动事件在下一帧才派发，等两帧再点，免得刚打开的菜单被滚动关掉
  await card('新加坡灾备').evaluate((el) => new Promise<void>((resolve) => {
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
  await card('新加坡灾备').getByRole('button', { name: '新加坡灾备 的操作' }).click();
  await page.getByRole('menuitem', { name: '删除' }).click();
  await expect(page.getByRole('heading', { name: '删除「新加坡灾备」？' })).toBeVisible();
  expect(captured.find((c) => c.path === '/vps/drop')).toBeUndefined();
  expect(errors).toEqual([]);
});

test('活动管理：列表、新建活动提交的字段、关联优惠码提示 @mobile', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/activities');
  await expect(page.getByRole('heading', { name: '活动管理' })).toBeVisible();
  await expect(page.getByText('年付限时 8 折').first()).toBeVisible();
  await expect(page.getByText('券 NEWYEAR')).toBeVisible();

  await page.getByRole('button', { name: '新建活动' }).first().click();
  await page.getByRole('textbox', { name: '标题*' }).fill('周年庆 7 折');
  await page.getByLabel('票券大字').fill('7');
  await pick(page.getByLabel('关联优惠码'), '61');
  await expect(page.getByText(/比活动早结束/)).toBeVisible();
  await page.getByRole('button', { name: '创建活动' }).click();
  const save = captured.find((c) => c.path === '/activity/save');
  expect(save?.body).toMatchObject({ title: '周年庆 7 折', type: 'coupon', badge_value: '7', badge_unit: '折', color: 'sunset', action_type: 'plan', action_text: '领券购买', coupon_id: 61, show: true, home: true, plan_ids: null });
  expect(save?.body.id).toBeUndefined();
  expect(errors).toEqual([]);
});

test('每日签到：统计、改奖励档位后保存的字段 @mobile', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/checkin');
  await expect(page.getByRole('heading', { name: '每日签到' })).toBeVisible();
  await expect(page.getByText('alice@example.com')).toBeVisible();
  await expect(page.getByText(/实抵 52/)).toBeVisible();
  await page.getByLabel('第 1 天奖励').fill('150');
  await page.getByRole('button', { name: '减一档' }).click();
  await page.getByRole('button', { name: '保存规则' }).click();
  const save = captured.find((c) => c.path === '/checkin/config/save');
  expect(save?.body).toMatchObject({ enable: true, rewards: [150, 100, 200, 200, 300, 300], plan_ids: [] });
  expect(errors).toEqual([]);
});

test('幸运抽奖：奖品编辑、概率校验、保存的字段 @mobile', async ({ page }) => {
  const errors = collectErrors(page);
  const captured = await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/lottery');
  await expect(page.getByRole('heading', { name: '幸运抽奖' })).toBeVisible();
  await expect(page.getByText('LTK2Q9XW7A')).toBeVisible();
  await expect(page.getByText('谢谢参与 44.5%')).toBeVisible();
  await page.getByLabel('奖品 5 概率').fill('90');
  await expect(page.getByText(/概率加起来不能超过 100%/)).toBeVisible();
  await expect(page.getByRole('button', { name: '保存设置' })).toBeDisabled();
  await page.getByLabel('奖品 5 概率').fill('30');
  // 分组概率：体验包新手的 8 折券 15% × 2 × 3 = 90%，合计超过 100% 时按比例缩放
  await expect(page.getByText('体验包·新手').first()).toBeVisible();
  await page.getByLabel('体验包余额倍率').fill('0.25');
  await page.getByLabel('测试账号').fill('1, 25');
  await page.getByRole('button', { name: '加奖品' }).click();
  await page.getByLabel('奖品 7 数值').fill('2');
  await page.getByLabel('奖品 7 概率').fill('5');
  await page.getByRole('button', { name: '保存设置' }).click();
  const save = captured.find((c) => c.path === '/lottery/save');
  const prizes = (save?.body as { prizes: Array<Record<string, unknown>> }).prizes;
  expect(prizes).toHaveLength(7);
  expect(prizes[2]).toMatchObject({ id: 3, type: 'coupon', value: 20, rate: 1500, coupon_type: 2, coupon_period: ['year_price'] });
  expect(prizes[6]).toMatchObject({ name: '2 GB抵扣流量', type: 'traffic', value: 2048, rate: 500, stock: null });
  expect((save?.body as { settings: Record<string, unknown> }).settings).toMatchObject({ rate_newbie: 2, rate_trial_coupon: 3, rate_trial_balance: 0.25, test_user_ids: '1, 25' });
  expect(errors).toEqual([]);
});

test('表单控件：下拉开着时 Esc / 返回键只关下拉，数字框加减按钮，日期选择 @mobile', async ({ page, isMobile }) => {
  const errors = collectErrors(page);
  await mockApi(page);
  await login(page);
  await page.goto('/assets/admin-next/#/vps');
  await page.locator('.vps-card').first().getByRole('button', { name: /的操作/ }).click({ force: true });
  await page.getByRole('menuitem', { name: '编辑' }).click();
  const modal = page.locator('.modal');
  await expect(modal).toBeVisible();

  const cycle = modal.locator('label:has-text("计费周期") [data-part=trigger]');
  await cycle.click();
  await expect(page.locator('[data-scope=select][data-part=content][data-state=open]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-scope=select][data-part=content][data-state=open]')).toHaveCount(0);
  await expect(modal).toBeVisible();
  if (isMobile) {
    // 手机上下拉是底部抽屉，返回键先关它
    await cycle.click();
    await page.goBack();
    await expect(page.locator('[data-scope=select][data-part=content][data-state=open]')).toHaveCount(0);
    await expect(modal).toBeVisible();
  }
  await pick(cycle, 'yearly');
  await expect(cycle).toContainText('年付');

  // 数字框：加减按钮按 step 变化，不低于 min
  const port = modal.locator('label:has-text("SSH 端口")');
  const portInput = port.locator('input');
  await portInput.fill('1');
  await port.getByRole('button', { name: '减少' }).click({ force: true });
  await expect(portInput).toHaveValue('1');
  await port.getByRole('button', { name: '增加' }).click();
  await expect(portInput).toHaveValue('2');
  await portInput.press('ArrowUp');
  await expect(portInput).toHaveValue('3');

  // 日期：点日历里的日子，触发框显示新日期
  const buy = modal.locator('label:has-text("购买日") [data-part=trigger]');
  await buy.click();
  const pop = page.locator('[data-scope=date-picker][data-part=content][data-state=open]');
  await pop.locator('[data-part=table-cell-trigger]:not([data-outside-range])').first().click();
  await expect(buy).toContainText(/\d{4}-\d{2}-01/);
  expect(errors).toEqual([]);
});
