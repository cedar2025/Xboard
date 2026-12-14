import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Ban, CalendarPlus, Copy, Download, Gauge, Layers, ShieldCheck, Filter as FilterIcon, KeyRound, Mail, Pencil, Plus, Receipt, RotateCcw, Search, ShoppingCart, Trash2, UserRound, Users as UsersIcon, X, BarChart3 } from 'lucide-react';
import { api, downloadBlob, type Paged } from '../../lib/api';
import { useAsync, useDebounced, usePersistentState } from '../../lib/hooks';
import { usePlans } from '../../lib/catalog';
import type { User } from '../../lib/types';
import { copyText, formatDate, formatRelative, formatYuan } from '../../lib/format';
import { DataTable, Pagination, type Column, type SortState } from '../../components/DataTable';
import { Avatar, Badge, Button, Card, Input, Menu, PageHeader, Select } from '../../components/ui';
import { useFeedback } from '../../components/feedback';
import { ExpireCell, TrafficCell } from './cells';
import { AdvancedFilterModal } from './AdvancedFilterModal';
import { buildUserFilters, describeCondition, type AdvCondition, type QuickExpire, type QuickStatus } from './filters';
import { UserDrawer, type DrawerTab } from './UserDrawer';
import { GenerateUserModal } from './GenerateUserModal';
import { SendMailModal } from './SendMailModal';
import { BatchUpdateModal, type BatchAction } from './BatchUpdateModal';
import { AssignOrderModal } from '../orders/AssignOrderModal';

export type Scope = 'selected' | 'filtered' | 'all';

function isOnline(u: User): boolean {
  return !!u.t && Date.now() / 1000 - u.t < 600;
}

export default function UsersPage() {
  const fb = useFeedback();
  const navigate = useNavigate();
  const plans = usePlans();
  const [sp, setSp] = useSearchParams();
  const [pageSize, setPageSize] = usePersistentState('XBOARD_NEXT_USERS_PAGESIZE', 20);
  const [sort, setSort] = useState<SortState | null>(null);
  const [selected, setSelected] = useState<Set<string | number>>(new Set());
  const [drawer, setDrawer] = useState<{ id: number; tab: DrawerTab } | null>(null);
  const [showAdv, setShowAdv] = useState(false);
  const [showGen, setShowGen] = useState(false);
  const [mailScope, setMailScope] = useState<Scope | null>(null);
  const [batch, setBatch] = useState<{ action: BatchAction; scope: Scope } | null>(null);
  const [assignFor, setAssignFor] = useState<string | null>(null);

  // 筛选条件放在地址栏里，刷新或分享链接后保持
  const qInput = sp.get('q') ?? '';
  const [search, setSearch] = useState(qInput);
  const q = useDebounced(search);
  const status = (sp.get('status') ?? '') as QuickStatus;
  const plan = sp.get('plan') ?? '';
  const expire = (sp.get('expire') ?? '') as QuickExpire;
  const inviter = sp.get('inviter') ?? '';
  const adv = useMemo<AdvCondition[]>(() => {
    try {
      return JSON.parse(sp.get('adv') ?? '[]');
    } catch {
      return [];
    }
  }, [sp]);
  const page = Number(sp.get('page') ?? 1) || 1;

  const setParam = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === '') next.delete(k);
      else next.set(k, v);
    }
    if (!('page' in patch)) next.delete('page');
    setSp(next, { replace: true });
    setSelected(new Set());
  };

  // 输入框防抖后同步到地址栏
  useEffect(() => {
    if (q !== (sp.get('q') ?? '')) setParam({ q });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const filters = useMemo(() => buildUserFilters({ q: qInput, status, plan, expire, inviter, adv }), [qInput, status, plan, expire, inviter, adv]);
  const body = { pageSize, current: page, filter: filters, sort: sort ? [sort] : [] };
  const { data, loading, reload } = useAsync(
    (signal) => api.post<Paged<User>>('/user/fetch', body, { signal }),
    [JSON.stringify(body)],
  );
  const rows = data?.data ?? [];
  const total = data?.total ?? 0;
  const hasFilter = filters.length > 0;
  const planName = (id: string) => plans.find((p) => String(p.id) === id)?.name ?? `#${id}`;

  // ---------- 行操作 ----------
  const resetSecret = async (u: User) => {
    const ok = await fb.confirm({ title: '重置 UUID 和订阅地址？', description: `${u.email} 的旧订阅链接会立即失效，用户需要重新导入订阅。`, confirmText: '重置', danger: true });
    if (!ok) return;
    try {
      await api.post('/user/resetSecret', { id: u.id });
      fb.success('已重置，新的订阅地址已生效');
      reload();
    } catch (e) {
      fb.error(e);
    }
  };
  const destroy = async (u: User) => {
    const ok = await fb.confirm({
      title: '删除用户',
      description: <>将永久删除 <b>{u.email}</b> 及其订单、邀请码、流量记录、工单等全部数据，无法恢复。</>,
      confirmText: '永久删除',
      danger: true,
      typeToConfirm: u.email,
    });
    if (!ok) return;
    try {
      await api.post('/user/destroy', { id: u.id });
      fb.success('用户已删除');
      reload();
    } catch (e) {
      fb.error(e);
    }
  };
  const copySub = async (u: User) => {
    if (await copyText(u.subscribe_url)) fb.success('订阅地址已复制');
    else fb.error('复制失败，请在详情里手动复制');
  };

  // ---------- 批量操作 ----------
  const selectedIds = [...selected].map(Number);
  const scopeText = (s: Scope) => (s === 'selected' ? `选中的 ${selectedIds.length} 个用户` : s === 'filtered' ? `符合当前筛选的 ${total} 个用户` : '全部用户');
  const scopeBody = (s: Scope) => (s === 'selected' ? { scope: s, user_ids: selectedIds } : s === 'filtered' ? { scope: s, filter: filters } : { scope: s });

  const exportCsv = async (s: Scope) => {
    try {
      const blob = await api.post<Blob>('/user/dumpCSV', scopeBody(s), { blob: true });
      downloadBlob(blob, `users_${Date.now()}.csv`);
      fb.success('导出完成');
    } catch (e) {
      fb.error(e);
    }
  };
  const banMany = async (s: Scope) => {
    const ok = await fb.confirm({
      title: '批量封禁',
      description: <>将封禁<b>{scopeText(s)}</b>，并让他们的登录全部失效。需要恢复时可用批量操作里的「解除封禁」。</>,
      confirmText: '确认封禁',
      danger: true,
      typeToConfirm: s === 'all' ? '封禁全部' : undefined,
    });
    if (!ok) return;
    try {
      await api.post('/user/ban', scopeBody(s));
      fb.success('批量封禁成功');
      setSelected(new Set());
      reload();
    } catch (e) {
      fb.error(e);
    }
  };

  const bulkItems = (s: Scope) => [
    { label: `发送邮件`, icon: <Mail size={15} />, onClick: () => setMailScope(s) },
    { label: `导出 CSV`, icon: <Download size={15} />, onClick: () => exportCsv(s) },
    { divider: true, label: '' },
    { label: `延长到期`, icon: <CalendarPlus size={15} />, onClick: () => setBatch({ action: 'extend', scope: s }) },
    { label: `增加流量`, icon: <Gauge size={15} />, onClick: () => setBatch({ action: 'add_traffic', scope: s }) },
    { label: `更换套餐`, icon: <Layers size={15} />, onClick: () => setBatch({ action: 'set_plan', scope: s }) },
    { label: `解除封禁`, icon: <ShieldCheck size={15} />, onClick: () => setBatch({ action: 'unban', scope: s }) },
    { divider: true, label: '' },
    { label: `封禁`, icon: <Ban size={15} />, danger: true, onClick: () => banMany(s) },
  ];

  const columns: Column<User>[] = [
    {
      key: 'user',
      title: '用户',
      primary: true,
      sortKey: 'id',
      render: (u) => (
        <div className="cell-user">
          <span title={isOnline(u) ? '在线' : '离线'}><Avatar text={u.email} size={36} online={isOnline(u)} /></span>
        <div className="stack" style={{ gap: 2, minWidth: 0 }}>
          <div className="row" style={{ gap: 6 }}>
            <span className="cell-main ellipsis" style={{ maxWidth: 240 }} title={u.email}>{u.email}</span>
            {!!u.banned && <Badge tone="danger">封禁</Badge>}
            {!!u.is_admin && <Badge tone="accent">管理员</Badge>}
            {!!u.is_staff && <Badge tone="info">员工</Badge>}
          </div>
          <span className="cell-sub">
            #{u.id}
            {u.remarks ? <> · <span title={u.remarks}>{u.remarks.length > 16 ? `${u.remarks.slice(0, 16)}…` : u.remarks}</span></> : null}
          </span>
        </div>
        </div>
      ),
    },
    {
      key: 'plan',
      title: '订阅',
      render: (u) => (
        <div className="stack" style={{ gap: 2 }}>
          <span>{u.plan?.name ? <span className="plan-chip">{u.plan.name}</span> : <span className="plan-chip is-empty">无订阅</span>}</span>
          {u.group?.name && <span className="cell-sub" style={{ paddingLeft: 2 }}>{u.group.name}</span>}
        </div>
      ),
    },
    { key: 'traffic', title: '流量', sortKey: 'total_used', render: (u) => <TrafficCell u={u} /> },
    { key: 'expired_at', title: '到期', sortKey: 'expired_at', render: (u) => <ExpireCell ts={u.expired_at} /> },
    {
      key: 'online',
      title: '在线设备',
      sortKey: 'online_count',
      hideOnMobile: true,
      render: (u) => (
        <div className="stack" style={{ gap: 2 }}>
          <span>{u.online_count ?? 0} / {u.device_limit ?? '∞'}</span>
          <span className="cell-sub">{u.t ? formatRelative(u.t) : '从未在线'}</span>
        </div>
      ),
    },
    {
      key: 'money',
      title: '余额 / 佣金',
      sortKey: 'balance',
      hideOnMobile: true,
      render: (u) => (
        <div className="stack" style={{ gap: 2 }}>
          <span>{formatYuan(u.balance)}</span>
          <span className="cell-sub">佣金 {formatYuan(u.commission_balance)}</span>
        </div>
      ),
    },
    { key: 'created_at', title: '注册时间', sortKey: 'created_at', hideOnMobile: true, render: (u) => <span className="nowrap muted">{formatDate(u.created_at, false)}</span> },
    {
      key: 'actions',
      title: '',
      sticky: true,
      width: 48,
      render: (u) => (
        <Menu
          items={[
            { label: '编辑', icon: <Pencil size={15} />, onClick: () => setDrawer({ id: u.id, tab: 'edit' }) },
            { label: '查看详情', icon: <UserRound size={15} />, onClick: () => setDrawer({ id: u.id, tab: 'overview' }) },
            { label: '分配订单', icon: <ShoppingCart size={15} />, onClick: () => setAssignFor(u.email) },
            { label: '复制订阅地址', icon: <Copy size={15} />, onClick: () => copySub(u) },
            { divider: true, label: '' },
            { label: 'TA 的订单', icon: <Receipt size={15} />, onClick: () => navigate(`/orders?user_id=${u.id}`) },
            { label: 'TA 邀请的用户', icon: <UsersIcon size={15} />, onClick: () => setParam({ inviter: String(u.id), q: null, status: null, plan: null, expire: null, adv: null }) },
            { label: 'TA 的流量记录', icon: <BarChart3 size={15} />, onClick: () => setDrawer({ id: u.id, tab: 'traffic' }) },
            { divider: true, label: '' },
            { label: '重置流量', icon: <RotateCcw size={15} />, onClick: () => setDrawer({ id: u.id, tab: 'reset' }) },
            { label: '重置 UUID 及订阅地址', icon: <KeyRound size={15} />, onClick: () => resetSecret(u) },
            { label: '删除用户', icon: <Trash2 size={15} />, danger: true, onClick: () => destroy(u) },
          ]}
        />
      ),
    },
  ];

  const pills: Array<{ label: string; clear: () => void }> = [];
  if (qInput) pills.push({ label: `邮箱包含「${qInput}」`, clear: () => { setSearch(''); setParam({ q: null }); } });
  if (status) pills.push({ label: status === 'banned' ? '状态：封禁' : '状态：正常', clear: () => setParam({ status: null }) });
  if (plan) pills.push({ label: `订阅：${plan === 'none' ? '无订阅' : planName(plan)}`, clear: () => setParam({ plan: null }) });
  if (expire) pills.push({ label: { expired: '已过期', soon: '7 天内到期', permanent: '长期有效' }[expire], clear: () => setParam({ expire: null }) });
  if (inviter) pills.push({ label: `邀请人 ID：${inviter}`, clear: () => setParam({ inviter: null }) });
  adv.forEach((c, i) => pills.push({ label: describeCondition(c, planName), clear: () => setParam({ adv: adv.length > 1 ? JSON.stringify(adv.filter((_, j) => j !== i)) : null }) }));

  return (
    <>
      <PageHeader
        title="用户管理"
        description="点击一行查看用户详情；筛选条件会保存在地址栏，可直接收藏或分享"
        actions={
          <>
            <Menu
              trigger={<span className="btn btn-secondary">批量操作</span>}
              items={[
                ...(selectedIds.length ? bulkItems('selected').map((x) => ({ ...x, label: x.label ? `${x.label}：已选 ${selectedIds.length} 个` : '' })) : []),
                ...(hasFilter ? bulkItems('filtered').map((x) => ({ ...x, label: x.label ? `${x.label}：筛选结果 ${total} 个` : '' })) : []),
                ...(!selectedIds.length && !hasFilter ? bulkItems('all').map((x) => ({ ...x, label: x.label ? `${x.label}：全部用户` : '' })) : []),
              ]}
            />
            <Button variant="primary" icon={<Plus size={16} />} onClick={() => setShowGen(true)}>
              创建用户
            </Button>
          </>
        }
      />
      <Card padded={false}>
        <div className="toolbar">
          <div className="search">
            <Search size={15} />
            <Input placeholder="搜索邮箱" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="搜索邮箱" />
          </div>
          <Select value={status} onChange={(e) => setParam({ status: e.target.value })} style={{ width: 120 }} aria-label="账号状态">
            <option value="">全部状态</option>
            <option value="normal">正常</option>
            <option value="banned">封禁</option>
          </Select>
          <Select value={plan} onChange={(e) => setParam({ plan: e.target.value })} style={{ width: 150 }} aria-label="订阅">
            <option value="">全部订阅</option>
            <option value="none">无订阅</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </Select>
          <Select value={expire} onChange={(e) => setParam({ expire: e.target.value })} style={{ width: 140 }} aria-label="到期">
            <option value="">全部到期状态</option>
            <option value="soon">7 天内到期</option>
            <option value="expired">已过期</option>
            <option value="permanent">长期有效</option>
          </Select>
          <Button icon={<FilterIcon size={15} />} onClick={() => setShowAdv(true)}>
            高级筛选{adv.length ? `（${adv.length}）` : ''}
          </Button>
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
        {selectedIds.length > 0 && (
          <div className="bulk-bar">
            已选 {selectedIds.length} 个用户
            <Button size="sm" variant="ghost" icon={<Mail size={14} />} onClick={() => setMailScope('selected')}>发邮件</Button>
            <Button size="sm" variant="ghost" icon={<Download size={14} />} onClick={() => exportCsv('selected')}>导出</Button>
            <Button size="sm" variant="danger-ghost" icon={<Ban size={14} />} onClick={() => banMany('selected')}>封禁</Button>
            <span className="grow" />
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>取消选择</Button>
          </div>
        )}
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(u) => u.id}
          loading={loading}
          sort={sort}
          onSortChange={(s) => { setSort(s); setParam({ page: null }); }}
          selectable
          selected={selected}
          onSelectedChange={setSelected}
          onRowClick={(u) => setDrawer({ id: u.id, tab: 'overview' })}
          rowClassName={(u) => (u.banned ? 'is-muted' : undefined)}
        />
        <Pagination
          page={page}
          pageSize={pageSize}
          total={total}
          onChange={(p, s) => {
            if (s !== pageSize) setPageSize(s);
            setParam({ page: p > 1 ? String(p) : null });
          }}
        />
      </Card>

      {drawer && (
        <UserDrawer
          userId={drawer.id}
          initialTab={drawer.tab}
          onClose={() => setDrawer(null)}
          onChanged={reload}
          onDeleted={() => { setDrawer(null); reload(); }}
          onAssignOrder={(email) => setAssignFor(email)}
          onShowInvites={(id) => { setDrawer(null); setParam({ inviter: String(id), q: null, status: null, plan: null, expire: null, adv: null }); setSearch(''); }}
        />
      )}
      {showAdv && <AdvancedFilterModal initial={adv} plans={plans} onClose={() => setShowAdv(false)} onApply={(c) => { setShowAdv(false); setParam({ adv: c.length ? JSON.stringify(c) : null }); }} />}
      {showGen && <GenerateUserModal plans={plans} onClose={() => setShowGen(false)} onDone={() => { setShowGen(false); reload(); }} />}
      {batch && <BatchUpdateModal action={batch.action} scopeText={scopeText(batch.scope)} body={scopeBody(batch.scope)} plans={plans} onClose={() => setBatch(null)} onDone={() => { setBatch(null); setSelected(new Set()); reload(); }} />}
      {mailScope && <SendMailModal scopeText={scopeText(mailScope)} body={scopeBody(mailScope)} onClose={() => setMailScope(null)} />}
      {assignFor !== null && <AssignOrderModal email={assignFor} onClose={() => setAssignFor(null)} onDone={() => setAssignFor(null)} />}
    </>
  );
}
