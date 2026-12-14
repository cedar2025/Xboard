import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity, ChevronRight, CircleDollarSign, Coins, Cpu, HardDrive, MessageSquare, RefreshCw, Timer, TrendingDown, TrendingUp, TriangleAlert, UserPlus, Wallet, Wifi, Zap,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAsync } from '../lib/hooks';
import { useAuth } from '../lib/auth';
import { formatBytes, formatCents, formatMinutes } from '../lib/format';
import { Badge, Button, Card, Empty, Segmented, Spinner } from '../components/ui';
import { LineChart, Sparkline } from '../components/LineChart';
import { AlertBanner } from './system/AlertsPage';

interface Traffic { upload: number; download: number; total: number }
interface Stats {
  todayIncome: number; dayIncomeGrowth: number;
  currentMonthIncome: number; lastMonthIncome: number; monthIncomeGrowth: number; lastMonthIncomeGrowth: number;
  currentMonthCommissionPayout: number; lastMonthCommissionPayout: number; commissionGrowth: number; commissionPendingTotal: number;
  currentMonthNewUsers: number; totalUsers: number; activeUsers: number; userGrowth: number;
  onlineUsers: number; onlineDevices: number; ticketPendingTotal: number; onlineNodes: number;
  todayTraffic: Traffic; monthTraffic: Traffic; totalTraffic: Traffic;
}
interface OrderStat { date: string; paid_total: number; paid_count: number; commission_total: number; commission_count: number }

function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function rangeOf(days: number) {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - days + 1);
  return { start_date: ymd(start), end_date: ymd(end) };
}

function greeting() {
  const h = new Date().getHours();
  if (h < 6) return '夜深了';
  if (h < 11) return '早上好';
  if (h < 13) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
}

function TrendPill({ value, suffix = '%' }: { value: number; suffix?: string }) {
  if (!value) return <span className="pill pill-neutral">持平</span>;
  const up = value > 0;
  return (
    <span className={`pill ${up ? 'pill-up' : 'pill-down'}`}>
      {up ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
      {up ? '+' : '-'}
      {Math.abs(value)}
      {suffix}
    </span>
  );
}

function Kpi({ tone, icon, label, value, sub, spark }: { tone: string; icon: ReactNode; label: string; value: ReactNode; sub: ReactNode; spark?: number[] }) {
  return (
    <div className={`kpi kpi-${tone}`}>
      <div className="kpi-head">
        <span className="kpi-icon">{icon}</span>
        <span className="kpi-label">{label}</span>
      </div>
      <div className="kpi-value">{value}</div>
      <div className="kpi-sub">{sub}</div>
      {spark && spark.length > 1 && <div className="kpi-spark"><Sparkline values={spark} /></div>}
    </div>
  );
}

function IncomeChart() {
  const [days, setDays] = useState(30);
  const [metric, setMetric] = useState<'amount' | 'count'>('amount');
  const range = useMemo(() => rangeOf(days), [days]);
  const { data, loading } = useAsync(
    (signal) => api.get<{ data: { list: OrderStat[]; summary: any } }>('/stat/getOrder', { params: range, signal }),
    [range.start_date, range.end_date],
  );
  const list = data?.data.list ?? [];
  const summary = data?.data.summary;
  const labels = list.map((d) => d.date);
  const series =
    metric === 'amount'
      ? [
          { name: '收款金额', color: 'var(--chart-1)', values: list.map((d) => d.paid_total / 100) },
          { name: '佣金（已发放）', color: 'var(--chart-2)', values: list.map((d) => d.commission_total / 100) },
        ]
      : [
          { name: '收款笔数', color: 'var(--chart-1)', values: list.map((d) => d.paid_count) },
          { name: '佣金笔数', color: 'var(--chart-2)', values: list.map((d) => d.commission_count) },
        ];

  return (
    <Card
      className="chart-card"
      title="收入趋势"
      extra={
        <>
          <Segmented size="sm" value={metric} onChange={setMetric} options={[{ value: 'amount', label: '金额' }, { value: 'count', label: '笔数' }]} />
          <Segmented size="sm" value={days} onChange={setDays} options={[{ value: 7, label: '7天' }, { value: 30, label: '30天' }, { value: 90, label: '90天' }, { value: 180, label: '180天' }, { value: 365, label: '1年' }]} />
        </>
      }
    >
      {summary && (
        <div className="summary-strip">
          <div><span>区间收款</span><b>{formatCents(summary.paid_total)}</b></div>
          <div><span>笔数</span><b>{summary.paid_count}</b></div>
          <div><span>客单价</span><b>{formatCents(summary.avg_paid_amount)}</b></div>
          <div><span>佣金</span><b>{formatCents(summary.commission_total)}</b></div>
          <div><span>佣金占比</span><b>{summary.commission_rate ?? 0}%</b></div>
        </div>
      )}
      <div className="chart-legend">
        {series.map((s) => (
          <span key={s.name}><span className="legend-dot" style={{ background: s.color }} />{s.name}</span>
        ))}
      </div>
      {loading && !data ? <Spinner /> : list.length === 0 ? <Empty title="该时间段没有统计数据" icon={<Activity size={22} />} /> : (
        <LineChart labels={labels} series={series} format={metric === 'amount' ? (v) => (v >= 10000 ? `${(v / 10000).toFixed(1)}万` : v.toFixed(0)) : (v) => v.toFixed(0)} />
      )}
    </Card>
  );
}

function TodoCard({ s }: { s: Stats }) {
  const navigate = useNavigate();
  return (
    <Card title="待办与流量" className="todo-card">
      <div className="todo-list">
        <button type="button" className={`todo-item ${s.ticketPendingTotal > 0 ? 'is-alert' : ''}`} onClick={() => navigate('/tickets?view=open')}>
          <span className="todo-icon tone-1"><MessageSquare size={17} /></span>
          <span className="grow">
            <span className="todo-title">待处理工单</span>
            <span className="todo-sub">{s.ticketPendingTotal > 0 ? '有工单需要处理' : '没有待处理工单'}</span>
          </span>
          <b className="todo-value">{s.ticketPendingTotal}</b>
          <ChevronRight size={16} className="todo-arrow" />
        </button>
        <button type="button" className={`todo-item ${s.commissionPendingTotal > 0 ? 'is-alert' : ''}`} onClick={() => navigate('/orders?commission=pending')}>
          <span className="todo-icon tone-2"><Coins size={17} /></span>
          <span className="grow">
            <span className="todo-title">待确认佣金</span>
            <span className="todo-sub">本月已发 {formatCents(s.currentMonthCommissionPayout)}</span>
          </span>
          <b className="todo-value">{s.commissionPendingTotal}</b>
          <ChevronRight size={16} className="todo-arrow" />
        </button>
        <div className="todo-item">
          <span className="todo-icon tone-3"><HardDrive size={17} /></span>
          <span className="grow">
            <span className="todo-title">今日流量</span>
            <span className="todo-sub">本月 {formatBytes(s.monthTraffic.total)}</span>
          </span>
          <b className="todo-value">{formatBytes(s.todayTraffic.total)}</b>
        </div>
        <div className="todo-item">
          <span className="todo-icon tone-4"><Activity size={17} /></span>
          <span className="grow">
            <span className="todo-title">累计流量</span>
            <span className="todo-sub">上行 {formatBytes(s.totalTraffic.upload)} / 下行 {formatBytes(s.totalTraffic.download)}</span>
          </span>
          <b className="todo-value">{formatBytes(s.totalTraffic.total)}</b>
        </div>
      </div>
    </Card>
  );
}

function QueueStatus() {
  const { data, loading, reload } = useAsync((signal) => api.get<{ data: any }>('/system/getQueueStats', { signal }), []);
  const q = data?.data;
  const ok = q?.status === true || q?.status === 'running';
  return (
    <Card title="队列状态" extra={<Button size="sm" variant="ghost" icon={<RefreshCw size={14} />} onClick={reload} loading={loading}>刷新</Button>}>
      {!q ? (loading ? <Spinner /> : <Empty title="无法获取队列状态" />) : (
        <>
          <div className={`queue-banner ${ok ? 'is-ok' : 'is-bad'}`}>
            <span className="queue-pulse" />
            <span className="grow">{ok ? '队列运行正常' : '队列未运行，请检查 Horizon 进程'}</span>
            <Badge tone={ok ? 'success' : 'danger'} dot>{ok ? '正常' : '异常'}</Badge>
          </div>
          <div className="queue-grid">
            <div><Zap size={15} /><span>每分钟处理</span><b>{q.jobsPerMinute ?? 0}</b></div>
            <div><Timer size={15} /><span>近期任务（{formatMinutes(q.periods?.recentJobs)}）</span><b>{q.recentJobs ?? 0}</b></div>
            <div className={q.failedJobs > 0 ? 'is-danger' : undefined}><TriangleAlert size={15} /><span>失败任务（{formatMinutes(q.periods?.failedJobs)}）</span><b>{q.failedJobs ?? 0}</b></div>
            <div><Cpu size={15} /><span>进程数</span><b>{q.processes ?? 0}</b></div>
          </div>
          {q.failedJobs > 0 && <Link to="/system?tab=failed" className="small" style={{ display: 'inline-block', marginTop: 10 }}>查看失败任务详情 →</Link>}
        </>
      )}
    </Card>
  );
}

function TrafficRank({ type, title }: { type: 'node' | 'user'; title: string }) {
  const [days, setDays] = useState(7);
  const params = useMemo(() => {
    const end = Math.floor(Date.now() / 1000);
    const start = days === 1 ? Math.floor(new Date(new Date().toDateString()).getTime() / 1000) : end - days * 86400;
    return { type, start_time: start, end_time: end };
  }, [type, days]);
  const { data, loading } = useAsync(
    (signal) => api.get<{ data: Array<{ id: string; name: string; value: number; previousValue?: number; change: number }> }>('/stat/getTrafficRank', { params, signal }),
    [params.start_time, params.end_time, type],
  );
  const list = data?.data ?? [];
  const max = Math.max(1, ...list.map((x) => Number(x.value)));
  return (
    <Card title={title} extra={<Segmented size="sm" value={days} onChange={setDays} options={[{ value: 1, label: '今天' }, { value: 7, label: '7天' }, { value: 30, label: '30天' }]} />}>
      {loading && !data ? <Spinner /> : list.length === 0 ? <Empty title="暂无流量记录" description="所选时间段内还没有流量数据" icon={<HardDrive size={22} />} /> : (
        <ol className="rank-list">
          {list.map((x, i) => (
            <li key={x.id} className="rank-item">
              <span className={`rank-no rank-no-${Math.min(i + 1, 4)}`}>{i + 1}</span>
              <div style={{ minWidth: 0 }}>
                <div className="ellipsis rank-name" title={x.name}>{x.name}</div>
                <div className="rank-bar"><div style={{ width: `${(Number(x.value) / max) * 100}%` }} /></div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="nowrap rank-value">{formatBytes(Number(x.value))}</div>
                {x.change ? (
                  <div className={`small ${x.change > 0 ? 'trend-up' : 'trend-down'}`}>{x.change > 0 ? '+' : ''}{x.change}%</div>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

export default function DashboardPage() {
  const { profile } = useAuth();
  const { data, loading, reload } = useAsync((signal) => api.get<{ data: Stats }>('/stat/getStats', { signal }), []);
  const sparkRange = useMemo(() => rangeOf(14), []);
  const { data: sparkData } = useAsync(
    (signal) => api.get<{ data: { list: OrderStat[] } }>('/stat/getOrder', { params: sparkRange, signal }),
    [sparkRange.start_date],
  );
  const spark = (sparkData?.data.list ?? []).map((d) => d.paid_total);
  const s = data?.data;
  const today = new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
  const name = profile?.email ? profile.email.split('@')[0] : '管理员';

  return (
    <>
      <div className="page-header page-hero">
        <div>
          <div className="page-greeting">{greeting()}，{name}</div>
          <h1 className="page-title">仪表盘</h1>
          <p className="page-desc">{today} · 统计数据有几分钟缓存</p>
        </div>
        <div className="page-actions">
          <Button icon={<RefreshCw size={15} />} onClick={reload} loading={loading}>刷新</Button>
        </div>
      </div>
      <AlertBanner />
      {!s ? (
        loading ? <Spinner /> : <Empty title="统计数据加载失败" action={<Button onClick={reload}>重试</Button>} />
      ) : (
        <>
          <div className="kpi-grid">
            <Kpi
              tone="1"
              icon={<CircleDollarSign size={19} />}
              label="今日收入"
              value={formatCents(s.todayIncome)}
              sub={<><TrendPill value={s.dayIncomeGrowth} /><span>较昨日</span></>}
              spark={spark}
            />
            <Kpi
              tone="2"
              icon={<Wallet size={19} />}
              label="本月收入"
              value={formatCents(s.currentMonthIncome)}
              sub={<><TrendPill value={s.monthIncomeGrowth} /><span>上月 {formatCents(s.lastMonthIncome)}</span></>}
            />
            <Kpi
              tone="3"
              icon={<UserPlus size={19} />}
              label="本月新增用户"
              value={s.currentMonthNewUsers}
              sub={<><TrendPill value={s.userGrowth} /><span>总用户 {s.totalUsers.toLocaleString()} · 有效订阅 {s.activeUsers.toLocaleString()}</span></>}
            />
            <Kpi
              tone="4"
              icon={<Wifi size={19} />}
              label="在线用户"
              value={s.onlineUsers}
              sub={<><span className="pill pill-neutral">{s.onlineDevices} 台设备</span><span>{s.onlineNodes} 个节点在线</span></>}
            />
          </div>
          <div className="dash-grid">
            <IncomeChart />
            <div className="dash-side">
              <TodoCard s={s} />
              <QueueStatus />
            </div>
          </div>
          <div className="dash-grid-2">
            <TrafficRank type="node" title="节点流量排行" />
            <TrafficRank type="user" title="用户流量排行" />
          </div>
        </>
      )}
    </>
  );
}
