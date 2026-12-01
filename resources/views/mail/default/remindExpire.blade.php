<!DOCTYPE html>
<<<<<<< HEAD
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{{ __('到期提醒') }}</title>
=======
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>到期提醒</title>
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
</head>
<body style="margin:0;padding:0;background-color:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f4f5;padding:40px 20px;">
<tr><td align="center">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">
    <!-- Logo -->
    <tr><td style="padding-bottom:24px;text-align:center;">
        <span style="font-size:20px;font-weight:700;color:#18181b;">{{$name}}</span>
    </td></tr>
    <!-- Card -->
    <tr><td style="background:#ffffff;border-radius:12px;border:1px solid #e4e4e7;padding:40px;">
        <table width="100%" cellpadding="0" cellspacing="0">
<<<<<<< HEAD
            <tr><td style="font-size:22px;font-weight:700;color:#18181b;padding-bottom:8px;">{{ __('订阅即将到期') }}</td></tr>
            <tr><td style="font-size:15px;color:#52525b;line-height:1.7;padding-bottom:12px;">{{ __('您的订阅服务将在') }} <strong style="color:#18181b;">{{ __('24 小时') }}</strong>{{ __('内到期。') }}</td></tr>
            <tr><td style="font-size:15px;color:#52525b;line-height:1.7;padding-bottom:28px;">{{ __('为避免服务中断，请及时续费。如您已完成续费，请忽略此提醒。') }}</td></tr>
            <tr><td align="center">
                <a href="{{$url}}" style="display:inline-block;background:#18181b;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;padding:12px 28px;border-radius:8px;">{{ __('立即续费') }}</a>
=======
            <tr><td style="font-size:22px;font-weight:700;color:#18181b;padding-bottom:8px;">订阅即将到期</td></tr>
            <tr><td style="font-size:15px;color:#52525b;line-height:1.7;padding-bottom:12px;">您的订阅服务将在 <strong style="color:#18181b;">24 小时</strong>内到期。</td></tr>
            <tr><td style="font-size:15px;color:#52525b;line-height:1.7;padding-bottom:28px;">为避免服务中断，请及时续费。如您已完成续费，请忽略此提醒。</td></tr>
            <tr><td align="center">
                <a href="{{$url}}" style="display:inline-block;background:#18181b;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;padding:12px 28px;border-radius:8px;">立即续费</a>
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
            </td></tr>
        </table>
    </td></tr>
    <!-- Footer -->
    <tr><td style="padding-top:24px;text-align:center;">
        <a href="{{$url}}" style="font-size:13px;color:#a1a1aa;text-decoration:none;">{{$url}}</a>
<<<<<<< HEAD
        <p style="font-size:12px;color:#d4d4d8;margin:8px 0 0;">{{ __('此邮件由系统自动发送，请勿直接回复。') }}</p>
=======
        <p style="font-size:12px;color:#d4d4d8;margin:8px 0 0;">此邮件由系统自动发送，请勿直接回复。</p>
>>>>>>> d826a3b32f73bde24acce2a3ab033c6538ce121d
    </td></tr>
</table>
</td></tr>
</table>
</body>
</html>
