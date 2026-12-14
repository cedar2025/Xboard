# 新版后台（admin-ui）

用来逐步替换 `public/assets/admin`（上游预编译、没有源码的旧后台）。技术栈：Vite + React + TypeScript，纯 CSS；下拉、日期/时间、颜色、复选框用 Ark UI（headless，无自带样式）。

- 访问地址：`/{后台路径}`，入口模板 `resources/views/admin-next.blade.php`；旧版后台保留在 `/{后台路径}/legacy`，过渡期的 `/{后台路径}/next` 会跳转到新地址
- 登录态与旧后台共用（localStorage `XBOARD_ACCESS_TOKEN`），两边可以来回切换
- 还没迁移的页面在侧边栏标「旧版」，点击会打开旧后台对应页面
- 只调用现有的 `/api/v2/{后台路径}/...` 接口，请求参数与旧后台保持一致

## 开发

```bash
cd admin-ui
npm ci
# 另开一个终端运行 php artisan serve（默认 127.0.0.1:8000），开发服务器会把 /api 代理过去
npm run dev            # 打开 http://localhost:5173 ，index.html 里的 secure_path 默认是 admin
```

## 提交前

```bash
npm run typecheck      # TypeScript 检查（未定义的函数、字段写错都会报错）
npm run lint
npm run build          # 产物输出到 ../public/assets/admin-next，需要一起提交
npm run test:e2e       # Playwright 冒烟测试（接口桩，不需要后端）
```

服务器部署不需要 Node：构建产物已经在仓库里。CI 会重新构建并确认产物与源码一致。

## 约定

- 金额：订单接口里是「分」，用户接口里余额/佣金已经是「元」；流量字段都是字节
- `user/update` 只提交改动过的字段，但始终带 `invite_user_email`（后端缺这个字段会清空邀请人）
- 列表筛选格式：`{ id, value }`，value 为 `"eq:1"` 这类「运算符:值」、数组（in）或普通字符串（模糊匹配）
- 套餐：`transfer_enable` 单位是 GB，价格单位是元，键用新版周期名（monthly、quarterly…），空价格提交 null
- 节点：`server/manage/batchUpdate` 只要带了 `machine_id` 键就会改绑定，批量显示/启用时不要带它
- 节点表单（`src/pages/servers/nodeForm/`）：新建时 protocol_settings 取旧后台各协议的默认值；编辑时从节点现有配置出发，只改动过的项，其余原样带回。没有父节点时 parent_id 提交 null（旧后台提交 "0"，会让 check:server 漏掉这些节点）
- 优惠券：按金额时 `value` 单位是分，按比例时是百分比整数；`coupon/update` 成功时响应体为空（请求时带 `allowEmpty`）；单张创建不设置 `show`，数据库默认停用
- 礼品卡模板：奖励里余额是分、流量是字节；编辑时从原有 rewards/conditions/limits/special_config 出发，只改表单管理的键；`gift-card/codes` 返回的是原始模型，模板名取 `template.name`
- 流量重置记录、邀请奖励的列表接口是 GET，分页信息在 `pagination` 里；`reset_time` 是 ISO 时间字符串
- 公告/知识库正文是 Markdown，预览里原始 HTML 一律转义（`src/components/Markdown.tsx`）
- 系统配置（`src/pages/settings/`）：字段定义在 `schema.ts`，每个分组单独保存，只提交改动过的键；密钥类字段接口返回 16 个星号的掩码，原样发回或留空都表示不修改。`force_https`、`stop_register` 是 0/1 数字，提交时保持数字
- 订阅模板没有内置兜底：模板为空时该客户端的订阅会生成失败
- 支付方式：固定手续费库里是分，界面用元；接口配置和插件配置用 `src/components/DynamicFields.tsx` 按后端声明渲染
- VPS 资产（`src/pages/servers/VpsPage.tsx`，接口 `vps/fetch|save|drop|rates`）：只存资产信息，备注/面板链接里写了密码、token 会被后端拒绝；表单没改日期时提交原时间戳。截图脚本 `tests/vps-shots.spec.ts`（设 `SHOTS_DIR` 才运行），桩数据在 `tests/vps-fixture.ts`
- 主题、插件上传走 `api.upload`（multipart，字段名 `file`）；切换前端主题就是保存 `frontend_theme`

## 界面风格

顶栏调色板按钮可切换三套风格，选择存在 localStorage 的 `XBOARD_ADMIN_NEXT_THEME`：

- `soft` 活泼柔和（默认）
- `classic` 企业经典
- `dark` 暗色科技

颜色都在 `src/styles.css` 开头的变量里，组件只用语义变量（`--accent`、`--surface` 等）；某套风格独有的细节写在「主题细节」一节。新增组件时不要写死颜色。

### 表单控件

不要直接写原生 `<select>`、`<input type="date|datetime-local|time|number|color|checkbox">`，统一用 `src/components/ui.tsx` 里的 `Select`、`Input`、`Checkbox`：

- `Select` 照原生写法传 `<option>`（可嵌 `<optgroup>`），`onChange` 里读 `e.target.value`；内部是 Ark UI Select，弹出列表跟随主题，手机（≤640px）上从底部弹出。`bare` 是不带输入框外观的小号下拉。
- `Input` 的 `type` 为 `date`、`datetime-local`、`time`、`color` 时换成 `src/components/date-pickers.tsx` 里的组件（按需加载，不进首屏包），值格式与原生相同（`2026-12-15`、`2026-12-15T09:30`、`09:30`、`#1890ff`）；`type="number"` 渲染为文本框加减按钮，支持 `min`/`max`/`step`/`suffix`，方向键可加减。
- 弹层样式在 `styles.css` 的「表单控件」一节（`.pk-*`）。下拉、日历开着时按 Esc 或手机返回键只关弹层，不会连带关掉下面的弹窗。
- 冒烟测试里选下拉用 `pick()`，选日期时间用 `pickDateTime()`（见 `tests/smoke.spec.ts` 开头）。

`Ctrl/⌘ + K` 打开快速跳转（`src/components/CommandPalette.tsx`），可搜菜单、按邮箱搜用户、按订单号查订单。
