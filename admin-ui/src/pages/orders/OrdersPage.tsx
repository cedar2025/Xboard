import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, Copy, Plus, Search, X, XCircle } from 'lucide-react';
import { api, type Paged } from '../../lib/api';
import { useAsync, useDebounced, usePersistentState } from '../../lib/hooks';
import { copyText, formatCents, formatDate } from '../../lib/format';
import { COMMISSION_STATUS, ORDER_STATUS, ORDER_TYPE, PERIODS, periodLabel, type Filter, type Order, type User } from '../../lib/types';
import { DataTable, Pagination, type Column, type SortState } from '../../components/DataTable';
import { Avatar, Badge, Button, Card, Input, Menu, PageHeader, Select } from '../../components/ui';
import { useFeedback } from '../../components/feedback';
import { AssignOrderModal } from './AssignOrderModal';
import { OrderDrawer } from './OrderDrawer';
import { useOrderActions } from './actions';

type CommissionQuick = '' | 'pending' | 'any';

export default function OrdersPage() {
  const fb = useFeedback();
  const [sp, setSp] = useSearchParams();
  const [pageSize, setPageSize] = usePersistentState('XBOARD_NEXT_ORDERS_PAGESIZE', 20);
  const [sort, setSort] = useState<SortState | null>(null);
  const [detail, setDetail] = useState<number | null>(null);
  const [showAssign, setShowAssign] = useState(false);

  const tradeParam = sp.get('trade_no') ?? '';
  const [search, setSearch] = useState(tradeParam);
  const q = useDebounced(search);
  const userId = sp.get('user_id') ?? '';
  const status = sp.get('status') ?? '';
  const type = sp.get('type') ?? '';
  const period = sp.get('period') ?? '';
  const commission = (sp.get('commission') ?? '') as CommissionQuick;
  const page = Number(sp.get('page') ?? 1) || 1;

  const setParam = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === '') next.delete(k);
      else next.set(k, v);
    }
    if (!('page' in patch)) next.delete('page');
    setSp(next, { replace: true });
  };

  useEffect(() => {
    if (q !== (sp.get('trade_no') ?? '')) setParam({ trade_no: q });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  // 筛选格式与旧后台一致：数组为 in，"eq:x" 为等于，普通字符串为模糊匹配
  const filters = useMemo(() => {
    const f: Filter[] = [];
    if (tradeParam.trim()) f.push({ id: 'trade_no', value: tradeParam.trim() });
    if (userId) f.push({ id: 'user_id', value: `eq:${userId}` });
    if (status !== '') f.push({ id: 'status', value: [Number(status)] });
    if (type) f.push({ id: 'type', value: [Number(type)] });
    if (period) {
      // 数据库里新旧两种周期键都可能存在，一起匹配
      const p = PERIODS.find((x) => x.legacy === period);
      f.push({ id: 'period', value: p ? [p.legacy, p.key] : [period] });
    }
    if (commission === 'pending') {
      // 与仪表盘「待确认佣金」口径一致：已完成、佣金 > 0、佣金待确认
      // （订单接口的 notnull 运算符实现有问题，这里不用它筛邀请人；佣金 > 0 的订单必然有邀请人）
      f.push({ id: 'commission_status', value: [0] });
      f.push({ id: 'status', value: [3] });
      f.push({ id: 'commission_balance', value: 'gt:0' });
    }
    return f;
  }, [tradeParam, userId, status, type, period, commission]);

  const body = { pageSize, current: page, filter: filters, sort: sort ? [sort] : [], ...(commission === 'any' ? { is_commission: true } : {}) };
  const { data, loading, reload } = useAsync((signal) => api.post<Paged<Order>>('/order/fetch', body, { signal }), [JSON.stringify(body)]);
  const rows = useMemo(() => data?.data ?? [], [data]);

  // 订单列表接口不返回用户邮箱，按本页的 user_id 批量查一次
  const ids = useMemo(() => [...new Set(rows.map((o) => o.user_id))], [rows]);
  const { data: users } = useAsync(
    (signal) =>
      ids.length
        ? api.post<Paged<User>>('/user/fetch', { pageSize: ids.length, current: 1, filter: [{ id: 'id', value: ids }], sort: [] }, { signal }).then((r) => r.data)
        : Promise.resolve([] as User[]),
    [ids.join(',')],
  );
  const emailOf = (id: number) => users?.find((u) => u.id === id)?.email;

  const actions = useOrderActions(reload);

  const columns: Column<Order>[] = [
    {
      key: 'trade_no',
      title: '订单号',
      primary: true,
      render: (o) => (
        <div className="row" style={{ gap: 4 }}>
          <span className="mono" title={o.trade_no}>{o.trade_no.slice(0, 8)}…{o.trade_no.slice(-4)}</span>
          <button className="icon-btn icon-btn-xs" aria-label="复制订单号" onClick={async () => ((await copyText(o.trade_no)) ? fb.success('订单号已复制') : fb.error('复制失败'))}>
            <Copy size={13} />
          </button>
        </div>
      ),
    },
    {
      key: 'user',
      title: '用户',
      render: (o) => (
        <div className="cell-user" style={{ gap: 10 }}>
          <Avatar text={emailOf(o.user_id) ?? String(o.user_id)} size={30} />
          <div className="stack" style={{ gap: 2, minWidth: 0 }}>
            <span className="ellipsis" style={{ maxWidth: 200 }}>{emailOf(o.user_id) ?? <span className="muted">#{o.user_id}</span>}</span>
            <button className="chip-btn" style={{ alignSelf: 'flex-start', padding: '0 7px', fontSize: 11.5 }} onClick={() => setParam({ user_id: String(o.user_id) })}>只看 TA</button>
          </div>
        </div>
      ),
    },
    {
      key: 'plan',
      title: '套餐',
      render: (o) => (
        <div className="stack" style={{ gap: 2 }}>
          <span>{o.plan?.name ? <span className="plan-chip">{o.plan.name}</span> : '-'}</span>
          <span className="cell-sub" style={{ paddingLeft: 2 }}>{ORDER_TYPE[o.type] ?? o.type} · {periodLabel(o.period)}</span>
        </div>
      ),
    },
    { key: 'total_amount', title: '金额', sortKey: 'total_amount', align: 'right', render: (o) => <b className="nowrap num">{formatCents(o.total_amount)}</b> },
    {
      key: 'status',
      title: '状态',
      sortKey: 'status',
      render: (o) => (
        <div className="row" style={{ gap: 6 }}>
          <Badge tone={ORDER_STATUS[o.status]?.tone} dot>{ORDER_STATUS[o.status]?.label ?? o.status}</Badge>
          {o.status === 0 && (
            <Menu
              label="处理订单"
              items={[
                { label: '标记为已支付', icon: <CheckCircle2 size={15} />, onClick: () => actions.markPaid(o) },
                { label: '取消订单', icon: <XCircle size={15} />, danger: true, onClick: () => actions.cancel(o) },
              ]}
            />
          )}
        </div>
      ),
    },
    {
      key: 'commission',
      title: '佣金',
      sortKey: 'commission_balance',
      hideOnMobile: true,
      render: (o) =>
        o.commission_balance ? (
          <div className="row" style={{ gap: 6 }}>
            <div className="stack" style={{ gap: 2 }}>
              <span>{formatCents(o.commission_balance)}</span>
              <Badge tone={COMMISSION_STATUS[o.commission_status]?.tone}>{COMMISSION_STATUS[o.commission_status]?.label ?? o.commission_status}</Badge>
            </div>
            {o.commission_status === 0 && o.status === 3 && (
              <Menu
                label="处理佣金"
                items={[
                  { label: '确认发放', icon: <CheckCircle2 size={15} />, onClick: () => actions.setCommission(o, 1) },
                  { label: '标记无效', icon: <XCircle size={15} />, danger: true, onClick: () => actions.setCommission(o, 3) },
                ]}
              />
            )}
          </div>
        ) : (
          <span className="muted">-</span>
        ),
    },
    { key: 'created_at', title: '创建时间', sortKey: 'created_at', hideOnMobile: true, render: (o) => <span className="nowrap muted">{formatDate(o.created_at)}</span> },
  ];

  const pills: Array<{ label: string; clear: () => void }> = [];
  if (tradeParam) pills.push({ label: `订单号包含「${tradeParam}」`, clear: () => { setSearch(''); setParam({ trade_no: null }); } });
  if (userId) pills.push({ label: `用户：${emailOf(Number(userId)) ?? `#${userId}`}`, clear: () => setParam({ user_id: null }) });
  if (commission === 'pending') pills.push({ label: '待确认佣金', clear: () => setParam({ commission: null }) });
  if (commission === 'any') pills.push({ label: '仅含佣金的订单', clear: () => setParam({ commission: null }) });

  return (
    <>
      <PageHeader
        title="订单管理"
        description="待支付订单可标记为已支付（系统会自动开通）或取消；已完成订单的佣金需要在这里确认"
        actions={<Button variant="primary" icon={<Plus size={16} />} onClick={() => setShowAssign(true)}>分配订单</Button>}
      />
      <Card padded={false}>
        <div className="toolbar">
          <div className="search">
            <Search size={15} />
            <Input placeholder="搜索订单号" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="搜索订单号" />
          </div>
          <Select value={status} onChange={(e) => setParam({ status: e.target.value })} style={{ width: 120 }} aria-label="订单状态">
            <option value="">全部状态</option>
            {Object.entries(ORDER_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </Select>
          <Select value={type} onChange={(e) => setParam({ type: e.target.value })} style={{ width: 120 }} aria-label="订单类型">
            <option value="">全部类型</option>
            {Object.entries(ORDER_TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
          <Select value={period} onChange={(e) => setParam({ period: e.target.value })} style={{ width: 120 }} aria-label="周期">
            <option value="">全部周期</option>
            {PERIODS.map((p) => <option key={p.legacy} value={p.legacy}>{p.label}</option>)}
          </Select>
          <Select value={commission} onChange={(e) => setParam({ commission: e.target.value })} style={{ width: 140 }} aria-label="佣金">
            <option value="">佣金：不限</option>
            <option value="pending">待确认佣金</option>
            <option value="any">仅含佣金的订单</option>
          </Select>
        </div>
        {pills.length > 0 && (
          <div className="filter-bar">
            {pills.map((p, i) => (
              <span key={i} className="filter-pill">
                {p.label}
                <button aria-label="移除该条件" onClick={p.clear}><X size={12} /></button>
              </span>
            ))}
            <button className="chip-btn" onClick={() => { setSearch(''); setSp(new URLSearchParams(), { replace: true }); }}>清空筛选</button>
          </div>
        )}
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(o) => o.id}
          loading={loading}
          sort={sort}
          onSortChange={(s) => { setSort(s); setParam({ page: null }); }}
          onRowClick={(o) => setDetail(o.id)}
        />
        <Pagination page={page} pageSize={pageSize} total={data?.total ?? 0} onChange={(p, s) => { if (s !== pageSize) setPageSize(s); setParam({ page: p > 1 ? String(p) : null }); }} />
      </Card>
      {detail != null && <OrderDrawer id={detail} onClose={() => setDetail(null)} onChanged={reload} />}
      {showAssign && <AssignOrderModal onClose={() => setShowAssign(false)} onDone={(tradeNo) => { setShowAssign(false); setSearch(tradeNo); setParam({ trade_no: tradeNo, status: null, type: null, period: null, commission: null, user_id: null }); }} />}
    </>
  );
}
