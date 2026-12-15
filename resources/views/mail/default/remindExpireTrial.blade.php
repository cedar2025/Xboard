<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>体验包到期提醒</title>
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
            <tr><td style="font-size:22px;font-weight:700;color:#18181b;padding-bottom:8px;">体验包即将到期</td></tr>
            <tr><td style="font-size:15px;color:#52525b;line-height:1.7;padding-bottom:20px;">您的体验包将在 <strong style="color:#18181b;">24 小时内</strong>到期。升级月付即可继续使用，用下面的优惠码更划算。</td></tr>
            <tr><td style="padding-bottom:20px;">
                <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;border-radius:10px;">
                    <tr><td style="padding:18px 20px 4px;font-size:13px;color:#71717a;">升级专属优惠码 · {{$coupon_desc}}</td></tr>
                    <tr><td style="padding:0 20px 6px;font-size:26px;font-weight:700;letter-spacing:2px;color:#18181b;font-family:Menlo,Consolas,monospace;">{{$coupon_code}}</td></tr>
                    <tr><td style="padding:0 20px 18px;font-size:13px;color:#71717a;">{{$price_text}}<br>有效期至 {{$coupon_expire}}，下单时填入即可</td></tr>
                </table>
            </td></tr>
            <tr><td style="font-size:15px;color:#52525b;line-height:1.7;padding-bottom:28px;">月付套餐流量每月自动重置，不用再担心用完。</td></tr>
            <tr><td align="center">
                <a href="{{$url}}/#/plan" style="display:inline-block;background:#18181b;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;padding:12px 28px;border-radius:8px;">去升级</a>
            </td></tr>
        </table>
    </td></tr>
    <!-- Footer -->
    <tr><td style="padding-top:24px;text-align:center;">
        <a href="{{$url}}" style="font-size:13px;color:#a1a1aa;text-decoration:none;">{{$url}}</a>
        <p style="font-size:12px;color:#d4d4d8;margin:8px 0 0;">此邮件由系统自动发送，请勿直接回复。</p>
    </td></tr>
</table>
</td></tr>
</table>
</body>
</html>
