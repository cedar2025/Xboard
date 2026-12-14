import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart3, CalendarClock, Download, FileSpreadsheet, Filter, Gift as GiftIcon, CircleDollarSign, Coins, Mail, Percent, Repeat, RefreshCw, UserCheck, UserMinus, Users } from 'lucide-react';
import { api, downloadBlob } from '../../lib/api';
import { useAsync } from '../../lib/hooks';
import { formatCents, formatDate, formatRelative } from '../../lib/format';
import { periodLabel } from '../../lib/types';
import { Badge, Button, Card, Empty, PageHeader, Segmented, Spinner } from '../../components/ui';
import { DataTable, Pagination, type Column } from '../../components/DataTable';
import { StackedBars } from '../../components/StackedBars';
import { useFeedback } from '../../components/feedback';
import { SendMailModal } from '../users/SendMailModal';

interface Summary {
  income: number; order_count: number; paying_users: number; arpu: number;
  registered: number; converted: number; conversion_rate: number | null;
  commission: number; commission_rate: number | null;
  renewed: number; churned: number; renewal_rate: number | null;
}
interface Overview {
  current: Summary; previous: Summary;
  daily: Array<{ date: string; new: number; renew: number; upgrade: number; reset: number }>;
  by_plan: Array<{ plan_id: number | null; name: string; period: string; amount: number; count: number }>;
  by_payment: Array<{ payment_id: number | null; name: string; amount: number; count: number }>;
}
interface Retention {
  calendar: { days: Array<{ date: string; count: number }>; within_7: number; within_7_remind: number };
  cohorts: Array<{ month: string; users: number; rates: Record<string, number | null>; eligible: Record<string, number> }>;
}
interface FunnelGroup { registered: number; paid: number; paid_7d: number; repeat: number }
interface Funnel {
  groups: Record<'all' | 'invite' | 'organic', FunnelGroup>;
  median_days_to_first: number | null;
  same_day_share: number | null;
  daily: Array<{ date: string; registered: number; converted: number }>;
}
interface ChurnRow { id: number; email: string; plan_id: number | null; plan_name: string | null; expired_at: number; total_paid: number; paid_count: number; last_paid_at: number }

type RangeKey = '7' | '30' | '90' | 'month' | 'last_month';
const RANGES: Array<{ value: RangeKey; label: string }> = [
  { value: '7', label: '7 天' },
  { value: '30', label: '30 天' },
  { value: '90', label: '90 天' },
  { value: 'month', label: '本月' },
  { value: 'last_month', label: '上月' },
];

function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function rangeOf(k: RangeKey): { start_date: string; end_date: string } {
  const now = new Date();
  if (k === 'month') return { start_date: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), end_date: ymd(now) };
  if (k === 'last_month') return { start_date: ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1)), end_date: ymd(new Date(now.getFullYear(), now.getMonth(), 0)) };
  const start = new Date(now);
  start.setDate(now.getDate() - Number(k) + 1);
  return { start_date: ymd(start), end_date: ymd(now) };
}

/** 金额简写：¥1.2万 */
function shortYuan(cents: number) {
  const y = cents / 100;
  if (y >= 10000) return `¥${(y / 10000).toFixed(y >= 100000 ? 0 : 1)}万`;
  return `¥${Math.round(y).toLocaleString()}`;
}

function Delta({ cur, prev, kind = 'pct', invert }: { cur: number | null; prev: number | null; kind?: 'pct' | 'pt'; invert?: boolean }) {
  if (cur == null || prev == null) return <span className="pill pill-neutral">—</span>;
  let v: number;
  if (kind === 'pt') v = Math.round((cur - prev) * 10) / 10;
  else if (!prev) return cur ? <span className={`pill ${invert ? 'pill-down' : 'pill-up'}`}>新增</span> : <span className="pill pill-neutral">持平</span>;
  else v = Math.round(((cur - prev) / prev) * 1000) / 10;
  if (!v) return <span className="pill pill-neutral">持平</span>;
  const good = invert ? v < 0 : v > 0;
  return <span className={`pill ${good ? 'pill-up' : 'pill-down'}`}>{v > 0 ? '+' : ''}{v}{kind === 'pt' ? ' 点' : '%'}</span>;
}

function Kpi({ tone, icon, label, value, delta, sub, hint }: { tone: string; icon: ReactNode; label: string; value: ReactNode; delta: ReactNode; sub: ReactNode; hint?: string }) {
  return (
    <div className={`kpi kpi-${tone}`} title={hint}>
      <div className="kpi-head">
        <span className="kpi-icon">{icon}</span>
        <span className="kpi-label">{label}</span>
      </div>
      <div className="kpi-value">{value}</div>
      <div className="kpi-sub">{delta}<span>{sub}</span></div>
    </div>
  );
}

const SERIES = [
  { key: 'new', name: '新购', color: 'var(--series-1)' },
  { key: 'renew', name: '续费', color: 'var(--series-2)' },
  { key: 'upgrade', name: '升级', color: 'var(--series-3)' },
  { key: 'reset', name: '流量包', color: 'var(--series-4)' },
] as const;

function ShareBars({ rows, total, tone }: { rows: Array<{ key: string; name: ReactNode; amount: number; count: number }>; total: number; tone?: 'alt' }) {
  if (!rows.length) return <Empty title="这段时间没有付费订单" icon={<BarChart3 size={22} />} />;
  return (
    <ul className="share-list">
      {rows.map((r) => {
        const pct = total ? (r.amount / total) * 100 : 0;
        return (
          <li key={r.key} className="share-item">
            <div className="share-head">
              <span className="share-name ellipsis">{r.name}</span>
              <span className="share-val"><b>{formatCents(r.amount)}</b><span>{pct.toFixed(pct < 10 ? 1 : 0)}% · {r.count} 单</span></span>
            </div>
            <div className={`share-bar${tone === 'alt' ? ' share-bar-alt' : ''}`}><div style={{ width: `${Math.max(pct, 1.5)}%` }} /></div>
          </li>
        );
      })}
    </ul>
  );
}

function ExpiryCalendar({ data }: { data: Retention['calendar'] }) {
  const max = Math.max(1, ...data.days.map((d) => d.count));
  const first = data.days[0] ? new Date(`${data.days[0].date}T00:00:00`) : new Date();
  const offset = (first.getDay() + 6) % 7; // 周一开头
  return (
    <>
      <div className="cal-head">{['一', '二', '三', '四', '五', '六', '日'].map((d) => <span key={d}>{d}</span>)}</div>
      <div className="cal-grid">
        {Array.from({ length: offset }).map((_, i) => <span key={`pad-${i}`} className="cal-cell is-pad" />)}
        {data.days.map((d) => {
          const level = d.count === 0 ? 0 : Math.min(4, Math.ceil((d.count / max) * 4));
          const day = Number(d.date.slice(8));
          return (
            <span key={d.date} className={`cal-cell lv-${level}`} title={`${d.date}：${d.count} 人到期`}>
              <span className="cal-day">{day === 1 ? `${Number(d.date.slice(5, 7))}月` : day}</span>
              <b>{d.count || ''}</b>
            </span>
          );
        })}
      </div>
      <div className="cal-foot">
        <span>7 天内到期 <b>{data.within_7}</b> 人，其中开了到期提醒 <b>{data.within_7_remind}</b> 人</span>
        <span className="cal-legend"><i className="lv-1" /><i className="lv-2" /><i className="lv-3" /><i className="lv-4" /> 越深越多</span>
      </div>
    </>
  );
}

function CohortTable({ rows }: { rows: Retention['cohorts'] }) {
  const offsets = ['1', '2', '3', '6'];
  return (
    <div className="cohort-wrap">
      <table className="cohort">
        <thead>
          <tr><th>首单月份</th><th>人数</th>{offsets.map((k) => <th key={k}>满 {k} 月</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.month}>
              <td>{r.month}</td>
              <td className="num">{r.users}</td>
              {offsets.map((k) => {
                const v = r.rates[k];
                if (v == null || !r.users) return <td key={k} className="cohort-na">—</td>;
                return (
                  <td key={k} title={`${r.eligible[k]} 人已满 ${k} 个月`}>
                    <span className={`cohort-cell${v >= 55 ? ' is-strong' : ''}`} style={{ ['--p' as string]: `${Math.round(v)}%` }}>{Math.round(v)}%</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}


const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);

function FunnelCard({ params }: { params: { start_date: string; end_date: string } }) {
  const [group, setGroup] = useState<'all' | 'invite' | 'organic'>('all');
  const { data, loading } = useAsync(
    (signal) => api.get<{ data: Funnel }>('/analytics/funnel', { params, signal }),
    [params.start_date, params.end_date],
  );
  const f = data?.data;
  const g = f?.groups[group];
  const steps = g ? [
    { label: '注册', value: g.registered, sub: '这段时间新注册' },
    { label: '付过款', value: g.paid, sub: '到现在为止付过款' },
    { label: '7 天内首付', value: g.paid_7d, sub: '注册 7 天内付了第一单' },
    { label: '复购', value: g.repeat, sub: '付过 2 单及以上' },
  ] : [];
  const compare = f ? (['invite', 'organic'] as const).map((k) => ({ key: k, name: k === 'invite' ? '邀请注册' : '自然注册', ...f.groups[k] })) : [];

  return (
    <Card
      className="funnel-card"
      title={<span className="row"><Filter size={17} />注册转化漏斗</span>}
      extra={<Segmented size="sm" value={group} onChange={setGroup} options={[{ value: 'all', label: '全部' }, { value: 'invite', label: '邀请' }, { value: 'organic', label: '自然' }]} />}
    >
      {!f || !g ? (loading ? <Spinner /> : <Empty title="漏斗数据加载失败" />) : !g.registered ? (
        <Empty title="这段时间没有新注册用户" icon={<Users size={22} />} />
      ) : (
        <div className="funnel-wrap">
          <ol className="funnel">
            {steps.map((st, i) => {
              const w = Math.max((st.value / g.registered) * 100, 2);
              const prev = i ? steps[i - 1].value : null;
              return (
                <li key={st.label} className={`funnel-step funnel-${i + 1}`}>
                  <div className="funnel-label"><b>{st.label}</b><span>{st.sub}</span></div>
                  <div className="funnel-track"><div className="funnel-bar" style={{ width: `${w}%` }}><span className="num">{st.value.toLocaleString()}</span></div></div>
                  <div className="funnel-rate">
                    <b>{i === 0 ? '100%' : `${pct(st.value, g.registered) ?? 0}%`}</b>
                    {prev != null && i !== 2 && <span>上一步的 {pct(st.value, prev) ?? 0}%</span>}
                    {i === 2 && <span>付款用户的 {pct(st.value, g.paid) ?? 0}%</span>}
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="funnel-side">
            <div className="funnel-fact">
              <span>从注册到首单（中位数）</span>
              <b>{f.median_days_to_first == null ? '—' : f.median_days_to_first < 1 ? '当天' : `${f.median_days_to_first} 天`}</b>
              <small>{f.same_day_share == null ? '还没有人付款' : `${f.same_day_share}% 的人注册当天就付了款`}</small>
            </div>
            <table className="funnel-compare">
              <thead><tr><th>来源</th><th>注册</th><th>付费率</th><th>复购率</th></tr></thead>
              <tbody>
                {compare.map((r) => (
                  <tr key={r.key}>
                    <td><span className="row" style={{ gap: 6 }}>{r.key === 'invite' ? <GiftIcon size={14} /> : <Users size={14} />}{r.name}</span></td>
                    <td className="num">{r.registered}</td>
                    <td className="num"><b>{pct(r.paid, r.registered) == null ? '—' : `${pct(r.paid, r.registered)}%`}</b></td>
                    <td className="num">{pct(r.repeat, r.paid) == null ? '—' : `${pct(r.repeat, r.paid)}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="funnel-note">复购率 = 付过 2 单及以上 ÷ 付过款的人</p>
          </div>
        </div>
      )}
    </Card>
  );
}

interface MonthRow { month: string; income: number; new: number; renew: number; upgrade: number; reset: number; orders: number; paying_users: number; first_payers: number; registered: number; discount: number; balance: number; commission: number; net: number }

const MONTH_COLS: Array<{ key: keyof MonthRow; title: string; money?: boolean; strong?: boolean; hint?: string }> = [
  { key: 'income', title: '收入', money: true, strong: true, hint: '实付金额，不含 0 元单和已取消订单' },
  { key: 'new', title: '新购', money: true },
  { key: 'renew', title: '续费', money: true },
  { key: 'upgrade', title: '升级', money: true },
  { key: 'reset', title: '流量包', money: true },
  { key: 'orders', title: '订单数' },
  { key: 'paying_users', title: '付费人数' },
  { key: 'first_payers', title: '首次付费', hint: '这个月第一次付款的人' },
  { key: 'registered', title: '新注册' },
  { key: 'discount', title: '优惠券让利', money: true },
  { key: 'balance', title: '余额抵扣', money: true, hint: '用户用余额（含佣金转余额）付的部分，不计入收入' },
  { key: 'commission', title: '已发放佣金', money: true },
  { key: 'net', title: '扣佣后收入', money: true, strong: true, hint: '收入 − 已发放佣金' },
];

function MonthlyCard() {
  const fb = useFeedback();
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const { data, loading } = useAsync((signal) => api.get<{ data: MonthRow[] }>('/analytics/monthly', { params: { year }, signal }).then((r) => r.data), [year]);
  const rows = data ?? [];
  const total = MONTH_COLS.reduce((acc, c) => ({ ...acc, [c.key]: rows.reduce((a, r) => a + (r[c.key] as number), 0) }), {} as Record<string, number>);

  const exportCsv = () => {
    if (!rows.length) return fb.error('这一年还没有数据');
    const head = ['月份', ...MONTH_COLS.map((c) => (c.money ? `${c.title}(元)` : c.title))];
    const cell = (c: (typeof MONTH_COLS)[number], v: number) => (c.money ? (v / 100).toFixed(2) : String(v));
    const lines = [
      head.join(','),
      ...rows.map((r) => [r.month, ...MONTH_COLS.map((c) => cell(c, r[c.key] as number))].join(',')),
      ['合计', ...MONTH_COLS.map((c) => (c.key === 'paying_users' ? '' : cell(c, total[c.key])))].join(','),
    ];
    // 带 BOM，Excel 直接打开不乱码
    downloadBlob(new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' }), `monthly-report-${year}.csv`);
  };

  return (
    <Card
      className="monthly-card"
      title={<span className="row"><FileSpreadsheet size={17} />月度报表</span>}
      extra={
        <div className="row">
          <Segmented size="sm" value={year} onChange={setYear} options={[{ value: thisYear - 1, label: `${thisYear - 1}` }, { value: thisYear, label: `${thisYear}` }]} />
          <Button size="sm" icon={<Download size={14} />} onClick={exportCsv} disabled={!rows.length}>导出 CSV</Button>
        </div>
      }
      padded={false}
    >
      {!data ? (loading ? <Spinner /> : <Empty title="报表加载失败" />) : (
        <div className="monthly-wrap">
          <table className="monthly">
            <thead>
              <tr><th>月份</th>{MONTH_COLS.map((c) => <th key={c.key} title={c.hint}>{c.title}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.month} className={r.orders ? undefined : 'is-empty'}>
                  <td>{r.month}</td>
                  {MONTH_COLS.map((c) => {
                    const v = r[c.key] as number;
                    return <td key={c.key} className={c.strong ? 'is-strong' : undefined}>{v ? (c.money ? shortYuanExact(v) : v.toLocaleString()) : <span className="muted">—</span>}</td>;
                  })}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>合计</td>
                {MONTH_COLS.map((c) => <td key={c.key} className={c.strong ? 'is-strong' : undefined}>{c.key === 'paying_users' ? <span className="muted" title="同一个人在多个月付款，不能直接相加">—</span> : c.money ? shortYuanExact(total[c.key]) : total[c.key].toLocaleString()}</td>)}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </Card>
  );
}

/** 表格里的金额：¥1,234.50 */
function shortYuanExact(cents: number) {
  return `¥${(cents / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const RECALL_SUBJECT = '{{app.name}}：好久不见，您的订阅已到期';
const RECALL_CONTENT = '您好，您在 {{app.name}} 的订阅（{{user.plan_name}}）已于 {{user.expired_at}} 到期。\n\n现在续费即可立即恢复使用，节点和订阅地址都不用重新设置：{{app.url}}\n\n如果遇到了什么问题，欢迎回复这封邮件或提交工单告诉我们。';

function ChurnCard() {
  const fb = useFeedback();
  const navigate = useNavigate();
  const [days, setDays] = useState(30);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selected, setSelected] = useState<Set<string | number>>(new Set());
  const [mail, setMail] = useState<{ ids: number[]; text: string } | null>(null);
  const { data, loading } = useAsync(
    (signal) => api.get<{ data: ChurnRow[]; total: number }>('/analytics/churn', { params: { days, current: page, pageSize }, signal }),
    [days, page, pageSize],
  );
  const rows = data?.data ?? [];
  const total = data?.total ?? 0;

  const mailAll = async () => {
    try {
      const res = await api.get<{ data: number[] }>('/analytics/churn', { params: { days, ids_only: 1 } });
      if (!res.data.length) return fb.error('名单是空的');
      setMail({ ids: res.data, text: `近 ${days} 天到期未续的 ${res.data.length} 人` });
    } catch (e) {
      fb.error(e);
    }
  };

  const columns: Column<ChurnRow>[] = [
    { key: 'email', title: '用户', primary: true, render: (r) => <span className="ellipsis" style={{ fontWeight: 550 }}>{r.email}</span> },
    { key: 'plan', title: '套餐', render: (r) => r.plan_name ?? <span className="muted">已删除</span> },
    { key: 'expired', title: '到期', render: (r) => <span title={formatDate(r.expired_at)}>{formatRelative(r.expired_at)}</span> },
    { key: 'paid', title: '累计消费', align: 'right', render: (r) => <b className="num">{formatCents(r.total_paid)}</b> },
    {
      key: 'tag', title: '', hideOnMobile: false, render: (r) => (
        <span className="row" style={{ gap: 4 }}>
          {r.total_paid >= 20000 && <Badge tone="danger">高价值</Badge>}
          {r.paid_count >= 3 && <Badge tone="warning">付过 {r.paid_count} 次</Badge>}
        </span>
      ),
    },
  ];

  return (
    <Card
      title={<span className="row"><UserMinus size={17} />到期未续<span className="card-sub">共 {total} 人 · 按累计消费排序</span></span>}
      extra={
        <div className="row">
          <Segmented size="sm" value={days} onChange={(v) => { setDays(v); setPage(1); setSelected(new Set()); }} options={[{ value: 7, label: '7天' }, { value: 30, label: '30天' }, { value: 90, label: '90天' }]} />
          {selected.size > 0
            ? <Button size="sm" variant="primary" icon={<Mail size={14} />} onClick={() => setMail({ ids: [...selected].map(Number), text: `已选的 ${selected.size} 人` })}>给已选的发召回邮件</Button>
            : <Button size="sm" variant="primary" icon={<Mail size={14} />} disabled={!total} onClick={mailAll}>给全部发召回邮件</Button>}
        </div>
      }
      padded={false}
    >
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        loading={loading}
        selectable
        selected={selected}
        onSelectedChange={setSelected}
        onRowClick={(r) => navigate(`/users?q=${encodeURIComponent(r.email)}`)}
        empty={<Empty title="没有到期未续的付费用户" description="这段时间到期的付费用户都续上了" icon={<UserCheck size={22} />} />}
      />
      {total > pageSize && <Pagination page={page} pageSize={pageSize} total={total} onChange={(p, s) => { setPage(p); setPageSize(s); }} />}
      {mail && (
        <SendMailModal
          scopeText={mail.text}
          body={{ scope: 'selected', user_ids: mail.ids }}
          defaultSubject={RECALL_SUBJECT}
          defaultContent={RECALL_CONTENT}
          onClose={() => setMail(null)}
        />
      )}
    </Card>
  );
}

export default function AnalyticsPage() {
  const [range, setRange] = useState<RangeKey>('30');
  const params = useMemo(() => rangeOf(range), [range]);
  const { data, loading, reload } = useAsync(
    (signal) => api.get<{ data: Overview }>('/analytics/overview', { params, signal }),
    [params.start_date, params.end_date],
  );
  const { data: ret } = useAsync((signal) => api.get<{ data: Retention }>('/analytics/retention', { signal }), []);
  const o = data?.data;
  const c = o?.current;
  const p = o?.previous;

  const labels = o?.daily.map((d) => d.date) ?? [];
  const series = SERIES.map((s) => ({ name: s.name, color: s.color, values: o?.daily.map((d) => d[s.key]) ?? [] }));
  const typeTotals = SERIES.map((s) => ({ ...s, total: o?.daily.reduce((a, d) => a + d[s.key], 0) ?? 0 }));

  return (
    <>
      <PageHeader
        title="经营分析"
        description={`${params.start_date} 至 ${params.end_date} · 与上一个同样长的时间段对比 · 数据有 5 分钟缓存`}
        actions={
          <>
            <Segmented value={range} onChange={setRange} options={RANGES} />
            <Button className="analytics-refresh" icon={<RefreshCw size={15} />} onClick={reload} loading={loading} aria-label="刷新" />
          </>
        }
      />
      {!c || !p ? (
        loading ? <Spinner /> : <Empty title="统计数据加载失败" action={<Button onClick={reload}>重试</Button>} />
      ) : (
        <>
          <div className="kpi-grid kpi-grid-5">
            <Kpi tone="1" icon={<CircleDollarSign size={19} />} label="收入" value={formatCents(c.income)}
              delta={<Delta cur={c.income} prev={p.income} />} sub={`上期 ${formatCents(p.income)}`} hint="实付金额，不含 0 元单和已取消订单" />
            <Kpi tone="2" icon={<Users size={19} />} label="付费用户" value={c.paying_users.toLocaleString()}
              delta={<Delta cur={c.paying_users} prev={p.paying_users} />} sub={`客单价 ${formatCents(c.arpu)} · ${c.order_count} 单`} />
            <Kpi tone="3" icon={<Repeat size={19} />} label="续费率" value={c.renewal_rate == null ? '—' : `${c.renewal_rate}%`}
              delta={<Delta cur={c.renewal_rate} prev={p.renewal_rate} kind="pt" />} sub={`续费 ${c.renewed} · 流失 ${c.churned}`}
              hint="续费人数 ÷（续费人数 + 到期未续人数）。续费：这段时间付过款、之前也付过款的人；到期未续：付过款、在这段时间到期且至今没续的人" />
            <Kpi tone="4" icon={<Percent size={19} />} label="新客转化" value={c.conversion_rate == null ? '—' : `${c.conversion_rate}%`}
              delta={<Delta cur={c.conversion_rate} prev={p.conversion_rate} kind="pt" />} sub={`注册 ${c.registered} · 付费 ${c.converted}`}
              hint="这段时间注册的用户里，到现在为止付过款的比例" />
            <Kpi tone="5" icon={<Coins size={19} />} label="佣金支出" value={formatCents(c.commission)}
              delta={<Delta cur={c.commission} prev={p.commission} invert />} sub={c.commission_rate == null ? '本期无收入' : `占收入 ${c.commission_rate}%`} />
          </div>

          <div className="dash-grid">
            <Card
              title="收入构成"
              extra={
                <div className="legend">
                  {typeTotals.map((s) => (
                    <span key={s.key}><span className="legend-dot" style={{ background: s.color }} />{s.name}<b>{shortYuan(s.total)}</b></span>
                  ))}
                </div>
              }
            >
              <StackedBars labels={labels} series={series} format={formatCents} axisFormat={shortYuan} height={typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches ? 240 : 412} />
            </Card>
            <div className="dash-side">
              <Card title="按套餐">
                <ShareBars total={c.income} rows={o.by_plan.slice(0, 6).map((r) => ({
                  key: `${r.plan_id}-${r.period}`,
                  name: r.plan_id == null ? r.name : <>{r.name}<span className="share-tag">{periodLabel(r.period)}</span></>,
                  amount: r.amount, count: r.count,
                }))} />
              </Card>
              <Card title="按支付方式">
                <ShareBars tone="alt" total={c.income} rows={o.by_payment.slice(0, 5).map((r) => ({ key: String(r.payment_id), name: r.name, amount: r.amount, count: r.count }))} />
              </Card>
            </div>
          </div>
        </>
      )}

      <FunnelCard params={params} />

      <div className="analytics-grid">
        <Card title={<span className="row"><CalendarClock size={17} />未来 30 天到期</span>}>
          {ret ? <ExpiryCalendar data={ret.data.calendar} /> : <Spinner />}
        </Card>
        <Card title={<span className="row"><Repeat size={17} />续费留存</span>} extra={<span className="card-sub" title="按首单月份分组，首单满 k 个月时订阅仍在有效期内的比例；还没满 k 个月的用户不计入">首单满 k 个月仍在有效期</span>}>
          {ret ? (ret.data.cohorts.some((r) => r.users) ? <CohortTable rows={ret.data.cohorts} /> : <Empty title="近半年还没有首次付费的用户" />) : <Spinner />}
        </Card>
      </div>

      <ChurnCard />

      <MonthlyCard />
    </>
  );
}
