# Changelog

All notable changes to `dsh-go-bridge` will be documented in this file.

## [0.2.0] - 2026-12-06

### Added
- **双通道智能传输**：控制面优先走局域网直连（`0.0.0.0:3089`，仅允许局域网/回环访问 + Bearer 鉴权），支持纯局域网零 ADB 首次配对，不可达时自动回退至 `adb forward` 隧道。
- **UDP HMAC 信标单播上报与无线调试端口快速探测**：支持手机端向已配对 PC 发送 HMAC-SHA256 签名 UDP 单播信标、mDNS 发现与无线端口并行探测，自动过滤蜂窝网 NAT IP 与无效地址，新增 900ms TCP 预检防止 `adb` 阻塞。
- **手机端独立端口直推 60fps H.264 投屏（彻底脱离 PC ADB）**：手机插件新增独立局域网视频端口（默认 `:3092`，受 Bearer 令牌与局域网白名单保护），通过 3.7KB 轻量 DEX 桥接器 `DshScrcpyTcpBridge` 在本机同进程拉起官方 `scrcpy-server v3.3.3` 并经 `127.0.0.1` 回环直推 H.264 60fps 视频、四档 PCM 音频与原生触控给 PC（`LanScreenEngine`）；手机未开启本机 Shell 时自动无缝回退至传统按需 ADB 投屏。
- **按需投屏与无线端口自动固化**：点击「开启投屏」时经控制面通知手机开启/回报无线调试端口（零 Root / 零 Shizuku），连接成功后自动执行 `adb tcpip 5555` 固化端口直至设备重启。
- **多手机并发隔离（`MultiDeviceManager`）**：支持 USB 与无线同时连接多台设备，动态工具按 `dshgo__<deviceSlug>__*` 隔离，专属子智能体按 `phone_agent_<deviceSlug>` 一一对应。
- **双 Preset 清晰分工**：拆分为 `DSH Go · PC控手机`（`preset-dsh-go`）与 `DSH Go · 手机直连`（`preset-dsh-go-mirror`），不再向 PC 模型列表混入手机模型。
- **多形态窗口与四档低延迟音频**：支持右侧边栏停靠、页内 Top-Layer 自由悬浮窗、桌面置顶小窗（Document PiP），以及基于 `scrcpy-server v3.3.3` PCM 的四档音频输出切换。
- **单仓库通用入口**：根目录 `lib/index.js` 自动按运行平台识别 PC 或手机端角色，支持直接从同一 GitHub 仓库安装。
- **合规与工程化**：补充根目录 `LICENSE`（MIT）、`THIRD_PARTY_NOTICES.md`、更新子包文档与版本号、新增 GitHub Actions CI 工作流。

### Changed
- 升级内置 `scrcpy-server` 至 **v3.3.3**（兼容 Android 16，SHA-256 校验）。
- 手机端截图全面改用 DSH 原生 `ctx.attachments.saveImage()` 落盘，彻底解决 `attachmentId` 崩溃问题；手机端请求体上限提升至 16MB。
- 整轮对话结束或断连时发送 `completion: "other"` 自动关闭手机悬浮条，避免抢占目标应用前台。

### Fixed
- 修复手机蜂窝网卡（`rmnet*`/`ccmni*`/`clat*`）运营商 `10.x` IP 混入局域网地址列表导致的 `adb connect` 黑洞卡死问题，PC 侧始终优先复用已连通的局域网直连地址。
- 修复 `preset-mirror` 与 `preset-tools` 在 Cordis 异步 `ctx.inject` 下的重复挂载报错（`prompt section "plugin:dsh-go-mirror" is already registered`）。
- 为 `startScreen` 与 `ensureAdbReadyForDevice` 增加并发去重及异常兜底、WebSocket 广播增加安全写回调，手机端在 PC 已在线稳态下不再周期性全量扫描 20,000 个本机端口。
