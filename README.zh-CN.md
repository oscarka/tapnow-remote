# pocketagents-plugin-tapnow（TapNow Studio）

**[PocketAgents](https://github.com/oscarka/pocketagents) 官方创作与媒体插件（TapNow Studio）** —— 同样兼容 **Antigravity、Claude Code、OpenAI Codex**，与 PocketAgents 主仓库零耦合，让你在**手机端**或**任意电脑（macOS / Windows / Linux）**全自动操控 TapNow 创作图片与视频。

> **插件分类**：🎨 创作与媒体 · **插件 ID**：`tapnow` · **手机显示名**：`TapNow Studio`  
> [English](./README.md)

---

## 它解决了什么痛点？

1. **全自动传本地 MP4 + 设定图**：TapNow 官方通用 MCP 目前只开放了 `upload_image`（传图片），尚不支持传本地 MP4 参考视频。本插件在官方 MCP 旁组装了 Google 官方 `chrome-devtools-mcp` 的跨平台启动器，自动把白模/参考视频传进你的 TapNow 素材库并无缝回接官方 MCP。
2. **彻底安全隔离，不再碰你的日常浏览器**：默认使用独立浏览器配置目录（`~/.tapnow-remote/chrome-profile`），里面**只登录 TapNow 一个网站**——完全看不到你日常 Chrome 里的 Gmail、密码和标签页，也不需要在新电脑上手动折腾 `chrome://inspect/#remote-debugging`。
3. **跨电脑零硬编码**：自动探测 macOS / Windows / Linux 下的 `node`、`npx`、Chrome 路径，并严格按用户授权的**素材目录白名单**开放文件读取权限（拒绝 `/` 和 `~`）。
4. **严格计费护栏**：内置完整制片 SOP Skill（`skills/tapnow-studio/SKILL.md`），每次收费视频生成前强制调用 TapNow 官方 `estimate_generation_cost` 报精确 Tapies 点数，经你同意后才扣费提交。
5. **原生 PocketAgents 手机创作台**：在手机端直接解锁实时余额/核价对比、模型/清晰度/画幅/时长/音效选型、素材库勾选、手机直传图片与 MP4 入库，以及多台电脑一键同步。

---

## 整体架构

```mermaid
flowchart TD
    Mobile["手机 / 任意电脑浏览器 (PocketAgents)"] -->|"发送语音或文字指令"| Hub["PocketAgents Hub (本地或云端)"]
    Hub -.->|"可选: 外部插件协议 v1.1"| Panel["TapNow 手机快捷面板 (panel-server.mjs)"]
    Hub -->|"下发指令到任意在线电脑"| Host["任意已装本插件的电脑 (Mac / Win / Linux)"]

    subgraph Plugin ["官方插件: pocketagents-plugin-tapnow"]
        AI["AI 引擎 (Antigravity / Claude Code / Codex)"]
        Skill["制片 SOP (skills/tapnow-studio/SKILL.md)"]
        TapMCP["TapNow 官方远程 MCP (OAuth 2.0)"]
        Launcher["跨平台隔离 Chrome 启动器 (browser-mcp-launcher.mjs)"]
        AllowDir["用户显式授权的素材目录白名单"]
    end

    Host --> AI
    AI --> Skill
    AI --> TapMCP
    AI --> Launcher
    Launcher -->|"只读白名单目录"| AllowDir
    TapMCP --> TapCloud["TapNow 云端画布与素材库"]
    Launcher -->|"独立 Cookie 仅登 TapNow"| TapCloud
```

---

## 权限与安全说明

| 权限项 | 范围 | 说明 |
| :--- | :--- | :--- |
| TapNow OAuth 2.0 | `mcp.tools.read` / `mcp.tools.invoke` | 每台电脑各自登录授权，Token 仅保存在本机，绝不进入仓库 |
| 独立浏览器 Profile | `~/.tapnow-remote/chrome-profile`（`0700`） | 仅登录 TapNow，与日常 Chrome 彻底隔离，空闲 10 分钟自动回收进程 |
| 本地目录白名单 | 仅你指定的项目目录（拒绝 `/` 与 `~`） | 仅在自动上传本地 MP4 时读取白名单目录内文件 |
| 系统敏感权限 | **无** | 不需要辅助功能、录屏权限或系统钥匙串访问 |

---

## 一键安装（手机端直接安装，或任何新电脑 2 分钟跑通）

### 方式 0（推荐）：直接在 PocketAgents 手机端一键安装

1. 打开手机端 **PocketAgents → 设置 → 扩展插件 → ➕ 从 GitHub 安装**；
2. 填入仓库地址：`https://github.com/oscarka/pocketagents-plugin-tapnow`，点击 **「安全预检」**；
3. 核对提交哈希与组件清单并确认后，PocketAgents 会**自动同步完成两层安装**：
   - **手机端**：立刻解锁 **🎬 TapNow 创作工作台**（余额与预估 Tapies 实时对比、模型/清晰度/画幅/时长/音效点选、参考图勾选、手机直传图片与 MP4 素材入库、成片快捷操作）；
   - **电脑端**：自动安装伴生 TapNow 制片技能、官方远程 MCP，以及**本地 MP4 隔离 Chrome 上传小组件**（电脑端已登录过一次 TapNow 即可直接使用，无需再敲命令）。
4. 同步到其他电脑：在 **设置 → 扩展插件** 的 `TapNow Studio` 卡片内，直接点击未安装电脑旁的 **⚡ 一键同步** 即可。
5. 后续升级：直接点 **「↻ 检查更新」**，发现新提交后一键安全预检升级，手机界面与电脑组件同步更新。

### 方式 1：命令行一键初始化向导（macOS / Windows / Linux 通用）

```bash
npx github:oscarka/pocketagents-plugin-tapnow setup
```

安装向导会自动完成：
1. 选择站点：`global`（`tapnow.ai` 国际站）或 `cn`（`tapnow.media` 国内站）；
2. 设置允许自动上传本地 MP4 的项目目录白名单；
3. 创建独立隔离 Chrome 目录，并自动弹出一张干净窗口让你**一次性登录 TapNow**；
4. 可选一键安装到 Antigravity 插件目录（`--install-antigravity`）。

### 方式 2：各 AI 工具原生插件直装

* **Antigravity**：
  ```bash
  git clone --depth 1 https://github.com/oscarka/pocketagents-plugin-tapnow ~/.gemini/config/plugins/tapnow
  node ~/.gemini/config/plugins/tapnow/scripts/cli.mjs setup
  ```
  安装后在 Antigravity **Plugins → Installed → TapNow Studio** 完成一次 OAuth 登录即可。

* **Claude Code**：
  ```text
  /plugin marketplace add oscarka/pocketagents-plugin-tapnow
  /plugin install pocketagents-plugin-tapnow@pocketagents-plugin-tapnow
  ```
  运行 `/mcp` 对 `tapnow-api` 完成一次 OAuth 授权，并运行一次 `npx github:oscarka/pocketagents-plugin-tapnow setup`。

* **OpenAI Codex**：
  在 `/plugins` 中添加 `oscarka/pocketagents-plugin-tapnow`，并运行一次 `npx github:oscarka/pocketagents-plugin-tapnow setup`。

---

## 可选：接入 PocketAgents 手机端快捷面板

无需改动 PocketAgents 主项目任何代码：

1. 启动面板服务（默认仅监听本机 `127.0.0.1:8791`）：
   ```bash
   npx github:oscarka/pocketagents-plugin-tapnow panel --port 8791
   # 如需访问密钥保护：
   npx github:oscarka/pocketagents-plugin-tapnow panel --port 8791 --token "your-secret-token"
   ```
2. 打开 PocketAgents → **设置 → 扩展插件 → 外部 HTTP 扩展服务 → ➕ 新增插件**：
   * 插件地址填：`http://127.0.0.1:8791`
   * 按需填写工作区白名单（如 `blender`）
   * 点击「测试连通性」并启用开关即可。

---

## 常用 CLI 命令

```bash
pocketagents-plugin-tapnow setup                 # 交互式初始化（支持 --yes --region global --dir /path）
pocketagents-plugin-tapnow login                 # 打开独立隔离 Chrome 登录一次 TapNow
pocketagents-plugin-tapnow allow-dir /path/to    # 新增允许上传 MP4 的本地目录
pocketagents-plugin-tapnow remove-dir /path/to   # 移除白名单目录
pocketagents-plugin-tapnow status                # 查看当前配置与路径
pocketagents-plugin-tapnow doctor                # 环境、Chrome、目录与 TapNow 连通性自检
pocketagents-plugin-tapnow panel                 # 启动可选 PocketAgents v1.1 快捷面板服务
```

*（旧命令别名 `tapnow-remote` 依然保留向后兼容。）*

---

## 开发与测试

```bash
npm test                                  # 运行全套单元测试与 PocketAgents 面板集成测试
agy plugin validate --strict .            # 严格校验 Antigravity 插件清单与组件
```

## License

MIT
