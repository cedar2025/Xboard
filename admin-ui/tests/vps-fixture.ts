// VPS 资产页的接口桩数据（冒烟测试和截图共用）。IP 用文档保留网段。
const NOW = Math.floor(Date.now() / 1000);
const D = 86400;

type Cur = 'USD' | 'CNY' | 'JPY';
const base = {
  product: null, ip: null, ssh_port: null, cpu: null, ram: null, disk: null, bandwidth: null, traffic_quota_gb: null, traffic_reset_day: null,
  traffic_used_gb: null, price_amount: null, price_currency: 'USD' as Cur, billing_cycle: 'monthly', purchased_at: null, expires_at: null, auto_renew: false,
  purpose: null, status: 'active', panel_url: null, machine_id: null, machine_name: null, notes: null, created_at: NOW - 90 * D, updated_at: NOW,
};
const MONTHS: Record<string, number> = { monthly: 1, quarterly: 3, semiannually: 6, yearly: 12 };

export const vpsItems = [
  { ...base, id: 1, name: '香港入口机', provider: 'RakSmart', product: 'TY 2C2G 国际BGP', region: '香港', ip: '203.0.113.10', ssh_port: 22, cpu: '2核', ram: '2GB', disk: '50GB HDD', bandwidth: '1Gbps',
    traffic_quota_gb: 1000, traffic_reset_day: 1, traffic_used_gb: 412.6, price_amount: 12.99, expires_at: NOW + 5 * D + 3600, purpose: '节点入口', panel_url: 'https://billing.raksmart.com/', machine_id: 3, machine_name: '香港机房 A', notes: '续费价 $11.69，用 SAVE10' },
  { ...base, id: 2, name: '商城主站', provider: 'Kamatera', product: 'Type A 4C8G', region: '东京', ip: '198.51.100.24', ssh_port: 2222, cpu: '4核', ram: '8GB', disk: '80GB SSD', bandwidth: '1Gbps',
    traffic_quota_gb: 5000, traffic_reset_day: 15, traffic_used_gb: 860, price_amount: 36, expires_at: NOW + 52 * D, auto_renew: true, purpose: '商城生产', panel_url: 'https://console.kamatera.com/' },
  { ...base, id: 3, name: '日本住宅出口', provider: 'vps.cat', product: '住宅 IP 1C1G', region: '东京', ip: '203.0.113.77', ssh_port: 22, cpu: '1核', ram: '1GB', disk: '20GB SSD', bandwidth: '300Mbps',
    traffic_quota_gb: 500, traffic_reset_day: 1, traffic_used_gb: 468, price_amount: 300, price_currency: 'CNY' as Cur, billing_cycle: 'quarterly', expires_at: NOW + 2 * D - 7200, purpose: '住宅出口' },
  { ...base, id: 4, name: '洛杉矶中转', provider: 'RackNerd', product: '2.5GB KVM 年付特价', region: '洛杉矶', ip: '198.51.100.130', ssh_port: 22, cpu: '2核', ram: '2.5GB', disk: '45GB SSD', bandwidth: '1Gbps',
    traffic_quota_gb: 3000, traffic_reset_day: 3, traffic_used_gb: 1240, price_amount: 45.98, billing_cycle: 'yearly', expires_at: NOW + 190 * D, purpose: '中转', panel_url: 'https://my.racknerd.com/' },
  { ...base, id: 5, name: '大阪入口机', provider: 'ConoHa', product: '2GB プラン', region: '大阪', ip: '203.0.113.150', ssh_port: 22, cpu: '3核', ram: '2GB', disk: '100GB SSD', bandwidth: '100Mbps',
    price_amount: 1848, price_currency: 'JPY' as Cur, expires_at: NOW + 18 * D, auto_renew: true, purpose: '节点入口' },
  { ...base, id: 6, name: '新加坡灾备', provider: 'RackNerd', product: '1GB KVM', region: '新加坡', ip: '198.51.100.201', ssh_port: 22, cpu: '1核', ram: '1GB', disk: '20GB SSD', bandwidth: '1Gbps',
    traffic_quota_gb: 1000, traffic_reset_day: 1, traffic_used_gb: 12, price_amount: 10.28, billing_cycle: 'yearly', expires_at: NOW + 24 * D, purpose: '灾备', status: 'standby' },
  { ...base, id: 7, name: '美西住宅出口', provider: 'vps.cat', product: '住宅 IP 月付', region: '圣何塞', ip: '203.0.113.201', ssh_port: 22, cpu: '1核', ram: '512MB', disk: '10GB SSD', bandwidth: '200Mbps',
    traffic_quota_gb: 300, traffic_reset_day: 1, traffic_used_gb: 96, price_amount: 88, price_currency: 'CNY' as Cur, expires_at: NOW - 3 * D, purpose: '住宅出口', status: 'expiring', notes: '商家说本周补货再续' },
  { ...base, id: 8, name: '旧香港中转', provider: 'RakSmart', product: 'TY 1C1G', region: '香港', ip: '203.0.113.9', cpu: '1核', ram: '1GB', disk: '30GB HDD', bandwidth: '100Mbps',
    price_amount: 9.9, expires_at: NOW - 40 * D, purpose: '中转', status: 'terminated' },
].map((a) => ({ ...a, monthly_cost: a.price_amount == null ? null : a.price_amount / (MONTHS[a.billing_cycle] ?? 1) }));

const rates: Record<Cur, number> = { USD: 7.15, JPY: 0.048, CNY: 1 };

export function vpsFetch() {
  const live = vpsItems.filter((a) => a.status !== 'terminated');
  const cost: Partial<Record<Cur, number>> = {};
  live.forEach((a) => { if (a.monthly_cost != null) cost[a.price_currency] = (cost[a.price_currency] ?? 0) + a.monthly_cost; });
  const cny = Object.entries(cost).reduce((s, [c, v]) => s + v! * rates[c as Cur], 0);
  const expiring = live.filter((a) => a.expires_at && a.expires_at > NOW && a.expires_at <= NOW + 30 * D).sort((a, b) => a.expires_at! - b.expires_at!);
  const byStatus: Record<string, number> = {};
  vpsItems.forEach((a) => { byStatus[a.status] = (byStatus[a.status] ?? 0) + 1; });
  return {
    items: vpsItems,
    summary: {
      total: live.length, terminated: vpsItems.length - live.length, by_status: byStatus,
      monthly_cost: Object.fromEntries(Object.entries(cost).map(([k, v]) => [k, Math.round(v! * 100) / 100])),
      monthly_cost_cny: Math.round(cny * 100) / 100, expiring_30d: expiring.length,
      expired: live.filter((a) => a.expires_at && a.expires_at <= NOW).length,
      next_expiry: expiring[0] ? { id: expiring[0].id, name: expiring[0].name, expires_at: expiring[0].expires_at } : null,
      rates,
    },
    machines: [{ id: 3, name: '香港机房 A' }],
  };
}

export const vpsAlerts = [
  { key: 'vps_expiry_danger', level: 'danger', title: '2 台 VPS 即将到期或已过期', detail: '3 天内到期且没开自动续费，或已过期但状态仍是使用中。请尽快续费，或把状态改成已退订。', count: 2, link: '/vps',
    items: ['日本住宅出口（vps.cat） ' + new Date((NOW + 2 * D - 7200) * 1000).toISOString().slice(5, 10) + ' 到期，还剩 2 天', '美西住宅出口（vps.cat） 已过期 3 天，状态仍是使用中'] },
  { key: 'vps_expiry', level: 'warning', title: '1 台 VPS 7 天内到期', detail: '这些机器没开自动续费，到期后会被商家停机。', count: 1, link: '/vps',
    items: ['香港入口机（RakSmart） ' + new Date((NOW + 5 * D + 3600) * 1000).toISOString().slice(5, 10) + ' 到期，还剩 6 天'] },
  { key: 'vps_traffic', level: 'warning', title: '1 台 VPS 月流量将用完', detail: '已用流量达到商家月流量额度的 90%，超出后可能限速或额外计费。', count: 1, link: '/vps', items: ['日本住宅出口 已用 468 / 500 GB（94%）'] },
];
