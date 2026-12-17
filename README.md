# IdeasWork 插件分发（dev）

此仓库由 CI 自动生成并推送，请勿手动修改；改动请提交到源仓库。

当前版本：`2026.1217.181736-dev`

## Codex 插件

```bash
codex plugin marketplace add BlueFoucusAI/ideaswork-plugin --ref dev
codex plugin add ideaswork@ideaswork-dev
```

安装时按提示完成 IdeasWork 的 OAuth 授权。

## 更新

```bash
codex plugin marketplace upgrade
```

稳定版在 `main` 分支，每个版本一个 `v<版本>` tag。

## DeepSeek Harness 插件

在 DeepSeek Harness 的 **Plugins → Add plugin** 中粘贴以下 Git 地址：

```text
git+https://github.com/BlueFoucusAI/ideaswork-plugin.git#dev&path:/dsh/ideaswork-dsh-plugin
```

bundle 位于本分支的 `dsh/ideaswork-dsh-plugin/` 目录；代码与技能都在这个目录内。
安装后在插件页的账户区点击 **Connect IdeasWork**，在浏览器中完成 OAuth 授权。
更新时重新安装同一地址指向的新版本即可。
