/* Adhoc Django Auth - Interactive Client Script */
document.addEventListener("DOMContentLoaded", () => {
  // 1. Password Visibility Toggle
  document.querySelectorAll(".pw-toggle-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.dataset.target;
      const input = document.getElementById(targetId);
      if (!input) return;

      const isPassword = input.getAttribute("type") === "password";
      input.setAttribute("type", isPassword ? "text" : "password");

      // Toggle SVG
      btn.innerHTML = isPassword
        ? `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`
        : `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
      btn.setAttribute("aria-label", isPassword ? "Hide password" : "Show password");
    });
  });

  // 2. Demo Credentials Auto-Fill
  const demoBtn = document.getElementById("fillDemoBtn");
  if (demoBtn) {
    demoBtn.addEventListener("click", () => {
      const userInput = document.getElementById("id_username");
      const passInput = document.getElementById("id_password");
      if (userInput && passInput) {
        userInput.value = "employee";
        passInput.value = "employee1";

        // Visual flash feedback
        userInput.style.borderColor = "#2563eb";
        passInput.style.borderColor = "#2563eb";
        setTimeout(() => {
          userInput.style.borderColor = "";
          passInput.style.borderColor = "";
        }, 600);

        // Submit option or focus submit button
        const submitBtn = document.getElementById("authSubmitBtn");
        if (submitBtn) submitBtn.focus();
      }
    });
  }

  // 3. Theme Toggle Support
  const themeToggle = document.getElementById("themeToggle");
  const storedTheme = localStorage.getItem("adhoc-theme");
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;

  if (storedTheme) {
    document.documentElement.setAttribute("data-theme", storedTheme);
  } else if (prefersDark) {
    document.documentElement.setAttribute("data-theme", "dark");
  }

  function updateThemeIcon() {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    if (themeToggle) {
      themeToggle.innerHTML = isDark
        ? `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>`
        : `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
      themeToggle.setAttribute("aria-label", isDark ? "Switch to light theme" : "Switch to dark theme");
    }
  }
  updateThemeIcon();

  if (themeToggle) {
    themeToggle.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme");
      const next = current === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem("adhoc-theme", next);
      updateThemeIcon();
    });
  }
});
