<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * 记录注册 IP，供后台「异常用户」识别同 IP 批量注册、刷邀请。只对上线后新注册的用户有值。
 */
return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasColumn('v2_user', 'register_ip')) {
            return;
        }
        Schema::table('v2_user', function (Blueprint $table) {
            $table->string('register_ip', 64)->nullable()->after('last_login_ip');
            $table->index('register_ip');
        });
    }

    public function down(): void
    {
        if (!Schema::hasColumn('v2_user', 'register_ip')) {
            return;
        }
        Schema::table('v2_user', function (Blueprint $table) {
            $table->dropIndex(['register_ip']);
            $table->dropColumn('register_ip');
        });
    }
};
