const express = require('express');
const path = require('path');
const {
  initDb,
  getTaskById,
  listTasksFlat,
  listTasksTree,
  createTask,
  createTaskWithSubtasks,
  updateTask,
  deleteTask,
} = require('./db');

initDb();

const app = express();
const port = process.env.PORT || 3001;
const openclawToken = process.env.OPENCLAW_TOKEN || '';

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

function formatTask(row) {
  return {
    id: row.id,
    title: row.title,
    type: row.type,
    dueDate: row.due_date,
    status: row.status,
    notes: row.notes,
    parentId: row.parent_id,
    sortOrder: row.sort_order,
    collapsed: Boolean(row.collapsed),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    children: row.children ? row.children.map(formatTask) : undefined,
  };
}

function requireOpenclawToken(req, res, next) {
  if (!openclawToken) {
    return res.status(500).json({ error: 'OPENCLAW_TOKEN is not configured on server' });
  }

  const token = req.header('x-openclaw-token');
  if (!token || token !== openclawToken) {
    return res.status(401).json({ error: 'Invalid x-openclaw-token' });
  }

  next();
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'openclaw-todo' });
});

app.get('/api/tasks', (req, res) => {
  const tree = req.query.tree !== '0';
  const items = tree ? listTasksTree().map(formatTask) : listTasksFlat().map(formatTask);
  res.json({ items, tree });
});

app.post('/api/tasks', (req, res) => {
  try {
    const created = createTask(req.body || {});
    res.status(201).json({ item: formatTask(created) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/tasks/:id/subtasks', (req, res) => {
  const parentId = Number(req.params.id);
  const parent = getTaskById(parentId);
  if (!parent) {
    return res.status(404).json({ error: 'Parent task not found' });
  }

  try {
    const created = createTask({ ...(req.body || {}), parentId });
    res.status(201).json({ item: formatTask(created) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/tasks/:id', (req, res) => {
  const id = Number(req.params.id);
  try {
    const updated = updateTask(id, req.body || {});
    if (!updated) return res.status(404).json({ error: 'Task not found' });
    res.json({ item: formatTask(updated) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/tasks/:id', (req, res) => {
  const id = Number(req.params.id);
  const ok = deleteTask(id);
  if (!ok) return res.status(404).json({ error: 'Task not found' });
  res.status(204).send();
});

app.post('/api/openclaw/tasks', requireOpenclawToken, (req, res) => {
  try {
    const body = req.body || {};
    const payload = {
      title: body.title,
      type: body.type,
      dueDate: body.dueDate,
      status: body.status,
      notes: body.notes,
      parentId: body.parentId ?? null,
      subtasks: Array.isArray(body.subtasks) ? body.subtasks : [],
    };

    const created = payload.subtasks.length > 0 ? createTaskWithSubtasks(payload) : createTask(payload);

    res.status(201).json({ item: formatTask(created) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(port, () => {
  console.log(`openclaw-todo running on :${port}`);
});
