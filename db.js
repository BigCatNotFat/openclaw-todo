const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = process.env.DB_PATH || path.join(dataDir, 'tasks.db');
const db = new Database(dbPath);

db.pragma('foreign_keys = ON');

function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('todo', 'reminder')) DEFAULT 'todo',
      due_date TEXT,
      status TEXT NOT NULL CHECK(status IN ('pending', 'in_progress', 'done', 'cancelled')) DEFAULT 'pending',
      notes TEXT,
      parent_id INTEGER REFERENCES tasks(id) ON DELETE CASCADE,
      sort_order INTEGER NOT NULL DEFAULT 0,
      collapsed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_parent_id ON tasks(parent_id);
    CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(due_date);
    CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
  `);
}

function now() {
  return new Date().toISOString();
}

function normalizeTaskInput(payload = {}) {
  const type = payload.type === 'reminder' ? 'reminder' : 'todo';
  const allowedStatus = new Set(['pending', 'in_progress', 'done', 'cancelled']);
  const status = allowedStatus.has(payload.status) ? payload.status : 'pending';

  return {
    title: String(payload.title || '').trim(),
    type,
    dueDate: payload.dueDate || null,
    status,
    notes: payload.notes ? String(payload.notes) : null,
    parentId: payload.parentId ?? null,
    sortOrder: Number.isFinite(payload.sortOrder) ? payload.sortOrder : 0,
    collapsed: payload.collapsed ? 1 : 0,
  };
}

function createTask(payload) {
  const task = normalizeTaskInput(payload);
  if (!task.title) {
    throw new Error('title is required');
  }

  const stmt = db.prepare(`
    INSERT INTO tasks (title, type, due_date, status, notes, parent_id, sort_order, collapsed, created_at, updated_at)
    VALUES (@title, @type, @dueDate, @status, @notes, @parentId, @sortOrder, @collapsed, @createdAt, @updatedAt)
  `);

  const current = now();
  const result = stmt.run({
    ...task,
    createdAt: current,
    updatedAt: current,
  });

  return getTaskById(result.lastInsertRowid);
}

function getTaskById(id) {
  return db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
}

function listTasksFlat() {
  return db.prepare(`
    SELECT * FROM tasks
    ORDER BY COALESCE(parent_id, id), parent_id IS NOT NULL, sort_order ASC, id ASC
  `).all();
}

function toTree(items) {
  const map = new Map();
  const roots = [];

  for (const row of items) {
    map.set(row.id, { ...row, children: [] });
  }

  for (const row of items) {
    const node = map.get(row.id);
    if (row.parent_id && map.has(row.parent_id)) {
      map.get(row.parent_id).children.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

function listTasksTree() {
  return toTree(listTasksFlat());
}

function updateTask(id, payload) {
  const existing = getTaskById(id);
  if (!existing) return null;

  const normalized = normalizeTaskInput({ ...existing, ...payload });
  if (!normalized.title) {
    throw new Error('title is required');
  }

  db.prepare(`
    UPDATE tasks
    SET title = @title,
        type = @type,
        due_date = @dueDate,
        status = @status,
        notes = @notes,
        parent_id = @parentId,
        sort_order = @sortOrder,
        collapsed = @collapsed,
        updated_at = @updatedAt
    WHERE id = @id
  `).run({
    id,
    ...normalized,
    updatedAt: now(),
  });

  return getTaskById(id);
}

function deleteTask(id) {
  const stmt = db.prepare('DELETE FROM tasks WHERE id = ?');
  const result = stmt.run(id);
  return result.changes > 0;
}

const createTaskWithSubtasks = db.transaction((payload) => {
  const { subtasks = [], ...parentPayload } = payload;
  const parent = createTask(parentPayload);

  const createdSubtasks = subtasks.map((subtask, idx) =>
    createTask({
      ...subtask,
      parentId: parent.id,
      sortOrder: Number.isFinite(subtask.sortOrder) ? subtask.sortOrder : idx,
    })
  );

  return {
    ...parent,
    children: createdSubtasks,
  };
});

module.exports = {
  db,
  initDb,
  getTaskById,
  listTasksFlat,
  listTasksTree,
  createTask,
  createTaskWithSubtasks,
  updateTask,
  deleteTask,
};
