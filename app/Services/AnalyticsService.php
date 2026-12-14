<?php

namespace App\Services;

use App\Models\CommissionLog;
use App\Models\Order;
use App\Models\Payment;
use App\Models\Plan;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * 后台「经营分析」页的统计。
 *
 * 口径（与仪表盘一致）：
 * - 付费订单：状态为开通中/已完成/已折抵，且实付金额 total_amount > 0（不含 0 元单、后台赠送单）；
 * - 按订单创建时间归属日期；金额单位为分。
 * 所有聚合都在 PHP 里按天分桶，不依赖数据库的日期函数，MySQL、SQLite、PostgreSQL 结果一致。
 */
class AnalyticsService
{
    public const PAID_STATUSES = [Order::STATUS_PROCESSING, Order::STATUS_COMPLETED, Order::STATUS_DISCOUNTED];

    /** 续费宽限期：到期后这么多天内再次付费，仍算续费而不是流失 */
    public const RENEW_GRACE_SECONDS = 3 * 86400;

    private const PERIOD_MONTHS = [
        Plan::PERIOD_MONTHLY => 1,
        Plan::PERIOD_QUARTERLY => 3,
        Plan::PERIOD_HALF_YEARLY => 6,
        Plan::PERIOD_YEARLY => 12,
        Plan::PERIOD_TWO_YEARLY => 24,
        Plan::PERIOD_THREE_YEARLY => 36,
    ];

    /** @return Builder<Order> */
    public static function paidOrders(): Builder
    {
        return Order::query()
            ->whereIn('status', self::PAID_STATUSES)
            ->where('total_amount', '>', 0);
    }

    /**
     * 收入概览：KPI（含上一周期对比）、按天按订单类型的收入、按套餐、按支付方式。
     */
    public function overview(int $start, int $end): array
    {
        $length = $end - $start;
        $prevStart = $start - $length;

        $orders = self::paidOrders()
            ->where('created_at', '>=', $start)
            ->where('created_at', '<', $end)
            ->get(['id', 'user_id', 'plan_id', 'payment_id', 'period', 'type', 'total_amount', 'created_at']);

        // 每天、每种订单类型的收入
        $days = [];
        for ($t = $start; $t < $end; $t = strtotime('+1 day', $t)) {
            $days[date('Y-m-d', $t)] = [1 => 0, 2 => 0, 3 => 0, 4 => 0];
        }
        /** @var array<string, array{plan_id: int|null, period: string, amount: int, count: int}> $byPlan */
        $byPlan = [];
        /** @var array<string, array{payment_id: int|null, amount: int, count: int}> $byPayment */
        $byPayment = [];
        foreach ($orders as $o) {
            $created = (int) $o->getRawOriginal('created_at');
            $amount = (int) $o->total_amount;
            $type = in_array((int) $o->type, [1, 2, 3, 4], true) ? (int) $o->type : 1;
            $periodKey = PlanService::getPeriodKey((string) $o->period);
            if ($periodKey === Plan::PERIOD_RESET_TRAFFIC) {
                $type = Order::TYPE_RESET_TRAFFIC;
            }
            $day = date('Y-m-d', $created);
            if (isset($days[$day])) {
                $days[$day][$type] += $amount;
            }

            $planKey = $type === Order::TYPE_RESET_TRAFFIC ? 'reset' : $o->plan_id . '|' . $periodKey;
            $byPlan[$planKey] ??= ['plan_id' => $type === Order::TYPE_RESET_TRAFFIC ? null : (int) $o->plan_id, 'period' => $type === Order::TYPE_RESET_TRAFFIC ? Plan::PERIOD_RESET_TRAFFIC : $periodKey, 'amount' => 0, 'count' => 0];
            $byPlan[$planKey]['amount'] += $amount;
            $byPlan[$planKey]['count']++;

            $payKey = (string) ($o->payment_id ?? 0);
            $byPayment[$payKey] ??= ['payment_id' => $o->payment_id === null ? null : (int) $o->payment_id, 'amount' => 0, 'count' => 0];
            $byPayment[$payKey]['amount'] += $amount;
            $byPayment[$payKey]['count']++;
        }

        $planNames = Plan::whereIn('id', array_filter(array_column($byPlan, 'plan_id')))->pluck('name', 'id');
        $byPlan = array_map(function ($row) use ($planNames) {
            $row['name'] = $row['plan_id'] === null
                ? '流量重置包'
                : ($planNames[$row['plan_id']] ?? ('已删除套餐 #' . $row['plan_id']));
            return $row;
        }, array_values($byPlan));
        usort($byPlan, fn ($a, $b) => $b['amount'] <=> $a['amount']);

        $paymentNames = Payment::whereIn('id', array_filter(array_column($byPayment, 'payment_id')))->pluck('name', 'id');
        $byPayment = array_map(function ($row) use ($paymentNames) {
            $row['name'] = $row['payment_id'] === null
                ? '余额或后台开通'
                : ($paymentNames[$row['payment_id']] ?? ('已删除支付方式 #' . $row['payment_id']));
            return $row;
        }, array_values($byPayment));
        usort($byPayment, fn ($a, $b) => $b['amount'] <=> $a['amount']);

        $daily = [];
        foreach ($days as $date => $v) {
            $daily[] = ['date' => $date, 'new' => $v[1], 'renew' => $v[2], 'upgrade' => $v[3], 'reset' => $v[4]];
        }

        return [
            'range' => ['start' => $start, 'end' => $end, 'prev_start' => $prevStart],
            'current' => $this->summary($start, $end),
            'previous' => $this->summary($prevStart, $start),
            'daily' => $daily,
            'by_plan' => $byPlan,
            'by_payment' => $byPayment,
        ];
    }

    /**
     * 注册转化漏斗：这段时间注册的用户 → 付过款 → 7 天内付款 → 付过 2 次以上；
     * 分邀请注册和自然注册；首单距注册的中位天数；每天注册数和其中已付款数。
     */
    public function funnel(int $start, int $end): array
    {
        $daily = [];
        for ($t = $start; $t < $end; $t = strtotime('+1 day', $t)) {
            $daily[date('Y-m-d', $t)] = ['registered' => 0, 'converted' => 0];
        }
        $blank = ['registered' => 0, 'paid' => 0, 'paid_7d' => 0, 'repeat' => 0];
        $groups = ['all' => $blank, 'invite' => $blank, 'organic' => $blank];
        $daysToFirst = [];

        User::where('created_at', '>=', $start)->where('created_at', '<', $end)
            ->select(['id', 'created_at', 'invite_user_id'])
            ->orderBy('id')
            ->chunk(2000, function ($users) use (&$daily, &$groups, &$daysToFirst) {
                $orders = self::paidOrders()
                    ->whereIn('user_id', $users->pluck('id')->all())
                    ->groupBy('user_id')
                    ->selectRaw('user_id, MIN(created_at) as first_at, COUNT(*) as cnt')
                    ->toBase()
                    ->get()
                    ->keyBy('user_id');
                foreach ($users as $u) {
                    $reg = (int) $u->getRawOriginal('created_at');
                    $day = date('Y-m-d', $reg);
                    $o = $orders[$u->id] ?? null;
                    $paid = $o !== null;
                    foreach (['all', $u->invite_user_id ? 'invite' : 'organic'] as $g) {
                        $groups[$g]['registered']++;
                        if ($paid) {
                            $groups[$g]['paid']++;
                            if ((int) $o->first_at - $reg <= 7 * 86400) {
                                $groups[$g]['paid_7d']++;
                            }
                            if ((int) $o->cnt > 1) {
                                $groups[$g]['repeat']++;
                            }
                        }
                    }
                    if (isset($daily[$day])) {
                        $daily[$day]['registered']++;
                        if ($paid) {
                            $daily[$day]['converted']++;
                        }
                    }
                    if ($paid) {
                        $daysToFirst[] = max(0, ((int) $o->first_at - $reg) / 86400);
                    }
                }
            });

        sort($daysToFirst);
        $n = count($daysToFirst);
        $median = $n ? ($n % 2 ? $daysToFirst[intdiv($n, 2)] : ($daysToFirst[$n / 2 - 1] + $daysToFirst[$n / 2]) / 2) : null;
        $sameDay = $n ? count(array_filter($daysToFirst, fn ($d) => $d < 1)) : 0;

        $list = [];
        foreach ($daily as $date => $v) {
            $list[] = ['date' => $date] + $v;
        }
        return [
            'groups' => $groups,
            'median_days_to_first' => $median === null ? null : round($median, 1),
            'same_day_share' => $n ? round($sameDay / $n * 100, 1) : null,
            'daily' => $list,
        ];
    }

    /**
     * 月度报表：某一年每个月的收入（按订单类型拆分）、订单数、付费人数、首次付费人数、新注册、
     * 优惠券折扣、余额抵扣和已发放佣金。用于记账、对账和导出。
     *
     * @return list<array<string, int|string|null>>
     */
    public function monthly(int $year): array
    {
        $rows = [];
        $firstPaid = self::paidOrders()->groupBy('user_id')->selectRaw('user_id, MIN(created_at) as first_at');
        for ($m = 1; $m <= 12; $m++) {
            $start = mktime(0, 0, 0, $m, 1, $year);
            $end = mktime(0, 0, 0, $m + 1, 1, $year);
            if ($start > time()) {
                break;
            }
            $orders = self::paidOrders()->where('created_at', '>=', $start)->where('created_at', '<', $end);
            $o = (clone $orders)->selectRaw(
                'COALESCE(SUM(total_amount), 0) as income, COUNT(*) as orders, COUNT(DISTINCT user_id) as users, '
                . 'COALESCE(SUM(CASE WHEN type = 1 THEN total_amount ELSE 0 END), 0) as new, '
                . 'COALESCE(SUM(CASE WHEN type = 2 THEN total_amount ELSE 0 END), 0) as renew, '
                . 'COALESCE(SUM(CASE WHEN type = 3 THEN total_amount ELSE 0 END), 0) as upgrade, '
                . 'COALESCE(SUM(CASE WHEN type = 4 THEN total_amount ELSE 0 END), 0) as reset, '
                . 'COALESCE(SUM(discount_amount), 0) as discount, COALESCE(SUM(balance_amount), 0) as balance'
            )->toBase()->first();
            $firstPayers = DB::query()->fromSub(clone $firstPaid, 'f')->where('first_at', '>=', $start)->where('first_at', '<', $end)->count();
            $commission = (int) CommissionLog::where('created_at', '>=', $start)->where('created_at', '<', $end)->sum('get_amount');
            $income = (int) ($o->income ?? 0);
            $rows[] = [
                'month' => sprintf('%d-%02d', $year, $m),
                'income' => $income,
                'new' => (int) ($o->new ?? 0),
                'renew' => (int) ($o->renew ?? 0),
                'upgrade' => (int) ($o->upgrade ?? 0),
                'reset' => (int) ($o->reset ?? 0),
                'orders' => (int) ($o->orders ?? 0),
                'paying_users' => (int) ($o->users ?? 0),
                'first_payers' => $firstPayers,
                'registered' => User::where('created_at', '>=', $start)->where('created_at', '<', $end)->count(),
                'discount' => (int) ($o->discount ?? 0),
                'balance' => (int) ($o->balance ?? 0),
                'commission' => $commission,
                'net' => $income - $commission,
            ];
        }
        return $rows;
    }

    /**
     * 一个时间段的 KPI：收入、付费人数、客单价、新客转化、续费率、佣金。
     */
    public function summary(int $start, int $end): array
    {
        $base = self::paidOrders()->where('created_at', '>=', $start)->where('created_at', '<', $end);
        $income = (int) (clone $base)->sum('total_amount');
        $orderCount = (int) (clone $base)->count();
        $payingUsers = (int) (clone $base)->distinct()->count('user_id');

        // 新客转化：这段时间注册的用户里，到现在为止有过付费订单的比例
        $registered = User::where('created_at', '>=', $start)->where('created_at', '<', $end);
        $registeredCount = (int) (clone $registered)->count();
        $convertedIds = self::paidOrders()
            ->whereIn('user_id', (clone $registered)->select('id'))
            ->distinct()
            ->pluck('user_id');
        $converted = $convertedIds->count();

        $commission = (int) CommissionLog::where('created_at', '>=', $start)->where('created_at', '<', $end)->sum('get_amount');

        $renewal = $this->renewal($start, $end);

        return [
            'income' => $income,
            'order_count' => $orderCount,
            'paying_users' => $payingUsers,
            'arpu' => $payingUsers ? (int) round($income / $payingUsers) : 0,
            'registered' => $registeredCount,
            'converted' => $converted,
            'conversion_rate' => $registeredCount ? round($converted / $registeredCount * 100, 1) : null,
            'commission' => $commission,
            'commission_rate' => $income ? round($commission / $income * 100, 1) : null,
            'renewed' => $renewal['renewed'],
            'churned' => $renewal['churned'],
            'renewal_rate' => $renewal['rate'],
        ];
    }

    /**
     * 续费率 = 续费人数 ÷（续费人数 + 到期未续人数）。
     * - 续费：这段时间里付过款、且之前（含这段时间内更早）付过款的人（不管订单类型，换套餐、过期后再买也算）；
     * - 到期未续：付过款的用户里，到期时间落在这段时间、到现在还没续上的（不含封禁）。
     */
    public function renewal(int $start, int $end): array
    {
        $usersInWindow = self::paidOrders()
            ->where('created_at', '>=', $start)
            ->where('created_at', '<', $end)
            ->distinct()
            ->pluck('user_id');
        // 这段时间里付过款、且截至期末累计付款 2 次以上的人：说明这段时间里至少有一笔是「之前付过款」之后的再次付款
        $renewed = 0;
        foreach ($usersInWindow->chunk(1000) as $chunk) {
            $repeat = self::paidOrders()
                ->whereIn('user_id', $chunk->all())
                ->where('created_at', '<', $end)
                ->groupBy('user_id')
                ->havingRaw('COUNT(*) > 1')
                ->select('user_id');
            $renewed += DB::query()->fromSub($repeat, 'r')->count();
        }

        $churned = $this->churnQuery(max($start, 0), min($end, time()))->count();
        $total = $renewed + $churned;

        return [
            'renewed' => $renewed,
            'churned' => $churned,
            'rate' => $total ? round($renewed / $total * 100, 1) : null,
        ];
    }

    /**
     * 到期未续：付过款、到期时间在 [from, to) 且到现在仍未续上的用户（不含封禁、不含长期有效）。
     */
    /** @return Builder<User> */
    public function churnQuery(int $from, int $to): Builder
    {
        $now = time();
        return User::query()
            ->where('banned', 0)
            ->whereNotNull('expired_at')
            ->where('expired_at', '>=', $from)
            ->where('expired_at', '<', min($to, $now))
            ->whereIn('id', self::paidOrders()->select('user_id'));
    }

    /**
     * 到期未续名单：带累计消费、付费次数、最近一次付费时间，按累计消费从高到低。
     */
    public function churnList(int $days, int $page, int $pageSize): array
    {
        $now = time();
        $from = $now - $days * 86400;
        $orderTable = (new Order())->getTable();
        $userTable = (new User())->getTable();

        $agg = DB::table($orderTable)
            ->whereIn('status', self::PAID_STATUSES)
            ->where('total_amount', '>', 0)
            ->groupBy('user_id')
            ->selectRaw('user_id, SUM(total_amount) as total_paid, COUNT(*) as paid_count, MAX(created_at) as last_paid_at');

        $query = $this->churnQuery($from, $now)
            ->joinSub($agg, 'po', 'po.user_id', '=', $userTable . '.id')
            ->with('plan:id,name')
            ->select([
                $userTable . '.id', $userTable . '.email', $userTable . '.plan_id', $userTable . '.expired_at',
                $userTable . '.remind_expire', 'po.total_paid', 'po.paid_count', 'po.last_paid_at',
            ]);

        $total = (clone $query)->count();
        $rows = $query->orderByDesc('po.total_paid')->orderByDesc($userTable . '.id')
            ->forPage($page, $pageSize)
            ->get()
            ->map(fn (User $u) => [
                'id' => $u->id,
                'email' => $u->email,
                'plan_id' => $u->plan_id,
                'plan_name' => $u->plan?->name,
                'expired_at' => (int) $u->expired_at,
                'total_paid' => (int) $u->getAttribute('total_paid'),
                'paid_count' => (int) $u->getAttribute('paid_count'),
                'last_paid_at' => (int) $u->getAttribute('last_paid_at'),
            ]);

        return ['data' => $rows, 'total' => $total];
    }

    /** 到期未续名单的全部用户 ID（给「批量发召回邮件」用），最多 10000 个 */
    public function churnIds(int $days): array
    {
        $now = time();
        return $this->churnQuery($now - $days * 86400, $now)->orderBy('id')->limit(10000)->pluck('id')->all();
    }

    /**
     * 未来 N 天每天到期的人数（有套餐、未封禁），以及 7 天内到期的人里开了到期提醒的人数。
     */
    public function expiryCalendar(int $days = 30): array
    {
        $today = strtotime('today');
        $end = strtotime("+{$days} days", $today);
        $now = time();
        $buckets = [];
        for ($t = $today; $t < $end; $t = strtotime('+1 day', $t)) {
            $buckets[date('Y-m-d', $t)] = 0;
        }
        $within7 = 0;
        $within7Remind = 0;
        User::query()
            ->where('banned', 0)
            ->whereNotNull('plan_id')
            ->where('expired_at', '>=', $now)
            ->where('expired_at', '<', $end)
            ->select(['id', 'expired_at', 'remind_expire'])
            ->orderBy('id')
            ->chunk(2000, function ($users) use (&$buckets, &$within7, &$within7Remind, $now) {
                foreach ($users as $u) {
                    $day = date('Y-m-d', (int) $u->expired_at);
                    if (isset($buckets[$day])) {
                        $buckets[$day]++;
                    }
                    if ((int) $u->expired_at < $now + 7 * 86400) {
                        $within7++;
                        if ($u->remind_expire) {
                            $within7Remind++;
                        }
                    }
                }
            });

        $list = [];
        foreach ($buckets as $date => $count) {
            $list[] = ['date' => $date, 'count' => $count];
        }
        return ['days' => $list, 'within_7' => $within7, 'within_7_remind' => $within7Remind];
    }

    /**
     * 续费留存：按首单月份分组，看首单满 1/2/3/6 个月时仍在有效期内的比例。
     * 有效期由付费订单的周期推算（续费在到期前下单则顺延，过期后下单则从下单时算起），
     * 一次性套餐视为一直有效，流量重置包不影响有效期。还没满 k 个月的用户不计入该列。
     */
    public function cohorts(int $months = 6, array $offsets = [1, 2, 3, 6]): array
    {
        $now = time();
        $from = strtotime(date('Y-m-01', strtotime('-' . ($months - 1) . ' months', strtotime(date('Y-m-01')))));

        $firsts = self::paidOrders()
            ->groupBy('user_id')
            ->havingRaw('MIN(created_at) >= ?', [$from])
            ->selectRaw('user_id, MIN(created_at) as first_at')
            ->pluck('first_at', 'user_id');

        $cohorts = [];
        for ($m = 0; $m < $months; $m++) {
            $key = date('Y-m', strtotime("+{$m} months", $from));
            $cohorts[$key] = ['month' => $key, 'users' => 0, 'eligible' => array_fill_keys($offsets, 0), 'active' => array_fill_keys($offsets, 0)];
        }

        foreach ($firsts->keys()->chunk(1000) as $chunk) {
            $orders = self::paidOrders()
                ->whereIn('user_id', $chunk->all())
                ->orderBy('created_at')
                ->get(['user_id', 'period', 'created_at'])
                ->groupBy('user_id');
            foreach ($orders as $userId => $list) {
                $first = (int) $firsts[$userId];
                $key = date('Y-m', $first);
                if (!isset($cohorts[$key])) {
                    continue;
                }
                $cohorts[$key]['users']++;
                $intervals = $this->coverage($list->all());
                foreach ($offsets as $k) {
                    $checkpoint = strtotime("+{$k} months", $first) + self::RENEW_GRACE_SECONDS;
                    if ($checkpoint > $now) {
                        continue;
                    }
                    $cohorts[$key]['eligible'][$k]++;
                    foreach ($intervals as [$s, $e]) {
                        if ($s <= $checkpoint && $checkpoint < $e) {
                            $cohorts[$key]['active'][$k]++;
                            break;
                        }
                    }
                }
            }
        }

        return array_values(array_map(function ($c) use ($offsets) {
            $rates = [];
            foreach ($offsets as $k) {
                $rates[(string) $k] = $c['eligible'][$k] ? round($c['active'][$k] / $c['eligible'][$k] * 100, 1) : null;
            }
            return ['month' => $c['month'], 'users' => $c['users'], 'rates' => $rates, 'eligible' => array_map('intval', $c['eligible'])];
        }, $cohorts));
    }

    /**
     * 由一个用户的付费订单（按时间升序）推算有效期区间。
     * @return array<int, array{0:int,1:int}>
     */
    public function coverage(array $orders): array
    {
        $intervals = [];
        $curStart = null;
        $curEnd = null;
        foreach ($orders as $o) {
            $t = (int) (is_array($o) ? $o['created_at'] : $o->getRawOriginal('created_at'));
            $period = PlanService::getPeriodKey((string) (is_array($o) ? $o['period'] : $o->period));
            if ($period === Plan::PERIOD_RESET_TRAFFIC) {
                continue;
            }
            if ($period === Plan::PERIOD_ONETIME) {
                $months = null;
            } else {
                $months = self::PERIOD_MONTHS[$period] ?? null;
                if ($months === null) {
                    continue;
                }
            }
            if ($curEnd !== null && $t <= $curEnd + self::RENEW_GRACE_SECONDS) {
                // 到期前（或宽限期内）续费：从原到期时间顺延
                $curEnd = $months === null ? PHP_INT_MAX : ($curEnd === PHP_INT_MAX ? PHP_INT_MAX : strtotime("+{$months} months", max($curEnd, $t)));
                continue;
            }
            if ($curStart !== null) {
                $intervals[] = [$curStart, $curEnd];
            }
            $curStart = $t;
            $curEnd = $months === null ? PHP_INT_MAX : strtotime("+{$months} months", $t);
        }
        if ($curStart !== null) {
            $intervals[] = [$curStart, $curEnd];
        }
        // 宽限期内续上的，中间的空档也算在有效期内
        return array_map(fn ($i) => [$i[0], $i[1] === PHP_INT_MAX ? PHP_INT_MAX : $i[1] + self::RENEW_GRACE_SECONDS], $intervals);
    }
}
