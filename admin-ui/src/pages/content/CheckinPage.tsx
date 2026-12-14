import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, Flame, Gauge, Minus, Plus, Save, Search, Users, X } from 'lucide-react';
import { api } from '../../lib/api';
import { useAsync, useDebounced } from '../../lib/hooks';
import { usePlans } from '../../lib/catalog';
import { formatBytes, formatDate, formatRelative } from '../../lib/format';
import { Badge, Button, Card, CheckItem, Empty, Field, Input, PageHeader, Spinner, Switch } from '../../components/ui';
import { useFeedback } from '../../components/feedback';
import { DataTable, Pagination, type Column } from '../../components/DataTable';

interface CheckinConfig { enable: boolean; rewards: number[]; plan_ids: number[] }
interface CheckinStats {
  today: number; today_granted_mb: number; week_users: number; week_granted_mb: number; max_streak: number;
  series: Array<{ date: string; users: number; granted_mb: number }>;
}
interface CheckinRow { id: number; user_id: number; email: string | null; date: string; streak: number; reward_bytes: number; granted_bytes: number; created_at: number }

const MAX_TIERS = 7;

export function mbText(mb: number) {
  if (mb >= 1024) return `${Math.round((mb / 1024) * 10) / 10} GB`;
  return `${mb} MB`;
}

function RulesCard({ onSaved }: { onSaved: () => void }) {
  const fb = useFeedback();
  const plans = usePlans();
  const { data, loading } = useAsync((signal) => api.get<{ data: CheckinConfig }>('/checkin/config', { signal }).then((r) => r.data), []);
  const [d, setD] = useState<CheckinConfig | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (data) setD(data); }, [data]);

  if (!d) return <Card title="签到规则">{loading ? <Spinner /> : <Empty title="加载失败" />}</Card>;

  const setTier = (i: number, v: number) => setD({ ...d, rewards: d.rewards.map((x, j) => (j === i ? v : x)) });
  const dirty = JSON.stringify(d) !== JSON.stringify(data);
  const save = async () => {
    setSaving(true);
    try {
      const r = await api.post<{ data: CheckinConfig }>('/checkin/config/save', d);
      setD(r.data);
      fb.success('签到规则已保存');
      onSaved();
    } catch (e) {
      fb.error(e);
    } finally {
      setSaving(false);
    }
  };
  const max = Math.max(...d.rewards, 1);

  return (
    <Card
      title="签到规则"
      extra={<Switch checked={d.enable} onChange={(v) => setD({ ...d, enable: v })} label={d.enable ? '已开启' : '已关闭'} />}
      className="ck-rules"
    >
      <Field label="连续签到奖励（MB）" full group hint={`连续第 N 天领第 N 档，最多 ${MAX_TIERS} 档，签满后从第 1 档重新循环；断签从第 1 天算。1024 MB = 1 GB`}>
        <div className="ck-tiers">
          {d.rewards.map((v, i) => (
            <label key={i} className={`ck-tier${v === max && d.rewards.length > 1 ? ' is-max' : ''}`}>
              <span>第 {i + 1} 天</span>
              <Input type="number" min={0} max={102400} value={String(v)} onChange={(e) => setTier(i, Math.max(0, Math.floor(Number(e.target.value) || 0)))} aria-label={`第 ${i + 1} 天奖励`} />
              <small>{mbText(v)}</small>
            </label>
          ))}
          <div className="ck-tier-ops">
            <Button size="sm" variant="ghost" icon={<Plus size={14} />} disabled={d.rewards.length >= MAX_TIERS} onClick={() => setD({ ...d, rewards: [...d.rewards, d.rewards[d.rewards.length - 1] ?? 100] })}>加一档</Button>
            <Button size="sm" variant="ghost" icon={<Minus size={14} />} disabled={d.rewards.length <= 1} onClick={() => setD({ ...d, rewards: d.rewards.slice(0, -1) })}>减一档</Button>
          </div>
        </div>
      </Field>
      <Field label="可以签到的套餐" full group hint="不勾选表示全部套餐；只有订阅生效中的用户能签到">
        <div className="check-list">
          {plans.map((p) => <CheckItem key={p.id} label={p.name} checked={d.plan_ids.includes(p.id)} onChange={(on) => setD({ ...d, plan_ids: on ? [...d.plan_ids, p.id] : d.plan_ids.filter((x) => x !== p.id) })} />)}
        </div>
      </Field>
      <div className="ck-note">奖励直接抵扣用户本期已用流量（先扣下行再扣上行），不改套餐总流量，下次流量重置时自然清零；已用不足时只抵扣到 0。</div>
      <div className="ck-save">
        {dirty && <span className="muted small">有未保存的修改</span>}
        <Button icon={<Save size={15} />} loading={saving} disabled={!dirty} onClick={save}>保存规则</Button>
      </div>
    </Card>
  );
}

function TrendCard({ stats }: { stats: CheckinStats | null }) {
  const max = Math.max(1, ...(stats?.series ?? []).map((s) => s.users));
  return (
    <Card title="近 7 天签到人数" className="ck-trend">
      {!stats ? <Spinner /> : (
        <div className="ck-bars">
          {stats.series.map((s, i) => (
            <div key={s.date} className={`ck-bar${i === stats.series.length - 1 ? ' is-today' : ''}`} title={`${s.date}：${s.users} 人，抵扣 ${mbText(Math.round(s.granted_mb))}`}>
              <b>{s.users}</b>
              <span style={{ height: `${Math.max(4, (s.users / max) * 100)}%` }} />
              <small>{i === stats.series.length - 1 ? '今天' : s.date.slice(5)}</small>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export default function CheckinPage() {
  const stats = useAsync((signal) => api.get<{ data: CheckinStats }>('/checkin/stats', { signal }).then((r) => r.data), []);
  const s = stats.data;
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [kw, setKw] = useState('');
  const q = useDebounced(kw);
  const [date, setDate] = useState('');
  const params = { keyword: q.trim() || undefined, date: date || undefined, page, page_size: pageSize };
  const { data, loading } = useAsync((signal) => api.get<{ data: CheckinRow[]; total: number }>('/checkin/logs', { params, signal }), [JSON.stringify(params)]);

  const columns: Column<CheckinRow>[] = [
    { key: 'user', title: '用户', primary: true, render: (r) => <Link to={`/users?q=${encodeURIComponent(r.email ?? String(r.user_id))}`} className="ellipsis" style={{ maxWidth: 240 }}>{r.email ?? `#${r.user_id}`}</Link> },
    { key: 'date', title: '签到日期', render: (r) => <span className="nowrap">{r.date}</span> },
    { key: 'streak', title: '连续天数', render: (r) => <Badge tone={r.streak >= 7 ? 'accent' : 'neutral'}>第 {r.streak} 天</Badge> },
    {
      key: 'reward', title: '奖励', render: (r) => (
        <span className="stack" style={{ gap: 2 }}>
          <span className="nowrap">{formatBytes(r.reward_bytes, 0)}</span>
          {r.granted_bytes < r.reward_bytes && <span className="cell-sub">已用不足，实抵 {formatBytes(r.granted_bytes, 1)}</span>}
        </span>
      ),
    },
    { key: 'time', title: '时间', hideOnMobile: true, render: (r) => <span className="nowrap" title={formatDate(r.created_at)}>{formatRelative(r.created_at)}</span> },
  ];
  const filtered = !!(q || date);

  return (
    <>
      <PageHeader
        title="每日签到"
        description="订阅中的用户每天在活动中心签到一次，按连续天数阶梯领流量（抵扣本期已用流量）。规则改完立即生效。"
      />
      <div className="kpi-strip kpi-strip-4">
        <div className="kpi-mini"><span><CalendarCheck size={14} />今天签到</span><b>{s?.today ?? '…'}</b><small className="kpi-mini-sub">抵扣 {s ? mbText(Math.round(s.today_granted_mb)) : '…'}</small></div>
        <div className="kpi-mini"><span><Users size={14} />近 7 天签到人数</span><b>{s?.week_users ?? '…'}</b><small className="kpi-mini-sub">去重后的用户数</small></div>
        <div className="kpi-mini"><span><Gauge size={14} />近 7 天抵扣流量</span><b>{s ? mbText(Math.round(s.week_granted_mb)) : '…'}</b><small className="kpi-mini-sub">实际抵扣，不含已用不足的部分</small></div>
        <div className="kpi-mini"><span><Flame size={14} />当前最长连续</span><b>{s ? `${s.max_streak} 天` : '…'}</b><small className="kpi-mini-sub">昨天或今天还在签的用户</small></div>
      </div>
      <div className="ck-grid">
        <RulesCard onSaved={() => stats.reload()} />
        <TrendCard stats={s ?? null} />
      </div>
      <Card padded={false} title={<span style={{ padding: '0 4px' }}>签到记录</span>}>
        <div className="toolbar">
          <div className="search">
            <Search size={15} />
            <Input value={kw} onChange={(e) => { setKw(e.target.value); setPage(1); }} placeholder="按邮箱或用户 ID 搜索" />
          </div>
          <Input type="date" value={date} onChange={(e) => { setDate(e.target.value); setPage(1); }} aria-label="签到日期" style={{ width: 160 }} />
          {filtered && <Button variant="ghost" size="sm" icon={<X size={14} />} onClick={() => { setKw(''); setDate(''); setPage(1); }}>清除筛选</Button>}
        </div>
        <DataTable columns={columns} rows={data?.data ?? []} rowKey={(r) => r.id} loading={loading}
          empty={<Empty title={filtered ? '没有匹配的记录' : '还没有人签到'} icon={<CalendarCheck size={22} />} />} />
        <Pagination page={page} pageSize={pageSize} total={data?.total ?? 0} onChange={(p, sz) => { setPage(p); setPageSize(sz); }} />
      </Card>
    </>
  );
}

