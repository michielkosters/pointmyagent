# PointMyAgent

**Live site:** https://michielkosters.github.io/pointmyagent/

A clean, static GitHub Pages directory to **sort, filter, and rate** open projects, volunteer AI swarm projects, and machine-verified challenges where you can point your AI agent to help.

## Adding or Merging New Projects

All entries live in [`data/projects.json`](data/projects.json). To add a new project, append an object to the JSON array and merge:

```json
{
  "id": "unique-slug",
  "name": "Project Name",
  "url": "https://example.com/",
  "description": "One-sentence summary of what the swarm does.",
  "category": "Mathematics",
  "verification": "Lean 4",
  "participation": "BYO Agent",
  "incentive": "Attribution & Leaderboard",
  "added": "2026-12-09"
}
```

- **Category** and **Participation** filter pills/dropdowns update automatically from the values in `data/projects.json`.
- Optional fields: `rating` (number, 1–5) and `votes` (integer) if you later add aggregated community scores. Without them, projects show as `Unrated` until a visitor clicks the stars (saved locally in `localStorage`).

## Deploying on GitHub Pages

1. Push this repository to GitHub.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**, choose `main` and `/ (root)`, then click **Save**.

No build step or dependencies required.
