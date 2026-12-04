const API_BASE = 'http://localhost:5000/api';
const SENIORS_PAGE = 'seniors.html'; // Update if Kyle used a different filename

const token = localStorage.getItem('token');
const userRaw = localStorage.getItem('user');

if (!token || !userRaw) {
  window.location.href = 'login.html';
}

const user = JSON.parse(userRaw);

document.getElementById('staff-name').textContent = user.full_name;
document.getElementById('staff-role').textContent = user.role;
document.getElementById('welcome-heading').textContent = `Welcome, ${user.full_name}`;

const ROLE_MENUS = {
  SYS_ADMIN: [
    { label: 'Dashboard Overview', href: 'dashboard.html', active: true },
    { label: 'Senior Citizen Masterlist', href: SENIORS_PAGE },
    { label: 'Benefit Programs & Payouts', href: 'benefits.html' },
    { label: 'Claim Verification & Release', href: '#' },
    { label: 'Reports & Audit Logs', href: '#' },
    { label: 'Staff User Management', href: '#' }
  ],
  ASSOC_OFFICER: [
    { label: 'Dashboard Overview', href: 'dashboard.html', active: true },
    { label: 'Senior Citizen Masterlist', href: SENIORS_PAGE },
    { label: 'Benefit Programs & Payouts', href: 'benefits.html' },
    { label: 'Disbursement Reports', href: '#' }
  ],
  BRGY_OFFICER: [
    { label: 'Dashboard Overview', href: 'dashboard.html', active: true },
    { label: 'Senior Citizen Masterlist', href: SENIORS_PAGE },
    { label: 'Benefit Programs & Payouts', href: 'benefits.html' },
    { label: 'Claim Verification & Release', href: '#' }
  ]
};

const ROLE_DESCRIPTIONS = {
  SYS_ADMIN: 'Full system access: manage staff accounts, benefit cycles, masterlist records, and audit logs.',
  ASSOC_OFFICER: 'Association access: manage senior citizen masterlist, benefit schedules, and payout reports.',
  BRGY_OFFICER: 'Barangay access: encode senior citizen records, view benefit schedules, and verify/release claims.'
};

const navList = document.getElementById('nav-links');
(ROLE_MENUS[user.role] || []).forEach((item) => {
  const li = document.createElement('li');
  li.innerHTML = `<a href="${item.href}" class="${item.active ? 'active' : ''}">${item.label}</a>`;
  navList.appendChild(li);
});

document.getElementById('role-summary').textContent = ROLE_DESCRIPTIONS[user.role] || '';

document.getElementById('logout-btn').addEventListener('click', () => {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.location.href = 'login.html';
});

async function loadDashboardMetrics() {
  const headers = { Authorization: `Bearer ${token}` };

  // 1. Live senior count from existing Week 5 endpoint
  let liveSeniorCount = null;
  try {
    const seniorsRes = await fetch(`${API_BASE}/seniors`, { headers });
    if (seniorsRes.ok) {
      const seniors = await seniorsRes.json();
      liveSeniorCount = Array.isArray(seniors) ? seniors.length : (seniors.data?.length ?? 0);
    }
  } catch (_) {}

  // 2. Week 6 benefit summary endpoint with graceful fallback
  try {
    const res = await fetch(`${API_BASE}/benefits/summary`, { headers });
    if (res.ok) {
      const data = await res.json();
      renderKPIs(data, liveSeniorCount);
      return;
    }
  } catch (_) {}

  // Fallback metrics until eduardo_branch Week 6 PR merges
  document.getElementById('fallback-notice').style.display = 'block';
  const total = liveSeniorCount !== null ? liveSeniorCount : 142;
  const claimed = Math.round(total * 0.68);
  renderKPIs({
    total_seniors: total,
    active_program: {
      title: 'Q4 Social Pension Assistance',
      amount: 1500,
      payout_date: '2026-12-15'
    },
    claimed_count: claimed,
    unclaimed_count: Math.max(0, total - claimed)
  }, liveSeniorCount);
}

function renderKPIs(data, liveSeniorCount) {
  const totalSeniors = liveSeniorCount !== null ? liveSeniorCount : (data.total_seniors ?? 0);
  const claimed = data.claimed_count ?? 0;
  const unclaimed = data.unclaimed_count ?? 0;
  const cycleTotal = claimed + unclaimed;
  const pct = cycleTotal > 0 ? Math.round((claimed / cycleTotal) * 100) : 0;

  document.getElementById('kpi-seniors').textContent = totalSeniors;
  document.getElementById('kpi-program').textContent = data.active_program?.title || 'No Active Cycle';
  document.getElementById('kpi-program-sub').textContent = data.active_program
    ? `₱${Number(data.active_program.amount).toLocaleString()} • Payout: ${data.active_program.payout_date}`
    : 'Create a cycle in Benefit Programs';
  document.getElementById('kpi-claimed').textContent = claimed;
  document.getElementById('kpi-claimed-pct').textContent = `${pct}% disbursed`;
  document.getElementById('kpi-unclaimed').textContent = unclaimed;

  document.getElementById('progress-label').textContent = `${pct}% (${claimed}/${cycleTotal})`;
  document.getElementById('progress-fill').style.width = `${pct}%`;
}

loadDashboardMetrics();