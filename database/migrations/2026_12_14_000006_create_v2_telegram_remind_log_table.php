<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Telegram 到期提醒的发送记录，用于持久去重：
 * 每个到期周期（按 expired_at 区分）每个阶段（提前 / 当天）只发一次，清缓存或重新部署也不会重复发送。
 */
return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasTable('v2_telegram_remind_log')) {
            return;
        }
        Schema::create('v2_telegram_remind_log', function (Blueprint $table) {
            $table->increments('id');
            $table->integer('user_id');
            $table->integer('expired_at');
            $table->string('stage', 16);
            $table->integer('created_at');
            $table->unique(['user_id', 'expired_at', 'stage']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('v2_telegram_remind_log');
    }
};
