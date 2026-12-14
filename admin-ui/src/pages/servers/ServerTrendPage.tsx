import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, ArrowDownUp, CloudOff, Gauge, Network, RefreshCw, Users, Wifi } from 'lucide-react';
import { api } from '../../lib/api';
import { useAsync } from '../../lib/hooks';
import { formatBytes, formatRelative } from '../../lib/format';
import { Badge, Button, Card, Empty, PageHeader, Progress, Segmented, Spinner } from '../../components/ui';
import { DataTable, type Column } from '../../components/DataTable';
import { LineChart } from '../../components/LineChart';

interface TrendNode {
  id: number; name: string; type: string; parent_id: number | null; enabled: boolean; is_online: number; last_check_at: number | null;
  online: number; online_24h: Array<number | null>; samples_7d: number; offline_minutes_7d: number;
  traffic_today: number; traffic_7d: number; traffic_month: number; traffic_14d: number[];
  u: number; d: number; transfer_enable: number;
}
interface Trend { hour_start: number; day_start: number; nodes: TrendNode[] }

type Sort = 'traffic' | 'online' | 'offline';

function hourLabels(start: number) {
  return Array.from({ length: 24 }, (_, i) => {
    const d = new Date((start + i * 3600) * 1000);
    return `${String(d.getHours()).padStart(2, '0')}:00`;
  });
}

function fmtMinutes(m: number) {
  if (!m) return '0';
  if (m < 60) return `${m} 分钟`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} 小时 ${m % 60} 分` : `${h} 小时`;
}

/** 14 天每日流量的迷你柱状图，最后一根是今天 */
function MiniBars({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  return (
    <span className="mini-bars" aria-hidden="true">
      {values.map((v, i) => <i key={i} className={i === values.length - 1 ? 'is-today' : undefined} style={{ height: `${Math.max((v / max) * 100, v ? 8 : 3)}%` }} title={formatBytes(v)} />)}
    </span>
  );
}

/** 24 小时在线人数的迷你曲线，没采样的小时留空 */
function MiniLine({ values }: { values: Array<number | null> }) {
  const w = 120;
  const h = 30;
  const max = Math.max(1, ...values.map((v) => v ?? 0));
  const pts = values.map((v, i) => (v == null ? null : [(i / (values.length - 1)) * w, h - 3 - (v / max) * (h - 6)] as const));
  let d = '';
  pts.forEach((p, i) => {
    if (!p) return;
    d += `${!pts[i - 1] ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)} `;
  });
  if (!d) return <span className="muted small">暂无采样</span>;
  return (
    <svg className="mini-line" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={d} fill="none" stroke="var(--series-1)" strokeWidth={1.8} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export default function ServerTrendPage() {
  const navigate = useNavigate();
  const [sort, setSort] = useState<Sort>('traffic');
  const { data, loading, error, reload } = useAsync((signal) => api.get<{ data: Trend }>('/server/trend/overview', { signal }), []);
  const t = data?.data;
  const nodes = useMemo(() => (t?.nodes ?? []).filter((n) => n.enabled), [t]);
  const parents = nodes.filter((n) => !n.parent_id);

  const rows = useMemo(() => {
    const list = [...nodes];
    const key: Record<Sort, (n: TrendNode) => number> = { traffic: (n) => n.traffic_today, online: (n) => n.online, offline: (n) => n.offline_minutes_7d };
    return list.sort((a, b) => key[sort](b) - key[sort](a));
  }, [nodes, sort]);

  // 子节点和父节点共用在线人数，合计只算主节点
  const onlineTotal = parents.reduce((a, n) => a + n.online, 0);
  const curve = Array.from({ length: 24 }, (_, i) => parents.reduce((a, n) => a + (n.online_24h[i] ?? 0), 0));
  const hasSamples = parents.some((n) => n.online_24h.some((v) => v != null));
  const todayTotal = nodes.reduce((a, n) => a + n.traffic_today, 0);
  const monthTotal = nodes.reduce((a, n) => a + n.traffic_month, 0);
  const daily = Array.from({ length: 14 }, (_, i) => nodes.reduce((a, n) => a + (n.traffic_14d[i] ?? 0), 0));
  const dayLabels = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(((t?.day_start ?? 0) + i * 86400) * 1000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const offlineNow = parents.filter((n) => n.last_check_at && !n.is_online);
  const worst = [...parents].sort((a, b) => b.offline_minutes_7d - a.offline_minutes_7d)[0];
  const nearLimit = nodes.filter((n) => n.transfer_enable > 0 && (n.u + n.d) / n.transfer_enable >= 0.9);

  const columns: Column<TrendNode>[] = [
    {
      key: 'name', title: '节点', primary: true, render: (n) => (
        <span className="stack" style={{ gap: 2, minWidth: 0 }}>
          <span className="row" style={{ gap: 6 }}>
            <span className={`status-dot${n.is_online ? ' status-success' : n.last_check_at ? ' status-danger' : ''}`} />
            <span className="cell-main ellipsis" title={n.name}>{n.name}</span>
          </span>
          <span className="cell-sub">{n.type}{n.parent_id ? ' · 子节点' : ''}{!n.is_online && n.last_check_at ? ` · ${formatRelative(n.last_check_at)}掉线` : ''}{!n.last_check_at ? ' · 从未上线' : ''}</span>
        </span>
      ),
    },
    { key: 'online', title: '在线人数', render: (n) => <span className="trend-cell"><b className="num">{n.online}</b>{n.parent_id ? <span className="muted small">同主节点</span> : <MiniLine values={n.online_24h} />}</span> },
    {
      key: 'offline', title: '近 7 天掉线', render: (n) => (n.parent_id ? <span className="muted">—</span>
        : !n.samples_7d ? <span className="muted small">暂无采样</span>
          : n.offline_minutes_7d ? <Badge tone={n.offline_minutes_7d >= 60 ? 'danger' : 'warning'}>{fmtMinutes(n.offline_minutes_7d)}</Badge>
            : <Badge tone="success">无</Badge>),
    },
    { key: 'today', title: '今日流量', align: 'right', render: (n) => <b className="num">{formatBytes(n.traffic_today)}</b> },
    { key: 'trend', title: '近 14 天', hideOnMobile: true, render: (n) => <MiniBars values={n.traffic_14d} /> },
    { key: 'month', title: '7 天 / 本月', align: 'right', hideOnMobile: true, render: (n) => <span className="stack" style={{ gap: 2, alignItems: 'flex-end' }}><span className="num">{formatBytes(n.traffic_7d)}</span><span className="cell-sub num">{formatBytes(n.traffic_month)}</span></span> },
    {
      key: 'limit', title: '流量上限', render: (n) => {
        if (!n.transfer_enable) return <span className="muted small">不限</span>;
        const p = ((n.u + n.d) / n.transfer_enable) * 100;
        return <span className="limit-cell"><Progress value={p} /><span className="cell-sub num">{formatBytes(n.u + n.d, 1)} / {formatBytes(n.transfer_enable, 0)} · {p.toFixed(0)}%</span></span>;
      },
    },
  ];

  return (
    <>
      <PageHeader
        title="节点趋势"
        description="在线人数每 5 分钟采样一次，掉线时长按采样时节点是否在线估算；流量来自每日节点流量统计。数据有 1 分钟缓存。"
        actions={<Button icon={<RefreshCw size={15} />} onClick={reload} loading={loading}>刷新</Button>}
      />
      {!t ? (loading ? <Spinner /> : <Empty title="加载失败" description={error ? String(error) : undefined} action={<Button onClick={reload}>重试</Button>} />) : !nodes.length ? (
        <Empty title="还没有启用的节点" icon={<Network size={22} />} action={<Button onClick={() => navigate('/nodes')}>去添加节点</Button>} />
      ) : (
        <>
          <div className="kpi-strip kpi-strip-4">
            <div className="kpi-mini"><span><Users size={14} />当前在线</span><b>{onlineTotal}</b><small className="kpi-mini-sub">{parents.filter((n) => n.is_online).length} / {parents.length} 个主节点在线</small></div>
            <div className={`kpi-mini${offlineNow.length ? ' is-danger' : ''}`}><span><CloudOff size={14} />正在掉线</span><b>{offlineNow.length}</b><small className="kpi-mini-sub ellipsis">{offlineNow.length ? offlineNow.map((n) => n.name).join('、') : worst?.offline_minutes_7d ? `7 天掉线最多：${worst.name}` : '近 7 天都很稳定'}</small></div>
            <div className="kpi-mini"><span><ArrowDownUp size={14} />今日流量</span><b>{formatBytes(todayTotal, 1)}</b><small className="kpi-mini-sub">本月 {formatBytes(monthTotal, 1)}</small></div>
            <div className={`kpi-mini${nearLimit.length ? ' is-warning' : ''}`}><span><Gauge size={14} />流量将用完</span><b>{nearLimit.length}</b><small className="kpi-mini-sub ellipsis">{nearLimit.length ? nearLimit.map((n) => n.name).join('、') : '用量都低于上限的 90%'}</small></div>
          </div>
          <div className="dash-grid-2">
            <Card title={<span className="row"><Wifi size={17} />近 24 小时在线人数</span>} extra={<span className="card-sub">每小时峰值 · 主节点合计</span>}>
              {hasSamples ? <LineChart labels={hourLabels(t.hour_start)} series={[{ name: '在线人数', color: 'var(--series-1)', values: curve }]} height={220} labelFormat={(l) => l} />
                : <Empty title="还没有采样数据" description="上线后定时任务每 5 分钟记录一次，过一会儿再来看" icon={<Activity size={22} />} />}
            </Card>
            <Card title={<span className="row"><ArrowDownUp size={17} />近 14 天流量</span>} extra={<span className="card-sub">全部节点合计</span>}>
              <LineChart labels={dayLabels} series={[{ name: '流量', color: 'var(--series-3)', values: daily.map((v) => v / 1024 ** 3) }]} height={220} format={(v) => formatBytes(v * 1024 ** 3, 1)} axisFormat={(v) => (v >= 1000 ? `${+(v / 1024).toFixed(1)} TB` : `${Math.round(v)} GB`)} />
            </Card>
          </div>
          <Card
            title="各节点"
            extra={<Segmented size="sm" value={sort} onChange={setSort} options={[{ value: 'traffic', label: '按今日流量' }, { value: 'online', label: '按在线' }, { value: 'offline', label: '按掉线' }]} />}
            padded={false}
          >
            <DataTable columns={columns} rows={rows} rowKey={(n) => n.id} onRowClick={(n) => navigate(`/nodes?q=${encodeURIComponent(n.name)}`)} rowClassName={(n) => (!n.is_online && n.last_check_at && !n.parent_id ? 'is-alert' : undefined)} />
          </Card>
        </>
      )}
    </>
  );
}
