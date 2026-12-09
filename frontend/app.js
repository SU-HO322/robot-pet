/**
 * app.js — Main dashboard controller, API sync, tactile interactions, and Gemini chat UI.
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
  const dashboardAlert = document.getElementById("dashboard-alert");
  const dashboardAlertText = document.getElementById("dashboard-alert-text");
  const dashboardAlertClose = document.getElementById("dashboard-alert-close");
  const speechBubble = document.getElementById("pet-speech-bubble");

  let pollTimer = null;
  let bubbleTimer = null;
  let interactInFlight = false;

  function showAlert(message, variant = "error") {
    if (!dashboardAlert || !dashboardAlertText) return;
    if (!message) {
      dashboardAlert.classList.add("hidden");
      dashboardAlertText.textContent = "";
      return;
    }
    dashboardAlert.classList.remove("hidden", "info");
    if (variant === "info") {
      dashboardAlert.classList.add("info");
    }
    dashboardAlertText.textContent = message;
  }

  function clearAlert() {
    showAlert("");
  }

  function showSpeechBubble(text, durationMs = 3800) {
    if (!speechBubble || !text) return;
    if (bubbleTimer) {
      clearTimeout(bubbleTimer);
      bubbleTimer = null;
    }
    speechBubble.textContent = text;
    speechBubble.classList.remove("hidden");
    bubbleTimer = setTimeout(() => {
      speechBubble.classList.add("hidden");
    }, durationMs);
  }

  async function apiFetch(url, options = {}) {
    const token = window.AuthClient.getToken();
    const headers = Object.assign(
      { "Content-Type": "application/json" },
      options.headers || {},
      token ? { Authorization: `Bearer ${token}` } : {}
    );

    let res;
    try {
      res = await fetch(url, Object.assign({}, options, { headers }));
    } catch {
      throw new Error("Network error: unable to reach the TomoGPTchi server.");
    }

    if (res.status === 401) {
      logout("Your session expired. Please log in again.");
      throw new Error("Session expired.");
    }

    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }

    if (!res.ok) {
      const msg = window.AuthClient.extractErrorMessage(
        data,
        `Request failed (${res.status}).`
      );
      throw new Error(msg);
    }

    return data;
  }

  function renderPet(pet) {
    document.getElementById("pet-name-display").textContent = pet.name;

    const badge = document.getElementById("expression-badge");
    badge.textContent = pet.expression;
    badge.setAttribute("data-expression", pet.expression);

    const stats = [
      { key: "hunger", label: "Fuel", val: pet.hunger, fix: "Feed Byte-Berry" },
      { key: "energy", label: "Energy", val: pet.energy, fix: "Solar charge" },
      { key: "mood", label: "Mood", val: pet.mood, fix: "Play Holo-Fetch" },
    ];

    const criticalNeeds = [];
    const lowNeeds = [];

    stats.forEach(({ key, label, val, fix }) => {
      const pct = Math.max(0, Math.min(100, Math.round(val)));
      const itemEl = document.getElementById(`stat-${key}-item`);
      const valEl = document.getElementById(`stat-${key}-val`);
      const barEl = document.getElementById(`stat-${key}-bar`);
      const trackEl = document.getElementById(`stat-${key}-track`);
      const warnEl = document.getElementById(`stat-${key}-warn`);

      valEl.textContent = `${pct}%`;
      barEl.style.width = `${pct}%`;
      if (trackEl) trackEl.setAttribute("aria-valuenow", String(pct));

      if (itemEl) {
        itemEl.classList.remove("stat-low", "stat-critical");
        if (pct <= 15) {
          itemEl.classList.add("stat-critical");
          criticalNeeds.push(`${label} (${fix})`);
          if (warnEl) {
            warnEl.textContent = "Critical";
            warnEl.classList.remove("hidden");
          }
        } else if (pct <= 30) {
          itemEl.classList.add("stat-low");
          lowNeeds.push(`${label} (${fix})`);
          if (warnEl) {
            warnEl.textContent = "Low";
            warnEl.classList.remove("hidden");
          }
        } else if (warnEl) {
          warnEl.textContent = "";
          warnEl.classList.add("hidden");
        }
      }
    });

    const adviceEl = document.getElementById("stat-advice");
    if (adviceEl) {
      adviceEl.classList.remove("hidden", "critical");
      if (criticalNeeds.length > 0) {
        adviceEl.classList.add("critical");
        adviceEl.textContent = `Critical telemetry alert: ${criticalNeeds.join(" • ")}`;
      } else if (lowNeeds.length > 0) {
        adviceEl.textContent = `Low telemetry warning: ${lowNeeds.join(" • ")}`;
      } else {
        adviceEl.classList.add("hidden");
        adviceEl.textContent = "";
      }
    }

    const updated = new Date(pet.last_updated).toLocaleTimeString();
    document.getElementById("last-updated-text").textContent = `Last telemetry sync: ${updated}`;
    window.PetCanvas.setExpression(pet.expression);
    window.PetCanvas.updateHudTelemetry(pet);
  }

  function renderChat(messages) {
    chatMessages.innerHTML = "";
    if (!messages || messages.length === 0) {
      const empty = document.createElement("div");
      empty.className = "msg pet";
      empty.textContent = "*chirp!* Neural link ready. Say hello or ask for a status check!";
      chatMessages.appendChild(empty);
      return;
    }
    messages.forEach((m) => {
      const div = document.createElement("div");
      div.className = `msg ${m.sender}`;
      div.textContent = m.message;
      chatMessages.appendChild(div);
    });
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  function appendTypingIndicator(petName) {
    const wrapper = document.createElement("div");
    wrapper.className = "msg pet typing-indicator";
    wrapper.setAttribute("aria-label", `${petName} is typing`);

    const label = document.createElement("span");
    label.textContent = `${petName} is thinking`;

    const dots = document.createElement("span");
    dots.className = "typing-dots";
    for (let i = 0; i < 3; i += 1) {
      const dot = document.createElement("span");
      dot.className = "typing-dot";
      dots.appendChild(dot);
    }

    wrapper.appendChild(label);
    wrapper.appendChild(dots);
    chatMessages.appendChild(wrapper);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return wrapper;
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
      const actionLabel = log.action.charAt(0).toUpperCase() + log.action.slice(1).toLowerCase();
      li.textContent = `${time} — ${actionLabel} (Fuel ${Math.round(log.hunger_after)}%, Energy ${Math.round(log.energy_after)}%, Mood ${Math.round(log.mood_after)}%)`;
      careLogList.appendChild(li);
    });
  }

  async function loadDashboard() {
    clearAlert();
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
    } catch (err) {
      if (!window.AuthClient.getToken()) return;
      logout(err.message || "Unable to load your robot pet.");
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

  function logout(authMessage = "") {
    window.AuthClient.clearToken();
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    clearAlert();
    window.PetCanvas.zoomToFace(false);
    dashboardView.classList.add("hidden");
    userPill.classList.add("hidden");
    authView.classList.remove("hidden");
    if (authMessage) {
      window.AuthClient.showAuthError(authMessage);
    }
  }

  async function triggerInteraction(kind) {
    if (interactInFlight) return;
    interactInFlight = true;
    clearAlert();

    window.PetCanvas.react(kind);
    const pills = Array.from(document.querySelectorAll(".pill-interact"));
    pills.forEach((p) => {
      p.disabled = true;
    });

    try {
      const data = await apiFetch("/api/pet/interact", {
        method: "POST",
        body: JSON.stringify({ interaction: kind }),
      });
      renderPet(data.pet);
      if (data.focus_face) {
        window.PetCanvas.zoomToFace(true, 5000);
      }
      if (data.reaction) {
        showSpeechBubble(data.reaction, 4200);
      }
    } catch (err) {
      showAlert(err.message || "Interaction failed.");
    } finally {
      interactInFlight = false;
      pills.forEach((p) => {
        p.disabled = false;
      });
    }
  }

  function initStageInteractions() {
    document.querySelectorAll(".pet-hitbox").forEach((zone) => {
      zone.addEventListener("click", (e) => {
        e.stopPropagation();
        const kind = zone.dataset.hit || "pet";
        triggerInteraction(kind);
      });
      zone.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          const kind = zone.dataset.hit || "pet";
          triggerInteraction(kind);
        }
      });
    });

    document.querySelectorAll(".pill-interact").forEach((pill) => {
      pill.addEventListener("click", () => {
        const kind = pill.dataset.interact || "pet";
        triggerInteraction(kind);
      });
    });

    const zoomBtn = document.getElementById("face-zoom-btn");
    if (zoomBtn) {
      zoomBtn.addEventListener("click", () => {
        const nextZoom = !window.PetCanvas.isFaceZoomed();
        window.PetCanvas.zoomToFace(nextZoom);
        if (nextZoom) {
          showSpeechBubble("*optical zoom* Close-up telemetry active!", 3200);
        }
      });
    }
  }

  function initCareButtons() {
    const buttons = Array.from(document.querySelectorAll(".btn-care"));
    const loadingLabels = {
      feed: "Feeding...",
      charge: "Charging...",
      play: "Playing...",
    };
    const careReactions = {
      feed: "*nom-beep!* Byte-Berry fuel absorbed!",
      charge: "*bzzz-hum* Solar capacitors surging!",
      play: "*wheee!* Holo-Fetch target locked!",
    };

    buttons.forEach((btn) => {
      const labelEl = btn.querySelector(".care-btn-label");
      const originalLabel = labelEl ? labelEl.textContent : "";

      btn.addEventListener("click", async () => {
        const action = btn.dataset.action;
        clearAlert();

        buttons.forEach((b) => {
          b.disabled = true;
        });
        btn.classList.add("is-loading");
        if (labelEl) labelEl.textContent = loadingLabels[action] || "Working...";

        try {
          const data = await apiFetch("/api/pet/care", {
            method: "POST",
            body: JSON.stringify({ action }),
          });
          renderPet(data.pet);
          renderCareLogs(data.care_logs);
          const careReactMap = { feed: "pet", charge: "boop", play: "tickle" };
          window.PetCanvas.react(careReactMap[action] || "pet");
          window.PetCanvas.burst(action);
          showSpeechBubble(careReactions[action] || "*chirp!* Care complete!");
        } catch (err) {
          showAlert(err.message || "Could not complete care action.");
        } finally {
          btn.classList.remove("is-loading");
          if (labelEl) labelEl.textContent = originalLabel;
          buttons.forEach((b) => {
            b.disabled = false;
          });
        }
      });
    });
  }

  function initRename() {
    const renameBtn = document.getElementById("rename-pet-btn");
    const renameForm = document.getElementById("rename-form");
    const renameInput = document.getElementById("rename-input");
    const saveBtn = document.getElementById("rename-save-btn");
    const cancelBtn = document.getElementById("rename-cancel-btn");

    function closeForm() {
      renameForm.classList.add("hidden");
      renameBtn.disabled = false;
    }

    renameBtn.addEventListener("click", () => {
      const current = document.getElementById("pet-name-display").textContent.trim();
      renameInput.value = current;
      renameForm.classList.remove("hidden");
      renameBtn.disabled = true;
      renameInput.focus();
      renameInput.select();
    });

    cancelBtn.addEventListener("click", closeForm);

    renameInput.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeForm();
      }
    });

    renameForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const next = renameInput.value.trim();
      if (!next) {
        showAlert("Pet name cannot be empty.");
        renameInput.focus();
        return;
      }

      clearAlert();
      saveBtn.disabled = true;
      cancelBtn.disabled = true;
      saveBtn.classList.add("is-loading");
      saveBtn.textContent = "Saving...";

      try {
        const data = await apiFetch("/api/pet/rename", {
          method: "POST",
          body: JSON.stringify({ name: next }),
        });
        renderPet(data.pet);
        closeForm();
        showAlert(`Renamed companion to ${data.pet.name}.`, "info");
      } catch (err) {
        showAlert(err.message || "Unable to rename pet.");
      } finally {
        saveBtn.disabled = false;
        cancelBtn.disabled = false;
        saveBtn.classList.remove("is-loading");
        saveBtn.textContent = "Save";
      }
    });
  }

  function initChat() {
    const form = document.getElementById("chat-form");
    const input = document.getElementById("chat-input");
    const sendBtn = document.getElementById("chat-send-btn");

    document.querySelectorAll(".prompt-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const prompt = chip.dataset.prompt;
        if (!prompt || input.disabled) return;
        input.value = prompt;
        form.requestSubmit();
      });
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const message = input.value.trim();
      if (!message) return;

      clearAlert();
      input.value = "";
      input.disabled = true;
      sendBtn.disabled = true;
      sendBtn.classList.add("is-loading");
      sendBtn.textContent = "Sending...";

      const optimisticUserBubble = document.createElement("div");
      optimisticUserBubble.className = "msg user";
      optimisticUserBubble.textContent = message;
      chatMessages.appendChild(optimisticUserBubble);

      const petName = document.getElementById("pet-name-display").textContent.trim() || "VOLT-7";
      const typingBubble = appendTypingIndicator(petName);

      try {
        const data = await apiFetch("/api/chat", {
          method: "POST",
          body: JSON.stringify({ message }),
        });
        typingBubble.remove();
        renderPet(data.pet);
        renderChat(data.chat_history);
        aiModeBadge.textContent = data.used_gemini ? "Gemini live" : "Offline fallback";
        aiModeBadge.classList.remove("live", "fallback");
        aiModeBadge.classList.add(data.used_gemini ? "live" : "fallback");

        if (data.focus_face) {
          window.PetCanvas.zoomToFace(true, 5500);
          showSpeechBubble("*optical scan* Live telemetry locked!", 4200);
        } else if (data.interaction_cue === "happy_chirp") {
          window.PetCanvas.react("pet");
        }
      } catch (err) {
        typingBubble.remove();
        optimisticUserBubble.remove();
        input.value = message;
        showAlert(err.message || "Failed to send message.");
      } finally {
        input.disabled = false;
        sendBtn.disabled = false;
        sendBtn.classList.remove("is-loading");
        sendBtn.textContent = "Send";
        input.focus();
      }
    });
  }

  function initLoreModal() {
    const modal = document.getElementById("lore-modal");
    const content = document.getElementById("lore-content");
    const closeBtn = document.getElementById("close-lore-btn");

    function closeModal() {
      modal.classList.add("hidden");
    }

    document.getElementById("lore-btn").addEventListener("click", async () => {
      modal.classList.remove("hidden");
      content.textContent = "Loading telemetry dossier...";
      try {
        const res = await fetch("/api/lore");
        if (!res.ok) throw new Error(`Status ${res.status}`);
        const data = await res.json();

        const frag = document.createDocumentFragment();
        const addLabeledLine = (label, value) => {
          const p = document.createElement("p");
          const strong = document.createElement("strong");
          strong.textContent = `${label}: `;
          p.appendChild(strong);
          p.appendChild(document.createTextNode(value));
          frag.appendChild(p);
        };

        addLabeledLine("Model", data.lore.model_code);
        addLabeledLine("Origin", data.lore.origin);

        const summary = document.createElement("p");
        summary.textContent = data.lore.summary;
        frag.appendChild(summary);

        const quirksHeader = document.createElement("p");
        const quirksStrong = document.createElement("strong");
        quirksStrong.textContent = "Quirks:";
        quirksHeader.appendChild(quirksStrong);
        frag.appendChild(quirksHeader);

        const ul = document.createElement("ul");
        (data.lore.quirks || []).forEach((q) => {
          const li = document.createElement("li");
          li.textContent = q;
          ul.appendChild(li);
        });
        frag.appendChild(ul);

        content.replaceChildren(frag);
      } catch {
        content.textContent = "Unable to load lore right now.";
      }
    });

    closeBtn.addEventListener("click", closeModal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !modal.classList.contains("hidden")) {
        closeModal();
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    window.PetCanvas.init();
    window.AuthClient.initAuthUI(() => loadDashboard());
    logoutBtn.addEventListener("click", () => logout());
    if (dashboardAlertClose) {
      dashboardAlertClose.addEventListener("click", clearAlert);
    }
    initStageInteractions();
    initCareButtons();
    initRename();
    initChat();
    initLoreModal();

    if (window.AuthClient.getToken()) {
      loadDashboard();
    }
  });
})();
