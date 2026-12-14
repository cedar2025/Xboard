<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * 公告定时发布：publish_at 为空表示立即可见；有值时到了这个时间用户端才看得到。
 */
return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasColumn('v2_notice', 'publish_at')) {
            return;
        }
        Schema::table('v2_notice', function (Blueprint $table) {
            $table->integer('publish_at')->nullable()->after('show');
        });
    }

    public function down(): void
    {
        Schema::table('v2_notice', function (Blueprint $table) {
            $table->dropColumn('publish_at');
        });
    }
};
