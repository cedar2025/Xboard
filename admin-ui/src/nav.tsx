import type { ReactNode } from 'react';
import {
  Activity, BookOpen, Boxes, CreditCard, FileText, Gift, LayoutDashboard, Megaphone, Network, Palette, Plug, Receipt,
  CalendarCheck, Dices, Route, Server, Settings, Shield, Sparkles, Tags, Ticket, Users, Waypoints, RotateCcw, Award, ChartColumnBig, ShieldAlert, HandCoins, ChartSpline, Inbox, BellRing, HardDrive,
} from 'lucide-react';
import { getSettings } from './lib/api';

export interface NavItem {
  label: string;
  icon: ReactNode;
  /** 新后台内的路由 */
  to?: string;
  /** 还没迁移的页面：跳到旧后台对应的哈希路由 */
  legacy?: string;
  /** 独立页面（如邀请奖励管理） */
  href?: string;
  /** 自定义高亮规则（默认按路由前缀） */
  isActive?: (pathname: string) => boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export function legacyUrl(hash: string): string {
  return `/${getSettings().secure_path}/legacy#${hash}`;
}

export function buildNav(): NavGroup[] {
  return [
    {
      label: '概览',
      items: [
        { label: '仪表盘', icon: <LayoutDashboard size={18} />, to: '/' },
        { label: '经营分析', icon: <ChartColumnBig size={18} />, to: '/analytics' },
        { label: '告警中心', icon: <BellRing size={18} />, to: '/alerts' },
      ],
    },
    {
      label: '用户与财务',
      items: [
        { label: '用户管理', icon: <Users size={18} />, to: '/users' },
        { label: '订单管理', icon: <Receipt size={18} />, to: '/orders' },
        { label: '工单管理', icon: <Ticket size={18} />, to: '/tickets' },
        { label: '优惠券', icon: <Tags size={18} />, to: '/coupons' },
        { label: '礼品卡', icon: <Gift size={18} />, to: '/gift-cards' },
        { label: '邀请奖励', icon: <Award size={18} />, to: '/invite-rewards' },
        { label: '佣金管理', icon: <HandCoins size={18} />, to: '/commission' },
        { label: '流量重置记录', icon: <RotateCcw size={18} />, to: '/traffic-reset-logs' },
        { label: '异常用户', icon: <ShieldAlert size={18} />, to: '/risk' },
      ],
    },
    {
      label: '订阅与节点',
      items: [
        { label: '套餐管理', icon: <Boxes size={18} />, to: '/plans' },
        { label: '节点管理', icon: <Network size={18} />, to: '/nodes' },
        { label: '节点趋势', icon: <ChartSpline size={18} />, to: '/server-trend' },
        { label: '服务器管理', icon: <Server size={18} />, to: '/machines' },
        { label: 'VPS 资产', icon: <HardDrive size={18} />, to: '/vps' },
        { label: '权限组', icon: <Shield size={18} />, to: '/server-groups' },
        { label: '路由管理', icon: <Route size={18} />, to: '/routes' },
      ],
    },
    {
      label: '内容与活动',
      items: [
        { label: '活动管理', icon: <Sparkles size={18} />, to: '/activities' },
        { label: '每日签到', icon: <CalendarCheck size={18} />, to: '/checkin' },
        { label: '幸运抽奖', icon: <Dices size={18} />, to: '/lottery' },
        { label: '公告管理', icon: <Megaphone size={18} />, to: '/notices' },
        { label: '知识库', icon: <BookOpen size={18} />, to: '/knowledge' },
      ],
    },
    {
      label: '系统',
      items: [
        { label: '系统配置', icon: <Settings size={18} />, to: '/settings', isActive: (p) => p.startsWith('/settings') && p !== '/settings/subscribe_template' },
        { label: '支付配置', icon: <CreditCard size={18} />, to: '/payments' },
        { label: '主题配置', icon: <Palette size={18} />, to: '/themes' },
        { label: '插件管理', icon: <Plug size={18} />, to: '/plugins' },
        { label: '邮件模板', icon: <FileText size={18} />, to: '/mail-templates' },
        { label: '邮件记录', icon: <Inbox size={18} />, to: '/mail-log' },
        { label: '订阅模板', icon: <Waypoints size={18} />, to: '/settings/subscribe_template' },
        { label: '系统状态', icon: <Activity size={18} />, to: '/system' },
      ],
    },
  ];
}
