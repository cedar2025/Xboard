import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, Dices, Gift, Plus, Save, Search, Ticket, Trash2, Trophy, Users, X } from 'lucide-react';
import { api } from '../../lib/api';
import { useAsync, useDebounced } from '../../lib/hooks';
import { usePlans } from '../../lib/catalog';
import { formatDate, formatRelative, localInputToTs, tsToLocalInput } from '../../lib/format';
import { PERIODS } from '../../lib/types';
import { Badge, Button, Card, CheckItem, Empty, Field, Input, PageHeader, Select, Spinner, Switch } from '../../components/ui';
import { useFeedback } from '../../components/feedback';
import { DataTable, Pagination, type Column } from '../../components/DataTable';

type PrizeType = 'traffic' | 'days' | 'balance' | 'coupon';
interface Settings {
  enable: boolean; title: string; start_at: number; end_at: number; free_per_day: number; daily_max: number;
  chance_checkin: number; chance_order: number; chance_invite: number; chance_register: number;
  /** 分组倍率；编辑时可能是输入框里的字符串（如「0.」），保存时转数字。0 表示不调整 */
  rate_newbie: number | string; rate_trial_coupon: number | string; rate_trial_balance: number | string;
  test_user_ids: string;
}
interface Prize {
  id?: number; name: string; type: PrizeType; value: number; rate: number; stock: number | null; sent?: number;
  coupon_type: 1 | 2 | null; coupon_days: number | null; coupon_plan_ids: number[] | null; coupon_period: string[] | null;
}
interface Stats { today_draws: number; today_users: number; today_wins: number; total_draws: number; total_wins: number; chances_left: number }
interface RecordRow {
  id: number; user_id: number; email: string | null; prize_id: number | null; name: string; type: string; detail: string | null; free: boolean; created_at: number;
  rate_group: string | null; is_test: boolean;
}

/** 表单里的奖品：数值按管理员习惯的单位填（GB/MB、元、几折），保存时再换算 */
interface DraftPrize extends Omit<Prize, 'value' | 'rate' | 'stock'> { amount: string; rate: string; stock: string; trafficUnit: 'MB' | 'GB' }

const MAX_PRIZES = 8;
const NEWBIE_DRAWS = 3;
const TYPE_LABEL: Record<PrizeType, string> = { traffic: '流量（抵扣已用）', days: '会员天数', balance: '余额', coupon: '专属优惠码' };
const RING = [0, 1, 2, 5, 8, 7, 6, 3];
/** 稀有度按中奖概率自动分档（与后端 LotteryService::rarity 一致，rate 为百分比） */
type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
const RARITY_LABEL: Record<Rarity, string> = { common: '普通', rare: '稀有', epic: '史诗', legendary: '传说' };
function rarityOf(rate: string | number): Rarity {
  const bp = Math.round((Number(rate) || 0) * 100);
  if (bp >= 2000) return 'common';
  if (bp >= 500) return 'rare';
  if (bp >= 100) return 'epic';
  return 'legendary';
}
/** 分组倍率（与后端 LotteryService::multiplier 一致）：0 或空 = 不调整 */
interface Group { key: string; label: string; trial: boolean; newbie: boolean }
const GROUPS: Group[] = [
  { key: 'standard', label: '标准', trial: false, newbie: false },
  { key: 'standard+newbie', label: '标准·新手', trial: false, newbie: true },
  { key: 'trial', label: '体验包', trial: true, newbie: false },
  { key: 'trial+newbie', label: '体验包·新手', trial: true, newbie: true },
];
const GROUP_LABEL: Record<string, string> = Object.fromEntries(GROUPS.map((g) => [g.key, g.label]));
const factor = (v: number | string) => { const n = Number(v); return n > 0 ? n : 1; };
function multiplier(type: PrizeType, g: Group, s: Settings): number {
  let m = 1;
  if (g.newbie && type !== 'balance') m *= factor(s.rate_newbie);
  if (g.trial && type === 'coupon') m *= factor(s.rate_trial_coupon);
  if (g.trial && type === 'balance') m *= factor(s.rate_trial_balance);
  return m;
}
/** 各分组下每个奖品的实际概率（%）；合计超过 100% 时按比例缩放，库存为 0 的算 0 */
function effectiveRates(prizes: DraftPrize[], g: Group, s: Settings): number[] {
  const raw = prizes.map((p) => (p.stock !== '' && Number(p.stock) <= 0 ? 0 : (Number(p.rate) || 0) * multiplier(p.type, g, s)));
  const total = raw.reduce((a, b) => a + b, 0);
  return total > 100 ? raw.map((r) => (r * 100) / total) : raw;
}
const pct = (n: number) => `${Math.round(n * 100) / 100}%`;

const BUY_PERIODS = PERIODS.filter((p) => p.legacy !== 'reset_price');

function toDraft(p: Prize): DraftPrize {
  let amount = String(p.value);
  let trafficUnit: 'MB' | 'GB' = 'MB';
  if (p.type === 'traffic' && p.value >= 1024 && p.value % 1024 === 0) { amount = String(p.value / 1024); trafficUnit = 'GB'; }
  if (p.type === 'balance' || (p.type === 'coupon' && p.coupon_type === 1)) amount = String(p.value / 100);
  if (p.type === 'coupon' && p.coupon_type !== 1) amount = String((100 - p.value) / 10);
  return { ...p, amount, trafficUnit, rate: String(p.rate / 100), stock: p.stock == null ? '' : String(p.stock) };
}

function prizeValue(d: DraftPrize): number {
  const n = Number(d.amount) || 0;
  if (d.type === 'traffic') return Math.round(d.trafficUnit === 'GB' ? n * 1024 : n);
  if (d.type === 'balance' || (d.type === 'coupon' && d.coupon_type === 1)) return Math.round(n * 100);
  if (d.type === 'coupon') return Math.round(100 - n * 10);
  return Math.round(n);
}

/** 牌面 / 九宫格格子上的大字和小字（与用户端一致） */
function cellText(d: DraftPrize | null): [string, string, string] {
  if (!d) return ['谢谢', '', '参与'];
  const n = Number(d.amount) || 0;
  if (d.type === 'traffic') return [String(n), d.trafficUnit, '抵扣流量'];
  if (d.type === 'days') return [String(n), '天', '会员'];
  if (d.type === 'balance') return [`¥${n}`, '', '余额'];
  if (d.coupon_type === 1) return [`¥${n}`, '', '优惠券'];
  return [String(n), '折', '优惠券'];
}

function autoName(d: DraftPrize): string {
  const [big, unit, label] = cellText(d);
  return d.type === 'coupon' ? `${big}${unit}优惠券` : `${big}${unit ? ` ${unit}` : ''}${label === '余额' ? '余额' : label}`;
}

function blankPrize(): DraftPrize {
  return { name: '1 GB抵扣流量', type: 'traffic', amount: '1', trafficUnit: 'GB', rate: '10', stock: '', coupon_type: null, coupon_days: null, coupon_plan_ids: null, coupon_period: null };
}

function PrizeRow({ d, index, count, onChange, onMove, onRemove }: {
  d: DraftPrize; index: number; count: number; onChange: (d: DraftPrize) => void; onMove: (dir: -1 | 1) => void; onRemove: () => void;
}) {
  const plans = usePlans();
  const [named, setNamed] = useState(d.name !== autoName(d));
  const set = (patch: Partial<DraftPrize>) => {
    const next = { ...d, ...patch };
    if (!named) next.name = autoName(next);
    onChange(next);
  };
  const unit = d.type === 'traffic' ? null : d.type === 'days' ? '天' : d.type === 'balance' || d.coupon_type === 1 ? '元' : '折';
  return (
    <div className="lt-prize">
      <div className="lt-prize-head">
        <span className="lt-prize-no">{index + 1}</span>
        <Input value={d.name} maxLength={32} onChange={(e) => { setNamed(true); onChange({ ...d, name: e.target.value }); }} aria-label={`奖品 ${index + 1} 名称`} placeholder="奖品名称" />
        <div className="lt-prize-ops">
          <Button size="sm" variant="ghost" icon={<ArrowUp size={14} />} disabled={index === 0} onClick={() => onMove(-1)} aria-label="上移" />
          <Button size="sm" variant="ghost" icon={<ArrowDown size={14} />} disabled={index === count - 1} onClick={() => onMove(1)} aria-label="下移" />
          <Button size="sm" variant="danger-ghost" icon={<Trash2 size={14} />} onClick={onRemove} aria-label="删除奖品" />
        </div>
      </div>
      {d.type === 'traffic' && (
        <div className="lt-prize-tip">流量奖品是抵扣用户本期已用流量，不增加套餐流量上限；用户端的格子、规则和中奖弹窗都会写明，名称里也建议带上「抵扣」。</div>
      )}
      <div className="lt-prize-fields">
        <Field label="类型">
          <Select value={d.type} onChange={(e) => {
            const type = e.target.value as PrizeType;
            const defaults: Record<PrizeType, Partial<DraftPrize>> = {
              traffic: { amount: '1', trafficUnit: 'GB', coupon_type: null }, days: { amount: '7', coupon_type: null },
              balance: { amount: '5', coupon_type: null }, coupon: { amount: '8', coupon_type: 2, coupon_days: 30 },
            };
            set({ type, ...defaults[type] });
          }}>
            {(Object.keys(TYPE_LABEL) as PrizeType[]).map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
          </Select>
        </Field>
        {d.type === 'coupon' && (
          <Field label="优惠方式">
            <Select value={String(d.coupon_type ?? 2)} onChange={(e) => set({ coupon_type: Number(e.target.value) as 1 | 2, amount: e.target.value === '1' ? '10' : '8' })}>
              <option value="2">打折</option>
              <option value="1">减金额</option>
            </Select>
          </Field>
        )}
        <Field label={d.type === 'coupon' && d.coupon_type !== 1 ? '折扣' : '数值'}>
          <Input type="number" min={0} step="any" value={d.amount} onChange={(e) => set({ amount: e.target.value })} aria-label={`奖品 ${index + 1} 数值`}
            suffix={unit ?? (
              <Select bare className="lt-unit" value={d.trafficUnit} onChange={(e) => set({ trafficUnit: e.target.value as 'MB' | 'GB' })} aria-label="流量单位">
                <option>GB</option><option>MB</option>
              </Select>
            )} />
        </Field>
        <Field label="中奖概率" hint={<>稀有度：<span className={`lt-rarity r-${rarityOf(d.rate)}`}>{RARITY_LABEL[rarityOf(d.rate)]}</span></>}>
          <Input type="number" min={0} max={100} step="0.01" value={d.rate} onChange={(e) => onChange({ ...d, rate: e.target.value })} aria-label={`奖品 ${index + 1} 概率`} suffix="%" />
        </Field>
        <Field label="剩余库存" hint={d.sent ? `已发出 ${d.sent} 个` : '留空表示不限'}>
          <Input type="number" min={0} value={d.stock} placeholder="不限" onChange={(e) => onChange({ ...d, stock: e.target.value })} aria-label={`奖品 ${index + 1} 库存`} />
        </Field>
        {d.type === 'coupon' && (
          <Field label="码有效期">
            <Input type="number" min={1} value={String(d.coupon_days ?? 30)} onChange={(e) => onChange({ ...d, coupon_days: Math.max(1, Number(e.target.value) || 1) })} suffix="天" />
          </Field>
        )}
      </div>
      {d.type === 'coupon' && (
        <div className="lt-prize-limits">
          <Field label="限这些套餐" full group hint="不勾表示全部套餐">
            <div className="check-list">
              {plans.map((p) => <CheckItem key={p.id} label={p.name} checked={(d.coupon_plan_ids ?? []).includes(p.id)} onChange={(on) => onChange({ ...d, coupon_plan_ids: on ? [...(d.coupon_plan_ids ?? []), p.id] : (d.coupon_plan_ids ?? []).filter((x) => x !== p.id) })} />)}
            </div>
          </Field>
          <Field label="限这些周期" full group hint="不勾表示全部周期">
            <div className="check-list">
              {BUY_PERIODS.map((p) => <CheckItem key={p.legacy} label={p.label} checked={(d.coupon_period ?? []).includes(p.legacy)} onChange={(on) => onChange({ ...d, coupon_period: on ? [...(d.coupon_period ?? []), p.legacy] : (d.coupon_period ?? []).filter((x) => x !== p.legacy) })} />)}
            </div>
          </Field>
        </div>
      )}
    </div>
  );
}

function GridPreview({ title, prizes, settings }: { title: string; prizes: DraftPrize[]; settings: Settings }) {
  const cells: Array<DraftPrize | null> = prizes.slice(0, MAX_PRIZES);
  let i = 0;
  while (cells.length < MAX_PRIZES) cells.splice(Math.min(cells.length, 1 + i++ * 3), 0, null);
  const byPos: Record<number, number> = {};
  RING.forEach((pos, idx) => { byPos[pos] = idx; });
  return (
    <div className="lt-preview">
      <div className="lt-preview-title">{title || '幸运抽奖'}</div>
      <div className="lt-preview-sub">每天 {settings.free_per_day} 次免费 · 每天最多 {settings.daily_max} 次</div>
      <div className="lt-preview-seg"><span>翻牌</span><span className="is-on">九宫格</span></div>
      <div className="lt-preview-grid">
        {Array.from({ length: 9 }, (_, pos) => {
          if (pos === 4) return <div key={pos} className="lt-preview-go"><b>抽奖</b><span>剩 {settings.free_per_day} 次</span></div>;
          const d = cells[byPos[pos]];
          const [big, unit, label] = cellText(d);
          const out = d && d.stock !== '' && Number(d.stock) <= 0;
          return (
            <div key={pos} className={`lt-preview-cell${d ? ` r-${rarityOf(d.rate)}` : ' is-none'}${out ? ' is-out' : ''}`}>
              <b>{big}{unit && <small>{unit}</small>}</b><span>{out ? '已抽完' : d ? <><em>{RARITY_LABEL[rarityOf(d.rate)]}</em> · {label}</> : label}</span>
            </div>
          );
        })}
      </div>
      <div className="lt-preview-note">用户端可切换「翻牌」和「九宫格」两种玩法，共用次数和奖池；稀有度按概率自动划分：≥20% 普通，≥5% 稀有，≥1% 史诗，其余传说。</div>
    </div>
  );
}

function ConfigCard({ onSaved }: { onSaved: () => void }) {
  const fb = useFeedback();
  const { data, loading } = useAsync((signal) => api.get<{ data: { settings: Settings; prizes: Prize[] } }>('/lottery/config', { signal }).then((r) => r.data), []);
  const [s, setS] = useState<Settings | null>(null);
  const [prizes, setPrizes] = useState<DraftPrize[]>([]);
  const [saving, setSaving] = useState(false);
  const [baseline, setBaseline] = useState('');
  useEffect(() => {
    if (!data) return;
    setS(data.settings);
    const ps = data.prizes.map(toDraft);
    setPrizes(ps);
    setBaseline(JSON.stringify([data.settings, ps]));
  }, [data]);

  const sum = useMemo(() => prizes.reduce((a, p) => a + (Number(p.rate) || 0), 0), [prizes]);
  if (!s) return <Card title="抽奖设置">{loading ? <Spinner /> : <Empty title="加载失败" />}</Card>;

  const dirty = JSON.stringify([s, prizes]) !== baseline;
  const sumOk = sum <= 100.0001 && !(prizes.length === MAX_PRIZES && sum < 99.9999);
  const num = (k: keyof Settings) => (e: React.ChangeEvent<HTMLInputElement>) => setS({ ...s, [k]: Math.max(0, Math.floor(Number(e.target.value) || 0)) });
  const dec = (k: 'rate_newbie' | 'rate_trial_coupon' | 'rate_trial_balance') => (e: React.ChangeEvent<HTMLInputElement>) => setS({ ...s, [k]: e.target.value });

  const save = async () => {
    setSaving(true);
    try {
      const body = {
        settings: {
          ...s,
          rate_newbie: Number(s.rate_newbie) || 0, rate_trial_coupon: Number(s.rate_trial_coupon) || 0, rate_trial_balance: Number(s.rate_trial_balance) || 0,
          test_user_ids: (s.test_user_ids ?? '').trim(),
        },
        prizes: prizes.map((p) => ({
          id: p.id, name: p.name.trim() || autoName(p), type: p.type, value: prizeValue(p), rate: Math.round((Number(p.rate) || 0) * 100),
          stock: p.stock === '' ? null : Math.max(0, Math.floor(Number(p.stock) || 0)),
          coupon_type: p.type === 'coupon' ? (p.coupon_type ?? 2) : null, coupon_days: p.type === 'coupon' ? (p.coupon_days ?? 30) : null,
          coupon_plan_ids: p.type === 'coupon' && p.coupon_plan_ids?.length ? p.coupon_plan_ids : null,
          coupon_period: p.type === 'coupon' && p.coupon_period?.length ? p.coupon_period : null,
        })),
      };
      const r = await api.post<{ data: { settings: Settings; prizes: Prize[] } }>('/lottery/save', body);
      setS(r.data.settings);
      const ps = r.data.prizes.map(toDraft);
      setPrizes(ps);
      setBaseline(JSON.stringify([r.data.settings, ps]));
      fb.success('抽奖设置已保存');
      onSaved();
    } catch (e) {
      fb.error(e);
    } finally {
      setSaving(false);
    }
  };

  const move = (i: number, dir: -1 | 1) => {
    const next = [...prizes];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    setPrizes(next);
  };

  return (
    <div className="lt-config">
      <div className="lt-config-main">
        <Card title="活动设置" extra={<Switch checked={s.enable} onChange={(v) => setS({ ...s, enable: v })} label={s.enable ? '已开启' : '已关闭'} />}>
          <div className="form-grid">
            <Field label="活动标题" required full><Input value={s.title} maxLength={32} onChange={(e) => setS({ ...s, title: e.target.value })} /></Field>
            <Field label="开始时间" hint="留空表示立即开始">
              <Input type="datetime-local" value={tsToLocalInput(s.start_at)} onChange={(e) => setS({ ...s, start_at: localInputToTs(e.target.value) ?? 0 })} />
            </Field>
            <Field label="结束时间" hint="留空表示长期有效">
              <Input type="datetime-local" value={tsToLocalInput(s.end_at)} onChange={(e) => setS({ ...s, end_at: localInputToTs(e.target.value) ?? 0 })} />
            </Field>
            <Field label="每天免费次数"><Input type="number" min={0} value={String(s.free_per_day)} onChange={num('free_per_day')} suffix="次" /></Field>
            <Field label="每人每天最多抽" hint="免费次数加额外机会的总上限"><Input type="number" min={1} value={String(s.daily_max)} onChange={num('daily_max')} suffix="次" /></Field>
          </div>
          <div className="form-section">额外抽奖机会（活动进行中才发，填 0 关闭）</div>
          <div className="form-grid lt-grid-3">
            <Field label="每日签到送"><Input type="number" min={0} value={String(s.chance_checkin)} onChange={num('chance_checkin')} aria-label="每日签到送" suffix="次" /></Field>
            <Field label="下单（付费订单）送"><Input type="number" min={0} value={String(s.chance_order)} onChange={num('chance_order')} aria-label="下单送" suffix="次" /></Field>
            <Field label="邀请好友首单送"><Input type="number" min={0} value={String(s.chance_invite)} onChange={num('chance_invite')} aria-label="邀请好友首单送" suffix="次" /></Field>
            <Field label="新用户注册送" hint="开通订阅后才能抽，机会不过期"><Input type="number" min={0} value={String(s.chance_register ?? 0)} onChange={num('chance_register')} aria-label="新用户注册送" suffix="次" /></Field>
          </div>
        </Card>
        <Card title="分组概率" extra={<span className="muted small">用户端不显示分组和倍率</span>}>
          <div className="form-grid lt-grid-3">
            <Field label="新手好运" hint={`累计抽奖不满 ${NEWBIE_DRAWS} 次；余额奖不翻倍`}>
              <Input type="number" min={0} step="0.1" value={String(s.rate_newbie ?? '')} onChange={dec('rate_newbie')} aria-label="新手好运倍率" suffix="倍" />
            </Field>
            <Field label="体验包 · 优惠码奖" hint="当前套餐是体验包的用户">
              <Input type="number" min={0} step="0.1" value={String(s.rate_trial_coupon ?? '')} onChange={dec('rate_trial_coupon')} aria-label="体验包优惠码倍率" suffix="倍" />
            </Field>
            <Field label="体验包 · 余额奖" hint="小于 1 即降低现金概率">
              <Input type="number" min={0} step="0.1" value={String(s.rate_trial_balance ?? '')} onChange={dec('rate_trial_balance')} aria-label="体验包余额倍率" suffix="倍" />
            </Field>
            <Field label="测试账号" hint="填用户 ID，逗号隔开；管理员自动算。照常发奖，但不扣库存、不受每日上限、不进中奖播报" full>
              <Input value={s.test_user_ids ?? ''} onChange={(e) => setS({ ...s, test_user_ids: e.target.value })} placeholder="例如 1, 25" aria-label="测试账号" />
            </Field>
          </div>
          {prizes.length > 0 && (
            <div className="table-scroll lt-eff">
              <table className="lt-eff-table">
                <thead><tr><th>奖品</th>{GROUPS.map((g) => <th key={g.key}>{g.label}</th>)}</tr></thead>
                <tbody>
                  {prizes.map((p, i) => (
                    <tr key={p.id ?? `n${i}`}>
                      <td>{p.name.trim() || autoName(p)}</td>
                      {GROUPS.map((g) => <td key={g.key}>{pct(effectiveRates(prizes, g, s)[i])}</td>)}
                    </tr>
                  ))}
                  <tr className="is-sum">
                    <td>谢谢参与</td>
                    {GROUPS.map((g) => <td key={g.key}>{pct(Math.max(0, 100 - effectiveRates(prizes, g, s).reduce((a, b) => a + b, 0)))}</td>)}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
          <div className="lt-note">倍率叠乘：体验包新手的优惠码 = 新手 × 体验包倍率，余额只吃体验包倍率。填 0 表示不调整（按 1 倍算）。某个分组的奖品合计超过 100% 时按比例缩到 100%，这时该分组没有「谢谢参与」。</div>
        </Card>
        <Card
          title={`奖品（${prizes.length}/${MAX_PRIZES}）`}
          extra={<Button size="sm" icon={<Plus size={14} />} disabled={prizes.length >= MAX_PRIZES} onClick={() => setPrizes([...prizes, blankPrize()])}>加奖品</Button>}
        >
          <div className={`lt-sum${sumOk ? '' : ' is-bad'}`}>
            <div className="lt-sum-bar">
              {prizes.map((p, i) => <span key={i} style={{ width: `${Math.min(100, Number(p.rate) || 0)}%` }} title={`${p.name} ${p.rate}%`} />)}
            </div>
            <span>
              奖品合计 <b>{Math.round(sum * 100) / 100}%</b>，谢谢参与 <b>{Math.max(0, Math.round((100 - sum) * 100) / 100)}%</b>
              {!sumOk && (sum > 100 ? '，概率加起来不能超过 100%' : '，8 格都放奖品时要加满 100%')}
            </span>
          </div>
          {prizes.length ? (
            <div className="lt-prizes">
              {prizes.map((p, i) => (
                <PrizeRow key={p.id ?? `n${i}`} d={p} index={i} count={prizes.length}
                  onChange={(d) => setPrizes(prizes.map((x, j) => (j === i ? d : x)))}
                  onMove={(dir) => move(i, dir)} onRemove={() => setPrizes(prizes.filter((_, j) => j !== i))} />
              ))}
            </div>
          ) : <Empty title="还没有奖品" description="最多 8 个，空着的格子显示「谢谢参与」" icon={<Gift size={22} />} />}
          <div className="lt-note">流量奖品抵扣用户本期已用流量，不增加流量上限（用户端会明确提示）；会员天数直接延长到期时间；余额直接到账；优惠码每次中奖生成一个只能用 1 次的专属码。库存用完的奖品会变成「谢谢参与」。</div>
        </Card>
        <div className="lt-save">
          {dirty && <span className="muted small">有未保存的修改</span>}
          <Button icon={<Save size={15} />} loading={saving} disabled={!dirty || !sumOk} onClick={save}>保存设置</Button>
        </div>
      </div>
      <aside className="lt-config-side">
        <div className="act-preview-label">用户端预览</div>
        <GridPreview title={s.title} prizes={prizes} settings={s} />
      </aside>
    </div>
  );
}

export default function LotteryPage() {
  const stats = useAsync((signal) => api.get<{ data: Stats }>('/lottery/stats', { signal }).then((r) => r.data), []);
  const st = stats.data;
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [kw, setKw] = useState('');
  const q = useDebounced(kw);
  const [onlyWin, setOnlyWin] = useState(true);
  const params = { keyword: q.trim() || undefined, only_win: onlyWin ? 1 : undefined, page, page_size: pageSize };
  const { data, loading } = useAsync((signal) => api.get<{ data: RecordRow[]; total: number }>('/lottery/records', { params, signal }), [JSON.stringify(params)]);

  const columns: Column<RecordRow>[] = [
    { key: 'user', title: '用户', primary: true, render: (r) => <Link to={`/users?q=${encodeURIComponent(r.email ?? String(r.user_id))}`} className="ellipsis" style={{ maxWidth: 240 }}>{r.email ?? `#${r.user_id}`}</Link> },
    { key: 'prize', title: '奖品', render: (r) => (r.prize_id ? <b>{r.name}</b> : <span className="muted">谢谢参与</span>) },
    { key: 'detail', title: '发放结果', render: (r) => <span className="cell-sub" style={{ wordBreak: 'break-all' }}>{r.detail ?? '—'}</span> },
    {
      key: 'group', title: '分组', hideOnMobile: true,
      render: (r) => (
        <span className="nowrap">
          {r.rate_group ? <Badge tone={r.rate_group.startsWith('trial') ? 'accent' : 'neutral'}>{GROUP_LABEL[r.rate_group] ?? r.rate_group}</Badge> : <span className="muted">—</span>}
          {r.is_test && <> <Badge tone="warning">测试</Badge></>}
        </span>
      ),
    },
    { key: 'free', title: '次数来源', hideOnMobile: true, render: (r) => <Badge tone={r.free ? 'neutral' : 'accent'}>{r.free ? '每日免费' : '额外机会'}</Badge> },
    { key: 'time', title: '时间', render: (r) => <span className="nowrap" title={formatDate(r.created_at)}>{formatRelative(r.created_at)}</span> },
  ];

  return (
    <>
      <PageHeader title="幸运抽奖" description="翻牌和九宫格两种玩法，共用次数和奖池：结果在服务器算，扣次数、扣库存、发奖在同一个事务里。只有订阅生效中的用户能抽。用户在「活动中心」看到入口。" />
      <div className="kpi-strip kpi-strip-4">
        <div className="kpi-mini"><span><Dices size={14} />今天抽奖</span><b>{st?.today_draws ?? '…'}</b><small className="kpi-mini-sub">累计 {st?.total_draws ?? '…'} 次</small></div>
        <div className="kpi-mini"><span><Users size={14} />今天参与人数</span><b>{st?.today_users ?? '…'}</b><small className="kpi-mini-sub">去重后的用户数</small></div>
        <div className="kpi-mini"><span><Trophy size={14} />今天中奖</span><b>{st?.today_wins ?? '…'}</b><small className="kpi-mini-sub">累计 {st?.total_wins ?? '…'} 个奖品</small></div>
        <div className="kpi-mini"><span><Ticket size={14} />未用的额外机会</span><b>{st?.chances_left ?? '…'}</b><small className="kpi-mini-sub">签到、下单、邀请送的</small></div>
      </div>
      <ConfigCard onSaved={() => stats.reload()} />
      <Card padded={false} title={<span style={{ padding: '0 4px' }}>抽奖记录</span>}>
        <div className="toolbar">
          <div className="search">
            <Search size={15} />
            <Input value={kw} onChange={(e) => { setKw(e.target.value); setPage(1); }} placeholder="按邮箱或用户 ID 搜索" />
          </div>
          <Switch checked={onlyWin} onChange={(v) => { setOnlyWin(v); setPage(1); }} label="只看中奖" />
          {q && <Button variant="ghost" size="sm" icon={<X size={14} />} onClick={() => { setKw(''); setPage(1); }}>清除搜索</Button>}
        </div>
        <DataTable columns={columns} rows={data?.data ?? []} rowKey={(r) => r.id} loading={loading}
          empty={<Empty title={q ? '没有匹配的记录' : '还没有人抽奖'} icon={<Dices size={22} />} />} />
        <Pagination page={page} pageSize={pageSize} total={data?.total ?? 0} onChange={(p, sz) => { setPage(p); setPageSize(sz); }} />
      </Card>
    </>
  );
}
