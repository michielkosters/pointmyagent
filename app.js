const STORAGE_KEY_THEME = "pointmyagent_theme_v1";
const DEFAULT_GITHUB_REPO = "michielkosters/pointmyagent";

const state = {
  projects: [],
  issueVotes: {},
  votesLoaded: false,
  search: "",
  category: "all",
  participation: "all",
  sortBy: "votes",
  sortDir: "desc",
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
      const pressed = state.category === cat ? "true" : "false";
      return `<button type="button" class="pill ${active}" data-category="${escapeHtml(cat)}" aria-pressed="${pressed}">${escapeHtml(label)}</button>`;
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
    if (state.sortBy === "votes") {
      const va = getProjectVotes(a) ?? -1;
      const vb = getProjectVotes(b) ?? -1;
      return (va - vb) * dir;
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
    const isActive = key === state.sortBy;
    th.classList.toggle("sort-active", isActive);
    th.classList.toggle("sort-desc", isActive && state.sortDir === "desc");
    th.setAttribute("aria-sort", isActive ? (state.sortDir === "asc" ? "ascending" : "descending") : "none");
  });

  if (items.length === 0) {
    els.tbody.innerHTML = `
      <tr>
        <td colspan="6" class="empty-state">
          No projects match your current filters.
          <button type="button" id="reset-filters-btn" class="btn btn-ghost" style="margin-left: 0.5rem;">Reset filters</button>
        </td>
      </tr>
    `;
    return;
  }

  const repo = getGitHubRepoSlug();
  els.tbody.innerHTML = items
    .map((p) => {
      const domain = getDomain(p.url);
      const isExpanded = state.expandedIds.has(p.id);
      let votesHtml = `<span class="vote-muted">—</span>`;
      if (p.issue) {
        const issueUrl = `https://github.com/${repo}/issues/${p.issue}`;
        const count = getProjectVotes(p);
        const label = state.votesLoaded && count !== null ? count : "Vote";
        votesHtml = `<a class="vote-btn" href="${escapeHtml(issueUrl)}" target="_blank" rel="noopener noreferrer" title="Open GitHub Issue #${escapeHtml(p.issue)} and react 👍 to vote">👍 <span>${escapeHtml(label)}</span></a>`;
      }

      return `
        <tr>
          <td class="votes-cell" data-label="Votes">${votesHtml}</td>
          <td class="project-cell">
            <div class="project-title-row">
              <a class="project-link" href="${escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(p.name)}</a>
              <span class="project-domain">${escapeHtml(domain)}</span>
            </div>
            <p class="project-desc ${isExpanded ? "expanded" : ""}" data-desc-id="${escapeHtml(p.id)}" aria-expanded="${isExpanded ? "true" : "false"}" title="${isExpanded ? "Click to collapse" : "Click to expand"}">${escapeHtml(p.description)}</p>
          </td>
          <td data-label="Category"><span class="badge">${escapeHtml(p.category)}</span></td>
          <td data-label="Verification">${escapeHtml(p.verification)}</td>
          <td data-label="Participation">${escapeHtml(p.participation)}</td>
          <td data-label="Incentive">${escapeHtml(p.incentive)}</td>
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
        state.sortDir = key === "votes" ? "desc" : "asc";
      }
      const match = `${state.sortBy}-${state.sortDir}`;
      if ([...els.sortSelect.options].some((o) => o.value === match)) {
        els.sortSelect.value = match;
      }
      renderTable();
    });
  });

  els.tbody.addEventListener("click", (e) => {
    const resetBtn = e.target.closest("#reset-filters-btn");
    if (resetBtn) {
      state.search = "";
      state.category = "all";
      state.participation = "all";
      els.searchInput.value = "";
      populateFilters();
      els.participationFilter.value = "all";
      renderTable();
      return;
    }

    const descEl = e.target.closest(".project-desc");
    if (descEl) {
      const id = descEl.getAttribute("data-desc-id");
      if (state.expandedIds.has(id)) {
        state.expandedIds.delete(id);
      } else {
        state.expandedIds.add(id);
      }
      const expanded = descEl.classList.toggle("expanded");
      descEl.setAttribute("aria-expanded", expanded ? "true" : "false");
      descEl.title = expanded ? "Click to collapse" : "Click to expand";
    }
  });

  els.themeToggle.addEventListener("click", toggleTheme);
}

function getGitHubRepoSlug() {
  const host = window.location.hostname;
  if (!host.endsWith(".github.io")) return DEFAULT_GITHUB_REPO;
  const owner = host.replace(".github.io", "");
  const parts = window.location.pathname.split("/").filter(Boolean);
  const repo = parts[0] || `${owner}.github.io`;
  return `${owner}/${repo}`;
}

function getProjectVotes(project) {
  if (!project.issue) return null;
  const info = state.issueVotes[project.issue];
  if (!info) return null;
  if (info.title !== project.name) return null;
  return info.votes;
}

async function fetchIssueVotes(repo) {
  const owner = repo.split("/")[0];
  try {
    const res = await fetch(
      `https://api.github.com/repos/${repo}/issues?labels=project&state=open&per_page=100`,
      { headers: { Accept: "application/vnd.github+json" } }
    );
    if (!res.ok) return;
    const issues = await res.json();
    for (const issue of issues) {
      if (!issue || typeof issue.number !== "number") continue;
      const author = issue.user?.login;
      if (author !== owner && author !== "github-actions[bot]") continue;
      state.issueVotes[issue.number] = {
        votes: issue.reactions?.["+1"] ?? 0,
        title: issue.title,
      };
    }
    state.votesLoaded = true;
  } catch {
    // Graceful fallback if GitHub API is unreachable or rate-limited
  }
}

async function init() {
  initTheme();
  bindEvents();

  const repo = getGitHubRepoSlug();
  els.submitBtn.href = `https://github.com/${repo}/edit/main/data/projects.json`;

  try {
    const res = await fetch("data/projects.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.projects = await res.json();
    populateFilters();
    renderTable();

    await fetchIssueVotes(repo);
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
