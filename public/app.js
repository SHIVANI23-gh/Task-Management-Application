// =============================================
//  TaskFlow — Frontend Application Logic
// =============================================

const API_URL = '/api';
let token = localStorage.getItem('token');
let currentUser = JSON.parse(localStorage.getItem('user') || 'null');
let tasks = [];
let currentFilter = 'all';
let ws = null;

// ===================== INIT =====================
document.addEventListener('DOMContentLoaded', () => {
  if (token && currentUser) {
    showApp();
    loadTasks();
    connectWebSocket();
  }
});

// ===================== AUTH TAB SWITCHING =====================
function switchAuthTab(tab) {
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const tabLogin = document.getElementById('tab-login');
  const tabRegister = document.getElementById('tab-register');
  const authError = document.getElementById('auth-error');

  authError.style.display = 'none';

  if (tab === 'login') {
    loginForm.style.display = 'block';
    registerForm.style.display = 'none';
    tabLogin.classList.add('active');
    tabRegister.classList.remove('active');
  } else {
    loginForm.style.display = 'none';
    registerForm.style.display = 'block';
    tabLogin.classList.remove('active');
    tabRegister.classList.add('active');
  }
}

// ===================== REGISTER =====================
async function handleRegister(e) {
  e.preventDefault();
  const username = document.getElementById('reg-username').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-password').value;
  const btn = document.getElementById('register-btn');

  btn.innerHTML = '<span class="spinner"></span> Creating...';
  btn.disabled = true;

  try {
    const res = await fetch(`${API_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password })
    });

    const data = await res.json();

    if (!res.ok) {
      showAuthError(data.message);
      return;
    }

    // Save token and user info
    token = data.token;
    currentUser = data.user;
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(currentUser));

    showToast('Account created successfully! Welcome! 🎉', 'success');
    showApp();
    loadTasks();
    connectWebSocket();
  } catch (error) {
    showAuthError('Connection error. Please try again.');
  } finally {
    btn.innerHTML = 'Create Account';
    btn.disabled = false;
  }
}

// ===================== LOGIN =====================
async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const btn = document.getElementById('login-btn');

  btn.innerHTML = '<span class="spinner"></span> Logging in...';
  btn.disabled = true;

  try {
    const res = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    const data = await res.json();

    if (!res.ok) {
      showAuthError(data.message);
      return;
    }

    token = data.token;
    currentUser = data.user;
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(currentUser));

    showToast('Welcome back! 👋', 'success');
    showApp();
    loadTasks();
    connectWebSocket();
  } catch (error) {
    showAuthError('Connection error. Please try again.');
  } finally {
    btn.innerHTML = 'Login';
    btn.disabled = false;
  }
}

// ===================== LOGOUT =====================
function handleLogout() {
  token = null;
  currentUser = null;
  tasks = [];
  localStorage.removeItem('token');
  localStorage.removeItem('user');

  if (ws) {
    ws.close();
    ws = null;
  }

  document.getElementById('auth-section').style.display = 'flex';
  document.getElementById('app-section').style.display = 'none';

  // Clear forms
  document.getElementById('login-form').reset();
  document.getElementById('register-form').reset();
  switchAuthTab('login');
}

// ===================== SHOW APP =====================
function showApp() {
  document.getElementById('auth-section').style.display = 'none';
  document.getElementById('app-section').style.display = 'block';

  // Set user info in navbar
  document.getElementById('nav-username').textContent = currentUser.username;
  document.getElementById('nav-avatar').textContent = currentUser.username.charAt(0).toUpperCase();
}

// ===================== AUTH ERROR =====================
function showAuthError(message) {
  const el = document.getElementById('auth-error');
  el.textContent = message;
  el.style.display = 'block';
}

// ===================== LOAD TASKS =====================
async function loadTasks() {
  try {
    const res = await fetch(`${API_URL}/tasks`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });

    if (res.status === 401) {
      handleLogout();
      return;
    }

    tasks = await res.json();
    renderTasks();
    updateStats();
  } catch (error) {
    showToast('Failed to load tasks', 'error');
  }
}

// ===================== RENDER TASKS =====================
function renderTasks() {
  const grid = document.getElementById('tasks-grid');
  let filteredTasks = tasks;

  if (currentFilter !== 'all') {
    filteredTasks = tasks.filter(t => t.status === currentFilter);
  }

  if (filteredTasks.length === 0) {
    grid.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📝</div>
        <h4>${currentFilter === 'all' ? 'No tasks yet' : `No ${currentFilter} tasks`}</h4>
        <p>${currentFilter === 'all' ? 'Click "Add Task" to create your first task!' : 'Tasks with this status will appear here.'}</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = filteredTasks.map(task => `
    <div class="task-card priority-${task.priority}" id="task-${task.id}">
      <div class="task-header">
        <div class="task-title">${escapeHtml(task.title)}</div>
        <div class="task-actions">
          <button class="task-action-btn" onclick="openEditModal('${task.id}')" title="Edit">✏️</button>
          <button class="task-action-btn delete" onclick="deleteTask('${task.id}')" title="Delete">🗑️</button>
        </div>
      </div>
      ${task.description ? `<div class="task-description">${escapeHtml(task.description)}</div>` : ''}
      <div class="task-meta">
        <span class="task-badge badge-${task.status}">${formatStatus(task.status)}</span>
        <span class="badge-priority ${task.priority}">${task.priority}</span>
        ${task.dueDate ? `<span class="task-due">📅 ${formatDate(task.dueDate)}</span>` : ''}
      </div>
    </div>
  `).join('');
}

// ===================== UPDATE STATS =====================
function updateStats() {
  document.getElementById('stat-total').textContent = tasks.length;
  document.getElementById('stat-pending').textContent = tasks.filter(t => t.status === 'pending').length;
  document.getElementById('stat-progress').textContent = tasks.filter(t => t.status === 'in-progress').length;
  document.getElementById('stat-completed').textContent = tasks.filter(t => t.status === 'completed').length;
}

// ===================== FILTER TASKS =====================
function filterTasks(filter) {
  currentFilter = filter;

  // Update active button
  document.querySelectorAll('.filter-btn').forEach(btn => btn.classList.remove('active'));
  event.target.classList.add('active');

  renderTasks();
}

// ===================== MODAL =====================
function openModal() {
  document.getElementById('task-modal').classList.add('active');
  document.getElementById('modal-title').textContent = 'Add New Task';
  document.getElementById('modal-submit-btn').textContent = 'Add Task';
  document.getElementById('task-form').reset();
  document.getElementById('task-id').value = '';
  document.getElementById('task-priority').value = 'medium';
}

function openEditModal(taskId) {
  const task = tasks.find(t => t.id === taskId);
  if (!task) return;

  document.getElementById('task-modal').classList.add('active');
  document.getElementById('modal-title').textContent = 'Edit Task';
  document.getElementById('modal-submit-btn').textContent = 'Save Changes';

  document.getElementById('task-id').value = task.id;
  document.getElementById('task-title').value = task.title;
  document.getElementById('task-description').value = task.description || '';
  document.getElementById('task-status').value = task.status;
  document.getElementById('task-priority').value = task.priority;
  document.getElementById('task-due').value = task.dueDate || '';
}

function closeModal() {
  document.getElementById('task-modal').classList.remove('active');
}

// Close modal on overlay click
document.addEventListener('click', (e) => {
  if (e.target.id === 'task-modal') {
    closeModal();
  }
});

// Close modal on Escape key
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModal();
});

// ===================== TASK SUBMIT (CREATE/UPDATE) =====================
async function handleTaskSubmit(e) {
  e.preventDefault();

  const taskId = document.getElementById('task-id').value;
  const taskData = {
    title: document.getElementById('task-title').value.trim(),
    description: document.getElementById('task-description').value.trim(),
    status: document.getElementById('task-status').value,
    priority: document.getElementById('task-priority').value,
    dueDate: document.getElementById('task-due').value || null
  };

  const isEdit = !!taskId;
  const url = isEdit ? `${API_URL}/tasks/${taskId}` : `${API_URL}/tasks`;
  const method = isEdit ? 'PUT' : 'POST';

  try {
    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify(taskData)
    });

    if (!res.ok) {
      const err = await res.json();
      showToast(err.message || 'Something went wrong', 'error');
      return;
    }

    const savedTask = await res.json();

    if (isEdit) {
      const idx = tasks.findIndex(t => t.id === taskId);
      if (idx !== -1) tasks[idx] = savedTask;
      showToast('Task updated successfully! ✅', 'success');
    } else {
      tasks.unshift(savedTask);
      showToast('Task created successfully! 🎉', 'success');
    }

    renderTasks();
    updateStats();
    closeModal();
  } catch (error) {
    showToast('Network error. Please try again.', 'error');
  }
}

// ===================== DELETE TASK =====================
async function deleteTask(taskId) {
  if (!confirm('Are you sure you want to delete this task?')) return;

  try {
    const res = await fetch(`${API_URL}/tasks/${taskId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${token}` }
    });

    if (!res.ok) {
      showToast('Failed to delete task', 'error');
      return;
    }

    tasks = tasks.filter(t => t.id !== taskId);
    renderTasks();
    updateStats();
    showToast('Task deleted! 🗑️', 'info');
  } catch (error) {
    showToast('Network error. Please try again.', 'error');
  }
}

// ===================== WEBSOCKET =====================
function connectWebSocket() {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(`${protocol}//${window.location.host}`);

  ws.onopen = () => {
    console.log('🔌 WebSocket connected');
    document.getElementById('ws-status').classList.add('connected');
    document.getElementById('ws-status').classList.remove('disconnected');

    // Authenticate on WebSocket
    ws.send(JSON.stringify({ type: 'AUTH', userId: currentUser.id }));
  };

  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      console.log('📡 WebSocket message:', data);

      switch (data.type) {
        case 'TASK_CREATED':
          if (!tasks.find(t => t.id === data.task.id)) {
            tasks.unshift(data.task);
            renderTasks();
            updateStats();
          }
          break;

        case 'TASK_UPDATED':
          const idx = tasks.findIndex(t => t.id === data.task.id);
          if (idx !== -1) {
            tasks[idx] = data.task;
            renderTasks();
            updateStats();
          }
          break;

        case 'TASK_DELETED':
          tasks = tasks.filter(t => t.id !== data.taskId);
          renderTasks();
          updateStats();
          break;
      }
    } catch (e) {
      console.error('WebSocket parse error:', e);
    }
  };

  ws.onclose = () => {
    console.log('❌ WebSocket disconnected');
    document.getElementById('ws-status').classList.remove('connected');
    document.getElementById('ws-status').classList.add('disconnected');

    // Reconnect after 3 seconds
    if (token) {
      setTimeout(connectWebSocket, 3000);
    }
  };

  ws.onerror = (error) => {
    console.error('WebSocket error:', error);
  };
}

// ===================== TOAST NOTIFICATIONS =====================
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;

  const icons = { success: '✅', error: '❌', info: 'ℹ️' };
  toast.innerHTML = `<span>${icons[type] || ''}</span> ${message}`;

  container.appendChild(toast);

  // Auto-remove after 3 seconds
  setTimeout(() => {
    toast.style.animation = 'toastOut 0.3s ease forwards';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// ===================== HELPERS =====================
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function formatStatus(status) {
  const map = {
    'pending': 'Pending',
    'in-progress': 'In Progress',
    'completed': 'Completed'
  };
  return map[status] || status;
}

function formatDate(dateStr) {
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
