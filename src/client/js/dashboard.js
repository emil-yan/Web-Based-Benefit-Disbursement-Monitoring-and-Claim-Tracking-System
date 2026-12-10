const DASHBOARD_API = 'http://localhost:5000/api';

const token = localStorage.getItem('token');
const userRaw = localStorage.getItem('user');

if (!token || !userRaw) {
  window.location.href = 'login.html';
}

const user = JSON.parse(userRaw);

document.getElementById('staff-name').textContent = user.full_name;
document.getElementById('staff-role').textContent = user.role;

const welcomeHeading = document.getElementById('welcome-heading');
if (welcomeHeading) {
  welcomeHeading.textContent = `Welcome, ${user.full_name}`;
}

const currentPage = window.location.pathname.split('/').pop() || 'dashboard.html';

const ROLE_MENUS = {
  SYS_ADMIN: [
    { label: 'Dashboard Overview', href: 'dashboard.html' },
    { label: 'Senior Citizen Masterlist', href: 'seniors.html' },
    { label: 'Benefit Programs & Payouts', href: 'benefits.html' },
    { label: 'Claim Verification & Release', href: 'claims.html' },
    { label: 'Reports & Audit Logs', href: 'reports.html' },
    { label: 'Staff User Management', href: 'users.html' }
  ],
  ASSOC_OFFICER: [
    { label: 'Dashboard Overview', href: 'dashboard.html' },
    { label: 'Senior Citizen Masterlist', href: 'seniors.html' },
    { label: 'Benefit Programs & Payouts', href: 'benefits.html' },
    { label: 'Disbursement Reports', href: 'reports.html' }
  ],
  BRGY_OFFICER: [
    { label: 'Dashboard Overview', href: 'dashboard.html' },
    { label: 'Senior Citizen Masterlist', href: 'seniors.html' },
    { label: 'Benefit Programs & Payouts', href: 'benefits.html' },
    { label: 'Claim Verification & Release', href: 'claims.html' }
  ]
};

const ROLE_DESCRIPTIONS = {
  SYS_ADMIN: 'Full system access: manage staff accounts, benefit cycles, masterlist records, and audit logs.',
  ASSOC_OFFICER: 'Association access: manage senior citizen masterlist, benefit schedules, and payout reports.',
  BRGY_OFFICER: 'Barangay access: encode senior citizen records, view benefit schedules, and verify/release claims.'
};

const navList = document.getElementById('nav-links');
(ROLE_MENUS[user.role] || []).forEach((item) => {
  const isActive = item.href === currentPage;
  const li = document.createElement('li');
  li.innerHTML = `<a href="${item.href}" class="${isActive ? 'active' : ''}">${item.label}</a>`;
  navList.appendChild(li);
});

const roleSummary = document.getElementById('role-summary');
if (roleSummary) {
  roleSummary.textContent = ROLE_DESCRIPTIONS[user.role] || '';
}

document.getElementById('logout-btn').addEventListener('click', () => {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.location.href = 'login.html';
});

async function loadDashboardMetrics() {
  if (!document.getElementById('kpi-seniors')) return; // Only run on dashboard.html

  const headers = { Authorization: `Bearer ${token}` };

  let liveSeniorCount = null;
  try {
    const seniorsRes = await fetch(`${DASHBOARD_API}/seniors`, { headers });
    if (seniorsRes.ok) {
      const seniors = await seniorsRes.json();
      liveSeniorCount = Array.isArray(seniors) ? seniors.length : (seniors.data?.length ?? 0);
    }
  } catch (_) {}

  try {
    const res = await fetch(`${DASHBOARD_API}/benefits/summary`, { headers });
    if (res.ok) {
      const data = await res.json();
      renderKPIs(data, liveSeniorCount);
      return;
    }
  } catch (_) {}

  const fallbackNotice = document.getElementById('fallback-notice');
  if (fallbackNotice) fallbackNotice.style.display = 'block';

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