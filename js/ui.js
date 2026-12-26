/* 오운완 — state, render, sheets, toasts. Part of the app split into classic scripts that share one global scope; load order is fixed in index.html. */
'use strict';
/* =====================================================================
   6. UI infrastructure
   ===================================================================== */
const state = {
  tab: 'workout', date: today(), zeroOk: {}, liveTap: false,
  eqView: 'move', eqM: '전체', eqQ: '',
  calM: today().slice(0, 7), statP: '28', checkOpen: false,
  sheet: null,
};

/* in-app confirm (native confirm() is blocked in some web views) */
function askConfirm(msg, yesLabel, onYes) {
  const box = document.createElement('div');
  box.className = 'cfm';
  box.innerHTML = `<div class="cfm-card" role="alertdialog" aria-modal="true"><div class="cfm-msg">${esc(msg)}</div>
    <div class="grid2"><button class="btn" data-x="no">취소</button><button class="btn primary ${/삭제|초기화|바꾸/.test(yesLabel) ? 'danger-fill' : ''}" data-x="yes">${esc(yesLabel)}</button></div></div>`;
  document.body.appendChild(box);
  requestAnimationFrame(() => box.classList.add('on'));
  syncHistory();
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-x]');
    if (!b && e.target !== box) return;
    e.stopPropagation(); box.remove();
    if (b && b.dataset.x === 'yes') onYes();
    syncHistory();
  });
}

let toastT = null;
function toast(msg, undoAct) {
  const t = $('#toast'); t.textContent = ''; const m = document.createElement('span'); m.className = 'tmsg'; m.textContent = msg; t.appendChild(m); t.classList.add('on');
  if (undoAct) { const b = document.createElement('button'); b.className = 'toast-undo'; b.dataset.act = undoAct; b.textContent = '되돌리기'; t.appendChild(b); }
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), undoAct ? 5000 : 2200);
}

function applyTheme() {
  const th = DB.settings.theme, root = document.documentElement;
  if (th === 'auto') { if (root.dataset.appTheme) { root.removeAttribute('data-theme'); delete root.dataset.appTheme; } }
  else { root.setAttribute('data-theme', th); root.dataset.appTheme = '1'; }
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = getComputedStyle(root).getPropertyValue('--card').trim() || '#ffffff';
}
const CHECK_SVG = '<svg class="icon ck" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
/* no paper citations or long how-it-works notes on the screens (the list stays folded at the end of 설정) */
const CITE_RE = /\s*[(（][^()（）]*?[A-Z][A-Za-z&.' -]+(?:외|et al\.?)?\s*\d{4}[^()（）]*[)）]/g;
function stripCitations(root) {
  if (state.sheet && state.sheet.kind === 'settings' && root.id === 'sheet-body') return;
  root.querySelectorAll('.src').forEach(n => n.remove());
  root.querySelectorAll('details.more').forEach(d => { const sm = d.querySelector('summary'); if (sm && /읽는 법|계산 방법|근거/.test(sm.textContent)) d.remove(); });
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => /\d{4}|근거/.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
  const hits = []; while (walker.nextNode()) hits.push(walker.currentNode);
  const STUDY_SENT = /[^.。]*\b[A-Z][a-z]+(?:\s*외|\s*et al\.?)?\s+(?:19|20)\d\d\b[^.。]*[.。]?/g;
  for (const n of hits) n.nodeValue = n.nodeValue.replace(CITE_RE, '').replace(/\s*근거\s*[:：].*$/, '').replace(STUDY_SENT, '');
  root.querySelectorAll('.note').forEach(n => { const t = n.textContent.trim(); if (!t || /논문|연구|메타|MET/.test(t) || t.length > 110) n.remove(); });
}
function decorateHeads(root) {
  stripCitations(root);
  // the tab's first title is the screen's h1
  if (root.id === 'main') {
    const first = root.querySelector('.sec-h h2, .calhead h2');
    if (first) { const h1 = document.createElement('h1'); h1.innerHTML = first.innerHTML; h1.className = first.className; first.replaceWith(h1); }
  }
  // keep heading levels sequential (h1 → h2 → h3) without changing how they look
  if (root.id === 'main') {
    let last = 0;
    for (const h of [...root.querySelectorAll('h1, h2, h3, h4')]) {
      const lv = +h.tagName[1];
      if (last && lv > last + 1) { const n = document.createElement('h' + (last + 1)); n.innerHTML = h.innerHTML; n.className = (h.className + ' as-h' + lv).trim(); for (const a of h.attributes) if (a.name !== 'class') n.setAttribute(a.name, a.value); h.replaceWith(n); last = last + 1; }
      else last = lv;
    }
  }
  // "✓" set in text reads as an emoji on some phones: draw it instead
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeValue.includes('✓') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
  const hits = []; while (walker.nextNode()) hits.push(walker.currentNode);
  for (const n of hits) {
    const span = document.createElement('span');
    span.innerHTML = n.nodeValue.split('✓').map(t => t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])).join(CHECK_SVG);
    n.replaceWith(...span.childNodes);
  }
}

function render() {
  $$('.nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === state.tab));
  const dn = $('#datenav');
  dn.classList.toggle('hidden', !(state.tab === 'workout' || state.tab === 'diet'));
  const t = today();
  $('#datelabel').innerHTML = state.date === t ? '오늘' : `${esc(dateLabel(state.date))}<small>오늘로</small>`;
  const main = $('#main');
  const views = { workout: viewWorkout, diet: viewDiet, records: viewRecords, analysis: viewAnalysis, body: viewBody };
  hintShown = false;
  const TAB_HINT = { records: '운동한 날이 달력에 쌓여요. 날짜를 누르면 그날 기록을 보고 고칠 수 있어요.', analysis: '기록이 쌓이면 부위별 세트, 무게 변화, 쉬어야 할 때를 알려줘요.', body: '인바디 결과지 사진이나 체중만 넣어도 돼요. 목표를 고르면 하루 칼로리를 계산해요.' };
  const tabHint = TAB_HINT[state.tab] ? hintHtml('tab_' + state.tab, TAB_HINT[state.tab]) : '';
  const nDays = state.tab === 'analysis' ? trainedDays() : 99;
  const gate = nDays < 3 ? `<section class="card gate"><div class="k">분석</div><b>기록 ${nDays}/3일</b><div class="bar"><i style="width:${nDays / 3 * 100}%"></i></div><div class="small muted">운동한 날이 3일 쌓이면 부위별 세트, 무게 변화, 쉬어야 할 때를 보여줘요.</div></section>` : '';
  main.innerHTML = (SAVE_FAIL ? `<section class="card savefail" id="savefail"><b>기록이 저장되지 않고 있어요</b><div class="small">폰 저장 공간이 부족하거나 브라우저가 저장을 막고 있어요. 앱을 닫기 전에 백업을 내보내세요.</div><button class="btn sm primary" style="margin-top:8px" data-act="export">백업 내보내기</button></section>` : '') + tabHint + (gate || views[state.tab]());
  decorateHeads(main);
  if (state.tab === 'workout') renderEqList();
  if (state.tab === 'body') eyeHydrate();
  if (state.tab === 'workout' && hcOn()) fillWatch();
  renderTimer();
  syncHistory();
}

/* ---------- back button (web/PWA) ----------
   Android's back button walks browser history; with no entries of our own it closes the app.
   Entries we keep: a base guard (so back on the main screen asks "press again to exit"),
   one while another tab is shown, one while a sheet or dialog is open.
   Chrome skips entries pushed without a user tap, so the base guard is added on the first tap. */
const hist = { pushed: 0, ignore: 0, tapped: false };
function wantedDepth() { return (hist.tapped ? 1 : 0) + (state.tab !== 'workout' ? 1 : 0) + (state.sheet || document.querySelector('.cfm') ? 1 : 0); }
// run once after the current tap: closing a sheet and opening another in the same tick must cancel out, or the
// history.go(-1) from the close lands after the open's pushState and the back button drifts out of the app
let histT = 0;
function syncHistory() {
  if (isNative || histT) return; // the native back button is handled by the App plugin
  histT = setTimeout(() => { histT = 0; syncHistoryNow(); }, 0);
}
function syncHistoryNow() {
  const want = wantedDepth();
  try {
    while (hist.pushed < want) { history.pushState({ ow: hist.pushed + 1 }, ''); hist.pushed++; }
    if (hist.pushed > want) { hist.ignore++; history.go(want - hist.pushed); hist.pushed = want; }
  } catch (e) {}
}
document.addEventListener('click', () => { hist.tapped = true; if (hist.pushed < wantedDepth()) syncHistory(); }, true);
window.addEventListener('popstate', () => {
  if (hist.ignore > 0) { hist.ignore--; return; }
  hist.pushed = Math.max(0, hist.pushed - 1);
  const cfm = document.querySelector('.cfm'); if (cfm) { cfm.remove(); syncHistory(); return; }
  if (state.sheet) { closeSheet(); return; }
  if (state.tab !== 'workout') { state.tab = 'workout'; render(); window.scrollTo(0, 0); return; }
  // main screen: the guard entry was just used up. Next back within 2.5s leaves the app.
  toast('뒤로 버튼을 한 번 더 누르면 앱이 닫혀요'); // the guard comes back on the next tap
});

/* ---------- bottom sheet ---------- */
function openSheet(kicker, title, bodyHtml, sheetState) {
  state.sheet = sheetState || { kind: 'generic' };
  $('#sheet-k').textContent = kicker || '';
  $('#sheet-title').textContent = title || '';
  $('#sheet-body').innerHTML = bodyHtml; decorateHeads($('#sheet-body'));
  $('#sheet-body').scrollTop = 0;
  const sc = $('#scrim'), sh = $('#sheet');
  sh.classList.toggle('tall', state.sheet.kind === 'picker');
  const tm = state.sheet.kind === 'tutorial'; sh.classList.toggle('tutmode', tm); sc.classList.toggle('tutmode', tm); if (!tm) { sh.classList.remove('top'); const sp = $('#tut-spot'); if (sp) sp.className = ''; }
  sc.classList.remove('hidden'); sh.classList.remove('hidden');
  requestAnimationFrame(() => { sc.classList.add('on'); sh.classList.add('on'); });
  syncHistory();
}
function setSheetBody(html, keepScroll) {
  const b = $('#sheet-body'); const st = b.scrollTop;
  b.innerHTML = html; decorateHeads(b); b.scrollTop = keepScroll ? st : 0;
}
function closeSheet() {
  if (!state.sheet) return;
  if (state.sheet.kind === 'eyecam') eyeCamStop();
  if (state.sheet.kind === 'picker') state.gsBase = null; // picked nothing to pair
  if (state.tc && typeof tcStop === 'function') tcStop(false); // closing the table stops the counting
  const wasFocus = state.sheet.kind === 'focus';
  if (wasFocus) wakeOff();
  state.sheet = null;
  if (wasFocus && typeof wearPush === 'function') setTimeout(wearPush, 0);
  const sc = $('#scrim'), sh = $('#sheet');
  sc.classList.remove('on'); sh.classList.remove('on');
  { const sp = $('#tut-spot'); if (sp) { sp.className = ''; sp.dataset.act = ''; } sh.style.maxHeight = ''; }
  setTimeout(() => { if (!state.sheet) { sc.classList.add('hidden'); sh.classList.add('hidden'); } }, 240);
  syncHistory();
}

/* ---------- charts (inline SVG; single-series, tap/hover tooltips) ---------- */
function barPath(x, y, w, h, r) {
  if (h <= 0) return '';
  r = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}
/* vertical bars. items: [{label, v, tip, hl}] */
function barChart(items, opts = {}) {
  const W = 340, H = opts.h || 150, padL = 26, padB = 20, padT = 8;
  const max = Math.max(opts.min || 1, ...items.map(i => i.v || 0)) * 1.12;
  const n = items.length, slot = (W - padL) / n, bw = Math.min(28, slot * .58);
  const y = v => padT + (H - padT - padB) * (1 - v / max);
  const ticks = niceTicks(max, 3);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.aria || '막대 차트')}">`;
  for (const t of ticks) s += `<line class="grid" x1="${padL}" x2="${W}" y1="${y(t)}" y2="${y(t)}"/><text class="axis" x="${padL - 4}" y="${y(t) + 3}" text-anchor="end">${fmtInt(t)}</text>`;
  if (opts.ref != null && opts.ref > 0) s += `<line x1="${padL}" x2="${W}" y1="${y(opts.ref)}" y2="${y(opts.ref)}" stroke="var(--ink3)" stroke-dasharray="4 4"/>`;
  items.forEach((it, i) => {
    const cx = padL + slot * i + slot / 2, v = it.v || 0, top = y(v), h = (H - padB) - top;
    const color = it.hl ? 'var(--acc)' : (opts.color || 'color-mix(in srgb, var(--acc) 55%, var(--card2))');
    s += `<path d="${barPath(cx - bw / 2, top, bw, h, 4)}" fill="${color}"/>`;
    s += `<text class="axis" x="${cx}" y="${H - 5}" text-anchor="middle">${esc(it.label)}</text>`;
    s += `<rect class="hit" data-tip="${esc(it.tip || '')}" x="${cx - slot / 2}" y="${padT}" width="${slot}" height="${H - padT - padB}"/>`;
  });
  return `<div class="chart">${s}</svg></div>`;
}
/* line chart over dates. pts: [{date, y, tip}] */
function lineChart(pts, opts = {}) {
  const W = 340, H = opts.h || 120, padL = 34, padR = 10, padB = 18, padT = 10;
  const vals = pts.map(p => p.y);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const span = hi - lo; lo -= span * .15; hi += span * .15;
  const t0 = fromKey(pts[0].date).getTime(), t1 = fromKey(pts[pts.length - 1].date).getTime();
  const x = d => (t1 === t0 ? (padL + W - padR) / 2 : padL + (W - padL - padR) * (fromKey(d).getTime() - t0) / (t1 - t0));
  const y = v => padT + (H - padT - padB) * (1 - (v - lo) / (hi - lo));
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.aria || '추이 차트')}">`;
  for (const v of [lo + (hi - lo) * .2, lo + (hi - lo) * .8]) s += `<line class="grid" x1="${padL}" x2="${W - padR}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${padL - 4}" y="${y(v) + 3}" text-anchor="end">${r1(v)}</text>`;
  const color = opts.color || 'var(--acc)';
  s += `<polyline fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${pts.map(p => `${x(p.date).toFixed(1)},${y(p.y).toFixed(1)}`).join(' ')}"/>`;
  pts.forEach((p, i) => {
    const last = i === pts.length - 1;
    s += `<circle cx="${x(p.date)}" cy="${y(p.y)}" r="${last ? 4.5 : 3.5}" fill="${color}" stroke="var(--card)" stroke-width="2"/>`;
    s += `<circle class="hit" data-tip="${esc(p.tip)}" cx="${x(p.date)}" cy="${y(p.y)}" r="14"/>`;
  });
  s += `<text class="axis" x="${padL}" y="${H - 3}">${shortDate(pts[0].date)}</text><text class="axis" x="${W - padR}" y="${H - 3}" text-anchor="end">${shortDate(pts[pts.length - 1].date)}</text>`;
  return `<div class="chart">${s}</svg></div>`;
}
function sparkline(vals, opts = {}) {
  const W = 96, H = 28, pts = vals.map((v, i) => [i, v]).filter(p => p[1] != null);
  if (pts.length < 2) return `<span class="small muted">—</span>`;
  const ys = pts.map(p => p[1]); let lo = Math.min(...ys), hi = Math.max(...ys); if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const x = i => 3 + (W - 6) * i / (vals.length - 1), y = v => 3 + (H - 6) * (1 - (v - lo) / (hi - lo));
  const last = pts[pts.length - 1];
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><polyline fill="none" stroke="${opts.color || 'var(--ink2)'}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${pts.map(p => `${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ')}"/><circle cx="${x(last[0])}" cy="${y(last[1])}" r="3" fill="${opts.color || 'var(--ink2)'}"/></svg>`;
}
function niceTicks(max, n) {
  if (max <= 0) return [0];
  const raw = max / n, mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw) || raw;
  const out = []; for (let v = 0; v <= max; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}
let tipEl = null;
function showTip(target) {
  const chart = target.closest('.chart'); const txt = target.getAttribute('data-tip');
  if (!chart || !txt) return;
  hideTip();
  const cr = chart.getBoundingClientRect(), tr = target.getBoundingClientRect();
  tipEl = document.createElement('div'); tipEl.className = 'tip'; tipEl.textContent = txt;
  chart.appendChild(tipEl);
  const left = Math.min(Math.max(tr.left + tr.width / 2 - cr.left, 50), cr.width - 50);
  tipEl.style.left = left + 'px'; tipEl.style.top = Math.max(0, tr.top - cr.top + (target.tagName === 'circle' ? 10 : 0)) + 'px';
}
function hideTip() { if (tipEl) { tipEl.remove(); tipEl = null; } }

/* ---------- web app install hint (web only) ---------- */
let deferredInstall = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; if (state.tab === 'workout') render(); });
/* iPhone Safari (not the home-screen app) may clear site data after 7 days without a visit */
function iosBrowser() {
  if (isNative) return false;
  const ua = navigator.userAgent || '';
  const ios = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  const standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  return ios && !standalone;
}
function protectStorage() {
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persisted().then(p => p || navigator.storage.persist()).then(p => { state.persisted = !!p; }).catch(() => {}); } catch (e) {}
}
function installHint() {
  if (isNative || (lsGet('ironlog_hint_off') && !(iosBrowser() && allSets().length))) return '';
  const standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  if (standalone) return '';
  const ua = navigator.userAgent || '';
  const ios = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  const inApp = /kakaotalk|instagram|fban|fbav|line\//i.test(ua);
  let msg;
  if (inApp) msg = ios ? '카톡 안에서는 설치가 안 돼요. 오른쪽 아래 <b>⋯ → 다른 브라우저로 열기(Safari)</b> 후 홈 화면에 추가하세요.' : '카톡 안에서는 설치가 안 돼요. 오른쪽 위 <b>⋮ → 다른 브라우저로 열기</b> 후 설치하세요.';
  else if (ios) msg = '<b>홈 화면에 추가해서 쓰세요.</b> Safari에서 그냥 쓰면 7일 동안 안 열었을 때 기록이 지워질 수 있어요. Safari 아래 <b>공유 버튼(□↑) → 홈 화면에 추가</b>. 기록은 홈 화면 앱과 Safari에 따로 저장되니 처음부터 홈 화면 앱으로 쓰세요.';
  else if (deferredInstall) msg = '홈 화면에 앱으로 설치하면 주소창 없이 바로 열려요.';
  else return '';
  return `<section class="card hintcard"><div class="row" style="align-items:flex-start"><div style="flex:1;font-size: 13px;line-height:1.55">${msg}</div>
    <button class="iconbtn" style="width:30px;height:30px" data-act="hint-off" aria-label="안내 닫기">✕</button></div>
    ${!inApp && !ios && deferredInstall ? '<button class="btn primary block" style="margin-top:10px" data-act="pwa-install">앱 설치</button>' : ''}</section>`;
}
