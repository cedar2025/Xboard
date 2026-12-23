# Nano (XNO) 支付插件

用户直接用 Nano (XNO) 付款到你自己的账户，不经过任何第三方支付服务，也不需要 API Key。

## 工作方式

- Nano 没有备注字段，所以每个订单会要求一个唯一金额：按 XNO 价格换算后向上取整到 0.001 XNO，再在最后三位 micro-XNO 加上订单标记。Nano 转账没有手续费，账户收到的就是这个金额。
- 下单后显示二维码 `nano:<地址>?amount=<raw>`，Natrium、Nault 等钱包扫码即可带出金额。
- 计划任务每分钟用节点 RPC 读取账户（`account_history` 和 `receivable`），找到金额一致、时间在下单之后、且没有被其他订单用过的转账，就把订单标记为已支付。订单的 `callback_no` 是付款方的 send 区块哈希，可在 https://nanexplorer.com/nano/blocks/<哈希> 查看。
- 没有回调地址，`notify` 不会被使用。需要 Xboard 的计划任务（`schedule:run`）正常运行。

## 配置

| 字段 | 说明 |
|------|------|
| 收款地址 | 你自己的 `nano_` 地址 |
| XNO 价格 | 1 XNO 等于多少站点货币；留空则每 5 分钟从 CoinGecko 获取（按站点货币设置） |
| 节点 RPC 地址 | 留空使用公共节点 `https://node.somenano.com/proxy`，也可以填自己的节点 |

## English

Customers pay in Nano (XNO) straight to the admin's own account. Each order asks for its own exact amount (the XNO price rounded up to 0.001 XNO plus a per-order tag in the last three micro-XNO digits), shown as a `nano:<address>?amount=<raw>` QR code. A scheduled job reads the account every minute from a node (`account_history` + `receivable`, default the public keyless `https://node.somenano.com/proxy`) and marks the order paid with the sender's send-block hash as `callback_no`. There is no webhook. Leave the price empty to use CoinGecko's `nano` price in the site currency.
