const STORAGE_KEY_RATINGS = "pointmyagent_user_ratings_v1";
const STORAGE_KEY_THEME = "pointmyagent_theme_v1";

const state = {
  projects: [],
  search: "",
  category: "all",
  participation: "all",
  sortBy: "rating",
  sortDir: "desc",
  userRatings: loadUserRatings(),
  expandedIds: new Set(),
};

const els = {
  searchInput: document.getElementById("search-input"),
  participationFilter: document.getElementById("participation-filter"),
  sortSelect: document.getElementById("sort-select"),
  categoryPills: document.getElementById("category-pills"),
  tbody: document.getElementById("projects-tbody"),
  resultsCount: document.getElementById("results-count"),
  themeToggle: document.getElementById("theme-toggle"),
  submitBtn: document.getElementById("submit-btn"),
  headers: document.querySelectorAll(".projects-table th.sortable"),
};

function loadUserRatings() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY_RATINGS) || "{}");
  } catch {
    return {};
  }
}

function saveUserRatings() {
  try {
    localStorage.setItem(STORAGE_KEY_RATINGS, JSON.stringify(state.userRatings));
  } catch {
    // Ignore storage quota errors
  }
}

function initTheme() {
  const saved = localStorage.getItem(STORAGE_KEY_THEME);
  const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const theme = saved || (prefersDark ? "dark" : "light");
  document.documentElement.setAttribute("data-theme", theme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme");
  const next = current === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  try {
    localStorage.setItem(STORAGE_KEY_THEME, next);
  } catch {
    // Ignore
  }
}

function getEffectiveRating(project) {
  const baseRating = project.rating != null ? Number(project.rating) : null;
  const baseVotes = Number(project.votes) || 0;
  const userRating = state.userRatings[project.id] ?? null;

  if (baseRating !== null && baseVotes > 0) {
    if (userRating === null) {
      return { score: baseRating, votes: baseVotes, userRating: null };
    }
    const totalVotes = baseVotes + 1;
    const weighted = (baseRating * baseVotes + userRating) / totalVotes;
    return {
      score: Math.round(weighted * 10) / 10,
      votes: totalVotes,
      userRating,
    };
  }

  if (userRating !== null) {
    return { score: userRating, votes: 1, userRating };
  }

  return { score: null, votes: 0, userRating: null };
}

function getDomain(url) {
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function populateFilters() {
  const categories = ["all", ...new Set(state.projects.map((p) => p.category).filter(Boolean))];
  els.categoryPills.innerHTML = categories
    .map((cat) => {
      const label = cat === "all" ? "All" : cat;
      const active = state.category === cat ? "active" : "";
      return `<button type="button" class="pill ${active}" data-category="${escapeHtml(cat)}">${escapeHtml(label)}</button>`;
    })
    .join("");

  const participations = [...new Set(state.projects.map((p) => p.participation).filter(Boolean))];
  els.participationFilter.innerHTML =
    `<option value="all">All Participation</option>` +
    participations
      .map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`)
      .join("");
}

function getFilteredAndSorted() {
  const q = state.search.trim().toLowerCase();

  const filtered = state.projects.filter((p) => {
    if (state.category !== "all" && p.category !== state.category) return false;
    if (state.participation !== "all" && p.participation !== state.participation) return false;
    if (!q) return true;

    const haystack = [
      p.name,
      p.description,
      p.category,
      p.verification,
      p.participation,
      p.incentive,
      p.url,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return haystack.includes(q);
  });

  filtered.sort((a, b) => {
    const dir = state.sortDir === "asc" ? 1 : -1;
    if (state.sortBy === "rating") {
      const ra = getEffectiveRating(a).score ?? -1;
      const rb = getEffectiveRating(b).score ?? -1;
      return (ra - rb) * dir;
    }
    if (state.sortBy === "votes") {
      return (getEffectiveRating(a).votes - getEffectiveRating(b).votes) * dir;
    }
    if (state.sortBy === "added") {
      return String(a.added || "").localeCompare(String(b.added || "")) * dir;
    }
    return String(a[state.sortBy] || "").localeCompare(String(b[state.sortBy] || "")) * dir;
  });

  return filtered;
}

function renderTable() {
  const items = getFilteredAndSorted();
  const total = state.projects.length;
  els.resultsCount.textContent =
    items.length === total
      ? `Showing ${total} project${total === 1 ? "" : "s"}`
      : `Showing ${items.length} of ${total} projects`;

  els.headers.forEach((th) => {
    const key = th.getAttribute("data-sort");
    th.classList.toggle("sort-active", key === state.sortBy);
  });

  if (items.length === 0) {
    els.tbody.innerHTML = `
      <tr>
        <td colspan="6" class="empty-state">No projects match your current filters.</td>
      </tr>
    `;
    return;
  }

  els.tbody.innerHTML = items
    .map((p) => {
      const { score, votes, userRating } = getEffectiveRating(p);
      const displayStars = userRating || (score !== null ? Math.round(score) : 0);
      const starsHtml = [1, 2, 3, 4, 5]
        .map((n) => {
          const filled = n <= displayStars ? "filled" : "";
          return `<button type="button" class="star-btn ${filled}" data-project-id="${escapeHtml(p.id)}" data-star="${n}" title="Rate ${n} star${n > 1 ? "s" : ""}" aria-label="Rate ${escapeHtml(p.name)} ${n} out of 5">★</button>`;
        })
        .join("");

      const domain = getDomain(p.url);
      const isExpanded = state.expandedIds.has(p.id);
      const scoreText =
        score !== null
          ? `<strong>${score.toFixed(1)}</strong> (${votes})${userRating ? ` · You: ${userRating}★` : ""}`
          : "Unrated";

      return `
        <tr>
          <td class="project-cell">
            <div class="project-title-row">
              <a class="project-link" href="${escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(p.name)}</a>
              <span class="project-domain">${escapeHtml(domain)}</span>
            </div>
            <p class="project-desc ${isExpanded ? "expanded" : ""}" data-desc-id="${escapeHtml(p.id)}" title="${isExpanded ? "Click to collapse" : "Click to expand"}">${escapeHtml(p.description)}</p>
          </td>
          <td><span class="badge">${escapeHtml(p.category)}</span></td>
          <td>${escapeHtml(p.verification)}</td>
          <td>${escapeHtml(p.participation)}</td>
          <td>${escapeHtml(p.incentive)}</td>
          <td class="rating-cell">
            <div class="rating-wrap">
              <div class="stars">${starsHtml}</div>
              <span class="rating-score">${scoreText}</span>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

function bindEvents() {
  els.searchInput.addEventListener("input", (e) => {
    state.search = e.target.value;
    renderTable();
  });

  els.participationFilter.addEventListener("change", (e) => {
    state.participation = e.target.value;
    renderTable();
  });

  els.sortSelect.addEventListener("change", (e) => {
    const [sortBy, sortDir] = e.target.value.split("-");
    state.sortBy = sortBy;
    state.sortDir = sortDir;
    renderTable();
  });

  els.categoryPills.addEventListener("click", (e) => {
    const btn = e.target.closest(".pill");
    if (!btn) return;
    state.category = btn.getAttribute("data-category");
    populateFilters();
    els.participationFilter.value = state.participation;
    renderTable();
  });

  els.headers.forEach((th) => {
    th.addEventListener("click", () => {
      const key = th.getAttribute("data-sort");
      if (state.sortBy === key) {
        state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
      } else {
        state.sortBy = key;
        state.sortDir = key === "rating" ? "desc" : "asc";
      }
      renderTable();
    });
  });

  els.tbody.addEventListener("click", (e) => {
    const descEl = e.target.closest(".project-desc");
    if (descEl) {
      const id = descEl.getAttribute("data-desc-id");
      if (state.expandedIds.has(id)) {
        state.expandedIds.delete(id);
      } else {
        state.expandedIds.add(id);
      }
      descEl.classList.toggle("expanded");
      descEl.title = descEl.classList.contains("expanded")
        ? "Click to collapse"
        : "Click to expand";
      return;
    }

    const starBtn = e.target.closest(".star-btn");
    if (!starBtn) return;
    const projectId = starBtn.getAttribute("data-project-id");
    const star = Number(starBtn.getAttribute("data-star"));
    if (state.userRatings[projectId] === star) {
      delete state.userRatings[projectId];
    } else {
      state.userRatings[projectId] = star;
    }
    saveUserRatings();
    renderTable();
  });

  els.themeToggle.addEventListener("click", toggleTheme);
}

function detectGitHubRepoUrl() {
  const host = window.location.hostname;
  if (!host.endsWith(".github.io")) return null;
  const owner = host.replace(".github.io", "");
  const parts = window.location.pathname.split("/").filter(Boolean);
  const repo = parts[0] || `${owner}.github.io`;
  return `https://github.com/${owner}/${repo}/edit/main/data/projects.json`;
}

async function init() {
  initTheme();
  bindEvents();

  const ghEditUrl = detectGitHubRepoUrl();
  if (ghEditUrl) {
    els.submitBtn.href = ghEditUrl;
  }

  try {
    const res = await fetch("data/projects.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.projects = await res.json();
    populateFilters();
    renderTable();
  } catch (err) {
    els.resultsCount.textContent = "Failed to load projects";
    els.tbody.innerHTML = `
      <tr>
        <td colspan="6" class="empty-state">
          Could not load <code>data/projects.json</code>.
        </td>
      </tr>
    `;
  }
}

init();
