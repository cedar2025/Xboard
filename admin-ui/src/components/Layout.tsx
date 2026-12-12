import { useEffect, useMemo, useRef, useState, type ReactNode, type TouchEvent } from 'react';
import { NavLink, useLocation, useNavigationType } from 'react-router-dom';
import { ArrowLeftRight, Check, ChevronRight, ExternalLink, LogOut, Menu as MenuIcon, Palette, Search, X } from 'lucide-react';
import { buildNav, legacyUrl } from '../nav';
import { getSettings } from '../lib/api';
import { useAuth } from '../lib/auth';
import { THEMES, useTheme } from '../lib/theme';
import { classNames } from '../lib/format';
import { Avatar, Menu } from './ui';
import { CommandPalette } from './CommandPalette';
import { useOverlay } from '../lib/overlay';
import { MobileTabBar } from './MobileTabBar';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

export function Layout({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const location = useLocation();
  const { profile, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const settings = getSettings();
  const nav = useMemo(() => buildNav(), []);

  useEffect(() => setMobileOpen(false), [location.pathname]);
  // 手机上的侧边菜单也是浮层：返回键关闭菜单而不是离开页面
  useOverlay(mobileOpen, () => setMobileOpen(false));
  useScrollRestore();

  // 侧边菜单向左滑动关闭
  const swipe = useRef<{ x: number; y: number; dx: number } | null>(null);
  const [swipeDx, setSwipeDx] = useState(0);
  const onSwipeStart = (e: TouchEvent) => {
    if (!mobileOpen) return;
    swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0 };
  };
  const onSwipeMove = (e: TouchEvent) => {
    const s = swipe.current;
    if (!s) return;
    const dx = e.touches[0].clientX - s.x;
    const dy = e.touches[0].clientY - s.y;
    // 主要是上下滑（滚动菜单）就不当成关闭手势
    if (s.dx === 0 && Math.abs(dy) > Math.abs(dx)) {
      swipe.current = null;
      return;
    }
    s.dx = Math.min(0, dx);
    setSwipeDx(s.dx);
  };
  const onSwipeEnd = () => {
    if (swipe.current && swipe.current.dx < -70) setMobileOpen(false);
    swipe.current = null;
    setSwipeDx(0);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const crumb = useMemo(() => {
    for (const g of nav) {
      for (const it of g.items) {
        if (!it.to) continue;
        const hit = it.to === '/' ? location.pathname === '/' : location.pathname.startsWith(it.to);
        if (hit) return { group: g.label, page: it.label };
      }
    }
    return null;
  }, [nav, location.pathname]);

  const email = profile?.email ?? '';
  const shortcut = isMac ? '⌘K' : 'Ctrl K';

  return (
    <div className="shell">
      <aside
        className={classNames('sidebar', mobileOpen && 'is-open', swipeDx < 0 && 'is-swiping')}
        aria-label="主导航"
        style={swipeDx < 0 ? { transform: `translateX(${swipeDx}px)` } : undefined}
        onTouchStart={onSwipeStart}
        onTouchMove={onSwipeMove}
        onTouchEnd={onSwipeEnd}
        onTouchCancel={onSwipeEnd}
      >
        <div className="sidebar-brand">
          {settings.logo ? <img src={settings.logo} alt="" className="brand-logo" /> : <div className="brand-mark">{settings.title.slice(0, 1)}</div>}
          <div className="brand-text">
            <div className="brand-name">{settings.title}</div>
            <div className="brand-sub">管理后台</div>
          </div>
          <button className="icon-btn sidebar-close" aria-label="关闭菜单" onClick={() => setMobileOpen(false)}>
            <X size={18} />
          </button>
        </div>
        <nav className="sidebar-nav">
          {nav.map((g) => (
            <div key={g.label} className="nav-group">
              <div className="nav-group-label">{g.label}</div>
              {g.items.map((it) =>
                it.to ? (
                  <NavLink key={it.label} to={it.to} end={it.to === '/'} onClick={() => setMobileOpen(false)} className={({ isActive }) => classNames('nav-item', (it.isActive ? it.isActive(location.pathname) : isActive) && 'is-active')}>
                    {it.icon}
                    <span>{it.label}</span>
                  </NavLink>
                ) : (
                  <a key={it.label} href={it.href ?? legacyUrl(it.legacy!)} className="nav-item" title={it.legacy ? '该页面尚未迁移，将打开旧版后台' : undefined}>
                    {it.icon}
                    <span>{it.label}</span>
                    {it.legacy && <span className="nav-tag">旧版</span>}
                  </a>
                ),
              )}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          {/* 手机上顶栏只留菜单和搜索，界面风格、用户前台放到这里 */}
          <div className="sidebar-mobile-extra">
            <div className="sidebar-theme" role="radiogroup" aria-label="界面风格">
              {THEMES.map((t) => (
                <button key={t.value} type="button" role="radio" aria-checked={theme === t.value} className={classNames('sidebar-theme-item', theme === t.value && 'is-active')} onClick={() => setTheme(t.value)}>
                  <span className={`theme-swatch theme-swatch-${t.value}`} />
                  {t.label}
                </button>
              ))}
            </div>
            <a className="sidebar-legacy" href="/" target="_blank" rel="noreferrer">
              <ExternalLink size={14} />
              <span>打开用户前台</span>
            </a>
          </div>
          <a className="sidebar-legacy" href={legacyUrl('/')}>
            <ArrowLeftRight size={14} />
            <span>切换到旧版后台</span>
          </a>
          <div className="sidebar-user">
            <Avatar text={email || '?'} size={34} />
            <div className="grow">
              <div className="sidebar-user-name">管理员</div>
              <div className="sidebar-user-email" title={email}>{email}</div>
            </div>
            <button className="icon-btn" onClick={logout} aria-label="退出登录" title="退出登录">
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>
      {mobileOpen && <div className="sidebar-mask" onClick={() => setMobileOpen(false)} />}

      <div className="main">
        <header className="topbar">
          <button className="icon-btn topbar-menu" aria-label="打开菜单" onClick={() => setMobileOpen(true)}>
            <MenuIcon size={20} />
          </button>
          {crumb && (
            <div className="crumb">
              <span className="hide-mobile">{crumb.group}</span>
              <ChevronRight size={14} className="hide-mobile" />
              <b>{crumb.page}</b>
            </div>
          )}
          <div className="topbar-spacer" />
          <button type="button" className="topbar-search" onClick={() => setPaletteOpen(true)} aria-label="快速跳转">
            <Search size={15} />
            <span className="hide-mobile">搜索用户、订单号或页面</span>
            <kbd className="hide-mobile">{shortcut}</kbd>
          </button>
          <a className="icon-btn hide-tablet" href="/" target="_blank" rel="noreferrer" title="打开用户前台" aria-label="打开用户前台">
            <ExternalLink size={17} />
          </a>
          <Menu
            label="切换界面风格"
            triggerClassName="icon-btn hide-tablet"
            trigger={<Palette size={17} />}
            items={THEMES.map((t) => ({
              label: (
                <span className="theme-option">
                  <span className={`theme-swatch theme-swatch-${t.value}`} />
                  <span className="grow">
                    <span className="theme-option-name">{t.label}{t.value === 'soft' && <span className="muted">（默认）</span>}</span>
                    <span className="theme-option-desc">{t.desc}</span>
                  </span>
                  {theme === t.value && <Check size={15} className="theme-check" />}
                </span>
              ),
              onClick: () => setTheme(t.value),
            }))}
          />
        </header>
        <main className="content" key={location.pathname}>{children}</main>
      </div>
      <MobileTabBar onMore={() => setMobileOpen(true)} moreActive={mobileOpen} />
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}

/**
 * 返回列表时回到原来的滚动位置：按历史记录保存滚动位置，返回（POP）时恢复。
 * 列表数据是异步加载的，页面高度够了再滚过去（最多等 2 秒）；新打开的页面从顶部开始。
 */
function useScrollRestore() {
  const location = useLocation();
  const navType = useNavigationType();
  const positions = useRef(new Map<string, number>());
  const key = location.key;

  useEffect(() => {
    const save = () => {
      // 有浮层时 body 被固定住，window.scrollY 是 0，不记
      if (document.body.style.position !== 'fixed') positions.current.set(key, window.scrollY);
    };
    window.addEventListener('scroll', save, { passive: true });
    return () => window.removeEventListener('scroll', save);
  }, [key]);

  useEffect(() => {
    if (typeof window.history.scrollRestoration === 'string') window.history.scrollRestoration = 'manual';
    const target = navType === 'POP' ? positions.current.get(key) ?? 0 : 0;
    if (target <= 0) {
      window.scrollTo(0, 0);
      return;
    }
    let tries = 0;
    const t = window.setInterval(() => {
      tries += 1;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (max >= target || tries > 20) {
        window.scrollTo(0, Math.min(target, max));
        window.clearInterval(t);
      }
    }, 100);
    return () => window.clearInterval(t);
  }, [key, navType]);
}
