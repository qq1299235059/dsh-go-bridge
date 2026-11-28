# dsh-go-bridge (v2)

DeepSeek Harness (`dsh web`) 与 Android 手机端 `dsh-Go` 的统一桥接插件（v2 重构版）。

## 核心特性

- **单一传输底座（统一 ADB）**：画面与触控默认基于随包内置的官方 `scrcpy-server v3.2` over ADB（支持缺失时自动联网缓存至 `~/.dsh-go-bridge/`，并在异常时显式提示与可控降级）；控制面、工具代理与手机 LLM 全部通过自动去重的 `adb forward tcp:<local> tcp:3089` 访问手机本机 `127.0.0.1:3089`。
  - 注：投屏与常规手机操控工具（点击、滑屏、打开应用、截屏等）均**无需 Shizuku**；仅手机端 `mcp__phone__android_shell` 工具按需在 `dsh-Go` 设置中开启 Shizuku 或自连 ADB。
- **自动关闭手机控制悬浮条（不抢占前台）**：PC 端代理调用 `mcp__phone__*` 工具时自动注入 `phoneCaller`（解决 `diagnostics` 身份校验问题），并在整轮对话结束（`turn/end` / `agent/status: idle`）或断连时发送 `completion: "other"` 通知手机端 `dsh-Go` 主动关闭屏幕上的控制悬浮条，同时保持目标应用（如 QQ）在前台不被切走（同时提供 `dshgo_end_phone_control` 工具与面板菜单手动关闭入口）。
- **专属手机端 Skills 与配套指南（仅在 DSH Go 模式启用）**：PC 侧 `DSH Go` 预设自动挂载 `@deepseek-ai/dsh-tool-skill`、内置 `dsh-go-phone-control-guide` 操作规范，并实时同步手机端 `dsh-Go` 自带及用户批准的所有 Skills（如 `dsh-go-guide`、`phone-*`），配套 `dshgo_read_phone_skill_doc` 工具可直接查阅手机技能目录内的参考文档（如 `zh-04-phone-control.md`），与普通标准模式完全隔离。
- **配对一次，无感重连（`ConnectionSupervisor`）**：
  - **插 USB 线一键配置**：自动建立隧道、一键交换持久令牌并可选开启 `adb tcpip 5555`，拔线无缝切无线。
  - **Android 11+ 纯无线一键配对**：只填一次 `IP:配对端口` + `6 位配对码`，自动通过 `adb mdns services` 发现动态连接端口并完成连接，无需手填第二端口。
  - 重启、换网或动态端口变化后按 **USB → 已在线无线 → mDNS 发现 → `<lastWlanIp>:5555`** 优先级静默自愈。
- **绝对稳定的 60fps 全局投屏（`ScrcpyEngine` + `ScreenCanvas`）**：
  - 默认锁定物理主屏 `displayId = 0`，切应用、拉通知栏、切分屏永不断流；虚拟屏超过 3 秒无帧自动回落主屏。
  - 前后端独立缓存 `SPS/PPS` 配置，横竖屏切换主动平滑重建 WebCodecs 解码器，关键帧保护防 `Key frame required` 崩溃，2 秒 1 字节心跳区分“静止画面”与“流卡死”。
- **高可靠工具总线 & 彻底修复 `attachmentId` 崩溃（`ReliableToolBus`）**：
  - 所有手机截图（`dshgo_screenshot`、`dshgo__mcp__phone__screen` 等）均在 `execute()` 阶段经宿主 `ctx.attachments.saveImage()` 落盘为标准 `ImageAttachmentRef`，`output.render()` 只输出 `{ type: "image", attachment }`，绝不吐出裸内联 base64。
  - 重连期保留工具句柄不卸载，自动 `waitUntilReady(8000)` 并对只读工具断线重试；写入类工具串行排队；人工看屏 `InputGate` 与 Agent 工具调用彻底分离。
  - 手机端请求体上限提升至 16MB，带参数轻度类型纠偏与结构化错误返回。

## 开发、打包与离线安装

```bash
# 1. 下载/校验内置 scrcpy-server v3.2（自动读取 HTTPS_PROXY / HTTP_PROXY）
pnpm fetch:scrcpy

# 2. 编译、类型检查与全量单元测试
pnpm build && pnpm typecheck && pnpm test

# 3. 打包 PC / 手机两个离线 .tgz 到 dist-plugins/
pnpm pack:plugins

# 4. 零 GitHub 依赖一键本地离线安装（PC 自动安装 + 已连手机自动 adb push）
pnpm install:local
```

## 虚拟环境真实 E2E 验证

```bash
# Layer 1：隔离 DSH_HOME 跑真实 dsh web + 真实 phone-host + 真实 dsh-attachment-local / dsh-llm-deepseek + 真实无头浏览器 WebCodecs
pnpm test:e2e

# Layer 2：Android AVD / Redroid 模拟器全链路真机级验收
# （需先启动模拟器或设置 ANDROID_AVD_NAME，可选设置 DSH_GO_APK_PATH）
pnpm test:avd
```
