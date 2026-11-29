# dsh-go-bridge (v2)

DeepSeek Harness (`dsh web`) 与 Android 手机端 `dsh-Go` 的统一桥接插件（v2 重构版）。

## 核心特性

- **单一传输底座（统一 ADB）**：画面与触控默认基于随包内置的官方 `scrcpy-server v3.2` over ADB（支持缺失时自动联网缓存至 `~/.dsh-go-bridge/`，并在异常时显式提示与可控降级）；控制面、工具代理与手机 LLM 全部通过自动去重的 `adb forward tcp:<local> tcp:3089` 访问手机本机 `127.0.0.1:3089`。
  - 注：投屏与常规手机操控工具（点击、滑屏、打开应用、截屏等）均**无需 Shizuku**；仅手机端 `mcp__phone__android_shell` 工具按需在 `dsh-Go` 设置中开启 Shizuku 或自连 ADB。
- **自动关闭手机控制悬浮条（不抢占前台）**：PC 端代理调用 `mcp__phone__*` 工具时自动注入 `phoneCaller`（解决 `diagnostics` 身份校验问题），并在整轮对话结束（`turn/end` / `agent/status: idle`）或断连时发送 `completion: "other"` 通知手机端 `dsh-Go` 主动关闭屏幕上的控制悬浮条，同时保持目标应用（如 QQ）在前台不被切走（同时提供 `dshgo_end_phone_control` 工具与面板菜单手动关闭入口）。
- **双模式清晰分工（不再透传混杂模型列表）**：
  - **`DSH Go · PC控手机`**（`preset-dsh-go`）：PC 端模型作大脑，代理调用已连接手机的工具与技能，支持「仅控手机」或「跨端协作（含 PC 文件/终端/联网工具）」，同步挂载 `dsh-go-phone-control-guide` 与手机端全部 Skills（仅在该模式下生效）。
  - **`DSH Go · 手机直连`**（`preset-dsh-go-mirror`）：不走 PC 模型、零工具代理拼接，直接将 PC 对话与图片附件转发到手机端 `dsh-Go` 创建 1:1 原生会话，使用手机端模型/记忆/Skills 执行，并将思考过程、工具调用、工具截图与文字回复**完整流式镜像**回 PC（不污染 PC 自身模型列表）。
- **专属手机端 Subagent（按设备名区分 + 防误调用约束）**：
  - 手机连接就绪后自动在宿主注册 `dsh-go-phone-<deviceSlug>` 子智能体及根工具 `phone_agent_<deviceSlug>`（例如 `phone_agent_xiaomi_14`），任何 PC 对话都可以把完整的手机端任务委派给指定手机在原生会话中独立完成；工具描述与系统提示词内建严格的「何时调用 / 严禁用于纯 PC 任务」边界约束。
- **多手机并发连接与完全环境隔离（`MultiDeviceManager`）**：
  - 支持通过 USB 与无线调试同时连接多台手机并保持独立 `adb forward` 隧道与心跳；多机同时在线时动态工具自动隔离为 `dshgo__<deviceSlug>__*`，专属 Subagent 按 `phone_agent_<deviceSlug>` 一一对应。
  - 右侧面板顶部设备菜单与悬浮窗/设置页均支持 1 键切换「当前投屏与默认控制手机」，切换过程不断开后台其余手机。
- **支持手动断开连接与一键重连**：右侧手机屏幕面板菜单及插件设置页均提供「断开连接」与「连接手机」操作——主动断开会关闭手机悬浮条、停止投屏并暂停后台自动重连，同时**保留已配对授权**，随时点一下「连接手机」即可恢复，无需重新配对。
- **侧边栏停靠 / 页内自由悬浮窗 / 桌面置顶小窗（Document PiP）**：
  - 默认停靠右侧边栏；当检测到手机进入横屏画面（如横屏游戏、全屏视频）时，画面左上角会自动浮现「横屏画面 · 弹出悬浮窗」提示胶囊，一键切换为宽屏悬浮窗。
  - **页内自由悬浮窗**：基于浏览器原生 Top-Layer (`popover="manual"`)，支持标题栏拖拽、方向键微调/角落停靠、右下角自由缩放、折叠为迷你胶囊，并在横竖屏切换时自动按比例调整窗口宽高。
  - **桌面置顶小窗（Document PiP）**：基于 Document Picture-in-Picture API（不支持时自动降级为独立弹窗），可将手机屏幕拖出浏览器置顶于任意桌面应用之上，同样支持 60fps 硬件解码、完整触控/键鼠接管与底部导航栏。
- **四档声音输出菜单（支持仅手机 / 仅电脑 / 两边同时出声 / 两边静音）**：
  - 基于内置 `scrcpy-server v3.2` 原生低延迟 PCM 音频采集 + Web Audio API 实时播放，在侧边栏顶栏喇叭图标、设备菜单、页内悬浮窗及置顶小窗中均可一键切换：
    - **仅手机出声**（默认）：手机正常外放，电脑无声，零音频采集开销；
    - **仅电脑出声**（Android 11+）：手机端静音，声音仅在电脑浏览器低延迟播放；
    - **两边同时出声**（Android 13+）：开启 `audio_source=playback` + `audio_dup=true`，手机与电脑同步出声；
    - **两边静音**（Android 11+）：手机与电脑均静音，与「仅电脑出声」互切 0ms 瞬时生效且不重启视频流。

## 手机端推荐设置与常见问题

### 任务结束关闭悬浮窗后自动切回 `dsh-Go` 前台？

这是手机端 **`dsh-Go` 官方默认开启的原生行为**（原本为单手机使用设计：任务做完把界面切回 `dsh-Go` 查看最终回复）。

在 PC 桥接模式下，如果你希望任务结束后**保持当前目标应用（如 QQ、微信、浏览器等）停留在前台**，建议在手机端关闭该开关：

1. 打开手机端 `dsh-Go`
2. 进入 **`设置 → 手机操控 → 更多设置 → 悬浮条`**
3. 关闭 **「完成后返回 DSH Go」**

> 说明：根据 `dsh-Go` 官方机制，关闭「完成后返回 DSH Go」后，**每轮对话结束时屏幕上的控制悬浮条依然会自动退出**，同时手机前台会保持在当前操作的应用，不再跳回 `dsh-Go`。

### 仅 `android_shell` 需要 Shizuku / 自连 ADB

- 60fps 硬件投屏、截屏与常规手机操控工具（点击、输入、滑屏、打开应用等）均**无需 Shizuku**。
- 仅在需要执行手机端 `dshgo__mcp__phone__android_shell` 命令时，才需按需在手机 `dsh-Go` 的 **`设置 → 手机操控 → 更多设置 → Android Shell`** 中开启 Shizuku 或自连 ADB。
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
