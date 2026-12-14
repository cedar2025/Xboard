/**
 * 基于 Ark UI（headless）的表单控件，替代浏览器原生 select / date / time / color / checkbox。
 * 只输出结构和 data-* 状态属性，外观全部由 styles.css 里 .pk-* 一节决定，三套主题自动跟随。
 * 手机（≤640px）上弹层变成底部抽屉，并登记为浮层：返回键先关它。
 * 页面一般不直接用这里的组件，而是继续用 ui.tsx 里的 Select / Input / Checkbox（接口与原生相同）。
 */
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Select as ArkSelect, createListCollection } from '@ark-ui/react/select';
import { Checkbox as ArkCheckbox } from '@ark-ui/react/checkbox';
import { Portal } from '@ark-ui/react/portal';
import { Check, ChevronDown, Minus } from 'lucide-react';
import { useOverlay } from '../lib/overlay';

export type PickerOption = { value: string; label: ReactNode; text: string; group?: string; disabled?: boolean };

const MOBILE_QUERY = '(max-width: 640px)';
function isMobile() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(MOBILE_QUERY).matches;
}

/** 弹层开关：手机上登记为浮层（返回键关闭、锁背景滚动），桌面上只是普通弹出 */
export function usePickerOpen() {
  const [open, setOpen] = useState(false);
  const [sheet] = useState(isMobile);
  useOverlay(open && sheet, () => setOpen(false));
  return [open, setOpen] as const;
}

export const pad = (n: number) => String(n).padStart(2, '0');

/* ---------- 下拉选择 ---------- */
export function UiSelect({
  value, options, onChange, placeholder = '请选择', disabled, ariaLabel, id, className, style, bare,
}: {
  value: string; options: PickerOption[]; onChange: (v: string) => void; placeholder?: string; disabled?: boolean;
  ariaLabel?: string; id?: string; className?: string; style?: CSSProperties; bare?: boolean;
}) {
  const [open, setOpen] = usePickerOpen();
  const collection = useMemo(() => createListCollection({
    items: options,
    itemToValue: (o) => o.value,
    itemToString: (o) => o.text,
    isItemDisabled: (o) => !!o.disabled,
    groupBy: (o) => o.group ?? '',
  }), [options]);
  const groups = collection.group();
  const has = options.some((o) => o.value === value);
  return (
    <ArkSelect.Root
      lazyMount
      unmountOnExit
      collection={collection}
      value={has ? [value] : []}
      onValueChange={(d) => { if (d.value[0] != null) onChange(d.value[0]); }}
      open={open}
      onOpenChange={(d) => setOpen(d.open)}
      disabled={disabled}
      positioning={{ sameWidth: !bare, gutter: 6, placement: bare ? 'bottom-end' : 'bottom-start' }}
      className={['pk-root', 'select', className].filter(Boolean).join(' ')}
      style={style}
    >
      <ArkSelect.Control>
        <ArkSelect.Trigger className={bare ? 'pk-bare' : 'input pk-trigger'} aria-label={ariaLabel} id={id}>
          <ArkSelect.ValueText placeholder={placeholder} className="pk-value" />
          <ArkSelect.Indicator className="pk-caret"><ChevronDown size={bare ? 13 : 15} /></ArkSelect.Indicator>
        </ArkSelect.Trigger>
      </ArkSelect.Control>
      <Portal>
        <ArkSelect.Positioner className="pk-positioner">
          <ArkSelect.Content className={`pk-pop pk-list${bare ? ' pk-list-min' : ''}`}>
            {groups.map(([g, items]) => (
              <ArkSelect.ItemGroup key={g || '_'} className="pk-group">
                {g && <ArkSelect.ItemGroupLabel className="pk-group-label">{g}</ArkSelect.ItemGroupLabel>}
                {items.map((o) => (
                  <ArkSelect.Item key={o.value} item={o} className="pk-item">
                    <ArkSelect.ItemText className="pk-item-main">{o.label}</ArkSelect.ItemText>
                    <ArkSelect.ItemIndicator className="pk-item-check"><Check size={15} /></ArkSelect.ItemIndicator>
                  </ArkSelect.Item>
                ))}
              </ArkSelect.ItemGroup>
            ))}
            {options.length === 0 && <div className="pk-empty">没有可选项</div>}
          </ArkSelect.Content>
        </ArkSelect.Positioner>
      </Portal>
    </ArkSelect.Root>
  );
}

/* ---------- 复选框 ---------- */
export function UiCheckbox({ checked, indeterminate, onChange, label, ariaLabel, disabled }: { checked: boolean; indeterminate?: boolean; onChange: (v: boolean) => void; label?: ReactNode; ariaLabel?: string; disabled?: boolean }) {
  return (
    <ArkCheckbox.Root
      checked={indeterminate ? 'indeterminate' : checked}
      onCheckedChange={(d) => onChange(d.checked === true)}
      disabled={disabled}
      className="pk-check"
      onClick={(e) => e.stopPropagation()}
    >
      <ArkCheckbox.Control className="pk-box">
        <ArkCheckbox.Indicator><Check size={12} strokeWidth={3} /></ArkCheckbox.Indicator>
        <ArkCheckbox.Indicator indeterminate><Minus size={12} strokeWidth={3} /></ArkCheckbox.Indicator>
      </ArkCheckbox.Control>
      {label && <ArkCheckbox.Label className="pk-check-label">{label}</ArkCheckbox.Label>}
      <ArkCheckbox.HiddenInput aria-label={ariaLabel} />
    </ArkCheckbox.Root>
  );
}
