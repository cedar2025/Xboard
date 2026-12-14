import { lazy, Suspense } from 'react';
import { createHashRouter, Navigate, Outlet, RouterProvider } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { ThemeProvider } from './lib/theme';
import { FeedbackProvider } from './components/feedback';
import { Layout } from './components/Layout';
import { Empty, Spinner } from './components/ui';
import { LoginPage } from './pages/Login';

const DashboardPage = lazy(() => import('./pages/Dashboard'));
const AnalyticsPage = lazy(() => import('./pages/analytics/AnalyticsPage'));
const RiskPage = lazy(() => import('./pages/users/RiskPage'));
const CommissionPage = lazy(() => import('./pages/finance/CommissionPage'));
const ServerTrendPage = lazy(() => import('./pages/servers/ServerTrendPage'));
const MailLogPage = lazy(() => import('./pages/system/MailLogPage'));
const AlertsPage = lazy(() => import('./pages/system/AlertsPage'));
const UsersPage = lazy(() => import('./pages/users/UsersPage'));
const OrdersPage = lazy(() => import('./pages/orders/OrdersPage'));
const PlansPage = lazy(() => import('./pages/plans/PlansPage'));
const NodesPage = lazy(() => import('./pages/servers/NodesPage'));
const MachinesPage = lazy(() => import('./pages/servers/MachinesPage'));
const VpsPage = lazy(() => import('./pages/servers/VpsPage'));
const GroupsPage = lazy(() => import('./pages/servers/GroupsPage'));
const RoutesPage = lazy(() => import('./pages/servers/RoutesPage'));
const TicketsPage = lazy(() => import('./pages/tickets/TicketsPage'));
const NoticesPage = lazy(() => import('./pages/content/NoticesPage'));
const ActivitiesPage = lazy(() => import('./pages/content/ActivitiesPage'));
const CheckinPage = lazy(() => import('./pages/content/CheckinPage'));
const LotteryPage = lazy(() => import('./pages/content/LotteryPage'));
const KnowledgePage = lazy(() => import('./pages/content/KnowledgePage'));
const CouponsPage = lazy(() => import('./pages/finance/CouponsPage'));
const GiftCardsPage = lazy(() => import('./pages/finance/giftCards/GiftCardsPage'));
const TrafficResetPage = lazy(() => import('./pages/users/TrafficResetPage'));
const InviteRewardsPage = lazy(() => import('./pages/users/InviteRewardsPage'));
const SettingsPage = lazy(() => import('./pages/settings/SettingsPage'));
const PaymentsPage = lazy(() => import('./pages/system/PaymentsPage'));
const ThemesPage = lazy(() => import('./pages/system/ThemesPage'));
const PluginsPage = lazy(() => import('./pages/system/PluginsPage'));
const MailTemplatesPage = lazy(() => import('./pages/system/MailTemplatesPage'));
const SystemPage = lazy(() => import('./pages/system/SystemPage'));

function Protected() {
  const { token } = useAuth();
  if (!token) return <LoginPage />;
  return (
    <Layout>
      <Suspense fallback={<Spinner />}>
        <Outlet />
      </Suspense>
    </Layout>
  );
}

// 旧版后台的页面地址（书签、旧链接 /{后台路径}#/user/manage 等）跳到新版对应页面
const LEGACY_PATHS: Record<string, string> = {
  '/user/manage': '/users',
  '/user/ticket': '/tickets',
  '/finance/order': '/orders',
  '/finance/plan': '/plans',
  '/finance/coupon': '/coupons',
  '/finance/gift-card': '/gift-cards',
  '/server/manage': '/nodes',
  '/server/machine': '/machines',
  '/server/group': '/server-groups',
  '/server/route': '/routes',
  '/config/notice': '/notices',
  '/config/knowledge': '/knowledge',
  '/config/payment': '/payments',
  '/config/plugin': '/plugins',
  '/config/theme': '/themes',
  '/config/system': '/settings/site',
  '/config/system/safe': '/settings/safe',
  '/config/system/subscribe': '/settings/subscribe',
  '/config/system/invite': '/settings/invite',
  '/config/system/server': '/settings/server',
  '/config/system/email': '/settings/email',
  '/config/system/telegram': '/settings/telegram',
  '/config/system/app': '/settings/app',
  '/config/system/subscribe-template': '/settings/subscribe_template',
};

// 用哈希路由：Laravel 只需要为 /{secure_path} 一个地址返回页面
const router = createHashRouter([
  {
    element: <Protected />,
    children: [
      { path: '/', element: <DashboardPage /> },
      { path: '/analytics', element: <AnalyticsPage /> },
      { path: '/users', element: <UsersPage /> },
      { path: '/risk', element: <RiskPage /> },
      { path: '/commission', element: <CommissionPage /> },
      { path: '/server-trend', element: <ServerTrendPage /> },
      { path: '/mail-log', element: <MailLogPage /> },
      { path: '/alerts', element: <AlertsPage /> },
      { path: '/orders', element: <OrdersPage /> },
      { path: '/plans', element: <PlansPage /> },
      { path: '/nodes', element: <NodesPage /> },
      { path: '/machines', element: <MachinesPage /> },
      { path: '/vps', element: <VpsPage /> },
      { path: '/server-groups', element: <GroupsPage /> },
      { path: '/routes', element: <RoutesPage /> },
      { path: '/tickets', element: <TicketsPage /> },
      { path: '/activities', element: <ActivitiesPage /> },
      { path: '/checkin', element: <CheckinPage /> },
      { path: '/lottery', element: <LotteryPage /> },
      { path: '/notices', element: <NoticesPage /> },
      { path: '/knowledge', element: <KnowledgePage /> },
      { path: '/coupons', element: <CouponsPage /> },
      { path: '/gift-cards', element: <GiftCardsPage /> },
      { path: '/traffic-reset-logs', element: <TrafficResetPage /> },
      { path: '/invite-rewards', element: <InviteRewardsPage /> },
      { path: '/settings', element: <Navigate to="/settings/site" replace /> },
      { path: '/settings/:section', element: <SettingsPage /> },
      { path: '/payments', element: <PaymentsPage /> },
      { path: '/themes', element: <ThemesPage /> },
      { path: '/plugins', element: <PluginsPage /> },
      { path: '/mail-templates', element: <MailTemplatesPage /> },
      { path: '/system', element: <SystemPage /> },
      { path: '/sign-in', element: <Navigate to="/" replace /> },
      ...Object.entries(LEGACY_PATHS).map(([from, to]) => ({ path: from, element: <Navigate to={to} replace /> })),
      { path: '*', element: <Empty title="页面不存在" description="请从左侧菜单进入" /> },
    ],
  },
]);

export function App() {
  return (
    <ThemeProvider>
      <FeedbackProvider>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </FeedbackProvider>
    </ThemeProvider>
  );
}
