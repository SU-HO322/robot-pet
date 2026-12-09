/**
 * auth.js — Authentication & session token helper for TomoGPTchi.
 * Stores ONLY the JWT token in localStorage; pet & chat state always come from the API.
 */
(function (global) {
  const TOKEN_KEY = "tomogptchi_jwt";
  const USERNAME_RE = /^[a-zA-Z0-9_-]{3,24}$/;
  let mode = "login";

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function setToken(token) {
    localStorage.setItem(TOKEN_KEY, token);
  }

  function clearToken() {
    localStorage.removeItem(TOKEN_KEY);
  }

  function extractErrorMessage(data, fallback) {
    if (!data) return fallback;
    if (typeof data.detail === "string" && data.detail.trim()) {
      return data.detail;
    }
    if (Array.isArray(data.detail) && data.detail.length > 0) {
      return data.detail
        .map((item) => {
          const field = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : null;
          return field ? `${field}: ${item.msg}` : item.msg;
        })
        .join(" • ");
    }
    return fallback;
  }

  function showAuthError(message) {
    const errorEl = document.getElementById("auth-error");
    if (!errorEl) return;
    if (!message) {
      errorEl.textContent = "";
      errorEl.classList.add("hidden");
      return;
    }
    errorEl.textContent = message;
    errorEl.classList.remove("hidden");
  }

  function initAuthUI(onAuthenticated) {
    const tabLogin = document.getElementById("tab-login");
    const tabSignup = document.getElementById("tab-signup");
    const petNameField = document.getElementById("pet-name-field");
    const submitBtn = document.getElementById("auth-submit-btn");
    const authForm = document.getElementById("auth-form");
    const demoBtn = document.getElementById("demo-login-btn");
    const usernameInput = document.getElementById("auth-username");
    const passwordInput = document.getElementById("auth-password");
    const petNameInput = document.getElementById("auth-pet-name");

    function setMode(nextMode) {
      mode = nextMode;
      showAuthError("");
      if (mode === "signup") {
        tabSignup.classList.add("active");
        tabSignup.setAttribute("aria-selected", "true");
        tabLogin.classList.remove("active");
        tabLogin.setAttribute("aria-selected", "false");
        petNameField.classList.remove("hidden");
        passwordInput.setAttribute("autocomplete", "new-password");
        submitBtn.textContent = "Create account & adopt";
      } else {
        tabLogin.classList.add("active");
        tabLogin.setAttribute("aria-selected", "true");
        tabSignup.classList.remove("active");
        tabSignup.setAttribute("aria-selected", "false");
        petNameField.classList.add("hidden");
        passwordInput.setAttribute("autocomplete", "current-password");
        submitBtn.textContent = "Log in";
      }
    }

    tabLogin.addEventListener("click", () => setMode("login"));
    tabSignup.addEventListener("click", () => setMode("signup"));

    async function submitCredentials(endpoint, payload, activeBtn, loadingLabel) {
      showAuthError("");
      const defaultSubmitText = mode === "signup" ? "Create account & adopt" : "Log in";
      const defaultDemoText = "Demo login";

      submitBtn.disabled = true;
      demoBtn.disabled = true;
      tabLogin.disabled = true;
      tabSignup.disabled = true;
      activeBtn.classList.add("is-loading");
      activeBtn.textContent = loadingLabel;

      try {
        let res;
        try {
          res = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
        } catch {
          throw new Error("Cannot reach server. Make sure the backend is running.");
        }

        let data = null;
        try {
          data = await res.json();
        } catch {
          data = null;
        }

        if (!res.ok) {
          throw new Error(extractErrorMessage(data, `Authentication failed (${res.status}).`));
        }

        setToken(data.token);
        authForm.reset();
        onAuthenticated(data);
      } catch (err) {
        showAuthError(err.message || "Authentication failed.");
      } finally {
        submitBtn.disabled = false;
        demoBtn.disabled = false;
        tabLogin.disabled = false;
        tabSignup.disabled = false;
        activeBtn.classList.remove("is-loading");
        submitBtn.textContent = defaultSubmitText;
        demoBtn.textContent = defaultDemoText;
      }
    }

    authForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const username = usernameInput.value.trim();
      const password = passwordInput.value;
      const petName = petNameInput.value.trim();

      if (!username) {
        showAuthError("Please enter your username.");
        usernameInput.focus();
        return;
      }

      if (mode === "signup" && !USERNAME_RE.test(username)) {
        showAuthError("Username must be 3–24 characters using letters, numbers, _ or -.");
        usernameInput.focus();
        return;
      }

      if (password.length < 6 && mode === "signup") {
        showAuthError("Password must be at least 6 characters long.");
        passwordInput.focus();
        return;
      }

      if (!password) {
        showAuthError("Please enter your password.");
        passwordInput.focus();
        return;
      }

      if (mode === "signup") {
        submitCredentials(
          "/api/auth/signup",
          { username, password, pet_name: petName || "VOLT-7" },
          submitBtn,
          "Adopting..."
        );
      } else {
        submitCredentials(
          "/api/auth/login",
          { username, password },
          submitBtn,
          "Logging in..."
        );
      }
    });

    demoBtn.addEventListener("click", () => {
      submitCredentials(
        "/api/auth/login",
        { username: "demo", password: "robofiesta2026" },
        demoBtn,
        "Connecting..."
      );
    });
  }

  global.AuthClient = {
    getToken,
    setToken,
    clearToken,
    extractErrorMessage,
    showAuthError,
    initAuthUI,
  };
})(window);
