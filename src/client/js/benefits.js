const BENEFITS_API = 'http://localhost:5000/api';

// Enforce RBAC: only SYS_ADMIN and ASSOC_OFFICER can create cycles
if (user && (user.role === 'SYS_ADMIN' || user.role === 'ASSOC_OFFICER')) {
  document.getElementById('create-cycle-card').style.display = 'block';
}

let fallbackCycles = [
  {
    program_id: 1,
    title: 'Q4 Social Pension Assistance',
    description: 'Quarterly cash stipend for indigent senior citizens',
    amount: 1500.0,
    payout_date: '2026-12-15',
    status: 'ACTIVE',
    total_beneficiaries: 142,
    claimed_count: 98
  },
  {
    program_id: 2,
    title: 'Q3 Social Pension Assistance',
    description: 'Completed Q3 barangay senior cash grant',
    amount: 1500.0,
    payout_date: '2026-09-15',
    status: 'COMPLETED',
    total_beneficiaries: 138,
    claimed_count: 138
  }
];

let usingFallback = false;

async function fetchBenefits() {
  try {
    const res = await fetch(`${BENEFITS_API}/benefits`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (res.ok) {
      const programs = await res.json();
      usingFallback = false;
      renderBenefitsTable(programs);
      return;
    }
  } catch (_) {}

  usingFallback = true;
  document.getElementById('fallback-notice').style.display = 'block';
  renderBenefitsTable(fallbackCycles);
}

function renderBenefitsTable(programs) {
  const tbody = document.getElementById('benefits-tbody');
  if (!programs.length) {
    tbody.innerHTML = '<tr><td colspan="6">No benefit cycles created yet.</td></tr>';
    return;
  }

  tbody.innerHTML = programs.map((p) => {
    const statusClass = p.status === 'ACTIVE' ? 'badge-active' : 'badge-completed';
    const claimed = p.claimed_count ?? 0;
    const total = p.total_beneficiaries ?? 0;
    return `
      <tr>
        <td><strong>${p.title}</strong></td>
        <td>${p.description || '-'}</td>
        <td>₱${Number(p.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
        <td>${p.payout_date}</td>
        <td>${claimed} / ${total} claimed</td>
        <td><span class="badge-status ${statusClass}">${p.status}</span></td>
      </tr>
    `;
  }).join('');
}

document.getElementById('benefit-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    title: document.getElementById('title').value.trim(),
    amount: parseFloat(document.getElementById('amount').value),
    payout_date: document.getElementById('payout_date').value,
    description: document.getElementById('description').value.trim()
  };

  const banner = document.getElementById('status-banner');

  if (!usingFallback) {
    try {
      const res = await fetch(`${BENEFITS_API}/benefits`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        banner.textContent = `Benefit cycle "${payload.title}" created and eligible seniors tagged!`;
        banner.style.display = 'block';
        e.target.reset();
        fetchBenefits();
        return;
      }
    } catch (_) {}
  }

  fallbackCycles.unshift({
    program_id: fallbackCycles.length + 1,
    ...payload,
    status: 'ACTIVE',
    total_beneficiaries: 142,
    claimed_count: 0
  });
  banner.textContent = `Preview Mode: Added "${payload.title}" to cycle table.`;
  banner.style.display = 'block';
  e.target.reset();
  renderBenefitsTable(fallbackCycles);
});

fetchBenefits();