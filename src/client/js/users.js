const USERS_API = 'http://localhost:5000/api';
const USERS_PREVIEW_KEY = 'sampaloc2_users_preview_v1';

const DEFAULT_SEEDED_USERS = [
  {
    user_id: 1,
    username: 'admin_sampaloc2',
    full_name: 'System Administrator',
    role: 'SYS_ADMIN',
    is_active: true,
    created_at: '2026-12-03T17:49:55.830Z'
  },
  {
    user_id: 2,
    username: 'assoc_officer1',
    full_name: 'Senior Association Officer',
    role: 'ASSOC_OFFICER',
    is_active: true,
    created_at: '2026-12-03T17:49:55.830Z'
  },
  {
    user_id: 3,
    username: 'brgy_officer1',
    full_name: 'Barangay Sampaloc II Officer',
    role: 'BRGY_OFFICER',
    is_active: true,
    created_at: '2026-12-03T17:49:55.830Z'
  }
];

let allStaffUsers = [];
let isPreviewMode = false;

document.addEventListener('DOMContentLoaded', () => {
  const token = localStorage.getItem('token');
  const currentUser = JSON.parse(localStorage.getItem('user') || 'null');

  if (!token || !currentUser) {
    window.location.href = 'login.html';
    return;
  }

  // Strict RBAC guard: Only SYS_ADMIN can view or manage staff users
  if (currentUser.role !== 'SYS_ADMIN') {
    window.location.href = 'dashboard.html';
    return;
  }

  bindUserEvents(token, currentUser);
  loadStaffUsers(token, currentUser);
});

function userAuthHeaders(token) {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`
  };
}

function showUserNotice(msg) {
  const el = document.getElementById('users-notice');
  if (!el) return;
  if (!msg) {
    el.style.display = 'none';
    return;
  }
  el.textContent = msg;
  el.style.display = 'block';
}

function showUserStatus(msg, isError = false) {
  const el = document.getElementById('users-status-banner');
  if (!el) return;
  el.textContent = msg;
  el.style.display = 'block';
  el.style.background = isError ? '#fee2e2' : '#dcfce7';
  el.style.color = isError ? '#991b1b' : '#166534';
  el.style.border = isError ? '1px solid #fecaca' : '1px solid #bbf7d0';
  el.style.padding = '0.75rem 1rem';
  el.style.borderRadius = '6px';
  el.style.marginBottom = '1rem';

  setTimeout(() => {
    el.style.display = 'none';
  }, 4500);
}

function getPreviewUsers() {
  const saved = sessionStorage.getItem(USERS_PREVIEW_KEY);
  if (saved) return JSON.parse(saved);
  sessionStorage.setItem(USERS_PREVIEW_KEY, JSON.stringify(DEFAULT_SEEDED_USERS));
  return [...DEFAULT_SEEDED_USERS];
}

function savePreviewUsers(list) {
  sessionStorage.setItem(USERS_PREVIEW_KEY, JSON.stringify(list));
}

function bindUserEvents(token, currentUser) {
  const form = document.getElementById('create-user-form');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await handleCreateUser(token, currentUser);
  });

  document.getElementById('user-search')?.addEventListener('input', (e) => {
    filterAndRenderUsers(e.target.value, currentUser);
  });

  document.getElementById('refresh-users-btn')?.addEventListener('click', () => {
    loadStaffUsers(token, currentUser);
  });
}

async function loadStaffUsers(token, currentUser) {
  const tbody = document.getElementById('users-tbody');

  try {
    const res = await fetch(`${USERS_API}/users`, {
      headers: userAuthHeaders(token)
    });

    if (res.ok) {
      isPreviewMode = false;
      showUserNotice('');
      const payload = await res.json();
      allStaffUsers = Array.isArray(payload) ? payload : payload.users || payload.data || [];
    } else if (res.status === 404) {
      isPreviewMode = true;
      allStaffUsers = getPreviewUsers();
      showUserNotice(
        'Preview Mode: Displaying seeded staff accounts until /api/users backend route is merged.'
      );
    } else {
      throw new Error(`Server returned ${res.status}`);
    }

    const query = document.getElementById('user-search')?.value || '';
    filterAndRenderUsers(query, currentUser);
  } catch (err) {
    console.error('Error loading staff users:', err);
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="7">Failed to load staff users. Ensure Express server is running on port 5000.</td></tr>`;
    }
  }
}

function filterAndRenderUsers(query, currentUser) {
  const q = query.trim().toLowerCase();
  const filtered = !q
    ? allStaffUsers
    : allStaffUsers.filter(
        (u) =>
          String(u.username || '').toLowerCase().includes(q) ||
          String(u.full_name || '').toLowerCase().includes(q) ||
          String(u.role || '').toLowerCase().includes(q)
      );

  renderUsersTable(filtered, currentUser);
}

function renderUsersTable(users, currentUser) {
  const tbody = document.getElementById('users-tbody');
  if (!tbody) return;

  if (!users.length) {
    tbody.innerHTML = `<tr><td colspan="7">No staff accounts match your search.</td></tr>`;
    return;
  }

  tbody.innerHTML = users
    .map((u) => {
      const id = u.user_id ?? u.id;
      const username = escapeHtml(u.username || '');
      const fullName = escapeHtml(u.full_name || '');
      const role = escapeHtml(u.role || 'BRGY_OFFICER');
      const isActive = u.is_active !== false;
      const isSelf =
        String(u.username || '').toLowerCase() === String(currentUser.username || '').toLowerCase();

      const statusBadge = isActive
        ? `<span class="role-badge" style="background:#dcfce7; color:#166534;">ACTIVE</span>`
        : `<span class="role-badge" style="background:#fee2e2; color:#991b1b;">INACTIVE</span>`;

      const createdStr = u.created_at
        ? new Date(u.created_at).toLocaleDateString('en-PH')
        : '—';

      const actionHtml = isSelf
        ? `<span style="font-size:0.82rem; color:#64748b;">Current Session</span>`
        : `<button
            type="button"
            class="btn-secondary"
            style="padding:0.35rem 0.75rem; font-size:0.82rem;"
            onclick="toggleUserStatus(${Number(id)}, ${isActive})"
          >
            ${isActive ? 'Deactivate' : 'Activate'}
          </button>`;

      return `
        <tr>
          <td>${escapeHtml(id)}</td>
          <td><strong>${username}</strong></td>
          <td>${fullName}</td>
          <td><span class="role-badge">${role}</span></td>
          <td>${statusBadge}</td>
          <td>${createdStr}</td>
          <td>${actionHtml}</td>
        </tr>
      `;
    })
    .join('');
}

async function handleCreateUser(token, currentUser) {
  const full_name = document.getElementById('new-full-name').value.trim();
  const username = document.getElementById('new-username').value.trim();
  const role = document.getElementById('new-role').value;
  const password = document.getElementById('new-password').value;

  if (!full_name || !username || !password) return;

  if (isPreviewMode) {
    const existing = getPreviewUsers();
    if (existing.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
      showUserStatus(`Username "${username}" already exists.`, true);
      return;
    }
    const nextId = existing.reduce((max, u) => Math.max(max, Number(u.user_id || 0)), 0) + 1;
    existing.push({
      user_id: nextId,
      username,
      full_name,
      role,
      is_active: true,
      created_at: new Date().toISOString()
    });
    savePreviewUsers(existing);
    allStaffUsers = existing;
    document.getElementById('create-user-form').reset();
    filterAndRenderUsers(document.getElementById('user-search')?.value || '', currentUser);
    showUserStatus(`Preview Mode: Created staff account "${username}" (${role}).`);
    return;
  }

  try {
    const res = await fetch(`${USERS_API}/users`, {
      method: 'POST',
      headers: userAuthHeaders(token),
      body: JSON.stringify({ full_name, username, role, password })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showUserStatus(data.message || data.error || 'Failed to create staff account.', true);
      return;
    }

    document.getElementById('create-user-form').reset();
    showUserStatus(`Staff account "${username}" created successfully.`);
    await loadStaffUsers(token, currentUser);
  } catch (err) {
    console.error('Create user error:', err);
    showUserStatus('Network error while creating staff account.', true);
  }
}

window.toggleUserStatus = async function (userId, currentlyActive) {
  const token = localStorage.getItem('token');
  const currentUser = JSON.parse(localStorage.getItem('user') || 'null');
  const nextStatus = !currentlyActive;

  if (isPreviewMode) {
    const list = getPreviewUsers().map((u) =>
      Number(u.user_id) === Number(userId) ? { ...u, is_active: nextStatus } : u
    );
    savePreviewUsers(list);
    allStaffUsers = list;
    filterAndRenderUsers(document.getElementById('user-search')?.value || '', currentUser);
    showUserStatus(`Preview Mode: Account status updated to ${nextStatus ? 'ACTIVE' : 'INACTIVE'}.`);
    return;
  }

  try {
    const res = await fetch(`${USERS_API}/users/${userId}/status`, {
      method: 'PATCH',
      headers: userAuthHeaders(token),
      body: JSON.stringify({ is_active: nextStatus })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showUserStatus(data.message || data.error || 'Unable to update staff status.', true);
      return;
    }

    showUserStatus(`Account status updated to ${nextStatus ? 'ACTIVE' : 'INACTIVE'}.`);
    await loadStaffUsers(token, currentUser);
  } catch (err) {
    console.error('Toggle user status error:', err);
    showUserStatus('Network error while updating account status.', true);
  }
};

function escapeHtml(val) {
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}