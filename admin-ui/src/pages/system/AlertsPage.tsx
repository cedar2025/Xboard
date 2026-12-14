import { useNavigate } from 'react-router-dom';
import { BellRing, ChevronRight, CircleAlert, Info, RefreshCw, ShieldCheck, TriangleAlert } from 'lucide-react';
import { api } from '../../lib/api';
import { useAsync } from '../../lib/hooks';
import { Button, Card, Empty, PageHeader, Spinner } from '../../components/ui';

export interface Alert { key: string; level: 'danger' | 'warning' | 'info'; title: string; detail: string; count: number; link: string | null; items: string[] }

const LEVEL = {
  danger: { label: '紧急', icon: <CircleAlert size={20} /> },
  warning: { label: '注意', icon: <TriangleAlert size={20} /> },
  info: { label: '待办', icon: <Info size={20} /> },
};

export function useAlerts() {
  return useAsync((signal) => api.get<{ data: Alert[] }>('/alert/fetch', { signal }).then((r) => r.data), []);
}

export default function AlertsPage() {
  const navigate = useNavigate();
  const { data, loading, error, reload } = useAlerts();
  const counts = { danger: 0, warning: 0, info: 0 };
  (data ?? []).forEach((a) => { counts[a.level]++; });

  return (
    <>
      <PageHeader
        title="告警中心"
        description="定时任务、队列、节点、邮件、工单等需要你处理的问题汇总在这里，每分钟刷新一次。节点掉线还会通过 Telegram 通知。"
        actions={<Button icon={<RefreshCw size={15} />} onClick={reload} loading={loading}>刷新</Button>}
      />
      {!data ? (loading ? <Spinner /> : <Empty title="加载失败" description={error ? String(error) : undefined} action={<Button onClick={reload}>重试</Button>} />) : !data.length ? (
        <Card><Empty title="一切正常" description="定时任务、队列、节点、邮件和工单都没有需要处理的问题" icon={<ShieldCheck size={24} />} /></Card>
      ) : (
        <>
          <div className="alert-summary">
            {(['danger', 'warning', 'info'] as const).map((l) => (
              <span key={l} className={`alert-count alert-${l}${counts[l] ? '' : ' is-zero'}`}>{LEVEL[l].icon}{LEVEL[l].label}<b>{counts[l]}</b></span>
            ))}
          </div>
          <ul className="alert-list">
            {data.map((a) => (
              <li key={a.key} className={`alert-item alert-${a.level}`}>
                <span className="alert-icon">{LEVEL[a.level].icon}</span>
                <div className="alert-main">
                  <div className="alert-title">{a.title}</div>
                  {a.detail && <div className="alert-detail">{a.detail}</div>}
                  {!!a.items.length && (
                    <ul className="alert-items">
                      {a.items.slice(0, 8).map((it) => <li key={it}>{it}</li>)}
                      {a.items.length > 8 && <li className="muted">等 {a.items.length} 个</li>}
                    </ul>
                  )}
                </div>
                {a.link && <Button size="sm" variant={a.level === 'danger' ? 'primary' : 'secondary'} onClick={() => navigate(a.link!)}>去处理<ChevronRight size={14} /></Button>}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/** 仪表盘顶部横幅：只在有紧急或注意级别告警时出现 */
export function AlertBanner() {
  const navigate = useNavigate();
  const { data } = useAlerts();
  const serious = (Array.isArray(data) ? data : []).filter((a) => a.level !== 'info');
  if (!serious.length) return null;
  const danger = serious.some((a) => a.level === 'danger');
  return (
    <button type="button" className={`alert-banner alert-${danger ? 'danger' : 'warning'}`} onClick={() => navigate('/alerts')}>
      <BellRing size={17} />
      <span className="alert-banner-text"><b>{serious.length} 项需要处理</b>{serious.map((a) => a.title).join('、')}</span>
      <span className="alert-banner-go">查看<ChevronRight size={15} /></span>
    </button>
  );
}
