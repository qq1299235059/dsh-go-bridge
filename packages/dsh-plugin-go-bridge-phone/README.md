# dsh-plugin-go-bridge-phone

安装于手机端 Android `dsh-Go` 的零外部依赖桥接插件（v0.2.0）。

## 功能特性

- **局域网直连 + ADB 回环双通道**：默认绑定 `0.0.0.0:3089`（冲突自动回退 `3089..3099`），严格校验来源仅允许局域网或回环地址访问，并结合 Bearer 令牌鉴权，绝不暴露到公网。
- **一次性配对码与可撤销授权**：8 位一次性配对码（5 次失败自动作废）+ 持久可复用授权令牌，支持在手机 `dsh-Go` 原生「PC 桥接」面板中随时查看状态或一键撤销。
- **UDP HMAC 签名信标与无线 ADB 按需拉起（零 Root / 零 Shizuku）**：向已配对 PC 单播发送经 HMAC-SHA256 签名的局域网地址与无线调试端口信标（自动排除蜂窝移动网卡 `rmnet*`/`ccmni*`），支持本机 ADB 端口探测与分级按需开启无线调试（优先系统配置，无权限时自动打开开发者选项页引导开启）。
- **工具代理、技能代理与原生会话镜像**：动态暴露手机 `dsh-Go` 全部 Agent 工具（含 `mcp__phone__*`）与 Skills，支持最高 16MB 多模态请求体、1:1 原生会话流式镜像以及 `dsh-auth-<hash>` 会话 Cookie 自动签发。

## 安装方式

```bash
# 推荐：直接从主仓库安装（自动识别 Android 手机端角色）
dsh plugin add https://github.com/qq1299235059/dsh-go-bridge.git

# 或安装通过 adb push 推送的本地离线包
dsh plugin add /sdcard/Download/dsh-plugin-go-bridge-phone-0.2.0.tgz
```
