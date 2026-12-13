<?php

namespace App\Support;

use App\Models\Server;
use App\Services\InviteRewardService;
use App\Utils\Dict;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

/**
 * 访客落地页上的「事实类」数字：节点数、覆盖地区、住宅 IP、返佣比例、提现门槛等。
 *
 * 以前这些都写死在 landing.blade.php 里，节点增减、后台改了返佣比例之后页面就过时、误导用户。
 * 现在统一从节点表和后台设置实时读取（节点部分缓存 10 分钟），页面只负责展示。
 */
class LandingFacts
{
    public const CACHE_KEY = 'landing_facts_nodes';
    public const CACHE_TTL = 600;

    /**
     * 地区识别规则，与用户端 ios-app.js 的 FLAG_RULES 保持一致：
     * [国旗, 中文名, 中文关键词正则, 英文代码/城市（整词匹配）]
     */
    private const REGION_RULES = [
        ['🇭🇰', '香港', '香港|港', ['HK', 'HKG', 'Hong ?Kong']],
        ['🇹🇼', '台湾', '台湾|台北|臺', ['TW', 'TWN', 'Taiwan', 'Taipei']],
        ['🇯🇵', '日本', '日本|东京|大阪', ['JP', 'JPN', 'Japan', 'Tokyo', 'Osaka']],
        ['🇸🇬', '新加坡', '新加坡|狮城', ['SG', 'SGP', 'Singapore']],
        ['🇰🇷', '韩国', '韩国|首尔', ['KR', 'KOR', 'Korea', 'Seoul']],
        ['🇺🇸', '美国', '美国|洛杉矶|西雅图|圣何塞|纽约|硅谷', ['US', 'USA', 'United ?States', 'Los ?Angeles', 'Seattle', 'San ?Jose', 'New ?York']],
        ['🇬🇧', '英国', '英国|伦敦', ['UK', 'GB', 'GBR', 'London']],
        ['🇩🇪', '德国', '德国|法兰克福', ['DE', 'DEU', 'Germany', 'Frankfurt']],
        ['🇨🇦', '加拿大', '加拿大|多伦多', ['CA', 'CAN', 'Canada', 'Toronto']],
        ['🇮🇳', '印度', '印度|孟买', ['IN', 'IND', 'India', 'Mumbai']],
        ['🇫🇷', '法国', '法国|巴黎', ['FR', 'FRA', 'France', 'Paris']],
        ['🇳🇱', '荷兰', '荷兰|阿姆斯特丹', ['NL', 'NLD', 'Netherlands', 'Amsterdam']],
        ['🇦🇺', '澳大利亚', '澳大利亚|澳洲|悉尼', ['AU', 'AUS', 'Australia', 'Sydney']],
        ['🇷🇺', '俄罗斯', '俄罗斯|莫斯科', ['RU', 'RUS', 'Russia', 'Moscow']],
        ['🇹🇷', '土耳其', '土耳其|伊斯坦布尔', ['TR', 'TUR', 'Turkey', 'Istanbul']],
        ['🇲🇾', '马来西亚', '马来西亚|吉隆坡', ['MYS', 'Malaysia', 'Kuala ?Lumpur']],
        ['🇹🇭', '泰国', '泰国|曼谷', ['TH', 'THA', 'Thailand', 'Bangkok']],
        ['🇻🇳', '越南', '越南|胡志明|河内', ['VN', 'VNM', 'Vietnam', 'Hanoi']],
        ['🇵🇭', '菲律宾', '菲律宾|马尼拉', ['PH', 'PHL', 'Philippines', 'Manila']],
    ];

    public static function get(): array
    {
        $nodes = self::nodeFacts();
        $methods = admin_setting('commission_withdraw_method', Dict::WITHDRAW_METHOD_WHITELIST_DEFAULT);
        $withdrawLimit = (float) admin_setting('commission_withdraw_limit', 100);

        return $nodes + [
            'commission_rate' => (int) admin_setting('invite_commission', 10),
            'withdraw_enabled' => !(int) admin_setting('withdraw_close_enable', 0),
            'withdraw_limit' => rtrim(rtrim(number_format($withdrawLimit, 2, '.', ''), '0'), '.'),
            'withdraw_methods' => array_values(array_filter(is_array($methods) ? $methods : [], 'is_string')),
            'trial_plan_id' => InviteRewardService::trialPlanId(),
        ];
    }

    /** 节点统计，只算前台可见（show=1）的节点 */
    public static function nodeFacts(): array
    {
        $empty = ['node_count' => 0, 'regions' => [], 'residential_count' => 0, 'residential_regions' => []];
        try {
            return Cache::remember(self::CACHE_KEY, self::CACHE_TTL, function () {
                $names = Server::query()->where('show', true)->pluck('name')->all();
                return self::summarize($names);
            });
        } catch (\Throwable $e) {
            // 落地页不能因为统计失败打不开，取不到就按「无数据」展示通用文案
            Log::warning('落地页节点统计失败', ['error' => $e->getMessage()]);
            return $empty;
        }
    }

    /**
     * 按节点名统计地区。地区按节点数从多到少排列；识别不出地区的节点只计入总数。
     *
     * @param string[] $names
     */
    public static function summarize(array $names): array
    {
        $regions = [];
        $residential = [];
        $residentialCount = 0;
        foreach ($names as $name) {
            $name = (string) $name;
            $region = self::regionOf($name);
            $isResidential = mb_strpos($name, '住宅') !== false;
            if ($isResidential) {
                $residentialCount++;
            }
            if (!$region) {
                continue;
            }
            $key = $region[1];
            $regions[$key] ??= ['flag' => $region[0], 'name' => $region[1], 'count' => 0];
            $regions[$key]['count']++;
            if ($isResidential) {
                $residential[$key] ??= ['flag' => $region[0], 'name' => $region[1], 'count' => 0];
                $residential[$key]['count']++;
            }
        }
        $sort = fn ($a, $b) => $b['count'] <=> $a['count'];
        uasort($regions, $sort);
        uasort($residential, $sort);

        return [
            'node_count' => count($names),
            'regions' => array_values($regions),
            'residential_count' => $residentialCount,
            'residential_regions' => array_values($residential),
        ];
    }

    /** 返回 [国旗, 中文名]，识别不出返回 null。节点名自带国旗 emoji 时优先用它 */
    public static function regionOf(string $name): ?array
    {
        foreach (self::REGION_RULES as $rule) {
            if (mb_strpos($name, $rule[0]) !== false) {
                return [$rule[0], $rule[1]];
            }
        }
        foreach (self::REGION_RULES as $rule) {
            if (preg_match('/' . $rule[2] . '/u', $name)) {
                return [$rule[0], $rule[1]];
            }
            $en = '/(^|[^A-Za-z])(' . implode('|', $rule[3]) . ')(?=[^A-Za-z]|$)/i';
            if (preg_match($en, $name)) {
                return [$rule[0], $rule[1]];
            }
        }
        return null;
    }
}
