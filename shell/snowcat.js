/* Context comes from the app's memory. Limits use the app's own read-only call: at start,
   when the panel opens, and every 5 minutes. Nothing here changes settings. */
globalThis.__snowcat?.stop();
const CAT = __SNOWCAT_SVG__;
const fiberKey = (el) => Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
const box = () => document.querySelector('[data-testid="agent-input-box"]');
const num = (v) => (v == null ? 0 : Number(v));
const compact = (n) => (n >= 1e6 ? (n / 1e6).toFixed(n % 1e6 ? 1 : 0) + 'M' : n >= 1000 ? Math.round(n / 1000) + 'k' : String(n));
const tone = (used) => (used >= 90 ? '#ff7a70' : used >= 75 ? '#f2c063' : '');
let store, chats, cloud, agent, open, quota, askedAt = 0;

function connect() {
  if (store && chats && cloud && agent) return;
  const el = box();
  for (let f = el && el[fiberKey(el)]; f && !(store && chats && cloud && agent); f = f.return) {
    if (f.memoizedProps?.store?.getState) store ??= f.memoizedProps.store;
    for (let d = f.dependencies?.firstContext; d; d = d.next) {
      const v = d.memoizedValue;
      if (v?.getAgentStates && v.peek) chats ??= v;
      if (typeof v?.updateConversationAnnotations === 'function') agent ??= v;
      if (v?.core?.cloudCodeService?.retrieveUserQuotaSummary) cloud ??= v.core.cloudCodeService;
    }
  }
}

function context() {
  const id = location.pathname.split('/c/')[1]?.split('/')[0];
  const u = id && chats?.peek(id)?.getState?.()?.contextWindowUsage;
  const max = num(u?.maxContextTokens), used = num(u?.estimatedTokensUsed);
  if (!max || !used) return null;
  const groups = (u.tokenGroups || []).map((g) => ({ name: g.name, n: num(g.numTokens) })).filter((g) => g.n > 0).sort((a, b) => b.n - a.n);
  return { used, max, pct: Math.min(100, (used / max) * 100), groups };
}

function limits() {
  const seen = store?.getState().modelQuotaApi?.queries?.all;
  const fresh = seen?.data?.groups && (seen.fulfilledTimeStamp || 0) > (quota?.at || 0) ? seen.data.groups : quota?.groups;
  return (fresh || []).map((g) => ({
    name: g.displayName,
    items: g.buckets.filter((b) => !b.disabled).map((b) => {
      const v = b.remaining;
      const left = v?.case === 'remainingFraction' ? num(v.value) : null;
      return { window: b.window, used: left == null ? null : Math.round((1 - left) * 100), reset: num(b.resetTime?.seconds) * 1000 };
    }).filter((b) => b.used != null).sort((a, b) => (a.window === '5h' ? -1 : 1)),
  })).filter((g) => g.items.length);
}

const modelName = () => box()?.querySelector('[data-testid="model-selector-trigger"]')?.textContent || '';
const fullest = (g) => Math.max(...g.items.map((x) => x.used));

// The group of the selected model goes first. Groups are matched by the names in their title ("Claude and GPT models").
function ranked() {
  const groups = limits(), model = modelName().toLowerCase();
  const current = groups.find((g) => g.name.toLowerCase().split(/\W+/).some((w) => w.length > 2 && w !== 'and' && !w.startsWith('model') && model.includes(w)));
  return { current, all: current ? [current, ...groups.filter((g) => g !== current)] : [...groups].sort((a, b) => fullest(b) - fullest(a)) };
}

async function refresh(maxAge) {
  // Right after launch the app may not be signed in yet, so an unanswered call is retried soon.
  if (!cloud || Date.now() - askedAt < (quota ? maxAge : 1e4)) return;
  askedAt = Date.now();
  try {
    const r = await cloud.retrieveUserQuotaSummary(false);
    const groups = (r?.response || r?.quotaSummary || r)?.groups;
    if (!groups) return;
    quota = { groups, at: Date.now() };
    if (open?.name === 'limits') open.pop.replaceChildren(...views.limits());
  } catch (e) { console.warn('[snowcat] limits', e); }
}

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const row = (a, b) => { const r = el('div', 'sc-row'); r.append(el('span', '', a), el('span', '', b)); return r; };
const bar = (used) => {
  const b = el('div', 'sc-bar'), i = el('i');
  i.style.width = Math.max(used ? 1 : 0, used) + '%';
  if (tone(used)) i.style.background = tone(used);
  b.append(i);
  return b;
};

function resetText(ms) {
  if (!ms) return '';
  const d = new Date(ms), time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return ms - Date.now() < 864e5 ? `resets at ${time}` : `resets ${d.toLocaleDateString('en', { weekday: 'short' })}, ${time}`;
}

const views = {
  context() {
    const c = context(), s = el('section');
    s.append(el('h4', '', 'Chat context'));
    if (!c) { s.append(el('div', '', 'Shows up after the first reply in a chat.')); return [s]; }
    s.append(el('div', 'sc-big', `${Math.round(c.pct)}% used`), bar(c.pct),
      row('Used', c.used.toLocaleString('en')), row('Left', Math.max(0, c.max - c.used).toLocaleString('en')), row('Total', c.max.toLocaleString('en')));
    if (!c.groups.length) return [s];
    const g = el('section');
    g.append(el('h4', '', 'What fills it'), ...c.groups.slice(0, 6).map((x) => row(x.name, compact(x.n))));
    return [s, g];
  },
  limits() {
    const { current, all } = ranked();
    if (!all.length) { const s = el('section'); s.append(el('h4', '', 'Usage limits'), el('div', '', 'Antigravity has not loaded your limits yet.')); return [s]; }
    return all.map((g) => {
      const s = el('section'), title = el('h4', '', g.name);
      if (g === current) title.append(el('span', 'sc-tag', 'in use'));
      s.append(title);
      for (const b of g.items) {
        const line = row(b.window === '5h' ? '5 hours' : b.window === 'weekly' ? 'Week' : b.window, `${b.used}% used`);
        line.classList.add('sc-limit');
        if (b.used && b.reset) line.firstChild.append(el('small', '', resetText(b.reset)));
        s.append(line, bar(b.used));
      }
      return s;
    });
  },
};

function close() { open?.pop.remove(); open?.btn.setAttribute('aria-expanded', 'false'); open = null; }

function toggle(name, btn) {
  const same = open?.btn === btn;
  close();
  if (same) return;
  if (name === 'limits') refresh(15e3);
  const pop = el('div', 'sc-pop');
  pop.setAttribute('role', 'dialog');
  pop.append(...views[name]());
  document.body.append(pop);
  const r = btn.getBoundingClientRect();
  pop.style.left = Math.max(8, Math.min(innerWidth - 348, r.right - 340)) + 'px';
  pop.style.bottom = innerHeight - r.top + 8 + 'px';
  btn.setAttribute('aria-expanded', 'true');
  open = { name, btn, pop };
}

const RING = 2 * Math.PI * 6.5;
function button(id, name, host) {
  let b = document.getElementById(id);
  if (b && b.parentElement === host) return b;
  if (open?.btn === b) close();
  b?.remove();
  b = el('button', `sc-btn sc-${name}`);
  b.id = id; b.type = 'button';
  b.setAttribute('aria-expanded', 'false');
  b.innerHTML = (name === 'context' ? '<i class="sc-line"><b></b></i>' : `<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.5"/><circle cx="8" cy="8" r="6.5" stroke-dasharray="${RING}"/></svg>`) + '<span></span>';
  b.addEventListener('click', (e) => { e.stopPropagation(); toggle(name, b); });
  host.append(b);
  return b;
}

function paint(b, used, label) {
  const text = used == null ? '' : Math.round(used) + '%';
  if (b.dataset.v === text + label) return;
  b.dataset.v = text + label;
  b.lastChild.textContent = text;
  const ring = b.querySelector('circle + circle');
  if (ring) ring.style.strokeDashoffset = RING * (1 - (used || 0) / 100);
  else b.querySelector('.sc-line b').style.transform = `scaleX(${(used || 0) / 100})`;
  b.style.setProperty('--sc-tone', tone(used || 0) || '');
  b.title = label;
  b.setAttribute('aria-label', label);
}

function others(b, name, rest) {
  const key = JSON.stringify([name, rest.map((g) => [g.name, fullest(g)])]);
  if (b.dataset.others === key) return;
  b.dataset.others = key;
  for (const old of b.querySelectorAll('.sc-name, .sc-other')) old.remove();
  if (name) b.querySelector('svg').after(el('span', 'sc-name', name));
  // Kept before the percentage in the markup (paint writes to the last child) and placed after it in CSS.
  for (const g of rest) {
    const o = el('span', 'sc-other', `${g.name.split(' ')[0]} ${fullest(g)}%`);
    if (fullest(g) >= 75) o.classList.add(fullest(g) >= 90 ? 'sc-high' : 'sc-warn');
    b.lastChild.before(o);
  }
}

function tick() {
  connect();
  refresh(3e5);
  document.documentElement.classList.toggle('sc-light', !document.body.classList.contains('dark'));

  const surface = box()?.querySelector('.surface-composer');
  if (surface && !surface.querySelector('.sc-cat')) { const c = el('div', 'sc-cat'); c.innerHTML = CAT; surface.append(c, el('div', 'sc-snow')); adopt(c); }
  paintSky();
  for (const img of document.querySelectorAll('img[src^="data:image/svg+xml"]:not([data-sc-seen])')) {
    img.dataset.scSeen = '1';
    if (img.src.includes('sc-perch')) img.dataset.scWallpaperCat = '1';
  }

  const footer = surface?.querySelector('.agy-composer-footer');
  if (footer) {
    let meters = footer.querySelector('.sc-meters');
    if (!meters) footer.append(meters = el('div', 'sc-meters'));
    const c = context();
    footer.classList.toggle('sc-no-context', !c);
    paint(button('sc-context', 'context', meters), c?.pct, c ? `Context: ${Math.round(c.pct)}% used, ${compact(c.max - c.used)} of ${compact(c.max)} left` : 'Context: empty so far');
    // The ring belongs to the model named beside it; the other group follows as quiet text.
    const { current, all } = ranked(), [first, ...rest] = all, b = button('sc-limits', 'limits', meters);
    const say = (g) => `${g.name}: ${fullest(g)}% used`;
    paint(b, first && fullest(first), first ? all.map(say).join('. ') : 'Usage limits');
    others(b, first && !current ? first.name.split(' ')[0] : '', rest);
    meters.classList.toggle('sc-tight', surface.offsetWidth < 560);
    footer.style.setProperty('--sc-meters', meters.offsetWidth + 'px');
  }
}

const away = (e) => { if (open && !open.pop.contains(e.target) && !open.btn.contains(e.target)) close(); };
const esc = (e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); close(); } };
document.addEventListener('pointerdown', away, true);
document.addEventListener('keydown', esc, true);
// The full pass runs every 3 s; in between only a cheap look for a new page or a redrawn composer.
let seen = '', fullAt = 0;
function look() {
  if (document.hidden) return;
  const cat = document.querySelector('.sc-cat');
  const intact = cat && document.getElementById('sc-context') && document.getElementById('sc-limits');
  const now = location.pathname + modelName();
  if (intact && seen === now && Date.now() - fullAt < 3000) return;
  seen = now;
  fullAt = Date.now();
  tick();
}
const timer = setInterval(() => { try { look(); } catch (e) { console.warn('[snowcat]', e); } }, 400);

// The cat blinks and smiles by swapping single frames, so nothing animates in between.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const asleep = () => document.hidden || !document.hasFocus() || calm.matches; // free while you are in another app
const mood = (name, ms) => {
  const cat = document.querySelector('.sc-cat');
  if (!cat || asleep()) return;
  cat.classList.add(name);
  setTimeout(() => cat.classList.remove(name), ms);
};
/* ---- The cat: click to jump, drag and drop, falls and walks home ---- */
const GRAVITY = 2400, STEP = 3;
const pet = { el: null, x: 0, y: 0, vx: 0, vy: 0, angle: 0, spin: 0, mode: 'rest', frame: 0, last: 0, face: 1, goal: 0, wait: 0 };

const pose = (sx = 1, sy = 1) => {
  pet.el.style.transform = `translate(${pet.x}px, ${pet.y}px) rotate(${pet.angle}deg) scale(${pet.face * sx}, ${sy})`;
};

function room() {
  const host = pet.el.parentElement, card = host.getBoundingClientRect();
  const pane = (host.closest('[data-testid="conversation-view"]') || document.body).getBoundingClientRect();
  const homeX = card.right - 26 - 60;
  return {
    left: pane.left - homeX, right: pane.right - homeX - 60,
    cardLeft: card.left - homeX - 24, cardRight: card.right - homeX - 24,
    top: pane.top - card.top + 40, bottom: pane.bottom - card.top - 4,
  };
}

function puff(n) {
  const host = pet.el.parentElement;
  for (let i = 0; i < n; i++) {
    const p = el('i', 'sc-puff');
    p.style.right = 60 - pet.x + (Math.random() * 36 - 18) + 'px';
    p.style.top = '-8px';
    host.append(p);
    const dx = (Math.random() - 0.5) * 70, up = -12 - Math.random() * 22;
    p.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx * 0.6}px, ${up}px)`, opacity: 1, offset: 0.45 }, { transform: `translate(${dx}px, 6px)`, opacity: 0 }], { duration: 480, easing: 'ease-out' }).onfinish = () => p.remove();
  }
}

// Flying needs every frame; walking is 18 pixel steps a second, so it only wakes up for those.
let pace = 0;
const next = () => {
  if (pet.mode === 'walk') pace = setTimeout(() => step(performance.now()), 55);
  else pet.frame = requestAnimationFrame(step);
};
const halt = () => { cancelAnimationFrame(pet.frame); clearTimeout(pace); pet.frame = pace = 0; };

function run(mode) {
  pet.mode = mode;
  pet.el.classList.add('out');
  pet.el.style.transformOrigin = mode === 'walk' ? '' : '24px 22px';
  halt();
  pet.last = performance.now();
  next();
}

function rest() {
  Object.assign(pet, { mode: 'rest', y: 0, vx: 0, vy: 0, angle: 0, spin: 0 });
  if (pet.x === 0) pet.face = 1;
  pet.el.classList.remove('out');
  pet.el.style.transformOrigin = '';
  pose();
}

function fly(dt) {
  const r = room();
  pet.vy += GRAVITY * dt;
  pet.x += pet.vx * dt;
  pet.y += pet.vy * dt;
  pet.angle += pet.spin * dt;
  if (pet.x < r.left || pet.x > r.right) { pet.x = Math.max(r.left, Math.min(r.right, pet.x)); pet.vx *= -0.5; }
  const overCard = pet.x > r.cardLeft && pet.x < r.cardRight;
  if (overCard && pet.vy > 0 && pet.y >= 0 && pet.y - pet.vy * dt <= 14) {
    pet.y = 0;
    puff(Math.min(14, 4 + Math.abs(pet.vy) / 90));
    if (pet.vy > 420) { pet.vy *= -0.36; pet.vx *= 0.55; pet.spin *= 0.3; return; }
    Object.assign(pet, { vx: 0, vy: 0, angle: 0, spin: 0, goal: 0, wait: 220 });
    mood('blink', 200);
    run('walk');
    pose(1.15, 0.8);
  } else if (pet.y >= r.bottom) {
    // Missed the card: drops out of sight and comes back from above, onto its place.
    Object.assign(pet, { x: 0, y: Math.max(r.top, -320), vx: 0, vy: 0, angle: 0, spin: 0, face: 1 });
  }
}

function walk(ms) {
  pet.wait -= ms;
  if (pet.wait > 0) return false;
  const left = pet.goal - pet.x;
  if (Math.abs(left) < STEP) { pet.x = pet.goal; rest(); return true; }
  pet.face = left > 0 ? 1 : -1;
  pet.x += Math.sign(left) * STEP * (Math.abs(left) > 120 ? 2 : 1);
  pet.y = pet.y ? 0 : -3;
  pose();
  return false;
}

function step(now) {
  pet.frame = pace = 0;
  const ms = Math.max(0, now - pet.last); // a frame can carry a time from before the click
  pet.last = now;
  if (!pet.el?.isConnected || pet.mode === 'rest') return;
  if (pet.mode === 'fly') { fly(Math.min(34, ms) / 1000); if (pet.mode === 'fly') pose(); }
  else if (pet.mode === 'walk') walk(ms);
  else if (pet.mode === 'held') { pet.angle += (Math.max(-28, Math.min(28, pet.vx / 35)) - pet.angle) * 0.18; pet.vx *= 0.86; pose(); }
  if (pet.mode !== 'rest' && !pet.frame && !pace) next();
}

function jump(height, spin = 0) {
  Object.assign(pet, { vy: -Math.sqrt(2 * GRAVITY * height), vx: 0, spin });
  puff(6);
  run('fly');
}

function adopt(cat) {
  halt();
  Object.assign(pet, { el: cat, x: 0, y: 0, vx: 0, vy: 0, angle: 0, spin: 0, face: 1, mode: 'rest', frame: 0 });
  let grab = null, clicks = 0, clickedAt = 0;
  cat.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    e.preventDefault();
    e.stopPropagation();
    cat.setPointerCapture(e.pointerId);
    grab = { px: e.clientX, py: e.clientY, x: pet.x, y: pet.y, moved: false, lx: e.clientX, ly: e.clientY, t: e.timeStamp, vx: 0, vy: 0 };
  });
  cat.addEventListener('pointermove', (e) => {
    if (!grab) return;
    const dx = e.clientX - grab.px, dy = e.clientY - grab.py;
    if (!grab.moved && Math.hypot(dx, dy) < 4) return;
    if (!grab.moved) { grab.moved = true; cat.classList.add('held'); run('held'); }
    const r = room(), dt = Math.max(1, e.timeStamp - grab.t) / 1000;
    grab.vx = grab.vx * 0.5 + ((e.clientX - grab.lx) / dt) * 0.5;
    grab.vy = grab.vy * 0.5 + ((e.clientY - grab.ly) / dt) * 0.5;
    Object.assign(grab, { lx: e.clientX, ly: e.clientY, t: e.timeStamp });
    pet.x = Math.max(r.left, Math.min(r.right, grab.x + dx));
    pet.y = Math.max(r.top, Math.min(r.bottom - 4, grab.y + dy));
    pet.vx = grab.vx;
  });
  const drop = (e) => {
    if (!grab) return;
    const g = grab;
    grab = null;
    cat.classList.remove('held');
    if (g.moved) {
      const still = e.timeStamp - g.t > 80, cap = (v) => Math.max(-1400, Math.min(1400, still ? 0 : v));
      const r = room(), under = pet.y > 0 && pet.x > r.cardLeft && pet.x < r.cardRight;
      if (under) pet.y = 0;
      Object.assign(pet, { vx: cap(g.vx), vy: cap(g.vy), spin: cap(g.vx) / 3 });
      run('fly');
    } else if (e.type === 'pointerup' && pet.mode !== 'fly') {
      clicks = e.timeStamp - clickedAt < 1200 ? clicks + 1 : 1;
      clickedAt = e.timeStamp;
      mood('happy', 900);
      jump(clicks % 3 ? 46 : 90, clicks % 3 ? 0 : 660);
    }
  };
  cat.addEventListener('pointerup', drop);
  cat.addEventListener('pointercancel', drop);
  cat.addEventListener('click', (e) => e.stopPropagation());
}

// Left alone, the cat blinks, smiles, hops or takes a short walk along the snow.
const life = setInterval(() => {
  if (!pet.el?.isConnected || pet.mode !== 'rest' || asleep()) return;
  const dice = Math.random();
  if (pet.x) { pet.goal = 0; pet.wait = 0; run('walk'); }
  else if (dice < 0.5) mood('blink', 180);
  else if (dice < 0.75) mood('happy', 900);
  else if (dice < 0.88) jump(14);
  else { pet.goal = -30 - 3 * Math.floor(Math.random() * 40); pet.wait = 0; run('walk'); }
}, 3200);

/* ---- Twinkling background ---- */
const GLOW = [0.12, 0.4, 0.8, 1, 0.8, 0.4];
let sky = null;
function paintSky() {
  const wall = [...document.querySelectorAll('img[src^="data:image/svg+xml"]')].filter((i) => i.offsetWidth > 300 && !i.dataset.scWallpaperCat)[0];
  const host = wall?.parentElement, inChat = location.pathname.startsWith('/c/');
  if (!host || (sky?.layer.isConnected && sky.host === host && sky.inChat === inChat)) return;
  sky?.layer.remove();
  const layer = el('div', 'sc-sky');
  const stars = Array.from({ length: 46 }, () => {
    const s = el('i'), size = Math.random() < 0.25 ? 3 : 2;
    const x = inChat ? (340 + Math.random() * 420) * (Math.random() < 0.5 ? -1 : 1) : (Math.random() - 0.5) * 1500;
    s.style.cssText = `left:calc(50% + ${Math.round(x)}px);top:${(Math.random() * 96).toFixed(1)}%;width:${size}px;height:${size}px;opacity:.12`;
    layer.append(s);
    return { s, at: Math.floor(Math.random() * 22) };
  });
  wall.after(layer);
  sky = { layer, host, inChat, stars };
}
const twinkle = setInterval(() => {
  if (!sky?.layer.isConnected || asleep()) return;
  for (const star of sky.stars) {
    star.at = (star.at + 1) % 22;
    if (star.at <= GLOW.length) star.s.style.opacity = GLOW[star.at % GLOW.length];
  }
}, 480);

/* ---- "Archive chats" in a project's menu: archives its chats, the project then leaves the list ---- */
const BOX_ICON = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true" class="shrink-0"><path d="M2.5 3h11v2.8h-11zM3.4 5.8v7.2h9.2V5.8M6.4 8.4h3.2"/></svg>';

function projectOf(node) {
  for (let f = node[fiberKey(node)]; f; f = f.return) {
    const p = f.memoizedProps;
    if (p?.projectId && p.project) return p.machineId === 'local' ? { id: p.projectId, name: p.label } : null;
  }
  return null;
}

function chatsOf(projectId) {
  const all = Object.entries(store?.getState().trajectorySummaries?.summaries || {}).filter(([, c]) =>
    c.trajectoryMetadata?.projectId === projectId && !c.trajectoryMetadata.parentConversationId && !c.annotations?.archived);
  const busy = all.filter(([, c]) => c.notFullyIdle || c.status !== 1);
  return { busy: busy.length, ids: all.filter((c) => !busy.includes(c)).map(([id]) => id) };
}

let toastEnd = 0;
function toast(text, undo) {
  clearTimeout(toastEnd);
  document.querySelector('.sc-toast')?.remove();
  const t = el('div', 'sc-toast');
  t.setAttribute('role', 'status');
  t.append(el('span', '', text));
  if (undo) {
    const b = el('button', '', 'Undo');
    b.type = 'button';
    b.addEventListener('click', () => { t.remove(); undo(); });
    t.append(b);
  }
  document.body.append(t);
  toastEnd = setTimeout(() => t.remove(), undo ? 12000 : 5000);
}

async function setArchived(ids, archived) {
  try { await agent.updateConversationAnnotations(ids, { archived }, true); return true; }
  catch (e) { console.warn('[snowcat] archive', e); toast('That did not work, your chats are unchanged'); return false; }
}

async function archiveProject(project) {
  connect();
  if (!store || !agent) return toast('Antigravity is still loading, try again in a few seconds');
  const { ids, busy } = chatsOf(project.id);
  const skipped = busy ? `, ${busy} still running and kept` : '';
  if (!ids.length) return toast(busy ? 'Chats are still running, nothing archived' : 'This project has no chats to archive');
  if (await setArchived(ids, true)) toast(`${project.name}: ${ids.length} ${ids.length === 1 ? 'chat' : 'chats'} archived${skipped}`, () => setArchived(ids, false));
}

function extendMenu() {
  const last = document.querySelector('[role="menu"] [data-testid="group-header-settings-item"]');
  const menu = last?.closest('[role="menu"]');
  if (!menu || menu.querySelector('.sc-archive')) return !!menu;
  const project = projectOf(menu);
  if (!project) return true;
  const item = el('div', `${last.className} sc-archive`);
  item.setAttribute('role', 'menuitem');
  item.tabIndex = -1;
  item.innerHTML = BOX_ICON;
  item.append(el('span', 'truncate', 'Archive chats'));
  item.addEventListener('click', (e) => {
    e.stopPropagation();
    menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    archiveProject(project);
  });
  last.after(item);
  return true;
}
let menuWait = 0;
const watchMenu = () => {
  clearInterval(menuWait);
  let tries = 12;
  menuWait = setInterval(() => { if (extendMenu() || !--tries) clearInterval(menuWait); }, 30);
};
for (const type of ['click', 'contextmenu', 'keyup']) document.addEventListener(type, watchMenu, true);

globalThis.__snowcat = { stop() { clearInterval(menuWait); clearTimeout(toastEnd); for (const type of ['click', 'contextmenu', 'keyup']) document.removeEventListener(type, watchMenu, true); clearInterval(timer); clearInterval(life); clearInterval(twinkle); halt(); sky?.layer.remove(); close(); document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', esc, true); document.querySelectorAll('.sc-cat, .sc-snow, .sc-puff, .sc-btn, .sc-meters, .sc-archive, .sc-toast').forEach((n) => n.remove()); } };
tick();
