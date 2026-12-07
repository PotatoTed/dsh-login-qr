# AGENTS.md

本仓库是一个 **DeepSeek Harness (DSH) Web 插件 bundle**：`index.js` 是宿主半区（HTTP 路由 + 二维码生成），`client.js` 是浏览器半区（按钮 + 浮层）。DSH 会把本文件自动注入每个会话的上下文，所以这里只写**非默认、容易踩坑**的硬性规则；通用编码风格与最佳实践不在此重复。

## 1. 绝对不能进仓库的内容（最高优先级）

- 登录令牌、`?token=…` 形式的链接、会话 cookie、二维码里编码的真实票据、`.npmrc`、npm/git 访问令牌、私钥。
- 真实姓名、公司名、公司邮箱、内网主机名或固定内网 IP、本机绝对路径。文档里用 `<repo root>`、`%USERPROFILE%`、`$DSH_HOME` 这类占位符。
- 提交前自检身份：`git config user.name` / `user.email` 必须是公开的 noreply 形式；`git log -1 --format='%an <%ae>'` 不得出现真实姓名或公司邮箱。
- 测试脚本、示例、截图只输出布尔值或脱敏值（长度用 `*` 替代），不打印票面链接与令牌。

## 2. 本仓库同时是「源码」和「线上加载源」

- 本机是以目录 link 的方式装进 DSH web profile 的，改文件会直接影响运行中的宿主界面；改完刷新页面即可验证。
- 插件的安装/卸载/启用状态一律通过 `plugin_manager`（`install_bundle` / `remove_bundle` / `set_plugin`）；**不要**手改 profile 的 `package.json` 或 `cordis.patch.yml`。
- 宿主半区跑在内存里：改了 `index.js` 需要用 `set_plugin` 把 entryId `include:login-qr` 关再开才会重新加载；`client.js` 改完只需刷新页面。

## 3. Host 半区（`index.js`）

- **零运行时依赖**：二维码用 `node:zlib` 现写 PNG，`dependencies` 保持为空。引入依赖必须在提交说明里论证。
- 每个路由固定顺序：`guardNetwork`（网段）→ `guard`（登录态，401/403）→ 方法校验；所有响应带 `Cache-Control: no-store`。
- 现有路由：`/plugin/login-qr/qr.png`、`/url`、`/scan`、`/settings`（GET/PUT）。新增或改名要同步 `README.md` 与 `docs/DETAIL.md`。
- 票只在内存：限次 + TTL，不落盘、不写日志。持久化只允许 `$DSH_PROFILE_DIR/plugin-state/login-qr.json`，且只存 ttl / 限次 / CIDR。
- 服务依赖必须保留在 `export const inject = ['webServer', 'connection', 'webApp']`：桌面 Electron 没有这些服务，插件必须「不激活」而不是抛错。
- 未登录的路径不得泄露 `authenticatedUrl()` 的结果（票面链接也不行）。

## 4. Client 半区（`client.js`）

- 只能用 `window.__ModuleLoader__.load({ id, factory(require) })` 注册；`require` 只取 `react`，不得 require 其他 `@deepseek-ai/*` client 包。
- slot：按钮挂 `conversation.composer.dock`，浮层挂 `shell.overlay`（root 作用域，天然在滚动容器之外）。不要 `document.body.appendChild`，不要替换 app root。
- 文案全部走 `locale/en.json` + `locale/zh.json`，两份都必须有 `meta.title`、`meta.description`、`meta.detail`。
- 样式只用 `--dsw-alias-*` 主题变量，深浅色模式自动生效；定时器与样式注入要在 `ctx.effect` 里 dispose。

## 5. 元数据与文档同步

- `package.json` 的 `exports`、`files`、`dsh.bundle.patch`、`dsh.client` 是加载契约，任一改动都要重新 `install_bundle` 验证一次。
- 改行为就同步 `README.md`（面向使用者）、`docs/DETAIL.md`（面向维护者），发布流程变了同步 `docs/PUBLISH.md`。
- 图标保持 36×36 viewBox、单色、≤256 KiB。

## 6. 发布纪律

- npm 版本**不可覆盖**：先 bump 版本，再 `node scripts/prepublish.mjs --strict`（必须 0 warning），最后 `npm run release`。
- 发布用 granular token（All packages + Bypass 2FA）；npm CLI 无法用 passkey 登录。2027-01 起 bypass-2FA 直发令牌失效，需转 stage-only 流程（详见 `docs/PUBLISH.md`）。
- 发布是**异步**的：PUT 成功后约 2 分钟才可下载，期间 `npm view` 可能报 `ETARGET`，不要误判为失败。
- 双源确认：`registry.npmjs.org` 与 `registry.npmmirror.com`；镜像同步延迟属正常现象。
- `LICENSE` 的版权人不要随意改动。

## 7. 提交前的验证门槛

- `node --check index.js && node --check client.js`；`node scripts/prepublish.mjs --strict`。
- 匿名请求 `qr.png` / `url` / `scan` 必须 401；带登录 cookie 必须 200 且 `Content-Type: image/png`。
- 二维码解码结果必须是 `…/plugin/login-qr/scan?t=…`（票面链接），**不是**带 token 的 URL。
- 扫码链路：票链接返回 302，`Location` 指向 token URL，跟随重定向后下发 cookie。
- 不要用自造的 mock 页面或渲染器代替真实宿主做验收；无法验证的部分在提交说明里列成「未验证项」。

## 8. 提交规范

- Conventional Commits：英文 subject（`feat:` / `fix:` / `docs:` / `chore:`），正文可用中文；一个提交只做一件事。
- 提交前 `git status` 确认没有带入临时文件、`node_modules`、`.tmp*`、导出的二维码图片或 Cookie jar。
- 不改写已推送的历史（除非明确要求）；远端使用 SSH。
