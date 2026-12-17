# Windows 原生环境（PowerShell）

IdeasWork Runner 的本地步骤在原生 Windows 上用 PowerShell 执行，不需要 WSL、Git Bash 或 POSIX shell。
只需要 `curl.exe` 和 Python 3.10+。纯 MCP 能力（Catalog、Context、`blue_*` API、表单）与操作系统无关。

## 约定

- Windows PowerShell 5.1 的 `curl` 是 `Invoke-WebRequest` 的别名；本文件一律写 `curl.exe`。
- `$python` 指本机 Python 3.10+ 的真实 `python.exe`。先用 `python --version` 或 `py -3 --version`
  确认，跳过 Microsoft Store 的占位程序；用 `py -3` 时把 `$python` 换成它实际启动的 `python.exe` 路径。
  `bridge.py` 的脚本子进程默认使用启动它的同一个解释器；需要另一个解释器时传 `--python-executable`。
- `$lease` 是 runtime lease 本身，**只经 stdin** 传给 `curl.exe` 或 `bridge.py`：
  `"Authorization: Bearer $lease" | curl.exe ... -H '@-'` / `$lease | & $python ... --runtime-lease-stdin`。
  不要把 lease 写进 curl/python 的命令行参数、环境变量或文件。
- PowerShell 里外部命令返回非零不会中断脚本；每次 `curl.exe` / Python 调用后检查 `$LASTEXITCODE`。
- JSON 参数先写 **UTF-8 无 BOM** 文件，再用 `@文件` 传给 `bridge.py`。不要用
  `Set-Content -Encoding utf8`（Windows PowerShell 5.1 会写 BOM，Python 的 JSON 解析会失败）：

  ```powershell
  $utf8 = [System.Text.UTF8Encoding]::new($false)
  [IO.File]::WriteAllText($argsFile, '["--flag","value"]', $utf8)
  ```

- 下文的 `<cwd>` 是当前工作目录。路径含空格时，整个参数用双引号包住。

## 物化 checkout

主 Skill 和 `linked[]` 每一项都执行一遍。`$workspace` 固定为
`<cwd>\.avp_run\<主Skill名>\workspace`，下载中转文件放 `<cwd>\.avp_run\<主Skill名>\_dl`。

```powershell
$dl = "<cwd>\.avp_run\<主Skill名>\_dl"
$workspace = "<cwd>\.avp_run\<主Skill名>\workspace"
$zip = Join-Path $dl "<skill_name>.zip"
$checkoutUrl = "<runtime_endpoint 把 /call 换成 /checkouts/<checkout_id>>"

New-Item -ItemType Directory -Force -Path $dl | Out-Null
"Authorization: Bearer $lease" | curl.exe -fsS --max-filesize 52428800 -H '@-' -o $zip $checkoutUrl
if ($LASTEXITCODE -ne 0) { throw "checkout download failed (curl exit $LASTEXITCODE)" }

$hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $zip).Hash.ToLowerInvariant()
$size = (Get-Item -LiteralPath $zip).Length
if ($size -ne <size_bytes> -or $hash -ne "<sha256>") {
  Remove-Item -LiteralPath $zip -Force
  throw "checkout validation failed"
}

$dest = Join-Path $workspace ".claude\skills\<skill_name>"
& $python -m zipfile -e $zip $dest
if ($LASTEXITCODE -ne 0) { throw "checkout extraction failed" }
if (-not (Test-Path -LiteralPath (Join-Path $dest "SKILL.md"))) { throw "SKILL.md missing" }
$files = @(Get-ChildItem -LiteralPath $dest -Recurse -File -Force)
if ($files.Count -gt 2000 -or ($files | Measure-Object -Property Length -Sum).Sum -gt 200MB) {
  throw "checkout too large"
}
Remove-Item -LiteralPath (Join-Path $dest "api.json"), (Join-Path $dest "__skill_meta.json") `
  -Force -ErrorAction SilentlyContinue
```

任一项校验失败就按正文要求删掉该 zip、不解压、不重试；解压后的检查失败则删掉本次解压目录。
与正文相同，`linked[]` 的每一项都写入同一个 `$workspace\.claude\skills\<子技能名>`；
全部成功后再删除 `$dl`：
`Remove-Item -LiteralPath $dl -Recurse -Force -ErrorAction SilentlyContinue`。

## 运行 Python 脚本

```powershell
$argsFile = Join-Path $workspace "bridge-args.json"
$utf8 = [System.Text.UTF8Encoding]::new($false)
[IO.File]::WriteAllText($argsFile, '["--flag","value"]', $utf8)

$lease | & $python "<runner_skill_dir>\scripts\bridge.py" `
  --runtime-endpoint "<runtime_endpoint>" --runtime-lease-stdin `
  --workspace $workspace `
  --script ".claude/skills/<skill_name>/tools/x.py" `
  --args-json "@$argsFile"
```

- 没有参数时可省略 `--args-json`（默认 `[]`）。
- `--python-path-json` 同样写 JSON 数组文件后传 `"@<文件>"`；相对路径以 `--workspace` 为基准。
- 输出仍是 `bridge.py` 的单个 JSON；退出码要读 `$LASTEXITCODE`：0 成功、1 脚本失败、6 结果未知、7 lease 需处理、2 参数或解释器问题。
- 子进程的解释器、凭据隔离和超时回收与 Unix 相同；Windows 下超时/结束后用 Job Object 回收脚本进程树。
  如果 Job Object 创建或加入失败（例如受限的嵌套 Job），则退回为只结束直接子进程。

## 本地素材上传（直接 curl）

`curl.exe` 的 `-F` 参数会解析 JSON 里的双引号；PowerShell 5.1 对内嵌引号的转义又和 Bash 不同。
把 `body` JSON 写成 UTF-8 无 BOM 文件，再用 curl 的 `body=<文件` 从文件读取字段值，避免内联 JSON：

```powershell
$bodyFile = Join-Path $workspace "material-body.json"
$utf8 = [System.Text.UTF8Encoding]::new($false)
[IO.File]::WriteAllText($bodyFile, '{"tag":"curl-upload"}', $utf8)
$filePath = "<workspace>\outputs\frame.bin"

"Authorization: Bearer $lease" | curl.exe -fsS -X POST -H '@-' --max-time 900 `
  -F "body=<$bodyFile" `
  -F "file=@$filePath" `
  "<material_upload_endpoint>"
if ($LASTEXITCODE -ne 0) { throw "material upload failed (curl exit $LASTEXITCODE)" }
```

`body` 是不含 `file` 的 JSON 对象（至多 64 KiB），`file` 恰好一个、非空、至多 500 MiB。
上传前确认路径是普通文件、不是软链。超时或结果未知不自动重传，先核对素材库。

## Skill push（Builder）

打包仍用随 Builder 包的脚本；`python3` 换成 `$python`。上传时 `body` 同样用文件、`-F` 只传文件路径：

```powershell
$bodyFile = Join-Path (Get-Location) "push-body.json"
$utf8 = [System.Text.UTF8Encoding]::new($false)
[IO.File]::WriteAllText($bodyFile, '{"name":"<skill-name>"}', $utf8)

& $python "<builder_skill_dir>\scripts\pack_skill.py" "<草稿目录>" "<草稿目录外的路径>\skill.zip"
if ($LASTEXITCODE -ne 0) { throw "pack failed" }

"Authorization: Bearer $lease" | curl.exe -sS -X POST -H '@-' --max-time 600 `
  -w '\nHTTP_STATUS:%{http_code}\n' `
  -F "body=<$bodyFile" `
  -F "file=@<zip 路径>;type=application/zip" `
  "<skill_push_endpoint>"
if ($LASTEXITCODE -ne 0) { throw "push curl failed (exit $LASTEXITCODE)" }
```

**不要加 `-f`**：需要保留响应体来读 `error.code` 和 `HTTP_STATUS`。curl 退出码的含义和结果判读
与 `sub_skill_05_generate` 的表格完全一致（0 成功或看 HTTP 状态，7 表示未发出，28/52/55/56 等表示结果未知）。

## 等待

异步查询之间在 Windows 用 `Start-Sleep -Seconds <秒>`（PowerShell）代替 Unix 的 `sleep <秒>`；
次数上限、不重新提交创建、到上限如实汇报的规则不变。

## `sandbox_bash`

`sandbox_bash` 在 Windows 由宿主的 PowerShell 执行，不存在 `sh`。原 Skill 的脚本如果明确依赖 Bash
语法或命令而 PowerShell 没有等价写法，就如实说明这一步在当前宿主不能执行；不要改写原 Skill，也不要用
WSL、Git Bash 或 `cmd /c` 冒充成功。

## 不要做

- 不要用 PowerShell 的 `curl` 别名、WSL、`sh`、Git Bash 或 `cmd /c` 拼长参数。
- 不要把 lease 放进命令行参数、环境变量、JSON 文件或进程参数；它只走 stdin。
- 不要用 `python3 - <<'PY'` 之类的 heredoc；用 Python 脚本或 `python -c`。
- 不要用 `Set-Content -Encoding utf8` 写传给 `bridge.py` 的 JSON 文件（Windows PowerShell 5.1 会带 BOM）。
