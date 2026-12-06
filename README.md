<div align="center">

# dsh-go-bridge

**DeepSeek Harness (`dsh web`) 与 Android 手机端 `dsh-Go` 的跨端桥接插件**

60fps 硬件投屏 · 局域网直连 / ADB 双通道 · 多机并发隔离 · PC 控手机 & 手机直连双模式

[![Version](https://img.shields.io/badge/version-0.2.0-blue.svg)](https://github.com/qq1299235059/dsh-go-bridge)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.0.0-339933.svg)](https://nodejs.org/)
[![DSH](https://img.shields.io/badge/DSH-0.2.1--rc.2%20~%200.2.x-6366f1.svg)](https://github.com/qq1299235059/dsh-go-bridge)
[![scrcpy](https://img.shields.io/badge/scrcpy--server-v3.3.3%20(Android%2016)-orange.svg)](https://github.com/Genymobile/scrcpy)

[核心特性](#核心特性) · [架构一览](#架构一览) · [快速开始](#快速开始) · [双模式与子智能体](#双模式与子智能体) · [推荐设置与-faq](#推荐设置与-faq) · [开发与测试](#开发与测试) · [开源协议与致谢](#开源协议与致谢)

</div>

---

> **一句话定位**：一套仓库同时适配电脑端 `dsh web` 与手机端 `dsh-Go`（安装时自动按运行平台识别角色）。让你在电脑浏览器里以 60fps 实时查看并操控一台或多台 Android 手机，同时让 PC 端或手机端 AI 直接协同完成跨端任务。

<!-- 建议后续补充真实截图或 GIF，例如：
<p align="center">
  <img src="docs/images/overview.png" alt="dsh-go-bridge 界面预览" width="880" />
</p>
-->

## 核心特性

### 1. 稳定流畅的 60fps 投屏与四档低延迟音频
- **内置 `scrcpy-server v3.3.3`（兼容 Android 16）**：开箱即用，缺失时自动联网校验 SHA-256 并缓存至 `~/.dsh-go-bridge/`，异常时显式提示并可控降级。
- **永不断流的画面保障**：默认锁定物理主屏（`displayId = 0`），切应用、拉通知栏、分屏不中断；前后端独立缓存 `SPS/PPS`，横竖屏切换自动平滑重建 WebCodecs / WebGL 解码器，带关键帧保护与 2 秒心跳防假死。
- **多形态窗口自由切换**：
  - **右侧边栏停靠**：融入 `dsh web` 原生界面，检测到横屏游戏/视频时自动浮现「弹出悬浮窗」胶囊。
  - **页内自由悬浮窗**：基于浏览器原生 Top-Layer（`popover="manual"`），支持拖拽、方向键微调、缩放、折叠为迷你胶囊，横竖屏自动按比例适配。
  - **桌面置顶小窗（Document PiP）**：可将手机屏幕拖出浏览器置顶于任意桌面应用之上（不支持时自动降级为独立弹窗），同样支持 60fps 硬解与完整键鼠触控。
- **四档声音输出（基于 scrcpy PCM + Web Audio API）**：

| 音频模式 | 适用系统 | 表现与特性 |
| :--- | :--- | :--- |
| **仅手机出声**（默认） | 全部 Android | 手机正常外放，电脑无声，零音频采集开销 |
| **仅电脑出声** | Android 11+ | 手机静音，声音仅在电脑浏览器低延迟播放 |
| **两边同时出声** | Android 13+ | 启用 `audio_source=playback` + `audio_dup=true`，双端同步出声 |
| **两边静音** | Android 11+ | 双端静音，与「仅电脑出声」0ms 瞬时切换且不重启视频流 |

### 2. 智能双通道连接与无感重连
- **局域网直连优先 + ADB 隧道兜底**：控制面、工具代理与直连会话优先走同局域网直连（`http://<phoneIp>:3089`，仅允许局域网/回环访问 + Bearer 令牌鉴权），不可达时自动无缝回退到 `adb forward tcp:<local> tcp:3089`。
- **三种配对方式，配对一次长期有效**：
  - **USB 一键配置**：自动建立隧道、交换持久令牌，并可选一键开启 `adb tcpip 5555`，拔线即切无线。
  - **Android 11+ 无线调试配对**：仅填一次 `IP:配对端口` + `6 位配对码`，自动通过 `adb mdns services` 发现动态端口。
  - **纯局域网零 ADB 配对**：输入 8 位一次性配对码即可完成控制面直连配对。
- **手机独立端口直推 60fps 投屏（彻底脱离 PC ADB）**：手机端开启独立鉴权视频端口（默认 `:3092`），在手机具备本机 Shell 能力（`dsh-Go` 的 Android Shell / Shizuku / 本机回环 ADB）时由手机本地拉起官方 `scrcpy-server v3.3.3` 直接推流 H.264 + 四档 PCM 音频 + 原生触控给 PC，告别 Windows `adb.exe` 卡死与断流；未开启手机本机 Shell 时自动无缝回退至按需无线 ADB 投屏。
- **按需投屏与无线端口固化**：控制面（LAN 直连）与投屏媒体面（ADB + scrcpy）完全解耦；点击「开启投屏」时自动经控制面通知手机开启/回报无线调试端口，连上后自动执行 `adb tcpip 5555` 固化端口（重启前持续有效），并配合 900ms TCP 快速预检防止无效/蜂窝 IP 阻塞 `adb`。
- **静默自愈**：支持 UDP HMAC 签名信标单播上报、mDNS 发现与无线调试端口快速探测（自动过滤蜂窝网 NAT IP），按 `USB → 已在线无线 → mDNS → 历史端点` 优先级自动恢复。
- **手动断开 / 一键重连**：主动断开会关闭手机悬浮条、停止投屏并暂停后台重连，同时**保留已配对授权**，随时一键恢复。

### 3. 多手机并发隔离与高可靠工具总线
- **多机并发（`MultiDeviceManager`）**：支持 USB 与无线同时连接多台手机，多机在线时工具自动按 `dshgo__<deviceSlug>__*` 隔离，专属 Subagent 按 `phone_agent_<deviceSlug>` 一一对应；一键切换当前投屏设备不断开后台其他手机。
- **原生附件落盘**：所有手机截图经宿主 `ctx.attachments.saveImage()` 落盘为标准 `ImageAttachmentRef`，彻底避免裸 Base64 导致的上下文膨胀或崩溃。
- **断线保护与串行写入**：重连期保留工具句柄不卸载（自动 `waitUntilReady(8000)`），只读工具支持断线重试，写入工具串行排队，人工接管操作（`InputGate`）与 Agent 调用完全隔离，支持最高 16MB 多模态请求体。
- **自动收起控制悬浮条（不抢占前台）**：整轮对话结束（`turn/end` / `agent/status: idle`）或断连时自动通知手机关闭悬浮条，同时保持目标应用留在前台（亦提供 `dshgo_end_phone_control` 工具与面板菜单手动关闭）。

---

## 架构一览

```mermaid
flowchart LR
    subgraph PC["电脑端 (dsh web)"]
        UI["右侧面板 / 页内悬浮窗 / 置顶 PiP<br/>WebCodecs 60fps + Web Audio"]
        Presets["双 Preset & Subagent<br/>PC控手机 / 手机直连 / phone_agent"]
        Core["@dsh-go-bridge/core<br/>MultiDeviceManager + ReliableToolBus"]
    end

    subgraph Phone["手机端 (Android dsh-Go)"]
        Bridge["bridge-server (:3089)<br/>鉴权 / 工具代理 / 会话镜像"]
        Scrcpy["scrcpy-server v3.3.3<br/>H.264 视频 + PCM 音频 + 触控注入"]
        DSHGo["dsh-Go 原生 Agent & Skills"]
    end

    UI <--> Core
    Presets <--> Core
    Core <-->|"控制面：LAN 直连优先 / ADB forward 兜底"| Bridge
    Core <-->|"音视频与触控：ADB + scrcpy"| Scrcpy
    Bridge <--> DSHGo
```

---

## 双模式与子智能体

插件不再把手机模型混入 PC 原生模型列表，而是通过两个独立 Preset 与专属子智能体清晰分工：

| 入口 | 标识 | 执行大脑 | 适用场景 |
| :--- | :--- | :--- | :--- |
| **DSH Go · PC控手机** | `preset-dsh-go` | **PC 端模型** | 用更强的电脑端模型驱动手机工具（`dshgo__*`）与手机 Skills；支持随时切换 **仅控手机** 或 **跨端协作（含 PC 文件/终端/联网工具）** |
| **DSH Go · 手机直连** | `preset-dsh-go-mirror` | **手机端模型** | 零工具代理拼接，将 PC 对话与图片 1:1 转发至手机 `dsh-Go` 原生会话，完整流式镜像思考过程、工具调用、截图与回复 |
| **专属手机 Subagent** | `phone_agent_<deviceSlug>` | **指定手机原生会话** | 手机就绪后自动注册（如 `phone_agent_xiaomi_14`），在**任意 PC 对话**中均可把手机任务委派给指定手机独立完成，内建防误调用约束 |

---

## 快速开始

### 环境要求
- **Node.js**：电脑端 `>= 22.0.0`，手机端 `>= 20.0.0`
- **DSH / dsh-Go**：`>= 0.2.1-rc.2 < 0.3.0-0`
- **ADB（Platform-Tools）**：如需 60fps 投屏、音频回传或 ADB 隧道，请确保电脑已安装 `adb` 并加入 `PATH`（Windows 默认也会自动探测 `C:\platform-tools\adb.exe`，或通过环境变量 `ADB_PATH` 指定）
- **浏览器**：推荐 Chrome / Edge（支持 WebCodecs 硬件解码、Top-Layer Popover 与 Document Picture-in-Picture）

### 方式一：单仓库直接安装（推荐）

仓库根目录内置平台自动识别入口（`lib/index.js`），**电脑端与手机端可直接安装同一个仓库**：

```bash
# 电脑端（PC）
dsh plugin --profile web add https://github.com/qq1299235059/dsh-go-bridge.git
dsh web

# 手机端（Android dsh-Go）
dsh plugin add https://github.com/qq1299235059/dsh-go-bridge.git
```

> 如需显式指定角色，可在 Cordis 插件配置中设置 `role: "pc"` 或 `role: "phone"`（默认为 `auto`）。

### 方式二：本地离线打包与一键安装

适合无外网环境或二次开发调试：

```bash
# 1. 安装依赖并下载/校验内置 scrcpy-server v3.3.3（自动读取 HTTPS_PROXY / HTTP_PROXY）
pnpm install
pnpm fetch:scrcpy

# 2. 编译构建
pnpm build

# 3. 打包 PC / 手机双端离线 .tgz 到 dist-plugins/
pnpm pack:plugins

# 4. 一键离线安装（自动安装到电脑 DSH，并尝试 adb push 手机包至 /sdcard/Download/）
pnpm install:local
```

随后在手机端 `dsh-Go` 安装推送过去的离线包即可：

```bash
dsh plugin add /sdcard/Download/dsh-plugin-go-bridge-phone-0.2.0.tgz
```

### 首次配对（3 步上手）
1. 在手机端打开 `dsh-Go`，进入 **PC 桥接** 面板确认服务已启动。
2. 在电脑端打开 `dsh web`，点击右侧手机面板或进入 **设置 → 插件 → DSH Go**。
3. 选择以下任一方式完成首次授权：
   - **插 USB 线**：点击一键连接即可完成授权（推荐勾选开启无线 ADB，拔线继续用）；
   - **无线调试（Android 11+）**：填入手机「使用配对码配对设备」中的 `IP:端口` 与 `6 位配对码`；
   - **纯局域网直连**：输入手机面板显示的 `IP:3089` 与 `8 位一次性配对码`。

---

## 推荐设置与 FAQ

### 1. 任务结束关闭悬浮条后，手机自动切回 `dsh-Go` 前台怎么办？
这是手机端 **`dsh-Go` 官方默认行为**（原本面向单机使用，方便任务完成后切回查看回复）。

在 PC 桥接场景下，如果希望任务结束后**保持当前应用（如微信、QQ、浏览器）留在前台**，建议在手机端关闭该开关：
1. 打开手机端 `dsh-Go`
2. 进入 **`设置 → 手机操控 → 更多设置 → 悬浮条`**
3. 关闭 **「完成后返回 DSH Go」**

> 关闭后，每轮对话结束时屏幕上的控制悬浮条依然会自动退出，同时手机前台会停留在当前操作的应用。

### 2. 需要 Root 或 Shizuku 吗？
- **本插件全程无需 Root，也无需 Shizuku**：60fps 硬件投屏、音频回传、截屏、无线调试端口动态探测、按需投屏自动固化 `:5555` 与常规手机操控工具（点击、滑动、输入、打开应用等）均可直接使用。
- **按需开启**：仅当你在对话中调用 `dsh-Go` 原生提供的 `dshgo__mcp__phone__android_shell` 工具时，才需按 `dsh-Go` 宿主自身要求在 **`设置 → 手机操控 → 更多设置 → Android Shell`** 中配置 Shizuku 或自连 ADB。

---

## 开发与测试

### 仓库结构（Monorepo）

```text
dsh-go-bridge/
├── lib/                                 # 根目录自动构建产物（通用双端入口）
├── resources/scrcpy/                    # 内置 scrcpy-server v3.3.3 二进制与校验元数据
├── packages/
│   ├── bridge-core/                     # @dsh-go-bridge/core：ADB/mDNS/信标发现、scrcpy 引擎、多机管理
│   ├── dsh-plugin-go-bridge-pc/         # 电脑端插件：宿主服务、工具总线、双 Preset、Subagent、React 前端
│   └── dsh-plugin-go-bridge-phone/      # 手机端插件：零外部依赖 HTTP/WS 桥接服务、鉴权、工具与技能代理
├── scripts/                             # scrcpy 拉取、构建、离线打包与本地安装脚本
└── tests/e2e/                           # 虚拟 DSH 环境与 Android AVD 真机级 E2E 测试
```

### 常用开发命令

```bash
# 编译、类型检查与全量单元测试
pnpm build && pnpm typecheck && pnpm test

# Layer 1 E2E：隔离 DSH_HOME 跑真实 dsh web + phone-host + 无头浏览器 WebCodecs
pnpm test:e2e

# Layer 2 E2E：Android AVD / Redroid 模拟器全链路真机级验收
# （需先启动模拟器或设置 ANDROID_AVD_NAME，可选设置 DSH_GO_APK_PATH）
pnpm test:avd
```

---

## 开源协议与致谢

本项目自身源码采用 **[MIT License](./LICENSE)** 开源。完整的第三方组件版权与协议声明见 **[THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)**。

| 项目 / 组件 | 仓库地址 | 用途说明 | 开源协议 |
| :--- | :--- | :--- | :--- |
| **scrcpy (`scrcpy-server v3.3.3`)** | [Genymobile/scrcpy](https://github.com/Genymobile/scrcpy) | **直接随包内置二进制**（`resources/scrcpy/scrcpy-server.jar`）并支持按需拉取，提供低延迟 H.264 投屏、PCM 音频采集与触控注入 | **Apache-2.0** |
| **Tango ADB (`@yume-chan/*`)** | [yume-chan/ya-webadb](https://github.com/yume-chan/ya-webadb) | 核心 npm 依赖（`@yume-chan/adb`、`adb-scrcpy`、`adb-server-node-tcp`、`scrcpy`、`stream-extra`、`scrcpy-decoder-webcodecs`），提供 ADB 协议、scrcpy 客户端与浏览器 WebCodecs/WebGL 解码 | **MIT** |
| **yuv-canvas** | [brion/yuv-canvas](https://github.com/brion/yuv-canvas) | 随 `@yume-chan/scrcpy-decoder-webcodecs` 传递内联至前端产物 `lib/client.js`，用于 YUV 帧渲染回退 | **MIT-style** |
| **ws** | [websockets/ws](https://github.com/websockets/ws) | 电脑端与手机端 WebSocket 实时通信 | **MIT** |
| **DeepSeek Harness (`dsh` / `dsh-Go`) & Cordis** | — | 宿主插件框架、Agent Preset 与前端样式体系 | 见对应官方协议 |
