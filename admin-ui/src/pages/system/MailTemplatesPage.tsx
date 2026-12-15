import { useEffect, useMemo, useRef, useState } from 'react';
import { Mail, RotateCcw, Save, Send } from 'lucide-react';
import { api, getSettings } from '../../lib/api';
import { useAsync } from '../../lib/hooks';
import { formatDate } from '../../lib/format';
import type { MailTemplateDetail, MailTemplateSummary } from '../../lib/types';
import { Badge, Button, Card, Empty, Field, Input, PageHeader, Segmented, Select, Spinner } from '../../components/ui';
import { usePlans } from '../../lib/catalog';
import { Modal, useFeedback } from '../../components/feedback';

const VAR_DESC: Record<string, [string, string]> = {
  name: ['站点名称', ''],
  url: ['站点网址', 'https://example.com'],
  code: ['验证码', '123456'],
  content: ['通知内容', '这是一封测试通知邮件。'],
  link: ['登录链接', 'https://example.com/login?token=test-token'],
  plan_name: ['套餐名称', '月付50G'],
  transfer: ['套餐流量', '50G'],
  coupon_code: ['升级优惠码', 'TRIALUP8'],
  coupon_desc: ['优惠力度', '8 折'],
  coupon_expire: ['优惠码有效期', '2027-01-31'],
  price_text: ['升级价格说明', '月付50G ¥18.88/月，用码后首月 ¥15.10'],
};

/** 体验包升级邮件（两个模板）共用的设置 */
const TRIAL_TEMPLATES = ['trialUpgrade', 'remindExpireTrial'];
interface TrialUpgradeStatus {
  coupon: string; plan_id: number; trial_plan_id: number; valid: boolean; problem: string | null;
  coupon_expire: number | null; coupon_desc: string | null; price_text: string;
}

function TrialUpgradeSettings() {
  const fb = useFeedback();
  const plans = usePlans();
  const { data, reload } = useAsync((signal) => api.get<{ data: TrialUpgradeStatus }>('/mail/template/trial-upgrade', { signal }).then((r) => r.data), []);
  const [coupon, setCoupon] = useState('');
  const [planId, setPlanId] = useState('0');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!data) return;
    setCoupon(data.coupon);
    setPlanId(String(data.plan_id));
  }, [data]);
  if (!data) return <Spinner />;
  const dirty = coupon.trim().toUpperCase() !== data.coupon || planId !== String(data.plan_id);
  const save = async () => {
    setBusy(true);
    try {
      await api.post('/mail/template/trial-upgrade', { coupon: coupon.trim(), plan_id: Number(planId) });
      fb.success('已保存');
      reload();
    } catch (e) {
      fb.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mail-trial">
      <div className="mail-trial-head">
        <b>体验包升级设置</b>
        {data.valid
          ? <Badge tone="success">码可用{data.coupon_expire ? ` · 到期 ${formatDate(data.coupon_expire, false)}` : ' · 长期有效'}</Badge>
          : <Badge tone="warning">{data.problem}，体验包用户收到的是不带码的普通版</Badge>}
      </div>
      <div className="form-grid">
        <Field label="升级优惠码" hint="发信时校验：存在、启用、未过期、有剩余次数才带码；留空则不带码">
          <Input value={coupon} onChange={(e) => setCoupon(e.target.value)} placeholder="TRIALUP8" aria-label="升级优惠码" />
        </Field>
        <Field label="升级目标套餐" hint="邮件里写这个套餐的月付原价和用码后价格；不选就不写价格">
          <Select value={planId} onChange={(e) => setPlanId(e.target.value)} aria-label="升级目标套餐">
            <option value="0">不写价格</option>
            {plans.map((p) => <option key={p.id} value={p.id}>{p.name}（#{p.id}）</option>)}
          </Select>
        </Field>
      </div>
      <div className="mail-trial-foot">
        <span className="small muted">
          {data.trial_plan_id ? '只发给当前套餐是体验包的用户；月付用户仍收普通版。' : '还没在「邀请奖励 → 奖励规则设置」里选体验包套餐，这两封邮件不会发。'}
          {data.valid && data.price_text ? ` 当前价格说明：${data.price_text}` : ''}
        </span>
        <Button size="sm" variant="primary" loading={busy} disabled={!dirty} onClick={save}>保存设置</Button>
      </div>
    </div>
  );
}

function sample(v: string): string {
  if (v === 'name') return getSettings().title || 'Xboard';
  if (v === 'url') return window.location.origin;
  return VAR_DESC[v]?.[1] ?? `{{${v}}}`;
}

/** 预览：把 {{var}} 换成示例值，与后端发测试邮件用的示例一致 */
function renderPreview(html: string): string {
  return html.replace(/\{\{\s*([a-zA-Z_]+)\s*\}\}/g, (_, v: string) => sample(v));
}

function TestModal({ name, onClose }: { name: string; onClose: () => void }) {
  const fb = useFeedback();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      await api.post('/mail/template/test', { name, ...(email.trim() ? { email: email.trim() } : {}) });
      fb.success('测试邮件已发送');
      onClose();
    } catch (e) {
      fb.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open title="发送测试邮件" subtitle="用示例数据渲染当前已保存的模板" onClose={onClose} width={460}
      footer={<><Button variant="ghost" onClick={onClose}>取消</Button><Button variant="primary" icon={<Send size={15} />} loading={busy} onClick={send}>发送</Button></>}
    >
      <form onSubmit={(e) => { e.preventDefault(); send(); }}>
        <Field label="收件邮箱" hint="留空则发到当前管理员邮箱">
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" autoFocus />
        </Field>
      </form>
    </Modal>
  );
}

function TemplateEditor({ name, onChanged, onDirty }: { name: string; onChanged: () => void; onDirty: (d: boolean) => void }) {
  const fb = useFeedback();
  const { data, loading, reload } = useAsync((signal) => api.get<{ data: MailTemplateDetail }>('/mail/template/get', { params: { name }, signal }).then((r) => r.data), [name]);
  const [subject, setSubject] = useState('');
  const [content, setContent] = useState('');
  const [view, setView] = useState<'split' | 'code' | 'preview'>('split');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [testing, setTesting] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!data) return;
    setSubject(data.subject);
    setContent(data.content);
    setError('');
  }, [data]);

  const dirty = !!data && (subject !== data.subject || content !== data.content);
  useEffect(() => { onDirty(dirty); }, [dirty, onDirty]);
  const missing = useMemo(() => (data?.required_vars ?? []).filter((v) => !new RegExp(`\\{\\{\\s*${v}\\s*\\}\\}`).test(content)), [data, content]);
  const preview = useMemo(() => renderPreview(content), [content]);

  const insert = (v: string) => {
    const el = ref.current;
    const token = `{{${v}}}`;
    if (!el) return setContent((c) => c + token);
    const a = el.selectionStart ?? content.length;
    const b = el.selectionEnd ?? content.length;
    setContent(content.slice(0, a) + token + content.slice(b));
    requestAnimationFrame(() => { el.focus(); el.selectionStart = el.selectionEnd = a + token.length; });
  };

  const save = async () => {
    if (!subject.trim()) return setError('请填写邮件主题');
    if (missing.length) return setError(`模板缺少必须的占位符：${missing.map((v) => `{{${v}}}`).join('、')}`);
    setBusy(true);
    setError('');
    try {
      await api.post('/mail/template/save', { name, subject, content });
      fb.success('模板已保存');
      reload();
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败');
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    const ok = await fb.confirm({ title: '恢复默认模板？', description: '自定义的内容会被删除，恢复为系统默认模板。', confirmText: '恢复默认', danger: true });
    if (!ok) return;
    try {
      await api.post('/mail/template/reset', { name });
      fb.success('已恢复默认模板');
      reload();
      onChanged();
    } catch (e) {
      fb.error(e);
    }
  };

  if (loading && !data) return <Spinner />;
  if (!data) return <Empty title="模板加载失败" action={<Button onClick={reload}>重试</Button>} />;
  const vars = [...data.required_vars, ...data.optional_vars];

  return (
    <div className="mail-editor">
      <div className="mail-editor-head">
        <div>
          <h2 className="card-title">{data.label}</h2>
          <span className="small muted">{data.customized ? '已自定义，覆盖系统默认模板' : '正在使用系统默认模板，保存后即覆盖'}</span>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {data.customized && <Button size="sm" variant="ghost" icon={<RotateCcw size={14} />} onClick={reset}>恢复默认</Button>}
          <Button size="sm" icon={<Send size={14} />} disabled={dirty} title={dirty ? '请先保存修改' : undefined} onClick={() => setTesting(true)}>发送测试</Button>
          <Button size="sm" variant="primary" icon={<Save size={14} />} loading={busy} disabled={!dirty} onClick={save}>保存</Button>
        </div>
      </div>
      <Field label="邮件主题" required>
        <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="支持 {{name}} 等占位符" />
      </Field>
      <div className="mail-vars" role="group" aria-label="可用占位符">
        <span className="field-label">点击插入占位符</span>
        {vars.map((v) => {
          const required = data.required_vars.includes(v);
          return (
            <button key={v} type="button" className={`var-chip${required ? ' is-required' : ''}${missing.includes(v) ? ' is-missing' : ''}`} onClick={() => insert(v)} title={`${VAR_DESC[v]?.[0] ?? v}${required ? '（必须包含）' : ''}`}>
              {`{{${v}}}`}{required && <b>*</b>}
              <span>{VAR_DESC[v]?.[0] ?? ''}</span>
            </button>
          );
        })}
      </div>
      <div className="mail-split-bar">
        <span className="field-label">模板内容（HTML）</span>
        <Segmented size="sm" value={view} onChange={setView} options={[{ value: 'code', label: '代码' }, { value: 'split', label: '分栏' }, { value: 'preview', label: '预览' }]} />
      </div>
      <div className={`mail-split mail-view-${view}`}>
        {view !== 'preview' && (
          <textarea ref={ref} className="input textarea mono mail-code" aria-label="模板内容" spellCheck={false} value={content} onChange={(e) => setContent(e.target.value)} />
        )}
        {view !== 'code' && (
          // 预览放进没有任何权限的沙箱 iframe，模板里的脚本不会执行
          <iframe className="mail-preview" title="邮件预览" sandbox="" srcDoc={preview} />
        )}
      </div>
      {error && <div className="form-error" role="alert">{error}</div>}
      {testing && <TestModal name={name} onClose={() => setTesting(false)} />}
    </div>
  );
}

export default function MailTemplatesPage() {
  const fb = useFeedback();
  const { data, loading, reload } = useAsync((signal) => api.get<{ data: MailTemplateSummary[] }>('/mail/template/list', { signal }).then((r) => r.data ?? []), []);
  const list = data ?? [];
  const [active, setActive] = useState<string>('verify');
  const [dirty, setDirty] = useState(false);

  const pick = async (name: string) => {
    if (name === active) return;
    if (dirty && !(await fb.confirm({ title: '放弃未保存的修改？', description: '当前模板有未保存的修改，切换后会丢失。', confirmText: '放弃并切换', danger: true }))) return;
    setDirty(false);
    setActive(name);
  };

  return (
    <>
      <PageHeader title="邮件模板" description="自定义系统发出的各类邮件。没有自定义的模板使用系统默认内容。SMTP 发信配置在「系统配置 → 邮件」。" />
      <div className="split-layout mail-layout">
        <Card padded={false}>
          <div className="category-head">模板</div>
          {loading && !data ? <Spinner /> : (
            <ul className="category-list">
              {list.map((t) => (
                <li key={t.name}>
                  <button type="button" className={t.name === active ? 'is-active' : undefined} onClick={() => pick(t.name)}>
                    <Mail size={15} />
                    <span>
                      {t.label}
                      <small className="mail-sub">{t.customized ? `已自定义 · ${formatDate(t.updated_at, false)}` : '默认模板'}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          {TRIAL_TEMPLATES.includes(active) && <TrialUpgradeSettings />}
          <TemplateEditor key={active} name={active} onChanged={reload} onDirty={setDirty} />
        </Card>
      </div>
    </>
  );
}
