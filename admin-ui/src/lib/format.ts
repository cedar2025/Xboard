// 展示用的格式化函数。后端约定：
// - 流量字段（transfer_enable / u / d）单位是字节
// - 用户余额、佣金在 user/fetch 里已经除以 100（元）；订单金额字段仍是「分」
// - 时间戳是 Unix 秒

const GB = 1024 ** 3;

export function formatBytes(bytes: number | null | undefined, digits = 2): string {
  if (bytes == null || isNaN(Number(bytes))) return '-';
  const n = Number(bytes);
  if (n === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const neg = n < 0;
  let v = Math.abs(n);
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${neg ? '-' : ''}${v.toFixed(i === 0 ? 0 : digits)} ${units[i]}`;
}

export function bytesToGB(bytes: number | null | undefined): number {
  if (!bytes) return 0;
  return Math.round((Number(bytes) / GB) * 100) / 100;
}

export function gbToBytes(gb: number): number {
  return Math.round(gb * GB);
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatDate(ts: number | null | undefined, withTime = true): string {
  if (!ts) return '-';
  const d = new Date(Number(ts) * 1000);
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return withTime ? `${date} ${pad(d.getHours())}:${pad(d.getMinutes())}` : date;
}

export function formatRelative(ts: number | null | undefined): string {
  if (!ts) return '从未';
  const diff = Math.floor(Date.now() / 1000) - Number(ts);
  if (diff < 0) return formatDate(ts);
  if (diff < 60) return '刚刚';
  if (diff < 3600) return `${Math.floor(diff / 60)} 分钟前`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} 小时前`;
  if (diff < 86400 * 30) return `${Math.floor(diff / 86400)} 天前`;
  return formatDate(ts, false);
}

/** 订单等接口里的「分」转成「¥ 元」 */
export function formatCents(cents: number | null | undefined): string {
  if (cents == null) return '-';
  return `¥${(Number(cents) / 100).toFixed(2)}`;
}

/** 已经是「元」的数值 */
export function formatYuan(yuan: number | null | undefined): string {
  if (yuan == null) return '-';
  return `¥${Number(yuan).toFixed(2)}`;
}

export function daysUntil(ts: number | null | undefined): number | null {
  if (!ts) return null;
  return Math.ceil((Number(ts) * 1000 - Date.now()) / 86400000);
}

/** datetime-local 输入框的值 <-> Unix 秒 */
export function tsToLocalInput(ts: number | null | undefined): string {
  if (!ts) return '';
  const d = new Date(Number(ts) * 1000);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function localInputToTs(v: string): number | null {
  if (!v) return null;
  const t = new Date(v).getTime();
  return isNaN(t) ? null : Math.floor(t / 1000);
}

export function percent(part: number, total: number): number {
  if (!total) return 0;
  return Math.min(100, Math.max(0, (part / total) * 100));
}

export function classNames(...xs: Array<string | false | null | undefined>): string {
  return xs.filter(Boolean).join(' ');
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

/** Horizon 的统计周期（分钟）转成易读文字：60 → 1 小时，10080 → 7 天 */
export function formatMinutes(min: number | null | undefined): string {
  if (min == null || Number.isNaN(Number(min))) return '-';
  const m = Number(min);
  if (m % 1440 === 0) return `${m / 1440} 天`;
  if (m % 60 === 0) return `${m / 60} 小时`;
  return `${m} 分钟`;
}

/** datetime-local 输入框要的本地时间格式：2026-12-14T18:30 */
export function toLocalInput(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
