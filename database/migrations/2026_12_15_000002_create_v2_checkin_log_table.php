<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * 每日签到记录。用户 + 日期唯一，并发重复签到会被唯一索引挡住。
 */
return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasTable('v2_checkin_log')) {
            return;
        }
        Schema::create('v2_checkin_log', function (Blueprint $table) {
            $table->increments('id');
            $table->unsignedInteger('user_id');
            $table->string('date', 10)->comment('签到日期 Y-m-d（服务器时区）');
            $table->unsignedInteger('streak')->default(1)->comment('签到后的连续天数');
            $table->unsignedBigInteger('reward_bytes')->default(0)->comment('应得奖励');
            $table->unsignedBigInteger('granted_bytes')->default(0)->comment('实际抵扣的已用流量');
            $table->integer('created_at');
            $table->integer('updated_at');
            $table->unique(['user_id', 'date']);
            $table->index('date');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('v2_checkin_log');
    }
};
