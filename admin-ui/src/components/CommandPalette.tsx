import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { CornerDownLeft, Hash, Search, UserRound } from 'lucide-react';
import { buildNav, legacyUrl } from '../nav';
import { classNames } from '../lib/format';
import { useOverlay } from '../lib/overlay';

interface Command {
  key: string;
  label: string;
  hint?: string;
  icon: ReactNode;
  run: () => void;
}

/** 快速跳转：搜索菜单项，或直接带关键字打开用户 / 订单列表 */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useOverlay(open, onClose);

  useEffect(() => {
    if (!open) return;
    setQ('');
    setActive(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, [open]);

  const commands = useMemo<Command[]>(() => {
    const kw = q.trim();
    const lower = kw.toLowerCase();
    const out: Command[] = [];
    if (kw) {
      out.push({
        key: 'search-user',
        label: `在用户管理中搜索「${kw}」`,
        hint: '按邮箱',
        icon: <UserRound size={16} />,
        run: () => navigate(`/users?q=${encodeURIComponent(kw)}`),
      });
      if (/^[0-9a-z]{6,}$/i.test(kw)) {
        out.push({
          key: 'search-order',
          label: `按订单号查找「${kw}」`,
          hint: '订单管理',
          icon: <Hash size={16} />,
          run: () => navigate(`/orders?trade_no=${encodeURIComponent(kw)}`),
        });
      }
    }
    for (const g of buildNav()) {
      for (const it of g.items) {
        if (lower && !it.label.toLowerCase().includes(lower) && !g.label.includes(kw)) continue;
        out.push({
          key: `nav-${it.label}`,
          label: it.label,
          hint: it.to ? g.label : it.legacy ? `${g.label} · 旧版` : g.label,
          icon: it.icon,
          run: () => {
            if (it.to) navigate(it.to);
            else window.location.href = it.href ?? legacyUrl(it.legacy!);
          },
        });
      }
    }
    return out;
  }, [q, navigate]);

  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>('.cmdk-item.is-active')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  if (!open) return null;

  const exec = (c: Command | undefined) => {
    if (!c) return;
    onClose();
    c.run();
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(commands.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      exec(commands[active]);
    }
  };

  return createPortal(
    <div className="overlay overlay-cmdk" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cmdk" role="dialog" aria-label="快速跳转" onKeyDown={onKey}>
        <div className="cmdk-search">
          <Search size={18} />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="输入页面名称、用户邮箱或订单号…"
            aria-label="搜索"
          />
          <kbd>Esc</kbd>
        </div>
        <div className="cmdk-list" ref={listRef} role="listbox">
          {commands.length === 0 ? (
            <div className="cmdk-empty">没有匹配的页面</div>
          ) : (
            commands.map((c, i) => (
              <button
                key={c.key}
                type="button"
                role="option"
                aria-selected={i === active}
                className={classNames('cmdk-item', i === active && 'is-active')}
                onMouseMove={() => setActive(i)}
                onClick={() => exec(c)}
              >
                <span className="cmdk-icon">{c.icon}</span>
                <span className="grow ellipsis">{c.label}</span>
                {c.hint && <span className="cmdk-hint">{c.hint}</span>}
                {i === active && <CornerDownLeft size={14} className="cmdk-enter" />}
              </button>
            ))
          )}
        </div>
        <div className="cmdk-foot">
          <span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>
          <span><kbd>Enter</kbd> 打开</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
