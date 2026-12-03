const API_BASE = "http://localhost:5000/api";

const seniorForm = document.getElementById("senior-form");
const formAlert = document.getElementById("form-alert");
const listAlert = document.getElementById("list-alert");
const seniorsTbody = document.getElementById("seniors-tbody");
const searchInput = document.getElementById("search-input");
const refreshBtn = document.getElementById("refresh-btn");
const quickLoginBtn = document.getElementById("quick-login-btn");
const logoutBtn = document.getElementById("logout-btn");
const staffInfo = document.getElementById("staff-info");

function showAlert(element, message, type = "success") {
  element.textContent = message;
  element.className = `alert alert-${type}`;
  element.classList.remove("hidden");
}

function hideAlert(element) {
  element.classList.add("hidden");
}

function getToken() {
  return localStorage.getItem("token");
}

function updateAuthUI() {
  const token = getToken();
  const user = JSON.parse(localStorage.getItem("user") || "null");

  if (token && user) {
    staffInfo.textContent = `${user.full_name} (${user.role})`;
    quickLoginBtn.classList.add("hidden");
    logoutBtn.classList.remove("hidden");
    fetchSeniors();
  } else {
    staffInfo.textContent = "Not logged in";
    quickLoginBtn.classList.remove("hidden");
    logoutBtn.classList.add("hidden");
    seniorsTbody.innerHTML =
      '<tr><td colspan="6" class="empty-state">Click "Quick Staff Login" above to connect and load records.</td></tr>';
  }
}

// Quick test login using Eduardo's seeded Barangay Officer account
quickLoginBtn.addEventListener("click", async () => {
  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "brgy_officer1",
        password: "Admin123!"
      })
    });

    const data = await res.json();
    if (!res.ok) {
      showAlert(listAlert, data.details || data.error || "Login failed.", "error");
      return;
    }

    localStorage.setItem("token", data.token);
    localStorage.setItem("user", JSON.stringify(data.user));
    hideAlert(listAlert);
    updateAuthUI();
  } catch (err) {
    showAlert(listAlert, "Cannot reach backend server on http://localhost:5000.", "error");
  }
});

logoutBtn.addEventListener("click", () => {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  updateAuthUI();
});

// Fetch & render Senior Citizen Masterlist (with optional search query)
async function fetchSeniors(searchQuery = "") {
  const token = getToken();
  if (!token) return;

  try {
    const url = searchQuery
      ? `${API_BASE}/seniors?search=${encodeURIComponent(searchQuery)}`
      : `${API_BASE}/seniors`;

    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    const data = await res.json();
    if (!res.ok) {
      const msg = data.details ? `${data.error}: ${data.details}` : (data.error || "Failed to load senior citizens.");
      showAlert(listAlert, msg, "error");
      return;
    }

    hideAlert(listAlert);
    renderTable(data);
  } catch (err) {
    showAlert(listAlert, "Error connecting to backend API.", "error");
  }
}

function renderTable(seniors) {
  if (!seniors || seniors.length === 0) {
    seniorsTbody.innerHTML =
      '<tr><td colspan="6" class="empty-state">No senior citizen records found.</td></tr>';
    return;
  }

  seniorsTbody.innerHTML = seniors
    .map((s) => {
      const fullName = [s.first_name, s.middle_name, s.last_name].filter(Boolean).join(" ");
      return `
        <tr>
          <td><strong>${s.osca_id}</strong></td>
          <td>${fullName}</td>
          <td>${s.birthdate || "N/A"}</td>
          <td>${s.purok_zone || "-"}</td>
          <td>${s.contact_number || "-"}</td>
          <td><span class="badge">${s.status || "ACTIVE"}</span></td>
        </tr>
      `;
    })
    .join("");
}

// Register a new Senior Citizen
seniorForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideAlert(formAlert);

  const token = getToken();
  if (!token) {
    showAlert(formAlert, 'Please click "Quick Staff Login" first.', "error");
    return;
  }

  const payload = {
    osca_id: document.getElementById("osca_id").value.trim(),
    first_name: document.getElementById("first_name").value.trim(),
    middle_name: document.getElementById("middle_name").value.trim(),
    last_name: document.getElementById("last_name").value.trim(),
    birthdate: document.getElementById("birthdate").value,
    purok_zone: document.getElementById("purok_zone").value.trim(),
    contact_number: document.getElementById("contact_number").value.trim()
  };

  try {
    const res = await fetch(`${API_BASE}/seniors`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(payload)
    });

    const data = await res.json();

    if (res.status === 409) {
      showAlert(
        formAlert,
        data.error || "Duplicate warning: A senior citizen with this OSCA ID or name/birthdate already exists.",
        "error"
      );
      return;
    }

    if (!res.ok) {
      const msg = data.details ? `${data.error}: ${data.details}` : (data.error || "Registration failed.");
      showAlert(formAlert, msg, "error");
      return;
    }

    showAlert(formAlert, "Senior citizen registered successfully!", "success");
    seniorForm.reset();
    fetchSeniors(searchInput.value.trim());
  } catch (err) {
    showAlert(formAlert, "Error submitting form to backend.", "error");
  }
});

// Live search with debounce
let searchTimer;
searchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    fetchSeniors(searchInput.value.trim());
  }, 300);
});

refreshBtn.addEventListener("click", () => {
  fetchSeniors(searchInput.value.trim());
});

// Initialize on load
updateAuthUI();