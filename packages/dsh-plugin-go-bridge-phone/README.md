# dsh-plugin-go-bridge-phone

安装于手机端 Android `dsh-Go` 的零外部依赖桥接插件。

## 功能特性

- 仅监听回环地址 `127.0.0.1:3089`（冲突自动回退 `3089..3099`），由 PC 通过 `adb forward` 访问，绝不直接暴露到公网或局域网。
- 严格一次性 8 位配对码（5 次失败自动作废）+ 持久可复用授权令牌，支持在手机 `dsh-Go` 原生面板中随时查看或一键撤销（立即踢断活跃 WS 并失效）。
- 内置 ADB & Shizuku 自检（检测 `adbd`、USB 状态、无线 5555 端口、`rish` 可用性、LAN/Tailscale IP），支持一键经 Shizuku 开启无线 ADB。
- 动态暴露手机 `dsh-Go` 全部 Agent 工具（含 `mcp__phone__*`）并透传多模态图文块，且支持自动签发官方 `dsh-auth-<hash>` 会话 Cookie。

## 安装方式

```bash
dsh plugin add /sdcard/Download/dsh-plugin-go-bridge-phone.tgz
```
