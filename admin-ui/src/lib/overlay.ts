import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * 浮层（弹窗、抽屉、侧边菜单、快速跳转）的公共行为：
 *
 * - 返回键 / 侧滑返回 = 关闭最上层浮层：打开时压一条同地址的历史记录，按返回弹出它时关闭浮层，
 *   不会离开当前页面。用按钮、Esc 关闭时再把这条记录退掉，历史里不留空记录。
 * - Esc 只关最上层（确认框叠在抽屉上时不会一起关掉）。
 * - 锁住背景滚动：iOS Safari 上 body overflow:hidden 无效，改为把 body 固定住并记下滚动位置。
 * - 手机键盘弹出时，把可视区域的高度和偏移写进 CSS 变量，浮层只占键盘上方的区域。
 */

/** 触屏设备（手机、平板）。用来决定要不要自动聚焦、回车是否发送等。 */
export function isTouchDevice(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
}

interface Layer {
  id: number;
  depth: number;
  /** 返回键弹掉了它的历史记录：只关闭，不再退记录 */
  closeByBack: () => void;
  /** Esc 关闭：和点关闭按钮一样，卸载时退掉记录 */
  close: () => void;
}

interface OverlayState {
  __overlay?: number;
  __overlayDepth?: number;
}

const layers: Layer[] = [];
let seq = 0;
let lockCount = 0;
let lockedScrollY = 0;

function historyState(): OverlayState & Record<string, unknown> {
  const s = window.history.state;
  return s && typeof s === 'object' ? s : {};
}

function topDepth(): number {
  return layers.reduce((m, l) => Math.max(m, l.depth), 0);
}

/** 退掉已关闭浮层留下的历史记录（只处理栈顶连续的那几条） */
function flushHistory() {
  const s = historyState();
  if (s.__overlay == null || layers.some((l) => l.id === s.__overlay)) return;
  const count = (s.__overlayDepth ?? 1) - topDepth();
  if (count > 0) window.history.go(-count);
}

function onPopState() {
  const s = historyState();
  const depth = s.__overlay != null && layers.some((l) => l.id === s.__overlay) ? s.__overlayDepth ?? 0 : s.__overlay != null ? -1 : 0;
  if (depth === -1) {
    // 落在一条已经没有对应浮层的记录上（浮层里跳转了页面后再返回），直接跳过它
    window.history.back();
    return;
  }
  // 深度大于当前记录的浮层都已经被返回键「弹掉」了
  for (const l of [...layers].reverse()) if (l.depth > depth) l.closeByBack();
}

// 下拉、日历等弹层开着时，Esc 只关弹层（由组件自己处理），不连带关掉下面的弹窗。
// 组件在冒泡阶段就会把弹层关掉，所以在捕获阶段先记下「按下 Esc 时有没有弹层开着」。
let escForPicker: KeyboardEvent | null = null;
function onKeyDownCapture(e: KeyboardEvent) {
  escForPicker = e.key === 'Escape' && document.querySelector('.pk-pop[data-state="open"]:not([hidden])') ? e : null;
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !layers.length) return;
  if (escForPicker === e) return;
  const top = layers.reduce((a, b) => (b.depth > a.depth ? b : a));
  top.close();
}

function updateViewportVars() {
  const vv = window.visualViewport;
  if (!vv) return;
  const root = document.documentElement.style;
  root.setProperty('--vv-height', `${vv.height}px`);
  root.setProperty('--vv-top', `${vv.offsetTop}px`);
}

function lockBody() {
  if (lockCount++ > 0) return;
  lockedScrollY = window.scrollY;
  const b = document.body.style;
  b.position = 'fixed';
  b.top = `-${lockedScrollY}px`;
  b.left = '0';
  b.right = '0';
  b.overflow = 'hidden';
  updateViewportVars();
  window.visualViewport?.addEventListener('resize', updateViewportVars);
  window.visualViewport?.addEventListener('scroll', updateViewportVars);
}

function unlockBody() {
  if (--lockCount > 0) return;
  const b = document.body.style;
  b.position = '';
  b.top = '';
  b.left = '';
  b.right = '';
  b.overflow = '';
  window.scrollTo(0, lockedScrollY);
  window.visualViewport?.removeEventListener('resize', updateViewportVars);
  window.visualViewport?.removeEventListener('scroll', updateViewportVars);
  document.documentElement.style.removeProperty('--vv-height');
  document.documentElement.style.removeProperty('--vv-top');
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', onPopState);
  window.addEventListener('keydown', onKeyDownCapture, true);
  window.addEventListener('keydown', onKeyDown);
}

/**
 * 注册一个浮层。open 为 true 期间生效。
 * lockScroll：是否锁住背景滚动（侧边菜单在桌面端常驻，不锁）。
 */
export function useOverlay(open: boolean, onClose: () => void, { lockScroll = true }: { lockScroll?: boolean } = {}) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const id = ++seq;
    const depth = topDepth() + 1;
    let closedByBack = false;
    const layer: Layer = {
      id,
      depth,
      closeByBack: () => {
        closedByBack = true;
        closeRef.current();
      },
      close: () => closeRef.current(),
    };
    layers.push(layer);

    window.history.pushState({ ...historyState(), __overlay: id, __overlayDepth: depth }, '');
    if (lockScroll) lockBody();

    return () => {
      const i = layers.indexOf(layer);
      if (i >= 0) layers.splice(i, 1);
      if (lockScroll) unlockBody();
      if (!closedByBack) {
        // 等这一轮的页面跳转（如果有）先压进历史，再决定要不要退掉浮层的记录
        window.setTimeout(flushHistory, 0);
      }
    };
  }, [open, lockScroll]);
}

/**
 * 弹窗/抽屉面板在触屏设备上的处理：
 * - 不自动聚焦输入框（否则一打开就弹出键盘、挡住半个表单）；
 * - 输入框获得焦点后，等键盘弹出再把它滚到可视区域中间。
 */
export function useTouchPanel(ref: RefObject<HTMLElement | null>, open: boolean) {
  useLayoutEffect(() => {
    if (!open || !isTouchDevice()) return;
    const panel = ref.current;
    if (!panel) return;
    const active = document.activeElement as HTMLElement | null;
    if (active && panel.contains(active) && active.matches('input, textarea, select, [contenteditable]')) active.blur();
    let timer = 0;
    const onFocus = (e: FocusEvent) => {
      const t = e.target as HTMLElement;
      if (!t.matches('input, textarea, select')) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => t.scrollIntoView({ block: 'center', behavior: 'smooth' }), 320);
    };
    panel.addEventListener('focusin', onFocus);
    return () => {
      window.clearTimeout(timer);
      panel.removeEventListener('focusin', onFocus);
    };
  }, [ref, open]);
}
