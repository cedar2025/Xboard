import { useMemo, useState } from 'react';
import { BadgePercent, Copy, Pencil, Plus, Receipt, Search, Tags, Trash2, Users, Wallet, X } from 'lucide-react';
import { api, type Paged } from '../../lib/api';
import { useAsync, useDebounced, usePersistentState } from '../../lib/hooks';
import { usePlans } from '../../lib/catalog';
import { copyText, formatCents, formatDate } from '../../lib/format';
import { periodLabel, type Coupon, type Filter } from '../../lib/types';
import { DataTable, Pagination, type Column, type SortState } from '../../components/DataTable';
import { Badge, Button, Card, Empty, Input, Menu, PageHeader, Segmented, Select, Switch } from '../../components/ui';
import { useFeedback } from '../../components/feedback';
import { CouponForm } from './CouponForm';

function validity(c: Coupon): { label: string; tone: 'success' | 'warning' | 'neutral'; sub: string } {
  const now = Date.now() / 1000;
  if (now < c.started_at) return { label: '未开始', tone: 'warning', sub: `${Math.ceil((c.started_at - now) / 86400)} 天后开始` };
  if (now > c.ended_at) return { label: '已过期', tone: 'neutral', sub: `已过期 ${Math.floor((now - c.ended_at) / 86400)} 天` };
  return { label: '生效中', tone: 'success', sub: `剩余 ${Math.ceil((c.ended_at - now) / 86400)} 天` };
}


type StatsRange = '30' | '90' | '365';
interface CouponStatsData { orders: number; paid: number; discount: number; users: number; new_orders: number; income_share: number | null; discount_rate: number | null; top: Array<{ coupon_id: number; name: string; code: string | null; orders: number; paid: number; discount: number }> }

function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 顶部的优惠券效果汇总：用券订单带来的实收、让出去的折扣、用券人数和占总收入的比例 */
function CouponStats() {
  const [range, setRange] = useState<StatsRange>('30');
  const params = useMemo(() => {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - Number(range) + 1);
    return { start_date: ymd(start), end_date: ymd(end) };
  }, [range]);
  const { data } = useAsync((signal) => api.get<{ data: CouponStatsData }>('/coupon/stats', { params, signal }).then((r) => r.data), [params.start_date]);
  const s = data;
  return (
    <>
      <div className="coupon-stats-head">
        <span className="muted small">用券效果</span>
        <Segmented size="sm" value={range} onChange={setRange} options={[{ value: '30', label: '30 天' }, { value: '90', label: '90 天' }, { value: '365', label: '一年' }]} />
      </div>
      <div className="kpi-strip kpi-strip-4">
        <div className="kpi-mini"><span><Wallet size={14} />用券带来的实收</span><b>{s ? formatCents(s.paid) : '…'}</b><small className="kpi-mini-sub">{s ? (s.income_share == null ? '同期没有收入' : `占同期收入 ${s.income_share}%`) : ' '}</small></div>
        <div className="kpi-mini"><span><BadgePercent size={14} />让利（折扣成本）</span><b>{s ? formatCents(s.discount) : '…'}</b><small className="kpi-mini-sub">{s ? (s.discount_rate == null ? ' ' : `相当于原价的 ${s.discount_rate}%`) : ' '}</small></div>
        <div className="kpi-mini"><span><Receipt size={14} />用券订单</span><b>{s ? s.orders : '…'}</b><small className="kpi-mini-sub">{s ? `其中新购 ${s.new_orders} 单` : ' '}</small></div>
        <div className="kpi-mini"><span><Users size={14} />用券人数</span><b>{s ? s.users : '…'}</b><small className="kpi-mini-sub ellipsis">{s?.top[0] ? `最好用：${s.top[0].name}` : ' '}</small></div>
      </div>
    </>
  );
}

export default function CouponsPage() {
  const fb = useFeedback();
  const plans = usePlans();
  const [pageSize, setPageSize] = usePersistentState('XBOARD_NEXT_COUPONS_PAGESIZE', 20);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<SortState | null>(null);
  const [field, setField] = useState<'name' | 'code'>('name');
  const [search, setSearch] = useState('');
  const q = useDebounced(search);
  const [type, setType] = useState<'all' | '1' | '2'>('all');
  const [editing, setEditing] = useState<Coupon | 'new' | null>(null);

  const filter = useMemo(() => {
    const f: Filter[] = [];
    if (q.trim()) f.push({ id: field, value: q.trim() });
    if (type !== 'all') f.push({ id: 'type', value: [Number(type)] });
    return f;
  }, [q, field, type]);
  const body = { pageSize, current: page, filter, sort: sort ? [sort] : [] };
  const { data, loading, reload, setData } = useAsync((signal) => api.post<Paged<Coupon>>('/coupon/fetch', body, { signal }), [JSON.stringify(body)]);
  const rows = useMemo(() => data?.data ?? [], [data]);

  const toggleShow = async (c: Coupon, show: boolean) => {
    if (data) setData({ ...data, data: rows.map((x) => (x.id === c.id ? { ...x, show } : x)) });
    try {
      // 与旧后台一致：coupon/update 带上 show；该接口成功时不返回内容
      await api.post('/coupon/update', { id: c.id, show }, { allowEmpty: true });
      fb.success(show ? '已启用' : '已停用');
    } catch (e) {
      fb.error(e);
      reload();
    }
  };

  const drop = async (c: Coupon) => {
    const ok = await fb.confirm({ title: `删除优惠券「${c.name}」？`, description: `券码 ${c.code} 将立即失效，删除后无法恢复。`, confirmText: '删除', danger: true });
    if (!ok) return;
    try {
      await api.post('/coupon/drop', { id: c.id });
      fb.success('已删除');
      reload();
    } catch (e) {
      fb.error(e);
    }
  };

  const planName = (id: number | string) => plans.find((p) => p.id === Number(id))?.name ?? `#${id}`;

  const columns: Column<Coupon>[] = [
    {
      key: 'name',
      title: '优惠券',
      primary: true,
      render: (c) => (
        <div className="stack" style={{ gap: 3, minWidth: 0 }}>
          <span className="cell-main ellipsis" style={{ maxWidth: 240 }}>{c.name}</span>
          <span className="row" style={{ gap: 4 }}>
            <code className="code-chip">{c.code}</code>
            <button className="icon-btn icon-btn-xs" aria-label={`复制券码 ${c.code}`} onClick={async () => ((await copyText(c.code)) ? fb.success('券码已复制') : fb.error('复制失败'))}><Copy size={12} /></button>
          </span>
        </div>
      ),
    },
    {
      key: 'owner',
      title: '来源',
      render: (c) => (
        c.user_id ? (
          <div className="stack small" style={{ gap: 2, minWidth: 0 }}>
            <span className="ellipsis" style={{ maxWidth: 200 }} title={c.owner_email ?? ''}>{c.owner_email ?? `用户 #${c.user_id}`}</span>
            <span className="muted">用户邀请码 · 已用 {c.used_count ?? 0} 次</span>
          </div>
        ) : (
          <span className="muted small">管理员创建</span>
        )
      ),
    },
    {
      key: 'value',
      title: '优惠',
      sortKey: 'value',
      render: (c) => (
        <div className="stack" style={{ gap: 2 }}>
          <b className="num nowrap">{c.type === 1 ? `减 ${formatCents(c.value)}` : `减 ${c.value}%`}</b>
          <span className="cell-sub">{c.type === 1 ? '按金额' : `相当于 ${(100 - c.value) / 10} 折`}</span>
        </div>
      ),
    },
    {
      key: 'effect',
      title: '效果',
      render: (c) => {
        const e = c.effect;
        if (!e || !e.orders) return <span className="muted small">还没人用</span>;
        const rate = e.paid + e.discount ? Math.round((e.discount / (e.paid + e.discount)) * 100) : 0;
        return (
          <div className="stack" style={{ gap: 2 }} title={`${e.orders} 单（新购 ${e.new_orders}）· ${e.users} 人 · 实收 ${formatCents(e.paid)} · 让利 ${formatCents(e.discount)}`}>
            <span className="nowrap"><b className="num">{formatCents(e.paid)}</b><span className="cell-sub"> · {e.orders} 单</span></span>
            <span className="cell-sub nowrap">让利 {formatCents(e.discount)}（{rate}%）· {e.users} 人</span>
          </div>
        );
      },
    },
    {
      key: 'limit',
      title: '次数',
      hideOnMobile: true,
      render: (c) => (
        <div className="stack small" style={{ gap: 2 }}>
          <span>剩余 <b className="num">{c.limit_use ?? '不限'}</b></span>
          <span className="muted">每人 {c.limit_use_with_user ?? '不限'}</span>
        </div>
      ),
    },
    {
      key: 'scope',
      title: '适用范围',
      hideOnMobile: true,
      render: (c) => {
        const ps = c.limit_plan_ids ?? [];
        const pr = c.limit_period ?? [];
        if (!ps.length && !pr.length) return <span className="muted small">全部套餐和周期</span>;
        return (
          <div className="row wrap" style={{ gap: 4, maxWidth: 260 }}>
            {ps.slice(0, 3).map((id) => <span key={`p${id}`} className="plan-chip">{planName(id)}</span>)}
            {ps.length > 3 && <span className="muted small">等 {ps.length} 个套餐</span>}
            {pr.map((p) => <span key={p} className="tag-chip">{periodLabel(p)}</span>)}
          </div>
        );
      },
    },
    {
      key: 'ended_at',
      title: '有效期',
      sortKey: 'ended_at',
      render: (c) => {
        const v = validity(c);
        return (
          <div className="stack" style={{ gap: 3 }} title={`${formatDate(c.started_at)} 至 ${formatDate(c.ended_at)}`}>
            <span className="row" style={{ gap: 6 }}><Badge tone={v.tone} dot>{v.label}</Badge><span className="cell-sub">{v.sub}</span></span>
            <span className="cell-sub">{formatDate(c.started_at, false)} ~ {formatDate(c.ended_at, false)}</span>
          </div>
        );
      },
    },
    { key: 'show', title: '启用', render: (c) => <Switch checked={!!c.show} onChange={(v) => toggleShow(c, v)} label={<span className="sr-only">{c.name} 启用</span>} /> },
    {
      key: 'actions',
      title: '',
      sticky: true,
      render: (c) => (
        <Menu items={[
          { label: '编辑', icon: <Pencil size={15} />, onClick: () => setEditing(c) },
          { label: '复制券码', icon: <Copy size={15} />, onClick: async () => ((await copyText(c.code)) ? fb.success('券码已复制') : fb.error('复制失败')) },
          { divider: true, label: '' },
          { label: '删除', icon: <Trash2 size={15} />, danger: true, onClick: () => drop(c) },
        ]} />
      ),
    },
  ];

  const filtered = !!q.trim() || type !== 'all';

  return (
    <>
      <PageHeader
        title="优惠券"
        description="用户下单时输入券码抵扣，可以限制套餐、周期、有效期和使用次数。效果按已付款订单统计（含优惠到 0 元的单）。"
        actions={<Button variant="primary" icon={<Plus size={16} />} onClick={() => setEditing('new')}>添加优惠券</Button>}
      />
      <CouponStats />
      <Card padded={false}>
        <div className="toolbar">
          <Select value={field} onChange={(e) => { setField(e.target.value as 'name' | 'code'); setPage(1); }} aria-label="搜索字段" style={{ minWidth: 0, width: 96 }}>
            <option value="name">按名称</option>
            <option value="code">按券码</option>
          </Select>
          <div className="search">
            <Search size={15} />
            <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder={field === 'name' ? '搜索优惠券名称' : '搜索券码'} />
          </div>
          <Segmented size="sm" value={type} onChange={(v) => { setType(v); setPage(1); }} options={[{ value: 'all', label: '全部' }, { value: '1', label: '按金额' }, { value: '2', label: '按比例' }]} />
          {filtered && <Button variant="ghost" size="sm" icon={<X size={14} />} onClick={() => { setSearch(''); setType('all'); setPage(1); }}>清除筛选</Button>}
        </div>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(c) => c.id}
          loading={loading}
          sort={sort}
          onSortChange={(s) => { setSort(s); setPage(1); }}
          onRowClick={(c) => setEditing(c)}
          rowClassName={(c) => (c.show ? undefined : 'is-muted')}
          empty={<Empty title={filtered ? '没有匹配的优惠券' : '还没有优惠券'} icon={<Tags size={22} />} />}
        />
        <Pagination page={page} pageSize={pageSize} total={data?.total ?? 0} onChange={(p, s) => { setPage(p); setPageSize(s); }} />
      </Card>
      {editing && (
        <CouponForm coupon={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />
      )}
    </>
  );
}
