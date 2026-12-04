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
    { label: 'Benefit Programs & Payouts', href: '#' },
    { label: 'Claim Verification & Release', href: 'claims.html' },
    { label: 'Reports & Audit Logs', href: '#' },
    { label: 'Staff User Management', href: '#' }
  ],
  ASSOC_OFFICER: [
    { label: 'Dashboard Overview', href: 'dashboard.html' },
    { label: 'Senior Citizen Masterlist', href: 'seniors.html' },
    { label: 'Benefit Programs & Payouts', href: '#' },
    { label: 'Disbursement Reports', href: '#' }
  ],
  BRGY_OFFICER: [
    { label: 'Dashboard Overview', href: 'dashboard.html' },
    { label: 'Senior Citizen Masterlist', href: 'seniors.html' },
    { label: 'Claim Verification & Release', href: 'claims.html' }
  ]
};

const ROLE_DESCRIPTIONS = {
  SYS_ADMIN: 'Full system access: manage staff accounts, benefit cycles, masterlist records, and audit logs.',
  ASSOC_OFFICER: 'Association access: manage senior citizen masterlist, benefit schedules, and payout reports.',
  BRGY_OFFICER: 'Barangay access: encode senior citizen records and verify/release benefit claims.'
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