// Starts Antigravity with a private debugging pipe (no network port) and adds
// snowcat.css + snowcat.js to its main window. Editing either file updates the open window.
import { spawn } from 'node:child_process';
import { readFileSync, watch } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
// Set ANTIGRAVITY_APP if yours lives somewhere else.
const APP = process.env.ANTIGRAVITY_APP || '/Applications/Antigravity.app/Contents/MacOS/Antigravity';

const app = spawn(APP, ['--remote-debugging-pipe'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const [, , , toApp, fromApp] = app.stdio;
const pending = new Map();
const pages = new Map(); // sessionId -> id of the script registered for reloads
let lastId = 0;

function call(method, params = {}, sessionId) {
  const id = ++lastId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    toApp.write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  });
}

const read = (name) => readFileSync(join(HERE, name), 'utf8');

function payload() {
  return `(() => { if (window.top !== window) return;
    const css = ${JSON.stringify(read('snowcat.css'))};
    const run = () => {
      let s = document.getElementById('snowcat-css');
      if (!s) { s = document.createElement('style'); s.id = 'snowcat-css'; document.head.append(s); }
      s.textContent = css;
      ${read('snowcat.js').replace('__SNOWCAT_SVG__', () => JSON.stringify(read('cat.svg')))}
    };
    document.head && document.body ? run() : addEventListener('DOMContentLoaded', run, { once: true });
  })()`;
}

// Only the app's own UI. Its address is the first local page with a start token;
// pages opened in the built-in browser, local dev servers included, never match.
let origin;
function isAppWindow(t) {
  if (t.type !== 'page') return false;
  origin ??= t.url.match(/^(http:\/\/127\.0\.0\.1:\d+)\/#t=/)?.[1];
  return Boolean(origin) && t.url.startsWith(origin + '/');
}

async function inject(sessionId) {
  const source = payload();
  const old = pages.get(sessionId);
  if (old) await call('Page.removeScriptToEvaluateOnNewDocument', { identifier: old }, sessionId);
  const { identifier } = await call('Page.addScriptToEvaluateOnNewDocument', { source }, sessionId);
  pages.set(sessionId, identifier);
  const r = await call('Runtime.evaluate', { expression: source }, sessionId);
  if (r.exceptionDetails) console.error('snowcat.js failed:', r.exceptionDetails.exception?.description);
}

const attached = new Map(); // targetId -> sessionId
async function consider(t) {
  if (!isAppWindow(t) || attached.has(t.targetId)) return;
  attached.set(t.targetId, null);
  const { sessionId } = await call('Target.attachToTarget', { targetId: t.targetId, flatten: true });
  attached.set(t.targetId, sessionId);
  await call('Page.enable', {}, sessionId);
  await inject(sessionId);
}

const quiet = (e) => console.error('injection skipped:', e.message);
let buffer = '';
fromApp.setEncoding('utf8');
fromApp.on('data', (chunk) => {
  const parts = (buffer + chunk).split('\0');
  buffer = parts.pop();
  for (const raw of parts) {
    const m = JSON.parse(raw);
    if (m.id) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      m.error ? p?.reject(new Error(m.error.message)) : p?.resolve(m.result);
    } else if (m.method === 'Target.targetCreated' || m.method === 'Target.targetInfoChanged') {
      consider(m.params.targetInfo).catch(quiet);
    } else if (m.method === 'Target.targetDestroyed') {
      attached.delete(m.params.targetId);
    } else if (m.method === 'Target.detachedFromTarget') {
      pages.delete(m.params.sessionId);
    }
  }
});
toApp.on('error', () => {});

let timer;
watch(HERE, (_, file) => {
  if (file !== 'snowcat.css' && file !== 'snowcat.js') return;
  clearTimeout(timer);
  timer = setTimeout(() => { for (const s of pages.keys()) inject(s).catch(quiet); }, 150);
});

app.on('error', (e) => { console.error('Could not start Antigravity:', e.message); process.exit(1); });
app.on('exit', (code) => { process.exit(code ?? 0); });
call('Target.setDiscoverTargets', { discover: true }).catch(quiet);
