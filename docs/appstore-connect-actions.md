# App Store Connect：通过 GitHub Actions 获取

手机 Safari、电脑 Chrome / Edge 均使用同一网页。Apple 请求由 GitHub Actions 执行，无需自建服务器或浏览器扩展。每天北京时间早上 7:00 自动获取一次；也可手动获取状态、首次打开无缓存的账号列表或点击“重新获取”。

## 一次配置查询流程

1. 打开配置平台，连接你存放 `peizhi.json` 的应用配置仓库。
2. 编辑任意主体，展开“App Store Connect 账号”，点击“安装查询流程”。它会在**当前应用配置仓库的默认分支**添加或更新两个文件：
   - `.github/workflows/config-platform-appstore-status.yml`
   - `.github/scripts/config_platform_appstore.py`
3. GitHub 访问令牌需要所选仓库的 **Actions: Read and write** 和 **Contents: Read and write**。网页安装或更新工作流还需要 **Workflows: Read and write**。经典 PAT 使用对应仓库权限及 `workflow` scope。
4. 仓库设置中启用 Actions，允许官方 `actions/checkout`、`actions/upload-artifact` 和 `actions/download-artifact`；工作流的保存任务使用 `contents: write` 写回查询结果。如果默认分支禁止 Actions 直接写入，需允许此流程写入，否则查询会完成但结果保存失败。

模板同时提供于当前网页的 `github-actions/` 目录，可手动放入上述目标位置；没有 Workflows 写入权限时请手动安装，再授予 Actions 触发和读取所需权限。安装按钮只修改带有本平台文件标识的流程，不覆盖同名的其他脚本。

## 每个主体配置一个账号

1. 在 App Store Connect 的“用户和访问 → 集成 → App Store Connect API”创建可读取相应应用和版本的**团队 API 密钥**，取得 Issuer ID、Key ID 和 `.p8` 内容。
2. 在应用配置仓库的 **Settings → Environments** 中为每个主体创建独立 Environment，例如 `asc-company-a`、`asc-company-b`。
3. 在各自 Environment 的 **Environment secrets** 中配置这三个同名 Secrets，值使用对应主体账号：

   | Secret | 内容 |
   | --- | --- |
   | `ASC_ISSUER_ID` | Apple 团队 API 的 Issuer ID |
   | `ASC_KEY_ID` | Apple API Key ID |
   | `ASC_PRIVATE_KEY` | 完整 `.p8` 内容，包括 BEGIN / END 行与换行 |

4. 在配置平台的对应主体设置中填写完全相同的 Environment 名称并保存主体。支持中文名称及空格，最多 255 个字符，不包含换行等控制字符；无需修改 GitHub 上现有的中文环境名称。
5. 应用填写 Bundle ID（平台“包名”）或含 `/id数字` 的 App Store 商店链接；两者同时填写时要求匹配同一个应用。

Environment 必须允许工作流所在默认分支访问。设置了 Required reviewers 时，每次获取会等待 GitHub 审批，网页提供 Action 链接。不同主体应填写不同 Environment；密钥只保存在 GitHub Secrets，平台的 `peizhi.json` 只保存 Environment 名称。

之前的浏览器本地 Apple 密钥不用于 Actions，需要手动添加到 GitHub Environment Secrets。无需再填写接口地址或接口令牌。

## 获取与结果

- 初次进入网页默认选择“全部主体”。可以手动筛选某个主体；顶部按钮获取当前配置仓库中所有应用的状态，同时获取每个已配置账号的完整 App 列表（包含尚未添加平台应用的主体）。详情按钮获取当前应用的状态，同时获取所属账号的 App 列表。
- 列表显示上线状态和所属主体；详情分别显示上线状态、线上版本、最新 iOS 版本及审核状态。旧版已上线、新版被拒绝时分别展示。
- 支持等待审核、正在审核、被拒绝、元数据被拒绝、等待开发者发布、处理上架、已上线、已下架等。新增 Apple 状态枚举显示原始代码。
- 上线状态依据 iOS App Store 版本的 `appVersionState`，兼容旧 `appStoreState`；不是各国家地区可下载情况，也不代表 TestFlight 或内购项目审核。
- 排队和执行通常需要等待；网页提供 Action 链接，并等待本次请求标识对应的结果，避免误读上一次结果。页面等待最多 20 分钟；之后可在 GitHub 查看，完成后刷新列表读取结果。
- `.appstore-connect/latest.json` 保存所有应用的上次结果；`.appstore-connect/runs/` 保留最近 20 次请求结果。文件只包含状态、应用标识、错误和时间，不包含 Apple 密钥或 JWT。
- 部分主体未配置、某个应用失败或某个任务未完成时，其他应用仍返回结果；失败项保留身份信息匹配的上次成功结果并标注原因。
- GitHub Environment 与结果文件在同一个应用配置仓库中，电脑和手机读取相同数据。浏览器不需要保存 Apple 私钥。

此流程只 GET Apple 应用与版本，不提交审核、发布版本、创建 GitHub Issues、发送聊天通知或修改应用的 JSON 配置。平台原有“配置已上线 / 配置审核中”继续由你手动控制。

## 选择账号下的 App

应用设置中，商店 ID 右侧的“选择 App”使用当前“所属主体”保存的 GitHub Environment 账号读取 App Store Connect 应用列表。列表包含该密钥有权限访问的未上架应用，自动读取全部分页，支持按名称、商店 ID 和包名搜索。点击一项填入商店 ID 和包名，然后保存配置。

选择器会安装或更新本平台的查询流程。GitHub 令牌需要 Actions 读写、Contents 写入和 Workflows 写入权限。Apple 密钥仍保存在主体的 Environment Secrets；查询结果只包含应用名称、商店 ID 和包名。若 Environment 需要审批，通过选择器里的 Action 链接处理。关闭列表会停止网页等待，已启动的 Action 继续执行。

账号列表单独刷新通过现有工作流的 `mode=catalog` 和 `subject_id` 输入查询，结果存放在 `.appstore-connect/catalogs/runs/<request_id>.json`，保留最近 20 次，不覆盖已有 App 状态结果，也不会批量创建平台应用。


## 本地账号列表缓存

获取 App 状态时，每个参与查询的主体账号都会额外读取全部 App 分页。成功列表随状态结果写回，并按配置仓库、主体 ID、GitHub Environment 分别缓存在当前浏览器的 localStorage。关闭网页后保留；打开“选择 App”时优先显示本地缓存及缓存时间，支持搜索、选择填充，也可点击“重新获取”刷新。账号配置改变后不会使用其他 Environment 的缓存。空列表同样缓存，重新获取失败保留上次成功列表。

`.appstore-connect/catalogs/latest.json` 保存各主体的上次账号列表，状态查询结果也包含 `catalogs`；刷新平台读取已保存结果时会同步到本地，不触发 Apple 查询。状态查询开始前会更新本平台流程，确保已安装的旧版脚本也能获取账号列表。账号列表获取失败与 App 状态失败分别提示，不互相覆盖成功结果。


## 每天早上 7 点自动获取

安装或更新查询流程后，GitHub Actions 每天北京时间（Asia/Shanghai，UTC+8）07:00 自动获取全部平台应用状态和各已配置账号的完整 App 列表。定时任务运行在配置仓库的默认分支，不需要打开网页或保持电脑运行；结果写回原有结果文件，下一次打开或刷新平台时读取并同步到本地缓存。手动获取仍可使用。

已有配置仓库需要更新一次查询流程：刷新配置平台，在主体设置中点击“安装查询流程”，或点击一次“获取 App 状态”自动更新。仅更新网页仓库里的模板不会直接启用其他配置仓库的定时任务。

GitHub 定时任务可能排队延迟，因此 07:00 是计划触发时间。若主体 Environment 设置了 Required reviewers，自动任务仍会等待人工审批；要无人值守完成查询，所用 Environment 需要允许该流程无需审批运行。公开仓库长期没有活动时，GitHub 可能停用定时工作流，可在 Actions 中重新启用。

## 单个 App、Logo、宣传图和状态提醒

- 应用详情的“获取审核状态”只查询当前平台应用的 iOS 版本状态，显示审核状态、最新版本、线上版本和上线状态；同时更新所属账号列表。需要先保存商店 ID 或包名。
- 早上 7 点的定时任务将账号顺序随机打乱，每次只运行一个账号，每个账号在开始查询前随机等待 30～180 秒。账号之间还包括前一个账号的执行时间和 GitHub 排队时间，不保证具体分钟开始；手动查询维持原有最多 3 个账号并发。
- 获取账号列表时批量读取已上架应用的公开 Logo；未上架应用尝试读取该账号最近构建的图标。没有图标或密钥没有构建读取权限时显示名称首字。主列表、账号选择列表、详情使用同一图标数据；主列表已上线为绿色、未上线或已下架为红色，未知状态保留中性色和文字。
- 详情“获取宣传图”优先读取该 App 所在商店地区（默认中国、美国回退）的商店截图；公开截图不可用时，通过账号读取最新 iOS 版本的各语言、设备截图。这里的宣传图指已有商店截图，不是自动生成设计图。账号没有截图或权限不足时显示结果或错误。
- 宣传图按设备和地区展示，可点击查看原图、逐张下载。支持跨域下载时直接保存文件；浏览器不允许下载时打开原图，通过右键或长按保存。图片信息按应用和账号身份缓存在本地，不在 GitHub 保存图片二进制。
- 每次成功查询会与该 App 相同身份的上次结果比较；已上线总数量变化或最新版本审核状态变化会记录到 `.appstore-connect/changes.json`，最多保留 200 条。首次获取建立基线，查询失败、主体或应用标识改变不算审核状态变化。数量基于平台已登记应用中已成功获取到的状态，不代表 Apple 账号全部应用。
- 左上角“状态变化”显示未读数量，打开后可查看前后状态、时间并跳转应用；“全部标记已读”只影响当前浏览器和仓库。页面打开或重新进入前台时读取最新结果；前台每 5 分钟同步一次已保存结果，不额外触发 Apple 查询。网页关闭时的变化会在下次打开后显示。

更新网页后，点击一次“获取 App 状态”或主体设置中的“安装查询流程”，将最新脚本和流程同步到应用配置仓库，新的随机错峰、宣传图及变化记录才会生效。
