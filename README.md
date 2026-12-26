# Content Automation

One place on your own PC where ideas become finished posts. You talk through an idea with Claude,
Claude writes the article, it appears here, and you press publish.

**Medium works today. X, Instagram and YouTube are planned.**

![The Ideas page, with example ideas and one open](docs/images/ideas.png)

- [Why it exists](#why-it-exists)
- [How it works](#how-it-works)
- [Start it](#start-it)
- [Using it](#using-it)
- [How it's built](#how-its-built)
- [What's done and what's next](#whats-done-and-whats-next)
- [Your content stays private](#your-content-stays-private)
- [Working on the code](#working-on-the-code)

More detail: [Vision](docs/VISION.md) · [Architecture](docs/ARCHITECTURE.md) · [Platform rules](docs/PLATFORMS.md)

## Why it exists

Building things is the fun part. Writing about them is the part that gets skipped. Good stories stay in
old project folders because each one needs an idea, a draft, a place to keep it and a reason to post today.

This tool takes over everything except the two parts that need a person: **knowing what really happened**,
and **deciding to publish it**.

The long-term goal is one platform for every channel. Medium comes first, then X, Instagram and YouTube.
Read the full [vision](docs/VISION.md).

## How it works

1. **Pick an idea** and add rough notes.
2. **Claude asks** what only you know.
3. **Claude writes the article**, and it appears on the site by itself.
4. **You read it** and change what you like.
5. **You paste it into Medium** and press publish.
6. **Mark it as posted**, and today's square turns green.

If nothing is posted by the time you choose, a daily reminder suggests what to finish.

The site doesn't call any AI service. [Claude Code](https://claude.com/claude-code), opened in this folder,
does the writing and saves plain files. The site watches those files and updates by itself.

You press publish yourself on purpose. Medium has stopped giving out new API keys, and its rules don't
allow automated posting. See [platform rules](docs/PLATFORMS.md).

## Start it

You need Windows and [Node.js](https://nodejs.org) 22 or newer. There are no packages to install.

1. Get the code:

   ```powershell
   git clone https://github.com/MayankMankar1/Allcontent.git
   ```

2. Optional: to start with a few example ideas, copy the `content.example` folder and name the copy
   `content`. Do this before the first start.
3. Double-click `Start.cmd`. It opens http://localhost:4417. Keep the small black window open while you use it.

On a Mac or Linux, `npm run dev` should run the site without the reminder, but nobody has tested that.

## Using it

**Ideas.** Each idea has a story, a reason it could work, and questions only you can answer. Pick the ones
you like and write rough notes. You can filter by project, or add your own.

**Get an article.** Press **Copy request for Claude** and paste it into Claude Code, or just say
"write idea 12". Claude reads your notes, asks what's missing, and saves the draft. The writing rules are
in [CLAUDE.md](CLAUDE.md). The main one: only true facts, never invented numbers, quotes or feelings.

**Post it.** Open the article and follow the four steps on the right: open Medium, copy the title, copy the
article, then paste the link back to mark it as posted.

![An article with the four posting steps beside it](docs/images/article.png)

**AI note.** Articles start with a line saying AI helped, because Medium limits stories that hide it. You
can turn it off for a single article.

**Daily reminder.** Choose a time in the bottom left and switch it on. It works while the site is closed and
skips days when you've already posted. If Windows notifications are off, it opens the site in your browser.

## How it's built

```mermaid
flowchart TB
  subgraph PC[Your PC]
    CC[Claude Code] -->|writes| F[(content folder<br>JSON and Markdown)]
    S[server.mjs] <-->|reads and saves| F
    F -->|file changed| S
    B[Browser] <-->|localhost:4417| S
    T[Windows Task Scheduler] --> R[remind.mjs]
    R -->|reads| F
    R -->|notification or browser| B
  end
  B -.->|you copy and paste| M[Medium]
```

| Part | What it does |
|---|---|
| `server.mjs` | The site and its API. Plain Node, only reachable from your own PC |
| `lib/store.mjs` | Reads and saves ideas, articles and settings as files |
| `lib/reminder.mjs`, `scripts/` | The daily Windows reminder |
| `public/` | The pages: plain HTML, CSS and JavaScript, with no build step |
| `content/` | Your ideas and articles. Private, and not in this repository |
| `content.example/` | Example ideas and an article to try it with |
| `CLAUDE.md` | How Claude should write articles and look after this project |
| `test/` | Automatic tests |

The [architecture page](docs/ARCHITECTURE.md) covers the file formats, the API, how clashing edits are
handled, and why each choice was made.

## What's done and what's next

| Stage | Status |
|---|---|
| **1. Medium:** ideas, drafts, copy and paste, daily reminder | Built |
| **2. X:** short posts, ideally made from the articles | Planned |
| **3. Instagram:** a posting reminder first | Planned |
| **4. YouTube:** starting with one channel | Planned |

Two things in stage 1 still need a real-life check: pasting into Medium's editor, and the Windows
notification itself. So far only the reminder's browser fallback has been seen working.

## Your content stays private

This repository is public, so the `content` folder is left out of it by `.gitignore`. Your ideas, notes and
unfinished drafts stay on your PC. That also means **GitHub is not a backup of them**. Copy the `content`
folder somewhere safe now and then.

The site only answers requests from your own computer, and it doesn't need any passwords or API keys.

## Working on the code

```powershell
npm run dev
```

```powershell
npm test
```

`npm run dev` starts the site without opening a browser. `PORT` and `CONTENT_DIR` change the port and the
content folder, which is handy for trying things without touching your own articles.

## Licence

No licence has been chosen yet, so normal copyright applies. The Markdown reader in `public/vendor` is
[marked](https://github.com/markedjs/marked), used under [its own licence](public/vendor/marked.LICENSE).
