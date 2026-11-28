# dsh-plugin-go-bridge-pc

安装于电脑端 `dsh` / `dsh web` 的跨设备手机桥接插件。

## 功能特性

- **双 API 接入点模式切换**：
  - `pc` 模式（默认）：使用电脑端已配置的模型/API，动态将手机 `dsh-Go` 全部工具以 `dshgo__*` 挂载至 PC Agent，手机无需配置任何 API Key。
  - `phone` 模式：将对话委托给手机端 `dsh-Go` 自身接入点与会话，并支持可选的 `adb reverse :3091` 反向 PC 模型中继（不向手机泄露 PC API 密钥）。
- **Mist Glass UI**：复刻 `dsh-Go` 晨雾浅色 / 夜幕深色与 6 套官方强调色，同时挂载于 `dsh web` 右侧边栏与 `/dsh-go-bridge/studio` 独立工作台。
- **丝滑双 ADB 模式**：`仅查看 (view-only)` ↔ `接管操作 (takeover)` 0ms 零闪烁切换（快捷键 `Ctrl+Shift+T`），仅查看模式下自动拦截写入型触控与 ADB 写操作。
- **跨网自适应投屏**：支持 60fps WebCodecs H.264（需 `scrcpy-server.jar`）与零依赖静帧无缝降级，以及 Display 0 / `dsh-background` 后台虚拟屏切换。

## 安装方式

```powershell
dsh plugin add dsh-plugin-go-bridge-pc-0.1.0.tgz
dsh web
```
