<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * 抽奖记录加上抽奖时所属的概率分组和是否测试账号，方便复盘。
 * 列名不用 group（MySQL 保留字）。
 */
return new class extends Migration {
    public function up(): void
    {
        Schema::table('v2_lottery_record', function (Blueprint $table) {
            if (!Schema::hasColumn('v2_lottery_record', 'rate_group')) {
                $table->string('rate_group', 32)->nullable()->after('free')->comment('standard / trial，新手加 +newbie');
            }
            if (!Schema::hasColumn('v2_lottery_record', 'is_test')) {
                $table->boolean('is_test')->default(false)->after('rate_group')->comment('测试账号抽的，不扣库存');
            }
        });
    }

    public function down(): void
    {
        Schema::table('v2_lottery_record', function (Blueprint $table) {
            if (Schema::hasColumn('v2_lottery_record', 'is_test')) {
                $table->dropColumn('is_test');
            }
            if (Schema::hasColumn('v2_lottery_record', 'rate_group')) {
                $table->dropColumn('rate_group');
            }
        });
    }
};
