<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    /**
     * 用户自生成的邀请优惠码：v2_coupon.user_id 为码主，
     * 空表示管理员创建的普通优惠码。
     */
    public function up(): void
    {
        if (Schema::hasColumn('v2_coupon', 'user_id')) {
            return;
        }

        Schema::table('v2_coupon', function (Blueprint $table) {
            $table->unsignedBigInteger('user_id')->nullable()->index()->comment('码主用户ID，空为管理员优惠码');
        });
    }

    public function down(): void
    {
        if (!Schema::hasColumn('v2_coupon', 'user_id')) {
            return;
        }

        Schema::table('v2_coupon', function (Blueprint $table) {
            $table->dropColumn('user_id');
        });
    }
};
