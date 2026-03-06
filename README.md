# OpenClaw Todo

一个「OpenClaw 入库 + 前端展示管理」的待办系统：

- OpenClaw 通过 API/脚本把任务写进本地数据库
- 前端页面负责增删改查、父子任务拆分、展开收起

## 功能

- 任务 CRUD（新增 / 编辑 / 删除 / 查询）
- 父子任务（大任务拆分小任务）
- 展开 / 收起子任务
- 字段：名称、类型（待办/提醒）、截止日期（可选）、状态、备注
- SQLite 本地持久化
- OpenClaw 专用写入入口（带 token 校验）

## 技术栈

- Node.js + Express
- SQLite（better-sqlite3）
- 原生 HTML/CSS/JS 前端

## 快速启动

```bash
cd openclaw-todo
npm install
cp .env.example .env   # 可选
npm start
```

默认端口：`3001`

## 环境变量

| 变量名 | 默认值 | 说明 |
|---|---|---|
| `PORT` | `3001` | 服务端口 |
| `DB_PATH` | `./data/tasks.db` | SQLite 文件路径 |
| `OPENCLAW_TOKEN` | 空 | OpenClaw 写入接口鉴权 token（必填） |
| `OPENCLAW_TODO_BASE_URL` | `http://127.0.0.1:3001` | CLI 脚本请求地址 |

## API

### 1) 普通任务接口（前端调用）

- `GET /api/tasks?tree=1` 获取任务树
- `POST /api/tasks` 新建任务
- `POST /api/tasks/:id/subtasks` 新建子任务
- `PUT /api/tasks/:id` 更新任务
- `DELETE /api/tasks/:id` 删除任务（会级联删子任务）

### 2) OpenClaw 写入接口（核心）

- `POST /api/openclaw/tasks`
- Header: `x-openclaw-token: <OPENCLAW_TOKEN>`

请求示例：

```json
{
  "title": "准备项目发布",
  "type": "todo",
  "status": "pending",
  "dueDate": "2026-03-07T10:00:00.000Z",
  "notes": "需要先写发布说明",
  "subtasks": [
    { "title": "写 changelog", "type": "todo" },
    { "title": "提醒测试同学回归", "type": "reminder" }
  ]
}
```

## 给 OpenClaw 的接入方式

你可以让 OpenClaw 在解析到用户任务后，执行本地命令：

```bash
cd /root/.openclaw/workspace/openclaw-todo
OPENCLAW_TOKEN=你的token node scripts/openclaw-add-task.js '{"title":"买服务器域名","type":"todo"}'
```

或 stdin 方式：

```bash
echo '{"title":"主任务","subtasks":[{"title":"子任务A"}]}' | OPENCLAW_TOKEN=你的token node scripts/openclaw-add-task.js
```

## PM2 部署示例

```bash
cd /root/.openclaw/workspace/openclaw-todo
OPENCLAW_TOKEN=换成强密码 pm2 start server.js --name openclaw-todo --env production --time
pm2 save
```

## 状态枚举

- `pending` 未开始
- `in_progress` 进行中
- `done` 已完成
- `cancelled` 已取消

## 类型枚举

- `todo` 待办
- `reminder` 提醒
