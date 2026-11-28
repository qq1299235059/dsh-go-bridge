# DSH Go Bridge

纯双插件架构的 **DSH Go 跨设备桥接方案**（无需修改手机 `dsh-Go` APK、无需 Root），深度集成 `@deepseek-ai/dsh@0.2.2-rc.1` 原生体系，让你在电脑端 `dsh web` 的 **DSH Go 模式** 中直接操作手机、通过原生模型选择器切换电脑或手机模型，并在极简右侧看屏面板中零延迟实时预览与接管操控。

## 核心能力

- **原生「DSH Go」模式（`@deepseek-ai/dsh-agent-preset`）**：与普通「标准 / 极简」模式彻底隔离；仅在 `DSH Go` 会话作用域内挂载手机全部工具（`dshgo__*`），并支持随时切换 **仅控制手机 (`phone-only`)** 与 **跨端协作 (`collaborate`)**（按需动态挂载/卸载 PC 本地文件、终端、联网工具）。
- **原生模型选择器无缝切换**：通过 `PhoneLlmAdapter` 注册 `手机 dsh-Go`（`dsh-go-phone`）提供方，并在前端按会话模式精确过滤——普通模式下完全不可见，进入 `DSH Go` 模式后即可在原生模型选择器中自由选择电脑已配模型或 `手机 dsh-Go` 自身模型。
- **免 PC 无线 ADB 的 Shizuku H.264 投屏与操控**：手机端直接复用 Shizuku (`rish` + `screenrecord` / 原生工具兜底)，通过单端口（`:3089`）认证直连推送 14 字节头二进制视频流与 0ms `仅查看 ↔ 接管操作`（`Ctrl+Shift+T`）控制指令；插 USB 线且存在 `scrcpy-server.jar` 时自动无感升级为 60fps `scrcpy`。
- **一次配对、静默重连、随时撤销**：8 位一次性配对码交换持久 Bearer 令牌并由 Windows DPAPI 加密保存（连同上次直连主机/端口），重开 `dsh web` 自动静默恢复连接；手机端撤销授权后毫秒级断开并立刻返回 `401`。
- **原生主题极简看屏 + 设置收纳**：右侧手机屏幕面板完全采用 DSH 原生 `--dsw-*` 设计令牌随浅/深色主题自动适配；配对、Shizuku 自检、协作偏好与已授权设备管理收纳在原生 **设置 -> 插件 -> DSH Go**。

## 目录结构

| 包路径 | 说明 |
| --- | --- |
| `packages/bridge-core` | 共享核心库（`TokenVault` 持久化连接提示、直连/ADB 桥接客户端、14 字节二进制帧协议、4 档自适应流控、0ms `InputGate`） |
| `packages/dsh-plugin-go-bridge-phone` | 手机端零外部依赖 ESM 插件（`0.0.0.0:3089` 严格 Bearer 鉴权、Shizuku H.264 推流、L2/L3 触控合成、手机原生 LLM 流式接口） |
| `packages/dsh-plugin-go-bridge-pc` | 电脑端 `dsh` / `dsh web` 插件（`PhoneLlmAdapter`、`preset-tools` 作用域隔离、`ModelDirectory` 按模式过滤、极简右侧看屏与设置页） |

## 快速构建与打包

```powershell
# 安装依赖
pnpm install

# 类型检查、构建与测试
pnpm typecheck
pnpm build
pnpm test

# （可选）下载官方 scrcpy-server v3.2 以在 USB 直连时自动启用 60fps 硬件解码投屏
pnpm fetch:scrcpy

# 打包双端独立 .tgz 插件到 dist-plugins/
pnpm pack:plugins
```

## 安装与使用

### 方式一：直接在 `dsh web` 插件管理器填入 GitHub 仓库一键安装（推荐）

本仓库根目录即为双平台通用 DSH 插件组合包（`dsh-go-bridge`），会自动按运行系统在电脑端启用 PC 桥接模式与 `DSH Go` Preset、在 Android 端启用手机桥接模式：

```powershell
dsh plugin add https://github.com/qq1299235059/dsh-go-bridge
dsh web
```

手机端 `dsh-Go` 同样可直接从同一仓库地址或本地打包 `.tgz` 安装：

```bash
dsh plugin add https://github.com/qq1299235059/dsh-go-bridge
```

### 方式二：离线安装 `.tgz`

1. 在电脑端安装 `dist-plugins/dsh-plugin-go-bridge-pc-0.1.0.tgz`，在手机端安装 `dist-plugins/dsh-plugin-go-bridge-phone-0.1.0.tgz`。
2. 在手机 `dsh-Go` 生成 8 位配对码或 `dshbridge://pair?...` 口令，在 PC `dsh web` 切换至 **DSH Go** 模式（或打开 **设置 -> 插件 -> DSH Go**）输入配对码即可完成授权；后续重开自动静默回连，直至在手机端撤销授权。
