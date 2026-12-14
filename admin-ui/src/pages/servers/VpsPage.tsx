import { useMemo, useState, type ReactNode } from 'react';
import {
  CalendarClock, Copy, Cpu, ExternalLink, Gauge, HardDrive, Link2, MapPin, Pencil, Plus, RefreshCw, Repeat, Search, Server, ShieldCheck, Trash2, Wallet,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useAsync } from '../../lib/hooks';
import { classNames, copyText, formatDate } from '../../lib/format';
import { Badge, Button, Empty, Field, Input, Menu, PageHeader, Progress, Segmented, Select, Spinner, Switch, Textarea, type Tone } from '../../components/ui';
import { Modal, useFeedback } from '../../components/feedback';

// ---------- 类型与常量 ----------

type Status = 'active' | 'expiring' | 'standby' | 'terminated';
type Currency = 'USD' | 'CNY' | 'JPY';
type Cycle = 'monthly' | 'quarterly' | 'semiannually' | 'yearly';

export interface VpsAsset {
  id: number;
  name: string;
  provider: string;
  product: string | null;
  region: string;
  ip: string | null;
  ssh_port: number | null;
  cpu: string | null;
  ram: string | null;
  disk: string | null;
  bandwidth: string | null;
  traffic_quota_gb: number | null;
  traffic_reset_day: number | null;
  traffic_used_gb: number | null;
  price_amount: number | null;
  price_currency: Currency;
  billing_cycle: Cycle;
  purchased_at: number | null;
  expires_at: number | null;
  auto_renew: boolean;
  purpose: string | null;
  status: Status;
  panel_url: string | null;
  machine_id: number | null;
  machine_name: string | null;
  notes: string | null;
  monthly_cost: number | null;
}

interface Summary {
  total: number;
  terminated: number;
  by_status: Partial<Record<Status, number>>;
  monthly_cost: Partial<Record<Currency, number>>;
  monthly_cost_cny: number;
  expiring_30d: number;
  expired: number;
  next_expiry: { id: number; name: string; expires_at: number } | null;
  rates: Record<Currency, number>;
}

interface FetchResult {
  items: VpsAsset[];
  summary: Summary;
  machines: Array<{ id: number; name: string }>;
}

const STATUS: Record<Status, { label: string; tone: Tone }> = {
  active: { label: '使用中', tone: 'success' },
  expiring: { label: '待续费', tone: 'warning' },
  standby: { label: '备用', tone: 'info' },
  terminated: { label: '已退订', tone: 'neutral' },
};
const STATUS_ORDER: Status[] = ['active', 'expiring', 'standby', 'terminated'];

const CURRENCY_SIGN: Record<Currency, string> = { USD: '$', CNY: '¥', JPY: 'JP¥' };
const CYCLE: Record<Cycle, { label: string; unit: string; months: number }> = {
  monthly: { label: '月付', unit: '月', months: 1 },
  quarterly: { label: '季付', unit: '季', months: 3 },
  semiannually: { label: '半年付', unit: '半年', months: 6 },
  yearly: { label: '年付', unit: '年', months: 12 },
};
const PURPOSE_PRESETS = ['商城生产', '节点入口', '住宅出口', '中转', '灾备'];

function money(amount: number | null | undefined, cur: Currency, digits?: number): string {
  if (amount == null) return '-';
  const d = digits ?? (cur === 'JPY' ? 0 : 2);
  return `${CURRENCY_SIGN[cur] ?? ''}${Number(amount).toLocaleString('zh-CN', { minimumFractionDigits: d, maximumFractionDigits: d })}`;
}

function gb(v: number | null | undefined): string {
  if (v == null) return '-';
  const n = Number(v);
  return n >= 1000 && n % 1000 === 0 ? `${n / 1000} TB` : `${Number.isInteger(n) ? n : n.toFixed(1)} GB`;
}

// ---------- 到期 ----------

type ExpiryLevel = 'none' | 'ok' | 'soon' | 'warn' | 'danger' | 'expired';

/** 剩余天数（向上取整，与后端告警一致）和颜色档：≤7 天黄、≤3 天红、已过期灰 */
export function expiryOf(a: Pick<VpsAsset, 'expires_at'>, now = Date.now()): { days: number | null; level: ExpiryLevel } {
  if (!a.expires_at) return { days: null, level: 'none' };
  const diff = a.expires_at * 1000 - now;
  if (diff <= 0) return { days: -Math.floor(-diff / 86400000), level: 'expired' };
  const days = Math.ceil(diff / 86400000);
  return { days, level: days <= 3 ? 'danger' : days <= 7 ? 'warn' : days <= 30 ? 'soon' : 'ok' };
}

function ExpiryBlock({ a }: { a: VpsAsset }) {
  const { days, level } = expiryOf(a);
  if (days == null) {
    return (
      <div className="vps-expiry is-none">
        <CalendarClock size={16} />
        <span className="vps-expiry-main">未填写到期日</span>
      </div>
    );
  }
  return (
    <div className={`vps-expiry is-${level}`}>
      <CalendarClock size={16} />
      <span className="vps-expiry-main">
        {level === 'expired' ? (
          days === 0 ? <>今天已到期</> : <>已过期 <b>{-days}</b> 天</>
        ) : (
          <>还剩 <b>{days}</b> 天</>
        )}
      </span>
      <span className="vps-expiry-date">
        {formatDate(a.expires_at, false)} 到期
        {a.auto_renew && <span className="vps-renew"><Repeat size={12} />自动续费</span>}
      </span>
    </div>
  );
}

// ---------- 卡片 ----------

function TrafficBar({ a }: { a: VpsAsset }) {
  if (!a.traffic_quota_gb) {
    return (
      <div className="vps-traffic">
        <div className="vps-traffic-head">
          <span>月流量</span>
          <span className="muted">{a.traffic_used_gb != null ? `已用 ${gb(a.traffic_used_gb)} · 不限额` : '不限或未填写'}</span>
        </div>
      </div>
    );
  }
  const used = Number(a.traffic_used_gb ?? 0);
  const pct = Math.min(100, (used / a.traffic_quota_gb) * 100);
  return (
    <div className="vps-traffic">
      <div className="vps-traffic-head">
        <span>月流量</span>
        <span className="num">
          <b className={classNames(pct >= 90 && 'text-danger')}>{a.traffic_used_gb == null ? '未上报' : gb(used)}</b>
          <span className="muted"> / {gb(a.traffic_quota_gb)}</span>
        </span>
      </div>
      <Progress value={pct} tone={pct >= 90 ? 'danger' : pct >= 70 ? 'warning' : 'accent'} />
      <div className="vps-traffic-foot muted">
        <span>{a.traffic_used_gb == null ? '—' : `${pct.toFixed(0)}%`}</span>
        <span>{a.traffic_reset_day ? `每月 ${a.traffic_reset_day} 日重置` : '重置日未填写'}</span>
      </div>
    </div>
  );
}

function VpsCard({ a, onEdit, onDrop }: { a: VpsAsset; onEdit: () => void; onDrop: () => void }) {
  const fb = useFeedback();
  const st = STATUS[a.status] ?? STATUS.active;
  const specs = [a.cpu, a.ram, a.disk, a.bandwidth].filter(Boolean) as string[];
  const cycle = CYCLE[a.billing_cycle] ?? CYCLE.monthly;
  const copyIp = async () => {
    if (!a.ip) return;
    if (await copyText(a.ip)) fb.success('IP 已复制');
    else fb.error('复制失败');
  };
  return (
    <article className={classNames('card vps-card', a.status === 'terminated' && 'is-terminated')}>
      <header className="vps-head">
        <span className="vps-icon" aria-hidden="true"><Server size={18} /></span>
        <div className="vps-title">
          <b title={a.name}>{a.name}</b>
          <span title={[a.provider, a.product].filter(Boolean).join(' · ')}>{a.provider}{a.product ? ` · ${a.product}` : ''}</span>
        </div>
        <Menu
          label={`${a.name} 的操作`}
          items={[
            { label: '编辑', icon: <Pencil size={15} />, onClick: onEdit },
            { label: '打开商家面板', icon: <ExternalLink size={15} />, hidden: !a.panel_url, onClick: () => window.open(a.panel_url!, '_blank', 'noopener') },
            { label: '复制 IP', icon: <Copy size={15} />, hidden: !a.ip, onClick: copyIp },
            { divider: true, label: '' },
            { label: '删除', icon: <Trash2 size={15} />, danger: true, onClick: onDrop },
          ]}
        />
      </header>

      <div className="vps-tags">
        <Badge tone={st.tone} dot>{st.label}</Badge>
        <span className="tag-chip"><MapPin size={12} />{a.region}</span>
        {a.purpose && <span className="tag-chip vps-purpose">{a.purpose}</span>}
      </div>

      <ExpiryBlock a={a} />

      <dl className="vps-meta">
        <div>
          <dt>公网 IP</dt>
          <dd>
            {a.ip ? (
              <button type="button" className="vps-ip" onClick={copyIp} title="点击复制">
                <code>{a.ip}</code>
                {a.ssh_port ? <span className="muted">:{a.ssh_port}</span> : null}
                <Copy size={12} />
              </button>
            ) : <span className="muted">未填写</span>}
          </dd>
        </div>
        <div>
          <dt>费用</dt>
          <dd>
            {a.price_amount == null ? <span className="muted">未填写</span> : (
              <>
                <b className="num">{money(a.price_amount, a.price_currency)}</b>
                <span className="muted"> / {cycle.unit}</span>
                {cycle.months > 1 && a.monthly_cost != null && <span className="vps-sub">约 {money(a.monthly_cost, a.price_currency)}/月</span>}
              </>
            )}
          </dd>
        </div>
        <div className="vps-meta-full">
          <dt>配置</dt>
          <dd className="vps-specs">
            {specs.length ? specs.map((s) => <span key={s}>{s}</span>) : <span className="muted">未填写</span>}
          </dd>
        </div>
      </dl>

      <TrafficBar a={a} />

      {(a.machine_name || a.notes || a.panel_url) && (
        <footer className="vps-foot">
          {a.machine_name && <span className="vps-link"><Link2 size={13} />{a.machine_name}</span>}
          {a.notes && <span className="vps-notes" title={a.notes}>{a.notes}</span>}
          {a.panel_url && (
            <a className="vps-panel" href={a.panel_url} target="_blank" rel="noopener noreferrer">
              面板<ExternalLink size={12} />
            </a>
          )}
        </footer>
      )}
    </article>
  );
}

// ---------- 汇总 ----------

function Kpi({ tone, icon, label, value, sub, onClick }: { tone: number; icon: ReactNode; label: string; value: ReactNode; sub: ReactNode; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag type={onClick ? 'button' : undefined} className={classNames('kpi', `kpi-${tone}`, 'vps-kpi', onClick && 'is-clickable')} onClick={onClick}>
      <div className="kpi-head">
        <span className="kpi-icon">{icon}</span>
        <span className="kpi-label">{label}</span>
      </div>
      <div className="kpi-value">{value}</div>
      <div className="vps-kpi-sub">{sub}</div>
    </Tag>
  );
}

function SummaryRow({ s, items, onRates, onExpiring }: { s: Summary; items: VpsAsset[]; onRates: () => void; onExpiring: () => void }) {
  const byCur = Object.entries(s.monthly_cost) as Array<[Currency, number]>;
  const trafficHot = items.filter((a) => a.status !== 'terminated' && a.traffic_quota_gb && a.traffic_used_gb != null && a.traffic_used_gb >= a.traffic_quota_gb * 0.9).length;
  const next = s.next_expiry ? expiryOf(s.next_expiry) : null;
  return (
    <div className="kpi-grid vps-kpis">
      <Kpi tone={1} icon={<Server size={19} />} label="机器总数" value={<>{s.total}<small> 台</small></>}
        sub={<>{STATUS_ORDER.filter((k) => k !== 'terminated' && s.by_status[k]).map((k) => `${STATUS[k].label} ${s.by_status[k]}`).join(' · ') || '还没有机器'}{s.terminated ? ` · 已退订 ${s.terminated}` : ''}</>}
      />
      <Kpi tone={2} icon={<Wallet size={19} />} label="本月总成本" value={`¥${s.monthly_cost_cny.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
        onClick={onRates}
        sub={<>{byCur.length ? `折合人民币：${byCur.map(([c, v]) => money(v, c)).join(' + ')}` : '未填写价格'}<span className="vps-rate">USD={s.rates.USD} · 改汇率</span></>}
      />
      <Kpi tone={3} icon={<CalendarClock size={19} />} label="30 天内到期" value={<>{s.expiring_30d}<small> 台</small></>} onClick={s.expiring_30d || s.expired ? onExpiring : undefined}
        sub={<>{s.next_expiry && next ? <span>最近：{s.next_expiry.name}，还剩 {next.days} 天</span> : <span>近期没有到期的机器</span>}{s.expired ? <span className="text-danger">另有 {s.expired} 台已过期</span> : null}</>}
      />
      <Kpi tone={4} icon={<Gauge size={19} />} label="流量告急" value={<>{trafficHot}<small> 台</small></>}
        sub={trafficHot ? '已用超过额度 90%，超出后可能限速或额外计费' : '没有机器用到额度的 90%'}
      />
    </div>
  );
}

// ---------- 表单 ----------

type FormState = Record<string, string | boolean>;

function dateInputOf(ts: number | null): string {
  if (!ts) return '';
  const d = new Date(ts * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dateToTs(v: string): number | null {
  if (!v) return null;
  const t = new Date(`${v}T00:00:00`).getTime();
  return isNaN(t) ? null : Math.floor(t / 1000);
}

function initialForm(a: VpsAsset | null): FormState {
  const s = (v: unknown) => (v == null ? '' : String(v));
  return {
    name: s(a?.name), provider: s(a?.provider), product: s(a?.product), region: s(a?.region), purpose: s(a?.purpose),
    status: a?.status ?? 'active', ip: s(a?.ip), ssh_port: s(a?.ssh_port), panel_url: s(a?.panel_url), machine_id: s(a?.machine_id),
    cpu: s(a?.cpu), ram: s(a?.ram), disk: s(a?.disk), bandwidth: s(a?.bandwidth),
    traffic_quota_gb: s(a?.traffic_quota_gb), traffic_used_gb: s(a?.traffic_used_gb), traffic_reset_day: s(a?.traffic_reset_day),
    price_amount: s(a?.price_amount), price_currency: a?.price_currency ?? 'USD', billing_cycle: a?.billing_cycle ?? 'monthly',
    purchased_at: dateInputOf(a?.purchased_at ?? null), expires_at: dateInputOf(a?.expires_at ?? null), auto_renew: a?.auto_renew ?? false,
    notes: s(a?.notes),
  };
}

function VpsModal({ asset, data, onClose, onSaved }: { asset: VpsAsset | null; data: FetchResult; onClose: () => void; onSaved: () => void }) {
  const fb = useFeedback();
  const [f, setF] = useState<FormState>(() => initialForm(asset));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: string) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));
  const str = (k: string) => String(f[k] ?? '');
  const providers = useMemo(() => [...new Set(data.items.map((a) => a.provider))], [data.items]);
  const purposes = useMemo(() => [...new Set([...PURPOSE_PRESETS, ...data.items.map((a) => a.purpose).filter(Boolean) as string[]])], [data.items]);
  const regions = useMemo(() => [...new Set(data.items.map((a) => a.region))], [data.items]);

  const submit = async () => {
    for (const [k, label] of [['name', '机器名'], ['provider', '商家'], ['region', '地区']] as const) {
      if (!str(k).trim()) return setError(`请填写${label}`);
    }
    setBusy(true);
    setError('');
    // 日期没改动时保留原时间戳（导入的数据可能带具体时刻）
    const keepTs = (k: 'purchased_at' | 'expires_at') => (asset && dateInputOf(asset[k]) === str(k) ? asset[k] : dateToTs(str(k)));
    const body: Record<string, unknown> = { ...f, purchased_at: keepTs('purchased_at'), expires_at: keepTs('expires_at') };
    if (asset) body.id = asset.id;
    try {
      await api.post('/vps/save', body);
      fb.success(asset ? '已保存' : '已添加');
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败');
    } finally {
      setBusy(false);
    }
  };

  const perMonth = (() => {
    const p = Number(str('price_amount'));
    const c = CYCLE[str('billing_cycle') as Cycle];
    if (!str('price_amount') || !p || !c || c.months === 1) return null;
    return `约 ${money(p / c.months, str('price_currency') as Currency)}/月`;
  })();

  return (
    <Modal open title={asset ? `编辑「${asset.name}」` : '添加 VPS'} subtitle="只记录资产信息。不要在这里填写任何密码、私钥、API 密钥或 token。" onClose={onClose} width={760}
      footer={<>{error && <div className="form-error" role="alert">{error}</div>}<span className="toolbar-spacer" /><Button variant="ghost" onClick={onClose}>取消</Button><Button variant="primary" loading={busy} onClick={submit}>{asset ? '保存' : '添加'}</Button></>}
    >
      <form className="form-grid vps-form" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div className="form-section">基本信息</div>
        <Field label="机器名" required><Input value={str('name')} onChange={set('name')} placeholder="例如：香港入口机" maxLength={100} /></Field>
        <Field label="商家" required><Input value={str('provider')} onChange={set('provider')} list="vps-providers" placeholder="例如：RakSmart" maxLength={100} /></Field>
        <Field label="套餐"><Input value={str('product')} onChange={set('product')} placeholder="例如：TY 2C2G 国际BGP" maxLength={191} /></Field>
        <Field label="地区" required><Input value={str('region')} onChange={set('region')} list="vps-regions" placeholder="例如：香港 / 东京 / 洛杉矶" maxLength={100} /></Field>
        <Field label="用途"><Input value={str('purpose')} onChange={set('purpose')} list="vps-purposes" placeholder="商城生产 / 节点入口 / 住宅出口…" maxLength={50} /></Field>
        <Field label="状态" group>
          <Segmented value={str('status') as Status} onChange={(v) => setF((p) => ({ ...p, status: v }))} options={STATUS_ORDER.map((k) => ({ value: k, label: STATUS[k].label }))} />
        </Field>

        <div className="form-section">到期与费用</div>
        <Field label="到期日"><Input type="date" value={str('expires_at')} onChange={set('expires_at')} /></Field>
        <Field label="购买日"><Input type="date" value={str('purchased_at')} onChange={set('purchased_at')} /></Field>
        <Field label="价格" hint={perMonth ?? undefined}>
          <div className="vps-price-row">
            <Input type="number" min={0} step="0.01" inputMode="decimal" value={str('price_amount')} onChange={set('price_amount')} placeholder="0.00" />
            <Select value={str('price_currency')} onChange={set('price_currency')} aria-label="币种">
              {(['USD', 'CNY', 'JPY'] as const).map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </div>
        </Field>
        <Field label="计费周期">
          <Select value={str('billing_cycle')} onChange={set('billing_cycle')}>
            {(Object.keys(CYCLE) as Cycle[]).map((c) => <option key={c} value={c}>{CYCLE[c].label}</option>)}
          </Select>
        </Field>
        <div className="field field-full">
          <Switch checked={!!f.auto_renew} onChange={(v) => setF((p) => ({ ...p, auto_renew: v }))} label="已开自动续费（到期前不再提醒，过期后仍会告警）" />
        </div>

        <div className="form-section">连接与面板</div>
        <Field label="公网 IP" hint="只在后台可见，操作日志里会打码"><Input value={str('ip')} onChange={set('ip')} placeholder="203.0.113.10" inputMode="decimal" /></Field>
        <Field label="SSH 端口"><Input type="number" min={1} max={65535} value={str('ssh_port')} onChange={set('ssh_port')} placeholder="22" inputMode="numeric" /></Field>
        <Field label="商家面板链接" hint="只填地址，不要带登录 token"><Input type="url" value={str('panel_url')} onChange={set('panel_url')} placeholder="https://" /></Field>
        <Field label="关联服务器" hint="服务器管理里接入的机器，可不选">
          <Select value={str('machine_id')} onChange={set('machine_id')}>
            <option value="">不关联</option>
            {data.machines.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </Select>
        </Field>

        <div className="form-section">配置与流量</div>
        <Field label="CPU"><Input value={str('cpu')} onChange={set('cpu')} placeholder="2核" maxLength={50} /></Field>
        <Field label="内存"><Input value={str('ram')} onChange={set('ram')} placeholder="2GB" maxLength={50} /></Field>
        <Field label="硬盘"><Input value={str('disk')} onChange={set('disk')} placeholder="50GB HDD" maxLength={100} /></Field>
        <Field label="带宽"><Input value={str('bandwidth')} onChange={set('bandwidth')} placeholder="1Gbps" maxLength={50} /></Field>
        <Field label="月流量额度"><Input type="number" min={0} value={str('traffic_quota_gb')} onChange={set('traffic_quota_gb')} suffix="GB" placeholder="不限可留空" inputMode="numeric" /></Field>
        <Field label="本月已用"><Input type="number" min={0} step="0.01" value={str('traffic_used_gb')} onChange={set('traffic_used_gb')} suffix="GB" inputMode="decimal" /></Field>
        <Field label="流量重置日" hint="每月几号重置，1 = 自然月 1 号"><Input type="number" min={1} max={31} value={str('traffic_reset_day')} onChange={set('traffic_reset_day')} placeholder="1" inputMode="numeric" /></Field>

        <Field label="备注" full hint="续费价、优惠码、注意事项等。写了密码或私钥会被拒绝保存。">
          <Textarea value={str('notes')} onChange={set('notes')} rows={3} maxLength={2000} />
        </Field>
      </form>
      <datalist id="vps-providers">{providers.map((p) => <option key={p} value={p} />)}</datalist>
      <datalist id="vps-purposes">{purposes.map((p) => <option key={p} value={p} />)}</datalist>
      <datalist id="vps-regions">{regions.map((p) => <option key={p} value={p} />)}</datalist>
    </Modal>
  );
}

function RatesModal({ rates, onClose, onSaved }: { rates: Record<Currency, number>; onClose: () => void; onSaved: () => void }) {
  const fb = useFeedback();
  const [usd, setUsd] = useState(String(rates.USD));
  const [jpy, setJpy] = useState(String(rates.JPY));
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      await api.post('/vps/rates', { USD: Number(usd), JPY: Number(jpy) });
      fb.success('汇率已保存');
      onSaved();
    } catch (e) {
      fb.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open title="成本折算汇率" subtitle="只用于把月费折合成人民币显示，不影响其他功能" onClose={onClose} width={440}
      footer={<><Button variant="ghost" onClick={onClose}>取消</Button><Button variant="primary" loading={busy} onClick={submit}>保存</Button></>}
    >
      <form className="stack" style={{ gap: 14 }} onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <Field label="1 美元（USD）=" hint="默认 7.15"><Input type="number" step="0.0001" min={0} value={usd} onChange={(e) => setUsd(e.target.value)} suffix="CNY" inputMode="decimal" /></Field>
        <Field label="1 日元（JPY）=" hint="默认 0.048"><Input type="number" step="0.0001" min={0} value={jpy} onChange={(e) => setJpy(e.target.value)} suffix="CNY" inputMode="decimal" /></Field>
      </form>
    </Modal>
  );
}

// ---------- 页面 ----------

/** 筛选用：未退订机器里 30 天内到期 / 已过期 */
function expiryLevelOf(a: VpsAsset): 'soon' | 'expired' | null {
  if (a.status === 'terminated') return null;
  const { days, level } = expiryOf(a);
  if (level === 'expired') return 'expired';
  return days != null && days <= 30 ? 'soon' : null;
}

type StatusFilter = 'all' | 'soon' | 'expired' | Status;
type SortKey = 'expiry' | 'cost' | 'name';

export default function VpsPage() {
  const fb = useFeedback();
  const { data, loading, reload } = useAsync((signal) => api.get<{ data: FetchResult }>('/vps/fetch', { signal }).then((r) => r.data), []);
  const [editing, setEditing] = useState<VpsAsset | 'new' | null>(null);
  const [ratesOpen, setRatesOpen] = useState(false);
  const [status, setStatus] = useState<StatusFilter>('all');
  const [purpose, setPurpose] = useState('');
  const [provider, setProvider] = useState('');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<SortKey>('expiry');

  const items = useMemo(() => data?.items ?? [], [data]);
  const counts = useMemo(() => {
    const c: Record<StatusFilter, number> = { all: 0, soon: 0, expired: 0, active: 0, expiring: 0, standby: 0, terminated: 0 };
    items.forEach((a) => {
      c.all++;
      c[a.status]++;
      const lv = expiryLevelOf(a);
      if (lv === 'soon') c.soon++;
      if (lv === 'expired') c.expired++;
    });
    return c;
  }, [items]);
  const purposes = useMemo(() => [...new Set(items.map((a) => a.purpose).filter(Boolean) as string[])], [items]);
  const providers = useMemo(() => [...new Set(items.map((a) => a.provider))], [items]);

  const rows = useMemo(() => {
    const kw = q.trim().toLowerCase();
    const rates = data?.summary.rates;
    const cny = (a: VpsAsset) => (a.monthly_cost ?? 0) * (rates?.[a.price_currency] ?? 1);
    const list = items.filter((a) => {
      if (status === 'soon' || status === 'expired') {
        if (expiryLevelOf(a) !== status) return false;
      } else if (status !== 'all' && a.status !== status) return false;
      if (purpose && a.purpose !== purpose) return false;
      if (provider && a.provider !== provider) return false;
      if (kw && ![a.name, a.ip, a.region, a.product, a.notes].some((v) => (v ?? '').toLowerCase().includes(kw))) return false;
      return true;
    });
    const rank = (a: VpsAsset) => (a.status === 'terminated' ? 1 : 0);
    return list.sort((a, b) => {
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      if (sort === 'cost') return cny(b) - cny(a);
      if (sort === 'name') return a.name.localeCompare(b.name, 'zh-CN');
      return (a.expires_at ?? Infinity) - (b.expires_at ?? Infinity);
    });
  }, [items, status, purpose, provider, q, sort, data]);

  const drop = async (a: VpsAsset) => {
    const ok = await fb.confirm({
      title: `删除「${a.name}」？`,
      description: '只删除这条资产记录，不会影响服务器管理里的机器和节点。删除后无法恢复，Muse 下次导入时会重新创建。',
      confirmText: '删除',
      danger: true,
      typeToConfirm: a.name,
    });
    if (!ok) return;
    try {
      await api.post('/vps/drop', { id: a.id });
      fb.success('已删除');
      reload();
    } catch (e) {
      fb.error(e);
    }
  };

  const filtered = status !== 'all' || !!purpose || !!provider || !!q.trim();

  return (
    <>
      <PageHeader
        title="VPS 资产"
        description="商家、配置、到期和流量额度的台账。到期和流量告急会出现在告警中心。"
        actions={<>
          <Button icon={<RefreshCw size={16} />} onClick={reload}>刷新</Button>
          <Button variant="primary" icon={<Plus size={16} />} onClick={() => setEditing('new')}>添加 VPS</Button>
        </>}
      />
      {loading && !data ? <Spinner /> : !data ? (
        <Empty title="加载失败" action={<Button onClick={reload}>重试</Button>} />
      ) : (
        <>
          <SummaryRow s={data.summary} items={items} onRates={() => setRatesOpen(true)} onExpiring={() => setStatus('soon')} />
          <div className="card vps-filters">
            <div className="vps-filter-status">
              <Segmented
                value={status}
                onChange={setStatus}
                options={(['all', 'soon', ...(counts.expired ? ['expired'] : []), ...STATUS_ORDER] as StatusFilter[]).map((k) => ({
                  value: k,
                  label: <>{k === 'all' ? '全部' : k === 'soon' ? '30 天内到期' : k === 'expired' ? '已过期' : STATUS[k as Status].label}<span className="seg-count">{counts[k]}</span></>,
                }))}
              />
            </div>
            <div className="vps-filter-row">
              <div className="search">
                <Search size={15} />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索名称、IP、地区、备注" />
              </div>
              <Select value={purpose} onChange={(e) => setPurpose(e.target.value)} aria-label="按用途筛选">
                <option value="">全部用途</option>
                {purposes.map((p) => <option key={p} value={p}>{p}</option>)}
              </Select>
              <Select value={provider} onChange={(e) => setProvider(e.target.value)} aria-label="按商家筛选">
                <option value="">全部商家</option>
                {providers.map((p) => <option key={p} value={p}>{p}</option>)}
              </Select>
              <Select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="排序">
                <option value="expiry">按到期时间</option>
                <option value="cost">按月费从高到低</option>
                <option value="name">按名称</option>
              </Select>
            </div>
          </div>
          {rows.length === 0 ? (
            <div className="card">
              <Empty
                icon={filtered ? <Search size={22} /> : <HardDrive size={22} />}
                title={filtered ? '没有符合条件的机器' : '还没有 VPS 资产'}
                description={filtered ? undefined : <>点右上角「添加 VPS」，或让运维助手执行 <code>php artisan vps:import vps.json</code> 批量导入</>}
                action={filtered ? <Button onClick={() => { setStatus('all'); setPurpose(''); setProvider(''); setQ(''); }}>清除筛选</Button> : undefined}
              />
            </div>
          ) : (
            <div className="vps-grid">
              {rows.map((a) => <VpsCard key={a.id} a={a} onEdit={() => setEditing(a)} onDrop={() => drop(a)} />)}
            </div>
          )}
          <p className="vps-footnote muted">
            <span><ShieldCheck size={14} />这里只保存资产信息，不保存任何密码、私钥、API 密钥或 token。</span>
            <span className="hide-mobile"><Cpu size={14} />服务器负载请看「服务器管理」。</span>
          </p>
        </>
      )}
      {editing && data && (
        <VpsModal asset={editing === 'new' ? null : editing} data={data} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />
      )}
      {ratesOpen && data && <RatesModal rates={data.summary.rates} onClose={() => setRatesOpen(false)} onSaved={() => { setRatesOpen(false); reload(); }} />}
    </>
  );
}
