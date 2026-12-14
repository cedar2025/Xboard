import type { ReactNode } from 'react';
import { Clock, Gift, Globe, Sparkles, Tag, Users } from 'lucide-react';

export type ActivityType = 'coupon' | 'invite' | 'giftcard' | 'node' | 'general';
export type ActivityStatus = 'upcoming' | 'ongoing' | 'ended';
export type ActivityAudience = 'all' | 'active' | 'expired' | 'none';
export type ActivityAction = 'none' | 'plan' | 'invite' | 'giftcard' | 'url';

export interface Activity {
  id: number;
  title: string;
  subtitle: string | null;
  type: ActivityType;
  badge_value: string | null;
  badge_unit: string | null;
  color: string;
  img_url: string | null;
  content: string | null;
  start_at: number;
  end_at: number | null;
  show: boolean;
  home: boolean;
  popup: boolean;
  audience: ActivityAudience;
  plan_ids: number[] | null;
  action_type: ActivityAction;
  action_text: string | null;
  action_value: string | null;
  action_period: string | null;
  coupon_id: number | null;
  coupon?: { id: number; name: string; code: string; started_at: number; ended_at: number; show: boolean } | null;
  sort: number;
  views: number;
  clicks: number;
  status: ActivityStatus;
  effect: { orders: number; users: number; paid: number };
  created_at: number;
  updated_at: number;
}

/** 与用户端 ios-app.js 的 ACTIVITY_COLORS 保持一致 */
export const ACTIVITY_COLORS: Array<{ key: string; label: string; bg: string; solid: string }> = [
  { key: 'sunset', label: '日落', bg: 'linear-gradient(135deg,#ff6a3d 0%,#ff3d77 55%,#c03bff 100%)', solid: '#ff3d77' },
  { key: 'ocean', label: '深海', bg: 'linear-gradient(135deg,#2a6bff 0%,#4f46e5 55%,#8b5cf6 100%)', solid: '#4f46e5' },
  { key: 'mint', label: '薄荷', bg: 'linear-gradient(135deg,#00b894 0%,#00a3c4 60%,#3f7bff 100%)', solid: '#00a3c4' },
  { key: 'amber', label: '琥珀', bg: 'linear-gradient(135deg,#f7b733 0%,#fc6767 100%)', solid: '#f08a3c' },
  { key: 'violet', label: '霓虹', bg: 'linear-gradient(160deg,#5b2cff 0%,#b12cff 55%,#ff4d8d 100%)', solid: '#8b2cff' },
  { key: 'rose', label: '樱粉', bg: 'linear-gradient(135deg,#ff758c 0%,#ff7eb3 100%)', solid: '#f0507a' },
  { key: 'slate', label: '石墨', bg: 'linear-gradient(135deg,#64748b 0%,#334155 100%)', solid: '#475569' },
];

export function colorOf(key: string) {
  return ACTIVITY_COLORS.find((c) => c.key === key) ?? ACTIVITY_COLORS[0];
}

export const TYPE_META: Record<ActivityType, { label: string; icon: ReactNode; color: string; badge: [string, string]; action: ActivityAction; actionText: string }> = {
  coupon: { label: '优惠', icon: <Tag size={14} />, color: 'sunset', badge: ['8', '折'], action: 'plan', actionText: '领券购买' },
  invite: { label: '邀请', icon: <Users size={14} />, color: 'ocean', badge: ['×2', '返佣'], action: 'invite', actionText: '去邀请' },
  giftcard: { label: '礼品卡', icon: <Gift size={14} />, color: 'mint', badge: ['1.5', '倍'], action: 'giftcard', actionText: '去兑换' },
  node: { label: '新节点', icon: <Globe size={14} />, color: 'amber', badge: ['新', '节点'], action: 'none', actionText: '' },
  general: { label: '通用', icon: <Sparkles size={14} />, color: 'violet', badge: ['惠', '活动'], action: 'url', actionText: '查看详情' },
};

export const STATUS_META: Record<ActivityStatus, { label: string; tone: 'success' | 'info' | 'neutral' }> = {
  ongoing: { label: '进行中', tone: 'success' },
  upcoming: { label: '未开始', tone: 'info' },
  ended: { label: '已结束', tone: 'neutral' },
};

export const AUDIENCE_LABEL: Record<ActivityAudience, string> = { all: '所有用户', active: '订阅中', expired: '已过期', none: '未订阅' };

export const ACTION_LABEL: Record<ActivityAction, string> = {
  none: '不显示按钮', plan: '去套餐页下单', invite: '去邀请页', giftcard: '兑换礼品卡', url: '打开链接',
};

/** 「剩 2 天 14 时」「12 月 20 日开始」这类短文案，用户端和预览共用同一套规则 */
export function leftText(status: ActivityStatus, start: number, end: number | null, now = Date.now() / 1000): string {
  if (status === 'upcoming') {
    const d = new Date(start * 1000);
    return `${d.getMonth() + 1} 月 ${d.getDate()} 日开始`;
  }
  if (status === 'ended') return '已结束';
  if (!end) return '长期有效';
  const s = Math.max(0, end - now);
  const days = Math.floor(s / 86400);
  const hours = Math.floor((s % 86400) / 3600);
  if (days >= 3) return `剩 ${days} 天`;
  if (days >= 1) return `剩 ${days} 天 ${hours} 时`;
  if (hours >= 1) return `剩 ${hours} 小时`;
  return `剩 ${Math.max(1, Math.floor(s / 60))} 分钟`;
}

export function statusAt(start: number, end: number | null, now = Date.now() / 1000): ActivityStatus {
  if (start > now) return 'upcoming';
  if (end && end <= now) return 'ended';
  return 'ongoing';
}

/** 票券：左侧渐变大字，右侧标题、倒计时、按钮（与用户端 B 方向一致） */
export function ActivityTicket({ a, compact, sub = true }: {
  a: Pick<Activity, 'type' | 'title' | 'subtitle' | 'badge_value' | 'badge_unit' | 'color' | 'status' | 'start_at' | 'end_at' | 'action_type' | 'action_text'>;
  compact?: boolean;
  sub?: boolean;
}) {
  const c = colorOf(a.color);
  const meta = TYPE_META[a.type] ?? TYPE_META.general;
  const ended = a.status === 'ended';
  const showBtn = a.status === 'ongoing' && a.action_type !== 'none' && !!a.action_text;
  return (
    <div className={`act-ticket${compact ? ' is-compact' : ''}${ended ? ' is-ended' : ''}`}>
      <div className="act-ticket-stub" style={{ background: c.bg }}>
        <b>{a.badge_value || '惠'}</b>
        {a.badge_unit && <span>{a.badge_unit}</span>}
      </div>
      <div className="act-ticket-main">
        <div>
          <span className="act-ticket-type" style={{ color: c.solid, background: `${c.solid}1f` }}>{meta.label}</span>
          <div className="act-ticket-title">{a.title || '活动标题'}</div>
          {sub && a.subtitle && <div className="act-ticket-sub">{a.subtitle}</div>}
        </div>
        <div className="act-ticket-row">
          <span className={`act-ticket-left is-${a.status}`}><Clock size={12} />{leftText(a.status, a.start_at, a.end_at)}</span>
          {showBtn && <span className="act-ticket-btn" style={{ background: c.solid }}>{a.action_text}</span>}
        </div>
      </div>
    </div>
  );
}
