import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Ban, CheckCircle2, Copy, Download, Gift, KeyRound, Pencil, Plus, Ticket, Trash2, X } from 'lucide-react';
import { api, downloadBlob } from '../../../lib/api';
import { useAsync, usePersistentState } from '../../../lib/hooks';
import { usePlans } from '../../../lib/catalog';
import { copyText, formatBytes, formatCents, formatDate } from '../../../lib/format';
import { GIFT_CARD_TYPES, GIFT_CODE_STATUS, type GiftCardCode, type GiftCardRewards, type GiftCardTemplate, type GiftCardUsage } from '../../../lib/types';
import { DataTable, Pagination, type Column } from '../../../components/DataTable';
import { Badge, Button, Card, Empty, Input, Menu, PageHeader, Select, Spinner, Switch, Tabs } from '../../../components/ui';
import { useFeedback } from '../../../components/feedback';
import { LineChart } from '../../../components/LineChart';
import { TemplateForm } from './TemplateForm';
import { GenerateModal } from './GenerateModal';

type Tab = 'templates' | 'codes' | 'usages' | 'stats';
/** 批次号形如 batch_6b1cabb538007，列表里只显示后半段 */
const shortBatch = (b: string) => b.replace(/^batch_/, '').slice(-8);

interface LaravelPage<T> { data: T[]; total: number; current_page: number; last_page: number }

/** 奖励内容的简短描述 */
export function rewardParts(r: unknown, planName: (id: number) => string): string[] {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return [];
  const x = r as GiftCardRewards;
  const out: string[] = [];
  if (x.balance) out.push(`余额 ${formatCents(Number(x.balance))}`);
  if (x.transfer_enable) out.push(`流量 ${formatBytes(Number(x.transfer_enable))}`);
  if (x.expire_days) out.push(`有效期 +${x.expire_days} 天`);
  if (x.device_limit) out.push(`设备 +${x.device_limit}`);
  if (x.reset_package) out.push('重置流量');
  if (x.plan_id) out.push(`套餐 ${planName(Number(x.plan_id))}${x.plan_validity_days ? ` ${x.plan_validity_days} 天` : ''}`);
  if (Array.isArray(x.random_rewards) && x.random_rewards.length) out.push(`随机池 ${x.random_rewards.length} 项`);
  return out;
}

function TemplatesTab({ templates, loading, reload, onGenerate }: { templates: GiftCardTemplate[]; loading: boolean; reload: () => void; onGenerate: (id: number) => void }) {
  const fb = useFeedback();
  const plans = usePlans();
  const [editing, setEditing] = useState<GiftCardTemplate | 'new' | null>(null);
  const planName = (id: number) => plans.find((p) => p.id === id)?.name ?? `#${id}`;

  const toggle = async (t: GiftCardTemplate, status: boolean) => {
    try {
      await api.post('/gift-card/update-template', { id: t.id, status });
      fb.success(status ? '已启用' : '已停用');
    } catch (e) {
      fb.error(e);
    }
    reload();
  };
  const drop = async (t: GiftCardTemplate) => {
    const ok = await fb.confirm({ title: `删除模板「${t.name}」？`, description: '已经生成过兑换码的模板不能删除。', confirmText: '删除', danger: true });
    if (!ok) return;
    try {
      await api.post('/gift-card/delete-template', { id: t.id });
      fb.success('已删除');
      reload();
    } catch (e) {
      fb.error(e);
    }
  };

  const columns: Column<GiftCardTemplate>[] = [
    {
      key: 'name',
      title: '模板',
      primary: true,
      render: (t) => (
        <div className="cell-user">
          <span className="gift-swatch" style={{ background: t.theme_color || undefined }}><Gift size={16} /></span>
          <div className="stack" style={{ gap: 2, minWidth: 0 }}>
            <span className="cell-main ellipsis" style={{ maxWidth: 240 }}>{t.name}</span>
            <span className="cell-sub ellipsis" style={{ maxWidth: 240 }}>{t.description || `#${t.id}`}</span>
          </div>
        </div>
      ),
    },
    { key: 'type', title: '类型', render: (t) => <Badge tone={GIFT_CARD_TYPES[t.type]?.tone ?? 'neutral'}>{GIFT_CARD_TYPES[t.type]?.label ?? `类型 ${t.type}`}</Badge> },
    {
      key: 'rewards',
      title: '奖励',
      render: (t) => {
        const parts = rewardParts(t.rewards, planName);
        return parts.length ? <div className="row wrap" style={{ gap: 4, maxWidth: 320 }}>{parts.map((p) => <span key={p} className="tag-chip">{p}</span>)}</div> : <span className="muted small">无奖励</span>;
      },
    },
    { key: 'sort', title: '排序', align: 'right', hideOnMobile: true, render: (t) => <span className="num">{t.sort}</span> },
    { key: 'status', title: '启用', render: (t) => <Switch checked={!!t.status} onChange={(v) => toggle(t, v)} label={<span className="sr-only">{t.name} 启用</span>} /> },
    {
      key: 'actions',
      title: '',
      sticky: true,
      render: (t) => (
        <Menu items={[
          { label: '生成兑换码', icon: <KeyRound size={15} />, onClick: () => onGenerate(t.id), disabled: !t.status },
          { label: '编辑', icon: <Pencil size={15} />, onClick: () => setEditing(t) },
          { divider: true, label: '' },
          { label: '删除', icon: <Trash2 size={15} />, danger: true, onClick: () => drop(t) },
        ]} />
      ),
    },
  ];

  return (
    <>
      <div className="toolbar">
        <span className="muted small">共 {templates.length} 个模板</span>
        <span className="toolbar-spacer" />
        <Button variant="primary" size="sm" icon={<Plus size={15} />} onClick={() => setEditing('new')}>添加模板</Button>
      </div>
      <DataTable
        columns={columns}
        rows={templates}
        rowKey={(t) => t.id}
        loading={loading}
        onRowClick={(t) => setEditing(t)}
        rowClassName={(t) => (t.status ? undefined : 'is-muted')}
        empty={<Empty title="还没有礼品卡模板" description="先建一个模板，再用它批量生成兑换码" icon={<Gift size={22} />} action={<Button variant="primary" icon={<Plus size={16} />} onClick={() => setEditing('new')}>添加模板</Button>} />}
      />
      {editing && <TemplateForm template={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </>
  );
}

function CodesTab({ templates, batch, setBatch, onGenerate, tick }: { templates: GiftCardTemplate[]; batch: string; setBatch: (b: string) => void; onGenerate: () => void; tick: number }) {
  const fb = useFeedback();
  const [pageSize, setPageSize] = usePersistentState('XBOARD_NEXT_GIFTCODES_PAGESIZE', 20);
  const [page, setPage] = useState(1);
  const [tid, setTid] = useState('');
  const [status, setStatus] = useState('');
  const body = { page, per_page: pageSize, ...(tid ? { template_id: Number(tid) } : {}), ...(status !== '' ? { status: Number(status) } : {}), ...(batch ? { batch_id: batch } : {}) };
  const { data, loading, reload } = useAsync((signal) => api.post<LaravelPage<GiftCardCode>>('/gift-card/codes', body, { signal }), [JSON.stringify(body), tick]);
  const rows = data?.data ?? [];
  const tname = (c: GiftCardCode) => c.template?.name ?? templates.find((t) => t.id === c.template_id)?.name ?? `#${c.template_id}`;

  const toggle = async (c: GiftCardCode, action: 'enable' | 'disable') => {
    try {
      await api.post('/gift-card/toggle-code', { id: c.id, action });
      fb.success(action === 'enable' ? '已启用' : '已禁用');
      reload();
    } catch (e) {
      fb.error(e);
    }
  };
  const drop = async (c: GiftCardCode) => {
    const ok = await fb.confirm({ title: `删除兑换码 ${c.code}？`, description: '已使用或有使用记录的兑换码不能删除。', confirmText: '删除', danger: true });
    if (!ok) return;
    try {
      await api.post('/gift-card/delete-code', { id: c.id });
      fb.success('已删除');
      reload();
    } catch (e) {
      fb.error(e);
    }
  };
  const exportBatch = async (b: string) => {
    try {
      const blob = await api.get<Blob>('/gift-card/export-codes', { params: { batch_id: b }, blob: true });
      if (blob instanceof Blob) downloadBlob(blob, `gift_cards_${b}.txt`);
    } catch (e) {
      fb.error(e);
    }
  };
  const copy = async (code: string) => ((await copyText(code)) ? fb.success('兑换码已复制') : fb.error('复制失败'));

  const columns: Column<GiftCardCode>[] = [
    {
      key: 'code',
      title: '兑换码',
      primary: true,
      render: (c) => (
        <span className="row" style={{ gap: 4 }}>
          <code className="code-chip">{c.code}</code>
          <button className="icon-btn icon-btn-xs" aria-label={`复制兑换码 ${c.code}`} onClick={() => copy(c.code)}><Copy size={12} /></button>
        </span>
      ),
    },
    { key: 'template', title: '模板', render: (c) => <span className="ellipsis" style={{ maxWidth: 180, display: 'inline-block' }}>{tname(c)}</span> },
    { key: 'status', title: '状态', render: (c) => <Badge tone={GIFT_CODE_STATUS[c.status]?.tone ?? 'neutral'} dot>{GIFT_CODE_STATUS[c.status]?.label ?? c.status}</Badge> },
    { key: 'usage', title: '已用 / 可用', align: 'right', render: (c) => <span className="num">{c.usage_count} / {c.max_usage}</span> },
    { key: 'user', title: '使用者', hideOnMobile: true, render: (c) => (c.user ? <Link to={`/users?q=${encodeURIComponent(c.user.email)}`}>{c.user.email}</Link> : <span className="muted">-</span>) },
    { key: 'expires', title: '过期时间', hideOnMobile: true, render: (c) => <span className="small">{c.expires_at ? formatDate(c.expires_at) : <span className="muted">长期有效</span>}</span> },
    {
      key: 'batch',
      title: '批次',
      hideOnMobile: true,
      render: (c) => <button type="button" className="chip-btn mono" title="只看这个批次" onClick={() => { setBatch(c.batch_id); setPage(1); }}>{shortBatch(c.batch_id)}</button>,
    },
    {
      key: 'actions',
      title: '',
      sticky: true,
      render: (c) => (
        <Menu items={[
          { label: '复制兑换码', icon: <Copy size={15} />, onClick: () => copy(c.code) },
          ...(c.status === 0 ? [{ label: '禁用', icon: <Ban size={15} />, onClick: () => toggle(c, 'disable') }] : []),
          ...(c.status === 3 ? [{ label: '启用', icon: <CheckCircle2 size={15} />, onClick: () => toggle(c, 'enable') }] : []),
          { label: '导出该批次', icon: <Download size={15} />, onClick: () => exportBatch(c.batch_id) },
          { divider: true, label: '' },
          { label: '删除', icon: <Trash2 size={15} />, danger: true, onClick: () => drop(c), disabled: c.status === 1 },
        ]} />
      ),
    },
  ];

  const filtered = !!(tid || status !== '' || batch);
  return (
    <>
      <div className="toolbar">
        <Select value={tid} onChange={(e) => { setTid(e.target.value); setPage(1); }} aria-label="按模板筛选" style={{ width: 180 }}>
          <option value="">全部模板</option>
          {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </Select>
        <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="按状态筛选" style={{ width: 130 }}>
          <option value="">全部状态</option>
          {Object.entries(GIFT_CODE_STATUS).map(([v, s]) => <option key={v} value={v}>{s.label}</option>)}
        </Select>
        {batch && <span className="filter-pill">批次 {shortBatch(batch)}<button type="button" aria-label="取消批次筛选" onClick={() => setBatch('')}>×</button></span>}
        {filtered && <Button variant="ghost" size="sm" icon={<X size={14} />} onClick={() => { setTid(''); setStatus(''); setBatch(''); setPage(1); }}>清除筛选</Button>}
        <span className="toolbar-spacer" />
        {batch && <Button size="sm" icon={<Download size={15} />} onClick={() => exportBatch(batch)}>导出本批次</Button>}
        <Button variant="primary" size="sm" icon={<KeyRound size={15} />} onClick={onGenerate}>生成兑换码</Button>
      </div>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(c) => c.id}
        loading={loading}
        rowClassName={(c) => (c.status === 0 ? undefined : 'is-muted')}
        empty={<Empty title={filtered ? '没有匹配的兑换码' : '还没有兑换码'} icon={<Ticket size={22} />} />}
      />
      <Pagination page={page} pageSize={pageSize} total={data?.total ?? 0} onChange={(p, s) => { setPage(p); setPageSize(s); }} />
    </>
  );
}

function UsagesTab({ templates }: { templates: GiftCardTemplate[] }) {
  const plans = usePlans();
  const planName = (id: number) => plans.find((p) => p.id === id)?.name ?? `#${id}`;
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [tid, setTid] = useState('');
  const body = { page, per_page: pageSize, ...(tid ? { template_id: Number(tid) } : {}) };
  const { data, loading } = useAsync((signal) => api.post<LaravelPage<GiftCardUsage>>('/gift-card/usages', body, { signal }), [JSON.stringify(body)]);
  const columns: Column<GiftCardUsage>[] = [
    { key: 'user', title: '用户', primary: true, render: (u) => (u.user_email ? <Link to={`/users?q=${encodeURIComponent(u.user_email)}`}>{u.user_email}</Link> : <span className="muted">-</span>) },
    { key: 'code', title: '兑换码', render: (u) => <code className="code-chip">{u.code}</code> },
    { key: 'template', title: '模板', render: (u) => u.template_name || '-' },
    {
      key: 'rewards',
      title: '获得奖励',
      render: (u) => {
        const parts = rewardParts(u.rewards_given, planName);
        return parts.length ? <div className="row wrap" style={{ gap: 4, maxWidth: 300 }}>{parts.map((p) => <span key={p} className="tag-chip">{p}</span>)}{Number(u.multiplier_applied) > 1 && <Badge tone="warning">×{u.multiplier_applied}</Badge>}</div> : <span className="muted">-</span>;
      },
    },
    {
      key: 'invite',
      title: '邀请人奖励',
      hideOnMobile: true,
      render: (u) => {
        const parts = rewardParts(u.invite_rewards, planName);
        return u.invite_user_email ? <div className="stack small" style={{ gap: 2 }}><span>{u.invite_user_email}</span><span className="muted">{parts.join('、') || '无'}</span></div> : <span className="muted">-</span>;
      },
    },
    { key: 'time', title: '兑换时间', render: (u) => <span className="nowrap">{formatDate(u.created_at)}</span> },
  ];
  return (
    <>
      <div className="toolbar">
        <Select value={tid} onChange={(e) => { setTid(e.target.value); setPage(1); }} aria-label="按模板筛选" style={{ width: 180 }}>
          <option value="">全部模板</option>
          {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </Select>
      </div>
      <DataTable columns={columns} rows={data?.data ?? []} rowKey={(u) => u.id} loading={loading} empty={<Empty title="还没有兑换记录" icon={<Gift size={22} />} />} />
      <Pagination page={page} pageSize={pageSize} total={data?.total ?? 0} onChange={(p, s) => { setPage(p); setPageSize(s); }} />
    </>
  );
}

function dayStr(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function StatsTab() {
  const [start, setStart] = useState(() => dayStr(new Date(Date.now() - 30 * 86400000)));
  const [end, setEnd] = useState(() => dayStr(new Date()));
  const { data, loading } = useAsync(
    (signal) => api.post<{ data: { total_stats: Record<string, number>; daily_usages: Array<{ date: string; count: number }>; type_stats: Array<{ template_name: string; type_name: string; count: number }> } }>('/gift-card/statistics', { start_date: start, end_date: end }, { signal }).then((r) => r.data),
    [start, end],
  );
  // 补齐没有兑换的日期，折线才连续
  const series = useMemo(() => {
    const map = new Map((data?.daily_usages ?? []).map((d) => [d.date, Number(d.count)]));
    const labels: string[] = [];
    const values: number[] = [];
    const s = new Date(`${start}T00:00:00`);
    const e = new Date(`${end}T00:00:00`);
    for (let d = s; d <= e && labels.length < 400; d = new Date(d.getTime() + 86400000)) {
      const k = dayStr(d);
      labels.push(k.slice(5));
      values.push(map.get(k) ?? 0);
    }
    return { labels, values };
  }, [data, start, end]);
  if (!data) return loading ? <Spinner /> : <Empty title="加载失败" />;
  const t = data.total_stats;
  const maxType = Math.max(1, ...data.type_stats.map((x) => Number(x.count)));
  return (
    <div className="stack" style={{ gap: 16, padding: 18 }}>
      <div className="kpi-strip" style={{ marginBottom: 0 }}>
        <div className="kpi-mini"><span>模板总数</span><b>{t.templates_count}</b></div>
        <div className="kpi-mini"><span>启用中的模板</span><b>{t.active_templates_count}</b></div>
        <div className="kpi-mini"><span>兑换码总数</span><b>{t.codes_count}</b></div>
        <div className="kpi-mini"><span>已使用兑换码</span><b>{t.used_codes_count}</b></div>
        <div className="kpi-mini"><span>兑换记录</span><b>{t.usages_count}</b></div>
      </div>
      <Card title="每日兑换量" extra={<div className="row date-range" style={{ gap: 6 }}><Input type="date" value={start} max={end} onChange={(e) => e.target.value && setStart(e.target.value)} aria-label="开始日期" /><span className="muted">至</span><Input type="date" value={end} min={start} onChange={(e) => e.target.value && setEnd(e.target.value)} aria-label="结束日期" /></div>}>
        <LineChart labels={series.labels} series={[{ name: '兑换次数', color: 'var(--chart-1)', values: series.values }]} height={240} format={(v) => (Number.isInteger(v) ? String(v) : '')} />
      </Card>
      <Card title="按模板统计">
        {data.type_stats.length === 0 ? <Empty title="还没有兑换记录" /> : (
          <ul className="bar-list">
            {data.type_stats.map((x, i) => (
              <li key={i}>
                <span className="ellipsis">{x.template_name || '已删除的模板'}<span className="muted small"> · {x.type_name}</span></span>
                <span className="bar-track"><span className="bar-fill" style={{ width: `${(Number(x.count) / maxType) * 100}%` }} /></span>
                <b className="num">{x.count}</b>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export default function GiftCardsPage() {
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get('tab') as Tab) || 'templates';
  const setTab = (t: Tab) => setSp(t === 'templates' ? {} : { tab: t }, { replace: true });
  const { data, loading, reload } = useAsync((signal) => api.post<LaravelPage<GiftCardTemplate>>('/gift-card/templates', { page: 1, per_page: 1000 }, { signal }).then((r) => r.data), []);
  const templates = useMemo(() => data ?? [], [data]);
  const [generating, setGenerating] = useState<number | 'any' | null>(null);
  const [batch, setBatch] = useState('');
  const [tick, setTick] = useState(0);

  return (
    <>
      <PageHeader
        title="礼品卡"
        description="用模板定义奖励和兑换条件，再批量生成兑换码发给用户。"
        actions={<Button variant="primary" icon={<KeyRound size={16} />} onClick={() => setGenerating('any')} disabled={!templates.some((t) => t.status)}>生成兑换码</Button>}
      />
      <Card padded={false}>
        <div className="card-tabs">
          <Tabs value={tab} onChange={setTab} items={[{ value: 'templates', label: '模板' }, { value: 'codes', label: '兑换码' }, { value: 'usages', label: '兑换记录' }, { value: 'stats', label: '统计' }]} />
        </div>
        {tab === 'templates' && <TemplatesTab templates={templates} loading={loading} reload={reload} onGenerate={(id) => setGenerating(id)} />}
        {tab === 'codes' && <CodesTab templates={templates} batch={batch} setBatch={setBatch} onGenerate={() => setGenerating('any')} tick={tick} />}
        {tab === 'usages' && <UsagesTab templates={templates} />}
        {tab === 'stats' && <StatsTab />}
      </Card>
      {generating != null && (
        <GenerateModal
          templates={templates}
          templateId={generating === 'any' ? undefined : generating}
          onClose={() => setGenerating(null)}
          onDone={(b) => {
            setGenerating(null);
            if (b) setBatch(b);
            setTick((x) => x + 1);
            setTab('codes');
          }}
        />
      )}
    </>
  );
}
