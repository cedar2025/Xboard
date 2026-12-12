import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { Button } from './ui';
import { isTouchDevice, useOverlay, useTouchPanel } from '../lib/overlay';

// ---------- Toast ----------

type ToastKind = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  kind: ToastKind;
  text: string;
}

interface FeedbackApi {
  toast: (text: string, kind?: ToastKind) => void;
  success: (text: string) => void;
  error: (err: unknown) => void;
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
}

export interface ConfirmOptions {
  title: string;
  description?: ReactNode;
  confirmText?: string;
  danger?: boolean;
  /** 需要手动输入这段文字才能确认（用于删除等不可恢复操作） */
  typeToConfirm?: string;
}

const FeedbackContext = createContext<FeedbackApi | null>(null);

export function useFeedback(): FeedbackApi {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error('useFeedback 必须在 FeedbackProvider 内使用');
  return ctx;
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  return '操作失败';
}

interface PendingConfirm extends ConfirmOptions {
  resolve: (ok: boolean) => void;
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const seq = useRef(0);

  const toast = useCallback((text: string, kind: ToastKind = 'info') => {
    const id = ++seq.current;
    setToasts((xs) => [...xs, { id, kind, text }]);
    setTimeout(() => setToasts((xs) => xs.filter((t) => t.id !== id)), kind === 'error' ? 6000 : 3000);
  }, []);

  const api = useMemo<FeedbackApi>(
    () => ({
      toast,
      success: (text: string) => toast(text, 'success'),
      error: (err: unknown) => {
        // 被取消的请求不提示
        if (err instanceof DOMException && err.name === 'AbortError') return;
        toast(errorMessage(err), 'error');
      },
      confirm: (opts: ConfirmOptions) => new Promise<boolean>((resolve) => setPending({ ...opts, resolve })),
    }),
    [toast],
  );

  return (
    <FeedbackContext.Provider value={api}>
      {children}
      {createPortal(
        <div className="toast-stack" role="status" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`toast toast-${t.kind}`}>
              {t.kind === 'success' ? <CheckCircle2 size={16} /> : t.kind === 'error' ? <XCircle size={16} /> : <Info size={16} />}
              <span>{t.text}</span>
              <button className="toast-close" aria-label="关闭" onClick={() => setToasts((xs) => xs.filter((x) => x.id !== t.id))}>
                <X size={14} />
              </button>
            </div>
          ))}
        </div>,
        document.body,
      )}
      {pending && (
        <ConfirmDialog
          {...pending}
          onClose={(ok) => {
            pending.resolve(ok);
            setPending(null);
          }}
        />
      )}
    </FeedbackContext.Provider>
  );
}

function ConfirmDialog(props: PendingConfirm & { onClose: (ok: boolean) => void }) {
  const [typed, setTyped] = useState('');
  const canConfirm = !props.typeToConfirm || typed.trim() === props.typeToConfirm;
  return (
    <Modal open title={props.title} onClose={() => props.onClose(false)} width={440}
      footer={
        <>
          <Button variant="ghost" onClick={() => props.onClose(false)}>取消</Button>
          <Button variant={props.danger ? 'danger' : 'primary'} disabled={!canConfirm} onClick={() => props.onClose(true)} autoFocus={!props.typeToConfirm && !isTouchDevice()}>
            {props.confirmText || '确定'}
          </Button>
        </>
      }
    >
      <div className="confirm-body">
        {props.danger && <AlertTriangle className="confirm-icon" size={20} />}
        <div>
          {props.description && <div className="confirm-desc">{props.description}</div>}
          {props.typeToConfirm && (
            <label className="field" style={{ marginTop: 12 }}>
              <span className="field-label">
                请输入 <code>{props.typeToConfirm}</code> 以确认
              </span>
              <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus={!isTouchDevice()} />
            </label>
          )}
        </div>
      </div>
    </Modal>
  );
}

// ---------- Modal / Drawer ----------

interface OverlayProps {
  open: boolean;
  title: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}

export function Modal({ open, title, subtitle, onClose, children, footer, width = 560 }: OverlayProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  useOverlay(open, onClose);
  useTouchPanel(panelRef, open);
  if (!open) return null;
  return createPortal(
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={panelRef} className="modal" role="dialog" aria-modal="true" style={{ maxWidth: width }}>
        <div className="overlay-head">
          <div>
            <h2 className="overlay-title">{title}</h2>
            {subtitle && <div className="overlay-sub">{subtitle}</div>}
          </div>
          <button className="icon-btn" aria-label="关闭" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className="overlay-body">{children}</div>
        {footer && <div className="overlay-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Drawer({ open, title, subtitle, onClose, children, footer, width = 640 }: OverlayProps) {
  const panelRef = useRef<HTMLElement>(null);
  useOverlay(open, onClose);
  useTouchPanel(panelRef, open);
  if (!open) return null;
  return createPortal(
    <div className="overlay overlay-drawer" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside ref={panelRef} className="drawer" role="dialog" aria-modal="true" style={{ maxWidth: width }}>
        <div className="overlay-head">
          <div style={{ minWidth: 0 }}>
            <h2 className="overlay-title">{title}</h2>
            {subtitle && <div className="overlay-sub">{subtitle}</div>}
          </div>
          <button className="icon-btn" aria-label="关闭" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className="overlay-body">{children}</div>
        {footer && <div className="overlay-foot">{footer}</div>}
      </aside>
    </div>,
    document.body,
  );
}
