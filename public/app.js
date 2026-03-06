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

const modal = document.getElementById('task-modal');
const modalTitle = document.getElementById('modal-title');
const openModalBtn = document.getElementById('open-task-modal-btn');
const closeModalBtn = document.getElementById('close-modal-btn');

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
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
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

function fillParentOptions(items, excludeId = null) {
  const flat = flatten(items).filter((item) => item.id !== excludeId);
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

function openModal() {
  modal.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  setTimeout(() => titleInput.focus(), 0);
}

function closeModal() {
  modal.classList.add('hidden');
  document.body.style.overflow = '';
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
  modalTitle.textContent = '新增任务';
}

function prepareCreate(parentId = null) {
  resetForm();
  if (parentId) parentInput.value = String(parentId);
  openModal();
}

function applyEdit(task, allItems) {
  fillParentOptions(allItems, task.id);
  editingIdInput.value = String(task.id);
  titleInput.value = task.title || '';
  typeInput.value = task.type || 'todo';
  dueDateInput.value = toDatetimeLocal(task.dueDate);
  statusInput.value = task.status || 'pending';
  notesInput.value = task.notes || '';
  parentInput.value = task.parentId ? String(task.parentId) : '';
  saveBtn.textContent = '保存修改';
  modalTitle.textContent = '编辑任务';
  openModal();
}

function formatTask(row) {
  return {
    id: row.id,
    title: row.title,
    type: row.type,
    dueDate: row.dueDate,
    status: row.status,
    notes: row.notes,
    parentId: row.parentId,
    sortOrder: row.sortOrder,
    collapsed: row.collapsed,
    children: Array.isArray(row.children) ? row.children.map(formatTask) : [],
  };
}

function createTaskElement(task, allItems) {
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

  node.querySelector('.edit-btn').addEventListener('click', () => applyEdit(task, allItems));

  node.querySelector('.subtask-btn').addEventListener('click', () => {
    fillParentOptions(allItems);
    prepareCreate(task.id);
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
      childrenWrap.appendChild(createTaskElement(child, allItems));
    }
  }

  return node;
}

async function loadTasks() {
  const { items } = await api('/api/tasks?tree=1', { method: 'GET' });
  const treeData = items.map(formatTask);

  fillParentOptions(treeData);

  listContainer.innerHTML = '';
  if (!treeData.length) {
    listContainer.textContent = '还没有任务，点右下角 + 新增。';
    return;
  }

  for (const task of treeData) {
    listContainer.appendChild(createTaskElement(task, treeData));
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
  closeModal();
  await loadTasks();
});

openModalBtn.addEventListener('click', () => {
  fillParentOptions([]);
  loadTasks().then(() => prepareCreate());
});

cancelBtn.addEventListener('click', () => {
  resetForm();
  closeModal();
});

closeModalBtn.addEventListener('click', () => {
  resetForm();
  closeModal();
});

modal.addEventListener('click', (event) => {
  if (event.target === modal) {
    resetForm();
    closeModal();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !modal.classList.contains('hidden')) {
    resetForm();
    closeModal();
  }
});

refreshBtn.addEventListener('click', loadTasks);

loadTasks().catch((err) => {
  listContainer.textContent = `加载失败：${err.message}`;
});
