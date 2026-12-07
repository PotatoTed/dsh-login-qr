# 分发与上架

这个包可以只拷目录用，也可以发到 npm 让别的机器按名字装，或者进插件市场。
三条路互不冲突，按覆盖面从窄到宽排列。

| 路径 | 适合 | 对面怎么装 |
| --- | --- | --- |
| 拷目录 | 自己几台机器、内网 | `plugin_manager install_bundle` 传绝对路径 |
| 发 npm | 任何人 | `install_bundle target: "dsh-login-qr"` |
| 进市场 | 任何人（可不看 README） | 市场里点安装 |

---

## 0. 发布前：元数据已齐

`package.json` 的发布元数据已完整：`license: MIT`（含 `LICENSE` 文件）、`author`、`keywords`、
`repository`（`potatoted/dsh-login-qr`）、`homepage`。

代码已在本机 git 提交（分支 `main`，作者用的是 GitHub noreply 邮箱，不会暴露真实邮箱）。
只差推到远程：

```cmd
cd <本仓目录>
git remote add origin https://github.com/potatoted/dsh-login-qr.git
git push -u origin main
```

推送后跑一次自检（`--strict` 下当前是 **0 warning**）：

```cmd
cd <本仓目录>
node scripts/prepublish.mjs --strict
```

自检拦的是真问题，不是装饰：

- `"private": true`（会直接挡 publish）
- 缺文件、`exports`/`files`/`dsh.*` 结构不对、`cordis.patch.yml` 的行 `name` 与包名不一致（npm 改名后最常见的翻车点——行 name 一改，装上去就是断言失败）
- `locale/*.json` 的 `meta.title|description|detail` 缺失
- 图标超过 256 KiB 或不是 SVG
- 看起来像真 token 的字符串（`?token=<24+ 位>`）——命中时**只报文件名和行号，不回显内容**
- `index.js` / `client.js` 语法检查

不加 `--strict` 时，缺 `license` 之类只算 warning；加 `--strict` 就把 warning 也当失败，适合放进 CI。

---

## 1. 发到 npm

第一次发要有 npm 账号（免费，公开包发布也免费）。2026 年起 npm 对发布强制 2FA，
比老教程多几步：

```cmd
:: 1) 去 https://www.npmjs.com/signup 注册，点邮箱里的验证链接
:: 2) 登录时显式指定官方源（默认走镜像，镜像不允许注册/登录）
npm login --registry=https://registry.npmjs.org/
npm whoami --registry=https://registry.npmjs.org/    :: 应输出你的用户名

:: 3) 发布
npm run release             :: = npm publish --registry=https://registry.npmjs.org/
npm pack --dry-run          # 确认体积与文件清单（当前：11 files / 37.3 kB）
```

### 2FA 与访问令牌（本机实测）

- **CLI 用不了 passkey**。npm 的 2FA 设置页如今只给 Security key / passkey，而
  `npm publish --otp=` 只认 TOTP；`npm profile enable-2fa auth-and-writes` 也会因为
  「已开启」而不再生成二维码。CLI 侧只剩一个可用办法：**Granular Access Token**。
- 建令牌（npmjs.com → Access Tokens → Generate New Token → Granular Access Token）：
  1. Packages and scopes：**Read and write** + **All packages**。
     选 "Only select packages" 会踩坑——包还不存在时列表里没有它，令牌变成零权限，
     发布报 `You may not perform that action with these credentials.`
  2. Organizations：**No access**（留空报 `You must select at least one organization`）。
  3. 勾 **Bypass two-factor authentication**，然后写进 `~/.npmrc`：
     `//registry.npmjs.org/:_authToken=npm_xxx`（覆盖原来 session token 那一行即可）。
- **到期提醒**：npm CLI 会打印
  `Bypass-2FA tokens with direct-publish access will stop working in January 2027`
  （<https://gh.io/bypass-2fa-tokens-no-longer-publish>）。届时改用 stage-only 令牌：
  建令牌时选 `read-write-stage-only`，`npm publish` 先进暂存队列，再到网页用 passkey 批准
  （CLI 对应 `npm stage list|view|approve|reject`）。

### 发布是异步的

`PUT` 返回 `202 Accepted`，registry 先建占位版本 `0.0.0-stage`
（description 为 "Temporary package placeholder for staged publishing"），真实版本
通常 1–3 分钟后才落库。别急着重复发布，这样确认：

```cmd
npm view dsh-login-qr version                      :: 看 dist-tags.latest
curl -s https://registry.npmjs.org/dsh-login-qr | findstr /i "\"1.0.0\""
```

占位版 `0.0.0-stage` 删不掉，但低于 `latest`，不影响安装。

发布**基本不可逆**：72 小时内可撤销，之后版本号永久占住、只能往上发新版本。

包名是全球先到先得的。想避免撞名可以改用作用域 `@<你的用户名>/dsh-login-qr`——但那时
`cordis.patch.yml` 的行 `name` 必须跟着改，否则装上去会断言失败（自检会拦住这一处）。

发布后在别的机器上：

```
plugin_manager { action: "install_bundle", target: "dsh-login-qr" }
```

私有源同理，`install_bundle` 支持传 `registry`。装完后刷新一次 Web 页面即可出现按钮（客户端资源走 `/plugins/?…`），宿主侧无需重启。

---

## 2. 进 dshfind 索引

地址：`https://api.dshfind.com/market/dsh-index.json`（本机市场默认已配置）。

索引自身的说明是：只收录**已发布到 npm、且与 GitHub 仓库互相对应**的包，每日抓取并评分。
所以顺序是：先把 `repository.url` 填成真实仓库 → 发 npm → 等它下一轮抓取。没有提交入口，也不需要。

自查是否被收录：

```cmd
curl -s https://api.dshfind.com/market/dsh-index.json | findstr /i "dsh-login-qr"
```

---

## 3. 进 awesome-dsh-plugin 列表

地址：`https://awesome-dsh-plugin.com/plugins.json`（dshmarket 每次打开都会实时拉取；中国区优先读 npm 上的
`https://cdn.jsdelivr.net/npm/dsh-plugin-catalog/index.json`）。这份列表由 `awesome-dsh-plugin` 仓库的 PR 驱动，
**没有投稿表单**：一个插件就是 `data/plugins/<owner>__<repo>.yml` 一个文件。

已提交的条目（2026-12-07）：`data/plugins/PotatoTed__dsh-login-qr.yml`，PR
[#21633](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/21633)。

再改条目时：

1. fork `awesome-dsh-plugin/awesome-dsh-plugin`，在 `data/plugins/` 下加或改上面那个 YAML（文件名必须等于 `url`
   推出的 slug，大小写敏感：`PotatoTed__dsh-login-qr.yml`）；
2. 本地跑官方校验：`npm ci && node scripts/generate-readme.mjs`（非零退出即不合法；两个 README 由脚本生成，不要手改）；
3. 提 PR，等三关：`dsh.bundle` 探测、仓库满 1 天、站点构建。描述会被维护者逐句对照代码核，别写真做不到的事。

条目字段（当前格式；旧的 `npm:` / `homepage` / `versions` 字段已废弃，registry 映射由站点自动探测）：

```yaml
url: https://github.com/PotatoTed/dsh-login-qr
name: PotatoTed/dsh-login-qr
category: ui
icon: https://raw.githubusercontent.com/PotatoTed/dsh-login-qr/main/assets/icon-180.png
description:
  en: 'One line; any description containing ": " must be quoted.'
  zh: '中文可选，缺了维护者会补。'
```

硬性要求：`package.json` 声明 `dsh.bundle`（只有 `dsh.client` 不可安装）、仓库创建满 1 天、有真实代码、仓库打
`dsh-plugin` topic；`category` 取自 `agi ui usage theme model identity session memory tools wsl browser vision
voice docs skill workflow git notify dev security remote market fun`。`icon` 只收 GitHub 托管的
png/jpg/jpeg/webp（本仓库的 `assets/icon-180.png` 由 `icon.svg` 放大渲染），SVG 与第三方图床会被拒；截图放在本仓库
`package.json` 旁的 `screenshots.json`（1-8 张相对路径），不在投稿 PR 里。

合并后主仓库重新生成 README 并发布 `dsh-plugin-catalog`，市场侧刷新即可看到（通常当天，慢一点一天）。dshfind
索引（第 2 节）是另一条线，自动抓取，不需要投稿。

## 4. 自建目录（只给内网几台机器用，可选）

市场支持把索引源指向**远程 URL、本地文件或本地目录**（目录里放 `plugins.json`），条目可以是内网仓库。
这样不用发到公网 npm，几台机器也能在市场里看到并一键装。

`plugins.json` 最小骨架：

```json
{
  "format": 1,
  "title": { "en": "My DSH plugins", "zh": "我的 DSH 插件" },
  "description": { "en": "Internal plugins", "zh": "内网插件" },
  "metadata": { "categories": { "ui": { "title": { "en": "UI", "zh": "界面" } } } },
  "plugins": [
    {
      "name": "dsh-login-qr",
      "url": "https://github.com/<owner>/dsh-login-qr",
      "npm": "dsh-login-qr",
      "description": { "en": "Login QR code for DSH Web.", "zh": "DSH Web 的登录二维码。" },
      "metadata": { "category": "ui" }
    }
  ]
}
```

两个坑，都来自市场实现而不是猜测：

- **条目必须有可解析的 `url`**（GitHub 一类）或 `npm` 名。两者都为空的条目会解析成「不可安装」，在店里能看见却装不上。
- 目录源的路径是**读到那台机器上**的，不是读到浏览器上；远程源可以用 `headers` 带鉴权（支持 env 展开）。

索引源只能在界面里由你自己添加，工具不代劳。

---

## 5. 升级与已安装的机器

| 安装方式 | 改完源码怎么生效 |
| --- | --- |
| 本地目录（`link:`，本机就是） | 不用重装，`plugin_manager set_plugin` 先 `false` 再 `true`，然后刷新页面 |
| npm | 改 `version` → `npm publish` → 对面 `install_bundle` 重装 |

版本号按语义走：改了 UI 或路由加功能 → minor；只修 bug → patch。别复用已发布过的版本号，npm 不允许覆盖。

---

## 6. 别做的事

- **不要把 `?token=…` 写进 README、DETAIL 或截图**。包里有自检会拦，但手滑在 PR 描述里写就没人拦了。
- **不要手改 profile 的 `package.json` / `cordis.patch.yml`**。一律走 `plugin_manager`，否则 bundle 的行 ID 和依赖分支会错位。
- **不要在 README 里承诺「登录一定过期」**。365 天 cookie 是宿主策略，插件只能限制二维码（ticket）本身的有效期和使用次数，这个边界已经写在 README 与 DETAIL 里，别在分发文案里改口。
