# Architecture

A small Node server, a folder of files, and Claude Code writing into that folder. There's no database, no
build step, no installed packages and no AI service called from the site.

## The big picture

```mermaid
flowchart TB
  subgraph Writing
    You((You)) <-->|discuss ideas| CC[Claude Code]
  end
  subgraph Files[content folder]
    I["ideas.json"]
    A["articles/*.md"]
    S["settings.json"]
    T["trash/"]
  end
  subgraph Site
    SV["server.mjs"] --> ST["lib/store.mjs"]
    B["Browser: public/app.js"]
  end
  subgraph Reminder
    W[Windows Task Scheduler] --> RM["scripts/remind.mjs"]
  end
  CC -->|writes| Files
  ST <-->|reads and saves| Files
  Files -->|change noticed| SV
  B <-->|HTTP and live updates| SV
  RM --> ST
  You <--> B
  B -.->|copy and paste| M[Medium]
```

The **files are the only shared state**. Claude Code, the site and the reminder never talk to each other
about articles directly. Each one reads and writes the same folder, so any of them can be closed, replaced
or fixed without the others noticing.

## Parts

| File | Job |
|---|---|
| `server.mjs` | Serves the pages, answers the API, watches `content/` and tells open pages when it changes |
| `lib/store.mjs` | All reading and saving of ideas, articles and settings |
| `lib/reminder.mjs` | Chooses the reminder text, switches the Windows task on and off, sends the reminder |
| `scripts/remind.mjs` | What Windows runs each day |
| `scripts/schedule.ps1` | Creates, removes or checks the scheduled task |
| `scripts/toast.ps1` | Shows a Windows notification, or reports that they're switched off |
| `public/app.js` | The whole interface, with addresses such as `#/ideas/12` and `#/articles/my-post` |
| `public/vendor/marked.js` | Turns Markdown into HTML |
| `Start.cmd` | Double-click launcher |
| `CLAUDE.md` | Instructions Claude Code reads when it opens this folder |

## Data

### Ideas: `content/ideas.json`

A list of ideas, each with a number that never changes, so "write 12" always means the same one.

| Field | Meaning |
|---|---|
| `n` | The idea's number |
| `title` | Working title |
| `project`, `type` | Used for filtering, for example `Side project` and `Build story` |
| `angle` | The story in a sentence or two |
| `why` | Why people might read it |
| `ask` | Questions only the owner can answer |
| `notes` | The owner's rough notes |
| `status` | `new`, `picked` or `skipped` |
| `top` | Optional. `true` for the strongest ideas |
| `check` | Optional. Whose permission is needed before posting |

"Written" and "Posted" aren't stored on the idea. They're worked out from the article that points to it, so
the two can't disagree.

### Articles: `content/articles/<slug>.md`

Markdown with a short header. The file name is the article's ID: lowercase letters, numbers and single hyphens.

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

`postedAt` and `url` are added when it's marked as posted. `disclosure` decides whether the AI note is shown
at the top. The reader also accepts files written by hand, with plain values, no header or Windows line endings.

```mermaid
stateDiagram-v2
  [*] --> draft: written
  draft --> ready: ready to post
  ready --> draft: not yet
  draft --> posted: mark as posted
  ready --> posted: mark as posted
  posted --> draft: move back
```

Any article can also be moved to `content/trash/`. The site never deletes one for good.

### Settings: `content/settings.json`

The reminder time and the wording of the AI note. It's created the first time a setting changes. Until then
the defaults in `lib/store.mjs` apply.

## What happens when

### Claude writes an article

```mermaid
sequenceDiagram
  participant You
  participant Claude as Claude Code
  participant Files as content folder
  participant Server
  participant Page
  You->>Claude: write idea 12
  Claude->>Files: read the idea and its notes
  Claude->>You: what's missing?
  You->>Claude: answers
  Claude->>Files: save articles/slug.md
  Files-->>Server: a file changed
  Server-->>Page: change (server-sent event)
  Page->>Server: GET /api/state
  Page->>You: the draft is there
```

### You and Claude edit the same article

Every article is sent with a `version`, a short fingerprint of the file. When the page saves, it sends back the
version it started from. If the file has changed since, the server answers `409` and the page asks whether to
load the other version or keep yours. Nothing is overwritten silently.

### The daily reminder

1. The switch creates a Windows scheduled task called `Content Automation reminder`.
2. At the chosen time, Windows runs `scripts/remind.mjs` without a window. If the PC was off, it runs when it can.
3. If something was already posted today, it stops there.
4. If the site is closed, it starts it.
5. It suggests the most finished thing: a ready article, then a draft, then a picked idea.
6. It shows a notification. If notifications are off, it opens the site in the browser.
7. It writes the result to `reminder.log`.

## API

Everything is JSON under `/api`. Errors look like `{ "error": "message people can read" }`.

| Request | Does |
|---|---|
| `GET /ping` | Confirms this is Content Automation |
| `GET /state` | Ideas, article list, settings and the last 14 days |
| `GET /events` | Live stream that sends a message when a file changes |
| `POST /ideas` | Adds an idea: `{ title, notes }` |
| `PATCH /ideas/:n` | Changes `status`, `title`, `angle` or `notes` |
| `POST /articles` | Creates an empty article: `{ title, idea }` |
| `GET /articles/:id` | One article with its text and `version` |
| `PUT /articles/:id` | Saves changes. Send `version` to be protected from clashes |
| `DELETE /articles/:id` | Moves it to the trash |
| `POST /articles/:id/posted` | Marks it as posted: `{ url }` |
| `PUT /settings` | Changes `reminderTime` or `disclosure` |
| `GET /reminder` | Whether the reminder is on, and whether notifications work |
| `PUT /reminder` | Switches it: `{ on: true }` |
| `POST /reminder/test` | Shows a reminder now |

## Keeping it safe

- **Only this PC can reach it.** The server listens on `127.0.0.1`.
- **Other websites can't use it.** Requests must name this address in the `Host` header, and changes must be
  sent as JSON, which a page on another site can't do without permission.
- **Articles can't run code.** Raw HTML is shown as text, and only `http`, `https` and `mailto` links work.
- **File names can't escape the folder.** IDs are checked against a strict pattern before touching the disk.
- **Saves are all or nothing.** Text goes to a temporary file that then replaces the real one, one save at a time.
- **Broken files are left alone.** If `ideas.json` has a typo, the site says so and doesn't save over it.
- **There are no secrets.** The project uses no passwords, tokens or API keys.

## Why it's built this way

| Choice | Reason | What it costs |
|---|---|---|
| Files instead of a database | Claude Code can write them directly, and you can read and back them up | Not suited to thousands of articles or several users |
| Claude Code writes, not the server | The discussion is where the good details come out, and no API key is needed | You need Claude Code open to get an article |
| You press publish | Medium gives out no new API keys and doesn't allow automated posting | A minute of copying and pasting per post |
| No packages | Nothing to install, update or break | A few things are written by hand |
| Windows Task Scheduler | Works while the site is closed | The reminder is Windows only |
| Runs on your PC only | Private, free and simple | Not reachable from your phone |

## Tests

`npm test` runs `test/store.test.mjs`. It covers saving and loading, clashing edits, posting, duplicate titles,
simultaneous saves, unsafe file names, the trash, broken files and the reminder text. It uses temporary folders
and never touches `content/`. The pages and the Windows scripts have no automatic tests and were checked by hand.

## Known limits

- The reminder always uses port 4417 and the `content` folder. It ignores `PORT` and `CONTENT_DIR`.
- `--open` and the reminder only work on Windows.
- Pictures aren't stored. Articles mark where one should go, and you add it in Medium.
- Pasting into Medium's editor and the Windows notification itself still need a real-life check.

## Adding the next platform

This is a proposal, and none of it is built yet.

- Give each platform its own folder and file format, for example `content/x/`. A post on X isn't a short article.
- Let a post point to the article it came from, the way an article points to its idea.
- Keep the same path everywhere: draft, ready, posted.
- Put each platform's posting code in its own file under `lib/`, and only call it after the owner approves.
- Once a platform needs a key, keep it outside the repository and out of `content/`.
