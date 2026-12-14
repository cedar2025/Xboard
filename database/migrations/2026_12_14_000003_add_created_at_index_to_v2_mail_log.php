<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    // 邮件记录页和告警中心按时间统计近 24 小时 / 7 天的发送和失败数
    public function up(): void
    {
        Schema::table('v2_mail_log', function (Blueprint $table) {
            $table->index('created_at');
        });
    }

    public function down(): void
    {
        Schema::table('v2_mail_log', function (Blueprint $table) {
            $table->dropIndex(['created_at']);
        });
    }
};
