import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleAlert, MailCheck, Mails, MailX, Search, X } from 'lucide-react';
import { api } from '../../lib/api';
import { useAsync, useDebounced } from '../../lib/hooks';
import { formatDate, formatRelative } from '../../lib/format';
import { Badge, Button, Card, Empty, Input, PageHeader, Select, Switch } from '../../components/ui';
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

export default function MailLogPage() {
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
      <PageHeader title="邮件记录" description="每一封系统邮件（验证码、到期提醒、群发等）的发送结果。邮件服务器在「系统配置 → 邮件」里设置。" />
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
    </>
  );
}
