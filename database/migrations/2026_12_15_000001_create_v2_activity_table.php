<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * 站方活动：用户端首页票券、活动中心和详情弹窗展示，后台「活动管理」配置。
 * 活动只负责展示和引导，真正的优惠来自关联的优惠券 / 礼品卡 / 邀请规则。
 */
return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasTable('v2_activity')) {
            return;
        }
        Schema::create('v2_activity', function (Blueprint $table) {
            $table->increments('id');
            $table->string('title', 64);
            $table->string('subtitle', 128)->nullable();
            $table->string('type', 16)->default('general');
            $table->string('badge_value', 8)->nullable();
            $table->string('badge_unit', 8)->nullable();
            $table->string('color', 16)->default('sunset');
            $table->string('img_url')->nullable();
            $table->text('content')->nullable();
            $table->integer('start_at');
            $table->integer('end_at')->nullable();
            $table->boolean('show')->default(false);
            $table->boolean('home')->default(true);
            $table->boolean('popup')->default(false);
            $table->string('audience', 16)->default('all');
            $table->string('plan_ids')->nullable();
            $table->string('action_type', 16)->default('none');
            $table->string('action_text', 16)->nullable();
            $table->string('action_value')->nullable();
            $table->string('action_period', 32)->nullable();
            $table->integer('coupon_id')->nullable();
            $table->integer('sort')->default(0);
            $table->integer('views')->default(0);
            $table->integer('clicks')->default(0);
            $table->integer('created_at');
            $table->integer('updated_at');
            $table->index(['show', 'start_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('v2_activity');
    }
};
