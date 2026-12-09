/**
 * app.js — Main dashboard controller, API sync, care actions, and Gemini chat UI.
 */
(function () {
  const authView = document.getElementById("auth-view");
  const dashboardView = document.getElementById("dashboard-view");
  const userPill = document.getElementById("user-pill");
  const usernameDisplay = document.getElementById("username-display");
  const logoutBtn = document.getElementById("logout-btn");
  const chatMessages = document.getElementById("chat-messages");
  const careLogList = document.getElementById("care-log-list");
  const aiModeBadge = document.getElementById("ai-mode-badge");

  let pollTimer = null;

  async function apiFetch(url, options = {}) {
    const token = window.AuthClient.getToken();
    const headers = Object.assign(
      { "Content-Type": "application/json" },
      options.headers || {},
      token ? { Authorization: `Bearer ${token}` } : {}
    );
    const res = await fetch(url, Object.assign({}, options, { headers }));
    if (res.status === 401) {
      logout();
      throw new Error("Session expired.");
    }
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Request failed.");
    return data;
  }

  function renderPet(pet) {
    document.getElementById("pet-name-display").textContent = pet.name;
    document.getElementById("expression-badge").textContent = pet.expression;

    const stats = [
      { key: "hunger", val: pet.hunger },
      { key: "energy", val: pet.energy },
      { key: "mood", val: pet.mood },
    ];
    stats.forEach(({ key, val }) => {
      const pct = Math.round(val);
      document.getElementById(`stat-${key}-val`).textContent = `${pct}%`;
      document.getElementById(`stat-${key}-bar`).style.width = `${pct}%`;
    });

    const updated = new Date(pet.last_updated).toLocaleTimeString();
    document.getElementById("last-updated-text").textContent = `Last telemetry sync: ${updated}`;
    window.PetCanvas.setExpression(pet.expression);
  }

  function renderChat(messages) {
    chatMessages.innerHTML = "";
    messages.forEach((m) => {
      const div = document.createElement("div");
      div.className = `msg ${m.sender}`;
      div.textContent = m.message;
      chatMessages.appendChild(div);
    });
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  function renderCareLogs(logs) {
    careLogList.innerHTML = "";
    if (!logs || logs.length === 0) {
      const li = document.createElement("li");
      li.textContent = "No care actions recorded yet.";
      careLogList.appendChild(li);
      return;
    }
    logs.forEach((log) => {
      const li = document.createElement("li");
      const time = new Date(log.created_at).toLocaleTimeString();
      li.textContent = `${time} — ${log.action.toUpperCase()} (Fuel ${Math.round(log.hunger_after)}%, Energy ${Math.round(log.energy_after)}%, Mood ${Math.round(log.mood_after)}%)`;
      careLogList.appendChild(li);
    });
  }

  async function loadDashboard() {
    try {
      const data = await apiFetch("/api/pet");
      authView.classList.add("hidden");
      dashboardView.classList.remove("hidden");
      userPill.classList.remove("hidden");
      usernameDisplay.textContent = `@${data.user.username}`;

      renderPet(data.pet);
      renderCareLogs(data.care_logs);
      renderChat(data.chat_history);

      if (!pollTimer) {
        pollTimer = setInterval(refreshStats, 30000);
      }
    } catch {
      logout();
    }
  }

  async function refreshStats() {
    if (!window.AuthClient.getToken()) return;
    try {
      const data = await apiFetch("/api/pet");
      renderPet(data.pet);
    } catch {
      // handled in apiFetch
    }
  }

  function logout() {
    window.AuthClient.clearToken();
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    dashboardView.classList.add("hidden");
    userPill.classList.add("hidden");
    authView.classList.remove("hidden");
  }

  function initCareButtons() {
    document.querySelectorAll(".btn-care").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const action = btn.dataset.action;
        btn.disabled = true;
        try {
          const data = await apiFetch("/api/pet/care", {
            method: "POST",
            body: JSON.stringify({ action }),
          });
          renderPet(data.pet);
          renderCareLogs(data.care_logs);
          window.PetCanvas.burst(action);
        } catch (err) {
          alert(err.message);
        } finally {
          btn.disabled = false;
        }
      });
    });
  }

  function initRename() {
    document.getElementById("rename-pet-btn").addEventListener("click", async () => {
      const current = document.getElementById("pet-name-display").textContent;
      const next = prompt("Enter a new name for your robot pet (1-24 chars):", current);
      if (!next || !next.trim()) return;
      try {
        const data = await apiFetch("/api/pet/rename", {
          method: "POST",
          body: JSON.stringify({ name: next.trim() }),
        });
        renderPet(data.pet);
      } catch (err) {
        alert(err.message);
      }
    });
  }

  function initChat() {
    const form = document.getElementById("chat-form");
    const input = document.getElementById("chat-input");
    const sendBtn = document.getElementById("chat-send-btn");

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const message = input.value.trim();
      if (!message) return;

      input.value = "";
      sendBtn.disabled = true;
      try {
        const data = await apiFetch("/api/chat", {
          method: "POST",
          body: JSON.stringify({ message }),
        });
        renderPet(data.pet);
        renderChat(data.chat_history);
        aiModeBadge.textContent = data.used_gemini ? "Gemini Live" : "Offline Fallback";
      } catch (err) {
        alert(err.message);
      } finally {
        sendBtn.disabled = false;
        input.focus();
      }
    });
  }

  function initLoreModal() {
    const modal = document.getElementById("lore-modal");
    const content = document.getElementById("lore-content");
    document.getElementById("lore-btn").addEventListener("click", async () => {
      modal.classList.remove("hidden");
      try {
        const res = await fetch("/api/lore");
        const data = await res.json();
        const quirks = data.lore.quirks.map((q) => `<li>${q}</li>`).join("");
        content.innerHTML = `
          <p><strong>Model:</strong> ${data.lore.model_code}</p>
          <p><strong>Origin:</strong> ${data.lore.origin}</p>
          <p>${data.lore.summary}</p>
          <p><strong>Quirks:</strong></p>
          <ul>${quirks}</ul>
        `;
      } catch {
        content.textContent = "Unable to load lore.";
      }
    });
    document.getElementById("close-lore-btn").addEventListener("click", () => {
      modal.classList.add("hidden");
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    window.PetCanvas.init();
    window.AuthClient.initAuthUI(() => loadDashboard());
    logoutBtn.addEventListener("click", logout);
    initCareButtons();
    initRename();
    initChat();
    initLoreModal();

    if (window.AuthClient.getToken()) {
      loadDashboard();
    }
  });
})();
