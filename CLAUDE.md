# Content Automation

A local site where Mayank's Medium ideas and articles are saved. Claude writes in chat and saves
straight into `content/`; the site at http://localhost:4417 updates on its own. X, Instagram and
YouTube come later.

## How the work goes
1. Talk through ideas. Ideas live in `content/ideas.json` and are called by number ("write 12").
2. Before writing, read that idea's `notes`, then ask the questions in `ask` that the notes don't answer.
3. Write the article and save it as `content/articles/<slug>.md`.
4. Mayank reads and edits it on the site, copies it into Medium and presses publish.

Never publish to Medium, and never mark an article as posted: that button is the owner's.

## Writing an article
- True, first-hand and specific. Use only facts from the notes, the chat or the project's own files.
  Never invent numbers, users, quotes, feelings or results. If something is missing, ask.
- Leave out private things: client names, team internals, keys, anything from a project marked `check`
  unless the owner says the team is fine with it.
- Plain words, short paragraphs, 4 to 7 minutes. Open with the moment something happened, not background.
- Titles say what happened, with a real number if there is one. No tabloid headlines.
- Medium supports headings (## and ###), bold, italic, links, quotes, lists and code. It has no tables.
- Where a picture would help, write `![what the picture should show](add-image)`.

## Article file
```
---
title: "..."
subtitle: "..."
tags: ["Up to five", "Medium topics"]
status: "draft"
idea: 12
disclosure: true
created: "2026-12-26T12:00:00.000Z"
updated: "2026-12-26T12:00:00.000Z"
---

Body in Markdown, without the title.
```
- File name: lowercase letters, numbers and single hyphens.
- `idea` links it to the idea, which then shows as Written.
- The AI note at the top comes from `content/settings.json`; don't repeat it in the body.
- When changing an existing article, read the file first. The owner may have edited it on the site.

## Adding ideas
Add to `content/ideas.json` with the next free `n`. Never renumber. Fields: `n, title, project, type,
angle, why, ask[], notes, status`, plus `top: true` for strong ones and `check: "reason"` when
someone else's permission is needed.

## Code
Node 22+, no packages to install. `server.mjs` (site and API), `lib/store.mjs` (files),
`lib/reminder.mjs` and `scripts/` (Windows reminder), `public/` (the pages).
Run with `npm run dev`, test with `npm test`. How it fits together: `docs/ARCHITECTURE.md`. Goals and
roadmap: `docs/VISION.md`. Platform rules: `docs/PLATFORMS.md`. Update these when the code changes.

The GitHub repository is public and `content/` is left out of it. Never commit anything from `content/`
unless the owner asks for it. Put sample data in `content.example/` instead.
