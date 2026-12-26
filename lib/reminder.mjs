// The daily reminder is a Windows scheduled task, so it works even when the site is closed.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const SCRIPTS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts');
const REMIND = path.resolve(SCRIPTS, 'remind.mjs');

const powershell = (script, args, env = {}) =>
  run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(SCRIPTS, script), ...args],
    { windowsHide: true, timeout: 30_000, env: { ...process.env, ...env } });

export async function reminderStatus() {
  if (process.platform !== 'win32') return { on: false, supported: false };
  const [task, toasts] = await Promise.all([
    powershell('schedule.ps1', ['-Mode', 'status', '-Script', REMIND]),
    powershell('toast.ps1', [], { TOAST_CHECK: '1' }),
  ]);
  return { supported: true, on: task.stdout.trim() === 'on', notifications: toasts.stdout.trim() === 'allowed' };
}

export async function setReminder(on, time) {
  if (process.platform !== 'win32') throw new Error('The daily reminder only works on Windows.');
  await powershell('schedule.ps1', ['-Mode', on ? 'on' : 'off', '-Time', time, '-Node', process.execPath, '-Script', REMIND]);
  return reminderStatus();
}

export function reminderText(state) {
  const ready = state.articles.filter((a) => a.status === 'ready');
  const drafts = state.articles.filter((a) => a.status === 'draft');
  if (ready.length) return { title: 'Time to post on Medium', body: `Ready to go: ${ready.at(-1).title}` };
  if (drafts.length) return { title: 'Nothing posted yet today', body: `Finish this draft: ${drafts[0].title}` };
  const idea = state.ideas.find((i) => i.status === 'picked' && !i.article);
  if (idea) return { title: 'Nothing posted yet today', body: `Ask Claude to write idea ${idea.n}: ${idea.title}` };
  return { title: 'Nothing posted yet today', body: 'Pick an idea and ask Claude to write it.' };
}

export async function sendReminder(state, url, { force = false } = {}) {
  if (state.postedToday && !force) return false;
  const { title, body } = reminderText(state);
  const { stdout } = await powershell('toast.ps1', [], { TOAST_TITLE: title, TOAST_BODY: body, TOAST_URL: url });
  if (stdout.trim() === 'shown') return 'notification';
  // Notifications are off on this PC, so open the site itself.
  await run('cmd', ['/c', 'start', '', url], { windowsHide: true });
  return 'browser';
}
