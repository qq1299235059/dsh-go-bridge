# DSH Go Bridge

纯双插件架构的 **DSH Go 跨设备桥接方案**（无需修改手机 `dsh-Go` APK、无需 Root、无需独立 Electron 客户端），让你直接在电脑端 `dsh` / `dsh web` 中操作手机、实时投屏看屏，并自由切换 **PC 接入点** 与 **手机 dsh-Go 接入点**。

## 核心能力

- **一次性配对码 + 持久鉴权令牌**：手机端生成严格一次性使用的 8 位配对码（`XXXX-XXXX`），配对后 PC 端通过 Windows DPAPI 加密持久化保存长效令牌，未在手机端撤销前可无限次无感复用；手机端一键撤销后立即踢断活跃连接并返回 `401`。
- **ADB 与 Shizuku 自检集成**：手机端插件内置 ADB / Shizuku 自检面板，支持 Shizuku (`rish`) 一键开启无线 ADB（5555）、局域网 UDP 自动发现，以及复制紧凑 `dshbridge://pair?...` 一键连接口令。
- **双 API 接入点无缝切换**：
  - **PC 接入点（默认，手机免配 API）**：复用电脑端 `dsh` 已配置的模型/API，动态将手机 `dsh-Go` 全部 Agent 工具（含 `mcp__phone__*`、`read_file`、`bash` 等）以 `dshgo__*` 前缀挂载到电脑端对话中。
  - **手机 dsh-Go 接入点**：将任务委托给手机端 `dsh-Go` 自身模型与历史会话；可选开启 `adb reverse :3091` 反向 PC 模型中继（调用 PC `ctx.llm`，绝不向手机下发原始 API Key）。
- **Mist Glass 复刻前端 & 丝滑双 ADB 模式**：在 PC `dsh web` 右侧边栏与独立 `/dsh-go-bridge/studio` 复刻 `dsh-Go` 的晨雾/夜幕 + 6 套官方强调色风格；支持 **0ms 零闪烁切换「仅查看 ↔ 接管操作」**（快捷键 `Ctrl+Shift+T`），AI 请求人工介入时弹出浮动接管提醒。
- **跨网自适应 4 档投屏 + 虚拟屏支持**：根据 RTT 与链路状态自动在 `超清 60fps` / `均衡 30fps` / `省流 15fps` / `静态帧` 间平滑切换，也支持手动锁定任意档位，并可切换主屏（Display 0）与 `dsh-Go` 后台虚拟屏（`dsh-background`）。

## 目录结构

| 包路径 | 说明 |
| --- | --- |
| `packages/bridge-core` | 共享核心库（ADB 管理、DPAPI 令牌库、4 档自适应流控、零闪烁 InputGate、局域网发现） |
| `packages/dsh-plugin-go-bridge-phone` | 手机端零外部依赖 ESM 插件（`127.0.0.1:3089`、授权管理、ADB/Shizuku 自检、工具代理、原生 `dshGo` 面板） |
| `packages/dsh-plugin-go-bridge-pc` | 电脑端 `dsh` / `dsh web` 插件（双接入点动态工具挂载、Mist Glass 侧边栏与工作台、反向模型中继） |

## 快速构建与打包

```powershell
# 安装依赖
pnpm install

# 类型检查、构建与测试
pnpm typecheck
pnpm build
pnpm test

# （可选）下载官方 scrcpy-server v3.2 以启用 60fps 硬件解码投屏（否则自动降级至静帧投屏）
pnpm fetch:scrcpy

# 打包双端 .tgz 插件（同时把手机端插件复制到 PC 插件内置资源目录以便一键 adb push）
pnpm pack:plugins
```

## 安装与使用

1. **在电脑端安装 PC 插件**：
   ```powershell
   dsh plugin add .\dist-plugins\dsh-plugin-go-bridge-pc-0.1.0.tgz
   dsh web
   ```
2. **安装手机端插件**：
   - 插入 USB（或开启无线 ADB），在 PC `dsh web` 右侧栏打开 **DSH Go 手机** 面板（或访问 `/dsh-go-bridge/studio`），点击 **推送手机端插件**，然后在手机 `dsh-Go` 终端执行提示命令：
     ```bash
     dsh plugin add /sdcard/Download/dsh-plugin-go-bridge-phone.tgz
     ```
3. **一次性配对**：
   - 在手机 `dsh-Go` 的 **DSH Go Bridge** 面板点击「生成一次性配对码」，复制 8 位配对码或 `dshbridge://pair?...` 口令。
   - 在 PC 侧边栏输入配对码并点击「连接/配对」，后续所有重连自动免密复用，直至在手机端点击「撤销授权」。
