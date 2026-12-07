# dsh-login-qr

DSH Web 的「登录二维码」插件：在输入框下方加一个小按钮，点开显示当前登录链接的
大尺寸二维码，手机扫码即可登录，无需手输 token。

- 二维码内容每次现算，且**不直接是 token 链接**：码里是一个随机 ticket，
  扫码后由 `/plugin/login-qr/scan` 兑换并 302 到真正的登录链接。
- 未登录请求 `/plugin/login-qr/*` 直接 401/403，且响应带 `Cache-Control: no-store`，
  不缓存、不落盘、不写日志。
- 桌面 App 无 `webServer`/`connection`/`webApp`，插件不激活、不报错。

## 安装

已发布到 npm（`dsh-login-qr@1.0.0`，MIT）：

```bash
plugin_manager { action: "install_bundle", target: "dsh-login-qr" }
```

本机改代码时改用目录安装（不要手改 profile 配置）：

```bash
plugin_manager { action: "install_bundle", target: "<本仓目录>" }
```

安装后刷新 Web 页面即可看到按钮；首屏若未出现，刷新一次以加载新版客户端包。

## 分发

三条路，按覆盖面从窄到宽：

- **拷目录**：把本目录拷到目标机，`install_bundle` 传绝对路径。零依赖，不需要 `npm install`。
- **发 npm**：`npm publish` 后目标机 `install_bundle` 传包名 `dsh-login-qr`。
- **进市场**：需要真实仓库地址 + npm 版本，流程见 [docs/PUBLISH.md](docs/PUBLISH.md)。

发布前跑 `node scripts/prepublish.mjs --strict`（`npm publish` 时由 `prepublishOnly` 自动执行）：
它会拦下 `private: true`、缺文件、`cordis.patch.yml` 与包名不一致、locale 缺字段、
图标超限、以及看起来像真 token 的字符串。

## 使用

1. 点输入框下方的「登录二维码」。
2. 手机（同一 EasyTier 组网，可访问宿主地址）扫码，浏览器打开即登录。
3. 「刷新」重新取码（宿主重启后 token 会变，务必重新取码）。
4. 「复制链接」复制当前二维码里那张票的链接（与图片内容同一个 ticket）。

## 可配置项（对话框右上「设置」）

| 项 | 默认 | 说明 |
| --- | --- | --- |
| 链接有效期（分钟） | 10 | 超过后 QR 里的 ticket 失效，扫码得到 410 |
| 每个码可扫码次数 | 3 | 用完即废 |
| 允许的网段（CIDR） | `127.0.0.1/32`、`::1/128`、`10.144.0.0/24` | 按 socket 对端地址判断；留空 = 不限制 |

设置存放在本机 `%USERPROFILE%\.dsh\plugin-state\login-qr.json`（宿主状态根下的
`plugin-state/`，不写进包、不写进 `cordis.patch.yml`）。删掉该文件即恢复默认；
若改网段把自己锁在外面，直接改这个文件。PUT 只替换请求里带了的字段，
缺省字段保持原值；越界数字会被夹到合法区间（`ttlMinutes` 1–1440、`maxUses` 1–100）。

注意：二维码/链接的有效期由本插件控制，但手机登录成功后拿到的 cookie 仍是
DSH 核心的 365 天策略，插件无法缩短。

## 边界

- 只在 Web 宿主生效；桌面 App 不受影响。
- 仅同源、已登录的浏览器会话能取码；网段限制只作用于本插件的四条路由，
  宿主自身的 `/?token=` 登录入口不在插件控制范围内（需要真隔离请在监听/防火墙层做）。

## 实现说明（零运行时依赖）

编码器已**内联**在 `index.js` 末尾（`qrcode-generator` 1.4.4，MIT，保留原始版权头），
PNG 由 `node:zlib` 直接写出，因此本包没有 `dependencies`，也不需要任何安装步骤。

原因：本机 Web 宿主运行在 Electron 44 的模块沙箱里，插件代码 `require`/`import`
第三方包只会拿到空对象（实测 `qrcode` 返回 `{}`），所以外部依赖在此环境不可用；
内联后不依赖任何模块解析。

