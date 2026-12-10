const API_BASE = "http://localhost:5000/api";

const seniorForm = document.getElementById("senior-form");
const formAlert = document.getElementById("form-alert");
const listAlert = document.getElementById("list-alert");
const seniorsTbody = document.getElementById("seniors-tbody");
const searchInput = document.getElementById("search-input");
const refreshBtn = document.getElementById("refresh-btn");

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

async function fetchSeniors(searchQuery = "") {
  const authToken = getToken();
  if (!authToken) return;

  try {
    const url = searchQuery
      ? `${API_BASE}/seniors?search=${encodeURIComponent(searchQuery)}`
      : `${API_BASE}/seniors`;

    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${authToken}`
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
          <td><strong>${s.osca_id || `#${s.senior_id}`}</strong></td>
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

seniorForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideAlert(formAlert);

  const authToken = getToken();
  if (!authToken) {
    window.location.href = "login.html";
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
        Authorization: `Bearer ${authToken}`
      },
      body: JSON.stringify(payload)
    });

    const data = await res.json();

    if (res.status === 409) {
      showAlert(
        formAlert,
        data.error || "Duplicate warning: A senior citizen with this OSCA ID or name already exists.",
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

fetchSeniors();