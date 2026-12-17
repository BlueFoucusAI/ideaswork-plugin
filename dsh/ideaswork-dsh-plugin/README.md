# IdeasWork for DeepSeek Harness

本目录是 IdeasWork 的 DeepSeek Harness 插件包（DeepSeek Harness ≥ 0.3.0-rc.2）。它只做两件事：

- 向宿主注册一个受 OAuth 保护的 Remote MCP 服务 `ideaswork`（工具名形如 `mcp__ideaswork__browse_skills`）。
- 注册随包的 `ideaswork-runner`、`ideaswork-capability`、`ideaswork-builder` 三个 Skill。

不包含 CLI、npm 包、Runtime Core 或本地平台 MCP 服务。本地步骤只用宿主 Bash、随包 `scripts/bridge.py` /
`scripts/pack_skill.py`、`curl` 和本机 Python 3.10+。

## 安装

1. 解压 `ideaswork-dsh-plugin-2026.1217.165059-dev.zip`。
2. 在 DeepSeek Harness 打开 **Plugins** → **Add plugin**，选择解压出的 `ideaswork-dsh-plugin` 目录；
   或执行 `dsh plugin --profile <profile> add file:/绝对路径/ideaswork-dsh-plugin`。
3. 启用 **IdeasWork**，在它的账户区点击 **Connect IdeasWork**，在运行 DSH 的这台电脑的浏览器中完成授权。
4. 新建会话；工具会以 `mcp__ideaswork__<tool>` 出现，三个 Skill 会在技能目录中可选。

授权由 DSH 的 MCP 管理器保存和刷新；插件不读取 CLI OAuth 登录态。卸载或禁用插件会撤回 MCP 服务与 Skill。

## 卸载

在 **Plugins** 页禁用或移除插件；需要清理已保存授权时先在账户区退出登录。
