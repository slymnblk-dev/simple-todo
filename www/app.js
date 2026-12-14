/* Grow — three priorities a day. Finish all three and the plant reaches the sun. */
(() => {
  'use strict';
  const KEY = 'grow.v1';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const BMAX = 5; // most bonus slots a day can hold
  const PH = ['The one that moves the needle', 'The one you keep putting off', 'The one just for you'];
  const STATUS = ['Three to reach the sun.', 'First leaf. Keep going.', 'One more to reach the sun.', 'Sunlit. Day won.'];
  const DEFAULTS = { theme: 'auto', sound: true, haptics: true, carry: true, morning: false, time: '08:00', evening: false, bonus: false, bonusN: 3, goals: false, goalsView: 'trail', goalsDisplay: 'slides', style: 'minimal', habits: false, habitsView: 'week', habitsMonth: 'large' };

  /* ───────── Storage ───────── */
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.days) return s; } catch (e) {}
    return { days: {}, name: '', settings: {}, carryDismissed: {} };
  }
  let state = load();
  state.settings = Object.assign({}, DEFAULTS, state.settings);
  state.carryDismissed = state.carryDismissed || {};
  { const m = location.search.match(/[?&]style=(minimal|classic)/); if (m) state.settings.style = m[1]; }
  const isMin = () => state.settings.style === 'minimal';
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} };

  const keyOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  let todayKey = keyOf(new Date());
  const blank = () => ({ items: [0, 1, 2].map(() => ({ t: '', d: false })) });
  const today = () => state.days[todayKey] || blank();
  const ensureToday = () => (state.days[todayKey] ||= blank());
  const doneCount = (day) => (day ? day.items.filter((x) => x.d && x.t.trim()).length : 0);
  const isWon = (day) => doneCount(day) === 3;
  const bonusDone = (day) => (day && day.bonus ? day.bonus.filter((x) => x.d && x.t.trim()).length : 0);
  const fmt = (d, o) => d.toLocaleDateString(undefined, o);

  /* ───────── Theme ───────── */
  const mq = matchMedia('(prefers-color-scheme: dark)');
  function applyTheme() {
    const t = state.settings.theme;
    const dark = t === 'dark' || (t === 'auto' && mq.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.dataset.style = isMin() ? 'minimal' : 'classic';
    $('meta[name="theme-color"]').setAttribute('content', dark ? '#0E1611' : isMin() ? '#F4F6F1' : '#E9EDE4');
    $$('#styles button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.s === (isMin() ? 'minimal' : 'classic'))));
    $$('#themes button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.theme === t)));
    $('#themeHint').textContent = t === 'auto' ? `Auto follows your phone. Right now it is ${dark ? 'dark' : 'light'}.` : 'Applies everywhere in the app.';
  }
  mq.addEventListener?.('change', applyTheme);

  /* ───────── Sound & haptics ───────── */
  let actx;
  function tone(freq, when = 0, dur = 1, gain = 0.1) {
    if (!state.settings.sound) return;
    try {
      actx ||= new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      const t0 = actx.currentTime + when, o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(actx.destination); o.start(t0); o.stop(t0 + dur + 0.05);
    } catch (e) {}
  }
  const NOTES = [392, 493.88, 587.33];
  const chimeWin = () => [392, 493.88, 587.33, 783.99].forEach((f, i) => tone(f, 0.15 + i * 0.12, 2.2, 0.08));
  const buzz = (p) => { if (state.settings.haptics && navigator.vibrate) try { navigator.vibrate(p); } catch (e) {} };

  /* ───────── Reminders (Capacitor Local Notifications on Android) ───────── */
  const LN = () => window.Capacitor?.Plugins?.LocalNotifications;
  async function syncReminders(fromUser) {
    const ln = LN();
    if (!ln) { if (fromUser && (state.settings.morning || state.settings.evening)) toast('Reminders work in the Android app'); return; }
    try {
      await ln.cancel({ notifications: [{ id: 1 }, { id: 2 }] }).catch(() => {});
      if (!state.settings.morning && !state.settings.evening) return;
      const perm = await ln.requestPermissions();
      if (perm.display !== 'granted') { // don't leave a switch on that can't deliver anything
        state.settings.morning = state.settings.evening = false; save(); if (tab === 'profile') renderProfile();
        if (fromUser) toast('Notifications are off for Grow · allow them in Android settings');
        return;
      }
      const list = [];
      if (state.settings.morning) {
        const [h, m] = state.settings.time.split(':').map(Number);
        list.push({ id: 1, title: 'Name your three', body: 'What would make today a win?', schedule: { on: { hour: h, minute: m }, allowWhileIdle: true } });
      }
      if (state.settings.evening) list.push({ id: 2, title: 'How did your three go?', body: 'Tick off what you finished.', schedule: { on: { hour: 20, minute: 30 }, allowWhileIdle: true } });
      await ln.schedule({ notifications: list });
    } catch (e) {}
  }

  /* ───────── Toast ───────── */
  let toastT, undoFn = null;
  function toast(msg, undo) {
    const t = $('#toast');
    $('#toastMsg').textContent = msg;
    undoFn = undo || null;
    t.classList.toggle('no-undo', !undo);
    t.hidden = true; void t.offsetWidth; t.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(hideToast, undo ? 3200 : 2200);
  }
  function hideToast() { $('#toast').hidden = true; undoFn = null; }
  $('#toastUndo').addEventListener('click', () => { const f = undoFn; hideToast(); f && f(); });

  /* ───────── Today ───────── */
  const pris = $('#pris');
  function buildPris() {
    pris.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      const li = document.createElement('li');
      li.className = 'pri'; li.dataset.i = i;
      li.innerHTML = `
        <button class="check" aria-pressed="false"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5"/></svg></button>
        <div class="pri-body">
          <label class="pri-label" for="pri${i}"></label>
          <input class="pri-input" id="pri${i}" maxlength="60" enterkeyhint="done" autocomplete="off" placeholder="${PH[i]}">
        </div>`;
      pris.appendChild(li);
    }
    const bl = $('#bonusList'); bl.innerHTML = '';
    const BPH = ['A bonus, if you feel like it', 'Another one, why not', 'One more for the road', 'Still going? Nice', 'The last golden one'];
    for (let i = 0; i < BMAX; i++) {
      const li = document.createElement('li');
      li.className = 'pri bonus-row'; li.dataset.i = i;
      li.innerHTML = `
        <button class="check" aria-pressed="false"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5"/></svg></button>
        <div class="pri-body">
          <label class="pri-label" for="bonus${i}"></label>
          <input class="pri-input" id="bonus${i}" maxlength="60" enterkeyhint="done" autocomplete="off" placeholder="${BPH[i]}">
        </div>`;
      bl.appendChild(li);
    }
  }

  /* ───────── Bonus round ───────── */
  // 3 or 5 bonus slots (setting); saved days may hold 3, so pad to 5
  const bonusN = () => (state.settings.bonusN === 5 ? 5 : 3);
  const padBonus = (b) => { b = b || []; while (b.length < BMAX) b.push({ t: '', d: false }); return b; };
  const blankBonus = () => padBonus([]);
  const ensureBonus = () => { const d = ensureToday(); d.bonus = padBonus(d.bonus); return d.bonus; };
  // rows shown: the chosen number, or more if later slots already hold something
  const bonusRows = (bonus) => Math.max(bonusN(), ...bonus.map((x, i) => (x.t.trim() ? i + 1 : 0)));
  let showThree = false; // the collapsed "Your three" row is expanded
  function renderBonus(day, n) {
    const active = state.settings.bonus && n === 3;
    const bonus = padBonus((day.bonus || []).slice()), rows = bonusRows(bonus);
    const b = bonusDone(day);
    $('#bonusWrap').hidden = !active;
    $('#doneSummary').hidden = !active;
    $('#threeHead').hidden = active;
    pris.hidden = active && !showThree;
    $('#doneSummary').setAttribute('aria-expanded', String(active && showThree));
    $('#doneSummarySub').textContent = day.items.map((x) => x.t).join(', ');
    const chip = $('#bonusChip');
    chip.hidden = !(active && b > 0); // fruits and chip only while the day is won
    $('#plantCard').classList.toggle('has-chip', !chip.hidden);
    chip.textContent = isMin() ? `+${b} bonus` : `+${b} BONUS`;
    $$('.fruit').forEach((f, i) => {
      const x = bonus[i], on = !!(x && x.d && x.t.trim());
      f.classList.toggle('on', active && on);
      f.classList.toggle('slot', active && !on && i < rows);
    });
    if (!active) return;
    const nextIdx = bonus.findIndex((x) => !x.d && x.t.trim());
    $('#bonusCount').textContent = isMin() ? `${b} of ${rows} · optional` : `${b} OF ${rows} · OPTIONAL`;
    $$('.bonus-row').forEach((li, i) => {
      li.hidden = i >= rows;
      const x = bonus[i], empty = !x.t.trim(), done = x.d && !empty;
      li.classList.toggle('done', done);
      li.classList.toggle('filled', !empty);
      li.classList.toggle('next', i === nextIdx);
      const btn = $('.check', li);
      btn.disabled = empty;
      btn.setAttribute('aria-pressed', String(done));
      btn.setAttribute('aria-label', (done ? 'Mark bonus not done: ' : 'Mark bonus done: ') + (x.t || 'empty bonus'));
      $('.pri-label', li).textContent = (i === nextIdx ? 'Up next · ' : '') + 'Bonus ' + (i + 1);
      const inp = $('.pri-input', li);
      if (document.activeElement !== inp) inp.value = x.t;
    });
  }

  let lastN = -1;
  function renderToday(opts = {}) {
    const day = today();
    const n = doneCount(day);
    const nextIdx = day.items.findIndex((x) => !x.d && x.t.trim());
    $$('.pri', pris).forEach((li, i) => {
      const x = day.items[i], empty = !x.t.trim(), done = x.d && !empty;
      li.classList.toggle('done', done);
      li.classList.toggle('next', i === nextIdx);
      const btn = $('.check', li);
      btn.disabled = empty;
      btn.setAttribute('aria-pressed', String(done));
      btn.setAttribute('aria-label', (done ? 'Mark not done: ' : 'Mark done: ') + (x.t || 'empty priority'));
      $('.pri-label', li).textContent = isMin() ? ['First', 'Second', 'Third'][i] + (i === nextIdx ? ' · up next' : '') : (i === nextIdx ? 'Up next · ' : '') + 'Priority ' + (i + 1);
      const inp = $('.pri-input', li);
      if (document.activeElement !== inp) inp.value = x.t;
    });
    $$('.leaf').forEach((l) => l.classList.toggle('on', n > +l.dataset.k));
    const card = $('#plantCard'); card.classList.toggle('won', n === 3);
    const sun = $('#sun');
    if (n === 3) {
      if (opts.celebrate) { sun.setAttribute('class', 'sun sun-off'); void sun.getBoundingClientRect(); sun.setAttribute('class', 'sun sun-on'); }
      else if (!sun.classList.contains('sun-on')) sun.setAttribute('class', 'sun sun-set');
    } else sun.setAttribute('class', 'sun sun-off');
    $('#plantSvg').setAttribute('viewBox', isMin() ? '44 56 166 268' : '0 20 260 300');
    $('.score-n small').textContent = isMin() ? '\u00a0of 3' : '/3';
    if (isMin()) {
      const d = fromKey(todayKey), first = Object.keys(state.days).filter((k) => state.days[k].items.some((x) => x.t.trim())).sort()[0] || todayKey;
      $('#mTodayTitle').textContent = fmt(d, { weekday: 'long' });
      $('#mTodaySub').textContent = `${fmt(d, { month: 'short', day: 'numeric' })} · Day ${Math.round((d - fromKey(first)) / 864e5) + 1}`;
    }
    $('#plantSvg').setAttribute('aria-label', `Plant with ${n} of 3 leaves${n === 3 ? ', reaching the sun' : ''}`);
    const c = $('#count');
    if (c.textContent !== String(n)) { c.textContent = n; if (lastN >= 0 && !reduced) { c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); } }
    lastN = n;
    const filled = day.items.filter((x) => x.t.trim()).length;
    const b = state.settings.bonus && n === 3 ? bonusDone(day) : 0;
    $('#status').textContent = filled === 0 ? 'Name your three to plant today’s seed.'
      : b >= bonusN() ? 'Sunlit, with a full harvest.' : b > 0 ? `Sunlit. ${b} golden ${b === 1 ? 'fruit' : 'fruits'}.` : STATUS[n];
    $('#remaining').textContent = n === 3 ? 'ALL DONE' : filled < 3 ? `${3 - filled} TO NAME` : `${3 - n} LEFT`;
    renderBonus(day, n);
    renderCarry();
  }

  const bonusList = $('#bonusList');
  bonusList.addEventListener('click', (e) => {
    const btn = e.target.closest('.check'); if (!btn) return;
    toggleBonus(+btn.closest('.pri').dataset.i);
  });
  bonusList.addEventListener('input', (e) => {
    if (!e.target.classList.contains('pri-input')) return;
    const i = +e.target.closest('.pri').dataset.i, bonus = ensureBonus();
    bonus[i].t = e.target.value;
    if (!e.target.value.trim()) bonus[i].d = false;
    save(); renderToday();
  });
  bonusList.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.classList.contains('pri-input')) return;
    e.preventDefault();
    const i = +e.target.closest('.pri').dataset.i, bonus = padBonus((today().bonus || []).slice());
    for (let k = i + 1; k < bonusRows(bonus); k++) if (!bonus[k].t.trim()) { $(`#bonus${k}`).focus(); return; }
    e.target.blur();
  });
  bonusList.addEventListener('focusout', (e) => {
    if (!e.target.classList.contains('pri-input')) return;
    const i = +e.target.closest('.pri').dataset.i, d = state.days[todayKey];
    if (d && d.bonus) { d.bonus[i].t = d.bonus[i].t.replace(/\s+/g, ' ').trim(); save(); }
    renderToday();
  });
  $('#doneSummary').addEventListener('click', () => { showThree = !showThree; renderToday(); });

  function toggleBonus(i) {
    const bonus = ensureBonus(), x = bonus[i];
    if (!x.t.trim()) return;
    const before = JSON.parse(JSON.stringify(bonus));
    x.d = !x.d;
    save();
    const b = bonusDone(today());
    if (x.d) {
      const full = b >= bonusN();
      tone(783.99 + Math.min(b, 3) * 98, 0, 1.2, 0.09); buzz(full ? [16, 60, 30] : 14);
      toast(full ? `Full harvest · ${b} golden fruits` : 'Golden fruit grown', () => { today().bonus = before; save(); renderToday(); });
    } else { buzz(6); hideToast(); }
    renderToday();
  }

  function startBonus() {
    closeWin(() => {
      setTab('today');
      const bonus = padBonus((today().bonus || []).slice());
      const k = bonus.slice(0, bonusRows(bonus)).findIndex((x) => !x.t.trim());
      setTimeout(() => {
        $('#bonusWrap').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
        if (k >= 0) $(`#bonus${k}`).focus({ preventScroll: true });
      }, 120);
    });
  }

  pris.addEventListener('click', (e) => {
    const btn = e.target.closest('.check'); if (!btn) return;
    toggle(+btn.closest('.pri').dataset.i);
  });
  pris.addEventListener('input', (e) => {
    if (!e.target.classList.contains('pri-input')) return;
    const i = +e.target.closest('.pri').dataset.i, d = ensureToday();
    d.items[i].t = e.target.value;
    if (!e.target.value.trim()) d.items[i].d = false;
    save(); renderToday();
  });
  pris.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.classList.contains('pri-input')) return;
    e.preventDefault();
    const i = +e.target.closest('.pri').dataset.i, items = today().items;
    for (let k = i + 1; k < 3; k++) if (!items[k].t.trim()) { $(`#pri${k}`).focus(); return; }
    e.target.blur();
  });
  pris.addEventListener('focusout', (e) => {
    if (!e.target.classList.contains('pri-input')) return;
    const i = +e.target.closest('.pri').dataset.i, d = state.days[todayKey];
    if (d) { d.items[i].t = d.items[i].t.replace(/\s+/g, ' ').trim(); save(); }
    renderToday();
  });

  let winT = 0;
  function toggle(i) {
    const d = ensureToday(), x = d.items[i];
    if (!x.t.trim()) return;
    const before = JSON.parse(JSON.stringify(d.items));
    x.d = !x.d;
    const n = doneCount(d);
    save();
    if (x.d) {
      tone(NOTES[n - 1], 0, 1.2, 0.1); buzz(n === 3 ? [16, 60, 30] : 14);
      if (n < 3) toast(n === 1 ? 'First leaf grown' : `Leaf grown · ${n} of 3`, () => { d.items = before; save(); renderToday(); });
      else hideToast();
    } else { buzz(6); hideToast(); }
    renderToday({ celebrate: x.d && n === 3 });
    clearTimeout(winT);
    if (x.d && n === 3) winT = setTimeout(showWin, reduced ? 100 : 1000);
  }

  /* carry over */
  function carryCandidates() {
    if (!state.settings.carry || state.carryDismissed[todayKey]) return [];
    if (today().items.some((x) => x.t.trim())) return [];
    // the last earlier day that actually had tasks (a day typed-then-cleared shouldn't block it)
    const prev = Object.keys(state.days).filter((k) => k < todayKey && state.days[k].items.some((x) => x.t.trim())).sort().pop();
    if (!prev || fromKey(prev) < addDays(fromKey(todayKey), -3)) return [];
    return state.days[prev].items.filter((x) => x.t.trim() && !x.d);
  }
  function renderCarry() {
    const c = carryCandidates();
    $('#carry').hidden = !c.length;
    if (c.length) $('#carrySub').textContent = c.map((x) => x.t).join(' · ');
  }
  $('#carryYes').addEventListener('click', () => {
    const c = carryCandidates(), d = ensureToday();
    c.forEach((x, i) => (d.items[i] = { t: x.t, d: false }));
    save(); renderToday(); toast(`Carried over ${c.length}`);
  });
  $('#carryNo').addEventListener('click', () => { state.carryDismissed[todayKey] = 1; save(); renderCarry(); });

  /* ───────── Streaks & stats ───────── */
  function stats() {
    let cur = 0, d = fromKey(todayKey);
    if (!isWon(state.days[todayKey])) d = addDays(d, -1);
    while (isWon(state.days[keyOf(d)])) { cur++; d = addDays(d, -1); }
    const won = Object.keys(state.days).filter((k) => isWon(state.days[k])).sort();
    let best = 0, run = 0, prev = null;
    won.forEach((k) => { run = prev && keyOf(addDays(fromKey(prev), 1)) === k ? run + 1 : 1; best = Math.max(best, run); prev = k; });
    const t = fromKey(todayKey), monday = addDays(t, -((t.getDay() + 6) % 7));
    let week = 0;
    for (let k = 0; k < 7; k++) if (isWon(state.days[keyOf(addDays(monday, k))])) week++;
    const anyDone = Object.values(state.days).some((x) => doneCount(x) > 0);
    return { cur, best, total: won.length, week, anyDone };
  }

  /* ───────── Win ───────── */
  function showWin() {
    if (!isWon(today())) return;
    const s = stats();
    $('#winDate').textContent = `${fmt(new Date(), { weekday: 'long', month: 'short', day: 'numeric' }).toUpperCase()} · 3 OF 3`;
    $('#winSub').textContent = s.cur > 1 ? `Your plant reached the sun. That’s ${s.cur} days in a row.` : 'Your plant reached the sun. First day of a new streak.';
    const w = $('#win'); w.classList.remove('out'); w.hidden = false;
    const bonusMode = !!state.settings.bonus;
    w.classList.toggle('bonus-mode', bonusMode);
    $('#winBonus').hidden = !bonusMode;
    $('#winBonusSub').textContent = `Up to ${bonusN()} extras. Each one adds a golden fruit.`;
    $('#winGarden').hidden = bonusMode;
    $('#winBack').textContent = bonusMode ? 'I’m done for today' : 'Back to today';
    chimeWin();
    setTimeout(() => (bonusMode ? $('#winBonusBtn') : $('#winGarden')).focus(), 300);
  }
  $('#winBonusBtn').addEventListener('click', startBonus);
  function closeWin(then) {
    const w = $('#win'); w.classList.add('out');
    setTimeout(() => { w.hidden = true; then && then(); }, 330);
  }
  $('#winGarden').addEventListener('click', () => closeWin(() => { resetGardenSel(); setTab('garden'); }));
  $('#winBack').addEventListener('click', () => closeWin());

  /* ───────── Garden ───────── */
  const CANOPY = 'M-40 8 C-50 -8 -40 -28 -22 -28 C-20 -46 0 -54 14 -44 C30 -52 48 -38 44 -20 C58 -10 54 12 38 16 C36 32 14 38 2 28 C-10 38 -32 34 -32 20 C-44 20 -46 12 -40 8Z';
  const CANOPY_B = 'M-36 4 C-44 -14 -30 -32 -14 -30 C-8 -48 16 -50 24 -36 C42 -40 52 -20 42 -8 C54 4 46 22 30 22 C24 36 4 38 -4 28 C-18 36 -38 26 -34 14 C-42 12 -42 6 -36 4Z';
  const HILITE = 'M-30 -6 C-34 -20 -22 -30 -10 -26 C-6 -38 10 -42 18 -34 C8 -30 -2 -22 -6 -12 C-14 -14 -24 -10 -30 -6Z';
  const PINE = 'M0 -72 L16 -44 L8 -44 L26 -14 L14 -14 L34 18 L-34 18 L-14 -14 L-26 -14 L-8 -44 L-16 -44 Z';
  const leafTree = (x, y, s, canopy, hl) => `<g transform="translate(${x} ${y}) scale(${s})"><path class="t-trunk" stroke-width="${(3.4 / s).toFixed(1)}" d="M0 62 V14 M0 36 L-12 22"/><path class="t-dark" d="${canopy}"/>${hl ? `<path class="t-light" d="${HILITE}"/>` : ''}</g>`;
  const pine = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path class="t-trunk" stroke-width="${(3.4 / s).toFixed(1)}" d="M0 16 V32"/><path class="t-dark" stroke-linejoin="round" d="${PINE}"/></g>`;
  const ICONS = {
    sprout: '<path class="t-trunk" stroke-width="3" d="M28 46 V30"/><path class="t-dark" d="M28 38 C20 38 16 34 15 28 C22 28 26 32 28 38Z"/><path class="t-light" d="M28 33 C35 33 39 29 40 23 C33 23 29 27 28 33Z"/>',
    sapling: '<path class="t-trunk" stroke-width="3" d="M28 48 V18"/><path class="t-dark" d="M28 40 C19 40 15 35 14 29 C22 29 26 34 28 40Z"/><path class="t-light" d="M28 32 C37 32 41 27 42 21 C34 21 30 26 28 32Z"/><path class="t-dark" d="M28 22 C22 21 19 16 19 11 C25 12 28 16 28 22Z"/>',
    tree: leafTree(28, 27, 0.42, CANOPY, true),
    grove: leafTree(20, 30, 0.3, CANOPY, false) + leafTree(37, 34, 0.24, CANOPY_B, false),
    forest: pine(18, 38, 0.36) + pine(37, 36, 0.44),
    old: pine(44, 40, 0.3) + leafTree(25, 26, 0.48, CANOPY, true)
  };
  const STAGES = [['Sprout', 1, 'sprout'], ['Sapling', 7, 'sapling'], ['Tree', 30, 'tree'], ['Grove', 100, 'grove'], ['Forest', 200, 'forest'], ['Old growth', 365, 'old']];
  const plural = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;

  let selKey, viewMonth;
  function resetGardenSel() { selKey = todayKey; const t = fromKey(todayKey); viewMonth = new Date(t.getFullYear(), t.getMonth(), 1); }
  resetGardenSel();
  $('#monthPrev').addEventListener('click', () => { viewMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1); renderGarden(); });
  $('#monthNext').addEventListener('click', () => { viewMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1); renderGarden(); });
  $('#toHistory').addEventListener('click', () => $('#historyHead').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }));
  function renderGarden() {
    const s = stats();
    const t = fromKey(todayKey);
    const lastDay = isWon(state.days[todayKey]) ? t : addDays(t, -1);
    const streakStart = addDays(lastDay, -(s.cur - 1));
    let cur = -1;
    STAGES.forEach(([, th], i) => { if (s.cur >= th) cur = i; });

    // streak card
    $('#streakN').textContent = s.cur;
    $('#streakSub').textContent = cur < 0 ? 'Win today to plant a sprout' : `${s.cur === 1 ? 'day' : 'days'} · you’re a ${STAGES[cur][0]}`;
    const art = $('#streakArt');
    art.innerHTML = ICONS[STAGES[Math.max(cur, 0)][2]];
    art.classList.toggle('locked', cur < 0);
    if (isMin()) {
      const nx = STAGES[cur + 1], lo = cur < 0 ? 0 : STAGES[cur][1];
      $('#mGardenSub').textContent = `${plural(s.total)} won · ${cur < 0 ? 'no sprout yet' : STAGES[cur][0]}`;
      $('#mStreakN').textContent = s.cur;
      $('#mStreakUnit').textContent = 'day streak';
      $('#mStreakSub').textContent = `Best ${s.best} · ${nx ? `${nx[0]} in ${plural(nx[1] - s.cur)}` : 'the top. Keep going.'}`;
      $('#mStreakBar').style.width = `${Math.max(2, Math.round((nx ? (s.cur - lo) / (nx[1] - lo) : 1) * 100))}%`;
    }

    // path
    const short = (d) => fmt(d, { month: 'short', day: 'numeric' }).toUpperCase();
    $('#path').innerHTML = STAGES.map(([name, th, icon], i) => {
      const state_ = i < cur ? 'reached' : i === cur ? 'current' : 'locked';
      let meta;
      if (state_ === 'locked') { const when = addDays(lastDay, th - s.cur); meta = keyOf(when) === todayKey ? 'TODAY' : short(when); }
      else if (state_ === 'reached') meta = '✓ ' + short(addDays(streakStart, th - 1));
      else meta = 'YOU’RE HERE';
      let progress = '';
      if (state_ === 'current') {
        const next = STAGES[i + 1];
        progress = next
          ? `<div class="stage-progress"><i style="--p:${Math.round(((s.cur - th) / (next[1] - th)) * 100)}%"></i><span>${next[1] - s.cur} TO ${next[0].toUpperCase()}</span></div>`
          : '<div class="stage-progress"><i style="--p:100%"></i><span>THE TOP. KEEP GOING.</span></div>';
      }
      const label = `${name}, ${plural(th)}: ${state_ === 'reached' ? 'reached' : state_ === 'current' ? 'your current stage' : 'reached on ' + meta.toLowerCase()}`;
      return `<li class="stage ${state_}" aria-label="${label}"><div class="stage-row"><svg class="stage-icon" viewBox="0 0 56 56" aria-hidden="true">${ICONS[icon]}</svg><div class="stage-name"><b>${name}</b><span>${plural(th)}</span></div><span class="stage-meta">${meta}</span></div>${progress}</li>`;
    }).join('');

    // history stats
    const bonusDays = Object.values(state.days).filter((x) => isWon(x) && bonusDone(x) > 0).length;
    $('#histStats').textContent = `${s.total} WON · ${bonusDays ? bonusDays + ' WITH BONUS' : 'BEST ' + s.best}`;

    // month calendar
    const y = viewMonth.getFullYear(), m = viewMonth.getMonth();
    const first = new Date(y, m, 1), daysIn = new Date(y, m + 1, 0).getDate(), lead = (first.getDay() + 6) % 7;
    $('#monthName').textContent = fmt(first, { month: 'long', year: 'numeric' });
    $('#monthWeek').innerHTML = [0, 1, 2, 3, 4, 5, 6].map((k) => `<span>${fmt(addDays(new Date(2024, 0, 1), k), { weekday: 'narrow' })}</span>`).join('');
    const grid = $('#monthGrid'); grid.innerHTML = '';
    for (let i = 0; i < lead; i++) { const b = document.createElement('span'); b.className = 'day blank'; grid.appendChild(b); }
    let won = 0, past = 0;
    const firstKey = Object.keys(state.days).filter((k) => doneCount(state.days[k]) || state.days[k].items.some((x) => x.t.trim())).sort()[0] || todayKey;
    for (let d = 1; d <= daysIn; d++) {
      const date = new Date(y, m, d), key = keyOf(date), k = doneCount(state.days[key]);
      const b = document.createElement('button');
      b.textContent = d;
      if (date > t) { b.className = 'day future'; b.disabled = true; b.setAttribute('aria-label', `${fmt(date, { month: 'long', day: 'numeric' })}: upcoming`); }
      else {
        if ((date < t || k === 3) && key >= firstKey) { past++; if (k === 3) won++; }
        b.className = 'day' + (k === 3 ? ' won' : k > 0 ? ` p${k}` : '') + (key === todayKey ? ' today' : '') + (key < firstKey ? ' before' : '');
        if (k === 1 || k === 2) b.style.setProperty('--p', `${Math.round((k / 3) * 100)}%`);
        b.setAttribute('aria-pressed', String(key === selKey));
        const bn = k === 3 ? bonusDone(state.days[key]) : 0;
        if (bn) { const badge = document.createElement('span'); badge.className = 'bb'; badge.setAttribute('aria-hidden', 'true'); badge.textContent = bn; b.appendChild(badge); }
        b.setAttribute('aria-label', `${key === todayKey ? 'Today' : fmt(date, { weekday: 'long', month: 'long', day: 'numeric' })}: ${k === 3 ? 'day won' + (bn ? `, ${bn} bonus` : '') : k + ' of 3'}`);
        b.addEventListener('click', () => { selKey = key; if (isMin()) renderGarden(); else openHistoryDay(key); });
      }
      grid.appendChild(b);
    }
    $('#monthStat').textContent = isMin() ? (past ? `${won} of ${past} won` : 'Nothing yet') : past ? `${won} OF ${past} WON` : 'NOTHING YET';
    if (isMin()) renderMDay();
    // browse back to the first month you used the app (older days stay visible; History keeps 90 days)
    $('#monthPrev').disabled = first <= new Date(fromKey(firstKey).getFullYear(), fromKey(firstKey).getMonth(), 1);
    $('#monthNext').disabled = y === t.getFullYear() && m === t.getMonth();

  }

  // Minimal style: the selected day, shown under the month
  function renderMDay() {
    const day = state.days[selKey], n = doneCount(day), b = n === 3 ? bonusDone(day) : 0;
    const named = day ? day.items.filter((x) => x.t.trim()) : [], bonus = day && day.bonus ? day.bonus.filter((x) => x.t.trim()) : [];
    const st = n === 3 ? ' · day won' + (b ? ` · +${b} bonus` : '') : selKey === todayKey ? ' so far' : '';
    const row = (x) => `<div class="m-di${x.d ? ' d' : ''}"><i>${x.d ? '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-6.5"/></svg>' : ''}</i><span>${escapeHtml(x.t)}</span></div>`;
    $('#mDay').innerHTML = `<span class="m-day-h">${escapeHtml(dayTitle(selKey))} · ${n} of 3${st}</span>`
      + (named.length || bonus.length ? named.concat(bonus).map(row).join('') : `<span class="m-day-empty">${selKey === todayKey ? 'Name today’s three to start.' : 'Nothing planted that day.'}</span>`);
  }

  /* ───────── History (Profile tab): the last 90 days, newest first ───────── */
  const HISTORY_DAYS = 90;
  function dayTitle(key) {
    const t = fromKey(todayKey);
    if (key === todayKey) return 'Today';
    if (key === keyOf(addDays(t, -1))) return 'Yesterday';
    return fmt(fromKey(key), { weekday: 'short', month: 'short', day: 'numeric' });
  }
  function renderHistory() {
    const list = $('#historyList'); list.innerHTML = '';
    const t = fromKey(todayKey);
    let shown = 0;
    for (let k = 0; k < HISTORY_DAYS; k++) {
      const key = keyOf(addDays(t, -k)), day = state.days[key];
      const named = day ? day.items.filter((x) => x.t.trim()) : [];
      const bonus = day && day.bonus ? day.bonus.filter((x) => x.t.trim()) : [];
      if (!named.length && !bonus.length) continue;
      shown++;
      const n = doneCount(day), b = n === 3 ? bonusDone(day) : 0;
      const li = document.createElement('li');
      li.className = 'panel h-day'; li.id = 'h-' + key;
      const chipText = n === 3 ? (b ? `WON · +${b} BONUS` : 'DAY WON') : key === todayKey ? `${n} OF 3 SO FAR` : n === 0 ? 'NOT DONE' : `${n} OF 3`;
      li.innerHTML = `<div class="panel-head"><h2 class="h2"></h2><span class="chip mono${n === 3 ? ' won' : ''}"></span></div><ul class="sel-list"></ul>`;
      $('h2', li).textContent = dayTitle(key);
      $('.chip', li).textContent = chipText;
      const ul = $('ul', li);
      const add = (x, cls) => { const it = document.createElement('li'); it.className = (cls || '') + (x.d ? ' d' : ''); it.innerHTML = '<i></i><span></span>'; it.lastChild.textContent = x.t; ul.appendChild(it); };
      named.forEach((x) => add(x));
      bonus.forEach((x, i) => add(x, 'bonus' + (i === 0 ? ' bonus-first' : '')));
      list.appendChild(li);
    }
    if (!shown) { const li = document.createElement('li'); li.className = 'panel h-empty'; li.textContent = 'Nothing here yet. Name today’s three and your history starts.'; list.appendChild(li); }
  }
  function openHistoryDay(key) {
    if (isMin()) { selKey = key; const d = fromKey(key); viewMonth = new Date(d.getFullYear(), d.getMonth(), 1); setTab('garden'); return; }
    const t = fromKey(todayKey);
    if (fromKey(key) < addDays(t, -(HISTORY_DAYS - 1))) { toast('History keeps the last 90 days'); return; }
    const day = state.days[key];
    if (!(day && day.items.some((x) => x.t.trim()))) { toast(key === todayKey ? 'Name today’s three first' : 'Nothing planted that day'); return; }
    setTab('profile'); setProfileTab('history');
    const el = document.getElementById('h-' + key);
    if (!el) return;
    requestAnimationFrame(() => {
      el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
      el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
    });
  }

  /* ───────── Profile ───────── */
  const LEAF = 'M8 13 C4 11 3 7 4 3 C8 4 11 7 8 13Z';
  const SUN = 'M8 4.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6z';
  const FLAME = 'M8 1.5c1 2.5 4 4 4 7.5a4 4 0 0 1-8 0c0-1.6.8-2.7 1.8-3.6C6 7 7 7.5 7.5 6 7.8 4.6 7.6 3 8 1.5z';
  const SUNNY = `<svg viewBox="0 0 48 48" aria-hidden="true">
    <circle cx="24" cy="21" r="16" fill="#FFE3A3" opacity=".45"/>
    <circle cx="24" cy="21" r="12" fill="#F2A93B" stroke="#C9781C" stroke-width="1.4"/>
    <path d="M0 48 V42 C10 33 38 33 48 42 V48Z" fill="#4C9363"/>
    <circle cx="20" cy="20" r="1.5" fill="#5A3A08"/><circle cx="28" cy="20" r="1.5" fill="#5A3A08"/>
    <path d="M20.6 24.4 q3.4 3 6.8 0" fill="none" stroke="#5A3A08" stroke-width="1.5" stroke-linecap="round"/>
    <circle cx="17.6" cy="23.4" r="1.6" fill="#F29A8E" opacity=".8"/><circle cx="30.4" cy="23.4" r="1.6" fill="#F29A8E" opacity=".8"/>
  </svg>`;
  function renderProfile() {
    const name = state.name || '';
    if (typeof renderGoalsHint === 'function') renderGoalsHint();
    const av = $('#avatar');
    if (!av.firstElementChild) av.innerHTML = SUNNY;
    const ni = $('#nameInput'); if (document.activeElement !== ni) ni.value = name;
    const s = stats();
    const firstK = Object.keys(state.days).filter((k) => state.days[k].items.some((x) => x.t.trim())).sort()[0];
    $('#whoSub').textContent = isMin() && firstK ? `Growing since ${fmt(fromKey(firstK), { month: 'short', day: 'numeric' })}` : `${s.total} ${s.total === 1 ? 'day' : 'days'} won`;
    $('#mStats').innerHTML = [[s.cur, 'day streak'], [s.best, 'best streak'], [s.total, 'days won']].map(([n, l]) => `<span><b>${n}</b>${l}</span>`).join('');
    $('#weekCount').textContent = isMin() ? `${Math.min(s.week, 5)} of 5 days` : `${Math.min(s.week, 5)} / 5 DAYS`;
    const onSet = isMin() && profPage === 'settings';
    $('#mSetBack').hidden = $('#mSetTitle').hidden = !onSet;
    $('.who').hidden = onSet; $('#mStats').hidden = onSet;
    if (isMin()) { $('#overview').hidden = onSet; $('#settings').hidden = !onSet; $('#history').hidden = true; }
    else if (!$('#overview').hidden && !$('#settings').hidden) setProfileTab(profTab);
    else if (!$('#overview').hidden || !$('#settings').hidden || !$('#history').hidden) {} else setProfileTab(profTab);
    $('#weekBars').innerHTML = [0, 1, 2, 3, 4].map((k) => `<i class="${k < s.week ? 'on' : ''}"></i>`).join('');
    $('#weekHint').textContent = s.week >= 5 ? 'Goal reached this week. Nice.' : `${5 - s.week} more ${5 - s.week === 1 ? 'day' : 'days'} won to hit your goal this week.`;
    const badges = [
      ['First leaf', s.anyDone, LEAF, ''], ['First day won', s.total >= 1, SUN, ''], ['7-day streak', s.best >= 7, FLAME, `${s.best}/7`],
      ['Full week', s.week >= 5, SUN, `${s.week}/5`], ['30 days won', s.total >= 30, SUN, `${s.total}/30`], ['100 days won', s.total >= 100, SUN, `${s.total}/100`]
    ];
    $('#badgeCount').textContent = `${badges.filter((b) => b[1]).length}${isMin() ? ' of ' : ' / '}${badges.length}`;
    $('#badges').innerHTML = badges.map(([n, got, icon, prog]) => `<div class="badge${got ? ' got' : ''}"><b><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${icon}"/></svg></b>${n}${got ? '' : (prog ? `<em>${prog}</em>` : '') + '<span class="sr-only"> (locked)</span>'}</div>`).join('');
    $$('.switch').forEach((sw) => sw.setAttribute('aria-checked', String(!!state.settings[sw.dataset.key])));
    $('#times').hidden = !state.settings.morning;
    $('#bonusNRow').hidden = !state.settings.bonus;
    $$('#bonusNs button').forEach((b) => b.setAttribute('aria-checked', String(+b.dataset.n === bonusN())));
    $('#bonusSub').textContent = `Up to ${bonusN()} extras, unlocked once you win the day. They never affect your streak.`;
    $('#goalViewRow').hidden = !state.settings.goals;
    $('#goalDisplayRow').hidden = !state.settings.goals;
    $$('#goalDisplays button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.d === (state.settings.goalsDisplay || 'slides'))));
    $('#habitMonthRow').hidden = !state.settings.habits;
    $$('#habitMonths button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.m === (state.settings.habitsMonth || 'large'))));
    $$('#goalViews button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.view === (state.settings.goalsView || 'trail'))));
    $$('#times button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.time === state.settings.time)));
    applyTheme();
    if (!$('#history').hidden) renderHistory(); // keeps "Today / Yesterday" right after midnight
  }
  $('#nameInput').addEventListener('input', (e) => { state.name = e.target.value; save(); renderProfile(); });
  $('#nameInput').addEventListener('change', (e) => { state.name = e.target.value.replace(/\s+/g, ' ').trim(); e.target.value = state.name; save(); });
  let profTab = 'overview', profPage = 'main'; // profPage: minimal style's Profile vs its Settings page
  function openMSettings() { profPage = 'settings'; renderProfile(); $('#main').scrollTop = 0; setTimeout(() => $('#mSetBack').focus(), 0); }
  function closeMSettings() { profPage = 'main'; renderProfile(); $('#main').scrollTop = 0; $('#mGear').focus(); }
  $('#mGear').addEventListener('click', openMSettings);
  $('#mSetBack').addEventListener('click', closeMSettings);
  function setProfileTab(t) {
    profTab = t;
    $('#tabOverview').setAttribute('aria-selected', String(t === 'overview'));
    $('#tabHistory').setAttribute('aria-selected', String(t === 'history'));
    $('#tabSettings').setAttribute('aria-selected', String(t === 'settings'));
    $('#overview').hidden = t !== 'overview';
    $('#history').hidden = t !== 'history';
    $('#settings').hidden = t !== 'settings';
    if (t === 'history') renderHistory();
  }
  $('#tabOverview').addEventListener('click', () => setProfileTab('overview'));
  $('#tabHistory').addEventListener('click', () => setProfileTab('history'));
  $('#tabSettings').addEventListener('click', () => setProfileTab('settings'));
  $('#themes').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state.settings.theme = b.dataset.theme; save(); applyTheme(); });
  $('#styles').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.dataset.s === state.settings.style) return;
    state.settings.style = b.dataset.s; profPage = 'settings'; save(); applyTheme(); renderToday(); setTab(tab);
    if (isMin()) $('#styles').scrollIntoView({ block: 'center' });
    else { setProfileTab('settings'); $('#styles').scrollIntoView({ block: 'center' }); }
    toast(isMin() ? 'Minimal style on' : 'Classic style on');
  });
  $$('.switch').forEach((sw) => sw.addEventListener('click', () => {
    const k = sw.dataset.key; state.settings[k] = !state.settings[k]; save(); renderProfile();
    if (k === 'haptics' && state.settings.haptics) buzz(12);
    if (k === 'sound' && state.settings.sound) tone(587.33, 0, 0.8, 0.08);
    if (k === 'carry') renderCarry();
    if (k === 'bonus') renderToday();
    if (k === 'habits') { updateGoalsNav(); toast(state.settings.habits ? 'Habits tab added' : 'Habits tab hidden · your habits are kept'); }
    if (k === 'goals') { updateGoalsNav(); toast(state.settings.goals ? 'Goals tab added' : 'Goals tab hidden · your goals are kept'); }
    if (k === 'morning' || k === 'evening') syncReminders(true);
  }));
  $('#bonusNs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state.settings.bonusN = +b.dataset.n; save(); renderProfile(); renderToday(); });
  $('#times').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state.settings.time = b.dataset.time; save(); renderProfile(); syncReminders(true); });
  $('#exportBtn').addEventListener('click', async () => {
    const text = JSON.stringify(state, null, 2);
    try { await navigator.clipboard.writeText(text); toast('History copied to clipboard'); }
    catch (e) { toast('Could not copy on this device'); }
  });
  let clearArmed = 0;
  $('#clearBtn').addEventListener('click', (e) => {
    const b = e.currentTarget;
    if (Date.now() - clearArmed > 3000) { clearArmed = Date.now(); b.textContent = 'Tap again to clear today'; setTimeout(() => (b.textContent = 'Clear today'), 3000); return; }
    clearArmed = 0; b.textContent = 'Clear today';
    delete state.days[todayKey]; save(); renderToday(); setTab('today'); toast('Today cleared');
  });

  /* hide the floating nav while typing so the keyboard doesn't push it over the inputs */
  const app = $('.app');
  document.addEventListener('focusin', (e) => { if (e.target.matches('input')) app.classList.add('typing'); });
  document.addEventListener('focusout', (e) => { if (e.target.matches('input')) setTimeout(() => { if (!document.activeElement?.matches('input')) app.classList.remove('typing'); }, 0); });

  /* tap the sun on a won day to replay the sunrise */
  $('#sun').addEventListener('click', () => {
    if (!isWon(today())) return;
    renderToday({ celebrate: true }); chimeWin(); buzz(14);
  });

  /* ───────── Goals (optional tab): up to 3 active goals ───────── */
  const MAX_GOALS = 3;
  state.goals = state.goals || { items: [], achieved: [] };
  state.goals.items ||= []; state.goals.achieved ||= []; // "achieved" is shown as Completed
  state.ui = state.ui || {};
  let selGoal = 0, goalsPage = 'list', mGoalOpen = false;
  const pl = (n, w) => `${n} ${n === 1 ? w : w + (w === w.toUpperCase() ? 'S' : 's')}`;
  /* Task goals are split into milestones: g.milestones = [{ id, name, tasks: [{ t, d }] }].
     Older saves had one flat g.checks list; it becomes a single "Steps" milestone. */
  const newMs = (name, tasks = []) => ({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, tasks });
  function migrateGoal(g) {
    if (g.checks || (g.type === 'checks' && !g.milestones)) {
      if (!g.milestones) g.milestones = [newMs('Steps', g.checks || [])];
      delete g.checks;
    }
    return g;
  }
  state.goals.items.forEach(migrateGoal); state.goals.achieved.forEach(migrateGoal);
  const tasksOf = (g) => (g.milestones || []).flatMap((m) => m.tasks);
  const msDone = (m) => m.tasks.length > 0 && m.tasks.every((t) => t.d);
  const msIndexNow = (g) => { const i = g.milestones.findIndex((m) => !msDone(m)); return i < 0 ? g.milestones.length - 1 : i; };
  const gk = (g) => g.id ?? g.name;
  const selMs = {}; // selected milestone per goal (not saved)
  const msSel = (g) => { let i = selMs[gk(g)]; if (i == null || i >= g.milestones.length) i = selMs[gk(g)] = msIndexNow(g); return i; };
  const goalPct = (g) => {
    if (g.type === 'checks') { const ts = tasksOf(g); return ts.length ? ts.filter((c) => c.d).length / ts.length : 0; }
    return g.target > 0 ? Math.min(1, (g.current || 0) / g.target) : 0;
  };
  const goalProgressText = (g) => {
    if (g.type !== 'checks') return `${g.current || 0} of ${g.target}${g.unit ? ' ' + g.unit : ''}`;
    const ts = tasksOf(g);
    return ts.length ? `${ts.filter((c) => c.d).length} of ${pl(ts.length, 'task')}` : 'No tasks yet';
  };
  const COLOR_DOT = { forest: '#4C9363', amber: '#E9A23B', clay: '#A8653F' };
  function deadlineInfo(g) {
    if (!g.deadline) return { text: 'NO DEADLINE', overdue: false };
    const d = fromKey(g.deadline), left = Math.round((d - fromKey(todayKey)) / 864e5);
    const when = fmt(d, { month: 'short', day: 'numeric' }).toUpperCase();
    if (left < 0) return { text: `OVERDUE · ${pl(-left, 'DAY')}`, overdue: true, daysOver: -left };
    return { text: left === 0 ? 'DUE TODAY' : `BY ${when} · ${pl(left, 'DAY')} LEFT`, overdue: false };
  }
  const goalMeta = (g) => deadlineInfo(g).text;
  function updateGoalsNav() {
    const on = !!state.settings.goals;
    $('#nav button[data-tab="goals"]').hidden = !on;
    $('#nav button[data-tab="habits"]').hidden = !state.settings.habits;
    $('#nav').classList.toggle('five', on && !!state.settings.habits);
    if ((!on && tab === 'goals') || (!state.settings.habits && tab === 'habits')) setTab('today');
  }

  /* Any progress change goes through here, so the celebration only fires on a real move to 100%. */
  function changeGoal(g, fn, opts = {}) {
    const before = goalPct(g), m = opts.ms, wasDone = m ? msDone(m) : true;
    fn(); save();
    if (m && !wasDone && msDone(m) && goalPct(g) < 1 && g.milestones.length > 1) {
      const k = msIndexNow(g); selMs[gk(g)] = k;
      tone(659.25, 0, 0.5, 0.08); tone(880, 0.12, 0.8, 0.07); buzz([12, 50, 20]);
      toast(`${m.name} reached · on to ${g.milestones[k].name}`);
    } else if (opts.feedback) { tone(659.25, 0, 0.9, 0.08); buzz(12); }
    renderGoals();
    checkGoalDone(g, before);
  }

  function renderGoals() {
    const items = state.goals.items, ach = state.goals.achieved, view = state.settings.goalsView || 'trail';
    const onCompleted = goalsPage === 'completed';
    $('#goalsCompleted').hidden = !onCompleted;
    $('#goalsHead').hidden = onCompleted;
    if (onCompleted) {
      ['#goalsEmpty', '#goalsTrail', '#goalsCards', '#goalsCompletedLink'].forEach((s) => ($(s).hidden = true));
      renderCompleted();
      return;
    }
    items.forEach(migrateGoal);
    if (selGoal >= items.length) selGoal = Math.max(0, items.length - 1);
    const full = items.length >= MAX_GOALS;
    $('#goalAdd').classList.toggle('full', full);
    $('#goalAdd').setAttribute('aria-label', full ? 'Add a goal (3 of 3 used)' : 'Add a goal');
    $('#goalCount').textContent = items.length ? `${items.length} / ${MAX_GOALS}` : '';
    $('#goalShowBtn').hidden = !items.length;
    $('#goalsEmpty').hidden = items.length > 0;
    const min = isMin();
    if (!items.length) mGoalOpen = false;
    const open = min && mGoalOpen, trail = min ? open : view === 'trail';
    $('#goalsHead').hidden = open;
    $('#mGoalBack').hidden = !open;
    $('#mGoalSub').hidden = open || !items.length;
    $('#mGoalSub').textContent = pl(items.length, 'goal') + (ach.length ? ` · ${ach.length} completed` : '');
    $('#mGoalList').hidden = !min || open || !items.length;
    $('#goalsTrail').hidden = !items.length || !trail;
    $('#goalsCards').hidden = !items.length || min || view !== 'cards';
    if (items.length && trail) renderTrail();
    if (items.length && !min && view === 'cards') renderGoalCards();
    if (items.length && min && !open) renderMGoalList();
    $('#goalsCompletedLink').hidden = !ach.length || open;
    $('#completedCount').textContent = min ? `· ${ach.length}` : pl(ach.length, 'goal');
  }
  // Minimal style: a calm list of goals; tapping one opens its trail page
  function renderMGoalList() {
    $('#mGoalList').innerHTML = state.goals.items.map((g, i) => {
      const p = Math.round(goalPct(g) * 100), left = g.deadline ? Math.round((fromKey(g.deadline) - fromKey(todayKey)) / 864e5) : null;
      const prog = g.type === 'checks' && g.milestones && g.milestones.length > 1 && p < 100 ? `Next: ${g.milestones[msIndexNow(g)].name}` : goalProgressText(g);
      const dl = left == null ? '' : left < 0 ? `${pl(-left, 'day')} overdue` : left === 0 ? 'due today' : `${pl(left, 'day')} left`;
      return `<li><button class="m-grow" data-g="${i}" aria-label="${escapeHtml(g.name)}, ${p} percent"><span class="m-g1"><i style="background:${COLOR_DOT[g.color] || COLOR_DOT.forest}"></i><b>${escapeHtml(g.name)}</b><em>${p}%</em></span>${g.why ? `<span class="m-gwhy">${escapeHtml(g.why)}</span>` : ''}<i class="m-bar"><i style="width:${Math.max(p, 1.5)}%"></i></i><span class="m-gmeta${left != null && left < 0 ? ' od' : ''}">${escapeHtml([prog, dl].filter(Boolean).join(' · '))}</span></button></li>`;
    }).join('');
  }

  function renderTrail() {
    const items = state.goals.items, g = items[selGoal], p = goalPct(g);
    const chips = $('#goalChips'); chips.innerHTML = ''; chips.style.setProperty('--n', items.length);
    items.forEach((x, i) => {
      const b = document.createElement('button');
      b.className = 'g-chip'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(i === selGoal));
      b.innerHTML = '<span class="gch-name"><i></i><span></span></span><span class="gch-pct"></span>';
      $('i', b).style.background = COLOR_DOT[x.color] || COLOR_DOT.forest;
      $('.gch-name span', b).textContent = x.name;
      $('.gch-pct', b).textContent = `${Math.round(goalPct(x) * 100)}%`;
      b.setAttribute('aria-label', `${x.name}, ${Math.round(goalPct(x) * 100)} percent`);
      b.addEventListener('click', () => { selGoal = i; renderGoals(); });
      chips.appendChild(b);
    });
    const path = $('#trailPath'), len = path.getTotalLength();
    $('#trailDone').style.strokeDasharray = `${p} 1`;
    const pt = path.getPointAtLength(len * p), w = $('#trailWalker');
    w.setAttribute('cx', pt.x.toFixed(1)); w.setAttribute('cy', pt.y.toFixed(1));
    const dots = $('#trailDots'); dots.innerHTML = '';
    const ms = g.type === 'checks' ? g.milestones : [];
    if (ms.length > 1) {
      // One camp at the end of each milestone; the last one sits at the summit flag
      const all = tasksOf(g).length, sel = msSel(g), now = msIndexNow(g), n = ms.length, GAP = 0.1;
      let acc = 0;
      const fs = ms.map((m, k) => { acc += m.tasks.length; return k === n - 1 ? 1 : all ? acc / all : (k + 1) / n; });
      // keep camps apart (empty milestones would otherwise stack on one spot) and off the start/summit
      for (let k = 0; k < n - 1; k++) fs[k] = Math.max(fs[k], k ? fs[k - 1] + GAP : 0.06);
      for (let k = n - 2; k >= 0; k--) fs[k] = Math.min(fs[k], fs[k + 1] - GAP, 0.9);
      ms.forEach((m, k) => {
        const top = k === n - 1, q = path.getPointAtLength(len * Math.max(0.02, fs[k])), x = q.x.toFixed(1), y = q.y.toFixed(1);
        const cls = msDone(m) ? 'done' : k === now ? 'now' : 'todo';
        const name = m.name.length > 14 ? m.name.slice(0, 13) + '…' : m.name;
        // selected camp's name in a pill beside it (left near the summit), clear of the walker below
        const pw = name.length * 6.2 + 14, left = top || q.x + 14 + pw > 340, px = left ? q.x - 14 - pw : q.x + 14;
        const label = k !== sel ? '' : `<rect class="tc-pill" x="${px.toFixed(1)}" y="${(q.y - 9).toFixed(1)}" width="${pw.toFixed(1)}" height="18" rx="9"/><text class="tc-label" x="${(px + pw / 2).toFixed(1)}" y="${(q.y + 3.5).toFixed(1)}" text-anchor="middle">${escapeHtml(name.toUpperCase())}</text>`;
        dots.insertAdjacentHTML('beforeend', `<g class="trail-camp ${cls}${k === sel ? ' sel' : ''}${top ? ' top' : ''}" data-k="${k}" role="button" tabindex="0" aria-label="Milestone ${k + 1}${top ? ', summit' : ''}: ${escapeHtml(m.name)}"><circle class="tc-hit" cx="${x}" cy="${y}" r="18"/><circle class="tc-glow" cx="${x}" cy="${y}" r="15"/><circle class="tc-dot" cx="${x}" cy="${y}" r="8.5"/>${cls === 'done' ? `<path class="tc-check" d="M${q.x - 3.8} ${q.y + 0.2} l2.8 2.8 l5 -5.6"/>` : ''}${label}</g>`);
      });
    }
    const marks = ms.length > 1 || g.type !== 'checks' ? (ms.length > 1 ? [] : [0.25, 0.5, 0.75]) : (() => { const ts = tasksOf(g); return ts.map((c, i) => (i + 1) / ts.length); })();
    marks.forEach((m) => {
      if (m >= 0.999) return; // the summit flag marks 100%
      const q = path.getPointAtLength(len * m);
      dots.insertAdjacentHTML('beforeend', `<circle class="trail-dot${p >= m ? ' on' : ''}" cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="6"/>`);
    });
    const info = deadlineInfo(g);
    $('#trailSvg').setAttribute('aria-label', `${g.name}: ${Math.round(p * 100)} percent of the way to the summit`);
    $('#trailMeta').textContent = info.text;
    $('#trailMeta').classList.toggle('overdue', info.overdue);
    $('#trailPct').textContent = `${Math.round(p * 100)}%`;
    $('#trailName').textContent = g.name;
    $('#trailWhy').hidden = !g.why;
    $('#trailWhy').textContent = g.why ? `“${g.why}”` : '';
    const nextTxt = p >= 1 ? '' : ms.length > 1
      ? (() => { const ts = tasksOf(g); return `NEXT · ${ms[msIndexNow(g)].name.toUpperCase()} · ${ts.filter((c) => c.d).length}/${ts.length}`; })()
      : goalProgressText(g).toUpperCase();
    $('#trailNext').hidden = !nextTxt; $('#trailNext').textContent = nextTxt;
    $('#trailOverdue').hidden = !info.overdue;
    $('#trailOverdueText').textContent = info.overdue ? `This goal is ${pl(info.daysOver, 'day')} past its deadline.` : '';
    renderGoalDetail(g, $('#gDetail'), selGoal);
  }
  // Tap a camp on the trail to open that milestone
  const pickCamp = (el) => { const g = state.goals.items[selGoal]; selMs[gk(g)] = +el.dataset.k; buzz(6); renderGoals(); };
  $('#trailDots').addEventListener('click', (e) => { const c = e.target.closest('.trail-camp'); if (c) pickCamp(c); });
  $('#trailDots').addEventListener('keydown', (e) => { const c = e.target.closest('.trail-camp'); if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pickCamp(c); } });

  /* The section under the trail (and inside an opened card):
     milestone tabs → header (name, + task, ✎ goal) → tasks, or the counter for number goals.
     Tasks: tick, tap text to rename, × to delete, drag ⋮⋮ (or arrow keys on it) to reorder. */
  let detailFocus = null; // { kind: 'add' } | { kind: 'handle', i }
  const PLUS_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14 M5 12h14"/></svg>';
  const EDIT_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4Z M13.5 6.5l4 4"/></svg>';
  function msRing(m) {
    if (msDone(m)) return '<span class="ms-ring done" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3.5 8.4l2.9 2.8L12.5 5"/></svg></span>';
    const p = m.tasks.length ? m.tasks.filter((t) => t.d).length / m.tasks.length : 0, c = 2 * Math.PI * 7;
    return `<span class="ms-ring" aria-hidden="true"><svg viewBox="0 0 18 18"><circle cx="9" cy="9" r="7"/><circle class="on" cx="9" cy="9" r="7" stroke-dasharray="${(c * p).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 9 9)"/></svg></span>`;
  }
  function addMilestone(g) {
    openDialog({ title: 'New milestone', input: { value: '', placeholder: 'Like “Long runs”' }, ok: 'Add', danger: false }, (v) => {
      g.milestones.push(newMs(v)); selMs[gk(g)] = g.milestones.length - 1;
      save(); detailFocus = { kind: 'add' }; renderGoals(); toast('Milestone added');
    });
  }
  function milestoneMenu(g, k) {
    const m = g.milestones[k], many = g.milestones.length > 1;
    openDialog({
      title: 'Milestone', input: { value: m.name, placeholder: 'Milestone name' }, ok: 'Save', danger: false,
      extra: many ? { text: 'Delete milestone', fn: () => confirmDelete('Delete milestone?', `“${m.name}”${m.tasks.length ? ` and its ${pl(m.tasks.length, 'task')}` : ''} will be deleted.`, () => {
        changeGoal(g, () => { g.milestones.splice(g.milestones.indexOf(m), 1); selMs[gk(g)] = Math.max(0, Math.min(k, g.milestones.length - 1)); });
        toast('Milestone deleted');
      }) } : null,
    }, (v) => { m.name = v; save(); renderGoals(); });
  }
  function renderGoalDetail(g, box, gi) {
    box.innerHTML = '';
    const focus = detailFocus; detailFocus = null;
    const isTasks = g.type === 'checks';
    let mi = 0, m = null, list = [], multi = false;
    if (isTasks) { migrateGoal(g); mi = msSel(g); m = g.milestones[mi]; list = m.tasks; multi = g.milestones.length > 1; }
    // Milestone tabs
    if (isTasks) {
      const tabs = document.createElement('div'); tabs.className = 'ms-tabs' + (multi ? '' : ' single');
      tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Milestones');
      if (multi) g.milestones.forEach((x, k) => {
        const b = document.createElement('button');
        b.className = 'ms-tab' + (msDone(x) ? ' done' : ''); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(k === mi));
        b.innerHTML = msRing(x) + '<span class="ms-name"></span>';
        $('.ms-name', b).textContent = x.name;
        b.setAttribute('aria-label', `${x.name}, ${x.tasks.filter((t) => t.d).length} of ${pl(x.tasks.length, 'task')} done${k === mi ? '. Tap to rename or delete' : ''}`);
        b.addEventListener('click', () => { if (k === mi) milestoneMenu(g, k); else { selMs[gk(g)] = k; renderGoals(); } });
        tabs.appendChild(b);
      });
      const add = document.createElement('button');
      add.className = 'ms-add'; add.setAttribute('aria-label', 'Add a milestone');
      add.innerHTML = multi ? PLUS_SVG : PLUS_SVG + '<span>Milestone</span>';
      add.addEventListener('click', () => addMilestone(g));
      tabs.appendChild(add);
      box.appendChild(tabs);
      if (multi) requestAnimationFrame(() => { const on = $('.ms-tab[aria-selected="true"]', tabs); if (!on) return; const l = on.offsetLeft - tabs.offsetLeft, r = l + on.offsetWidth + 60; if (r > tabs.scrollLeft + tabs.clientWidth) tabs.scrollLeft = r - tabs.clientWidth; else if (l < tabs.scrollLeft) tabs.scrollLeft = Math.max(0, l - 20); });
    }
    // Header
    const head = document.createElement('div'); head.className = 'row-head gd-head';
    const done = list.filter((c) => c.d).length;
    head.innerHTML = `<h2 class="h2"><span class="gd-title"></span>${isTasks && list.length ? ` <span class="mono gd-count">· ${done} OF ${list.length}</span>` : ''}</h2><div class="gd-tools">${isTasks ? `<button class="gd-btn gd-add" aria-label="Add a task">${PLUS_SVG}</button>` : ''}<button class="gd-btn gd-edit" aria-label="Edit goal">${EDIT_SVG}</button></div>`;
    $('.gd-title', head).textContent = isTasks ? (multi ? m.name : 'Tasks') : 'Progress';
    $('.gd-edit', head).addEventListener('click', () => openGoalSheet(gi));
    $('.gd-add', head)?.addEventListener('click', () => openAddCheck(box));
    box.appendChild(head);
    if (!isTasks) {
      const p = goalPct(g), c = document.createElement('div'); c.className = 'g-count';
      c.innerHTML = `<span class="g-count-n"></span><div class="g-counter"><button class="gc-btn" aria-label="Decrease progress">−</button><i class="gc-bar"><b style="width:${Math.round(p * 100)}%"></b></i><button class="gc-btn dark" aria-label="Increase progress">+</button></div>`;
      $('.g-count-n', c).innerHTML = `${g.current || 0}<small> / ${g.target}${g.unit ? ' ' + escapeHtml(g.unit) : ''}</small>`;
      const [minus, plus] = $$('.gc-btn', c);
      minus.addEventListener('click', () => changeGoal(g, () => { g.current = Math.max(0, (g.current || 0) - 1); }));
      plus.addEventListener('click', () => changeGoal(g, () => { g.current = Math.min(g.target, (g.current || 0) + 1); }, { feedback: true }));
      box.appendChild(c);
      return;
    }
    const ol = document.createElement('ol'); ol.className = 'g-checks';
    const next = list.findIndex((c) => !c.d), many = list.length > 1;
    list.forEach((c, i) => {
      const li = document.createElement('li');
      li.className = 'g-check' + (c.d ? ' done' : '') + (i === next ? ' next' : ''); li.dataset.i = i;
      li.innerHTML = `${many ? '<button class="gk-handle" aria-label="Move task. Use arrow up or down">⋮⋮</button>' : ''}<button class="gk-box" aria-pressed="${c.d}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5"/></svg></button><span class="gk-text" role="button" tabindex="0"></span>${i === next ? '<span class="gk-next">NEXT</span>' : ''}<button class="gk-del" aria-label="Delete task">×</button>`;
      const txt = $('.gk-text', li); txt.textContent = c.t; txt.setAttribute('aria-label', `Rename: ${c.t}`);
      $('.gk-box', li).setAttribute('aria-label', (c.d ? 'Mark not done: ' : 'Mark done: ') + c.t);
      $('.gk-box', li).addEventListener('click', () => changeGoal(g, () => { c.d = !c.d; }, { feedback: !c.d, ms: m }));
      $('.gk-del', li).addEventListener('click', () => confirmDelete('Delete task?', `“${c.t}” will be removed from ${multi ? m.name : 'this goal'}.`, () => { changeGoal(g, () => { list.splice(list.indexOf(c), 1); }); toast('Task deleted'); }));
      // rename in place
      const startRename = () => {
        const inp = document.createElement('input');
        inp.className = 'gk-input'; inp.maxLength = 60; inp.value = c.t; inp.setAttribute('aria-label', 'Task name');
        txt.replaceWith(inp); inp.focus(); inp.select();
        let fin = false;
        const finish = (keep) => {
          if (fin) return; fin = true;
          const v = inp.value.replace(/\s+/g, ' ').trim();
          if (keep && v && v !== c.t) { c.t = v; save(); }
          renderGoals();
        };
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); });
        inp.addEventListener('blur', () => finish(true));
      };
      txt.addEventListener('click', startRename);
      txt.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); startRename(); } });
      // reorder within this milestone
      const h = $('.gk-handle', li);
      if (h) {
        h.addEventListener('keydown', (e) => {
          const j = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : -1;
          if (j < 0 || j >= list.length) return;
          e.preventDefault();
          [list[i], list[j]] = [list[j], list[i]];
          save(); detailFocus = { kind: 'handle', i: j }; renderGoals();
        });
        h.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          li.classList.add('dragging');
          const mid = (el) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };
          const move = (ev) => {
            let prev, nx;
            while ((prev = li.previousElementSibling) && ev.clientY < mid(prev)) ol.insertBefore(li, prev);
            while ((nx = li.nextElementSibling) && ev.clientY > mid(nx)) ol.insertBefore(nx, li);
          };
          const end = () => {
            removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
            const order = $$('li', ol).map((x) => +x.dataset.i);
            if (order.some((k, n) => k !== n)) { m.tasks = order.map((k) => list[k]); save(); buzz(8); }
            renderGoals();
          };
          addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
        });
      }
      ol.appendChild(li);
    });
    if (!list.length) {
      const e = document.createElement('p'); e.className = 'g-note-muted g-first';
      e.textContent = multi ? `No tasks in ${m.name} yet. Add the first one below.` : 'Break the goal into small tasks. Add your first one below.';
      box.appendChild(e);
    } else box.appendChild(ol);
    const add = document.createElement('form'); add.className = 'g-addcheck';
    add.innerHTML = '<input class="gac-input" maxlength="60" placeholder="Add a task" autocomplete="off" enterkeyhint="done" aria-label="New task"><button type="submit">Add</button>';
    const ai = $('input', add);
    add.hidden = !!list.length && focus?.kind !== 'add';
    ai.addEventListener('keydown', (e) => { if (e.key === 'Escape' && list.length) { ai.value = ''; add.hidden = true; } });
    ai.addEventListener('blur', () => setTimeout(() => { if (!ai.value.trim() && list.length && add.isConnected && !add.contains(document.activeElement)) add.hidden = true; }, 150));
    add.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = ai.value.replace(/\s+/g, ' ').trim(); if (!v) return;
      detailFocus = { kind: 'add' };
      changeGoal(g, () => { list.push({ t: v, d: false }); });
    });
    box.appendChild(add);
    if (focus?.kind === 'add') setTimeout(() => ai.focus({ preventScroll: false }), 0);
    if (focus?.kind === 'handle') $$('.gk-handle', ol)[focus.i]?.focus();
  }
  function openAddCheck(box) {
    const f = $('.g-addcheck', box); if (!f) return;
    f.hidden = false; $('input', f).focus();
  }
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  // Swipe left/right on the trail card to switch goals
  (() => {
    let x0 = null;
    const card = $('.trail-card');
    card.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
    card.addEventListener('pointerup', (e) => {
      if (x0 === null) return;
      const dx = e.clientX - x0, n = state.goals.items.length; x0 = null;
      if (Math.abs(dx) < 50 || n < 2) return;
      selGoal = (selGoal + (dx < 0 ? 1 : -1) + n) % n; buzz(6); renderGoals();
    });
    card.addEventListener('pointercancel', () => { x0 = null; });
  })();

  // Overdue actions (trail bar and cards)
  function overdueAction(i, kind) {
    if (kind === 'remove') { state.goals.items[i].deadline = ''; save(); renderGoals(); toast('Deadline removed'); }
    else openGoalSheet(i, { focusDate: true });
  }
  $('#trailOverdue').addEventListener('click', (e) => { const b = e.target.closest('[data-od]'); if (b) overdueAction(selGoal, b.dataset.od); });

  let openCard = -1;
  function renderGoalCards() {
    const ol = $('#goalsCards'); ol.innerHTML = '';
    if (openCard >= state.goals.items.length) openCard = -1;
    state.goals.items.forEach((g, i) => {
      const li = document.createElement('li');
      const p = Math.round(goalPct(g) * 100), info = deadlineInfo(g);
      let nx = null, nxMs = null;
      if (g.type === 'checks') for (const m of g.milestones) { const t = m.tasks.find((c) => !c.d); if (t) { nx = t; nxMs = m; break; } }
      const multi = g.type === 'checks' && g.milestones.length > 1;
      li.innerHTML = `<div class="g-card ${g.color || 'forest'}${info.overdue ? ' overdue' : ''}">
          <button class="gcd-main"><span class="mono"></span><b></b><span class="gcd-sub"></span><span class="gcd-foot"><i class="gcd-bar"><i style="width:${p}%"></i></i><span>${p}%</span></span></button>
          <div class="gcd-actions"></div>
        </div>`;
      $('.mono', li).textContent = `GOAL ${i + 1} · ${info.text}`;
      $('b', li).textContent = g.name;
      $('.gcd-sub', li).textContent = g.type !== 'checks' ? goalProgressText(g)
        : !tasksOf(g).length ? 'No tasks yet'
        : !nx ? 'All tasks done'
        : multi ? `Milestone ${msIndexNow(g) + 1} of ${g.milestones.length} · ${goalProgressText(g)}` : goalProgressText(g);
      const main = $('.gcd-main', li);
      main.setAttribute('aria-label', `${g.name}, ${goalProgressText(g)}, ${p} percent. ${g.type === 'checks' ? 'Show tasks' : 'Show progress'}`);
      main.setAttribute('aria-expanded', String(openCard === i));
      main.addEventListener('click', () => { openCard = openCard === i ? -1 : i; renderGoals(); });
      const acts = $('.gcd-actions', li);
      const addBtn = (cls, text, fn) => { const b = document.createElement('button'); b.className = cls; b.textContent = text; b.addEventListener('click', fn); acts.appendChild(b); };
      if (g.type === 'checks' && nx) addBtn('gcd-quick', `✓ Next: ${nx.t}`, () => changeGoal(g, () => { nx.d = true; }, { feedback: true, ms: nxMs }));
      if (g.type !== 'checks' && (g.current || 0) < g.target) addBtn('gcd-quick', `+1${g.unit ? ' ' + g.unit.replace(/s$/, '') : ''}`, () => changeGoal(g, () => { g.current = Math.min(g.target, (g.current || 0) + 1); }, { feedback: true }));
      if (info.overdue) {
        addBtn('gcd-od', 'Extend deadline', () => overdueAction(i, 'extend'));
        addBtn('gcd-od ghost', 'Remove date', () => overdueAction(i, 'remove'));
      }
      acts.hidden = !acts.children.length;
      if (openCard === i) {
        const d = document.createElement('div'); d.className = 'gcd-detail';
        renderGoalDetail(g, d, i);
        li.appendChild(d);
      }
      ol.appendChild(li);
    });
  }

  /* ───── Small dialog: confirm a delete, or ask for a name ───── */
  let cfAction = null, cfReturn = null, cfExtraFn = null, cfTimer = 0;
  function openDialog({ title, text = '', input = null, ok = 'Delete', danger = true, extra = null }, onOk) {
    clearTimeout(cfTimer);
    cfAction = onOk; cfExtraFn = extra ? extra.fn : null;
    if (!$('#confirm').contains(document.activeElement)) cfReturn = document.activeElement;
    $('#cfTitle').textContent = title;
    $('#cfText').textContent = text; $('#cfText').hidden = !text;
    const inp = $('#cfInput'); inp.hidden = !input;
    if (input) { inp.value = input.value || ''; inp.placeholder = input.placeholder || ''; }
    $('#cfOk').textContent = ok; $('#cfOk').classList.toggle('safe', !danger);
    $('#cfExtra').hidden = !extra; if (extra) $('#cfExtra').textContent = extra.text;
    const w = $('#confirm'); w.classList.remove('out'); w.hidden = false;
    setTimeout(() => { if (input) { inp.focus(); inp.select(); } else $('#cfCancel').focus(); }, 60);
  }
  const confirmDelete = (title, text, onYes) => openDialog({ title, text }, onYes);
  function hideDialog() { const w = $('#confirm'); w.classList.add('out'); cfTimer = setTimeout(() => (w.hidden = true), 180); }
  function closeConfirm(run) {
    const fn = cfAction; let v = null;
    if (run && !$('#cfInput').hidden) {
      v = $('#cfInput').value.replace(/\s+/g, ' ').trim();
      if (!v) { $('#cfInput').focus(); return; }
    }
    cfAction = null; hideDialog();
    if (run && fn) fn(v); else cfReturn?.focus?.();
  }
  $('#cfCancel').addEventListener('click', () => closeConfirm(false));
  $('#cfOk').addEventListener('click', () => closeConfirm(true));
  $('#cfExtra').addEventListener('click', () => { const f = cfExtraFn; cfAction = null; hideDialog(); if (f) setTimeout(f, 120); });
  $('#cfInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); closeConfirm(true); } });
  $('#confirm').addEventListener('click', (e) => { if (e.target.id === 'confirm') closeConfirm(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#confirm').hidden) closeConfirm(false); });

  /* ───── Completed page ───── */
  function renderCompleted() {
    const ol = $('#completedList'); ol.innerHTML = '';
    const list = state.goals.achieved.slice().reverse();
    if (!list.length) { const li = document.createElement('li'); li.className = 'panel c-empty'; li.textContent = 'No completed goals yet.'; ol.appendChild(li); return; }
    list.forEach((g) => {
      const li = document.createElement('li'); li.className = 'panel c-card';
      const reached = fmt(new Date(g.achievedAt), { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase();
      const days = g.createdAt ? Math.max(1, Math.round((g.achievedAt - g.createdAt) / 864e5)) : null;
      li.innerHTML = `<div class="c-head"><span class="c-flag" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 21V4" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/><path d="M6 4l11 4-11 4Z" fill="#E5533D"/></svg></span><b></b></div><span class="mono c-meta"></span><p class="c-why" hidden></p><div class="c-actions"><button class="c-reopen">Reopen</button><button class="c-delete">Delete</button></div>`;
      $('b', li).textContent = g.name;
      $('.c-meta', li).textContent = `REACHED ${reached} · ${goalProgressText(g).toUpperCase()}${days ? ` · ${pl(days, 'DAY')}` : ''}`;
      if (g.why) { $('.c-why', li).hidden = false; $('.c-why', li).textContent = `“${g.why}”`; }
      $('.c-reopen', li).addEventListener('click', () => reopenGoal(g));
      const del = $('.c-delete', li);
      del.addEventListener('click', () => confirmDelete('Delete this goal?', `“${g.name}” will be removed from Completed. This can’t be undone.`, () => {
        state.goals.achieved.splice(state.goals.achieved.indexOf(g), 1); save(); renderGoals(); toast('Completed goal deleted');
      }));
      ol.appendChild(li);
    });
  }
  function reopenGoal(g) {
    if (state.goals.items.length >= MAX_GOALS) { toast('3 of 3 goals. Finish or delete one to reopen this.'); return; }
    state.goals.achieved.splice(state.goals.achieved.indexOf(g), 1);
    const back = Object.assign({}, g); delete back.achievedAt;
    state.goals.items.push(back); selGoal = state.goals.items.length - 1;
    save(); goalsPage = 'list'; renderGoals();
    toast('Reopened · add a milestone or raise the target');
    setTimeout(() => openGoalSheet(selGoal), 250);
  }
  $('#goalsCompletedLink').addEventListener('click', () => { goalsPage = 'completed'; renderGoals(); $('#main').scrollTop = 0; });
  $('#completedBack').addEventListener('click', () => { goalsPage = 'list'; renderGoals(); });
  $('#mGoalList').addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (!b) return; selGoal = +b.dataset.g; mGoalOpen = true; renderGoals(); $('#main').scrollTop = 0; setTimeout(() => $('#mGoalBack').focus(), 0); });
  function closeMGoal() { const i = selGoal; mGoalOpen = false; renderGoals(); $(`#mGoalList [data-g="${i}"]`)?.focus(); }
  $('#mGoalBack').addEventListener('click', closeMGoal);

  /* ───── Goal reached ───── */
  let pendingGoal = null;
  function checkGoalDone(g, before = 0) {
    if (before >= 1 || goalPct(g) < 1 || pendingGoal) return;
    if (g.type === 'checks' && !tasksOf(g).length) return;
    pendingGoal = g;
    setTimeout(() => {
      $('#goalWinSub').textContent = `“${g.name}” is done. It moves to Completed and frees a slot for your next goal.`;
      const w = $('#goalWin'); w.classList.remove('out'); w.hidden = false;
      chimeWin(); buzz([16, 60, 30]);
      setTimeout(() => $('#goalWinBtn').focus(), 300);
    }, reduced ? 50 : 500);
  }
  function closeGoalWin(keep) {
    const g = pendingGoal, w = $('#goalWin'); if (!g || w.classList.contains('out')) return;
    w.classList.add('out');
    setTimeout(() => {
      w.hidden = true;
      const i = state.goals.items.indexOf(g);
      if (!keep && i >= 0) { state.goals.items.splice(i, 1); state.goals.achieved.push(Object.assign({}, g, { achievedAt: Date.now() })); openCard = -1; save(); }
      pendingGoal = null; renderGoals();
      toast(keep ? 'Kept in Goals · add a milestone or untick' : 'Moved to Completed');
    }, 330);
  }
  $('#goalWinBtn').addEventListener('click', () => closeGoalWin(false));
  $('#goalWinKeep').addEventListener('click', () => closeGoalWin(true));

  /* ───── Add / edit sheet ───── */
  let editing = -1, draft = null, origType = null;
  function openGoalSheet(i, opts = {}) {
    editing = i;
    const g = i >= 0 ? state.goals.items[i] : null;
    draft = g ? JSON.parse(JSON.stringify(g)) : { name: '', why: '', type: 'number', target: '', unit: '', current: 0, deadline: '', color: ['forest', 'amber', 'clay'][state.goals.items.length % 3] };
    draft.current ||= 0;
    origType = g ? g.type : null;
    $('#gsTitle').textContent = g ? 'Edit goal' : 'New goal';
    $('#gsSave').textContent = g ? 'Save changes' : 'Add goal';
    $('#gsDelete').hidden = !g;
    $('#gsName').value = draft.name; $('#gsWhy').value = draft.why || '';
    $('#gsTarget').value = draft.target || ''; $('#gsUnit').value = draft.unit || '';
    renderDate();
    $('#gsError').hidden = true;
    syncSheet();
    const s = $('#goalSheet'); s.classList.remove('out'); s.hidden = false;
    $('.sheet', s).scrollTop = 0;
    setTimeout(() => {
      if (opts.focusDate) { $('#gsDeadlineField').scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' }); $('#gsDateBtn').focus({ preventScroll: true }); $('#gsDeadlineField').classList.add('flash'); }
      else $('#gsName').focus();
    }, 350);
  }
  function syncSheet() {
    $$('#gsType button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.type === draft.type)));
    $$('#gsColors button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.color === draft.color)));
    const num = draft.type === 'number';
    if (!num && !draft.milestones) draft.milestones = [newMs('Steps')];
    $('#gsNumGroup').hidden = !num;
    $('#gsChecksGroup').hidden = num || (editing >= 0 && tasksOf(draft).length > 0);
    // Explain what happens to the other data when switching "Track by" on an existing goal
    const note = $('#gsTypeNote');
    const switched = editing >= 0 && origType && origType !== draft.type;
    note.hidden = !switched;
    if (switched) {
      const n = tasksOf(draft).length;
      note.textContent = num
        ? `Progress will be tracked by a number now. Your ${pl(n, 'task')} ${n === 1 ? 'is' : 'are'} kept and come${n === 1 ? 's' : ''} back if you switch again.`
        : `Progress will be tracked by tasks now. Your number (${draft.current || 0} of ${draft.target || 0}) is kept and comes back if you switch again.`;
    }
  }

  // Deadline: a styled button over the native date picker, plus quick picks
  function renderDate() {
    const b = $('#gsDateBtn');
    if (!draft.deadline) { b.innerHTML = '<span>No deadline</span><span class="mono">TAP TO SET</span>'; b.classList.remove('set'); }
    else {
      const d = fromKey(draft.deadline), left = Math.round((d - fromKey(todayKey)) / 864e5);
      b.innerHTML = '<span></span><span class="mono"></span>';
      b.firstChild.textContent = fmt(d, { month: 'short', day: 'numeric', year: 'numeric' });
      b.lastChild.textContent = left < 0 ? `${pl(-left, 'DAY')} AGO` : left === 0 ? 'TODAY' : pl(left, 'DAY');
      b.classList.add('set');
    }
    $('#gsDeadline').value = draft.deadline || '';
    $$('#gsDateQuick button').forEach((q) => q.setAttribute('aria-pressed', String(q.dataset.q === 'none' && !draft.deadline)));
  }
  $('#gsDateBtn').addEventListener('click', () => {
    const inp = $('#gsDeadline');
    try { if (inp.showPicker) { inp.showPicker(); return; } } catch (e) {}
    inp.focus(); inp.click();
  });
  $('#gsDeadline').addEventListener('change', (e) => { draft.deadline = e.target.value || ''; renderDate(); });
  $('#gsDateQuick').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const t = fromKey(todayKey);
    if (b.dataset.q === 'none') draft.deadline = '';
    else if (b.dataset.q === 'year') draft.deadline = keyOf(new Date(t.getFullYear(), 11, 31));
    else { const d = new Date(t); d.setMonth(d.getMonth() + (b.dataset.q === 'month' ? 1 : 3)); draft.deadline = keyOf(d); }
    renderDate();
  });

  function closeGoalSheet() { const s = $('#goalSheet'); s.classList.add('out'); $('#gsDeadlineField').classList.remove('flash'); setTimeout(() => (s.hidden = true), 240); }
  $('#gsType').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { draft.type = b.dataset.type; syncSheet(); } });
  $('#gsColors').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { draft.color = b.dataset.color; syncSheet(); } });
  $('#gsClose').addEventListener('click', closeGoalSheet);
  $('#goalSheet').addEventListener('click', (e) => { if (e.target.id === 'goalSheet') closeGoalSheet(); });
  $('#gsSave').addEventListener('click', () => {
    const err = (m) => { const el = $('#gsError'); el.textContent = m; el.hidden = false; el.scrollIntoView({ block: 'nearest' }); };
    const name = $('#gsName').value.replace(/\s+/g, ' ').trim();
    if (!name) return err('Give your goal a name.');
    draft.name = name;
    delete draft.short;
    draft.why = $('#gsWhy').value.trim();
    if (draft.type === 'number') {
      const t = parseInt($('#gsTarget').value, 10);
      if (!(t > 0)) return err('Set a target number, like 24.');
      draft.target = t; draft.unit = $('#gsUnit').value.trim(); draft.current = Math.min(draft.current || 0, t);
    } else {
      draft.milestones ||= [newMs('Steps')];
      draft.milestones.forEach((m) => { m.tasks = m.tasks.filter((c) => c.t && c.t.trim()); });
    }
    const before = editing >= 0 ? goalPct(state.goals.items[editing]) : 0;
    if (editing >= 0) state.goals.items[editing] = draft;
    else { if (state.goals.items.length >= MAX_GOALS) return err('You already have 3 goals.'); draft.id = Date.now(); draft.createdAt = Date.now(); state.goals.items.push(draft); selGoal = state.goals.items.length - 1; }
    const idx = state.goals.items.indexOf(draft);
    if (draft.type === 'checks' && !tasksOf(draft).length) { detailFocus = { kind: 'add' }; openCard = idx; selGoal = idx; }
    save(); closeGoalSheet(); renderGoals(); toast(editing >= 0 ? 'Goal saved' : 'Goal added');
    const g = draft; setTimeout(() => checkGoalDone(g, before), 300);
  });
  $('#gsDelete').addEventListener('click', () => confirmDelete('Delete this goal?', `“${state.goals.items[editing].name}” and its progress will be deleted. This can’t be undone.`, () => {
    state.goals.items.splice(editing, 1); openCard = -1; save(); closeGoalSheet(); renderGoals(); toast('Goal deleted');
  }));
  $('#goalAdd').addEventListener('click', () => {
    if (state.goals.items.length >= MAX_GOALS) { toast('3 of 3 goals. Finish or delete one to add another.'); buzz(8); return; }
    openGoalSheet(-1);
  });
  $('#goalAddEmpty').addEventListener('click', () => openGoalSheet(-1));
  $('#habitMonths').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state.settings.habitsMonth = b.dataset.m; save(); renderProfile(); });
  $('#goalDisplays').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state.settings.goalsDisplay = b.dataset.d; save(); renderProfile(); });

  /* Display mode: a calm, read-only look at your goals. Slideshow (one goal per screen) or Board (all at once). */
  let gsIdx = 0, gsTimer = 0, gsLock = null, gsDown = null, gsSwiped = false;
  const gsBoard = () => state.settings.goalsDisplay === 'board';
  const gsWake = async () => { try { gsLock = await navigator.wakeLock?.request('screen'); } catch { gsLock = null; } };
  function gsTile(g, i, wide) {
    const p = Math.round(goalPct(g) * 100), info = deadlineInfo(g);
    return `<button class="dm-tile${wide ? ' wide' : ''}" data-i="${i}" style="--gc:${COLOR_DOT[g.color] || COLOR_DOT.forest}" aria-label="${escapeHtml(g.name)}, ${p} percent. Open this goal">
      <span class="dm-meta mono${info.overdue ? ' overdue' : ''}"><i></i><span>${wide ? info.text : info.text.split(' · ').join('<br>')}</span></span>
      <span class="dm-tname">${escapeHtml(g.name)}</span>
      ${g.why ? `<span class="dm-twhy">“${escapeHtml(g.why)}”</span>` : '<span class="dm-twhy none">No why yet</span>'}
      <span class="dm-tfoot"><b>${p}%</b><span class="dm-bar"><i style="width:${Math.max(p, 2)}%"></i></span><span class="mono">${escapeHtml(goalProgressText(g).toUpperCase())}</span></span>
    </button>`;
  }
  function renderGoalShow(dir = 0) {
    const items = state.goals.items, w = $('#goalShow'), body = $('#dmBody'), foot = $('#dmFoot'), n = items.length;
    clearTimeout(gsTimer);
    if (!n) { closeGoalShow(); return; }
    w.classList.toggle('board', gsBoard());
    if (gsBoard()) {
      const ach = state.goals.achieved;
      $('#dmCount').textContent = `YOUR GOALS · ${n}`;
      body.innerHTML = `<div class="dm-grid">${items.map((g, i) => gsTile(g, i, i === 0 || n === 2)).join('')}</div>`
        + (ach.length ? `<p class="dm-ach">✓ <b>${ach.length} achieved</b> · ${escapeHtml(ach[ach.length - 1].name)}</p>` : '');
      foot.innerHTML = '';
      return;
    }
    gsIdx = (gsIdx + n) % n;
    const g = items[gsIdx], p = Math.round(goalPct(g) * 100), info = deadlineInfo(g);
    $('#dmCount').textContent = n > 1 ? `${gsIdx + 1} / ${n}` : 'YOUR GOAL';
    body.innerHTML = `<div class="dm-slide" style="--gc:${COLOR_DOT[g.color] || COLOR_DOT.forest};--dm-dx:${dir * 28}px">
      <span class="dm-meta mono${info.overdue ? ' overdue' : ''}"><i></i><span>${info.text}</span></span>
      <h2 class="dm-name">${escapeHtml(g.name)}</h2>
      ${g.why ? `<p class="dm-why">“${escapeHtml(g.why)}”</p>` : ''}
      <div class="dm-prog"><span class="dm-bar"><i style="width:${Math.max(p, 2)}%"></i></span><b>${p}%</b></div>
      <span class="mono dm-sub">${escapeHtml(goalProgressText(g).toUpperCase())}</span>
    </div>`;
    foot.innerHTML = n > 1 ? `<span class="dm-dots">${items.map((x, i) => `<button data-i="${i}" aria-label="Goal ${i + 1}: ${escapeHtml(x.name)}"${i === gsIdx ? ' aria-current="true"' : ''}><i></i></button>`).join('')}</span><span class="mono dm-hint">SWIPE OR TAP FOR NEXT</span>` : '';
    if (n > 1) gsTimer = setTimeout(() => gsGo(1), 9000);
  }
  const gsGo = (d) => { gsIdx += d; renderGoalShow(d); };
  function openGoalShow() {
    const w = $('#goalShow');
    gsIdx = (state.settings.goalsView || 'trail') === 'trail' ? selGoal : Math.max(0, openCard);
    w.classList.remove('out'); w.hidden = false;
    renderGoalShow(); buzz(6); gsWake();
    setTimeout(() => $('#dmClose').focus(), 50);
  }
  function closeGoalShow() {
    const w = $('#goalShow'); if (w.hidden || w.classList.contains('out')) return;
    clearTimeout(gsTimer); gsLock?.release?.().catch(() => {}); gsLock = null;
    w.classList.add('out');
    setTimeout(() => { w.hidden = true; w.classList.remove('out'); }, 280);
  }
  $('#goalShowBtn').addEventListener('click', openGoalShow);
  $('#goalShow').addEventListener('pointerdown', (e) => { gsDown = { x: e.clientX, y: e.clientY }; gsSwiped = false; });
  $('#goalShow').addEventListener('pointerup', (e) => {
    if (!gsDown || gsBoard()) return;
    const dx = e.clientX - gsDown.x, dy = e.clientY - gsDown.y; gsDown = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3 && state.goals.items.length > 1) { gsSwiped = true; gsGo(dx < 0 ? 1 : -1); }
  });
  $('#goalShow').addEventListener('click', (e) => {
    if (e.target.closest('#dmClose')) { closeGoalShow(); return; }
    const tile = e.target.closest('.dm-tile');
    if (tile) { selGoal = +tile.dataset.i; openCard = +tile.dataset.i; closeGoalShow(); renderGoals(); return; }
    if (gsBoard() || gsSwiped) { gsSwiped = false; return; }
    const dot = e.target.closest('.dm-dots button');
    if (dot) { const i = +dot.dataset.i; if (i !== gsIdx) { const d = i > gsIdx ? 1 : -1; gsIdx = i; renderGoalShow(d); } return; }
    if (e.target.closest('.dm-top')) return;
    if (state.goals.items.length > 1) gsGo(1);
  });
  addEventListener('keydown', (e) => {
    if ($('#goalShow').hidden || gsBoard()) return;
    if (e.key === 'ArrowRight') gsGo(1); else if (e.key === 'ArrowLeft') gsGo(-1);
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('#goalShow').hidden) gsWake(); });

  $('#goalViews').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state.settings.goalsView = b.dataset.view; save(); renderProfile(); });

  // One-time hint in Profile → Overview so people can find Goals
  function renderGoalsHint() { $('#goalsHint').hidden = !!state.settings.goals || !!state.ui.goalsHintDismissed; }
  $('#goalsHintX').addEventListener('click', () => { state.ui.goalsHintDismissed = true; save(); renderGoalsHint(); });
  $('#goalsHintOn').addEventListener('click', () => {
    state.settings.goals = true; state.ui.goalsHintDismissed = true; save();
    updateGoalsNav(); renderGoalsHint(); setTab('goals'); toast('Goals tab added');
  });

  /* ───────── Habits (optional tab) ─────────
     h = { id, name, color, freq: { type: 'daily' | 'weekly' | 'days', n, days: [0-6, Mon = 0] }, target, createdAt, log: { 'YYYY-MM-DD': count } }
     Streaks, freezes and badges are all derived from the log, so fixing a past day stays consistent. */
  state.habits = state.habits || { items: [] };
  state.habits.items ||= [];
  const HCOL = { forest: '#2F6B45', amber: '#E9A23B', clay: '#A8653F', sky: '#4F8FB0', plum: '#8A6FA8' };
  const HC = (h) => HCOL[h.color] || HCOL.forest;
  const BADGES = [3, 7, 10, 21, 30, 66, 100, 365], WBADGES = [3, 8, 12, 26, 52];
  const WD = ['M', 'T', 'W', 'T', 'F', 'S', 'S'], WDN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const CHK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-6.5"/></svg>';
  const dow = (k) => (fromKey(k).getDay() + 6) % 7;
  const shiftK = (k, n) => keyOf(addDays(fromKey(k), n));
  const monOf = (k) => shiftK(k, -dow(k));
  const hTarget = (h) => Math.max(1, h.target || 1);
  const hLvl = (h, k) => Math.min(1, (h.log[k] || 0) / hTarget(h));
  const hDone = (h, k) => hLvl(h, k) >= 1;
  const isWeekly = (h) => h.freq.type === 'weekly';
  const hDue = (h, k) => k >= h.createdAt && (h.freq.type !== 'days' || h.freq.days.includes(dow(k)));
  const weekDone = (h, mon) => { let n = 0; for (let i = 0; i < 7; i++) if (hDone(h, shiftK(mon, i))) n++; return n; };
  const freqText = (h) => (h.freq.type === 'daily' ? 'DAILY' : h.freq.type === 'weekly' ? `${h.freq.n}× A WEEK` : h.freq.days.slice().sort((a, b) => a - b).map((d) => WD[d]).join(' '));
  const firstOfMonth = (k) => k.slice(0, 8) + '01';
  const lastOfMonth = (k) => { const d = fromKey(k); return keyOf(new Date(d.getFullYear(), d.getMonth() + 1, 0)); };

  function hStats(h) {
    const s = { cur: 0, best: 0, freezes: 0, frozen: new Set(), total: 0, weekly: isWeekly(h) };
    for (const k in h.log) if (k <= todayKey && hDone(h, k)) s.total++;
    if (s.weekly) {
      const now = monOf(todayKey);
      for (let m = monOf(h.createdAt); m <= now; m = shiftK(m, 7)) {
        if (weekDone(h, m) >= h.freq.n) { s.cur++; s.best = Math.max(s.best, s.cur); } else if (m !== now) s.cur = 0;
      }
      return s;
    }
    let age = 0;
    for (let k = h.createdAt; k < todayKey; k = shiftK(k, 1)) {
      if (++age % 14 === 0) s.freezes = Math.min(2, s.freezes + 1); // earn a freeze every 2 weeks, hold 2
      if (!hDue(h, k)) continue;
      if (hDone(h, k)) { s.cur++; s.best = Math.max(s.best, s.cur); } else if (s.cur > 0 && s.freezes > 0) { s.freezes--; s.frozen.add(k); } else s.cur = 0;
    }
    if (hDue(h, todayKey) && hDone(h, todayKey)) { s.cur++; s.best = Math.max(s.best, s.cur); }
    return s;
  }
  // share of due days done between two keys (today only counts once logged)
  function rangePct(h, a, b) {
    let got = 0, due = 0;
    for (let k = a < h.createdAt ? h.createdAt : a; k <= b && k <= todayKey; k = shiftK(k, 1)) {
      if (!hDue(h, k) || (k === todayKey && !h.log[k])) continue;
      due++; got += hLvl(h, k);
    }
    return due ? got / due : null;
  }
  // full: score against the whole week (every due day, whole weekly target); otherwise pace up to `upto`
  function weekScore(mon, upto, full = false) {
    let got = 0, due = 0, checks = 0;
    for (const h of state.habits.items) {
      if (shiftK(mon, 6) < h.createdAt) continue;
      if (isWeekly(h)) {
        const d = weekDone(h, mon), part = full ? h.freq.n : Math.min(h.freq.n, Math.max(d, Math.round(h.freq.n * (Math.min(6, Math.round((fromKey(upto) - fromKey(mon)) / 864e5)) + 1) / 7)));
        got += Math.min(d, h.freq.n); due += part; checks += d; continue;
      }
      for (let i = 0; i < 7; i++) {
        const k = shiftK(mon, i); if ((!full && k > upto) || !hDue(h, k)) continue;
        const l = hLvl(h, k); if (!full && k === todayKey && !l) continue;
        got += l; due++; if (l >= 1) checks++;
      }
    }
    return { pct: due ? Math.round((100 * got) / due) : 0, checks, due };
  }
  function bestMonth(h) {
    if (fromKey(todayKey).getDate() < 5) return false;
    const cur = rangePct(h, firstOfMonth(todayKey), todayKey); if (cur == null) return false;
    let best = -1, k = shiftK(firstOfMonth(todayKey), -1);
    while (k >= h.createdAt) { const p = rangePct(h, firstOfMonth(k), k); if (p != null) best = Math.max(best, p); k = shiftK(firstOfMonth(k), -1); }
    return best >= 0 && cur > best;
  }

  function sqHTML(h, k, o = {}) {
    const c = HC(h), fut = k > todayKey, due = hDue(h, k), l = hLvl(h, k), n = h.log[k] || 0, cls = [o.cls || 'hb-sq'];
    let style = '', inner = '';
    if (k === todayKey) cls.push('today');
    if (fut) cls.push('fut');
    if (k < h.createdAt) cls.push('pre');
    else if (!due) cls.push('nd');
    else if (l >= 1) { style = `background:${c}`; inner = o.check === false ? '' : CHK; cls.push('done'); }
    else if (l > 0) style = `background:color-mix(in srgb, ${c} ${Math.round(28 + l * 52)}%, var(--line2))`;
    if (o.frozen && o.frozen.has(k)) { cls.push('frz'); inner = '<span aria-hidden="true">❄</span>'; }
    if (hTarget(h) > 1 && n && l < 1 && o.check !== false && (!o.num || k === todayKey)) inner = `<span class="hb-n">${n}${o.num ? `<small>/${hTarget(h)}</small>` : ''}</span>`;
    if (o.num && !inner && k >= h.createdAt) inner = `<span class="hb-n">${fromKey(k).getDate()}</span>`;
    if (!o.tap || !due || fut) return `<i class="${cls.join(' ')}" style="${style}">${inner}</i>`;
    const label = `${h.name}, ${fmt(fromKey(k), { weekday: 'long', month: 'short', day: 'numeric' })}${hTarget(h) > 1 ? `: ${n} of ${hTarget(h)}` : l >= 1 ? ': done' : ''}`;
    return `<button class="${cls.join(' ')}" data-k="${k}" style="${style}" aria-label="${escapeHtml(label)}">${inner}</button>`;
  }
  // Whole calendar month, Mon–Sun rows; days of other months are blank spacers
  function monthHTML(h, first, o) {
    const last = lastOfMonth(first), end = shiftK(monOf(last), 6); let s = '';
    for (let k = monOf(first); k <= end; k = shiftK(k, 1)) s += k < first || k > last ? `<i class="${o.cls} out" aria-hidden="true"></i>` : sqHTML(h, k, o);
    return s;
  }
  const stepMonth = (first, d) => { const f = fromKey(first); return keyOf(new Date(f.getFullYear(), f.getMonth() + d, 1)); };
  const CHEV = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d < 0 ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6'}"/></svg>`;
  const monthNav = (first, min) => `<div class="hb-mnav"><button class="month-nav" data-m="-1" aria-label="Previous month"${first <= min ? ' disabled' : ''}>${CHEV(-1)}</button><b>${fmt(fromKey(first), { month: 'long', year: 'numeric' })}</b><button class="month-nav" data-m="1" aria-label="Next month"${first >= firstOfMonth(todayKey) ? ' disabled' : ''}>${CHEV(1)}</button></div>`;
  const navBar = (attr, label, prevOff, nextOff, what) => `<div class="hb-mnav"><button class="month-nav" ${attr}="-1" aria-label="Previous ${what}"${prevOff ? ' disabled' : ''}>${CHEV(-1)}</button><b>${label}</b><button class="month-nav" ${attr}="1" aria-label="Next ${what}"${nextOff ? ' disabled' : ''}>${CHEV(1)}</button></div>`;
  const weekLabel = (mon) => mon === monOf(todayKey) ? 'This week' : `${fmt(fromKey(mon), { month: 'short', day: 'numeric' })} – ${fmt(fromKey(shiftK(mon, 6)), { month: 'short', day: 'numeric' })}`;
  const MONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // Year as 12 rows (Jan–Dec), one cell per date so the same day lines up in every row
  function yearRowsHTML(h, y, frozen) {
    let rows = '';
    for (let m = 0; m < 12; m++) {
      const first = `${y}-${String(m + 1).padStart(2, '0')}-01`, n = fromKey(lastOfMonth(first)).getDate(); let c = '';
      if (lastOfMonth(first) < h.createdAt) continue; // skip months before the habit existed
      for (let d = 1; d <= 31; d++) c += d > n ? '<i class="hb-yc out"></i>' : sqHTML(h, `${first.slice(0, 8)}${String(d).padStart(2, '0')}`, { cls: 'hb-yc', check: false, frozen });
      const now = first === firstOfMonth(todayKey), fut = first > todayKey;
      rows += `<button class="hb-yr-row${now ? ' now' : ''}" data-month="${first}"${fut ? ' disabled' : ''} aria-label="Open ${fmt(fromKey(first), { month: 'long', year: 'numeric' })}"><span class="mono">${MONS[m]}</span>${c}</button>`;
    }
    return rows ? `<div class="hb-yr">${rows}</div>` : `<p class="hb-soon">Started ${fmt(fromKey(h.createdAt), { month: 'long', year: 'numeric' })}.</p>`;
  }
  const hDays = (h) => Math.round((fromKey(todayKey) - fromKey(h.createdAt)) / 864e5) + 1;
  const daysRow = (cls = 'hb-days', hl = true) => `<div class="${cls} mono" aria-hidden="true">${WD.map((d, i) => `<span${hl && i === dow(todayKey) ? ' class="now"' : ''}>${d}</span>`).join('')}</div>`;

  let hView = state.settings.habitsView || 'week', hMonth = firstOfMonth(todayKey), hWeek = monOf(todayKey), hYear = fromKey(todayKey).getFullYear();
  function renderHabits() {
    const items = state.habits.items;
    $('#habitsEmpty').hidden = items.length > 0;
    $('#habitsBody').hidden = !items.length; $('#mHabitSub').hidden = $('#mHabitNav').hidden = !items.length;
    $('#habitCount').textContent = items.length ? String(items.length) : '';
    if (!items.length) return;
    $$('#habitViews button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === hView)));
    const lb = $('#habitLayout'), cmp = state.settings.habitsMonth === 'compact';
    lb.hidden = hView !== 'month'; lb.classList.toggle('compact', cmp);
    lb.setAttribute('aria-label', cmp ? 'Show large calendars' : 'Show compact calendars with stats');
    const mon = monOf(todayKey), st = items.map(hStats);
    const head = (h, i, right) => `<button class="hb-top" data-open="${i}"><i class="hb-dot" style="background:${HC(h)}"></i><b class="hb-name">${escapeHtml(h.name)}</b>${right}</button>`;
    let html = '';
    const minK = items.reduce((m, h) => (h.createdAt < m ? h.createdAt : m), todayKey);
    if (isMin()) { $('#habitsMain').innerHTML = mHabitsHTML(items, st, minK); renderMHabitHead(items, minK); growWkBar(); return; }
    if (hView === 'week') {
      const isNow = hWeek === mon, wEnd = shiftK(hWeek, 6), upto = isNow ? todayKey : wEnd;
      html += navBar('data-w', weekLabel(hWeek), hWeek <= monOf(minK), isNow, 'week');
      // big % = progress toward the whole week (matches the cards); pace is only a hint line
      const sc = weekScore(hWeek, wEnd, true), pace = weekScore(hWeek, upto), last = weekScore(shiftK(hWeek, -7), shiftK(hWeek, -1), true), diff = sc.pct - last.pct;
      const vs = !isNow && diff >= 1 && last.due ? `<em class="up">▲ ${diff}% vs week before</em>` : last.due ? `<em>Last week: ${last.pct}%</em>` : '<em>First week</em>';
      const sub = isNow && pace.due && pace.pct >= 100 ? '<em class="up">On track ✓</em>' : vs;
      const fresh = !sc.due || (isNow && !pace.due);
      html += `<div class="hb-score"><b>${fresh ? '—' : sc.pct + '%'}</b><span class="hb-score-t">${isNow ? 'of this week' : 'of that week'}<br>${fresh ? `<em>${sc.due ? 'New week · let’s go' : 'Nothing due'}</em>` : sub}</span><span class="mono">${pl(sc.checks, 'CHECK-IN')}</span><button class="hb-recap" id="hbRecap" aria-label="Week recap"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17L17 7 M9 7h8v8"/></svg></button></div>`;
      html += `<ol class="hb-list hb-mo">${items.map((h, i) => {
        const s = st[i]; let sq = '', done = 0, due = 0;
        for (let d = 0; d < 7; d++) { const k = shiftK(hWeek, d); sq += sqHTML(h, k, { tap: true, cls: 'hd-c', frozen: s.frozen, num: true }); if (hDue(h, k)) { due++; if (hDone(h, k)) done++; } }
        const meta = wEnd < h.createdAt ? '<span class="hb-new">NOT YET</span>' : !s.total ? '<span class="hb-new">NEW</span>' : `<span class="mono hb-meta">${isWeekly(h) ? `${weekDone(h, hWeek)}/${h.freq.n}` : `${done}/${due}`} · 🔥 ${s.cur}</span>`;
        return `<li class="hb-card" data-i="${i}">${head(h, i, meta)}${daysRow('hb-days', isNow)}<div class="hd-cal">${sq}</div></li>`;
      }).join('')}</ol>`;
    } else if (hView === 'month') {
      const min = firstOfMonth(minK), isNow = hMonth === firstOfMonth(todayKey);
      html += monthNav(hMonth, min);
      const compact = state.settings.habitsMonth === 'compact';
      html += `<ol class="hb-list hb-mo${compact ? ' compact' : ''}">${items.map((h, i) => {
        const s = st[i], p = rangePct(h, hMonth, lastOfMonth(hMonth)), pct = p == null ? '–' : Math.round(p * 100) + '%';
        const isNew = !s.total, best = isNow && bestMonth(h), o = { tap: true, cls: compact ? 'hb-c' : 'hd-c', frozen: s.frozen, num: !compact, check: !compact };
        if (!compact) {
          const meta = isNew ? '<span class="hb-new">NEW</span>' : best ? `<span class="hb-best">BEST MONTH</span><span class="mono hb-meta">🔥 ${s.cur}</span>` : `<span class="mono hb-meta">${pct} · 🔥 ${s.cur}</span>`;
          return `<li class="hb-card" data-i="${i}">${head(h, i, meta)}${daysRow('hb-days', isNow)}<div class="hd-cal">${monthHTML(h, hMonth, o)}</div></li>`;
        }
        const side = isNew
          ? `<span class="hb-new">NEW</span><b class="hb-big sm">Day ${hDays(h)}</b><span class="hb-side-t">Tap today’s square to start your streak.</span>`
          : `<b class="hb-big">${pct}</b><span class="mono hb-side-k">OF DUE DAYS</span><span class="hb-side-t">🔥 <b>${s.cur}</b> now</span><span class="hb-side-t muted">Best ${s.best}</span>${best ? '<span class="hb-best">BEST MONTH</span>' : ''}`;
        return `<li class="hb-card" data-i="${i}">${head(h, i, '')}<div class="hb-split"><div class="hb-calw">${daysRow('hb-days sm', isNow)}<div class="hb-cal">${monthHTML(h, hMonth, o)}</div></div><div class="hb-side">${side}</div></div></li>`;
      }).join('')}</ol>`;
    } else {
      const yNow = fromKey(todayKey).getFullYear(), yr = String(hYear), cnt = items.map((h) => { let n = 0; for (const k in h.log) if (k.startsWith(yr) && k <= todayKey && hDone(h, k)) n++; return n; });
      html += navBar('data-y', yr, hYear <= +minK.slice(0, 4), hYear >= yNow, 'year');
      html += `<p class="mono hb-sub">${pl(cnt.reduce((a, b) => a + b, 0), 'CHECK-IN')} IN ${yr} · TAP A MONTH TO OPEN IT</p>`;
      html += `<ol class="hb-list hb-yl">${items.map((h, i) => `<li class="hb-card">${head(h, i, `<span class="mono hb-meta">${pl(cnt[i], 'DAY')} · 🔥 ${st[i].cur}</span>`)}${yearRowsHTML(h, hYear, st[i].frozen)}</li>`).join('')}</ol>`;
    }
    $('#habitsMain').innerHTML = html;
  }
  // Minimal style: one weekday header, one row per habit with seven circles
  // Minimal: head line ("Thursday, Dec 17 · 1 of 3 today") and the ‹ › week buttons beside +
  function renderMHabitHead(items, minK) {
    const isNow = hWeek === monOf(todayKey);
    const due = items.filter((h) => hDue(h, todayKey) && (!isWeekly(h) || hDone(h, todayKey) || weekDone(h, monOf(todayKey)) < h.freq.n));
    $('#mHabitSub').textContent = isNow ? `${fmt(fromKey(todayKey), { weekday: 'long', month: 'short', day: 'numeric' })} · ${due.filter((h) => hDone(h, todayKey)).length} of ${due.length} today` : weekLabel(hWeek);
    $('#mHabitNav').innerHTML = `<button class="month-nav" data-w="-1" aria-label="Previous week"${hWeek <= monOf(minK) ? ' disabled' : ''}>${CHEV(-1)}</button><button class="month-nav" data-w="1" aria-label="Next week"${isNow ? ' disabled' : ''}>${CHEV(1)}</button>`;
  }
  $('#mHabitNav').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const v = +b.dataset.w; hWeek = shiftK(hWeek, 7 * v); renderHabits();
    const nb = $(`#mHabitNav [data-w="${v}"]`); (nb && !nb.disabled ? nb : $(`#mHabitNav [data-w="${-v}"]`))?.focus();
  });
  // week bar grows from where it was (0 on first show) to the new value
  let wkFrom = 0;
  function growWkBar() {
    const b = $('#habitsMain .m-wkbar > i'); if (!b) return;
    const to = +b.dataset.to, up = to > wkFrom + 0.5;
    wkFrom = to;
    if (reduced) { b.style.width = to + '%'; return; }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      b.style.width = to + '%';
      if (up) { b.classList.remove('glow'); void b.offsetWidth; b.classList.add('glow'); }
    }));
  }
  const PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg>';
  function mHabitsHTML(items, st, minK) {
    const isNow = hWeek === monOf(todayKey), wEnd = shiftK(hWeek, 6), sc = weekScore(hWeek, wEnd, true);
    const bar = `<div class="m-wk"><span>${isNow ? 'This week' : 'That week'}</span><b>${sc.due ? sc.pct + '%' : '–'}</b></div><i class="m-bar m-wkbar"><i style="width:${wkFrom}%" data-to="${Math.max(sc.pct, 1.5)}"></i></i>`;
    if (items.length < 5) return bar + mHabitsSpacious(items, st, isNow, wEnd);
    const cell = (h, k) => {
      const due = hDue(h, k), l = hLvl(h, k), t = hTarget(h), n = h.log[k] || 0;
      if (!due) return '<span class="mc nd"><i></i></span>';
      if (k > todayKey) return '<span class="mc fut"><i></i></span>';
      const cls = l >= 1 ? 'done' : l > 0 ? 'part' : k === todayKey ? 'today' : 'miss';
      const label = `${h.name}, ${fmt(fromKey(k), { weekday: 'long', month: 'short', day: 'numeric' })}${t > 1 ? `: ${n} of ${t}` : l >= 1 ? ': done' : ''}`;
      return `<button class="mc ${cls}" data-k="${k}"${l > 0 && l < 1 ? ` style="--p:${Math.round(l * 100)}%"` : ''} aria-label="${escapeHtml(label)}"><i></i></button>`;
    };
    let html = bar + `<div class="m-hdays" aria-hidden="true">${WD.map((d, i) => `<span${isNow && i === dow(todayKey) ? ' class="now"' : ''}>${d}</span>`).join('')}</div>`;
    html += `<ol class="m-hlist">${items.map((h, i) => {
      const s = st[i], t = hTarget(h); let cells = '', done = 0, due = 0;
      for (let d = 0; d < 7; d++) { const k = shiftK(hWeek, d); cells += cell(h, k); if (k <= todayKey && hDue(h, k)) { due++; if (hDone(h, k)) done++; } }
      const meta = wEnd < h.createdAt ? 'Not started yet'
        : isWeekly(h) ? `${weekDone(h, hWeek)} of ${h.freq.n} this week`
        : isNow && t > 1 && hDue(h, todayKey) && !hDone(h, todayKey) ? `${h.log[todayKey] || 0} of ${t} today`
        : !s.total ? 'New' : isNow && s.cur > 1 ? `${s.cur}-day streak` : `${done} of ${due} this week`;
      return `<li data-i="${i}"><button class="m-hname" data-open="${i}"><b>${escapeHtml(h.name)}</b><em>${meta}</em></button><span class="m-hcells">${cells}</span></li>`;
    }).join('')}</ol>`;
    return html + '<p class="m-hint">Tap a circle to log · tap a habit for month and year</p>';
  }
  // 1–4 habits: roomy rows; the week runs full width under each habit and today's circle is the button
  const mMeta = (h, s, isNow, wEnd) => {
    const t = hTarget(h), streak = isNow && s.cur > 1 ? `${s.cur}-${s.weekly ? 'week' : 'day'} streak` : '';
    if (wEnd < h.createdAt) return 'Not started yet';
    if (isWeekly(h)) { const d = weekDone(h, hWeek); return [d >= h.freq.n ? (isNow ? 'Done this week' : 'Done that week') : `${d} of ${h.freq.n} this week`, streak].filter(Boolean).join(' · '); }
    if (isNow && t > 1 && hDue(h, todayKey) && !hDone(h, todayKey)) return [`${h.log[todayKey] || 0} of ${t} today`, streak].filter(Boolean).join(' · ');
    return streak || (s.total ? `${weekDone(h, hWeek)} this week` : 'New');
  };
  function mHabitsSpacious(items, st, isNow, wEnd) {
    return `<ol class="mh-list">${items.map((h, i) => {
      const t = hTarget(h), metWeek = isWeekly(h) && weekDone(h, hWeek) >= h.freq.n;
      let cols = '';
      for (let d = 0; d < 7; d++) {
        const k = shiftK(hWeek, d), isT = k === todayKey, l = hLvl(h, k), n = h.log[k] || 0;
        const due = hDue(h, k) && !(metWeek && l < 1);
        let cell;
        if (!due) cell = '<span class="mc nd"><i></i></span>';
        else if (k > todayKey) cell = '<span class="mc fut"><i></i></span>';
        else {
          const cls = l >= 1 ? 'done' : l > 0 ? 'part' : isT ? 'today' : 'miss';
          const count = isT && t > 1 && l < 1;
          const label = `${h.name}, ${isT ? 'today' : fmt(fromKey(k), { weekday: 'long', month: 'short', day: 'numeric' })}${t > 1 ? `: ${n} of ${t}` : l >= 1 ? ': done' : ''}`;
          cell = `<button class="mc ${cls}${isT ? ' big' : ''}${count ? ' count' : ''}" data-k="${k}"${l > 0 && l < 1 ? ` style="--p:${Math.round(l * 100)}%"` : ''} aria-label="${escapeHtml(label)}"><i>${l >= 1 ? CHK : count ? `<span>${PLUS}</span>` : ''}</i></button>`;
        }
        cols += `<span class="mw-col${isT ? ' now' : ''}"><span class="mw-d" aria-hidden="true">${isT ? 'Today' : WD[d]}</span>${cell}</span>`;
      }
      return `<li data-i="${i}"><button class="mh-name" data-open="${i}"><b>${escapeHtml(h.name)}</b><em>${mMeta(h, st[i], isNow, wEnd)}</em></button><div class="mw">${cols}</div></li>`;
    }).join('')}</ol>`;
  }
  $('#habitLayout').addEventListener('click', () => {
    state.settings.habitsMonth = state.settings.habitsMonth === 'compact' ? 'large' : 'compact'; save(); renderHabits();
    toast(state.settings.habitsMonth === 'compact' ? 'Compact month · calendar + stats' : 'Large month calendars');
  });
  $('#habitViews').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; hView = state.settings.habitsView = b.dataset.v; save(); renderHabits(); });
  $('#habitsMain').addEventListener('click', (e) => {
    const sq = e.target.closest('button[data-k]');
    if (sq) { const li = sq.closest('[data-i]'); logHabit(state.habits.items[+li.dataset.i], sq.dataset.k, sq); return; }
    const op = e.target.closest('[data-open]'); if (op) { openHabitDetail(+op.dataset.open); return; }
    if (e.target.closest('#hbRecap')) { showRecap(hWeek); return; }
    const yr = e.target.closest('.hb-yr-row'); if (yr) { if (!yr.disabled) { hMonth = yr.dataset.month; hView = state.settings.habitsView = 'month'; save(); renderHabits(); $('#habitsMain .hb-mnav b')?.scrollIntoView({ block: 'nearest' }); } return; }
    const mb = e.target.closest('.hb-mnav button'); if (!mb || mb.disabled) return;
    const [a, v] = mb.dataset.w ? ['w', +mb.dataset.w] : mb.dataset.y ? ['y', +mb.dataset.y] : ['m', +mb.dataset.m];
    if (a === 'w') hWeek = shiftK(hWeek, 7 * v); else if (a === 'y') hYear += v; else hMonth = stepMonth(hMonth, v);
    renderHabits(); const nb = $(`#habitsMain .hb-mnav [data-${a}="${v}"]`); (nb && !nb.disabled ? nb : $(`#habitsMain .hb-mnav [data-${a}="${-v}"]`))?.focus();
  });

  function logHabit(h, k, el) {
    const before = hStats(h), t = hTarget(h), c = h.log[k] || 0, hadFocus = el && el === document.activeElement, inDetail = el && !!el.closest('#hdBody');
    const n = k === todayKey && t > 1 ? (c >= t ? 0 : c + 1) : c >= t ? 0 : t;
    if (n) h.log[k] = n; else delete h.log[k];
    save();
    const after = hStats(h), list = after.weekly ? WBADGES : BADGES;
    if (n >= t && c < t) {
      if (after.cur > before.cur && list.includes(after.cur) && after.cur > before.best) {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.1, 1.4, 0.07)); buzz([12, 50, 20]);
        toast(`🏅 ${after.cur}-${after.weekly ? 'week' : 'day'} badge · ${h.name}`);
      } else { tone(659.25, 0, 0.9, 0.08); buzz(12); }
    } else if (n > c) { tone(523.25, 0, 0.5, 0.06); buzz(8); }
    else if (c >= t && !n) toast(`Cleared · ${h.name}`, () => { h.log[k] = c; save(); renderHabits(); if (!$('#habitDetail').hidden) renderDetail(); });
    renderHabits();
    if (!$('#habitDetail').hidden) renderDetail();
    const again = inDetail ? $(`#hdBody button[data-k="${k}"]`) : $(`#habitsMain [data-i="${state.habits.items.indexOf(h)}"] button[data-k="${k}"]`);
    if (again && hadFocus) again.focus();
    if (again && !reduced && n > c) { again.classList.add('pop'); }
  }

  /* ───── Habit detail ───── */
  let hdI = -1, hdView = 'month', hdMonth = firstOfMonth(todayKey), hdWeek = monOf(todayKey), hdYear = fromKey(todayKey).getFullYear(), hdOpener = null, hsOpener = null;
  // put focus back on the habit (the list re-renders, so fall back to its row)
  const refocus = (el, i) => { if (el && el.isConnected) el.focus(); else if (i >= 0) $(`#habitsMain [data-open="${i}"]`)?.focus(); };
  function openHabitDetail(i) {
    hdOpener = document.activeElement;
    if (i !== hdI) { hdMonth = firstOfMonth(todayKey); hdWeek = monOf(todayKey); hdYear = fromKey(todayKey).getFullYear(); }
    hdI = i; renderDetail();
    const w = $('#habitDetail'); w.classList.remove('out'); w.hidden = false;
    $('.sheet', w).scrollTop = 0;
    setTimeout(() => $('#hdBack').focus(), 60);
  }
  function closeHabitDetail() { const w = $('#habitDetail'), i = hdI; w.classList.add('out'); setTimeout(() => (w.hidden = true), 240); refocus(hdOpener, i); }
  function renderDetail() {
    const h = state.habits.items[hdI]; if (!h) return;
    const s = hStats(h), unit = s.weekly ? 'week' : 'day', list = s.weekly ? WBADGES : BADGES, mon = monOf(todayKey);
    const next = list.find((b) => b > s.best), got = list.filter((b) => b <= s.best).length;
    $('#hdTitle').textContent = h.name;
    let grid;
    if (hdView === 'week') { let q = ''; for (let d = 0; d < 7; d++) q += sqHTML(h, shiftK(hdWeek, d), { tap: true, cls: 'hd-c', frozen: s.frozen, num: true }); grid = navBar('data-w', weekLabel(hdWeek), hdWeek <= monOf(h.createdAt), hdWeek >= mon, 'week') + daysRow('hb-days', hdWeek === mon) + `<div class="hd-cal">${q}</div>`; }
    else if (hdView === 'month') grid = monthNav(hdMonth, firstOfMonth(h.createdAt)) + daysRow('hb-days', hdMonth === firstOfMonth(todayKey)) + `<div class="hd-cal">${monthHTML(h, hdMonth, { tap: true, cls: 'hd-c', frozen: s.frozen, num: true })}</div>`;
    else { const yNow = fromKey(todayKey).getFullYear(); grid = navBar('data-y', String(hdYear), hdYear <= +h.createdAt.slice(0, 4), hdYear >= yNow, 'year') + yearRowsHTML(h, hdYear, s.frozen); }
    const pb = s.cur > 2 && s.cur === s.best;
    const mFirst = hdView === 'month' ? hdMonth : firstOfMonth(todayKey), mp = rangePct(h, mFirst, lastOfMonth(mFirst));
    const mLabel = mFirst === firstOfMonth(todayKey) ? 'THIS MONTH' : fmt(fromKey(mFirst), { month: 'short', year: 'numeric' }).toUpperCase();
    const badge = (b) => { const st = b <= s.best ? 'got' : b === next ? 'next' : 'lock'; return `<div class="hd-b ${st}"><b>${st === 'lock' ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3 M5 11h14v10H5z"/></svg>' : b}</b><span class="mono">${st === 'next' ? `${b - s.cur} TO GO` : b === 66 && !s.weekly ? 'HABIT!' : pl(b, unit.toUpperCase())}</span><span class="sr-only">${st === 'got' ? ' earned' : st === 'lock' ? ' locked' : ''}</span></div>`; };
    $('#hdBody').innerHTML = `
      <div class="hd-hero"><span class="hd-flame" aria-hidden="true">🔥</span><div><b>${s.cur}</b> <span>${s.cur === 1 ? unit : unit + 's'} in a row</span><div class="mono">${pb ? 'NEW PERSONAL BEST ✦' : `BEST ${s.best} · ${freqText(h)}`}</div></div></div>
      <div class="mini-seg hb-seg" role="radiogroup" aria-label="Detail view" id="hdViews">${['week', 'month', 'year'].map((v) => `<button role="radio" data-v="${v}" aria-checked="${v === hdView}">${v[0].toUpperCase() + v.slice(1)}</button>`).join('')}</div>
      <div class="hd-grid panel">${grid}</div>
      <div class="hd-stats"><div class="${s.cur === s.best && s.best ? 'hi' : ''}"><b>${s.best}</b><span class="mono">BEST STREAK</span></div><div><b>${mp == null ? '–' : Math.round(mp * 100) + '%'}</b><span class="mono">${mLabel}</span></div><div><b>${s.total}</b><span class="mono">ALL TIME</span></div></div>
      ${next ? `<div class="hd-next panel"><div><b>Next: ${next}-${unit} badge</b><span class="mono">${next - s.cur} TO GO</span></div><i><i style="width:${Math.min(100, Math.round((s.cur / next) * 100))}%"></i></i></div>` : ''}
      <section class="panel hd-badges" aria-label="Badges"><div class="hd-bh"><span class="mono">STREAK BADGES</span><span class="mono hd-got">${got} OF ${list.length}</span></div><div class="hd-ladder">${list.map(badge).join('')}</div></section>
      ${s.weekly ? '' : `<div class="hd-freeze"><span class="hd-snow" aria-hidden="true">❄</span><span><b>${s.freezes ? pl(s.freezes, 'streak freeze') + ' left.' : s.frozen.size ? 'No freezes left right now.' : 'No streak freezes yet.'}</b> You earn one every 2 weeks (hold up to 2). A freeze covers a missed day so the streak lives on.${s.frozen.size ? ` ${pl(s.frozen.size, 'day')} saved so far.` : ''}</span></div>`}`;
  }
  $('#hdBody').addEventListener('click', (e) => {
    const mb = e.target.closest('.hb-mnav button');
    if (mb) {
      if (mb.disabled) return;
      const [a, v] = mb.dataset.w ? ['w', +mb.dataset.w] : mb.dataset.y ? ['y', +mb.dataset.y] : ['m', +mb.dataset.m];
      if (a === 'w') hdWeek = shiftK(hdWeek, 7 * v); else if (a === 'y') hdYear += v; else hdMonth = stepMonth(hdMonth, v);
      renderDetail(); const nb = $(`#hdBody .hb-mnav [data-${a}="${v}"]`); (nb && !nb.disabled ? nb : $(`#hdBody .hb-mnav [data-${a}="${-v}"]`))?.focus(); return;
    }
    const yr = e.target.closest('.hb-yr-row'); if (yr) { if (!yr.disabled) { hdMonth = yr.dataset.month; hdView = 'month'; renderDetail(); $('#hdViews [data-v="month"]')?.focus(); } return; }
    const v = e.target.closest('#hdViews button'); if (v) { hdView = v.dataset.v; renderDetail(); $(`#hdViews [data-v="${hdView}"]`).focus(); return; }
    const sq = e.target.closest('button[data-k]'); if (sq) logHabit(state.habits.items[hdI], sq.dataset.k, sq);
  });
  $('#hdBack').addEventListener('click', closeHabitDetail);
  $('#hdEdit').addEventListener('click', () => openHabitSheet(hdI));
  $('#habitDetail').addEventListener('click', (e) => { if (e.target.id === 'habitDetail') closeHabitDetail(); });

  /* ───── Add / edit habit sheet ───── */
  let hEdit = -1, hDraft = null;
  function openHabitSheet(i) {
    hEdit = i; hsOpener = document.activeElement;
    const h = i >= 0 ? state.habits.items[i] : null;
    hDraft = h ? { freq: { type: h.freq.type, n: h.freq.n || 5, days: (h.freq.days || []).slice() }, color: h.color } : { freq: { type: 'daily', n: 5, days: [] }, color: Object.keys(HCOL)[state.habits.items.length % 5] };
    if (!hDraft.freq.days.length) hDraft.freq.days = [0, 2, 4];
    $('#hsTitle').textContent = h ? 'Edit habit' : 'New habit';
    $('#hsSave').textContent = h ? 'Save changes' : 'Add habit';
    $('#hsDelete').hidden = !h;
    $('#hsName').value = h ? h.name : '';
    $('#hsTarget').value = h && hTarget(h) > 1 ? hTarget(h) : '';
    $('#hsError').hidden = true;
    syncHabitSheet();
    const s = $('#habitSheet'); s.classList.remove('out'); s.hidden = false;
    $('.sheet', s).scrollTop = 0;
    setTimeout(() => $('#hsName').focus(), 350);
  }
  function syncHabitSheet() {
    const f = hDraft.freq;
    $$('#hsFreq button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.f === f.type)));
    $('#hsWeekly').hidden = f.type !== 'weekly'; $('#hsN').textContent = f.n;
    $('#hsDays').hidden = f.type !== 'days';
    $$('#hsDays button').forEach((b) => b.setAttribute('aria-pressed', String(f.days.includes(+b.dataset.d))));
    $$('#hsColors button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.color === hDraft.color)));
  }
  function closeHabitSheet() { const s = $('#habitSheet'); s.classList.add('out'); setTimeout(() => (s.hidden = true), 240); refocus(hsOpener, -1); }
  $('#hsFreq').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; hDraft.freq.type = b.dataset.f; syncHabitSheet(); });
  $('#hsWeekly').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; hDraft.freq.n = Math.max(1, Math.min(6, hDraft.freq.n + +b.dataset.step)); syncHabitSheet(); });
  $('#hsDays').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; const d = +b.dataset.d, ds = hDraft.freq.days;
    hDraft.freq.days = ds.includes(d) ? ds.filter((x) => x !== d) : [...ds, d].sort((a, z) => a - z); syncHabitSheet();
  });
  $('#hsColors').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; hDraft.color = b.dataset.color; syncHabitSheet(); });
  $('#hsClose').addEventListener('click', closeHabitSheet);
  $('#habitSheet').addEventListener('click', (e) => { if (e.target.id === 'habitSheet') closeHabitSheet(); });
  $('#hsName').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#hsSave').click(); });
  $('#hsSave').addEventListener('click', () => {
    const name = $('#hsName').value.replace(/\s+/g, ' ').trim(), err = $('#hsError');
    if (!name) { err.textContent = 'Give your habit a name.'; err.hidden = false; $('#hsName').focus(); return; }
    if (hDraft.freq.type === 'days' && !hDraft.freq.days.length) { err.textContent = 'Pick at least one day.'; err.hidden = false; return; }
    const target = Math.max(1, Math.min(99, parseInt($('#hsTarget').value, 10) || 1));
    const freq = { type: hDraft.freq.type, n: hDraft.freq.n, days: hDraft.freq.type === 'days' ? hDraft.freq.days : [] };
    if (hEdit >= 0) {
      const h = state.habits.items[hEdit], old = hTarget(h);
      if (old !== target) for (const k in h.log) { // keep done days done, partial days partial
        const v = h.log[k];
        if (v >= old) h.log[k] = target;
        else if (target === 1) delete h.log[k];
        else h.log[k] = Math.max(1, Math.min(target - 1, Math.round((v * target) / old)));
      }
      Object.assign(h, { name, freq, target, color: hDraft.color });
    }
    else state.habits.items.push({ id: Date.now().toString(36), name, color: hDraft.color, freq, target, createdAt: todayKey, log: {} });
    save(); closeHabitSheet(); renderHabits();
    if (!$('#habitDetail').hidden) renderDetail();
    toast(hEdit >= 0 ? 'Habit saved' : 'Habit added · tap today’s square to log it');
  });
  $('#hsDelete').addEventListener('click', () => confirmDelete('Delete this habit?', 'Its history goes with it. This can’t be undone.', () => {
    state.habits.items.splice(hEdit, 1); save(); closeHabitSheet();
    if (!$('#habitDetail').hidden) closeHabitDetail();
    renderHabits(); toast('Habit deleted');
  }));
  $('#habitAdd').addEventListener('click', () => openHabitSheet(-1));
  $('#habitAddEmpty').addEventListener('click', () => openHabitSheet(-1));

  /* ───── Weekly recap: once a week, Sunday evening or the first open after ───── */
  function recapWeek() { const mon = monOf(todayKey); return dow(todayKey) === 6 && new Date().getHours() >= 18 ? mon : shiftK(mon, -7); }
  function maybeRecap() {
    const mon = recapWeek();
    if (!state.habits.items.some((h) => h.createdAt <= shiftK(mon, 5))) return;
    if (state.ui.recapSeen && state.ui.recapSeen >= mon) return;
    state.ui.recapSeen = mon; save();
    setTimeout(() => showRecap(mon), 350);
  }
  function showRecap(mon) {
    const end = shiftK(mon, 6), upto = end < todayKey ? end : todayKey, items = state.habits.items;
    const isNow = mon === monOf(todayKey) && !(dow(todayKey) === 6 && new Date().getHours() >= 18);
    // the week still running is scored against the whole week, same as the Habits score card
    const sc = weekScore(mon, upto, isNow), prev = weekScore(shiftK(mon, -7), shiftK(mon, -1));
    const prev3 = [1, 2, 3].map((w) => weekScore(shiftK(mon, -7 * w), shiftK(mon, -7 * w + 6))).filter((x) => x.due);
    const title = prev3.length >= 3 && sc.pct > Math.max(...prev3.map((x) => x.pct)) ? 'Best week<br>in a month 🌿' : prev.due && sc.pct > prev.pct ? 'Better than<br>last week 🌱' : 'Another week<br>of showing up 🌿';
    const diff = sc.pct - prev.pct;
    let top = null; items.forEach((h) => { const s = hStats(h); if (!top || s.cur > top.s.cur) top = { h, s }; });
    let weak = null;
    items.forEach((h) => {
      if (isWeekly(h)) { const d = weekDone(h, mon); if (d < h.freq.n && (!weak || d / h.freq.n < weak.p)) weak = { h, p: d / h.freq.n, txt: `${h.name} reached ${d} of ${h.freq.n} this week.` }; return; }
      const p = rangePct(h, mon, upto); if (p == null || p >= 0.8) return;
      const missed = []; for (let i = 0; i < 7; i++) { const k = shiftK(mon, i); if (k <= upto && hDue(h, k) && !hDone(h, k) && !(k === todayKey)) missed.push(WDN[i]); }
      if (missed.length && (!weak || p < weak.p)) weak = { h, p, txt: `${h.name} slipped on ${missed.join(', ')}.` };
    });
    const tip = weak ? `Tip: ${escapeHtml(weak.txt)} Try a different time of day?` : 'Every habit at 80% or more. Keep the rhythm.';
    const rows = items.map((h) => { let q = ''; for (let i = 0; i < 7; i++) q += sqHTML(h, shiftK(mon, i), { cls: 'rc-sq', check: false }); return `<div class="rc-row"><span>${escapeHtml(h.name)}</span><div>${q}</div></div>`; }).join('');
    const range = `${fmt(fromKey(mon), { month: 'short', day: 'numeric' })} – ${fmt(fromKey(end), { month: 'short', day: 'numeric' })}`.toUpperCase();
    $('#rcBox').innerHTML = `
      <span class="mono rc-k">${isNow ? 'THIS WEEK SO FAR' : 'YOUR WEEK'} · ${range}</span>
      <h2 class="rc-title" id="rcTitle">${isNow ? `${sc.pct}% of the week 🌱` : title}</h2>
      <div class="rc-rows">${rows}</div>
      <div class="rc-stats"><div><b>${sc.checks}</b><span class="mono">CHECK-INS</span></div>${!isNow && prev.due && diff > 0 ? `<div><b class="up">+${diff}%</b><span class="mono">VS LAST WEEK</span></div>` : `<div><b>${sc.pct}%</b><span class="mono">${isNow ? 'OF THE WEEK' : 'OF DUE DONE'}</span></div>`}<div><b>🔥${top ? top.s.cur : 0}</b><span class="mono">${top ? escapeHtml(top.h.name.toUpperCase()) + (top.s.weekly ? ' · WEEKS' : '') : ''}</span></div></div>
      <p class="rc-tip">${tip}</p>
      <button class="rc-btn" id="rcClose">${isNow ? 'Back to habits' : 'Start next week'}</button>`;
    const w = $('#recap'); w.classList.remove('out'); w.hidden = false;
    setTimeout(() => $('#rcClose')?.focus(), 80);
    tone(587.33, 0, 1, 0.05);
  }
  function closeRecap() { const w = $('#recap'); w.classList.add('out'); setTimeout(() => (w.hidden = true), 240); }
  $('#recap').addEventListener('click', (e) => { if (e.target.id === 'recap' || e.target.closest('#rcClose')) closeRecap(); });
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !$('#confirm').hidden) return;
    if (!$('#goalShow').hidden) closeGoalShow(); else if (!$('#goalWin').hidden) closeGoalWin(true); else if (!$('#recap').hidden) closeRecap(); else if (!$('#habitSheet').hidden) closeHabitSheet(); else if (!$('#habitDetail').hidden) closeHabitDetail(); else if (tab === 'goals' && mGoalOpen && isMin()) closeMGoal(); else if (tab === 'profile' && profPage === 'settings' && isMin()) closeMSettings();
  });

  /* ───────── Navigation ───────── */
  let tab = 'today';
  function setTab(t) {
    if (t !== tab) { mGoalOpen = false; profPage = 'main'; if (t === 'habits') wkFrom = 0; }
    tab = t;
    $$('#nav button').forEach((b) => (b.dataset.tab === t ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
    ['today', 'goals', 'habits', 'garden', 'profile'].forEach((v) => ($(`#view-${v}`).hidden = v !== t));
    $('#topLabel').textContent = t === 'profile' ? '' : fmt(fromKey(todayKey), { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase().replace(',', ' ·');
    if (t === 'garden') renderGarden();
    if (t === 'goals') renderGoals();
    if (t === 'habits') { renderHabits(); maybeRecap(); }
    if (t === 'profile') renderProfile();
    if (t === 'today') renderToday();
    $('#main').scrollTop = 0;
  }
  $('#nav').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setTab(b.dataset.tab); });

  // Android back button: close the win screen, otherwise go back to Today
  window.Capacitor?.Plugins?.App?.addListener?.('backButton', () => {
    if (!$('#confirm').hidden) closeConfirm(false); else if (!$('#goalShow').hidden) closeGoalShow(); else if (!$('#recap').hidden) closeRecap(); else if (!$('#habitSheet').hidden) closeHabitSheet(); else if (!$('#habitDetail').hidden) closeHabitDetail(); else if (!$('#goalWin').hidden) closeGoalWin(true); else if (!$('#goalSheet').hidden) closeGoalSheet(); else if (!$('#win').hidden) closeWin(); else if (tab === 'goals' && mGoalOpen && isMin()) closeMGoal(); else if (tab === 'profile' && profPage === 'settings' && isMin()) closeMSettings(); else if (tab === 'goals' && goalsPage === 'completed') { goalsPage = 'list'; renderGoals(); } else if (tab !== 'today') setTab('today'); else window.Capacitor.Plugins.App.exitApp?.();
  });

  /* ───────── Day rollover ───────── */
  function checkDay() {
    const k = keyOf(new Date());
    if (k !== todayKey) { if (document.activeElement?.matches('.pri-input')) document.activeElement.blur(); todayKey = k; resetGardenSel(); hMonth = hdMonth = firstOfMonth(k); hWeek = hdWeek = monOf(k); hYear = hdYear = fromKey(k).getFullYear(); setTab(tab); if (!$('#habitDetail').hidden) renderDetail(); }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDay(); });
  setInterval(checkDay, 30e3);

  /* ───────── Sample data for screenshots: open with ?demo ───────── */
  if ((window.GROW_DEMO || /[?&]demo/.test(location.search)) && !Object.keys(state.days).length) {
    const sets = [['Ship the onboarding redesign', 'Call Dad back', '30 minutes of reading'], ['Write the quarterly memo', 'Gym: legs day', 'Inbox to zero'], ['Review three pull requests', 'Plan the weekend trip', 'Stretch before bed']];
    const pattern = [3, 3, 2, 3, 0, 3, 1, 3, 3, 2, 3, 3, 3, 3, 3, 2, 3, 3, 1, 3, 3, 3, 0, 3, 3, 3, 3, 2, 3, 3];
    const t = fromKey(todayKey);
    pattern.forEach((n, i) => { state.days[keyOf(addDays(t, i - pattern.length))] = { items: sets[i % 3].map((x, j) => ({ t: x, d: j < n })) }; });
    const sm = location.search.match(/streak=(\d+)/); if (sm) for (let i = 1; i <= +sm[1]; i++) state.days[keyOf(addDays(t, -i))] = { items: sets[i % 3].map((x) => ({ t: x, d: true })) };
    const m = location.search.match(/demo=(\d)/), n = m ? +m[1] : 1;
    state.days[todayKey] = { items: ['Send five outreach emails', 'Finish a focused work session', 'Get outside for a walk'].map((x, j) => ({ t: x, d: j < n })) };
    state.name = 'Alex Rivera';
    if (/[?&]goals/.test(location.search)) {
      state.settings.goals = true;
      if (/view=cards/.test(location.search)) state.settings.goalsView = 'cards';
      const t0 = fromKey(todayKey), dk = (n) => keyOf(addDays(t0, n));
      state.goals = { items: [
        { id: 1, name: 'Run a half marathon', why: 'To prove I can stick with something hard.', type: 'checks', milestones: /oldgoal/.test(location.search) ? undefined : [
          { id: 'm1', name: 'Base building', tasks: [{ t: 'Buy running shoes', d: true }, { t: '3 easy runs a week', d: true }, { t: 'Run 10 km without stopping', d: true }] },
          { id: 'm2', name: 'Long runs', tasks: [{ t: 'Long run of 14 km', d: true }, { t: 'Long run of 16 km', d: true }, { t: 'Long run of 18 km', d: false }, { t: 'Long run of 20 km', d: false }] },
          { id: 'm3', name: 'Race week', tasks: [{ t: 'Taper week', d: false }, { t: 'Pick up race bib', d: false }, { t: 'Race day', d: false }] }
        ], checks: /oldgoal/.test(location.search) ? [{ t: 'Run 10 km without stopping', d: true }, { t: 'Long run of 14 km', d: true }, { t: 'Long run of 18 km', d: false }] : undefined, deadline: dk(134), color: 'forest' },
        { id: 2, name: 'Read 24 books this year', why: 'I think better when I read every day.', type: 'number', target: 24, current: 17, unit: 'books', deadline: dk(33), color: 'amber' },
        { id: 3, name: 'Launch the side project', why: '', type: 'number', target: 10, current: 3, unit: 'milestones', deadline: /overdue/.test(location.search) ? dk(-4) : dk(92), color: 'clay' }
      ], achieved: [{ id: 0, name: 'Learn to bake sourdough', type: 'number', target: 5, current: 5, unit: 'loaves', why: 'Fresh bread on Sundays.', createdAt: Date.now() - 61 * 864e5, achievedAt: Date.now() - 20 * 864e5 }] };
    }
    const bm = location.search.match(/bonus=(\d)/);
    if (bm) {
      state.settings.bonus = true;
      if (/bonusn=5/.test(location.search)) state.settings.bonusN = 5;
      const bt = ['Read 20 pages', 'Tidy the desk', ''];
      state.days[todayKey].bonus = bt.map((x, j) => ({ t: x, d: j < +bm[1] }));
      Object.keys(state.days).forEach((k, i) => { if (k !== todayKey && isWon(state.days[k]) && i % 3 === 0) state.days[k].bonus = [{ t: 'Clear the inbox', d: true }, { t: 'Stretch for 10 minutes', d: i % 2 === 0 }, { t: '', d: false }]; });
    }
    if (/dark/.test(location.search)) state.settings.theme = 'dark';
  }
  // Sample habits: ?habits (adds &newhabit for a first-week habit, &recap to show the weekly recap)
  if ((window.GROW_DEMO || /[?&]habits/.test(location.search)) && !state.habits.items.length) {
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const t0 = fromKey(todayKey), dk = (n) => keyOf(addDays(t0, n));
    const mk = (id, name, color, freq, target, rate, streak, today, skip) => {
      const h = { id, name, color, freq, target, createdAt: dk(-120), log: {} };
      for (let i = -120; i < 0; i++) { const k = dk(i); if (!hDue(h, k)) continue; if (rnd() < rate) h.log[k] = target > 1 && rnd() < 0.25 ? Math.ceil(target * 0.6) : target; }
      for (let i = 1, c = 0; c < streak; i++) { const k = dk(-i); if (!hDue(h, k)) continue; if (i === skip) delete h.log[k]; else { h.log[k] = target; c++; } if (c === streak) { const p = dk(-i - 1); delete h.log[p]; } }
      if (today) h.log[todayKey] = today;
      return h;
    };
    state.habits.items = /newhabit/.test(location.search)
      ? [{ id: 'n1', name: 'Meditate 5 min', color: 'plum', freq: { type: 'daily', n: 5, days: [] }, target: 1, createdAt: dk(-2), log: { [dk(-2)]: 1, [dk(-1)]: 1 } }]
      : [mk('h1', 'Drink 8 glasses of water', 'sky', { type: 'daily', n: 5, days: [] }, 8, 0.8, 2, 5),
         mk('h2', 'Read 20 min', 'amber', { type: 'weekly', n: 5, days: [] }, 1, 0.68, 0, 0),
         mk('h3', 'Stretch', 'forest', { type: 'daily', n: 5, days: [] }, 1, 0.85, 11, 0, 5),
         mk('h4', 'Run', 'clay', { type: 'days', n: 5, days: [0, 2, 4] }, 1, 0.8, 4, 0),
         mk('h5', 'No phone after 10 pm', 'plum', { type: 'daily', n: 5, days: [] }, 1, 0.7, 2, 0)];
    if (/[?&]few/.test(location.search)) state.habits.items.length = 3;
    state.settings.habits = true;
    if (!/[?&]recap/.test(location.search)) state.ui.recapSeen = keyOf(addDays(t0, 7));
  }

  /* ───────── Boot ───────── */
  applyTheme();
  buildPris();
  updateGoalsNav();
  setTab(/[?&]tab=(garden|profile|goals|habits)/.test(location.search) ? location.search.match(/tab=(\w+)/)[1] : 'today');
  if (/[?&]settings/.test(location.search)) setProfileTab('settings');
  if (/[?&]win/.test(location.search)) setTimeout(showWin, 300);
  syncReminders(false);

  // Native (Capacitor) build keeps reminders; the home-screen web app hides them for now
  const isNative = !!window.Capacitor?.isNativePlatform?.();
  if (!isNative) $$('.native-only').forEach((el) => (el.hidden = true));
  // Keep the phone's status bar hidden in the native app (re-applied when returning to the app)
  const hideStatusBar = () => window.Capacitor?.Plugins?.StatusBar?.hide?.().catch?.(() => {});
  if (isNative) {
    hideStatusBar();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) hideStatusBar(); });
  }
  // Offline support for the home-screen web app
  if (!isNative && 'serviceWorker' in navigator && location.protocol === 'https:') {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
