import { Children, Fragment, Suspense, forwardRef, lazy, isValidElement, useEffect, useImperativeHandle, useMemo, useRef, useState, type ButtonHTMLAttributes, type ChangeEvent, type InputHTMLAttributes, type KeyboardEvent as ReactKeyboardEvent, type ReactElement, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { Inbox, Loader2, Minus, MoreHorizontal, Plus } from 'lucide-react';
import { UiCheckbox, UiSelect, type PickerOption } from './pickers';

// 日期、时间、颜色选择按需加载，不进首屏包
const UiDatePicker = lazy(() => import('./date-pickers').then((m) => ({ default: m.UiDatePicker })));
const UiTimePicker = lazy(() => import('./date-pickers').then((m) => ({ default: m.UiTimePicker })));
const UiColorSwatch = lazy(() => import('./date-pickers').then((m) => ({ default: m.UiColorSwatch })));
import { classNames } from '../lib/format';
import { useOverlay } from '../lib/overlay';

// ---------- Button ----------

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-ghost';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'sm' | 'md';
  loading?: boolean;
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', loading, icon, children, className, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={classNames('btn', `btn-${variant}`, size === 'sm' && 'btn-sm', className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Loader2 size={size === 'sm' ? 14 : 16} className="spin" /> : icon}
      {children}
    </button>
  );
});

// ---------- 表单控件 ----------

interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  required?: boolean;
  children: ReactNode;
  className?: string;
  /** 占满两列 */
  full?: boolean;
  /** 内容是一组按钮（如分段选择）时用 div，避免点 label 任意位置都触发第一个按钮 */
  group?: boolean;
}

export function Field({ label, hint, required, children, className, full, group }: FieldProps) {
  const Tag = group ? 'div' : 'label';
  return (
    <Tag className={classNames('field', full && 'field-full', className)} role={group ? 'group' : undefined}>
      <span className="field-label">
        {label}
        {required && <span className="req">*</span>}
      </span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </Tag>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { suffix?: ReactNode };

/** 只带 value 的 change 事件：日期、时间、下拉换成组件后，调用方照旧读 e.target.value */
function valueEvent<T extends HTMLElement>(value: string) {
  return { target: { value }, currentTarget: { value } } as unknown as ChangeEvent<T>;
}

/**
 * 输入框。type 为 date / datetime-local / time / color / number 时不再用浏览器原生控件，
 * 换成 pickers.tsx 里跟随主题的组件；调用方式（value + onChange 读 e.target.value）保持不变。
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(props, ref) {
  const { type, value, onChange, min, max, disabled, placeholder, id } = props;
  const ariaLabel = props['aria-label'];
  const str = value == null ? '' : String(value);
  const emit = (v: string) => onChange?.(valueEvent<HTMLInputElement>(v));
  // 组件加载完之前先显示同样外观的占位框，避免页面跳动
  const fallback = <span className={type === 'color' ? 'pk-swatch-btn' : 'input pk-trigger pk-date-trigger'}><span className="pk-value">{type === 'color' ? '' : str.replace('T', '  ')}</span></span>;
  if (type === 'date' || type === 'datetime-local') {
    return <Suspense fallback={fallback}><UiDatePicker value={str} onChange={emit} withTime={type === 'datetime-local'} min={min == null ? undefined : String(min)} max={max == null ? undefined : String(max)} disabled={disabled} placeholder={placeholder} ariaLabel={ariaLabel} id={id} /></Suspense>;
  }
  if (type === 'time') return <Suspense fallback={fallback}><UiTimePicker value={str} onChange={emit} disabled={disabled} ariaLabel={ariaLabel} placeholder={placeholder} id={id} /></Suspense>;
  if (type === 'color') return <Suspense fallback={fallback}><UiColorSwatch value={str} onChange={emit} ariaLabel={ariaLabel} /></Suspense>;
  if (type === 'number') return <NumberInput {...props} ref={ref} />;
  return <TextInput {...props} ref={ref} />;
});

const TextInput = forwardRef<HTMLInputElement, InputProps>(function TextInput({ className, suffix, ...rest }, ref) {
  if (suffix == null) return <input ref={ref} className={classNames('input', className)} {...rest} />;
  return (
    <span className="input-group">
      <input ref={ref} className={classNames('input', className)} {...rest} />
      <span className="input-suffix">{suffix}</span>
    </span>
  );
});

function decimalsOf(n: string | number | undefined) {
  const t = String(n ?? '');
  return t.includes('.') ? t.split('.')[1].length : 0;
}

/** 数字框：文本输入 + 加减按钮。不用原生 number（滚轮误改、小箭头难点、样式不跟主题） */
const NumberInput = forwardRef<HTMLInputElement, InputProps>(function NumberInput({ className, suffix, type: _type, step, min, max, inputMode, onKeyDown, ...rest }, ref) {
  const inner = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => inner.current!);
  const stepNum = step == null || step === 'any' ? 1 : Number(step) || 1;
  const decimals = Math.max(decimalsOf(step === 'any' ? undefined : step), 0);
  const isInt = step == null || (step !== 'any' && Number.isInteger(stepNum) && decimals === 0);
  const minN = min == null || min === '' ? undefined : Number(min);
  const maxN = max == null || max === '' ? undefined : Number(max);
  const cur = rest.value == null || rest.value === '' ? NaN : Number(rest.value);

  // 写回真实 input 并派发 input 事件，调用方拿到的是普通的 change 事件
  const write = (v: string) => {
    const el = inner.current;
    if (!el) return;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const bump = (dir: 1 | -1) => {
    let next = Number.isNaN(cur) ? (minN ?? 0) : cur + dir * stepNum;
    if (minN != null) next = Math.max(minN, next);
    if (maxN != null) next = Math.min(maxN, next);
    const d = Math.max(decimals, decimalsOf(Number.isNaN(cur) ? undefined : String(rest.value)));
    write(d ? next.toFixed(d) : String(Math.round(next)));
  };
  const keyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); bump(e.key === 'ArrowUp' ? 1 : -1); }
    onKeyDown?.(e);
  };
  const disabled = !!rest.disabled;
  return (
    <span className={classNames('input pk-number', disabled && 'is-disabled')}>
      <button type="button" className="pk-step" tabIndex={-1} aria-label="减少" disabled={disabled || (minN != null && cur <= minN)} onClick={() => bump(-1)}><Minus size={13} /></button>
      <input
        ref={inner}
        type="text"
        inputMode={inputMode ?? (isInt && (minN == null || minN >= 0) ? 'numeric' : 'decimal')}
        autoComplete="off"
        className={classNames('pk-number-input', className)}
        onKeyDown={keyDown}
        {...rest}
      />
      {suffix != null && <span className="pk-number-suffix">{suffix}</span>}
      <button type="button" className="pk-step" tabIndex={-1} aria-label="增加" disabled={disabled || (maxN != null && cur >= maxN)} onClick={() => bump(1)}><Plus size={13} /></button>
    </span>
  );
});

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={classNames('input textarea', className)} {...rest} />;
}

function textOf(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (isValidElement(node)) return textOf((node.props as { children?: ReactNode }).children);
  return '';
}

/** 把 <option> / <optgroup> 子元素转成选项列表（调用方继续按原生写法传 option） */
function optionsOf(children: ReactNode): PickerOption[] {
  const out: PickerOption[] = [];
  const walk = (nodes: ReactNode, group?: string) => Children.forEach(nodes, (c) => {
    if (!isValidElement(c)) return;
    const el = c as ReactElement<{ children?: ReactNode; value?: string | number; label?: string; disabled?: boolean }>;
    if (el.type === Fragment) walk(el.props.children, group);
    else if (el.type === 'optgroup') walk(el.props.children, el.props.label);
    else if (el.type === 'option') {
      const text = textOf(el.props.children);
      out.push({ value: String(el.props.value ?? text), label: el.props.children, text, group, disabled: el.props.disabled });
    }
  });
  walk(children);
  return out;
}

/**
 * 下拉选择：接口与原生 select 相同（子元素写 <option>，onChange 读 e.target.value），
 * 实际渲染为 Ark UI 的 Select，弹出列表跟随主题，手机上从底部弹出。
 * bare：不带输入框外观的小号下拉（例如输入框后缀里的单位切换）。
 */
export function Select({ className, children, value, onChange, disabled, style, id, bare, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { bare?: boolean }) {
  const options = useMemo(() => optionsOf(children), [children]);
  return (
    <UiSelect
      value={value == null ? '' : String(value)}
      options={options}
      onChange={(v) => onChange?.(valueEvent<HTMLSelectElement>(v))}
      disabled={disabled}
      ariaLabel={rest['aria-label']}
      id={id}
      className={className}
      style={style}
      bare={bare}
    />
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; disabled?: boolean }) {
  return (
    <label className={classNames('switch', disabled && 'is-disabled')}>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch-track" aria-hidden="true">
        <span className="switch-thumb" />
      </span>
      {label && <span className="switch-label">{label}</span>}
    </label>
  );
}

export function Checkbox({ checked, indeterminate, onChange, label, disabled, ...rest }: { checked: boolean; indeterminate?: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean; 'aria-label'?: string }) {
  return <UiCheckbox checked={checked} indeterminate={indeterminate} onChange={onChange} ariaLabel={label ?? rest['aria-label']} disabled={disabled} />;
}

/** 带文字的多选项（用于在一组选项里勾选多个） */
export function CheckItem({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={`check-item${checked ? ' is-checked' : ''}`} onClick={(e) => { e.preventDefault(); onChange(!checked); }}>
      <Checkbox checked={checked} onChange={onChange} />
      <span>{label}</span>
    </label>
  );
}

/** 分段选择（替代少量选项的下拉框） */
export function Segmented<T extends string | number>({ value, options, onChange, size }: { value: T; options: Array<{ value: T; label: ReactNode }>; onChange: (v: T) => void; size?: 'sm' }) {
  return (
    <div className={classNames('segmented', size === 'sm' && 'segmented-sm')} role="radiogroup">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={classNames('segmented-item', o.value === value && 'is-active')}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ---------- 展示 ----------

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'accent';

export function Badge({ tone = 'neutral', children, dot }: { tone?: Tone; children: ReactNode; dot?: boolean }) {
  return (
    <span className={`badge badge-${tone}`}>
      {dot && <span className="badge-dot" />}
      {children}
    </span>
  );
}

export function Card({ title, extra, children, className, padded = true }: { title?: ReactNode; extra?: ReactNode; children: ReactNode; className?: string; padded?: boolean }) {
  return (
    <section className={classNames('card', className)}>
      {(title || extra) && (
        <header className="card-head">
          <h3 className="card-title">{title}</h3>
          {extra && <div className="card-extra">{extra}</div>}
        </header>
      )}
      <div className={padded ? 'card-body' : undefined}>{children}</div>
    </section>
  );
}

export function Spinner({ label = '加载中…' }: { label?: string }) {
  return (
    <div className="spinner-wrap" role="status">
      <Loader2 size={20} className="spin" />
      <span>{label}</span>
    </div>
  );
}

export function Empty({ title = '暂无数据', description, action, icon }: { title?: string; description?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon" aria-hidden="true">{icon ?? <Inbox size={22} />}</div>
      <div className="empty-title">{title}</div>
      {description && <div className="empty-desc">{description}</div>}
      {action && <div style={{ marginTop: 12 }}>{action}</div>}
    </div>
  );
}

export function Progress({ value, tone }: { value: number; tone?: Tone }) {
  const t = tone ?? (value >= 90 ? 'danger' : value >= 70 ? 'warning' : 'accent');
  return (
    <div className="progress" role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`progress-bar progress-${t}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

export function KV({ items }: { items: Array<[ReactNode, ReactNode] | null | false> }) {
  return (
    <dl className="kv">
      {items.filter(Boolean).map((it, i) => {
        const [k, v] = it as [ReactNode, ReactNode];
        return (
          <div className="kv-row" key={i}>
            <dt>{k}</dt>
            <dd>{v ?? '-'}</dd>
          </div>
        );
      })}
    </dl>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: Array<{ value: T; label: ReactNode }> }) {
  return (
    <div className="tabs" role="tablist">
      {items.map((it) => (
        <button
          key={it.value}
          role="tab"
          type="button"
          aria-selected={it.value === value}
          className={classNames('tab', it.value === value && 'is-active')}
          onClick={() => onChange(it.value)}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

// ---------- 下拉菜单 ----------

export interface MenuItem {
  label: ReactNode;
  icon?: ReactNode;
  onClick?: () => void;
  danger?: boolean;
  disabled?: boolean;
  divider?: boolean;
  hidden?: boolean;
}

export function Menu({ items, trigger, align = 'end', label = '更多操作', triggerClassName }: { items: MenuItem[]; trigger?: ReactNode; align?: 'start' | 'end'; label?: string; triggerClassName?: string }) {
  const [open, setOpen] = useState(false);
  // 手机上改成从底部弹出的动作面板：按钮大、不会被滚动关掉、返回键可关闭
  const [sheet, setSheet] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useOverlay(open && sheet, () => setOpen(false));

  useEffect(() => {
    if (!open || sheet) return;
    const close = (e: MouseEvent) => {
      if (menuRef.current?.contains(e.target as Node) || btnRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const onScroll = () => setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open, sheet]);

  useEffect(() => {
    if (!open || sheet || !btnRef.current || !menuRef.current) return;
    const r = btnRef.current.getBoundingClientRect();
    const m = menuRef.current.getBoundingClientRect();
    let left = align === 'end' ? r.right - m.width : r.left;
    left = Math.max(8, Math.min(left, window.innerWidth - m.width - 8));
    let top = r.bottom + 4;
    if (top + m.height > window.innerHeight - 8) top = Math.max(8, r.top - m.height - 4);
    setPos({ top, left });
  }, [open, sheet, align]);

  const visible = items.filter((i) => !i.hidden);
  // 去掉开头、结尾和连续的分隔线（隐藏项可能留下多余的分隔线）
  const cleaned = visible.filter((it, i) => !it.divider || (i > 0 && i < visible.length - 1 && !visible[i - 1].divider));
  const list = cleaned.map((it, i) =>
    it.divider ? (
      <div key={i} className="menu-divider" />
    ) : (
      <button
        key={i}
        type="button"
        role="menuitem"
        className={classNames('menu-item', it.danger && 'is-danger')}
        disabled={it.disabled}
        onClick={() => {
          setOpen(false);
          it.onClick?.();
        }}
      >
        {it.icon}
        <span>{it.label}</span>
      </button>
    ),
  );
  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={triggerClassName ?? (trigger ? 'menu-trigger' : 'icon-btn')}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={trigger && !triggerClassName ? undefined : label}
        onClick={(e) => {
          e.stopPropagation();
          setPos(null);
          setSheet(typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 640px)').matches);
          setOpen((v) => !v);
        }}
      >
        {trigger ?? <MoreHorizontal size={18} />}
      </button>
      {open &&
        !sheet &&
        createPortal(
          <div
            ref={menuRef}
            className="menu"
            role="menu"
            style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}
            onClick={(e) => e.stopPropagation()}
          >
            {list}
          </div>,
          document.body,
        )}
      {open &&
        sheet &&
        createPortal(
          <div className="overlay overlay-sheet" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)} onClick={(e) => e.stopPropagation()}>
            <div ref={menuRef} className="action-sheet" role="menu" aria-label={label}>
              <div className="action-sheet-list">{list}</div>
              <button type="button" className="action-sheet-cancel" onClick={() => setOpen(false)}>取消</button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

export function PageHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1 className="page-title">{title}</h1>
        {description && <p className="page-desc">{description}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

// ---------- 头像 ----------

const AVATAR_HUES = [234, 262, 199, 160, 24, 330, 290, 140, 210, 12];

/** 按文本稳定取色的首字母头像 */
export function Avatar({ text, size = 32, online }: { text: string; size?: number; online?: boolean }) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  const hue = AVATAR_HUES[h % AVATAR_HUES.length];
  return (
    <span
      className="avatar-badge"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42), ['--h' as string]: hue }}
      aria-hidden="true"
    >
      {(text || '?').slice(0, 1).toUpperCase()}
      {online !== undefined && <span className={classNames('avatar-status', online && 'is-online')} />}
    </span>
  );
}
