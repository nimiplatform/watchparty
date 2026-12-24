# WatchParty 私人放映室

WatchParty 是面向 Nimi Desktop 的本地优先多设备同步放映室（`native` 桌面应用），内置**零数据库原版 WatchParty Express 5 + Socket.IO 4.8 服务端**，配合深色影院播放器、交互式 `.srt` / `.vtt` 字幕脚本、时间戳观影笔记与按需防剧透 **AI 观影伴侣**，无需自建云端数据库或第三方账号即可开启真实多端同步观影。

## 快速开始

1. **开启或加入实时同步房间** — 点击顶部 **Live Sync** 创建真实 WatchParty Socket.IO 房间（使用上游 `words/` 词库生成三词房间名），或输入已有房间码 / 其他 WatchParty 服务地址加入。
2. **局域网多设备同步** — 在 **Live Sync** 窗口内按需开启 **LAN Host (`0.0.0.0`)**，将局域网链接（`http://<LAN-IP>:<port>/?room=<slug>`）分享给同局域网好友的浏览器，即可在多端实时同步播放、暂停、拖拽进度、倍速、循环、成员列表与房间聊天。
3. **加载本地视频与字幕** — 点击 **Open Video** 或将 `.mp4` / `.webm` / `.mov` 视频与 `.srt` / `.vtt` 字幕拖入影院画面，点击任意字幕行即可跳转时间点。
4. **按需启用 AI 观影伴侣** — 点击 **AI Film Companion** 即可使用防剧透场景精讲（严格截止于当前时间）、双语字幕翻译与影迷会讨论回顾（`companion` 槽位）。

## 数据与隐私

- 内置 WatchParty Express + Socket.IO 服务默认仅绑定 `127.0.0.1` 本地回环，局域网监听（`0.0.0.0`）仅在您手动切换开关时启用。
- 本地放映室片单、字幕与时间戳笔记保存在桌面 Host Profile 中；实时 Socket.IO 房间状态仅保存在内存中。
- 退出登录、撤销授权或切换账号会立即中止进行中的 AI 流并清理临时 AI 输出，但**绝不会删除**您的本地房间、字幕与笔记。

## 与上游云端版的差异

- 完整保留上游 WatchParty 核心零数据库 Express 5 + Socket.IO 4.8 房间同步协议与词库。
- 不包含上游可选云端 SaaS 组件（PostgreSQL 永久房间、Redis 指标、Firebase 账号、Stripe 订阅与 Docker 云端 vBrowser 虚拟机）。

## 帮助与源码

- [Nimi 适配仓库](https://github.com/nimiplatform/watchparty) · [反馈问题](https://github.com/nimiplatform/nimi/issues)
- 上游项目（MIT）：https://github.com/howardchung/watchparty
