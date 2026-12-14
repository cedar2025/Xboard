import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Ban, Eye, Gift, MonitorSmartphone, Network, RefreshCw, ShieldCheck, TrendingUp, Users as UsersIcon } from 'lucide-react';
import { api } from '../../lib/api';
import { useAsync } from '../../lib/hooks';
import { formatBytes, formatCents, formatDate, formatRelative } from '../../lib/format';
import { Badge, Button, Card, Empty, Menu, PageHeader, Segmented } from '../../components/ui';
import { DataTable, type Column } from '../../components/DataTable';
import { useFeedback } from '../../components/feedback';

interface SharedRow { id: number; email: string; plan_name: string | null; banned: number; device_limit: number | null; threshold: number; peak: number; peak_date: string; peak_at: number; over_days: number; ips: string[]; subnets: number; online_count: number }
interface TrafficRow { id: number; email: string; plan_name: string | null; banned: number; speed_limit: number | null; day_usage: number; avg_7d: number; ratio: number | null; transfer_enable: number; used: number }
interface InviteRow { id: number; email: string; banned: number; invitees: number; paid_invitees: number; same_ip_max: number; same_as_inviter: number; ip_known: number; rewards: number; commission: number; flags: string[] }
interface IpRow { ip: string; count: number; first_at: number; last_at: number; paid: number; invited: number; inviter_ids: number[]; banned: number; users: Array<{ id: number; email: string; banned: number }> }

type Tab = 'shared' | 'traffic' | 'invite' | 'ip';

const FLAG: Record<string, { label: string; tone: 'danger' | 'warning' }> = {
  same_ip: { label: '被邀请人同 IP 注册', tone: 'danger' },
  inviter_ip: { label: '和邀请人同 IP', tone: 'danger' },
  no_pay: { label: '几乎没人付费', tone: 'warning' },
};

function ymd(offset: number) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function UserCell({ email, sub, banned }: { email: string; sub?: ReactNode; banned?: number }) {
  return (
    <div className="stack" style={{ gap: 2, minWidth: 0 }}>
      <span className="row" style={{ gap: 6 }}>
        <span className="cell-main ellipsis" title={email}>{email}</span>
        {!!banned && <Badge tone="danger">已封禁</Badge>}
      </span>
      {sub && <span className="cell-sub">{sub}</span>}
    </div>
  );
}

function IpList({ ips }: { ips: string[] }) {
  const [open, setOpen] = useState(false);
  const shown = open ? ips : ips.slice(0, 3);
  return (
    <span className="ip-list">
      {shown.map((ip) => <code key={ip}>{ip}</code>)}
      {ips.length > 3 && (
        <button type="button" className="link-btn" onClick={(e) => { e.stopPropagation(); setOpen(!open); }}>{open ? '收起' : `+${ips.length - 3}`}</button>
      )}
    </span>
  );
}

export default function RiskPage() {
  const fb = useFeedback();
  const navigate = useNavigate();
  const [sp, setSp] = useSearchParams();
  const tab = (['shared', 'traffic', 'invite', 'ip'].includes(sp.get('tab') ?? '') ? sp.get('tab') : 'shared') as Tab;
  const [day, setDay] = useState<0 | -1>(0);
  const trafficParams = useMemo(() => ({ date: ymd(day), min_gb: 20, ratio: 3 }), [day]);

  const shared = useAsync((signal) => api.get<{ data: SharedRow[] }>('/risk/shared', { params: { days: 7 }, signal }), []);
  const traffic = useAsync((signal) => api.get<{ data: TrafficRow[] }>('/risk/traffic', { params: trafficParams, signal }), [trafficParams.date]);
  const invite = useAsync((signal) => api.get<{ data: InviteRow[] }>('/risk/invite', { params: { days: 90 }, signal }), []);
  const regIp = useAsync((signal) => api.get<{ data: IpRow[] }>('/risk/register-ip', { params: { days: 30 }, signal }), []);
  const reloadAll = () => { shared.reload(); traffic.reload(); invite.reload(); regIp.reload(); };

  const ban = async (bodies: Array<Record<string, unknown>>, text: ReactNode) => {
    const ok = await fb.confirm({ title: '封禁账号', description: <>将封禁<b>{text}</b>，并让登录全部失效。可以在用户管理里用「解除封禁」恢复。</>, confirmText: '确认封禁', danger: true });
    if (!ok) return;
    try {
      for (const body of bodies) await api.post('/user/ban', body);
      fb.success('已封禁');
      reloadAll();
    } catch (e) {
      fb.error(e);
    }
  };
  const viewUser = (email: string) => navigate(`/users?q=${encodeURIComponent(email)}`);
  const userActions = (id: number, email: string, banned: number) => (
    <Menu items={[
      { label: '查看用户', icon: <Eye size={15} />, onClick: () => viewUser(email) },
      { divider: true, label: '' },
      { label: banned ? '已封禁' : '封禁', icon: <Ban size={15} />, danger: true, disabled: !!banned, onClick: () => ban([{ scope: 'selected', user_ids: [id] }], email) },
    ]} />
  );

  const sharedCols: Column<SharedRow>[] = [
    { key: 'user', title: '用户', primary: true, render: (r) => <UserCell email={r.email} banned={r.banned} sub={r.plan_name ?? '无套餐'} /> },
    { key: 'peak', title: '同时在线 IP 峰值', render: (r) => <span className="row" style={{ gap: 6 }}><b className="risk-num is-danger">{r.peak}</b><span className="muted small">{r.device_limit ? `限 ${r.device_limit} 台` : `未设限（按 ${r.threshold} 判断）`}</span></span> },
    { key: 'days', title: '超限天数', render: (r) => <span><b className="num">{r.over_days}</b><span className="muted"> / 7 天</span></span> },
    { key: 'subnets', title: '不同网段', render: (r) => <Badge tone={r.subnets >= 3 ? 'danger' : r.subnets === 2 ? 'warning' : 'neutral'}>{r.subnets} 个</Badge> },
    { key: 'ips', title: '峰值时的 IP', hideOnMobile: true, render: (r) => <IpList ips={r.ips} /> },
    { key: 'at', title: '峰值时间', render: (r) => <span title={formatDate(r.peak_at)}>{formatRelative(r.peak_at)}</span> },
    { key: 'op', title: '', sticky: true, render: (r) => userActions(r.id, r.email, r.banned) },
  ];
  const trafficCols: Column<TrafficRow>[] = [
    { key: 'user', title: '用户', primary: true, render: (r) => <UserCell email={r.email} banned={r.banned} sub={r.plan_name ?? '无套餐'} /> },
    { key: 'day', title: day === 0 ? '今天用量' : '昨天用量', align: 'right', render: (r) => <b className="num">{formatBytes(r.day_usage)}</b> },
    { key: 'avg', title: '此前 7 天日均', align: 'right', render: (r) => <span className="num">{formatBytes(r.avg_7d)}</span> },
    { key: 'ratio', title: '倍数', render: (r) => (r.ratio == null ? <Badge tone="warning">此前没用过</Badge> : <Badge tone={r.ratio >= 10 ? 'danger' : 'warning'}>{r.ratio} 倍</Badge>) },
    { key: 'quota', title: '已用 / 总量', hideOnMobile: true, render: (r) => <span className="num muted">{formatBytes(r.used)} / {formatBytes(r.transfer_enable)}</span> },
    { key: 'op', title: '', sticky: true, render: (r) => userActions(r.id, r.email, r.banned) },
  ];
  const inviteCols: Column<InviteRow>[] = [
    { key: 'user', title: '邀请人', primary: true, render: (r) => <UserCell email={r.email} banned={r.banned} sub={r.flags.length ? <span className="row" style={{ gap: 4, flexWrap: 'wrap' }}>{r.flags.map((f) => <Badge key={f} tone={FLAG[f].tone}>{FLAG[f].label}</Badge>)}</span> : undefined} /> },
    { key: 'n', title: '邀请 / 付费', render: (r) => <span className="num"><b>{r.invitees}</b><span className="muted"> 人 / </span><b>{r.paid_invitees}</b><span className="muted"> 付费</span></span> },
    { key: 'ip', title: '同 IP 注册最多', render: (r) => (r.ip_known ? <b className={`risk-num${r.same_ip_max >= 3 ? ' is-danger' : ''}`}>{r.same_ip_max}</b> : <span className="muted">无记录</span>) },
    { key: 'inv', title: '和邀请人同 IP', render: (r) => (r.same_as_inviter ? <b className="risk-num is-danger">{r.same_as_inviter}</b> : <span className="muted">0</span>) },
    { key: 'gain', title: '拿到的奖励', hideOnMobile: true, render: (r) => <span className="muted">{r.rewards} 张奖励卡 · 佣金 {formatCents(r.commission)}</span> },
    {
      key: 'op', title: '', sticky: true, render: (r) => (
        <Menu items={[
          { label: '查看 TA 邀请的用户', icon: <UsersIcon size={15} />, onClick: () => navigate(`/users?inviter=${r.id}`) },
          { label: '查看邀请人', icon: <Eye size={15} />, onClick: () => viewUser(r.email) },
          { divider: true, label: '' },
          { label: '封禁邀请人', icon: <Ban size={15} />, danger: true, disabled: !!r.banned, onClick: () => ban([{ scope: 'selected', user_ids: [r.id] }], r.email) },
          { label: `封禁邀请人和 TA 邀请的 ${r.invitees} 人`, icon: <Ban size={15} />, danger: true, onClick: () => ban([{ scope: 'selected', user_ids: [r.id] }, { scope: 'filtered', filter: [{ id: 'invite_user_id', value: `eq:${r.id}` }] }], `${r.email} 和 TA 邀请的全部用户`) },
        ]} />
      ),
    },
  ];
  const ipCols: Column<IpRow>[] = [
    { key: 'ip', title: '注册 IP', primary: true, render: (r) => <span className="stack" style={{ gap: 2 }}><code className="cell-main">{r.ip}</code><span className="cell-sub">{formatDate(r.first_at, false)} 至 {formatDate(r.last_at, false)}</span></span> },
    { key: 'count', title: '注册数', render: (r) => <b className={`risk-num${r.count >= 5 ? ' is-danger' : ''}`}>{r.count}</b> },
    { key: 'paid', title: '付费 / 被邀请 / 已封', render: (r) => <span className="num">{r.paid} / {r.invited} / {r.banned}</span> },
    { key: 'users', title: '账号', hideOnMobile: true, render: (r) => <span className="muted ellipsis" style={{ maxWidth: 360, display: 'inline-block' }} title={r.users.map((u) => u.email).join('\n')}>{r.users.slice(0, 3).map((u) => u.email).join('、')}{r.users.length > 3 ? ` 等 ${r.count} 个` : ''}</span> },
    {
      key: 'op', title: '', sticky: true, render: (r) => (
        <Menu items={[
          { label: '在用户管理中查看', icon: <Eye size={15} />, onClick: () => navigate(`/users?adv=${encodeURIComponent(JSON.stringify([{ field: 'register_ip', op: 'eq', value: r.ip }]))}`) },
          ...(r.inviter_ids.length ? [{ label: `查看邀请人（${r.inviter_ids.length} 个）`, icon: <UsersIcon size={15} />, onClick: () => navigate(`/users?inviter=${r.inviter_ids[0]}`) }] : []),
          { divider: true, label: '' },
          { label: '封禁这个 IP 注册的全部账号', icon: <Ban size={15} />, danger: true, onClick: () => ban([{ scope: 'filtered', filter: [{ id: 'register_ip', value: `eq:${r.ip}` }] }], `IP ${r.ip} 注册的全部账号`) },
        ]} />
      ),
    },
  ];

  const tabs: Array<{ key: Tab; label: string; icon: ReactNode; count: number | undefined; hint: string }> = [
    { key: 'shared', label: '疑似共享账号', icon: <MonitorSmartphone size={15} />, count: shared.data?.data.length, hint: '最近 7 天，某天同时在线的 IP 数超过设备限制（没设限制的超过 3 个）。从这个版本上线起开始记录。' },
    { key: 'traffic', label: '流量突增', icon: <TrendingUp size={15} />, count: traffic.data?.data.length, hint: '当天用量 ≥ 20 GB，且是此前 7 天日均的 3 倍以上（此前没用过流量的也列出）。' },
    { key: 'invite', label: '邀请异常', icon: <Gift size={15} />, count: invite.data?.data.filter((r) => r.flags.length).length, hint: '最近 90 天邀请了 3 人及以上的邀请人。被邀请人同 IP 注册、和邀请人同 IP、几乎没人付费会被标出来，可疑的排在前面。' },
    { key: 'ip', label: '同 IP 批量注册', icon: <Network size={15} />, count: regIp.data?.data.length, hint: '最近 30 天同一个 IP 注册了 3 个及以上账号。注册 IP 从这个版本上线起开始记录。' },
  ];
  const current = tabs.find((t) => t.key === tab)!;
  const state = { shared, traffic, invite, ip: regIp }[tab];

  return (
    <>
      <PageHeader title="异常用户" description="自动找出可能违规的账号，是否处理由你决定；数据有 2 分钟缓存" actions={<Button icon={<RefreshCw size={15} />} onClick={reloadAll}>刷新</Button>} />
      <div className="kpi-strip kpi-strip-4">
        {tabs.map((t) => (
          <button key={t.key} type="button" className={`kpi-mini${t.key === tab ? ' is-active' : ''}${t.count ? ' is-danger' : ''}`} onClick={() => setSp(t.key === 'shared' ? {} : { tab: t.key })}>
            <span>{t.icon}{t.label}</span>
            <b>{t.count ?? '…'}</b>
          </button>
        ))}
      </div>
      <Card
        title={current.label}
        extra={tab === 'traffic' ? <Segmented size="sm" value={day} onChange={setDay} options={[{ value: 0, label: '今天' }, { value: -1, label: '昨天' }]} /> : undefined}
        padded={false}
      >
        <p className="risk-hint">{current.hint}</p>
        {tab === 'shared' && <DataTable columns={sharedCols} rows={shared.data?.data ?? []} rowKey={(r) => r.id} loading={shared.loading} empty={<Empty title="没有发现共享账号" icon={<ShieldCheck size={22} />} />} rowClassName={(r) => (r.banned ? 'is-muted' : undefined)} />}
        {tab === 'traffic' && <DataTable columns={trafficCols} rows={traffic.data?.data ?? []} rowKey={(r) => r.id} loading={traffic.loading} empty={<Empty title="没有流量突增的用户" icon={<ShieldCheck size={22} />} />} rowClassName={(r) => (r.banned ? 'is-muted' : undefined)} />}
        {tab === 'invite' && <DataTable columns={inviteCols} rows={invite.data?.data ?? []} rowKey={(r) => r.id} loading={invite.loading} empty={<Empty title="没有邀请 3 人以上的邀请人" icon={<ShieldCheck size={22} />} />} rowClassName={(r) => (r.banned ? 'is-muted' : undefined)} />}
        {tab === 'ip' && <DataTable columns={ipCols} rows={regIp.data?.data ?? []} rowKey={(r) => r.ip} loading={regIp.loading} empty={<Empty title="没有同 IP 批量注册" icon={<ShieldCheck size={22} />} />} />}
        {!state.loading && state.error ? <Empty title="加载失败" action={<Button onClick={state.reload}>重试</Button>} /> : null}
      </Card>
    </>
  );
}
