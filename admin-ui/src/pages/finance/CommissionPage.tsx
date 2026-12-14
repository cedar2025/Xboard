import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Ban, CheckCheck, Coins, Crown, Hourglass, Search, Send, Wallet, X } from 'lucide-react';
import { api } from '../../lib/api';
import { useAsync, useDebounced } from '../../lib/hooks';
import { formatCents, formatDate, formatRelative } from '../../lib/format';
import { Badge, Button, Card, Empty, Input, PageHeader, Segmented, Spinner } from '../../components/ui';
import { DataTable, Pagination, type Column } from '../../components/DataTable';
import { useFeedback } from '../../components/feedback';

interface Stats {
  paid: number; paid_count: number; inviters: number; income: number; rate: number | null;
  pending_count: number; pending_amount: number; approved_count: number; approved_amount: number;
  top: Array<{ invite_user_id: number; email: string | null; amount: number; count: number; order_amount: number }>;
}
interface PendingRow { id: number; trade_no: string; status: number; total_amount: number; commission_balance: number; commission_status: number; user_email: string | null; invite_user_id: number; inviter_email: string | null; created_at: number }
interface LogRow { id: number; invite_user_id: number; inviter_email: string | null; user_id: number; user_email: string | null; trade_no: string; order_amount: number; get_amount: number; created_at: number }

type Tab = 'pending' | 'approved' | 'logs';
type RangeKey = '30' | 'month' | 'last_month' | '365';

function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function rangeOf(k: RangeKey) {
  const now = new Date();
  if (k === 'month') return { start_date: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), end_date: ymd(now) };
  if (k === 'last_month') return { start_date: ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1)), end_date: ymd(new Date(now.getFullYear(), now.getMonth(), 0)) };
  const s = new Date(now);
  s.setDate(now.getDate() - Number(k) + 1);
  return { start_date: ymd(s), end_date: ymd(now) };
}

const ORDER_STATUS: Record<number, { label: string; tone: 'success' | 'info' | 'warning' | 'neutral' }> = {
  1: { label: '开通中', tone: 'info' },
  3: { label: '已完成', tone: 'success' },
  4: { label: '已折抵', tone: 'neutral' },
};

function UserLink({ email, sub }: { email: string | null; sub?: string }) {
  if (!email) return <span className="muted">已删除</span>;
  return (
    <span className="stack" style={{ gap: 2, minWidth: 0 }}>
      <Link to={`/users?q=${encodeURIComponent(email)}`} className="ellipsis" style={{ maxWidth: 240 }} onClick={(e) => e.stopPropagation()}>{email}</Link>
      {sub && <span className="cell-sub">{sub}</span>}
    </span>
  );
}

export default function CommissionPage() {
  const fb = useFeedback();
  const navigate = useNavigate();
  const [sp, setSp] = useSearchParams();
  const tab = (['pending', 'approved', 'logs'].includes(sp.get('tab') ?? '') ? sp.get('tab') : 'pending') as Tab;
  const [range, setRange] = useState<RangeKey>('30');
  const params = useMemo(() => rangeOf(range), [range]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [email, setEmail] = useState('');
  const q = useDebounced(email);
  const [selected, setSelected] = useState<Set<string | number>>(new Set());
  const [busy, setBusy] = useState(false);

  const stats = useAsync((signal) => api.get<{ data: Stats }>('/commission/stats', { params, signal }), [params.start_date, params.end_date]);
  const pending = useAsync(
    (signal) => (tab === 'logs' ? Promise.resolve(null) : api.get<{ data: PendingRow[]; total: number }>('/commission/pending', { params: { status: tab === 'pending' ? 0 : 1, current: page, pageSize }, signal })),
    [tab, page, pageSize],
  );
  const logs = useAsync(
    (signal) => (tab !== 'logs' ? Promise.resolve(null) : api.get<{ data: LogRow[]; total: number }>('/commission/logs', { params: { email: q.trim() || undefined, current: page, pageSize }, signal })),
    [tab, page, pageSize, q],
  );
  const s = stats.data?.data;

  const switchTab = (t: Tab) => {
    setSp(t === 'pending' ? {} : { tab: t });
    setPage(1);
    setSelected(new Set());
  };

  const update = async (status: 1 | 3) => {
    const ids = [...selected].map(Number);
    const amount = (pending.data?.data ?? []).filter((r) => selected.has(r.id)).reduce((a, r) => a + r.commission_balance, 0);
    const ok = await fb.confirm(status === 1
      ? { title: '确认发放佣金', description: <>将确认已选的 <b>{ids.length}</b> 笔佣金（合计 <b>{formatCents(amount)}</b>），定时任务会在几分钟内打到邀请人的佣金余额。</>, confirmText: '确认发放' }
      : { title: '作废佣金', description: <>已选的 <b>{ids.length}</b> 笔佣金（合计 <b>{formatCents(amount)}</b>）将标记为无效，不会发放，之后也不能再改回。</>, confirmText: '作废', danger: true });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await api.post<{ data: { updated: number; skipped: number } }>('/commission/batchUpdate', { ids, commission_status: status });
      fb.success(`已${status === 1 ? '确认' : '作废'} ${res.data.updated} 笔${res.data.skipped ? `，${res.data.skipped} 笔订单还没完成或状态已变，已跳过` : ''}`);
      setSelected(new Set());
      pending.reload();
      stats.reload();
    } catch (e) {
      fb.error(e);
    } finally {
      setBusy(false);
    }
  };

  const pendingCols: Column<PendingRow>[] = [
    { key: 'inviter', title: '邀请人', primary: true, render: (r) => <UserLink email={r.inviter_email} /> },
    { key: 'user', title: '下单用户', render: (r) => <UserLink email={r.user_email} /> },
    { key: 'order', title: '订单', hideOnMobile: true, render: (r) => <span className="stack" style={{ gap: 2 }}><code className="small">{r.trade_no}</code><span className="cell-sub">{formatDate(r.created_at)}</span></span> },
    { key: 'status', title: '订单状态', render: (r) => <Badge tone={ORDER_STATUS[r.status]?.tone ?? 'neutral'}>{ORDER_STATUS[r.status]?.label ?? r.status}</Badge> },
    { key: 'amount', title: '实付', align: 'right', render: (r) => <span className="num">{formatCents(r.total_amount)}</span> },
    { key: 'commission', title: '佣金', align: 'right', render: (r) => <b className="num">{formatCents(r.commission_balance)}</b> },
  ];
  const logCols: Column<LogRow>[] = [
    { key: 'inviter', title: '邀请人', primary: true, render: (r) => <UserLink email={r.inviter_email} /> },
    { key: 'user', title: '下单用户', render: (r) => <UserLink email={r.user_email} /> },
    { key: 'order', title: '订单号', hideOnMobile: true, render: (r) => <code className="small">{r.trade_no}</code> },
    { key: 'amount', title: '订单金额', align: 'right', render: (r) => <span className="num">{formatCents(r.order_amount)}</span> },
    { key: 'get', title: '发放佣金', align: 'right', render: (r) => <b className="num">{formatCents(r.get_amount)}</b> },
    { key: 'time', title: '发放时间', render: (r) => <span className="nowrap" title={formatDate(r.created_at)}>{formatRelative(r.created_at)}</span> },
  ];

  const list = tab === 'logs' ? logs : pending;
  const total = list.data?.total ?? 0;
  const maxTop = Math.max(1, ...(s?.top ?? []).map((t) => t.amount));

  return (
    <>
      <PageHeader
        title="佣金管理"
        description="邀请返佣的发放流水、待确认佣金和邀请人排行。佣金比例和自动确认在「系统配置 → 邀请&佣金」里设置。"
        actions={<Segmented value={range} onChange={setRange} options={[{ value: '30', label: '30 天' }, { value: 'month', label: '本月' }, { value: 'last_month', label: '上月' }, { value: '365', label: '一年' }]} />}
      />
      <div className="kpi-strip kpi-strip-4">
        <div className="kpi-mini"><span><Coins size={14} />已发放佣金</span><b>{s ? formatCents(s.paid) : '…'}</b><small className="kpi-mini-sub">{s ? `${s.paid_count} 笔 · ${s.inviters} 位邀请人` : ' '}</small></div>
        <div className="kpi-mini"><span><Wallet size={14} />占收入</span><b>{s ? (s.rate == null ? '—' : `${s.rate}%`) : '…'}</b><small className="kpi-mini-sub">{s ? `同期收入 ${formatCents(s.income)}` : ' '}</small></div>
        <button type="button" className={`kpi-mini${tab === 'pending' ? ' is-active' : ''}${s?.pending_count ? ' is-warning' : ''}`} onClick={() => switchTab('pending')}>
          <span><Hourglass size={14} />待确认</span><b>{s ? s.pending_count : '…'}</b><small className="kpi-mini-sub">{s ? `合计 ${formatCents(s.pending_amount)}` : ' '}</small>
        </button>
        <button type="button" className={`kpi-mini${tab === 'approved' ? ' is-active' : ''}`} onClick={() => switchTab('approved')}>
          <span><Send size={14} />发放中</span><b>{s ? s.approved_count : '…'}</b><small className="kpi-mini-sub">{s ? `合计 ${formatCents(s.approved_amount)}` : ' '}</small>
        </button>
      </div>

      <div className="dash-grid">
        <Card padded={false}>
          <div className="toolbar">
            <Segmented value={tab} onChange={switchTab} options={[{ value: 'pending', label: '待确认' }, { value: 'approved', label: '发放中' }, { value: 'logs', label: '发放流水' }]} />
            {tab === 'logs' && (
              <div className="search">
                <Search size={15} />
                <Input value={email} onChange={(e) => { setEmail(e.target.value); setPage(1); }} placeholder="邀请人或下单用户邮箱" />
              </div>
            )}
            <span className="toolbar-spacer" />
            {tab === 'pending' && selected.size > 0 && (
              <>
                <span className="muted small">已选 {selected.size} 笔</span>
                <Button size="sm" variant="ghost" icon={<X size={14} />} onClick={() => setSelected(new Set())}>取消</Button>
                <Button size="sm" variant="danger" icon={<Ban size={14} />} loading={busy} onClick={() => update(3)}>作废</Button>
                <Button size="sm" variant="primary" icon={<CheckCheck size={14} />} loading={busy} onClick={() => update(1)}>确认发放</Button>
              </>
            )}
          </div>
          {tab === 'pending' && <p className="risk-hint">只有订单已完成的佣金能确认或作废。开启了「自动确认佣金」时，定时任务会自动确认已完成订单，这里通常是空的。</p>}
          {tab === 'approved' && <p className="risk-hint">已确认、等待定时任务打到邀请人佣金余额的佣金，一般几分钟内就会变成「已发放」。</p>}
          {tab === 'logs' ? (
            <DataTable columns={logCols} rows={logs.data?.data ?? []} rowKey={(r) => r.id} loading={logs.loading}
              onRowClick={(r) => navigate(`/orders?trade_no=${encodeURIComponent(r.trade_no)}`)}
              empty={<Empty title={q ? '没有匹配的流水' : '还没有发放过佣金'} icon={<Coins size={22} />} />} />
          ) : (
            <DataTable columns={pendingCols} rows={pending.data?.data ?? []} rowKey={(r) => r.id} loading={pending.loading}
              selectable={tab === 'pending'} selected={selected} onSelectedChange={(v) => setSelected(new Set([...v].filter((id) => (pending.data?.data ?? []).find((r) => r.id === id)?.status === 3)))}
              onRowClick={(r) => navigate(`/orders?trade_no=${encodeURIComponent(r.trade_no)}`)}
              rowClassName={(r) => (tab === 'pending' && r.status !== 3 ? 'is-muted' : undefined)}
              empty={<Empty title={tab === 'pending' ? '没有待确认的佣金' : '没有发放中的佣金'} icon={<CheckCheck size={22} />} />} />
          )}
          {total > pageSize && <Pagination page={page} pageSize={pageSize} total={total} onChange={(p, sz) => { setPage(p); setPageSize(sz); }} />}
        </Card>

        <Card title={<span className="row"><Crown size={17} />邀请人排行</span>} extra={<span className="card-sub">按发放佣金</span>}>
          {!s ? <Spinner /> : !s.top.length ? <Empty title="这段时间没有发放佣金" /> : (
            <ol className="rank-list">
              {s.top.map((t, i) => (
                <li key={t.invite_user_id} className="rank-item rank-item-2">
                  <span className={`rank-no${i < 3 ? ` rank-no-${i + 1}` : ''}`}>{i + 1}</span>
                  <div style={{ minWidth: 0 }}>
                    <div className="rank-head">
                      {t.email ? <Link to={`/users?inviter=${t.invite_user_id}`} className="ellipsis" title="查看 TA 邀请的用户">{t.email}</Link> : <span className="muted">已删除</span>}
                      <b className="num">{formatCents(t.amount)}</b>
                    </div>
                    <div className="rank-bar"><div style={{ width: `${Math.max((t.amount / maxTop) * 100, 2)}%` }} /></div>
                    <span className="cell-sub">{t.count} 笔 · 带来订单 {formatCents(t.order_amount)}</span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </>
  );
}
