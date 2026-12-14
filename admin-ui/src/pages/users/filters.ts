import type { Filter } from '../../lib/types';
import { gbToBytes } from '../../lib/format';

// 高级筛选可用字段，与旧后台一致（见 public/assets/admin 的用户筛选面板）
export type FieldType = 'text' | 'number' | 'gb' | 'date' | 'plan' | 'banned' | 'boolean';
export interface AdvField {
  id: string;
  label: string;
  type: FieldType;
  ops: Array<'contains' | 'eq' | 'gt' | 'lt'>;
}

export const ADV_FIELDS: AdvField[] = [
  { id: 'email', label: '邮箱', type: 'text', ops: ['contains', 'eq'] },
  { id: 'id', label: '用户 ID', type: 'number', ops: ['eq', 'gt', 'lt'] },
  { id: 'plan_id', label: '订阅', type: 'plan', ops: ['eq'] },
  { id: 'transfer_enable', label: '总流量', type: 'gb', ops: ['gt', 'lt', 'eq'] },
  { id: 'total_used', label: '已用流量', type: 'gb', ops: ['gt', 'lt', 'eq'] },
  { id: 'online_count', label: '在线设备', type: 'number', ops: ['eq', 'gt', 'lt'] },
  { id: 'expired_at', label: '到期时间', type: 'date', ops: ['lt', 'gt', 'eq'] },
  { id: 'uuid', label: 'UUID', type: 'text', ops: ['eq'] },
  { id: 'token', label: 'Token', type: 'text', ops: ['eq'] },
  { id: 'banned', label: '账号状态', type: 'banned', ops: ['eq'] },
  { id: 'remarks', label: '备注', type: 'text', ops: ['contains', 'eq'] },
  { id: 'register_ip', label: '注册 IP', type: 'text', ops: ['eq', 'contains'] },
  { id: 'invite_user.email', label: '邀请人邮箱', type: 'text', ops: ['contains', 'eq'] },
  { id: 'invite_user_id', label: '邀请人 ID', type: 'number', ops: ['eq'] },
  { id: 'is_admin', label: '管理员', type: 'boolean', ops: ['eq'] },
  { id: 'is_staff', label: '员工', type: 'boolean', ops: ['eq'] },
];

export const OP_LABEL: Record<string, string> = { contains: '包含', eq: '等于', gt: '大于', lt: '小于' };

export interface AdvCondition {
  field: string;
  op: string;
  /** 表单里的原始值：GB 字段是 GB 数，日期是 yyyy-mm-dd，布尔是 '1'/'0' */
  value: string;
}

export function conditionToFilter(c: AdvCondition): Filter | null {
  const f = ADV_FIELDS.find((x) => x.id === c.field);
  if (!f || c.value === '') return null;
  let v: string | number = c.value;
  if (f.type === 'gb') v = gbToBytes(Number(c.value));
  if (f.type === 'date') v = Math.floor(new Date(`${c.value}T00:00:00`).getTime() / 1000);
  if (c.op === 'contains') return { id: f.id, value: String(v) };
  return { id: f.id, value: `${c.op}:${v}` };
}

export function describeCondition(c: AdvCondition, planName: (id: string) => string): string {
  const f = ADV_FIELDS.find((x) => x.id === c.field);
  if (!f) return '';
  let v = c.value;
  if (f.type === 'gb') v = `${c.value} GB`;
  if (f.type === 'plan') v = planName(c.value);
  if (f.type === 'banned') v = c.value === '1' ? '封禁' : '正常';
  if (f.type === 'boolean') v = c.value === '1' ? '是' : '否';
  return `${f.label} ${OP_LABEL[c.op] ?? c.op} ${v}`;
}

export type QuickStatus = '' | 'normal' | 'banned';
export type QuickExpire = '' | 'expired' | 'soon' | 'permanent';

export interface UserQuery {
  q: string;
  status: QuickStatus;
  plan: string; // '' | 'none' | id
  expire: QuickExpire;
  inviter: string; // 邀请人 ID
  adv: AdvCondition[];
}

export function buildUserFilters(query: UserQuery): Filter[] {
  const filters: Filter[] = [];
  const now = Math.floor(Date.now() / 1000);
  if (query.q.trim()) filters.push({ id: 'email', value: query.q.trim() });
  if (query.status === 'normal') filters.push({ id: 'banned', value: 'eq:0' });
  if (query.status === 'banned') filters.push({ id: 'banned', value: 'eq:1' });
  if (query.plan === 'none') filters.push({ id: 'plan_id', value: 'null:' });
  else if (query.plan) filters.push({ id: 'plan_id', value: `eq:${query.plan}` });
  if (query.expire === 'expired') filters.push({ id: 'expired_at', value: `lt:${now}` });
  if (query.expire === 'soon') {
    filters.push({ id: 'expired_at', value: `gte:${now}` });
    filters.push({ id: 'expired_at', value: `lte:${now + 7 * 86400}` });
  }
  if (query.expire === 'permanent') filters.push({ id: 'expired_at', value: 'null:' });
  if (query.inviter) filters.push({ id: 'invite_user_id', value: `eq:${query.inviter}` });
  for (const c of query.adv) {
    const f = conditionToFilter(c);
    if (f) filters.push(f);
  }
  return filters;
}
