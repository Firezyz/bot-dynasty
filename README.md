# Bot Dynasty · 三省六部

坐上御座，面对百官。左侧是宝亲王弘历，右侧是总管太监苏培盛。三省在近班，六部在后班，钦天监在侧后方。尚书省有奏报时移到御道中央。站位服务于交互与叙事，并非特定朝代的礼制复原。

项目同时提供 Orca 右侧栏插件和独立网页。共用 React + TypeScript 朝堂，使用 [Edict 三省六部](https://github.com/cft0808/edict) 的经典 dashboard/server.py 接口，无需修改 Orca。

![御座视角](docs/audience-preview.png)

## Orca 安装包

按下方步骤打包并解压 `release/bot-dynasty-0.3.0.zip` 后，按 [安装说明](plugin/README.md) 操作。安装完成后点右侧宫殿图标，无需运行 Vite。Orca 版的草稿和演示记录保存在插件私有存储里，和网页版分开。打开朝堂设置可修改本机 Edict 端口、填写临时令牌。

[查看安装后在 Orca 中接旨的画面](docs/orca-panel.png)

### 重新打包

在 macOS 上使用 Orca 1.4.291 或以上版本、Node.js 22.13 或以上版本和 zip。若 Orca 命令未加入 PATH，请设置 ORCA_CLI_COMMAND 为其完整路径。

```sh
npm ci
npm test
npm run package
```

打包脚本会生成插件类型、检查 TypeScript、构建面板、运行 Orca 工作进程测试、验证清单，把可直接安装的目录和 ZIP 写入 release。只在 release/bot-dynasty 中分发运行文件，开发用例、依赖目录和 .env 文件均不打包。

## 初始化 Orca Bot

先看 [12 位 Bot 初始化与旧版迁移指南](docs/bot-initialization.md)，里面提供可直接复制的「官名 姓名」和完整身份。你扮演皇帝。打开「百官录 → 朝堂初始化」核对角色，再进入「朝堂设置 → Orca 实办」。本机 Bot 模式独立于 Edict，只有 Orca 插件支持。

```sh
npm run --silent bots:plan
npm run bots:check
```

已有 Bot 时，可以让它在本机主聊天运行 `npm run bots:init -- --offer`。核对并接受创建卡片后再检查名单。

**实办流程**　苏培盛选部 → 弘历分拣 → 张廷玉拟策 → 孔毓璞审议 → 鄂尔泰派发 → 六部或钦天监按需办理 → 鄂尔泰汇总 → 苏培盛回奏 → 皇帝御批。

真实任务通过 Orca CLI 送入各角色的本机主聊天，按回执核对回复。可在圣旨簿查看各部门原文、暂停、恢复、撤回及封驳。已送达的工作可能继续执行，操作前请核对角色权限和模型用量。

## 网页版开发

使用 Node.js 22.13 以上版本。首次安装后启动本地服务。

```sh
npm ci
npm run dev
```

访问 [本地朝堂](http://127.0.0.1:5186/)。如果端口占用，以 Vite 输出的地址为准。

1. 在御案上写下 6 至 100 字的旨意，例如“审查本周提交的代码，列出风险与修改建议”。也可点卷轴选用范本。
2. 点「颁布圣旨」。苏培盛先接旨，按指定部门、旨中点名、关键词的先后顺序分派。未匹配时交礼部整理。点他的角色可查看传办记录。
3. 点官员看职责与任务，点气泡或动态看流转。圣旨簿支持搜索、暂停、恢复、撤回、准奏与封驳。撤回需要二次确认。
4. 演示模式在当前浏览器保存任务。每隔约 5.5 秒流转一站，最终停在待御批。封驳时可填写修改意见，退回中书省。演示不会调用模型或产出真实工作成果。

## 网页版连接真实 Edict

先在独立环境中配置并启动 [Edict 看板、同步脚本和 OpenClaw](https://github.com/cft0808/edict#readme)。本项目不会安装或覆盖现有智能体。确认 Edict 能正常接收任务，并且太子、三省、六部可用。

默认看板地址为 http://127.0.0.1:7891 。其他地址或启用 JWT 的环境请复制 .env.example 为 .env.local，设置 EDICT_URL 和可选的 EDICT_TOKEN，重启本项目。令牌仅由本地服务读取，不要加 VITE_ 前缀或提交凭证。

点右上角「演示模式」或设置，选择「连接 Edict」。模式切换不会把演示圣旨发送到真实服务。连接后新旨会提交给 Edict，Edict 在线仅表示看板可访问。请在百官录检查各 Bot 的实际状态。服务断开时禁止下旨，不会转为模拟执行。

在网页版和 Edict 模式中，苏培盛按规则路由。每道旨意经由 src/steward.ts 选部，写入创建请求的 targetDept，分派依据写入 params。Edict 从太子分拣开始记录后台流转，中书拟策、门下审议、尚书派发，实际执行部门由上游决定。苏培盛没有独立的 OpenClaw 模型或账号。

| 看板接口 | 用途 |
| --- | --- |
| GET /api/live-status | 每 3 秒同步任务和流转 |
| GET /api/agents-status | 每 15 秒同步官员状态 |
| POST /api/create-task | 带建议部门提交圣旨 |
| POST /api/task-action | 暂停、恢复、撤回 |
| POST /api/review-action | 准奏、封驳 |

## 验证与维护

- `npm test` 验证路由、演示状态机和输入边界。
- `npm run build` 做类型检查并构建。使用 `npm run preview` 预览构建产物。只托管 dist 时需要自行实现同源 API 代理。
- `src/main.tsx` 中的 seats 按皇帝视角定义桌面和竖屏坐标，坐标锚点在官员脚下。
- [美术素材与生成提示词](docs/art.md)
