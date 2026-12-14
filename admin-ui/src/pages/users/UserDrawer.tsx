import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, KeyRound, Receipt, RotateCcw, ShoppingCart, Trash2, Users as UsersIcon } from 'lucide-react';
import { Drawer, useFeedback } from '../../components/feedback';
import { Badge, Button, Empty, Field, KV, Spinner, Tabs, Textarea } from '../../components/ui';
import { DataTable, Pagination } from '../../components/DataTable';
import { api, type Paged } from '../../lib/api';
import { useAsync } from '../../lib/hooks';
import { copyText, formatBytes, formatCents, formatDate, formatRelative, formatYuan } from '../../lib/format';
import { ORDER_STATUS, ORDER_TYPE, periodLabel, type Order, type User } from '../../lib/types';
import { ExpireCell, TrafficCell } from './cells';
import { UserEditForm } from './UserEditForm';
import { UserTimeline } from './UserTimeline';

export type DrawerTab = 'overview' | 'edit' | 'orders' | 'timeline' | 'traffic' | 'reset';

const COMMISSION_TYPE: Record<number, string> = { 0: '跟随系统设置', 1: '循环返利', 2: '首次返利' };

interface Props {
  userId: number;
  initialTab: DrawerTab;
  onClose: () => void;
  onChanged: () => void;
  onDeleted: () => void;
  onAssignOrder: (email: string) => void;
  onShowInvites: (id: number) => void;
}

/** 用 user/fetch 按 ID 取一条，返回结构与列表一致（余额已换算成元，带套餐、权限组、邀请人） */
export function fetchUser(id: number, signal?: AbortSignal): Promise<User | null> {
  return api
    .post<Paged<User>>('/user/fetch', { pageSize: 1, current: 1, filter: [{ id: 'id', value: `eq:${id}` }], sort: [] }, { signal })
    .then((r) => r.data[0] ?? null);
}

export function UserDrawer({ userId, initialTab, onClose, onChanged, onDeleted, onAssignOrder, onShowInvites }: Props) {
  const fb = useFeedback();
  const [tab, setTab] = useState<DrawerTab>(initialTab);
  const { data: user, loading, reload } = useAsync((signal) => fetchUser(userId, signal), [userId]);

  const changed = () => {
    reload();
    onChanged();
  };

  const resetSecret = async () => {
    if (!user) return;
    const ok = await fb.confirm({ title: '重置 UUID 和订阅地址？', description: '旧订阅链接会立即失效，用户需要重新导入订阅。', confirmText: '重置', danger: true });
    if (!ok) return;
    try {
      await api.post('/user/resetSecret', { id: user.id });
      fb.success('已重置');
      changed();
    } catch (e) {
      fb.error(e);
    }
  };

  const destroy = async () => {
    if (!user) return;
    const ok = await fb.confirm({
      title: '删除用户',
      description: <>将永久删除 <b>{user.email}</b> 及其订单、邀请码、流量记录、工单等全部数据，无法恢复。</>,
      confirmText: '永久删除',
      danger: true,
      typeToConfirm: user.email,
    });
    if (!ok) return;
    try {
      await api.post('/user/destroy', { id: user.id });
      fb.success('用户已删除');
      onDeleted();
    } catch (e) {
      fb.error(e);
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      width={720}
      title={user?.email ?? '用户详情'}
      subtitle={
        user && (
          <span className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            #{user.id}
            {user.banned ? <Badge tone="danger">封禁</Badge> : <Badge tone="success">正常</Badge>}
            {!!user.is_admin && <Badge tone="accent">管理员</Badge>}
            {!!user.is_staff && <Badge tone="info">员工</Badge>}
          </span>
        )
      }
    >
      {!user ? (
        loading ? <Spinner /> : <Empty title="用户不存在或已被删除" />
      ) : (
        <>
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { value: 'overview', label: '概览' },
              { value: 'edit', label: '编辑资料' },
              { value: 'orders', label: '订单' },
              { value: 'timeline', label: '时间线' },
              { value: 'traffic', label: '流量记录' },
              { value: 'reset', label: '流量重置' },
            ]}
          />
          {tab === 'overview' && (
            <Overview
              user={user}
              actions={
                <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
                  <Button size="sm" icon={<ShoppingCart size={14} />} onClick={() => onAssignOrder(user.email)}>分配订单</Button>
                  <Button size="sm" icon={<UsersIcon size={14} />} onClick={() => onShowInvites(user.id)}>TA 邀请的用户</Button>
                  <Button size="sm" icon={<KeyRound size={14} />} onClick={resetSecret}>重置 UUID 及订阅地址</Button>
                  <Button size="sm" variant="danger-ghost" icon={<Trash2 size={14} />} onClick={destroy}>删除用户</Button>
                </div>
              }
            />
          )}
          {tab === 'edit' && <UserEditForm user={user} onSaved={() => { changed(); setTab('overview'); }} onCancel={() => setTab('overview')} />}
          {tab === 'orders' && <UserOrders userId={user.id} />}
          {tab === 'timeline' && <UserTimeline userId={user.id} />}
          {tab === 'traffic' && <UserTraffic userId={user.id} />}
          {tab === 'reset' && <TrafficReset user={user} onDone={changed} />}
        </>
      )}
    </Drawer>
  );
}

function Overview({ user, actions }: { user: User; actions: React.ReactNode }) {
  const fb = useFeedback();
  const copy = async (text: string, label: string) => ((await copyText(text)) ? fb.success(`${label}已复制`) : fb.error('复制失败'));
  return (
    <>
      <div className="section-title">订阅地址</div>
      <div className="copy-line">
        <span className="mono" title={user.subscribe_url}>{user.subscribe_url}</span>
        <Button size="sm" variant="ghost" icon={<Copy size={14} />} onClick={() => copy(user.subscribe_url, '订阅地址')}>复制</Button>
      </div>
      <div style={{ marginTop: 12 }}>{actions}</div>

      <div className="section-title" style={{ marginTop: 20 }}>订阅与流量</div>
      <KV
        items={[
          ['订阅套餐', user.plan?.name ?? '无订阅'],
          ['权限组', user.group?.name ?? '-'],
          ['到期时间', <ExpireCell ts={user.expired_at} />],
          ['流量使用', <TrafficCell u={user} />],
          ['上行 / 下行', `${formatBytes(user.u)} / ${formatBytes(user.d)}`],
          ['设备限制', user.device_limit ? `${user.device_limit} 台` : '不限'],
          ['限速', user.speed_limit ? `${user.speed_limit} Mbps` : '不限'],
          ['在线设备', `${user.online_count ?? 0} 台 · ${user.t ? `最后在线 ${formatRelative(user.t)}` : '从未在线'}`],
          ['上次流量重置', formatDate(user.last_reset_at)],
          ['下次流量重置', formatDate(user.next_reset_at)],
        ]}
      />
      <div className="section-title">账户与财务</div>
      <KV
        items={[
          ['余额', formatYuan(user.balance)],
          ['佣金余额', formatYuan(user.commission_balance)],
          ['佣金类型', COMMISSION_TYPE[user.commission_type] ?? user.commission_type],
          ['返利比例', user.commission_rate != null ? `${user.commission_rate}%` : '跟随系统'],
          ['专享折扣', user.discount != null ? `${user.discount}%` : '无'],
          ['邀请人', user.invite_user ? `${user.invite_user.email}（#${user.invite_user.id}）` : '无'],
          ['注册时间', formatDate(user.created_at)],
          ['最后登录', user.last_login_at ? `${formatDate(user.last_login_at)}${user.last_login_ip ? ` · ${user.last_login_ip}` : ''}` : '从未'],
          ['UUID', <span className="mono">{user.uuid}</span>],
          ['Token', <span className="mono">{user.token}</span>],
          user.telegram_id ? ['Telegram ID', String(user.telegram_id)] : null,
          ['备注', user.remarks || '-'],
        ]}
      />
    </>
  );
}

function UserOrders({ userId }: { userId: number }) {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const { data, loading } = useAsync(
    (signal) => api.post<Paged<Order>>('/order/fetch', { pageSize: 10, current: page, filter: [{ id: 'user_id', value: `eq:${userId}` }], sort: [] }, { signal }),
    [userId, page],
  );
  return (
    <>
      <DataTable
        rows={data?.data ?? []}
        rowKey={(o) => o.id}
        loading={loading}
        empty={<Empty title="该用户还没有订单" />}
        columns={[
          { key: 'trade_no', title: '订单号', render: (o) => <span className="mono">{o.trade_no.slice(0, 10)}…</span> },
          { key: 'plan', title: '套餐', render: (o) => <>{o.plan?.name ?? '-'}<div className="cell-sub">{ORDER_TYPE[o.type]} · {periodLabel(o.period)}</div></> },
          { key: 'amount', title: '金额', render: (o) => formatCents(o.total_amount) },
          { key: 'status', title: '状态', render: (o) => <Badge tone={ORDER_STATUS[o.status]?.tone}>{ORDER_STATUS[o.status]?.label ?? o.status}</Badge> },
          { key: 'created_at', title: '时间', render: (o) => <span className="muted nowrap">{formatDate(o.created_at)}</span> },
        ]}
        onRowClick={(o) => navigate(`/orders?user_id=${userId}&trade_no=${o.trade_no}`)}
      />
      {(data?.total ?? 0) > 10 && <Pagination page={page} pageSize={10} total={data!.total} onChange={(p) => setPage(p)} pageSizes={[10]} />}
      <div style={{ marginTop: 12 }}>
        <Button size="sm" icon={<Receipt size={14} />} onClick={() => navigate(`/orders?user_id=${userId}`)}>在订单管理中查看全部</Button>
      </div>
    </>
  );
}

interface StatRow { id: number; record_at: number; u: number; d: number; server_rate: number | string }

function UserTraffic({ userId }: { userId: number }) {
  const [page, setPage] = useState(1);
  const { data, loading } = useAsync(
    (signal) => api.post<Paged<StatRow>>('/stat/getStatUser', { user_id: userId, pageSize: 20, page }, { signal }),
    [userId, page],
  );
  return (
    <>
      <DataTable
        rows={data?.data ?? []}
        rowKey={(r) => r.id}
        loading={loading}
        empty={<Empty title="暂无流量记录" />}
        columns={[
          { key: 'date', title: '日期', render: (r) => formatDate(r.record_at, false) },
          { key: 'u', title: '上行', align: 'right', render: (r) => formatBytes(r.u) },
          { key: 'd', title: '下行', align: 'right', render: (r) => formatBytes(r.d) },
          { key: 'rate', title: '倍率', align: 'right', render: (r) => `${r.server_rate}×` },
          { key: 'total', title: '计费流量', align: 'right', render: (r) => <b>{formatBytes((Number(r.u) + Number(r.d)) * Number(r.server_rate || 1))}</b> },
        ]}
      />
      {(data?.total ?? 0) > 20 && <Pagination page={page} pageSize={20} total={data!.total} onChange={(p) => setPage(p)} pageSizes={[20]} />}
    </>
  );
}

interface ResetHistory {
  user: { reset_count: number; last_reset_at: number | null; next_reset_at: number | null };
  history: Array<{ id: number; reset_type_name: string; reset_time: string | number; old_traffic: { formatted: string }; trigger_source_name: string; metadata?: { reason?: string } | null }>;
}

function TrafficReset({ user, onDone }: { user: User; onDone: () => void }) {
  const fb = useFeedback();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const { data, loading, reload } = useAsync(
    (signal) => api.get<{ data: ResetHistory }>(`/traffic-reset/user/${user.id}/history`, { params: { limit: 10 }, signal }),
    [user.id],
  );
  const h = data?.data;

  const reset = async () => {
    const ok = await fb.confirm({
      title: '重置流量？',
      description: <>将把 <b>{user.email}</b> 已用的 {formatBytes(user.u + user.d)} 清零。此操作不可撤销，会记录到流量重置日志。</>,
      confirmText: '确认重置',
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await api.post('/traffic-reset/reset-user', { user_id: user.id, reason: reason.trim() || undefined });
      fb.success('流量已重置');
      setReason('');
      reload();
      onDone();
    } catch (e) {
      fb.error(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <KV
        items={[
          ['当前已用', formatBytes(user.u + user.d)],
          ['累计重置次数', h ? String(h.user.reset_count ?? 0) : '-'],
          ['上次重置', h ? formatDate(h.user.last_reset_at) : '-'],
          ['下次自动重置', h ? (h.user.next_reset_at ? formatDate(h.user.next_reset_at) : '无定时重置') : '-'],
        ]}
      />
      <div style={{ marginTop: 14 }} className="stack">
        <Field label="重置原因" hint="选填，会记录在日志里">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} style={{ minHeight: 60 }} maxLength={255} />
        </Field>
        <div style={{ marginTop: 10 }}>
          <Button variant="danger" icon={<RotateCcw size={15} />} loading={busy} onClick={reset}>立即重置流量</Button>
        </div>
      </div>
      <div className="section-title" style={{ marginTop: 22 }}>最近 10 次重置</div>
      {loading && !h ? <Spinner /> : !h?.history.length ? <Empty title="还没有重置记录" /> : (
        <DataTable
          rows={h.history}
          rowKey={(r) => r.id}
          columns={[
            { key: 'time', title: '时间', render: (r) => (typeof r.reset_time === 'number' ? formatDate(r.reset_time) : String(r.reset_time ?? '-')) },
            { key: 'type', title: '类型', render: (r) => r.reset_type_name },
            { key: 'src', title: '触发', render: (r) => r.trigger_source_name },
            { key: 'old', title: '清除流量', align: 'right', render: (r) => r.old_traffic?.formatted ?? '-' },
            { key: 'reason', title: '原因', render: (r) => r.metadata?.reason ?? <span className="muted">-</span> },
          ]}
        />
      )}
    </>
  );
}
