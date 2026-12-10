const REPORTS_API = 'http://localhost:5000/api';

let disbursementRows = [];
let allAuditRows = [];
let filteredAuditRows = [];
let currentTab = 'disbursements';

document.addEventListener('DOMContentLoaded', () => {
  const token = localStorage.getItem('token');
  const user = JSON.parse(localStorage.getItem('user') || 'null');

  if (!token || !user) {
    window.location.href = 'login.html';
    return;
  }

  if (user.role === 'BRGY_OFFICER') {
    window.location.href = 'dashboard.html';
    return;
  }

  if (user.role === 'ASSOC_OFFICER') {
    const auditBtn = document.getElementById('audit-tab-btn');
    const heading = document.getElementById('reports-heading');
    if (auditBtn) auditBtn.style.display = 'none';
    if (heading) heading.textContent = 'Disbursement Reports';
  }

  setupTabs(user.role);
  setupActions(token);
  populateBenefitFilter(token);
  fetchDisbursements(token);

  if (user.role === 'SYS_ADMIN') {
    populateSeniorDropdown(token);
    fetchAuditLogs(token);
  }
});

function getAuthHeaders(token) {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`
  };
}

function setupTabs(role) {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      if (target === 'audit' && role !== 'SYS_ADMIN') return;

      currentTab = target;
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');

      document.getElementById('tab-disbursements').style.display =
        target === 'disbursements' ? 'block' : 'none';
      document.getElementById('tab-audit').style.display =
        target === 'audit' ? 'block' : 'none';
    });
  });
}

function setupActions(token) {
  document.getElementById('apply-filters-btn')?.addEventListener('click', () => {
    fetchDisbursements(token);
  });

  document.getElementById('reset-filters-btn')?.addEventListener('click', () => {
    document.getElementById('filter-benefit').value = '';
    document.getElementById('filter-stage').value = '';
    document.getElementById('filter-search').value = '';
    fetchDisbursements(token);
  });

  document.getElementById('refresh-audit-btn')?.addEventListener('click', () => {
    fetchAuditLogs(token);
  });

  document.getElementById('audit-category')?.addEventListener('change', applyAuditFilters);
  document.getElementById('audit-search')?.addEventListener('input', applyAuditFilters);

  document.getElementById('sms-dispatch-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await handleSendSms(token);
  });

  document.getElementById('export-csv-btn')?.addEventListener('click', exportCsv);

  document.getElementById('print-report-btn')?.addEventListener('click', () => {
    const ts = document.getElementById('print-timestamp');
    if (ts) ts.textContent = `Printed on: ${new Date().toLocaleString('en-PH')}`;
    window.print();
  });
}

async function populateBenefitFilter(token) {
  const select = document.getElementById('filter-benefit');
  if (!select) return;

  try {
    let res = await fetch(`${REPORTS_API}/benefits`, { headers: getAuthHeaders(token) });
    if (!res.ok) {
      res = await fetch(`${REPORTS_API}/claims/benefits`, { headers: getAuthHeaders(token) });
    }
    if (!res.ok) return;

    const payload = await res.json();
    const items = Array.isArray(payload) ? payload : payload.benefits || payload.data || [];

    items.forEach((b) => {
      const opt = document.createElement('option');
      opt.value = b.benefit_id || b.id || b.title || b.program_name || b.name;
      opt.textContent = b.title || b.program_name || b.name || `Benefit #${opt.value}`;
      select.appendChild(opt);
    });
  } catch (err) {
    console.warn('Benefit filter lookup skipped:', err);
  }
}

async function populateSeniorDropdown(token) {
  const select = document.getElementById('sms-senior-select');
  if (!select) return;

  try {
    const res = await fetch(`${REPORTS_API}/seniors`, { headers: getAuthHeaders(token) });
    if (!res.ok) return;

    const payload = await res.json();
    const seniors = Array.isArray(payload) ? payload : payload.seniors || payload.data || [];

    seniors.forEach((s) => {
      const opt = document.createElement('option');
      opt.value = s.senior_id;
      const phoneLabel = s.contact_number ? s.contact_number : 'No Contact #';
      opt.textContent = `${s.osca_id} — ${s.first_name} ${s.last_name} (${phoneLabel})`;
      select.appendChild(opt);
    });
  } catch (err) {
    console.warn('Senior dropdown load skipped:', err);
  }
}

async function fetchDisbursements(token) {
  const tbody = document.getElementById('disbursement-tbody');
  const benefitVal = document.getElementById('filter-benefit')?.value || '';
  const stageVal = document.getElementById('filter-stage')?.value || '';
  const searchVal = document.getElementById('filter-search')?.value.trim() || '';

  const params = new URLSearchParams();
  if (stageVal) params.set('stage', stageVal);
  if (searchVal) params.set('search', searchVal);

  try {
    const res = await fetch(`${REPORTS_API}/claims?${params.toString()}`, {
      headers: getAuthHeaders(token)
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const json = await res.json();
    let rows = Array.isArray(json) ? json : json.claims || json.data || [];

    if (benefitVal) {
      rows = rows.filter(
        (r) =>
          String(r.benefit_id || '') === String(benefitVal) ||
          String(r.benefit_name || r.program_name || r.title || '')
            .toLowerCase()
            .includes(String(benefitVal).toLowerCase())
      );
    }

    disbursementRows = rows;
    updateSummaryCards(rows);
    renderDisbursementRows(rows);
  } catch (err) {
    console.error('Disbursement report error:', err);
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="7">Error loading disbursement data. Verify Express server is running on port 5000.</td></tr>`;
    }
  }
}

function updateSummaryCards(rows) {
  let released = 0;
  let pending = 0;
  let totalPeso = 0;

  rows.forEach((r) => {
    const stage = String(r.stage || r.status || '').toUpperCase();
    const amt = Number(r.amount || r.benefit_amount || 0);
    if (stage === 'RELEASED') {
      released += 1;
      totalPeso += amt;
    } else {
      pending += 1;
    }
  });

  document.getElementById('rep-total-records').textContent = rows.length.toLocaleString();
  document.getElementById('rep-released-count').textContent = released.toLocaleString();
  document.getElementById('rep-pending-count').textContent = pending.toLocaleString();
  document.getElementById('rep-total-amount').textContent = `₱${totalPeso.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
  document.getElementById('disbursement-count').textContent = `${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}`;
}

function renderDisbursementRows(rows) {
  const tbody = document.getElementById('disbursement-tbody');
  if (!tbody) return;

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="7">No disbursement records match your filter criteria.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows
    .map((r) => {
      const oscaId = escapeHtml(r.osca_id || '—');
      const seniorName = escapeHtml(
        r.senior_name || r.full_name || `${r.first_name || ''} ${r.last_name || ''}`.trim() || 'Unknown'
      );
      const program = escapeHtml(r.benefit_name || r.program_name || r.title || 'Benefit Program');
      const year = escapeHtml(r.milestone_year || r.year || '2026');
      const amount = Number(r.amount || r.benefit_amount || 0).toLocaleString('en-PH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      });
      const stage = String(r.stage || r.status || 'IDENTIFIED').toUpperCase();
      const badgeStyle =
        stage === 'RELEASED'
          ? 'background:#dcfce7; color:#166534;'
          : 'background:#dbeafe; color:#1e40af;';
      const rawDate = r.released_at || r.release_date || r.expiry_date || r.updated_at;
      const dateLabel = rawDate
        ? `${stage === 'RELEASED' ? 'Released: ' : ''}${new Date(rawDate).toLocaleDateString('en-PH')}`
        : '—';

      return `
        <tr>
          <td><strong>${oscaId}</strong></td>
          <td>${seniorName}</td>
          <td>${program}</td>
          <td>${year}</td>
          <td>₱${amount}</td>
          <td><span class="role-badge" style="${badgeStyle}">${escapeHtml(stage)}</span></td>
          <td>${dateLabel}</td>
        </tr>
      `;
    })
    .join('');
}

async function fetchAuditLogs(token) {
  const tbody = document.getElementById('audit-tbody');

  try {
    const res = await fetch(`${REPORTS_API}/sms/audit-logs`, {
      headers: getAuthHeaders(token)
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = await res.json();
    allAuditRows = Array.isArray(payload) ? payload : payload.logs || payload.data || [];
    applyAuditFilters();
  } catch (err) {
    console.error('Audit logs error:', err);
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="5">Unable to load audit logs. Verify Express server is running on port 5000.</td></tr>`;
    }
  }
}

function applyAuditFilters() {
  const category = document.getElementById('audit-category')?.value || '';
  const q = (document.getElementById('audit-search')?.value || '').trim().toLowerCase();

  filteredAuditRows = allAuditRows.filter((l) => {
    const action = String(l.action_type || '').toUpperCase();
    const matchesCat = !category || action.includes(category);
    const haystack = [
      l.action_type,
      l.details,
      l.osca_id,
      l.first_name,
      l.last_name,
      l.actor_name,
      l.actor_role
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return matchesCat && (!q || haystack.includes(q));
  });

  renderAuditRows(filteredAuditRows);
}

function renderAuditRows(logs) {
  const tbody = document.getElementById('audit-tbody');
  if (!tbody) return;

  document.getElementById('audit-count').textContent = `${logs.length} ${logs.length === 1 ? 'log' : 'logs'}`;

  if (!logs.length) {
    tbody.innerHTML = `<tr><td colspan="5">No audit or SMS notification logs match the selected filter.</td></tr>`;
    return;
  }

  tbody.innerHTML = logs
    .map((l) => {
      const ts = l.created_at ? new Date(l.created_at).toLocaleString('en-PH') : '—';
      const action = String(l.action_type || 'LOG_EVENT').toUpperCase();

      const actorPart = l.actor_name ? `${l.actor_name} (${l.actor_role || 'Staff'})` : 'System';
      const seniorPart = l.osca_id
        ? ` → ${l.osca_id} (${`${l.first_name || ''} ${l.last_name || ''}`.trim()})`
        : '';
      const actorDisplay = escapeHtml(`${actorPart}${seniorPart}`);

      const details = escapeHtml(l.details || '—');

      let statusText = 'LOGGED';
      let badgeStyle = 'background:#dbeafe; color:#1e40af;';
      if (action === 'SMS_SKIPPED' || action.includes('FAIL') || action.includes('BLOCK')) {
        statusText = action === 'SMS_SKIPPED' ? 'SKIPPED' : 'WARNING';
        badgeStyle = 'background:#fee2e2; color:#991b1b;';
      } else if (action === 'SMS_SENT' || action.includes('RELEASED')) {
        statusText = action === 'SMS_SENT' ? 'SENT' : 'COMPLETED';
        badgeStyle = 'background:#dcfce7; color:#166534;';
      }

      return `
        <tr>
          <td>${ts}</td>
          <td><strong>${escapeHtml(action)}</strong></td>
          <td>${actorDisplay}</td>
          <td>${details}</td>
          <td><span class="role-badge" style="${badgeStyle}">${statusText}</span></td>
        </tr>
      `;
    })
    .join('');
}

async function handleSendSms(token) {
  const seniorId = document.getElementById('sms-senior-select')?.value;
  const alertCategory = document.getElementById('sms-category-select')?.value || 'MILESTONE_ALERT';
  const message = document.getElementById('sms-message-input')?.value.trim();
  const feedback = document.getElementById('sms-send-feedback');

  if (!seniorId || !message) return;

  try {
    const res = await fetch(`${REPORTS_API}/sms/send`, {
      method: 'POST',
      headers: getAuthHeaders(token),
      body: JSON.stringify({
        senior_id: Number(seniorId),
        message,
        alert_category: alertCategory
      })
    });

    const data = await res.json().catch(() => ({}));
    if (feedback) {
      feedback.style.display = 'block';
      if (res.ok) {
        feedback.style.color = '#166534';
        feedback.textContent = `${data.message || 'SMS processed.'} (${data.result?.status || 'Logged to sms_and_audit_logs'})`;
      } else {
        feedback.style.color = '#991b1b';
        feedback.textContent = data.error || 'Failed to dispatch SMS alert.';
      }
    }

    await fetchAuditLogs(token);
  } catch (err) {
    console.error('Send SMS error:', err);
    if (feedback) {
      feedback.style.display = 'block';
      feedback.style.color = '#991b1b';
      feedback.textContent = 'Network error while dispatching SMS alert.';
    }
  }
}

function exportCsv() {
  const isAudit = currentTab === 'audit';
  const dataset = isAudit ? filteredAuditRows : disbursementRows;

  if (!dataset.length) {
    alert('No records available to export.');
    return;
  }

  const headers = isAudit
    ? ['Timestamp', 'Action / Event', 'Actor', 'Target OSCA ID', 'Senior Name', 'Details']
    : ['OSCA ID', 'Senior Citizen', 'Benefit Program', 'Year', 'Amount (PHP)', 'Stage', 'Release Date'];

  const rows = isAudit
    ? dataset.map((l) => [
        l.created_at || '',
        l.action_type || '',
        l.actor_name || 'System',
        l.osca_id || '',
        `${l.first_name || ''} ${l.last_name || ''}`.trim(),
        l.details || ''
      ])
    : dataset.map((r) => [
        r.osca_id || '',
        r.senior_name || r.full_name || `${r.first_name || ''} ${r.last_name || ''}`.trim(),
        r.benefit_name || r.program_name || r.title || '',
        r.milestone_year || r.year || '2026',
        Number(r.amount || r.benefit_amount || 0).toFixed(2),
        r.stage || r.status || '',
        r.released_at || r.release_date || ''
      ]);

  const csvString = [headers, ...rows]
    .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n');

  const blob = new Blob(['\uFEFF' + csvString], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10);
  link.href = URL.createObjectURL(blob);
  link.download = isAudit
    ? `sampaloc2_audit_sms_logs_${today}.csv`
    : `sampaloc2_disbursement_report_${today}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(link.href);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}