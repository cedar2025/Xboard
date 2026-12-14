<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * VPS 资产台账：商家、配置、费用、到期、流量额度。和 v2_server_machine（节点程序绑定、心跳）
 * 分开存，可选关联 machine_id。只存资产信息，不存任何密码、私钥、API 密钥或 token。
 */
return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasTable('v2_vps_asset')) {
            return;
        }
        Schema::create('v2_vps_asset', function (Blueprint $table) {
            $table->bigIncrements('id');
            $table->string('name', 100);
            $table->string('provider', 100);
            $table->string('product', 191)->nullable();
            $table->string('region', 100);
            $table->string('ip', 64)->nullable();
            $table->unsignedInteger('ssh_port')->nullable();
            $table->string('cpu', 50)->nullable();
            $table->string('ram', 50)->nullable();
            $table->string('disk', 100)->nullable();
            $table->string('bandwidth', 50)->nullable();
            $table->unsignedInteger('traffic_quota_gb')->nullable();
            $table->unsignedTinyInteger('traffic_reset_day')->nullable();
            $table->decimal('traffic_used_gb', 12, 2)->nullable();
            $table->decimal('price_amount', 12, 2)->nullable();
            $table->string('price_currency', 8)->default('USD');
            $table->string('billing_cycle', 16)->default('monthly');
            $table->integer('purchased_at')->nullable();
            $table->integer('expires_at')->nullable();
            $table->boolean('auto_renew')->default(false);
            $table->string('purpose', 50)->nullable();
            $table->string('status', 16)->default('active');
            $table->string('panel_url', 500)->nullable();
            $table->unsignedBigInteger('machine_id')->nullable();
            $table->text('notes')->nullable();
            $table->integer('created_at');
            $table->integer('updated_at');
            $table->unique(['name', 'provider']);
            $table->index('expires_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('v2_vps_asset');
    }
};
