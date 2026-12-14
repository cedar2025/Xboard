<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * 定时群发邮件（后台「发送邮件」选了发送时间），由 mail:send-scheduled 每分钟检查到点的发出去。
 */
return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasTable('v2_mail_schedule')) {
            return;
        }
        Schema::create('v2_mail_schedule', function (Blueprint $table) {
            $table->increments('id');
            $table->string('subject');
            $table->text('content');
            $table->text('payload');
            $table->string('scope_text')->nullable();
            $table->integer('send_at');
            $table->tinyInteger('status')->default(0);
            $table->integer('sent_count')->default(0);
            $table->integer('admin_id')->nullable();
            $table->text('error')->nullable();
            $table->integer('created_at');
            $table->integer('updated_at');
            $table->index(['status', 'send_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('v2_mail_schedule');
    }
};
