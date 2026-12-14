<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * 幸运抽奖（九宫格）：奖品、中奖记录、额外抽奖机会。
 * 抽奖结果只在服务端算，扣次数、扣库存、发奖在同一个事务里。
 */
return new class extends Migration {
    public function up(): void
    {
        if (!Schema::hasTable('v2_lottery_prize')) {
            Schema::create('v2_lottery_prize', function (Blueprint $table) {
                $table->increments('id');
                $table->string('name', 32);
                $table->string('type', 16)->comment('traffic 流量(MB，抵扣已用) / days 会员天数 / balance 余额(分) / coupon 优惠码');
                $table->unsignedInteger('value')->default(0);
                $table->unsignedInteger('rate')->default(0)->comment('中奖概率，万分之几');
                $table->unsignedInteger('stock')->nullable()->comment('剩余库存，空为不限');
                $table->unsignedInteger('sent')->default(0)->comment('已发出数量');
                $table->unsignedTinyInteger('coupon_type')->nullable()->comment('1 减金额(分) / 2 打折(减百分比)');
                $table->unsignedInteger('coupon_days')->nullable()->comment('优惠码有效天数');
                $table->string('coupon_plan_ids', 255)->nullable();
                $table->string('coupon_period', 255)->nullable();
                $table->integer('sort')->default(0);
                $table->integer('created_at');
                $table->integer('updated_at');
            });
        }
        if (!Schema::hasTable('v2_lottery_record')) {
            Schema::create('v2_lottery_record', function (Blueprint $table) {
                $table->increments('id');
                $table->unsignedInteger('user_id');
                $table->unsignedInteger('prize_id')->nullable()->comment('空为谢谢参与');
                $table->string('prize_name', 32);
                $table->string('type', 16);
                $table->unsignedInteger('value')->default(0);
                $table->string('detail', 255)->nullable()->comment('发放结果，如优惠码、实际抵扣流量');
                $table->boolean('free')->default(true)->comment('用的是每日免费次数');
                $table->integer('created_at');
                $table->integer('updated_at');
                $table->index(['user_id', 'created_at']);
                $table->index('created_at');
            });
        }
        if (!Schema::hasTable('v2_lottery_chance')) {
            Schema::create('v2_lottery_chance', function (Blueprint $table) {
                $table->increments('id');
                $table->unsignedInteger('user_id');
                $table->string('source', 16)->comment('checkin / order / invite / admin');
                $table->unsignedInteger('ref_id')->default(0)->comment('来源记录 ID（签到记录、订单），防重复发');
                $table->unsignedInteger('amount');
                $table->unsignedInteger('used')->default(0);
                $table->integer('created_at');
                $table->integer('updated_at');
                $table->unique(['user_id', 'source', 'ref_id']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('v2_lottery_chance');
        Schema::dropIfExists('v2_lottery_record');
        Schema::dropIfExists('v2_lottery_prize');
    }
};
