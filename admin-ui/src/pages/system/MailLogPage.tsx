import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarClock, CircleAlert, MailCheck, Mails, MailX, Search, X } from 'lucide-react';
import { api } from '../../lib/api';
import { useAsync, useDebounced } from '../../lib/hooks';
import { formatDate, formatRelative } from '../../lib/format';
import { Badge, Button, Card, Empty, Input, PageHeader, Segmented, Select, Spinner, Switch } from '../../components/ui';
import { useFeedback } from '../../components/feedback';
import { DataTable, Pagination, type Column } from '../../components/DataTable';

interface MailRow { id: number; email: string; subject: string; template_name: string; error: string | null; created_at: number }
interface MailStats {
  sent_24h: number; failed_24h: number; sent_7d: number; failed_7d: number;
  templates: Array<{ template_name: string; total: number; failed: number }>;
  last_error: { error: string; created_at: number } | null;
}

const TEMPLATE_LABEL: Record<string, string> = {
  verify: '邮箱验证码', notify: '通知 / 群发', remindExpire: '到期提醒', remindTraffic: '流量提醒', remindTrafficPlain: '流量提醒',
  mailLogin: '邮件登录', commissionEarned: '佣金到账', welcomeFirstOrder: '首单欢迎',
};
export function templateLabel(name: string) {
  const key = name.split('.').pop() ?? name;
  return TEMPLATE_LABEL[key] ?? name;
}

function ErrorText({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 80;
  return (
    <span className="mail-error">
      {open || !long ? text : `${text.slice(0, 80)}…`}
      {long && <button type="button" className="link-btn" onClick={(e) => { e.stopPropagation(); setOpen(!open); }}>{open ? '收起' : '展开'}</button>}
    </span>
  );
}


interface ScheduleRow { id: number; subject: string; content: string; scope: string; scope_text: string | null; send_at: number; status: number; sent_count: number; error: string | null; admin_email: string | null; created_at: number }
const SCHEDULE_STATUS: Record<number, { label: string; tone: 'info' | 'accent' | 'success' | 'neutral' | 'danger' }> = {
  0: { label: '待发送', tone: 'info' },
  1: { label: '发送中', tone: 'accent' },
  2: { label: '已发送', tone: 'success' },
  3: { label: '已取消', tone: 'neutral' },
  4: { label: '发送失败', tone: 'danger' },
};
const SCOPE_LABEL: Record<string, string> = { all: '全部用户', filtered: '按筛选条件', selected: '选中的用户' };

function ScheduleList({ state }: { state: ReturnType<typeof useSchedules> }) {
  const fb = useFeedback();
  const [openId, setOpenId] = useState<number | null>(null);
  const { data, loading, reload } = state;
  const cancel = async (r: ScheduleRow) => {
    const ok = await fb.confirm({ title: '取消定时群发', description: <>「{r.subject}」将不会发送。</>, confirmText: '取消发送', danger: true });
    if (!ok) return;
    try {
      await api.post('/mail/schedule/cancel', { id: r.id });
      fb.success('已取消');
      reload();
    } catch (e) {
      fb.error(e);
    }
  };
  if (!data) return loading ? <Spinner /> : <Empty title="加载失败" />;
  if (!data.length) return <Card><Empty title="还没有定时群发" description="在「用户管理」里选好用户，点「发送邮件」，发送时间选「定时发送」" icon={<CalendarClock size={22} />} /></Card>;
  return (
    <ul className="schedule-list">
      {data.map((r) => (
        <li key={r.id} className={`schedule-item${r.status === 0 ? ' is-pending' : ''}`}>
          <div className="schedule-when">
            <b>{formatDate(r.send_at).slice(5)}</b>
            <span>{r.status === 0 ? (r.send_at > Date.now() / 1000 ? `${formatCountdown(r.send_at)}后` : '即将发送') : formatDate(r.send_at).slice(0, 4)}</span>
          </div>
          <div className="schedule-main">
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <span className="schedule-subject">{r.subject}</span>
              <Badge tone={SCHEDULE_STATUS[r.status]?.tone ?? 'neutral'}>{SCHEDULE_STATUS[r.status]?.label ?? r.status}</Badge>
            </div>
            <div className="cell-sub">
              收件人：{r.scope_text || SCOPE_LABEL[r.scope] || r.scope}{r.status === 2 ? ` · 已排队 ${r.sent_count} 封` : ''}{r.admin_email ? ` · ${r.admin_email} 创建` : ''}
            </div>
            {r.error && <div className="mail-error">{r.error}</div>}
            {openId === r.id && <pre className="schedule-content">{r.content}</pre>}
          </div>
          <div className="schedule-actions">
            <Button size="sm" variant="ghost" onClick={() => setOpenId(openId === r.id ? null : r.id)}>{openId === r.id ? '收起' : '内容'}</Button>
            {r.status === 0 && <Button size="sm" variant="danger-ghost" onClick={() => cancel(r)}>取消</Button>}
          </div>
        </li>
      ))}
    </ul>
  );
}

function formatCountdown(ts: number) {
  const s = ts - Math.floor(Date.now() / 1000);
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} 分钟`;
  if (s < 86400) return `${Math.floor(s / 3600)} 小时`;
  return `${Math.floor(s / 86400)} 天`;
}

function useSchedules() {
  return useAsync((signal) => api.get<{ data: ScheduleRow[] }>('/mail/schedule/fetch', { signal }).then((r) => r.data), []);
}

export default function MailLogPage() {
  const [sp, setSp] = useSearchParams();
  const view = sp.get('view') === 'schedule' ? 'schedule' : 'log';
  const schedules = useSchedules();
  const pendingCount = (schedules.data ?? []).filter((r) => r.status === 0).length;
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [email, setEmail] = useState('');
  const q = useDebounced(email);
  const [template, setTemplate] = useState('');
  const [failed, setFailed] = useState(false);
  const params = { email: q.trim() || undefined, template_name: template || undefined, failed: failed ? 1 : undefined, current: page, pageSize };
  const { data, loading } = useAsync((signal) => api.get<{ data: MailRow[]; total: number }>('/mail/log/fetch', { params, signal }), [JSON.stringify(params)]);
  const stats = useAsync((signal) => api.get<{ data: MailStats }>('/mail/log/stats', { signal }).then((r) => r.data), []);
  const s = stats.data;
  const rate = (f: number, t: number) => (t ? `${((f / t) * 100).toFixed(f && f / t < 0.1 ? 1 : 0)}%` : '—');

  const columns: Column<MailRow>[] = [
    { key: 'email', title: '收件人', primary: true, render: (r) => <Link to={`/users?q=${encodeURIComponent(r.email)}`} className="ellipsis" style={{ maxWidth: 240 }}>{r.email}</Link> },
    { key: 'subject', title: '主题', render: (r) => <span className="stack" style={{ gap: 2, minWidth: 0 }}><span className="ellipsis" style={{ maxWidth: 320 }} title={r.subject}>{r.subject}</span><span className="cell-sub">{templateLabel(r.template_name)}</span></span> },
    { key: 'status', title: '结果', render: (r) => (r.error ? <span className="stack" style={{ gap: 4, alignItems: 'flex-start' }}><Badge tone="danger">发送失败</Badge><ErrorText text={r.error} /></span> : <Badge tone="success">已发送</Badge>) },
    { key: 'time', title: '时间', render: (r) => <span className="nowrap" title={formatDate(r.created_at)}>{formatRelative(r.created_at)}</span> },
  ];
  const filtered = !!(q || template || failed);

  return (
    <>
      <PageHeader
        title="邮件记录"
        description="每一封系统邮件（验证码、到期提醒、群发等）的发送结果，以及定好时间的群发。邮件服务器在「系统配置 → 邮件」里设置。"
        actions={<Segmented value={view} onChange={(v) => setSp(v === 'log' ? {} : { view: v })} options={[{ value: 'log', label: '发送记录' }, { value: 'schedule', label: pendingCount ? `定时群发 · ${pendingCount}` : '定时群发' }]} />}
      />
      {view === 'schedule' ? <ScheduleList state={schedules} /> : (<>
      <div className="kpi-strip kpi-strip-4">
        <div className="kpi-mini"><span><Mails size={14} />近 24 小时发送</span><b>{s?.sent_24h ?? '…'}</b><small className="kpi-mini-sub">近 7 天 {s?.sent_7d ?? '…'} 封</small></div>
        <button type="button" className={`kpi-mini${s?.failed_24h ? ' is-danger' : ''}${failed ? ' is-active' : ''}`} onClick={() => { setFailed(!failed); setPage(1); }}>
          <span><MailX size={14} />近 24 小时失败</span><b>{s?.failed_24h ?? '…'}</b><small className="kpi-mini-sub">失败率 {s ? rate(s.failed_24h, s.sent_24h) : '…'}</small>
        </button>
        <div className={`kpi-mini${s?.failed_7d ? ' is-warning' : ''}`}><span><MailCheck size={14} />近 7 天失败</span><b>{s?.failed_7d ?? '…'}</b><small className="kpi-mini-sub">失败率 {s ? rate(s.failed_7d, s.sent_7d) : '…'}</small></div>
        <div className="kpi-mini"><span><CircleAlert size={14} />最近一次失败</span><b className="kpi-mini-text">{s?.last_error ? formatRelative(s.last_error.created_at) : s ? '没有' : '…'}</b><small className="kpi-mini-sub ellipsis" title={s?.last_error?.error}>{s?.last_error?.error ?? ' '}</small></div>
      </div>
      {!!s?.templates.length && (
        <div className="tpl-chips">
          {s.templates.map((t) => (
            <button key={t.template_name} type="button" className={`tpl-chip${template === t.template_name ? ' is-active' : ''}`} onClick={() => { setTemplate(template === t.template_name ? '' : t.template_name); setPage(1); }}>
              {templateLabel(t.template_name)}<b>{t.total}</b>{t.failed > 0 && <em>{t.failed} 失败</em>}
            </button>
          ))}
          <span className="muted small">近 7 天，点一下按类型筛选</span>
        </div>
      )}
      <Card padded={false}>
        <div className="toolbar">
          <div className="search">
            <Search size={15} />
            <Input value={email} onChange={(e) => { setEmail(e.target.value); setPage(1); }} placeholder="按收件邮箱搜索" />
          </div>
          <Select value={template} onChange={(e) => { setTemplate(e.target.value); setPage(1); }} aria-label="邮件类型" style={{ width: 150 }}>
            <option value="">全部类型</option>
            {(s?.templates ?? []).map((t) => <option key={t.template_name} value={t.template_name}>{templateLabel(t.template_name)}</option>)}
          </Select>
          <Switch checked={failed} onChange={(v) => { setFailed(v); setPage(1); }} label="只看失败" />
          {filtered && <Button variant="ghost" size="sm" icon={<X size={14} />} onClick={() => { setEmail(''); setTemplate(''); setFailed(false); setPage(1); }}>清除筛选</Button>}
        </div>
        <DataTable columns={columns} rows={data?.data ?? []} rowKey={(r) => r.id} loading={loading} rowClassName={(r) => (r.error ? 'is-alert' : undefined)}
          empty={<Empty title={filtered ? '没有匹配的记录' : '还没有发过邮件'} icon={<Mails size={22} />} />} />
        <Pagination page={page} pageSize={pageSize} total={data?.total ?? 0} onChange={(p, sz) => { setPage(p); setPageSize(sz); }} />
      </Card>
      </>)}
    </>
  );
}
