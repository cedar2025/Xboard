/**
 * 日期、时间、颜色选择（体积较大，按需加载：ui.tsx 里用 lazy 引入，只有用到的页面才下载）。
 */
import { useEffect, useRef } from 'react';
import { DatePicker as ArkDatePicker, parseDate } from '@ark-ui/react/date-picker';
import { Popover } from '@ark-ui/react/popover';
import { Portal } from '@ark-ui/react/portal';
import { Calendar, Check, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';
import { pad, usePickerOpen } from './pickers';

/* ---------- 时、分两列 ---------- */
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);

function TimeColumns({ h, m, onPick, active }: { h: number | null; m: number | null; onPick: (h: number, m: number) => void; active: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  // 打开时把选中的时、分滚到列中间
  useEffect(() => {
    if (!active) return;
    const id = requestAnimationFrame(() => ref.current?.querySelectorAll<HTMLElement>('.is-on').forEach((el) => {
      const col = el.parentElement!;
      col.scrollTop = el.offsetTop - col.clientHeight / 2 + el.clientHeight / 2;
    }));
    return () => cancelAnimationFrame(id);
  }, [active, h, m]);
  return (
    <div className="pk-time-cols" ref={ref}>
      <div className="pk-time-col" role="listbox" aria-label="时">
        {HOURS.map((x) => <button type="button" role="option" aria-selected={x === h} key={x} className={x === h ? 'is-on' : ''} onClick={() => onPick(x, m ?? 0)}>{pad(x)}</button>)}
      </div>
      <div className="pk-time-col" role="listbox" aria-label="分">
        {MINUTES.map((x) => <button type="button" role="option" aria-selected={x === m} key={x} className={x === m ? 'is-on' : ''} onClick={() => onPick(h ?? 0, x)}>{pad(x)}</button>)}
      </div>
    </div>
  );
}

function parseTime(v: string): [number | null, number | null] {
  const mt = /^(\d{1,2}):(\d{2})/.exec(v || '');
  return mt ? [Number(mt[1]), Number(mt[2])] : [null, null];
}

/* ---------- 日历 ---------- */
function CalendarBody() {
  return (
    <>
      <ArkDatePicker.View view="day">
        <ArkDatePicker.Context>
          {(api) => (
            <>
              <ArkDatePicker.ViewControl className="pk-cal-head">
                <ArkDatePicker.PrevTrigger className="pk-icon-btn" aria-label="上个月"><ChevronLeft size={16} /></ArkDatePicker.PrevTrigger>
                <ArkDatePicker.ViewTrigger className="pk-cal-title">{api.visibleRange.start.year} 年 {api.visibleRange.start.month} 月</ArkDatePicker.ViewTrigger>
                <ArkDatePicker.NextTrigger className="pk-icon-btn" aria-label="下个月"><ChevronRight size={16} /></ArkDatePicker.NextTrigger>
              </ArkDatePicker.ViewControl>
              <ArkDatePicker.Table className="pk-cal">
                <ArkDatePicker.TableHead>
                  <ArkDatePicker.TableRow>
                    {api.weekDays.map((d, i) => <ArkDatePicker.TableHeader key={i}>{d.narrow}</ArkDatePicker.TableHeader>)}
                  </ArkDatePicker.TableRow>
                </ArkDatePicker.TableHead>
                <ArkDatePicker.TableBody>
                  {api.weeks.map((week, i) => (
                    <ArkDatePicker.TableRow key={i}>
                      {week.map((day, j) => (
                        <ArkDatePicker.TableCell key={j} value={day}>
                          <ArkDatePicker.TableCellTrigger className="pk-day">{day.day}</ArkDatePicker.TableCellTrigger>
                        </ArkDatePicker.TableCell>
                      ))}
                    </ArkDatePicker.TableRow>
                  ))}
                </ArkDatePicker.TableBody>
              </ArkDatePicker.Table>
            </>
          )}
        </ArkDatePicker.Context>
      </ArkDatePicker.View>
      {/* 点标题切到月份 / 年份 */}
      {(['month', 'year'] as const).map((view) => (
        <ArkDatePicker.View key={view} view={view}>
          <ArkDatePicker.Context>
            {(api) => {
              const cells = view === 'month' ? api.getMonthsGrid({ columns: 4, format: 'short' }) : api.getYearsGrid({ columns: 4 });
              return (
                <>
                  <ArkDatePicker.ViewControl className="pk-cal-head">
                    <ArkDatePicker.PrevTrigger className="pk-icon-btn"><ChevronLeft size={16} /></ArkDatePicker.PrevTrigger>
                    <ArkDatePicker.ViewTrigger className="pk-cal-title">
                      {view === 'month' ? `${api.visibleRange.start.year} 年` : `${api.getDecade().start} – ${api.getDecade().end}`}
                    </ArkDatePicker.ViewTrigger>
                    <ArkDatePicker.NextTrigger className="pk-icon-btn"><ChevronRight size={16} /></ArkDatePicker.NextTrigger>
                  </ArkDatePicker.ViewControl>
                  <ArkDatePicker.Table className="pk-cal pk-cal-grid">
                    <ArkDatePicker.TableBody>
                      {cells.map((row, i) => (
                        <ArkDatePicker.TableRow key={i}>
                          {row.map((c, j) => (
                            <ArkDatePicker.TableCell key={j} value={c.value}>
                              <ArkDatePicker.TableCellTrigger className="pk-day pk-day-wide">{c.label}</ArkDatePicker.TableCellTrigger>
                            </ArkDatePicker.TableCell>
                          ))}
                        </ArkDatePicker.TableRow>
                      ))}
                    </ArkDatePicker.TableBody>
                  </ArkDatePicker.Table>
                </>
              );
            }}
          </ArkDatePicker.Context>
        </ArkDatePicker.View>
      ))}
    </>
  );
}

function todayStr() {
  const t = new Date();
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
}
function safeDate(v: string | undefined) {
  if (!v || !/^\d{4}-\d{2}-\d{2}/.test(v)) return undefined;
  try { return parseDate(v.slice(0, 10)); } catch { return undefined; }
}

/** 日期 / 日期时间。值的格式与原生 input 相同：2026-12-15 或 2026-12-15T09:30 */
export function UiDatePicker({
  value, onChange, withTime, placeholder, disabled, min, max, ariaLabel, id,
}: { value: string; onChange: (v: string) => void; withTime?: boolean; placeholder?: string; disabled?: boolean; min?: string; max?: string; ariaLabel?: string; id?: string }) {
  const [open, setOpen] = usePickerOpen();
  const [datePart, timePart = ''] = value ? value.split('T') : ['', ''];
  const [h, m] = parseTime(timePart);
  const emit = (d: string, hh: number | null = h, mm: number | null = m) => onChange(withTime ? `${d}T${pad(hh ?? 0)}:${pad(mm ?? 0)}` : d);
  const dv = safeDate(datePart);
  return (
    <ArkDatePicker.Root
      lazyMount
      unmountOnExit
      locale="zh-CN"
      startOfWeek={1}
      fixedWeeks
      open={open}
      onOpenChange={(d) => setOpen(d.open)}
      closeOnSelect={!withTime}
      disabled={disabled}
      min={safeDate(min)}
      max={safeDate(max)}
      value={dv ? [dv] : []}
      onValueChange={(d) => { if (d.value[0]) emit(d.value[0].toString()); }}
      positioning={{ placement: 'bottom-start', gutter: 6 }}
      className="pk-root"
    >
      <ArkDatePicker.Control>
        <ArkDatePicker.Trigger className="input pk-trigger pk-date-trigger" aria-label={ariaLabel} id={id}>
          <Calendar size={15} className="pk-lead" />
          <span className={`pk-value${value ? '' : ' is-placeholder'}`}>{value ? value.replace('T', '  ').slice(0, withTime ? 17 : 10) : (placeholder ?? (withTime ? '选择日期和时间' : '选择日期'))}</span>
          {value && !disabled && <span className="pk-clear" role="button" tabIndex={-1} aria-label="清除" onClick={(e) => { e.stopPropagation(); onChange(''); }}><X size={13} /></span>}
        </ArkDatePicker.Trigger>
      </ArkDatePicker.Control>
      <Portal>
        <ArkDatePicker.Positioner className="pk-positioner">
          <ArkDatePicker.Content className={`pk-pop pk-date${withTime ? ' has-time' : ''}`}>
            <div className="pk-date-main">
              <CalendarBody />
              <div className="pk-date-foot">
                <button type="button" className="pk-link" onClick={() => {
                  const t = new Date();
                  emit(todayStr(), t.getHours(), t.getMinutes());
                  if (!withTime) setOpen(false);
                }}>{withTime ? '此刻' : '今天'}</button>
                {withTime && <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpen(false)}>确定</button>}
              </div>
            </div>
            {withTime && (
              <div className="pk-time">
                <div className="pk-time-head"><Clock size={13} /> {h == null ? '--:--' : `${pad(h)}:${pad(m ?? 0)}`}</div>
                <TimeColumns h={h} m={m} active={open} onPick={(hh, mm) => emit(datePart || todayStr(), hh, mm)} />
              </div>
            )}
          </ArkDatePicker.Content>
        </ArkDatePicker.Positioner>
      </Portal>
    </ArkDatePicker.Root>
  );
}

/** 只选时间，值为 HH:mm */
export function UiTimePicker({ value, onChange, disabled, ariaLabel, placeholder = '选择时间', id }: { value: string; onChange: (v: string) => void; disabled?: boolean; ariaLabel?: string; placeholder?: string; id?: string }) {
  const [open, setOpen] = usePickerOpen();
  const [h, m] = parseTime(value);
  return (
    <Popover.Root lazyMount unmountOnExit open={open} onOpenChange={(d) => setOpen(d.open)} positioning={{ placement: 'bottom-start', gutter: 6 }}>
      <Popover.Trigger className="input pk-trigger pk-date-trigger" disabled={disabled} aria-label={ariaLabel} id={id}>
        <Clock size={15} className="pk-lead" />
        <span className={`pk-value${value ? '' : ' is-placeholder'}`}>{value ? value.slice(0, 5) : placeholder}</span>
      </Popover.Trigger>
      <Portal>
        <Popover.Positioner className="pk-positioner">
          <Popover.Content className="pk-pop pk-time-pop">
            <TimeColumns h={h} m={m} active={open} onPick={(hh, mm) => onChange(`${pad(hh)}:${pad(mm)}`)} />
            <div className="pk-date-foot">
              <button type="button" className="pk-link" onClick={() => { const t = new Date(); onChange(`${pad(t.getHours())}:${pad(t.getMinutes())}`); }}>此刻</button>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpen(false)}>确定</button>
            </div>
          </Popover.Content>
        </Popover.Positioner>
      </Portal>
    </Popover.Root>
  );
}

/* ---------- 颜色 ---------- */
const SWATCHES = ['#1890ff', '#6366f1', '#8b5cf6', '#d946ef', '#ec4899', '#f43f5e', '#ef4444', '#f97316', '#f59e0b', '#eab308', '#84cc16', '#22c55e', '#10b981', '#14b8a6', '#06b6d4', '#0ea5e9', '#64748b', '#1e2235'];

export function UiColorSwatch({ value, onChange, ariaLabel = '选择颜色' }: { value: string; onChange: (v: string) => void; ariaLabel?: string }) {
  const [open, setOpen] = usePickerOpen();
  const valid = /^#[0-9A-Fa-f]{6}$/.test(value);
  return (
    <Popover.Root lazyMount unmountOnExit open={open} onOpenChange={(d) => setOpen(d.open)} positioning={{ placement: 'bottom-start', gutter: 6 }}>
      <Popover.Trigger className="pk-swatch-btn" aria-label={ariaLabel}>
        <span style={{ background: valid ? value : 'transparent' }} />
      </Popover.Trigger>
      <Portal>
        <Popover.Positioner className="pk-positioner">
          <Popover.Content className="pk-pop pk-swatches">
            {SWATCHES.map((c) => (
              <button key={c} type="button" className={`pk-swatch${c.toLowerCase() === value.toLowerCase() ? ' is-on' : ''}`} style={{ background: c }} aria-label={c} onClick={() => { onChange(c); setOpen(false); }}>
                {c.toLowerCase() === value.toLowerCase() && <Check size={13} strokeWidth={3} />}
              </button>
            ))}
          </Popover.Content>
        </Popover.Positioner>
      </Portal>
    </Popover.Root>
  );
}

