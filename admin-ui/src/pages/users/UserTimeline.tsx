import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Gift, Coins, Mail, MessageSquare, Receipt, RotateCcw, ShieldUser, UserPlus } from 'lucide-react';
import { api } from '../../lib/api';
import { useAsync } from '../../lib/hooks';
import { formatDate, formatRelative } from '../../lib/format';
import { Empty, Segmented, Spinner } from '../../components/ui';

export interface TimelineEvent { type: string; at: number; title: string; detail: string; tone: string; ref: string | null }

const TYPE: Record<string, { icon: typeof Receipt; label: string }> = {
  register: { icon: UserPlus, label: '注册' },
  order: { icon: Receipt, label: '订单' },
  ticket: { icon: MessageSquare, label: '工单' },
  traffic_reset: { icon: RotateCcw, label: '流量重置' },
  gift_card: { icon: Gift, label: '礼品卡' },
  commission: { icon: Coins, label: '佣金' },
  mail: { icon: Mail, label: '邮件' },
  admin: { icon: ShieldUser, label: '后台操作' },
};

type Filter = 'all' | 'order' | 'ticket' | 'admin' | 'other';

function dayLabel(ts: number) {
  const d = new Date(ts * 1000);
  const today = new Date();
  const y = new Date();
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return '今天';
  if (d.toDateString() === y.toDateString()) return '昨天';
  return formatDate(ts, false);
}

/** 用户详情里的「时间线」：订单、工单、流量重置、礼品卡、佣金、邮件和后台操作按时间倒序 */
export function UserTimeline({ userId }: { userId: number }) {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>('all');
  const { data, loading } = useAsync((signal) => api.get<{ data: TimelineEvent[] }>('/user/timeline', { params: { id: userId }, signal }).then((r) => r.data), [userId]);

  const groups = useMemo(() => {
    const list = (data ?? []).filter((e) => filter === 'all' || e.type === filter || (filter === 'other' && !['order', 'ticket', 'admin'].includes(e.type)));
    const out: Array<{ day: string; items: TimelineEvent[] }> = [];
    for (const e of list) {
      const day = dayLabel(e.at);
      if (out.at(-1)?.day !== day) out.push({ day, items: [] });
      out.at(-1)!.items.push(e);
    }
    return out;
  }, [data, filter]);

  const open = (e: TimelineEvent) => {
    if (e.type === 'order' && e.ref) navigate(`/orders?trade_no=${encodeURIComponent(e.ref)}`);
    else if (e.type === 'ticket' && e.ref) navigate(`/tickets?id=${e.ref}`);
  };

  if (!data) return loading ? <Spinner /> : <Empty title="时间线加载失败" />;
  return (
    <div className="timeline-wrap">
      <Segmented size="sm" value={filter} onChange={setFilter} options={[
        { value: 'all', label: `全部 ${data.length}` },
        { value: 'order', label: '订单' },
        { value: 'ticket', label: '工单' },
        { value: 'admin', label: '后台操作' },
        { value: 'other', label: '其他' },
      ]} />
      {!groups.length ? <Empty title="没有这类记录" /> : groups.map((g) => (
        <section key={g.day} className="timeline-day">
          <h4>{g.day}</h4>
          <ol className="timeline">
            {g.items.map((e, i) => {
              const T = TYPE[e.type] ?? TYPE.admin;
              const Icon = T.icon;
              const clickable = (e.type === 'order' || e.type === 'ticket') && !!e.ref;
              return (
                <li key={`${e.type}-${e.at}-${i}`} className={`tl-item tl-${e.tone}${clickable ? ' is-clickable' : ''}`} onClick={clickable ? () => open(e) : undefined}>
                  <span className="tl-icon"><Icon size={15} /></span>
                  <div className="tl-body">
                    <div className="tl-head">
                      <span className="tl-title">{e.title}</span>
                      <time title={formatDate(e.at)}>{new Date(e.at * 1000).toTimeString().slice(0, 5)}</time>
                    </div>
                    {e.detail && <div className="tl-detail">{e.detail}</div>}
                    <span className="tl-type">{T.label}{e.type === 'order' && e.ref ? ` · ${e.ref}` : ''}{g.day === '今天' ? ` · ${formatRelative(e.at)}` : ''}</span>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      <p className="tl-note">每类最多显示最近 100 条。按筛选条件或「全部用户」做的批量操作不会出现在这里。</p>
    </div>
  );
}
