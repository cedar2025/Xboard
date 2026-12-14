<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * 节点在线人数采样（每 5 分钟一条），供后台「节点趋势」画在线人数曲线、统计掉线时长。保留 30 天。
 */
return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasTable('v2_server_online_log')) {
            return;
        }
        Schema::create('v2_server_online_log', function (Blueprint $table) {
            $table->bigIncrements('id');
            $table->integer('server_id');
            $table->integer('online')->default(0);
            $table->boolean('is_online')->default(false);
            $table->integer('recorded_at');
            $table->index(['server_id', 'recorded_at']);
            $table->index('recorded_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('v2_server_online_log');
    }
};
