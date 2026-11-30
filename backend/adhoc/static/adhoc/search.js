/* Adhoc Search Engine - Interactive JS */
document.addEventListener("DOMContentLoaded", () => {
  // 1. Theme Management (Dark/Light Mode)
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

  // 2. Search Box & Autocomplete Suggestions
  const searchInput = document.getElementById("searchInput");
  const clearBtn = document.getElementById("clearBtn");
  const suggestionsBox = document.getElementById("suggestionsBox");
  const searchForm = document.getElementById("searchForm");
  let activeIndex = -1;
  let debounceTimer = null;

  if (searchInput) {
    // Quick focus shortcut '/'
    window.addEventListener("keydown", (e) => {
      if (e.key === "/" && document.activeElement !== searchInput) {
        e.preventDefault();
        searchInput.focus();
        searchInput.select();
      }
    });

    // Update clear button visibility
    const updateClearBtn = () => {
      if (clearBtn) {
        clearBtn.style.display = searchInput.value.trim() ? "flex" : "none";
      }
    };
    updateClearBtn();

    searchInput.addEventListener("input", () => {
      updateClearBtn();
      const query = searchInput.value.trim();
      clearTimeout(debounceTimer);

      if (!query || query.length < 1) {
        hideSuggestions();
        return;
      }

      debounceTimer = setTimeout(() => {
        fetchSuggestions(query);
      }, 150);
    });

    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        searchInput.value = "";
        updateClearBtn();
        hideSuggestions();
        searchInput.focus();
      });
    }

    // Keyboard navigation in suggestions
    searchInput.addEventListener("keydown", (e) => {
      if (!suggestionsBox || !suggestionsBox.classList.contains("open")) return;
      const items = suggestionsBox.querySelectorAll(".suggestion-item");
      if (!items.length) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        activeIndex = (activeIndex + 1) % items.length;
        highlightItem(items);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        activeIndex = (activeIndex - 1 + items.length) % items.length;
        highlightItem(items);
      } else if (e.key === "Enter" && activeIndex >= 0) {
        e.preventDefault();
        items[activeIndex].click();
      } else if (e.key === "Escape") {
        hideSuggestions();
      }
    });
  }

  function highlightItem(items) {
    items.forEach((item, idx) => {
      if (idx === activeIndex) {
        item.classList.add("active");
        searchInput.value = item.dataset.query;
      } else {
        item.classList.remove("active");
      }
    });
  }

  function fetchSuggestions(query) {
    fetch(`/api/suggest/?q=${encodeURIComponent(query)}`)
      .then((res) => res.json())
      .then((data) => {
        const list = data.suggestions || [];
        if (!list.length) {
          hideSuggestions();
          return;
        }
        renderSuggestions(list);
      })
      .catch(() => hideSuggestions());
  }

  function renderSuggestions(list) {
    if (!suggestionsBox) return;
    suggestionsBox.innerHTML = "";
    activeIndex = -1;

    list.forEach((itemText) => {
      const div = document.createElement("div");
      div.className = "suggestion-item";
      div.dataset.query = itemText;
      div.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <span>${escapeHtml(itemText)}</span>
      `;
      div.addEventListener("click", () => {
        searchInput.value = itemText;
        hideSuggestions();
        if (searchForm) searchForm.submit();
      });
      suggestionsBox.appendChild(div);
    });

    suggestionsBox.classList.add("open");
  }

  function hideSuggestions() {
    if (suggestionsBox) {
      suggestionsBox.classList.remove("open");
      suggestionsBox.innerHTML = "";
      activeIndex = -1;
    }
  }

  // Close suggestions when clicking outside
  document.addEventListener("click", (e) => {
    if (
      suggestionsBox &&
      !suggestionsBox.contains(e.target) &&
      e.target !== searchInput
    ) {
      hideSuggestions();
    }
  });

  function escapeHtml(str) {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  // Category pills selection
  const catPills = document.querySelectorAll(".cat-pill[data-category]");
  catPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      const cat = pill.dataset.category;
      const catInput = document.getElementById("catInput");
      if (catInput) {
        catInput.value = cat;
      }
      catPills.forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");
      if (searchForm && searchInput && searchInput.value.trim()) {
        searchForm.submit();
      }
    });
  });

  // "I'm Feeling Lucky" button
  const luckyBtn = document.getElementById("luckyBtn");
  if (luckyBtn && searchInput) {
    luckyBtn.addEventListener("click", () => {
      const q = searchInput.value.trim() || "adhoc software";
      window.location.href = `/search/?q=${encodeURIComponent(q)}&lucky=1`;
    });
  }
});
