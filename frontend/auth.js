/**
 * auth.js — Authentication & session token helper for TomoGPTchi.
 */
(function (global) {
  const TOKEN_KEY = "tomogptchi_jwt";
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

  function initAuthUI(onAuthenticated) {
    const tabLogin = document.getElementById("tab-login");
    const tabSignup = document.getElementById("tab-signup");
    const petNameField = document.getElementById("pet-name-field");
    const submitBtn = document.getElementById("auth-submit-btn");
    const authForm = document.getElementById("auth-form");
    const errorEl = document.getElementById("auth-error");
    const demoBtn = document.getElementById("demo-login-btn");

    function setMode(nextMode) {
      mode = nextMode;
      errorEl.classList.add("hidden");
      if (mode === "signup") {
        tabSignup.classList.add("active");
        tabLogin.classList.remove("active");
        petNameField.classList.remove("hidden");
        submitBtn.textContent = "Create Account & Adopt";
      } else {
        tabLogin.classList.add("active");
        tabSignup.classList.remove("active");
        petNameField.classList.add("hidden");
        submitBtn.textContent = "Log In";
      }
    }

    tabLogin.addEventListener("click", () => setMode("login"));
    tabSignup.addEventListener("click", () => setMode("signup"));

    async function submitCredentials(endpoint, payload) {
      errorEl.classList.add("hidden");
      submitBtn.disabled = true;
      demoBtn.disabled = true;
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.detail || "Authentication failed.");
        }
        setToken(data.token);
        onAuthenticated(data);
      } catch (err) {
        errorEl.textContent = err.message;
        errorEl.classList.remove("hidden");
      } finally {
        submitBtn.disabled = false;
        demoBtn.disabled = false;
      }
    }

    authForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const username = document.getElementById("auth-username").value.trim();
      const password = document.getElementById("auth-password").value;
      const petName = document.getElementById("auth-pet-name").value.trim();

      if (mode === "signup") {
        submitCredentials("/api/auth/signup", {
          username,
          password,
          pet_name: petName || "VOLT-7",
        });
      } else {
        submitCredentials("/api/auth/login", { username, password });
      }
    });

    demoBtn.addEventListener("click", () => {
      submitCredentials("/api/auth/login", {
        username: "demo",
        password: "robofiesta2026",
      });
    });
  }

  global.AuthClient = { getToken, setToken, clearToken, initAuthUI };
})(window);
