# App Store Connect 状态接口

GitHub Pages 只负责静态网页。本目录提供 Cloudflare Worker 转发接口，解决 App Store Connect 跨域读取。所有 Apple 请求均为 GET，不会提交审核、发布版本或修改配置。一个 Worker 可供所有主体使用；每个主体使用自己的 Apple 团队 API 密钥。

## 部署 Worker

1. 在 Cloudflare 创建 Worker，使用本目录的 `worker.js`（ES module）；或在本目录使用 `npx wrangler deploy` 发布。
2. 在 Worker 设置中添加变量 `ALLOWED_ORIGINS`，值为 `https://xhsuser.github.io`。多个前端来源使用英文逗号分隔，填写协议和域名，不包含路径。
3. 添加类型为 Secret 的变量 `PROXY_TOKEN`，设置一个足够长的随机访问令牌。使用命令行时执行 `npx wrangler secret put PROXY_TOKEN`，然后按提示输入。
4. 保存 Worker 的 HTTPS 根地址，例如 `https://config-platform-appstore.your-account.workers.dev`。

仓库中的 `wrangler.toml` 已设置默认 Pages 来源。发布 Worker 需要你自己的 Cloudflare 账号；推送本目录到 GitHub 不会自动创建或部署 Worker。

## 主体账号配置

在 App Store Connect → 用户和访问 → 集成 → App Store Connect API 中，为每个账号生成可读取应用和版本的**团队 API 密钥**。填写该账号的 Issuer ID、Key ID 及完整 `.p8` 内容；不支持没有 Issuer ID 的个人 API 密钥。API 密钥需要有相应应用的读取权限，可使用 App Manager 等具有所需读取权限的角色。

在配置平台中编辑具体主体，展开 **App Store Connect 账号**，填写 Worker 根地址、与 `PROXY_TOKEN` 相同的接口访问令牌、Issuer ID、Key ID 和 `.p8`，点击“保存账号并查询”。先创建并保存主体，再配置账号。每个主体单独保存，同一主体下所有应用共用该账号。更换 Key ID 或 Issuer ID 时重新粘贴 `.p8`。

账号信息仅存放在当前浏览器的 IndexedDB，按仓库和主体隔离，不写入 `peizhi.json`、应用 JSON、GitHub 仓库或连接导出文件。`.p8` 在本地导入为不可导出的 Web Crypto 密钥，随后清空输入框；Worker 只收到有效期约 3 分钟的签名 JWT，不接收 `.p8`。使用 HTTPS，允许浏览器保存站点数据；换浏览器或清除站点数据后需要重新配置。非导出密钥仍可由同源页面发起签名，因此应保护当前浏览器和 GitHub Pages 发布权限。

应用设置中的“包名”用于精确匹配 Bundle ID，也可填写包含 `/id123456789` 的 App Store 商店链接。两者都填写时要求匹配同一应用，避免显示其他应用状态。无需用应用名称猜测。

## 状态含义与刷新

列表显示“已上线 / 未上线 / 已下架”。详情显示线上版本、最新创建的 iOS 版本及其 Apple 状态，包含等待审核、正在审核、被拒绝、元数据被拒绝、等待发布、处理上架、已上线等；尚未映射的新枚举直接显示 Apple 原始状态码。

上线状态依据 App Store Connect 的 iOS App Store 版本状态（`appVersionState`，兼容 `appStoreState`）判断；存在 `READY_FOR_DISTRIBUTION` 或旧的 `READY_FOR_SALE` 版本时显示已上线。这不代表所有国家和地区实时可下载，也不查询 TestFlight 审核或订阅内购审核。旧版上线、新版被拒绝时，详情会分别显示“已上线”和新版的“被拒绝”。

进入列表和详情时自动读取，成功结果在当前页面内缓存 5 分钟。点击列表刷新或详情“刷新状态”立即查询。不是定时后台监控。失败时显示原因，并标注保留的上次结果，不把网络失败当成未上线。账号未配置、未分配主体和缺少标识分别显示。

该查询与平台原有手动“配置已上线 / 配置审核中”的 JSON 发布状态独立，不会因 Apple 状态改变广告、支付、审核数组或远程 JSON。
