# dsh-plugin-go-bridge-pc

安装于电脑端 `dsh` / `dsh web` 的跨设备手机桥接插件（v4）。

## 功能特性

- **原生 `DSH Go` Preset 与作用域隔离**：仅在 `DSH Go` 会话作用域（`preset-tools`）内挂载手机全部工具（`dshgo__*`），支持随时切换 **仅控制手机 (`phone-only`)** 与 **跨端协作 (`collaborate`)**（动态挂载/卸载 PC 文件、搜索、终端与联网工具），原生普通模式零污染。
- **原生模型选择器集成 (`PhoneLlmAdapter`)**：注册 `dsh-go-phone`（`手机 dsh-Go`）提供方，并按会话模式过滤——普通模式彻底隐藏，进入 `DSH Go` 模式后可在原生模型选择器中自由切换电脑已配模型或 `手机 dsh-Go` 自身模型。
- **零 PC 无线 ADB 的 Shizuku H.264 投屏与操控**：优先经手机端 `:3089` 认证直连接收 Shizuku `screenrecord` H.264 视频流（及原生长截图兜底），插 USB 线且存在 `scrcpy-server.jar` 时自动无感升级为 60fps `scrcpy`，支持 0ms 零闪烁切换 **仅查看 (`view-only`) ↔ 接管操作 (`takeover`)**（`Ctrl+Shift+T`）与多屏切换。
- **DSH 原生 `--dsw-*` 极简界面**：右侧手机屏幕面板复用 Gemini Web 极简三段式布局并自动随浅/深色主题适配；首次配对、Shizuku 自检、协作偏好与已授权设备管理收纳在原生 **设置 -> 插件 -> DSH Go**。

## 安装方式

```powershell
dsh plugin add dsh-plugin-go-bridge-pc-0.1.0.tgz
dsh web
```
