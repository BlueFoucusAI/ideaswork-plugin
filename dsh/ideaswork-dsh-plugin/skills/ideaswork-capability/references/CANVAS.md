# 画布（Canvas）：先让画布可见，再边看边用

用户说“画布 / canvas / 在画布上…… / 画布节点、连线、快照”时，用平台画布 API 操作，
并先让用户看到画布。下文 `canvas_query({...})` 等是
`blue_exec_api(api_code="canvas_query", body={...})` 的简写；实际调用仍按本 Skill 的「调用能力」
先查 `blue_query_api_docs`，再用 `blue_exec_api`。

## 打开画布

画布网页地址：

```text
<站点根地址>/canvas?id=<canvas_flow_id>&projectId=<project_id>
```

- 站点根地址按当前 IdeasWork 渠道：正式 `https://www.blueaivideo.com`，预发
  `https://pre.blueaivideo.com`，开发 `https://blueai-video-dev.bluemediagroup.cn`；本地或其他环境
  用用户当前正在使用的 IdeasWork Web 地址。不能确认时问用户，不要用一个环境的链接打开另一个环境的画布。
- **优先用宿主提供的右侧面板、内置浏览器或浏览器标签打开并保持可见**。先看当前可用的宿主能力/工具说明；
  有就按它的说明调用，没有就跳过，不要编造工具名。
- 没有这类宿主能力时，在回复里给出**可直接点击的 Markdown 链接**。不要只返回画布 ID；
  只给 ID 不算让用户看到画布。
  也不要在没有实际打开时声称“已弹出/已打开”。
- 打开后继续调用画布 API，让用户边看边操作；同一张画布不必每步重复打开。不要在网页上模拟点击或截图
  来代替 API 写操作。

## 找到或创建画布

- 用户给了 `canvas_flow_id`：`canvas_query` 传 `scope="detail"`、`canvas_flow_id`。默认只返回节点骨架；
  需要某些节点的完整 media、参数时传 `node_keys` 或 `detail=true`。
- 用户只说画布名称或“我的画布”：`canvas_query` 传 `scope="flows"` 和当前 active Context 的
  `project_id`，可加 `keyword`。多个候选时把名称/ID 给用户确认，不要猜。
- 当前会话还没有画布、用户要新建：`canvas_create`，传当前项目的 `project_id` 和可选的 `name`；
  按用户意图与场景选 `initial_sync`（或 `syncMode`）：
  - 批量出图 / 需汇总会话历史或后续任务 → 默认 `all` 或 `from_current`（`latest`）；
  - **单张微调 / 「只改一张图」/ 定向修图**等场景 → 默认 `manual`（`none`，不自动同步），不要擅自开启自动同步；
  并在回复中明确告知用户选用了哪种同步模式。
  一个会话最多一张画布且按会话幂等；`created=false` 表示复用了已有画布，继续用它，不要再建。
  **画布只允许关联当前会话；不要自造 `avp_session_id`，让服务端绑定当前 Context 会话。**
- 拼链接只用 API 返回或你传入的真实 `canvas_flow_id`、`project_id`；不要编造 ID，不要为找画布切换工作区。

## 操作

- 节点、连线、改名、导入素材、绑定或同步会话等批量修改：`canvas_edit`，传 `canvas_flow_id` 和 `ops`。
  一次把互相独立的操作合并进一个 `ops` 数组；节点与连线用 API 返回的 `node_key` / `edge_key`，不要猜。
  需要防止覆盖并发修改时可带 `expected_revision`。
- 生成与节点内操作：`canvas_node_execute`，传 `canvas_flow_id`、`node_key`、`action`。可用的 `action`
  以 `canvas_query` 返回的 `available_actions` 和 API 文档为准。`generate`、`video_upscale` 等异步动作
  按响应里的 `wait_result_hint` 查 `task_status_query`；**提交成功不等于生成完成**，终态后再用
  `canvas_query` 看产物。
- 写之前先 `canvas_query(scope="detail")` 看节点、`revision`、`status`、`human_editing_active`。
  - **批量新增前先建快照**：单次请求新增 ≥ 2 个节点（如 `import_materials` ≥ 2 个素材，或 `node_create` ≥ 2 个节点）前，必须先调用 `canvas_snapshot(action="create")` 创建 1 个快照（同一轮用户指令只建 1 个快照）。
  - **推入素材先判重并确认**：往画布推入/导入素材前，先比对画布现有节点是否已有相同 `material_id`。若发现重复，**先在对话里向用户确认**，不得擅自跳过或直接重复导入：
    - 全部重复：提供「取消」或「仍然创建」；
    - 部分重复：额外提供「只建不重复的」（默认推荐）；
    - 用户选择「仍然创建」后才写入，且新节点名称加「 副本」（如「原名称 副本」）。
  `canvas_edit` 不抢前台用户编辑权；用户正在活跃编辑或有并发写入（例如返回 409）时，先说明冲突、
  重新读取最新状态，再基于最新 `revision` 操作，不要覆盖用户刚做的改动。
- `canvas_snapshot` 的 `restore` 会全量替换恢复，`canvas_delete` 会软删整张画布：先让用户明确确认，
  不擅自做。服务端因用户活跃编辑而拦截时，不要不告知就传 `force=true`。用户要版本/回滚时，
  先查 `canvas_query(scope="snapshots")`，不要猜快照 ID。
- 只读信息用 `canvas_query`；参数、限制和错误以文档/服务端为准。返回未开放或无权限时如实说明，不要绕过。

## 汇报

说清楚画布名/ID、实际用了哪些 API、创建或修改了什么，以及哪些任务还在异步进行。给出可点击的画布链接
（或说明已在哪个宿主面板打开）；不要把“请求已提交”说成“已完成”。
