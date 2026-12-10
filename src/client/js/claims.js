const API_BASE = "http://localhost:5000/api";

const verifyForm = document.getElementById("verify-form");
const verifyQueryInput = document.getElementById("verify-query");
const verifyAlert = document.getElementById("verify-alert");
const seniorProfileBox = document.getElementById("senior-profile-box");
const releaseForm = document.getElementById("release-form");
const benefitSelect = document.getElementById("benefit-select");
const milestoneYearInput = document.getElementById("milestone-year");
const claimsTbody = document.getElementById("claims-tbody");
const claimsListAlert = document.getElementById("claims-list-alert");
const claimsSearchInput = document.getElementById("claims-search");
const filterStatusSelect = document.getElementById("filter-status");
const claimsRefreshBtn = document.getElementById("claims-refresh");

milestoneYearInput.value = new Date().getFullYear();

function getToken() {
  return localStorage.getItem("token");
}

function showAlert(el, message, type = "success") {
  el.textContent = message;
  el.className = `alert alert-${type}`;
  el.classList.remove("hidden");
}

function hideAlert(el) {
  el.classList.add("hidden");
}

function formatCurrency(amount) {
  return `₱${Number(amount || 0).toLocaleString("en-PH", { minimumFractionDigits: 2 })}`;
}

async function loadBenefits() {
  const token = getToken();
  if (!token) return;

  try {
    const res = await fetch(`${API_BASE}/claims/benefits`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const benefits = await res.json();
    if (!res.ok) return;

    benefitSelect.innerHTML =
      '<option value="">-- Select Benefit Program --</option>' +
      benefits
        .map(
          (b) =>
            `<option value="${b.benefit_id}" data-age="${b.milestone_age || ""}">${b.benefit_name} (${formatCurrency(b.amount)})</option>`
        )
        .join("");
  } catch (err) {
    benefitSelect.innerHTML = '<option value="">Failed to load benefits</option>';
  }
}

verifyForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideAlert(verifyAlert);

  const token = getToken();
  if (!token) {
    window.location.href = "login.html";
    return;
  }

  const q = verifyQueryInput.value.trim();
  if (!q) return;

  try {
    const res = await fetch(`${API_BASE}/claims/verify?query=${encodeURIComponent(q)}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await res.json();

    if (!res.ok) {
      seniorProfileBox.classList.add("hidden");
      releaseForm.classList.add("hidden");
      const msg = data.details ? `${data.error}: ${data.details}` : (data.error || "Senior citizen not found.");
      showAlert(verifyAlert, msg, "error");
      return;
    }

    const { senior, claims } = data;
    const fullName = [senior.first_name, senior.middle_name, senior.last_name].filter(Boolean).join(" ");

    document.getElementById("prof-name").textContent = fullName;
    document.getElementById("prof-osca").textContent = senior.osca_id || `#${senior.senior_id}`;
    document.getElementById("prof-purok").textContent = senior.purok_zone || "N/A";
    document.getElementById("prof-bday").textContent = senior.birthdate || "N/A";
    document.getElementById("prof-age").textContent = senior.age !== null ? senior.age : "N/A";
    document.getElementById("prof-contact").textContent = senior.contact_number || "N/A";

    const statusBadge = document.getElementById("prof-status");
    statusBadge.textContent = senior.status;
    statusBadge.className = senior.status === "ACTIVE" ? "badge badge-released" : "badge badge-inactive";

    const historyEl = document.getElementById("prof-history");
    if (claims.length === 0) {
      historyEl.innerHTML = "<em>No prior benefit claims recorded for this senior.</em>";
    } else {
      historyEl.innerHTML =
        "<strong>Existing Claims:</strong><br>" +
        claims
          .map((c) => `&bull; ${c.benefit_name} (${c.milestone_year}): <strong>${c.status}</strong>`)
          .join("<br>");
    }

    seniorProfileBox.classList.remove("hidden");

    if (senior.status !== "ACTIVE") {
      releaseForm.classList.add("hidden");
      showAlert(
        verifyAlert,
        `Senior citizen is INACTIVE (${senior.inactive_reason || "ineligible"}). Benefit release is blocked.`,
        "error"
      );
      return;
    }

    document.getElementById("selected-senior-id").value = senior.senior_id;
    releaseForm.classList.remove("hidden");
  } catch (err) {
    showAlert(verifyAlert, "Error connecting to backend API.", "error");
  }
});

releaseForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideAlert(verifyAlert);

  const token = getToken();
  if (!token) {
    window.location.href = "login.html";
    return;
  }

  const payload = {
    senior_id: Number(document.getElementById("selected-senior-id").value),
    benefit_id: Number(benefitSelect.value),
    milestone_year: Number(milestoneYearInput.value),
    status: document.getElementById("claim-status").value,
    release_venue: document.getElementById("release-venue").value.trim(),
    osca_review_flag: document.getElementById("osca-review-flag").checked
  };

  try {
    const res = await fetch(`${API_BASE}/claims`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json();

    if (!res.ok) {
      const msg = data.details ? `${data.error}: ${data.details}` : (data.error || "Failed to record claim.");
      showAlert(verifyAlert, msg, "error");
      return;
    }

    showAlert(verifyAlert, data.message || "Claim saved successfully!", "success");
    fetchClaims();
    verifyForm.dispatchEvent(new Event("submit"));
  } catch (err) {
    showAlert(verifyAlert, "Error saving claim to backend.", "error");
  }
});

async function fetchClaims() {
  const token = getToken();
  if (!token) return;

  const params = new URLSearchParams();
  if (claimsSearchInput.value.trim()) params.set("search", claimsSearchInput.value.trim());
  if (filterStatusSelect.value) params.set("status", filterStatusSelect.value);

  try {
    const res = await fetch(`${API_BASE}/claims?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const rows = await res.json();

    if (!res.ok) {
      const msg = rows.details ? `${rows.error}: ${rows.details}` : (rows.error || "Failed to load claims log.");
      showAlert(claimsListAlert, msg, "error");
      return;
    }

    hideAlert(claimsListAlert);
    renderClaimsTable(rows);
  } catch (err) {
    showAlert(claimsListAlert, "Error connecting to backend API.", "error");
  }
}

function renderClaimsTable(rows) {
  if (!rows || rows.length === 0) {
    claimsTbody.innerHTML = '<tr><td colspan="7" class="empty-state">No claim records found.</td></tr>';
    return;
  }

  claimsTbody.innerHTML = rows
    .map((c) => {
      const fullName = [c.first_name, c.middle_name, c.last_name].filter(Boolean).join(" ");
      let badgeClass = "badge";
      if (c.status === "RELEASED") badgeClass += " badge-released";
      if (c.status === "EXPIRED") badgeClass += " badge-expired";

      const dateInfo =
        c.status === "RELEASED" && c.released_at
          ? `Released: ${new Date(c.released_at).toLocaleDateString()}`
          : `Expires: ${new Date(c.expiration_date).toLocaleDateString()}`;

      const actionBtn =
        c.status !== "RELEASED" && c.status !== "EXPIRED"
          ? `<button type="button" class="btn-release-sm" onclick="markClaimReleased(${c.claim_id})">Release</button>`
          : `<span style="color:#6b7280;font-size:0.78rem;">Completed</span>`;

      return `
        <tr>
          <td><strong>${c.osca_id || `#${c.senior_id}`}</strong></td>
          <td>${fullName}</td>
          <td>${c.benefit_name} (${c.milestone_year})</td>
          <td>${formatCurrency(c.amount)}</td>
          <td><span class="${badgeClass}">${c.status}</span></td>
          <td>${dateInfo}</td>
          <td>${actionBtn}</td>
        </tr>
      `;
    })
    .join("");
}

window.markClaimReleased = async function (claimId) {
  const token = getToken();
  if (!token) return;

  try {
    const res = await fetch(`${API_BASE}/claims/${claimId}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ status: "RELEASED" })
    });
    const data = await res.json();
    if (!res.ok) {
      const msg = data.details ? `${data.error}: ${data.details}` : (data.error || "Failed to release claim.");
      showAlert(claimsListAlert, msg, "error");
      return;
    }
    showAlert(claimsListAlert, data.message || "Claim marked as RELEASED.", "success");
    fetchClaims();
  } catch (err) {
    showAlert(claimsListAlert, "Error updating claim status.", "error");
  }
};

let searchTimer;
claimsSearchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(fetchClaims, 300);
});

filterStatusSelect.addEventListener("change", fetchClaims);
claimsRefreshBtn.addEventListener("click", fetchClaims);

loadBenefits();
fetchClaims();