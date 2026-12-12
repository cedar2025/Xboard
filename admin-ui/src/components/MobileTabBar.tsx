import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { LayoutDashboard, Menu as MenuIcon, Receipt, Ticket, Users } from 'lucide-react';
import { api, type Paged } from '../lib/api';
import { classNames } from '../lib/format';

const MOBILE_QUERY = '(max-width: 900px)';

/** 待回复工单数：只在手机宽度下请求，每分钟刷新一次（页面在后台时暂停） */
function useWaitingTickets(enabled: boolean): number {
  const [count, setCount] = useState(0);
  const onTickets = useLocation().pathname === '/tickets';
  useEffect(() => {
    if (!enabled) return;
    const ctrl = new AbortController();
    const load = () => {
      if (document.visibilityState !== 'visible') return;
      api
        .post<Paged<unknown>>('/ticket/fetch', { pageSize: 1, current: 1, filter: [{ id: 'status', value: [0] }, { id: 'reply_status', value: [0] }] }, { signal: ctrl.signal })
        .then((r) => setCount(Number(r.total) || 0))
        .catch(() => undefined);
    };
    load();
    const t = window.setInterval(load, 60_000);
    return () => {
      ctrl.abort();
      window.clearInterval(t);
    };
    // 进出工单页时也刷新一下（回复完离开就能看到新的数字）
  }, [enabled, onTickets]);
  return count;
}

/** 手机底部导航：常用页面一键直达，「更多」打开完整菜单 */
export function MobileTabBar({ onMore, moreActive }: { onMore: () => void; moreActive: boolean }) {
  const [mobile, setMobile] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia(MOBILE_QUERY).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(MOBILE_QUERY);
    const on = () => setMobile(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const waiting = useWaitingTickets(mobile);
  const { pathname } = useLocation();
  const tabs = [
    { to: '/', label: '仪表盘', icon: <LayoutDashboard size={21} /> },
    { to: '/users', label: '用户', icon: <Users size={21} /> },
    { to: '/orders', label: '订单', icon: <Receipt size={21} /> },
    { to: '/tickets', label: '工单', icon: <Ticket size={21} />, badge: waiting },
  ];
  const inTabs = tabs.some((t) => (t.to === '/' ? pathname === '/' : pathname.startsWith(t.to)));
  if (!mobile) return null;
  return (
    <nav className="tabbar" aria-label="常用页面">
      {tabs.map((t) => (
        <NavLink key={t.to} to={t.to} end={t.to === '/'} className={({ isActive }) => classNames('tabbar-item', isActive && !moreActive && 'is-active')}>
          <span className="tabbar-icon">
            {t.icon}
            {!!t.badge && <span className="tabbar-badge">{t.badge > 99 ? '99+' : t.badge}</span>}
          </span>
          <span>{t.label}</span>
        </NavLink>
      ))}
      <button type="button" className={classNames('tabbar-item', (moreActive || !inTabs) && 'is-active')} onClick={onMore} aria-label="更多页面">
        <span className="tabbar-icon"><MenuIcon size={21} /></span>
        <span>更多</span>
      </button>
    </nav>
  );
}
