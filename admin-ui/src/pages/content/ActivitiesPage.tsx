import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowUpDown, Copy, Eye, Home, MessageSquareDot, MousePointerClick, Pencil, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { useAsync } from '../../lib/hooks';
import { usePlans } from '../../lib/catalog';
import { formatCents, formatDate, localInputToTs, tsToLocalInput } from '../../lib/format';
import { PERIODS } from '../../lib/types';
import { Badge, Button, Card, CheckItem, Empty, Field, Input, Menu, PageHeader, Segmented, Select, Spinner, Switch } from '../../components/ui';
import { Drawer, useFeedback } from '../../components/feedback';
import { MarkdownEditor, MarkdownView } from '../../components/Markdown';
import { SortList } from '../../components/SortList';
import {
  ACTION_LABEL, ACTIVITY_COLORS, AUDIENCE_LABEL, ActivityTicket, STATUS_META, TYPE_META, colorOf, leftText, statusAt,
  type Activity, type ActivityAction, type ActivityAudience, type ActivityType,
} from './activityShared';

interface CouponOption { id: number; name: string; code: string; type: number; value: number; show: boolean; started_at: number; ended_at: number }

const DURATIONS: Array<[string, number]> = [['3 天', 3], ['1 周', 7], ['2 周', 14], ['1 个月', 30]];
const BUY_PERIODS = PERIODS.filter((p) => p.legacy !== 'reset_price');

type Draft = Omit<Activity, 'id' | 'status' | 'effect' | 'views' | 'clicks' | 'sort' | 'created_at' | 'updated_at' | 'coupon'>;

function emptyDraft(): Draft {
  const now = Math.floor(Date.now() / 1000);
  const m = TYPE_META.coupon;
  return {
    title: '', subtitle: '', type: 'coupon', badge_value: m.badge[0], badge_unit: m.badge[1], color: m.color, img_url: '', content: '',
    start_at: now, end_at: now + 7 * 86400, show: true, home: true, popup: false, audience: 'all', plan_ids: [],
    action_type: m.action, action_text: m.actionText, action_value: '', action_period: null, coupon_id: null,
  };
}

function toDraft(a: Activity): Draft {
  return {
    title: a.title, subtitle: a.subtitle ?? '', type: a.type, badge_value: a.badge_value ?? '', badge_unit: a.badge_unit ?? '', color: a.color,
    img_url: a.img_url ?? '', content: a.content ?? '', start_at: a.start_at, end_at: a.end_at, show: a.show, home: a.home, popup: a.popup,
    audience: a.audience, plan_ids: a.plan_ids ?? [], action_type: a.action_type, action_text: a.action_text ?? '', action_value: a.action_value ?? '',
    action_period: a.action_period, coupon_id: a.coupon_id,
  };
}

/** 右侧手机预览：首页票券 + 活动详情 */
function PhonePreview({ d, coupon }: { d: Draft; coupon: CouponOption | null }) {
  const status = statusAt(d.start_at, d.end_at);
  const c = colorOf(d.color);
  const ticket = { ...d, status };
  const showCta = d.action_type !== 'none' && !!d.action_text;
  return (
    <div className="act-preview">
      <div className="act-preview-label">首页 · 限时活动</div>
      <div className="act-phone">
        <div className="act-phone-sec"><b>限时活动</b><span>活动中心 ›</span></div>
        <ActivityTicket a={ticket} compact sub={false} />
      </div>
      <div className="act-preview-label act-preview-detail-label">点开后的活动详情</div>
      <div className="act-phone act-phone-detail">
        <div className="act-cover" style={{ background: d.img_url ? `center / cover no-repeat url("${encodeURI(d.img_url)}"), ${c.bg}` : c.bg }}>
          <div className="act-cover-big">{d.badge_value}<small>{d.badge_unit}</small></div>
          <span className="act-cover-chip">{TYPE_META[d.type].label}</span>
          <div className="act-cover-title">{d.title || '活动标题'}</div>
          {d.subtitle && <div className="act-cover-sub">{d.subtitle}</div>}
        </div>
        <div className="act-detail-left"><span className={`act-ticket-left is-${status}`}>{status === 'ongoing' && d.end_at ? '距结束 ' : ''}{leftText(status, d.start_at, d.end_at)}</span></div>
        {coupon && <div className="act-code" style={{ borderColor: `${c.solid}73`, background: `${c.solid}0f` }}><div><small>活动优惠码</small><b style={{ color: c.solid }}>{coupon.code}</b></div><span style={{ color: c.solid }}>复制</span></div>}
        {d.content ? <MarkdownView source={d.content} className="act-rules" /> : <div className="act-rules muted small">（活动规则写在这里）</div>}
        {showCta && <div className="act-cta" style={{ background: c.bg }}>{d.action_type === 'plan' && coupon ? `${d.action_text}，自动填入优惠码` : d.action_text}</div>}
      </div>
      {d.popup && <div className="act-preview-note"><MessageSquareDot size={14} />打开用户端时会弹出这张卡，每人只弹一次</div>}
    </div>
  );
}

function ActivityForm({ activity, onClose, onSaved }: { activity: Activity | null; onClose: () => void; onSaved: () => void }) {
  const fb = useFeedback();
  const plans = usePlans();
  const { data: coupons } = useAsync((signal) => api.get<{ data: CouponOption[] }>('/activity/coupons', { signal }).then((r) => r.data), []);
  const [d, setD] = useState<Draft>(() => (activity ? toDraft(activity) : emptyDraft()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const isNew = !activity || activity.id === 0;

  const pickType = (t: ActivityType) => {
    const m = TYPE_META[t];
    const prev = TYPE_META[d.type];
    // 只替换还停留在上一个类型默认值的字段，用户改过的保留
    setD((x) => ({
      ...x,
      type: t,
      color: x.color === prev.color ? m.color : x.color,
      badge_value: !x.badge_value || x.badge_value === prev.badge[0] ? m.badge[0] : x.badge_value,
      badge_unit: !x.badge_unit || x.badge_unit === prev.badge[1] ? m.badge[1] : x.badge_unit,
      action_type: x.action_type === prev.action ? m.action : x.action_type,
      action_text: !x.action_text || x.action_text === prev.actionText ? m.actionText : x.action_text,
    }));
  };

  const coupon = (coupons ?? []).find((c) => c.id === d.coupon_id) ?? null;
  const couponWarn = coupon && (
    !coupon.show ? '这张优惠券已停用，用户下单时会提示不可用。'
      : coupon.ended_at < (d.end_at ?? Infinity) ? `优惠券 ${formatDate(coupon.ended_at)} 就过期了，比活动早结束。`
        : coupon.started_at > d.start_at ? `优惠券 ${formatDate(coupon.started_at)} 才生效，比活动晚开始。` : '');

  const submit = async () => {
    if (!d.title.trim()) return setError('请填写活动标题');
    if (d.end_at && d.end_at <= d.start_at) return setError('结束时间要晚于开始时间');
    if (d.action_type !== 'none' && !d.action_text?.trim()) return setError('请填写按钮文字');
    if (d.action_type === 'url' && !/^https?:\/\//.test(d.action_value ?? '')) return setError('请填写以 http:// 或 https:// 开头的链接');
    setBusy(true);
    setError('');
    try {
      await api.post('/activity/save', {
        ...(!isNew ? { id: activity!.id } : {}),
        ...d,
        title: d.title.trim(),
        subtitle: d.subtitle?.trim() || null,
        badge_value: d.badge_value?.trim() || null,
        badge_unit: d.badge_unit?.trim() || null,
        img_url: d.img_url?.trim() || null,
        content: d.content?.trim() || null,
        action_text: d.action_type === 'none' ? null : d.action_text?.trim(),
        action_value: d.action_value?.trim() || null,
        plan_ids: d.plan_ids?.length ? d.plan_ids : null,
      });
      fb.success(isNew ? '活动已创建' : '活动已保存');
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer open title={isNew ? (activity ? '复制活动' : '新建活动') : '编辑活动'} subtitle={!isNew ? `#${activity!.id}` : undefined} onClose={onClose} width={1120}
      footer={<><Button variant="ghost" onClick={onClose}>取消</Button><Button variant="primary" loading={busy} onClick={submit}>{isNew ? '创建活动' : '保存'}</Button></>}
    >
      <div className="act-editor">
        <form className="form-grid" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <div className="form-section">活动内容</div>
          <Field label="活动类型" full group>
            <Segmented value={d.type} onChange={pickType} options={(Object.keys(TYPE_META) as ActivityType[]).map((t) => ({ value: t, label: <span className="row" style={{ gap: 5 }}>{TYPE_META[t].icon}{TYPE_META[t].label}</span> }))} />
          </Field>
          <Field label="标题" required full>
            <Input value={d.title} onChange={(e) => set('title', e.target.value)} maxLength={64} placeholder="例如：年付限时 8 折" autoFocus={isNew} />
          </Field>
          <Field label="副标题" full hint="一句话说清楚怎么参加，显示在活动中心和详情里">
            <Input value={d.subtitle ?? ''} onChange={(e) => set('subtitle', e.target.value)} maxLength={128} placeholder="例如：全部套餐年付可用，每人限 1 次" />
          </Field>
          <Field label="票券大字" hint="最多 8 个字，如「8」「×2」「1.5」">
            <Input value={d.badge_value ?? ''} onChange={(e) => set('badge_value', e.target.value)} maxLength={8} />
          </Field>
          <Field label="大字下的小字" hint="如「折」「返佣」「倍」">
            <Input value={d.badge_unit ?? ''} onChange={(e) => set('badge_unit', e.target.value)} maxLength={8} />
          </Field>
          <Field label="配色" full group>
            <div className="act-swatches" role="radiogroup" aria-label="配色">
              {ACTIVITY_COLORS.map((c) => (
                <button key={c.key} type="button" role="radio" aria-checked={d.color === c.key} className={`act-swatch${d.color === c.key ? ' is-active' : ''}`} style={{ background: c.bg }} onClick={() => set('color', c.key)} title={c.label}>
                  <span className="sr-only">{c.label}</span>
                </button>
              ))}
            </div>
          </Field>
          <Field label="详情页配图" full hint="可选。填了会盖在详情页顶部的渐变上，建议 3:1 横图">
            <Input value={d.img_url ?? ''} onChange={(e) => set('img_url', e.target.value)} placeholder="https://example.com/banner.jpg" />
          </Field>
          <Field label="活动规则" full group>
            <MarkdownEditor label="活动规则" rows={7} value={d.content ?? ''} onChange={(v) => set('content', v)} placeholder={'- 任意套餐选「年付」下单立享 8 折\n- 新购、续费都可以用，每个账号限 1 次'} />
          </Field>

          <div className="form-section">时间</div>
          <Field label="开始时间" required>
            <Input type="datetime-local" value={tsToLocalInput(d.start_at)} onChange={(e) => set('start_at', localInputToTs(e.target.value) ?? d.start_at)} />
          </Field>
          <Field label="结束时间" hint="留空表示长期有效">
            <Input type="datetime-local" value={tsToLocalInput(d.end_at)} onChange={(e) => set('end_at', localInputToTs(e.target.value))} />
          </Field>
          <div className="field-full row wrap" style={{ gap: 6 }}>
            <span className="muted small">从开始时间起：</span>
            {DURATIONS.map(([label, days]) => <button key={label} type="button" className="chip-btn" onClick={() => set('end_at', d.start_at + days * 86400)}>{label}</button>)}
            <button type="button" className="chip-btn" onClick={() => set('end_at', null)}>长期</button>
          </div>

          <div className="form-section">在哪里展示、给谁看</div>
          <div className="field field-full act-switches">
            <Switch checked={d.show} onChange={(v) => set('show', v)} label="在用户端显示" />
            <Switch checked={d.home} onChange={(v) => set('home', v)} label="在首页「限时活动」里展示" />
            <Switch checked={d.popup} onChange={(v) => set('popup', v)} label="打开用户端时弹窗（每人只弹一次）" />
          </div>
          <Field label="可见人群" full group>
            <Segmented value={d.audience} onChange={(v: ActivityAudience) => set('audience', v)} options={(Object.keys(AUDIENCE_LABEL) as ActivityAudience[]).map((k) => ({ value: k, label: AUDIENCE_LABEL[k] }))} />
          </Field>
          <Field label="只给这些套餐的用户看" full group hint="不勾选表示不限套餐；勾选后未订阅的用户也看不到">
            <div className="check-list">
              {plans.map((p) => <CheckItem key={p.id} label={p.name} checked={(d.plan_ids ?? []).includes(p.id)} onChange={(on) => set('plan_ids', on ? [...(d.plan_ids ?? []), p.id] : (d.plan_ids ?? []).filter((x) => x !== p.id))} />)}
            </div>
          </Field>

          <div className="form-section">按钮和优惠码</div>
          <Field label="按钮动作">
            <Select value={d.action_type} onChange={(e) => set('action_type', e.target.value as ActivityAction)}>
              {(Object.keys(ACTION_LABEL) as ActivityAction[]).map((k) => <option key={k} value={k}>{ACTION_LABEL[k]}</option>)}
            </Select>
          </Field>
          {d.action_type !== 'none' && (
            <Field label="按钮文字" required hint="最多 16 个字">
              <Input value={d.action_text ?? ''} onChange={(e) => set('action_text', e.target.value)} maxLength={16} />
            </Field>
          )}
          {d.action_type === 'plan' && (
            <>
              <Field label="直接打开哪个套餐" hint="不选则进入套餐列表让用户挑">
                <Select value={d.action_value ?? ''} onChange={(e) => set('action_value', e.target.value)}>
                  <option value="">套餐列表</option>
                  {plans.map((p) => <option key={p.id} value={String(p.id)}>{p.name}</option>)}
                </Select>
              </Field>
              <Field label="默认选中的周期">
                <Select value={d.action_period ?? ''} onChange={(e) => set('action_period', e.target.value || null)}>
                  <option value="">不指定</option>
                  {BUY_PERIODS.map((p) => <option key={p.legacy} value={p.legacy}>{p.label}</option>)}
                </Select>
              </Field>
            </>
          )}
          {d.action_type === 'url' && (
            <Field label="链接地址" required full>
              <Input value={d.action_value ?? ''} onChange={(e) => set('action_value', e.target.value)} placeholder="https://" />
            </Field>
          )}
          <Field label="关联优惠码" full hint="活动详情里会显示这个码；按钮是「去套餐页下单」时还会自动填进下单弹窗">
            <Select value={d.coupon_id ?? ''} onChange={(e) => set('coupon_id', e.target.value ? Number(e.target.value) : null)}>
              <option value="">不关联</option>
              {(coupons ?? []).map((c) => <option key={c.id} value={c.id}>{c.name} · {c.code}{c.show ? '' : '（已停用）'}</option>)}
            </Select>
          </Field>
          {couponWarn && <div className="field-full act-warn" role="status"><AlertTriangle size={15} />{couponWarn}</div>}
          {error && <div className="form-error field-full" role="alert">{error}</div>}
        </form>
        <PhonePreview d={d} coupon={coupon} />
      </div>
    </Drawer>
  );
}

type Filter = 'all' | 'ongoing' | 'upcoming' | 'ended' | 'hidden';

export default function ActivitiesPage() {
  const fb = useFeedback();
  const { data, loading, reload, setData } = useAsync((signal) => api.get<{ data: Activity[] }>('/activity/fetch', { signal }).then((r) => r.data), []);
  const list = useMemo(() => data ?? [], [data]);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<Activity | 'new' | null>(null);
  const [sorting, setSorting] = useState(false);

  const count = (f: Filter) => list.filter((a) => (f === 'all' ? true : f === 'hidden' ? !a.show : a.show && a.status === f)).length;
  const rows = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return list.filter((a) => {
      if (filter === 'hidden' ? a.show : filter !== 'all' && (!a.show || a.status !== filter)) return false;
      return !kw || a.title.toLowerCase().includes(kw) || (a.subtitle ?? '').toLowerCase().includes(kw) || (a.coupon?.code ?? '').toLowerCase().includes(kw);
    });
  }, [list, q, filter]);

  const toggleShow = async (a: Activity) => {
    setData(list.map((x) => (x.id === a.id ? { ...x, show: !a.show } : x)));
    try {
      await api.post('/activity/show', { id: a.id, show: !a.show });
      fb.success(a.show ? '已隐藏' : '已显示');
    } catch (e) {
      fb.error(e);
      reload();
    }
  };

  const drop = async (a: Activity) => {
    const ok = await fb.confirm({ title: `删除活动「${a.title}」？`, description: '删除后用户端立即看不到，浏览和点击数据也会一起删除。关联的优惠券不受影响。', confirmText: '删除', danger: true });
    if (!ok) return;
    try {
      await api.post('/activity/drop', { id: a.id });
      fb.success('已删除');
      reload();
    } catch (e) {
      fb.error(e);
    }
  };

  const duplicate = (a: Activity) => {
    const now = Math.floor(Date.now() / 1000);
    const len = a.end_at ? a.end_at - a.start_at : null;
    setEditing({ ...a, id: 0, title: `${a.title}（副本）`, show: false, start_at: now, end_at: len ? now + len : null });
  };

  return (
    <>
      <PageHeader
        title="活动管理"
        description="活动会以票券的样子出现在用户端首页「限时活动」和活动中心里。优惠本身由关联的优惠券、礼品卡或邀请规则生效。"
        actions={<>
          <Button icon={<ArrowUpDown size={16} />} onClick={() => setSorting(true)} disabled={list.length < 2}>调整顺序</Button>
          <Button variant="primary" icon={<Plus size={16} />} onClick={() => setEditing('new')}>新建活动</Button>
        </>}
      />
      {sorting ? (
        <SortList
          title="调整活动顺序（越靠前越先展示）"
          items={list}
          rowKey={(a) => a.id}
          render={(a) => <><span className="cell-main">{a.title}</span><Badge tone={STATUS_META[a.status].tone}>{STATUS_META[a.status].label}</Badge>{!a.show && <Badge>已隐藏</Badge>}</>}
          onClose={() => setSorting(false)}
          onSave={async (next) => {
            try {
              await api.post('/activity/sort', { ids: next.map((a) => a.id) });
              fb.success('顺序已保存');
              setSorting(false);
              reload();
            } catch (e) {
              fb.error(e);
            }
          }}
        />
      ) : (
        <Card padded={false}>
          <div className="toolbar">
            <div className="search">
              <Search size={15} />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索标题或优惠码" />
            </div>
            <Segmented size="sm" value={filter} onChange={setFilter} options={[
              { value: 'all', label: `全部 ${count('all')}` },
              { value: 'ongoing', label: `进行中 ${count('ongoing')}` },
              { value: 'upcoming', label: `未开始 ${count('upcoming')}` },
              { value: 'ended', label: `已结束 ${count('ended')}` },
              { value: 'hidden', label: `已隐藏 ${count('hidden')}` },
            ]} />
          </div>
          {loading && !data ? <Spinner /> : rows.length === 0 ? (
            <Empty
              title={q || filter !== 'all' ? '没有匹配的活动' : '还没有活动'}
              description={!q && filter === 'all' ? '新建一个活动，用户打开首页就能看到，比如「年付 8 折」「邀请返佣翻倍」。' : undefined}
              icon={<Sparkles size={22} />}
              action={!q && filter === 'all' ? <Button variant="primary" icon={<Plus size={16} />} onClick={() => setEditing('new')}>新建第一个活动</Button> : undefined}
            />
          ) : (
            <ul className="act-list">
              {rows.map((a) => (
                <li key={a.id} className={a.show ? '' : 'is-muted'}>
                  <button type="button" className="act-list-ticket" onClick={() => setEditing(a)} aria-label={`编辑 ${a.title}`}>
                    <ActivityTicket a={a} compact sub={false} />
                  </button>
                  <div className="act-list-main">
                    <div className="act-list-title">
                      <button type="button" className="link-btn" onClick={() => setEditing(a)}>{a.title}</button>
                      <Badge tone={STATUS_META[a.status].tone} dot>{STATUS_META[a.status].label}</Badge>
                      {!a.show && <Badge>已隐藏</Badge>}
                    </div>
                    <div className="act-list-meta">
                      <span>{formatDate(a.start_at)} – {a.end_at ? formatDate(a.end_at) : '长期'}</span>
                      <span>{AUDIENCE_LABEL[a.audience]}{a.plan_ids?.length ? ` · 限 ${a.plan_ids.length} 个套餐` : ''}</span>
                      {a.home && <span className="row" style={{ gap: 3 }}><Home size={12} />首页</span>}
                      {a.popup && <span className="row" style={{ gap: 3 }}><MessageSquareDot size={12} />弹窗</span>}
                      {a.coupon && <span className="tag-chip">券 {a.coupon.code}</span>}
                    </div>
                  </div>
                  <div className="act-list-stats">
                    <div><b>{a.views}</b><span><Eye size={12} />浏览</span></div>
                    <div><b>{a.clicks}</b><span><MousePointerClick size={12} />点按钮</span></div>
                    {a.coupon_id ? <div title={`${a.effect.users} 人用券`}><b>{a.effect.orders}</b><span>用券单 · {formatCents(a.effect.paid)}</span></div> : null}
                  </div>
                  <div className="act-list-actions">
                    <Switch checked={a.show} onChange={() => toggleShow(a)} label={<span className="sr-only">{a.title} 显示</span>} />
                    <Button size="sm" variant="ghost" icon={<Pencil size={14} />} onClick={() => setEditing(a)}>编辑</Button>
                    <Menu items={[
                      { label: '复制为新活动', icon: <Copy size={15} />, onClick: () => duplicate(a) },
                      { label: '删除', icon: <Trash2 size={15} />, danger: true, onClick: () => drop(a) },
                    ]} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      {editing && (
        <ActivityForm
          activity={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); reload(); }}
        />
      )}
    </>
  );
}
