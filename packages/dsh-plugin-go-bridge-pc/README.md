# dsh-plugin-go-bridge-pc

安装于电脑端 `dsh` / `dsh web` 的 Android 跨端桥接插件（v0.2.0）。

## 功能特性

- **双 Preset 与专属手机 Subagent**：
  - `DSH Go · PC控手机`（`preset-dsh-go`）：PC 模型作大脑，代理调用手机工具（`dshgo__*`）与手机 Skills，支持 **仅控手机 (`phone-only`)** 与 **跨端协作 (`collaborate`)** 随时切换。
  - `DSH Go · 手机直连`（`preset-dsh-go-mirror`）：将 PC 对话与图片 1:1 转发至手机端 `dsh-Go` 原生会话并完整流式镜像。
  - 自动按设备名注册 `phone_agent_<deviceSlug>` 子智能体，可在任意 PC 对话中委派手机端任务。
- **60fps 硬件投屏与四档低延迟音频**：内置官方 `scrcpy-server v3.3.3`（兼容 Android 16，无需 Shizuku），支持右侧边栏停靠、页内 Top-Layer 悬浮窗、桌面置顶小窗（Document PiP）以及四档音频输出切换。
- **局域网直连优先 + ADB 隧道兜底**：支持 USB 一键配对、Android 11+ 无线调试配对、纯局域网 8 位码配对，以及多手机并发连接与完全隔离。
- **高可靠工具总线**：所有截图经 `ctx.attachments.saveImage()` 原生落盘，重连期保留工具句柄不卸载，对话结束自动通知手机关闭悬浮条且不抢占前台。

## 安装方式

```bash
# 推荐：直接从主仓库安装（自动识别 PC 角色）
dsh plugin --profile web add https://github.com/qq1299235059/dsh-go-bridge.git
dsh web

# 或安装本地离线包
dsh plugin --profile web add dsh-plugin-go-bridge-pc-0.2.0.tgz
dsh web
```
