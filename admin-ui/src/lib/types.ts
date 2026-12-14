// 接口返回的数据结构（只列出页面用到的字段）

export interface Plan {
  id: number;
  name: string;
  group_id: number | null;
  group?: { id: number; name: string } | null;
  /** 单位 GB */
  transfer_enable?: number;
  prices?: Record<string, number | string | null> | null;
  show?: boolean;
  sell?: boolean;
  renew?: boolean;
  sort?: number | null;
  content?: string | null;
  tags?: string[] | null;
  /** Mbps，null 表示不限 */
  speed_limit?: number | null;
  device_limit?: number | null;
  capacity_limit?: number | null;
  /** null 跟随系统设置，0 每月首日，1 每月购买日，2 不重置，3 每年首日，4 每年购买日 */
  reset_traffic_method?: number | null;
  users_count?: number;
  active_users_count?: number;
}

export const RESET_METHODS: Array<{ value: number | null; label: string }> = [
  { value: null, label: '跟随系统设置' },
  { value: 0, label: '每月首日' },
  { value: 1, label: '每月购买日' },
  { value: 2, label: '不重置' },
  { value: 3, label: '每年首日' },
  { value: 4, label: '每年购买日' },
];

export interface ServerRoute {
  id: number;
  remarks: string;
  match: string[];
  action: 'block' | 'direct' | 'dns' | 'proxy';
  action_value: string | null;
}

export interface Machine {
  id: number;
  name: string;
  notes: string | null;
  is_active: boolean;
  last_seen_at: number | null;
  load_status: { cpu?: number; mem?: { total: number; used: number }; disk?: { total: number; used: number }; [k: string]: unknown } | null;
  servers_count: number;
  created_at: number;
}

export interface ServerNode {
  id: number;
  type: string;
  name: string;
  code: string | null;
  host: string;
  port: string | number;
  server_port: number;
  group_ids: Array<number | string> | null;
  groups?: Array<{ id: number; name: string }>;
  route_ids: Array<number | string> | null;
  parent_id: number | null;
  parent?: { id: number; name: string } | null;
  machine_id: number | null;
  tags: string[] | null;
  rate: string | number;
  rate_time_enable?: boolean;
  show: boolean | number;
  enabled: boolean;
  sort: number | null;
  u: number;
  d: number;
  transfer_enable: number | null;
  online: number | string;
  online_conn?: number;
  is_online: number;
  /** 0 离线，1 在线但未推送，2 正常 */
  available_status: 0 | 1 | 2;
  last_check_at: number | null;
  last_push_at: number | null;
  load_status?: { cpu?: number; mem?: { total: number; used: number } } | null;
}

export const NODE_TYPES: Array<{ value: string; label: string; color: string }> = [
  { value: 'shadowsocks', label: 'Shadowsocks', color: '#489851' },
  { value: 'vmess', label: 'VMess', color: '#CB3180' },
  { value: 'trojan', label: 'Trojan', color: '#EBB749' },
  { value: 'hysteria', label: 'Hysteria', color: '#5684e6' },
  { value: 'vless', label: 'VLESS', color: '#1a1a1a' },
  { value: 'tuic', label: 'TUIC', color: '#00C853' },
  { value: 'socks', label: 'SOCKS', color: '#2196F3' },
  { value: 'naive', label: 'Naive', color: '#9C27B0' },
  { value: 'http', label: 'HTTP', color: '#FF5722' },
  { value: 'mieru', label: 'Mieru', color: '#4CAF50' },
  { value: 'anytls', label: 'AnyTLS', color: '#7E57C2' },
];

export interface ServerGroup {
  id: number;
  name: string;
  users_count?: number;
  server_count?: number;
}

export interface User {
  id: number;
  email: string;
  uuid: string;
  token: string;
  invite_user_id: number | null;
  invite_user?: { id: number; email: string } | null;
  plan_id: number | null;
  plan?: { id: number; name: string } | null;
  group_id: number | null;
  group?: { id: number; name: string } | null;
  transfer_enable: number;
  u: number;
  d: number;
  total_used?: number;
  speed_limit: number | null;
  device_limit: number | null;
  online_count: number | null;
  banned: number | boolean;
  is_admin: number | boolean;
  is_staff: number | boolean;
  expired_at: number | null;
  balance: number; // 元（接口已除以 100）
  commission_balance: number; // 元
  commission_type: number;
  commission_rate: number | null;
  discount: number | null;
  remarks: string | null;
  t: number | null; // 最后在线（节点上报）
  last_login_at: number | null;
  last_login_ip?: string | null;
  last_online_at?: number | null;
  next_reset_at: number | null;
  last_reset_at: number | null;
  reset_count?: number;
  telegram_id?: number | null;
  subscribe_url: string;
  created_at: number;
  updated_at: number;
}

export interface Order {
  id: number;
  user_id: number;
  plan_id: number;
  plan?: { id: number; name: string } | null;
  trade_no: string;
  callback_no?: string | null;
  period: string; // 旧版周期键，如 month_price
  type: number;
  status: number;
  total_amount: number; // 分
  balance_amount?: number | null;
  discount_amount?: number | null;
  surplus_amount?: number | null;
  refund_amount?: number | null;
  handling_amount?: number | null;
  commission_balance: number; // 分
  actual_commission_balance?: number | null;
  commission_status: number;
  invite_user_id: number | null;
  coupon_id?: number | null;
  payment_id?: number | null;
  paid_at?: number | null;
  created_at: number;
  updated_at: number;
  // detail 接口额外返回
  user?: { id: number; email: string } | null;
  invite_user?: { id: number; email: string } | null;
  commission_log?: Array<{ id: number; get_amount: number; created_at: number }> | null;
  surplus_orders?: Order[];
}

export const ORDER_STATUS: Record<number, { label: string; tone: 'warning' | 'info' | 'neutral' | 'success' | 'accent' }> = {
  0: { label: '待支付', tone: 'warning' },
  1: { label: '开通中', tone: 'info' },
  2: { label: '已取消', tone: 'neutral' },
  3: { label: '已完成', tone: 'success' },
  4: { label: '已折抵', tone: 'accent' },
};

export const ORDER_TYPE: Record<number, string> = {
  1: '新购',
  2: '续费',
  3: '升级',
  4: '流量重置',
};

export const COMMISSION_STATUS: Record<number, { label: string; tone: 'warning' | 'info' | 'success' | 'danger' }> = {
  0: { label: '待确认', tone: 'warning' },
  1: { label: '发放中', tone: 'info' },
  2: { label: '有效', tone: 'success' },
  3: { label: '无效', tone: 'danger' },
};

/** 旧版周期键（接口返回与 order/assign 使用） -> 名称、新版键 */
export const PERIODS: Array<{ legacy: string; key: string; label: string }> = [
  { legacy: 'month_price', key: 'monthly', label: '月付' },
  { legacy: 'quarter_price', key: 'quarterly', label: '季付' },
  { legacy: 'half_year_price', key: 'half_yearly', label: '半年付' },
  { legacy: 'year_price', key: 'yearly', label: '年付' },
  { legacy: 'two_year_price', key: 'two_yearly', label: '两年付' },
  { legacy: 'three_year_price', key: 'three_yearly', label: '三年付' },
  { legacy: 'onetime_price', key: 'onetime', label: '一次性' },
  { legacy: 'reset_price', key: 'reset_traffic', label: '流量重置包' },
];

export function periodLabel(p: string): string {
  return PERIODS.find((x) => x.legacy === p || x.key === p)?.label ?? p;
}

/** 后端列表筛选条件，与旧后台一致：{id, value}，value 为 "op:值"、数组（in）或普通字符串（模糊匹配） */
export interface Filter {
  id: string;
  value: string | number | Array<string | number>;
}

// ---------- 第三档：工单、公告、知识库、优惠券、礼品卡、流量重置、邀请奖励 ----------

export interface TicketMessage {
  id: number;
  ticket_id: number;
  user_id: number;
  message: string;
  is_from_admin: boolean;
  is_from_user: boolean;
  created_at: number;
}

export interface Ticket {
  id: number;
  user_id: number;
  subject: string;
  /** 0 低 1 中 2 高（库里可能是字符串） */
  level: number | string | null;
  /** 0 处理中 1 已关闭 */
  status: number;
  /** 0 待回复 1 已回复 */
  reply_status: number | null;
  user?: User | null;
  messages?: TicketMessage[];
  created_at: number;
  updated_at: number;
}

export const TICKET_LEVEL: Record<number, { label: string; tone: 'neutral' | 'warning' | 'danger' }> = {
  0: { label: '低', tone: 'neutral' },
  1: { label: '中', tone: 'warning' },
  2: { label: '高', tone: 'danger' },
};

export interface Notice {
  id: number;
  title: string;
  content: string;
  img_url: string | null;
  tags: string[] | null;
  show: boolean;
  publish_at?: number | null;
  sort: number | null;
  created_at: number;
  updated_at: number;
}

export interface Knowledge {
  id: number;
  title: string;
  category: string;
  language?: string;
  body?: string;
  show: boolean;
  sort?: number | null;
  updated_at: number;
}

export const KNOWLEDGE_LANGUAGES: Array<{ value: string; label: string }> = [
  { value: 'zh-CN', label: '简体中文' },
  { value: 'zh-TW', label: '繁體中文' },
  { value: 'en-US', label: 'English' },
  { value: 'ja-JP', label: '日本語' },
  { value: 'ko-KR', label: '한국어' },
  { value: 'vi-VN', label: 'Tiếng Việt' },
  { value: 'ru-RU', label: 'Русский' },
];

export interface Coupon {
  id: number;
  code: string;
  name: string;
  /** 1 按金额（value 单位：分） 2 按比例（value 为折扣百分比） */
  type: number;
  value: number;
  show: boolean;
  limit_use: number | null;
  limit_use_with_user: number | null;
  limit_plan_ids: Array<number | string> | null;
  limit_period: string[] | null;
  started_at: number;
  ended_at: number;
  created_at: number;
  /** 码主用户ID，空为管理员创建 */
  user_id?: number | null;
  owner_email?: string | null;
  used_count?: number;
  /** 已付款订单（含 0 元单）：单数、实收、折扣、人数、其中新购单数，金额单位分 */
  effect?: { orders: number; paid: number; discount: number; users: number; new_orders: number };
}

export interface GiftCardRewards {
  balance?: number; // 分
  transfer_enable?: number; // 字节
  expire_days?: number;
  device_limit?: number;
  reset_package?: boolean;
  plan_id?: number;
  plan_validity_days?: number;
  random_rewards?: Array<{ weight: number; balance?: number; transfer_enable?: number; expire_days?: number; device_limit?: number }>;
  [k: string]: unknown;
}

export interface GiftCardTemplate {
  id: number;
  name: string;
  description: string | null;
  type: number;
  status: boolean;
  conditions: Record<string, unknown> | unknown[] | null;
  rewards: GiftCardRewards | unknown[] | null;
  limits: Record<string, unknown> | unknown[] | null;
  special_config: Record<string, unknown> | unknown[] | null;
  icon: string | null;
  background_image: string | null;
  theme_color: string | null;
  sort: number;
  created_at: number;
  updated_at: number;
}

export const GIFT_CARD_TYPES: Record<number, { label: string; tone: 'info' | 'accent' | 'warning' }> = {
  1: { label: '通用礼品卡', tone: 'info' },
  2: { label: '套餐礼品卡', tone: 'accent' },
  3: { label: '盲盒礼品卡', tone: 'warning' },
};

export interface GiftCardCode {
  id: number;
  template_id: number;
  template?: { id: number; name: string } | null;
  code: string;
  batch_id: string;
  /** 0 未使用 1 已使用 2 已过期 3 已禁用 */
  status: number;
  user_id: number | null;
  user?: { id: number; email: string } | null;
  used_at: number | null;
  expires_at: number | null;
  usage_count: number;
  max_usage: number;
  created_at: number;
}

export const GIFT_CODE_STATUS: Record<number, { label: string; tone: 'success' | 'neutral' | 'warning' | 'danger' }> = {
  0: { label: '未使用', tone: 'success' },
  1: { label: '已使用', tone: 'neutral' },
  2: { label: '已过期', tone: 'warning' },
  3: { label: '已禁用', tone: 'danger' },
};

export interface GiftCardUsage {
  id: number;
  code: string;
  template_name: string;
  user_email: string;
  invite_user_email: string | null;
  rewards_given: GiftCardRewards | null;
  invite_rewards: GiftCardRewards | null;
  multiplier_applied: number | string | null;
  created_at: number;
}

export interface TrafficResetLog {
  id: number;
  user_id: number;
  user_email: string;
  reset_type: string;
  reset_type_name: string;
  /** ISO 时间字符串 */
  reset_time: string;
  old_traffic: { upload: number; download: number; total: number; formatted: string };
  new_traffic: { upload: number; download: number; total: number; formatted: string };
  trigger_source: string;
  trigger_source_name: string;
  metadata: Record<string, unknown> | null;
}

export interface InviteRewardRow {
  id: number;
  user_id: number;
  user_email: string;
  invitee_email: string | null;
  order_id: number | null;
  type: 'reset' | 'topup';
  type_name: string;
  amount: number;
  amount_gb: number;
  /** 0 未使用 1 已使用 2 已过期/已作废 */
  status: number;
  status_name: string;
  created_at: number;
  expires_at: number;
  used_at: number | null;
}

export interface InviteRewardConfig {
  max_hold: number;
  valid_days: number;
  monthly_reset_limit: number;
  topup_rate_percent: number;
  topup_cap_gb: number;
  min_paid_amount_yuan: number;
  trial_plan_id: number;
  fixed_credential_excluded_plan_ids: number[];
}

/** traffic-reset/logs、invite-reward/fetch 的分页格式 */
export interface PagedWithMeta<T> {
  data: T[];
  pagination: { current_page: number; last_page: number; per_page: number; total: number };
}

// ---------- 第四档 ----------

export interface PaymentMethod {
  id: number;
  uuid: string;
  payment: string;
  name: string;
  icon: string | null;
  config: Record<string, unknown> | null;
  notify_domain: string | null;
  notify_url: string;
  /** 固定手续费，单位分 */
  handling_fee_fixed: number | null;
  /** 百分比手续费 */
  handling_fee_percent: number | string | null;
  enable: boolean | number;
  sort: number | null;
  created_at?: number;
  updated_at?: number;
}

export interface PluginInfo {
  code: string;
  name: string;
  version: string;
  description: string;
  author: string;
  type: 'feature' | 'payment' | string;
  is_installed: boolean;
  is_enabled: boolean;
  is_protected: boolean;
  can_be_deleted: boolean;
  config: Record<string, any>;
  readme: string;
  need_upgrade: boolean;
  admin_menus?: unknown;
  admin_crud?: unknown;
}

export interface ThemeConfigField {
  label: string;
  placeholder?: string;
  field_name: string;
  field_type: 'input' | 'select' | 'textarea' | string;
  select_options?: Record<string, string>;
  default_value?: string;
}

export interface ThemeInfo {
  name: string;
  description?: string;
  version?: string;
  images?: string;
  configs?: ThemeConfigField[];
  can_delete: boolean;
  is_system: boolean;
}

export interface MailTemplateSummary {
  name: string;
  label: string;
  customized: boolean;
  subject: string | null;
  updated_at: number | null;
}

export interface MailTemplateDetail {
  name: string;
  label: string;
  required_vars: string[];
  optional_vars: string[];
  customized: boolean;
  subject: string;
  content: string;
}

export interface AuditLog {
  id: number;
  admin_id: number;
  admin?: { id: number; email: string } | null;
  action: string;
  method: string;
  uri: string;
  request_data: string | null;
  ip: string | null;
  created_at: number;
}
