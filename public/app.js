const stateText = {
  pending: '未开始',
  in_progress: '进行中',
  done: '已完成',
  cancelled: '已取消',
};

const typeText = {
  todo: '待办',
  reminder: '提醒',
};

const form = document.getElementById('task-form');
const editingIdInput = document.getElementById('editing-id');
const titleInput = document.getElementById('title');
const typeInput = document.getElementById('type');
const dueDateInput = document.getElementById('dueDate');
const statusInput = document.getElementById('status');
const notesInput = document.getElementById('notes');
const parentInput = document.getElementById('parentId');
const cancelBtn = document.getElementById('cancel-btn');
const saveBtn = document.getElementById('save-btn');
const refreshBtn = document.getElementById('refresh-btn');
const listContainer = document.getElementById('task-list');
const tpl = document.getElementById('task-template');

let treeData = [];

function flatten(items, depth = 0, out = []) {
  for (const item of items) {
    out.push({ ...item, depth });
    if (item.children?.length) flatten(item.children, depth + 1, out);
  }
  return out;
}

function toIsoOrNull(value) {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function toDatetimeLocal(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  const year = d.getFullYear();
  const month = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  const hour = pad(d.getHours());
  const min = pad(d.getMinutes());
  return `${year}-${month}-${day}T${hour}:${min}`;
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'content-type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

function fillParentOptions(items) {
  const flat = flatten(items);
  const current = parentInput.value;

  parentInput.innerHTML = '<option value="">无（主任务）</option>';
  for (const item of flat) {
    const option = document.createElement('option');
    option.value = String(item.id);
    option.textContent = `${'— '.repeat(item.depth)}${item.title}`;
    parentInput.appendChild(option);
  }

  parentInput.value = current;
}

function resetForm() {
  editingIdInput.value = '';
  titleInput.value = '';
  typeInput.value = 'todo';
  dueDateInput.value = '';
  statusInput.value = 'pending';
  notesInput.value = '';
  parentInput.value = '';
  saveBtn.textContent = '新增任务';
  cancelBtn.hidden = true;
}

function applyEdit(task) {
  editingIdInput.value = String(task.id);
  titleInput.value = task.title || '';
  typeInput.value = task.type || 'todo';
  dueDateInput.value = toDatetimeLocal(task.dueDate);
  statusInput.value = task.status || 'pending';
  notesInput.value = task.notes || '';
  parentInput.value = task.parentId ? String(task.parentId) : '';
  saveBtn.textContent = '保存修改';
  cancelBtn.hidden = false;
  titleInput.focus();
}

function createTaskElement(task) {
  const node = tpl.content.firstElementChild.cloneNode(true);
  const hasChildren = Array.isArray(task.children) && task.children.length > 0;

  const toggleBtn = node.querySelector('.toggle');
  toggleBtn.textContent = hasChildren ? (task.collapsed ? '＋' : '－') : '·';
  toggleBtn.disabled = !hasChildren;

  node.querySelector('.task-title').textContent = task.title;
  node.querySelector('.task-meta').textContent = [
    `类型：${typeText[task.type] || task.type}`,
    `状态：${stateText[task.status] || task.status}`,
    task.dueDate ? `截止：${new Date(task.dueDate).toLocaleString()}` : '截止：无',
  ].join(' ｜ ');
  node.querySelector('.task-notes').textContent = task.notes || '（无备注）';

  node.querySelector('.edit-btn').addEventListener('click', () => applyEdit(task));
  node.querySelector('.subtask-btn').addEventListener('click', () => {
    resetForm();
    parentInput.value = String(task.id);
    titleInput.focus();
  });

  node.querySelector('.delete-btn').addEventListener('click', async () => {
    if (!window.confirm(`确认删除「${task.title}」？子任务会一起删除。`)) return;
    await api(`/api/tasks/${task.id}`, { method: 'DELETE' });
    await loadTasks();
  });

  toggleBtn.addEventListener('click', async () => {
    if (!hasChildren) return;
    await api(`/api/tasks/${task.id}`, {
      method: 'PUT',
      body: JSON.stringify({ ...task, collapsed: !task.collapsed }),
    });
    await loadTasks();
  });

  const childrenWrap = node.querySelector('.children');
  if (hasChildren && !task.collapsed) {
    for (const child of task.children) {
      childrenWrap.appendChild(createTaskElement(child));
    }
  }

  return node;
}

async function loadTasks() {
  const { items } = await api('/api/tasks?tree=1', { method: 'GET' });
  treeData = items;
  fillParentOptions(treeData);

  listContainer.innerHTML = '';
  if (!items.length) {
    listContainer.textContent = '还没有任务，先加一条。';
    return;
  }

  for (const task of items) {
    listContainer.appendChild(createTaskElement(task));
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();

  const payload = {
    title: titleInput.value.trim(),
    type: typeInput.value,
    dueDate: toIsoOrNull(dueDateInput.value),
    status: statusInput.value,
    notes: notesInput.value.trim() || null,
    parentId: parentInput.value ? Number(parentInput.value) : null,
  };

  if (!payload.title) {
    alert('名称不能为空');
    return;
  }

  const editingId = editingIdInput.value;
  if (editingId) {
    await api(`/api/tasks/${editingId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  } else {
    await api('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  resetForm();
  await loadTasks();
});

cancelBtn.addEventListener('click', resetForm);
refreshBtn.addEventListener('click', loadTasks);

loadTasks().catch((err) => {
  listContainer.textContent = `加载失败：${err.message}`;
});
