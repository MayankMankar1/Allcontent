// Run once a day by Windows. Shows a notification unless something was already posted today.
import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore } from '../lib/store.mjs';
import { sendReminder } from '../lib/reminder.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'http://localhost:4417';
const alive = () => fetch(`${SITE}/api/ping`).then((r) => r.ok).catch(() => false);
// Nobody sees this script's window, so it leaves a note about its last run.
const note = (text) => writeFile(path.join(ROOT, 'reminder.log'), `${new Date().toISOString()} ${text}\n`);

try {
  const state = await createStore(path.join(ROOT, 'content')).getState();
  if (state.postedToday) await note('skipped: already posted today');
  else {
    // Start the site if it's closed, so clicking the notification has something to open.
    const wasRunning = await alive();
    if (!wasRunning) {
      spawn(process.execPath, [path.join(ROOT, 'server.mjs')], { cwd: ROOT, detached: true, stdio: 'ignore', windowsHide: true }).unref();
      for (let i = 0; i < 40 && !(await alive()); i++) await new Promise((r) => setTimeout(r, 250));
    }
    const how = await sendReminder(state, SITE);
    await note(`sent as ${how} (${wasRunning ? 'site was open' : 'started the site'})`);
  }
} catch (err) {
  await note(`failed: ${err.stack}`);
  process.exitCode = 1;
}
