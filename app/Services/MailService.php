<?php

namespace App\Services;

use App\Jobs\SendEmailJob;
use App\Models\MailLog;
use App\Models\MailTemplate;
use App\Models\User;
use App\Utils\CacheKey;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class MailService
{
    // Render {{key}} / {{key|default}} placeholders.
    private static function renderPlaceholders(string $template, array $vars): string
    {
        if ($template === '' || empty($vars)) {
            return $template;
        }

        return (string) preg_replace_callback('/\{\{\s*([a-zA-Z0-9_.-]+)(?:\|([^}]*))?\s*\}\}/', function ($m) use ($vars) {
            $key = $m[1] ?? '';
            $default = array_key_exists(2, $m) ? trim((string) $m[2]) : null;

            if (!array_key_exists($key, $vars) || $vars[$key] === null || $vars[$key] === '') {
                return $default !== null ? $default : $m[0];
            }

            $value = $vars[$key];
            if (is_bool($value)) {
                return $value ? '1' : '0';
            }
            if (is_scalar($value)) {
                return (string) $value;
            }

            return json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '';
        }, $template);
    }

    /**
     * 获取需要发送提醒的用户总数
     */
    public function getTotalUsersNeedRemind(): int
    {
        return User::where(function ($query) {
            $query->where('remind_expire', true)
                ->orWhere('remind_traffic', true);
        })
            ->where('banned', false)
            ->whereNotNull('email')
            ->count();
    }

    /**
     * 分块处理用户提醒邮件
     */
    public function processUsersInChunks(int $chunkSize, ?callable $progressCallback = null): array
    {
        $statistics = [
            'processed_users' => 0,
            'expire_emails' => 0,
            'traffic_emails' => 0,
            'errors' => 0,
            'skipped' => 0,
        ];

        User::select('id', 'email', 'plan_id', 'expired_at', 'transfer_enable', 'u', 'd', 'remind_expire', 'remind_traffic')
            ->where(function ($query) {
                $query->where('remind_expire', true)
                    ->orWhere('remind_traffic', true);
            })
            ->where('banned', false)
            ->whereNotNull('email')
            ->chunk($chunkSize, function ($users) use (&$statistics, $progressCallback) {
                $this->processUserChunk($users, $statistics);

                if ($progressCallback) {
                    $progressCallback();
                }

                // 定期清理内存
                if ($statistics['processed_users'] % 2500 === 0) {
                    gc_collect_cycles();
                }
            });

        return $statistics;
    }

    /**
     * 处理用户块
     */
    private function processUserChunk($users, array &$statistics): void
    {
        foreach ($users as $user) {
            try {
                $statistics['processed_users']++;
                $emailsSent = 0;

                // 检查并发送过期提醒
                if ($user->remind_expire && $this->shouldSendExpireRemind($user)) {
                    $this->remindExpire($user);
                    $statistics['expire_emails']++;
                    $emailsSent++;
                }

                // 检查并发送流量提醒
                if ($user->remind_traffic && $this->shouldSendTrafficRemind($user)) {
                    $this->remindTraffic($user);
                    $statistics['traffic_emails']++;
                    $emailsSent++;
                }

                if ($emailsSent === 0) {
                    $statistics['skipped']++;
                }

            } catch (\Exception $e) {
                $statistics['errors']++;

                Log::error('发送提醒邮件失败', [
                    'user_id' => $user->id,
                    'email' => $user->email,
                    'error' => $e->getMessage()
                ]);
            }
        }
    }

    /**
     * 检查是否应该发送过期提醒
     */
    private function shouldSendExpireRemind(User $user): bool
    {
        if ($user->expired_at === NULL) {
            return false;
        }
        $expiredAt = $user->expired_at;
        $now = time();
        if (($expiredAt - 86400) < $now && $expiredAt > $now) {
            return true;
        }
        return false;
    }

    /**
     * 检查是否应该发送流量提醒
     */
    private function shouldSendTrafficRemind(User $user): bool
    {
        if ($user->transfer_enable <= 0) {
            return false;
        }

        $usedBytes = $user->u + $user->d;
        $usageRatio = $usedBytes / $user->transfer_enable;

        // 流量使用超过80%时发送提醒
        return $usageRatio >= 0.8;
    }

    public function remindTraffic(User $user)
    {
        if (!$user->remind_traffic)
            return;
        if (!$this->remindTrafficIsWarnValue($user->u, $user->d, $user->transfer_enable))
            return;
        // 体验包用户：升级码可用时发带码的升级邮件（独立去重），码不可用才退回下面的普通提醒
        if (TrialUpgradeMailService::isTrialUser($user)) {
            $offer = TrialUpgradeMailService::offer();
            if ($offer !== null) {
                $this->remindTrialUpgrade($user, $offer);
                return;
            }
        }
        $flag = CacheKey::get('LAST_SEND_EMAIL_REMIND_TRAFFIC', $user->id);
        if (Cache::get($flag))
            return;
        // 防重（持久化）：缓存会在部署清缓存时丢失，仅靠缓存去重部署后会重复发送。
        // 邮件日志是持久的，已发过的以它为准；查到已发就补写缓存标志后跳过。
        if (MailLog::where('email', $user->email)
            ->where('template_name', 'like', '%remindTraffic%')
            ->whereNull('error')
            ->exists()) {
            Cache::put($flag, 1, 3650 * 24 * 3600);
            return;
        }
        // 发过一次以后不再发（仅限从未收到过提醒的新用户），有效期 10 年
        if (!Cache::put($flag, 1, 3650 * 24 * 3600))
            return;

        // 普通流量提醒不带优惠码。体验包用户的带码版本见 remindTrialUpgrade（2026-12-15 需求 v2 改回体验包带升级码）。
        SendEmailJob::dispatch([
            'email' => $user->email,
            'subject' => __('The traffic usage in :app_name has reached 80%', [
                'app_name' => admin_setting('app_name', 'XBoard')
            ]),
            'template_name' => 'remindTrafficPlain',
            'template_value' => [
                'name' => admin_setting('app_name', 'XBoard'),
                'url' => admin_setting('app_url')
            ]
        ]);
    }

    public function remindExpire(User $user)
    {
        if (!$this->shouldSendExpireRemind($user)) {
            return;
        }

        // 防重：提醒任务每小时跑一次、窗口是到期前 24 小时，不去重会连发最多 24 封。
        // 以 expired_at 区分到期周期：续费后 expired_at 变化，新周期可再提醒一次。
        $flag = CacheKey::get('LAST_SEND_EMAIL_REMIND_EXPIRE', $user->id . '_' . $user->expired_at);
        if (Cache::get($flag)) {
            return;
        }
        // 防重（持久化）：缓存会在部署清缓存时丢失，仅靠缓存去重部署后会重复发送。
        // 本周期窗口内（expired_at 前 24 小时起）已有成功发送记录就跳过并补写缓存。
        if (MailLog::where('email', $user->email)
            ->where('template_name', 'like', '%remindExpire%')
            ->whereNull('error')
            ->where('created_at', '>=', $user->expired_at - 86400)
            ->exists()) {
            Cache::put($flag, 1, 7 * 24 * 3600);
            return;
        }
        if (!Cache::put($flag, 1, 7 * 24 * 3600)) {
            return;
        }

        // 体验包用户到期前还没升级：升级码可用时发带码版本。模板名以 remindExpire 开头，和普通版共用上面的周期去重
        $offer = TrialUpgradeMailService::isTrialUser($user) ? TrialUpgradeMailService::offer() : null;
        if ($offer !== null) {
            SendEmailJob::dispatch([
                'email' => $user->email,
                'subject' => "体验包明天到期，升级月付{$offer['coupon_desc']}",
                'template_name' => TrialUpgradeMailService::TEMPLATE_EXPIRE,
                'template_value' => $this->trialUpgradeVars($offer),
            ]);
            return;
        }

        SendEmailJob::dispatch([
            'email' => $user->email,
            'subject' => __('The service in :app_name is about to expire', [
                'app_name' => admin_setting('app_name', 'XBoard')
            ]),
            'template_name' => 'remindExpire',
            'template_value' => [
                'name' => admin_setting('app_name', 'XBoard'),
                'url' => admin_setting('app_url')
            ]
        ]);
    }

    /**
     * 体验包流量用到 80% 的升级邮件（带升级优惠码）。
     * 去重和普通流量提醒分开：收到过普通版的体验包用户，码可用后仍能收到一次带码版；每人一生一次。
     */
    private function remindTrialUpgrade(User $user, array $offer): void
    {
        $flag = CacheKey::get('LAST_SEND_EMAIL_TRIAL_UPGRADE', $user->id);
        if (Cache::get($flag)) {
            return;
        }
        if (MailLog::where('email', $user->email)
            ->where('template_name', 'like', '%' . TrialUpgradeMailService::TEMPLATE_TRAFFIC . '%')
            ->whereNull('error')
            ->exists()) {
            Cache::put($flag, 1, 3650 * 24 * 3600);
            return;
        }
        if (!Cache::put($flag, 1, 3650 * 24 * 3600)) {
            return;
        }
        SendEmailJob::dispatch([
            'email' => $user->email,
            'subject' => "体验包流量快用完了？升级月付{$offer['coupon_desc']}",
            'template_name' => TrialUpgradeMailService::TEMPLATE_TRAFFIC,
            'template_value' => $this->trialUpgradeVars($offer),
        ]);
    }

    /** @param array{coupon_code: string, coupon_desc: string, coupon_expire: string, price_text: string} $offer */
    private function trialUpgradeVars(array $offer): array
    {
        return [
            'name' => admin_setting('app_name', 'XBoard'),
            'url' => admin_setting('app_url'),
        ] + $offer;
    }

    private function remindTrafficIsWarnValue($u, $d, $transfer_enable)
    {
        $ud = $u + $d;
        if (!$ud)
            return false;
        if (!$transfer_enable)
            return false;
        $percentage = ($ud / $transfer_enable) * 100;
        if ($percentage < 80)
            return false;
        // 注意（2026-12-01 修）：之前这里有 if ($percentage >= 100) return false，
        // 导致用量从 80% 以下直接冲过 100% 的用户（两次每小时检查之间烧完）
        // 永远收不到提醒。去掉上限，>=80% 都提醒（含已超量），去重逻辑
        // （缓存 + 邮件日志）保证每人只发一次，不会重复发。
        return true;
    }

    /**
     * 发送邮件
     *
     * @param array $params 包含邮件参数的数组，必须包含以下字段：
     *   - email: 收件人邮箱地址
     *   - subject: 邮件主题
     *   - template_name: 邮件模板名称，例如 "welcome" 或 "password_reset"
     *   - template_value: 邮件模板变量，一个关联数组，包含模板中需要替换的变量和对应的值
     * @return array 包含邮件发送结果的数组，包含以下字段：
     *   - email: 收件人邮箱地址
     *   - subject: 邮件主题
     *   - template_name: 邮件模板名称
     *   - error: 如果邮件发送失败，包含错误信息；否则为 null
     *   - channel: 实际走的通道（resend / mailjet）
     * @throws \InvalidArgumentException 如果 $params 参数缺少必要的字段，抛出此异常
     */
    public static function sendEmail(array $params)
    {
        if (admin_setting('email_host')) {
            Config::set('mail.host', admin_setting('email_host', config('mail.host')));
            Config::set('mail.port', admin_setting('email_port', config('mail.port')));
            Config::set('mail.encryption', admin_setting('email_encryption', config('mail.encryption')));
            Config::set('mail.username', admin_setting('email_username', config('mail.username')));
            Config::set('mail.password', admin_setting('email_password', config('mail.password')));
            Config::set('mail.from.address', admin_setting('email_from_address', config('mail.from.address')));
            Config::set('mail.from.name', admin_setting('app_name', 'XBoard'));
        }
        $email = $params['email'];
        $subject = $params['subject'];
        $templateName = $params['template_name'];

        $templateValue = $params['template_value'] ?? [];
        $vars = is_array($templateValue) ? ($templateValue['vars'] ?? []) : [];
        $contentMode = is_array($templateValue) ? ($templateValue['content_mode'] ?? null) : null;

        if (is_array($vars) && !empty($vars)) {
            $subject = self::renderPlaceholders((string) $subject, $vars);

            if (is_array($templateValue) && isset($templateValue['content']) && is_string($templateValue['content'])) {
                $templateValue['content'] = self::renderPlaceholders($templateValue['content'], $vars);
            }
        }

        if ($contentMode === 'text' && is_array($templateValue) && isset($templateValue['content']) && is_string($templateValue['content'])) {
            $templateValue['content'] = e($templateValue['content']);
        }

        $params['template_value'] = $templateValue;

        // Check for DB template override (cached to avoid per-email queries in bulk sends).
        // Cache 'none' sentinel for templates that don't exist in DB.
        $cacheKey = "mail_template:{$templateName}";
        $cached = Cache::get($cacheKey);
        if ($cached === null) {
            $dbTemplate = MailTemplate::where('name', $templateName)->first();
            Cache::put($cacheKey, $dbTemplate ?: 'none', 3600);
        } else {
            $dbTemplate = ($cached === 'none') ? null : $cached;
        }

        // 主通道（当前为 Resend SMTP，见 .env MAIL_HOST）失败时自动切到 Mailjet 备用通道。
        // 注意：Mailjet 免费版目前临时限制 50 封/小时；主通道长期不可用时备用通道也会触顶，
        // 届时须先恢复主通道或联系 Mailjet 提额，不要无限制重试。
        $channel = 'resend';
        $primaryMailConfig = config('mail');
        try {
            $subject = self::deliver($dbTemplate, $params, $email, $subject, $templateName, $templateValue);
            $error = null;
        } catch (\Exception $e) {
            Log::error($e);
            $error = $e->getMessage();
            if (self::mailjetConfigured()) {
                try {
                    self::applyMailjetConfig();
                    // Mailer 实例已按主通道配置缓存，必须 purge 后重建，否则重试仍走旧传输。
                    Mail::purge();
                    $subject = self::deliver($dbTemplate, $params, $email, $subject, $templateName, $templateValue);
                    $channel = 'mailjet';
                    $error = null;
                    Log::warning('mail failover: primary channel failed, sent via Mailjet', [
                        'email' => $email,
                        'template_name' => $templateName,
                        'primary_error' => $e->getMessage(),
                    ]);
                } catch (\Exception $e2) {
                    Log::error($e2);
                    $error = $e->getMessage() . ' | mailjet failover failed: ' . $e2->getMessage();
                } finally {
                    // 恢复主通道配置并 purge，让同一 Octane worker 里的下一封邮件重新走主通道。
                    Config::set('mail', $primaryMailConfig);
                    Mail::purge();
                }
            }
        }
        $log = [
            'email' => $params['email'],
            'subject' => $params['subject'],
            'template_name' => $params['template_name'],
            'error' => $error,
        ];
        MailLog::create($log);
        // channel 只返回给调用方，不写入 v2_mail_log（该表没有 channel 列）。
        // 注意：绝不在返回里放 config('mail')——它含 SMTP 密码明文；
        // ConfigController::testSendMail 会把返回值原样返回给浏览器，tinker 也会打印。
        $log['channel'] = $channel;
        return $log;
    }

    /**
     * 实际投递一次（主通道或备用通道都走这里）。返回最终主题（DB 模板可能改写主题）。
     */
    private static function deliver($dbTemplate, array &$params, string $email, string $subject, string $templateName, mixed $templateValue): string
    {
        if ($dbTemplate) {
            $renderVars = self::buildSafeVars(is_array($templateValue) ? $templateValue : []);
            $renderedSubject = self::renderPlaceholders($dbTemplate->subject, $renderVars);
            $renderedContent = self::renderPlaceholders($dbTemplate->content, $renderVars);
            $subject = $renderedSubject ?: $subject;

            Mail::html($renderedContent, function ($message) use ($email, $subject) {
                $message->to($email)->subject($subject);
            });
            $params['template_name'] = 'db:' . $templateName;
        } else {
            $params['template_name'] = 'mail.default.' . $templateName;
            Mail::send(
                $params['template_name'],
                $params['template_value'],
                function ($message) use ($email, $subject) {
                    $message->to($email)->subject($subject);
                }
            );
        }
        return $subject;
    }

    /**
     * 是否配置了 Mailjet 备用通道（MAILJET_API_KEY / MAILJET_SECRET_KEY）。
     * 凭证在 config/services.php（mailjet）里读，不放 config/mail.php，
     * 避免随 mail 配置写进 v2_mail_log。
     */
    public static function mailjetConfigured(): bool
    {
        return (bool) config('services.mailjet.key') && (bool) config('services.mailjet.secret');
    }

    /**
     * 把运行时发信配置切到 Mailjet SMTP（in-v3.mailjet.com:587，TLS）。
     * 发件人保持与主通道一致（support@mail.sp1128.top）。
     */
    private static function applyMailjetConfig(): void
    {
        Config::set('mail.host', 'in-v3.mailjet.com');
        Config::set('mail.port', 587);
        Config::set('mail.encryption', 'tls');
        Config::set('mail.username', config('services.mailjet.key'));
        Config::set('mail.password', config('services.mailjet.secret'));
    }

    /**
     * Build HTML-escaped vars for DB template rendering.
     */
    private static function buildSafeVars(array $templateValue): array
    {
        $safe = [];
        foreach ($templateValue as $key => $value) {
            if (is_scalar($value)) {
                $safe[$key] = e((string) $value);
            }
        }
        // 'content' may be pre-escaped text or admin-authored HTML.
        // For text mode, apply nl2br so line breaks survive in DB templates
        // (Blade templates handle this with {!! nl2br($content) !!}).
        if (isset($templateValue['content'])) {
            $content = (string) $templateValue['content'];
            $contentMode = $templateValue['content_mode'] ?? null;
            $safe['content'] = ($contentMode === 'text') ? nl2br($content) : $content;
        }
        return $safe;
    }
}
