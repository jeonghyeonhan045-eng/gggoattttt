/* 오운완 — Capacitor bridge (notifications, Health Connect, watch, self-update) and the rest timer. Part of the app split into classic scripts that share one global scope; load order is fixed in index.html. */
'use strict';
/* =====================================================================
   4. native bridge (Capacitor plugins are used only when present)
   ===================================================================== */
const Cap = window.Capacitor;
const isNative = !!(Cap && typeof Cap.isNativePlatform === 'function' && Cap.isNativePlatform());
const P = {};
// No bundler: create plugin proxies explicitly (capacitor.js provides registerPlugin)
if (isNative && typeof Cap.registerPlugin === 'function') {
  for (const n of ['App', 'LocalNotifications', 'Filesystem', 'Share', 'Haptics', 'Health', 'WearBridge', 'TextToSpeech']) {
    try { if (!Cap.isPluginAvailable || Cap.isPluginAvailable(n)) P[n] = Cap.registerPlugin(n); } catch (e) {}
  }
}
let notifPermAsked = false;

/* ---------- Galaxy Watch through Samsung Health → Health Connect (Android app only) ----------
   watch → Samsung Health on the phone → Health Connect → this app. Read-only: heart rate during a
   session, active calories, last night's sleep, resting heart rate, steps, weight. */
const HC_READ = ['heartRate', 'calories', 'sleep', 'restingHeartRate', 'steps', 'weight', 'workouts', 'distance', 'bodyFat', 'heartRateVariability', 'vo2Max'];
const HC = { cache: {} };
const hcOn = () => !!(P.Health && DB.settings.hc && DB.settings.hc.on);
async function hcConnect() {
  if (!P.Health) { toast('안드로이드 앱에서만 연결돼요'); return false; }
  try {
    const a = await P.Health.isAvailable();
    if (!a || !a.available) { toast('Health Connect가 없어요. 플레이 스토어에서 Health Connect를 설치해 주세요'); return false; }
    const r = await P.Health.requestAuthorization({ read: HC_READ, write: [] });
    const ok = (r && r.readAuthorized) || [];
    // keep what's already been imported (seen ids): reconnecting must not bring back records deleted here
    DB.settings.hc = Object.assign({}, DB.settings.hc, { on: ok.length > 0, ok, at: Date.now() }); save();
    toast(ok.length ? `연결했어요 · ${ok.length}가지 읽기 허용` : '허용된 항목이 없어요. 삼성 헬스 → 설정 → Health Connect에서 켜 주세요');
    HC.cache = {}; HC.recent = {}; render(); return ok.length > 0;
  } catch (e) { toast('연결하지 못했어요'); return false; }
}
async function hcRead(type, from, to, limit = 1000) {
  if (!hcOn()) return [];
  const key = `${type}|${from}|${to}`, recent = to > Date.now() - 2 * 3600e3; if (!recent && HC.cache[key]) return HC.cache[key];
  // resting heart rate, weight and sleep change a few times a day: every redraw of the workout tab asked again
  const slow = /^(restingHeartRate|weight|sleep)$/.test(type), sk = type + '|' + Math.floor(from / 6e5) + '|' + Math.floor(to / 6e5); if (slow && HC.recent && HC.recent[sk] && Date.now() - HC.recent[sk].at < 10 * 6e4) return HC.recent[sk].L;
  try { const r = await P.Health.readSamples({ dataType: type, startDate: new Date(from).toISOString(), endDate: new Date(to).toISOString(), limit, ascending: true }); const L = (r && r.samples) || []; if (!recent && L.length) HC.cache[key] = L; if (slow && L.length) (HC.recent = HC.recent || {})[sk] = { at: Date.now(), L }; return L; } // an empty read isn't kept: the watch may sync it later
  catch (e) { return []; }
}
/* the workout window: first set − 5 min to last set + 5 min (gaps over 20 min split it; the longest part counts) */
function sessionWindow(k) {
  const ts = (dayRO(k).sets || []).filter(s => !isCardioSet(s)).map(s => s.t).filter(Boolean).sort((a, b) => a - b); if (ts.length < 2) return null;
  let best = [ts[0], ts[0]], cur = [ts[0], ts[0]];
  for (let i = 1; i < ts.length; i++) { if (ts[i] - ts[i - 1] > 20 * 60000) cur = [ts[i], ts[i]]; else cur[1] = ts[i]; if (cur[1] - cur[0] > best[1] - best[0]) best = cur.slice(); }
  return [best[0] - 5 * 60000, best[1] + 5 * 60000];
}
async function hcSession(k) {
  const d = dayRO(k); if (d.watch && d.watch.avgHr) return d.watch; // a saved result without heart rate is retried (heart rate may arrive later)
  const w = sessionWindow(k); if (!w || !hcOn()) return null;
  const [hr, cal] = await Promise.all([hcRead('heartRate', w[0], w[1], 5000), hcRead('calories', w[0], w[1], 2000)]);
  const bpm = hr.map(x => +x.value).filter(v => v > 30 && v < 230);
  // Samsung's own calorie records cover whatever chunk it happened to write (36 kcal next to a 469 kcal estimate),
  // so they aren't shown; the heart rate is folded into the day's log and the one heart-rate formula (hrStats) does the rest
  const pts = hr.map(x => [Date.parse(x.startDate), +x.value]).filter(([t, v]) => t && v > 30 && v < 230);
  if (pts.length >= 6) { const dd = day(k); dd.hr = dd.hr || []; const seen = new Set(dd.hr.map(x => x[0])); let add = 0; for (const x of pts) if (!seen.has(x[0])) { dd.hr.push(x); add++; } if (add) { save(); bump(); } }
  if (!bpm.length && !cal.length) return null;
  const out = { avgHr: bpm.length ? Math.round(bpm.reduce((a, b) => a + b, 0) / bpm.length) : null, maxHr: bpm.length ? Math.max(...bpm) : null, kcal: cal.length ? Math.round(cal.reduce((a, x) => a + (+x.value || 0), 0)) : null, n: bpm.length };
  if (k !== today() && out.n >= 20) { day(k).watch = out; save(); } // a finished day with real heart rate doesn't change: keep it
  return out;
}
/* last night: sleep between 6pm yesterday and noon today; resting heart rate today vs the 2 weeks before */
async function hcMorning(k) {
  if (!hcOn()) return null;
  const from = Date.parse(addDays(k, -1) + 'T18:00:00'), to = Date.parse(k + 'T12:00:00');
  const [sl, rh, rh14] = await Promise.all([hcRead('sleep', from, to, 500), hcRead('restingHeartRate', Date.parse(k + 'T00:00:00'), Date.parse(k + 'T23:59:59'), 10), hcRead('restingHeartRate', Date.parse(addDays(k, -14) + 'T00:00:00'), Date.parse(k + 'T00:00:00'), 60)]);
  // phone and watch can both write the night: join overlapping stretches instead of adding them up
  // Android gives one record per night with its stages: count the asleep stages only (awake time in bed is left out)
  const iv = sl.flatMap(x => Array.isArray(x.stages) && x.stages.length ? x.stages.filter(g => !/awake|outOfBed|inBed/i.test(g.stage || '')) : (!x.sleepState || !/awake|outOfBed|inBed/i.test(x.sleepState)) ? [x] : []).map(x => [Date.parse(x.startDate), Date.parse(x.endDate)]).filter(([p, q]) => p && q > p).sort((x, y) => x[0] - y[0]);
  let mins = 0, cur = null; for (const [p, q] of iv) { if (cur && p <= cur[1]) cur[1] = Math.max(cur[1], q); else { if (cur) mins += (cur[1] - cur[0]) / 60000; cur = [p, q]; } } if (cur) mins += (cur[1] - cur[0]) / 60000;
  const rest = rh.length ? Math.round(+rh[rh.length - 1].value) : null, base = rh14.length >= 5 ? Math.round(rh14.reduce((a, x) => a + (+x.value), 0) / rh14.length) : null;
  if (!mins && rest == null) return null;
  return { sleepMin: Math.round(mins) || null, rest, base };
}
function morningLine(m) {
  if (!m) return '';
  const parts = [], low = m.sleepMin && m.sleepMin < 330, up = m.rest != null && m.base != null && m.rest - m.base >= 5;
  if (m.sleepMin) parts.push(`잠 ${Math.floor(m.sleepMin / 60)}시간 ${m.sleepMin % 60}분`);
  if (m.rest != null) parts.push(`안정 심박 ${m.rest}${m.base != null ? ` (평소 ${m.base})` : ''}`);
  return `<div class="watchline ${low || up ? 'warn' : ''}">워치 · ${parts.join(', ')}${low || up ? '. 회복이 덜 됐을 수 있어요, 무게 욕심은 내지 마세요' : ''}</div>`;
}
async function fillWatch() {
  if (!hcOn()) return;
  const k = state.date;
  const box = document.getElementById('watch-morning');
  if (box && k === today()) { const m = await hcMorning(k); if (document.getElementById('watch-morning')) document.getElementById('watch-morning').innerHTML = morningLine(m); }
  const fb = document.getElementById('watch-session');
  if (fb) { const w = await hcSession(fb.dataset.k); const el = document.getElementById('watch-session'); if (!el) return;
    if (hrStats(fb.dataset.k)) { if (state.sheet && state.sheet.kind === 'finish') setSheetBody(finishHtml(state.sheet.k), true); return; } // heart rate arrived: redraw with it
    el.innerHTML = w && w.avgHr ? `<div class="small muted">워치 심박 평균 ${w.avgHr} · 최고 ${w.maxHr} (기록이 적어 칼로리 계산엔 안 썼어요)</div>` : `<div class="small muted">이 시간대 워치 심박 기록이 없어요. 칼로리는 운동 시간·체중으로 추정했어요.</div>`; }
  if (k === today() && DB.settings.hc && DB.settings.hc.ok && DB.settings.hc.ok.includes('weight')) {
    const d = dayRO(k), ws = await hcRead('weight', Date.parse(k + 'T00:00:00'), Date.now(), 5);
    // each weigh-in comes in once: clearing it here keeps it cleared, a newer weigh-in still comes in
    const lw = ws[ws.length - 1], lt = lw && (lw.startDate || lw.endDate || '');
    if (lw && !(d.check || {}).bw && d.bwHc !== lt) { const dd = day(k), c = (dd.check = dd.check || {}); c.bw = r1(+lw.value); dd.bwHc = lt; save(); }
  }
}
/* ---------- runs and walks from Samsung Health → the calendar ----------
   Samsung Health writes each exercise the watch records (러닝, 걷기, 자전거, 등산) into Health Connect as a session.
   Runs, rides and hikes come in whether the watch or the phone recorded them; walks only when the watch saw them
   (Samsung marks the watch as the device, or the watch's heart rate covers it), so walking around with the phone stays out. Each comes in once (Health Connect id), lands on the
   day it started as a cardio record, and one deleted here isn't brought back. Daily steps come along (Samsung's daily total). */
const HC_SPORT = { running: ['out-run', '러닝'], runningTreadmill: ['out-run', '트레드밀 러닝'], walking: ['out-run', '걷기'], hiking: ['out-hike', '등산'], cycling: ['out-bike', '자전거'], bikingStationary: ['out-bike', '실내 자전거'] };
const isWatchSrc = x => x && (x.deviceType === 'watch' || /watch|SM-R\d/i.test(x.sourceName || ''));
/* a run's distance from the distance records inside it (per device, the larger one), not just the session's own total:
   Samsung writes the distance records a little after the session, so the session total can come in short */
async function hcRunKm(a, b) {
  try {
    const r = await P.Health.readSamples({ dataType: 'distance', startDate: new Date(a - 60000).toISOString(), endDate: new Date(b + 60000).toISOString(), limit: 5000, ascending: true });
    let D = (r && r.samples) || []; D = hcDedupe(D.filter(x => Date.parse(x.endDate) - Date.parse(x.startDate) < 6 * 3600e3));
    // minute by minute, the device that measured more in that minute (watch and phone can each hold part of the run,
    // or both the same part) — then add the minutes up. Same merge as daily steps and distance.
    const mn = {};
    for (const x of D) { const t0 = Date.parse(x.startDate), t1 = Math.max(t0 + 1000, Date.parse(x.endDate) || t0), n = +x.value || 0, dev = hcDev(x);
      for (let m = Math.floor(Math.max(t0, a) / 60000); m * 60000 < Math.min(t1, b); m++) { const lo = Math.max(t0, a, m * 60000), hi = Math.min(t1, b, (m + 1) * 60000); if (hi <= lo) continue; const o = mn[m] || (mn[m] = {}); o[dev] = (o[dev] || 0) + n * (hi - lo) / (t1 - t0); } }
    // one device that covered (nearly) the whole run is the answer as is; the minute merge is for a run split between devices
    const span = Math.max(1, Math.round((b - a) / 60000)), tot = {}, cov = {};
    for (const o of Object.values(mn)) for (const [d, v] of Object.entries(o)) { tot[d] = (tot[d] || 0) + v; cov[d] = (cov[d] || 0) + 1; }
    const full = Object.keys(tot).filter(d => cov[d] >= span * 0.85).sort((x, y) => tot[y] - tot[x])[0];
    const m = full ? tot[full] : Object.values(mn).reduce((t, o) => t + Math.max(...Object.values(o)), 0); return m >= 50 ? Math.round(m / 10) / 100 : 0;
  } catch (e) { return 0; }
}
async function hcSyncRuns(manual) {
  const ok = (DB.settings.hc && DB.settings.hc.ok) || [];
  if (hcOn() && !ok.includes('workouts')) { await hcSyncSteps(Date.now() - 14 * 864e5, Date.now()).catch(() => {}); if (DB.settings.hc) DB.settings.hc.runAt = Date.now(); save(); render(); }
  if (!hcOn() || !ok.includes('workouts')) { if (manual) toast('운동 기록 읽기 권한이 없어요. 권한 다시 받기를 눌러 주세요'); return 0; }
  if (state.hcBusy) return 0; state.hcBusy = true;
  const hc = DB.settings.hc, to = Date.now(), from = Math.max(to - 30 * 864e5, (hc.runAt || 0) - 2 * 864e5); // overlap 2 days: Samsung syncs late
  const seen = new Set(hc.seen || []), added = [], fixed = [];
  try {
    let list = [];
    try { const r = await P.Health.queryWorkouts({ startDate: new Date(from).toISOString(), endDate: new Date(to).toISOString(), limit: 300, ascending: true }); list = (r && r.workouts) || []; } catch (e) { list = []; }
    for (const w of list) {
      const sp = HC_SPORT[w.workoutType], a = Date.parse(w.startDate), b = Date.parse(w.endDate);
      const hid = w.platformId || `${w.workoutType}@${a}`;
      if (!sp || !a || !(b > a)) continue;
      if (seen.has(hid)) { // already in: for a few days, top up the distance if Samsung's records arrived late
        const old = b > to - 3 * 864e5 && (dayRO(toKey(new Date(a))).sets || []).find(x => x.hid === hid);
        if (old) { let ch = false;
          if (ok.includes('distance')) { const k2 = Math.max(w.totalDistance > 0 ? Math.round(w.totalDistance / 10) / 100 : 0, await hcRunKm(a, b)); if (k2 > (+old.km || 0) * 1.02 + 0.01) { old.km = k2; ch = true; } }
          // calories arrive late too: take Samsung's figure once it's in range of the (now corrected) speed estimate
          const bw = (bodyEnergy().bw || 70), est = Math.max(0, cardioMet(old) - 1) * bw * (+old.mins || 0) / 60, kc = +w.totalEnergyBurned || 0;
          if (kc > (+old.kcal || 0) * 1.05 && est > 0 && kc > est * 0.5 && kc < est * 2) { old.kcal = Math.round(kc); ch = true; }
          if (ch) fixed.push(old); }
        continue;
      }
      const mins = Math.round((w.duration > 0 ? w.duration : (b - a) / 1000) / 60);
      if (mins < (w.workoutType === 'walking' ? 10 : 3)) continue; // Samsung's auto-detected 5-minute walks aren't workouts
      if (b > to - 3 * 60000) continue; // still being written: next time
      const hr = (await hcRead('heartRate', a, b, 5000)).filter(x => +x.value > 30 && +x.value < 230);
      const wHr = hr, cover = wHr.length ? (Date.parse(wHr[wHr.length - 1].startDate) - Date.parse(wHr[0].startDate)) / (b - a) : 0;
      const onWatch = isWatchSrc(w) || (wHr.length >= 5 && cover >= 0.5);
      if (!onWatch && w.workoutType === 'walking') continue; // a walk with only the phone is just getting around, not a workout
      const k = toKey(new Date(a)), e = eqById(sp[0]); if (!e) continue;
      const km = Math.max(w.totalDistance > 0 ? Math.round(w.totalDistance / 10) / 100 : 0, ok.includes('distance') ? await hcRunKm(a, b) : 0);
      const set = { id: uid(), eq: e.id, name: e.name, brand: e.brand, m: '유산소', type: e.type, mins, t: a, end: b, src: onWatch ? 'watch' : 'phone', hid, sport: sp[1] };
      if (km >= 0.05) set.km = km;
      const bpm = (wHr.length ? wHr : hr).map(x => +x.value);
      if (bpm.length >= 5) set.hr = [Math.round(bpm.reduce((x, y) => x + y, 0) / bpm.length), Math.max(...bpm)];
      // Samsung's own calorie figure, kept only when it's in the same ballpark as the speed-based estimate
      const bw = (bodyEnergy().bw || 70), est = Math.max(0, cardioMet(set) - 1) * bw * mins / 60;
      if (w.totalEnergyBurned > 0 && est > 0 && w.totalEnergyBurned > est * 0.5 && w.totalEnergyBurned < est * 2) set.kcal = Math.round(w.totalEnergyBurned);
      // typed in by hand already: a hand-typed record's time is when it was typed, not when the run started, so match
      // the same exercise that day by length or distance. Another watch session (hid) is a real second session, never a copy.
      if (dayRO(k).sets && dayRO(k).sets.some(x => x.hid === hid || (!x.hid && isCardioSet(x) && (x.eq === e.id || x.type === e.type) && x.t && x.t > a - 3600e3 && x.t < b + 6 * 3600e3 && (Math.abs((+x.mins || 0) - mins) <= 5 || (x.km && km && Math.abs(x.km - km) <= Math.max(0.3, km * 0.1)))))) { seen.add(hid); continue; }
      day(k).sets.push(set); seen.add(hid); added.push(set);
    }
    await hcSyncSteps(Math.max(from, to - 14 * 864e5), to);
    hc.seen = Array.from(seen).slice(-600); hc.runAt = to; save();
    if (fixed.length && !added.length) { save(); bump(); render(); toast(`삼성 헬스 기록을 다시 맞췄어요 · ${fixed.map(x => `${x.sport} ${trimNum(x.km)}km${x.kcal ? ` ${x.kcal}kcal` : ''}`).slice(0, 3).join(', ')}`); }
    // a run that just ended: Samsung keeps writing its distance and calories for a while — look again in 10 and 30 minutes
    if (added.some(x => x.end && Date.now() - x.end < 30 * 60000)) for (const m of [10, 30]) setTimeout(() => { if (hcOn() && !document.hidden) hcSyncRuns(false); }, m * 60000);
    if (added.length) { bump(); render(); toast(`운동 ${added.length}개를 달력에 넣었어요 · ${added.map(x => `${x.sport}${x.km ? ` ${trimNum(x.km)}km` : ` ${x.mins}분`}`).slice(0, 3).join(', ')}`); }
    else if (manual && !fixed.length) toast('새로 들어온 워치 운동이 없어요');
    return added.length;
  } finally { state.hcBusy = false; }
}
/* steps per day: Health Connect's own daily total (it merges phone + watch and drops duplicates by the source
   priority set in Health Connect), which is the number Samsung Health and the watch face show.
   Days are cut at local midnight: the buckets start where the range starts. Raw samples are the fallback. */
/* Samsung can write the same walk more than once for one device (minute records and a longer summary
   covering them). Per device, keep the finest records first and drop any later record that overlaps one
   already kept; overlaps under 5 seconds are ignored (back-to-back records). */
const hcDev = x => x.deviceType ? `${x.sourceId || ''}|${x.deviceType}` : `${x.sourceId || ''}|${x.sourceName || ''}`; // one key per physical device
function hcDedupe(S) {
  const dev = hcDev, by = {};
  for (const x of S) { const a = Date.parse(x.startDate), b = Math.max(a + 1000, Date.parse(x.endDate) || a); (by[dev(x)] || (by[dev(x)] = [])).push({ x, a, b }); }
  const out = [], dropped = { n: 0, v: 0 };
  for (const L of Object.values(by)) {
    L.sort((p, q) => (p.b - p.a) - (q.b - q.a) || p.a - q.a);
    const kept = [];
    for (const r of L) { if (kept.some(k => Math.min(k.b, r.b) - Math.max(k.a, r.a) > 5000)) { dropped.n++; dropped.v += +r.x.value || 0; continue; } kept.push(r); out.push(r.x); }
  }
  hcDedupe.last = dropped;
  return out;
}
async function hcSyncSteps(from, to) {
  const ok = (DB.settings.hc && DB.settings.hc.ok) || []; if (!ok.includes('steps')) return;
  const start = fromKey(toKey(new Date(from))).getTime(), by = {};
  // Samsung Health writes the phone's count and the watch's count as separate records under the same app, so
  // Health Connect's own total adds them up (too high). Merge like Samsung does: for each hour, take the device
  // that counted more in that hour, not both. Read day by day so a busy day's 1-minute records all fit.
  let got = false; const failed = new Set(); // a day whose read failed keeps what it had
  for (let k = toKey(new Date(start)); k <= today(); k = addDays(k, 1)) {
    const a = fromKey(k).getTime(), b = Math.min(to, a + 864e5);
    let S; try { const r = await P.Health.readSamples({ dataType: 'steps', startDate: new Date(a).toISOString(), endDate: new Date(b).toISOString(), limit: 20000, ascending: true }); S = (r && r.samples) || []; } catch (e) { S = null; }
    if (!S) { failed.add(k); continue; } got = true;
    const sam = S.filter(x => /shealth|samsung/i.test(`${x.sourceId || ''} ${x.sourceName || ''}`)); if (sam.length) S = sam; // other step apps (Google Fit…) would count the same walk again
    // Samsung Health also writes one record per day covering 00:00–23:59 with its own merged total (phone + watch),
    // the number the watch face and Samsung Health show. When it's there, that is the answer for the day.
    const whole = S.filter(x => Date.parse(x.endDate) - Date.parse(x.startDate) >= 20 * 3600e3);
    S = hcDedupe(S.filter(x => !whole.includes(x)));
    const hr = {}; // hour -> device -> steps
    for (const x of S) {
      const t0 = Date.parse(x.startDate), t1 = Math.max(t0 + 1000, Date.parse(x.endDate) || t0), n = +x.value || 0, dev = hcDev(x);
      // a record that crosses an hour mark is split by time
      // clipped to this day: a record crossing midnight counts its part on each day, not all of it on both
      for (let h = Math.floor(t0 / 3600e3); h * 3600e3 < t1; h++) { const lo = Math.max(t0, h * 3600e3, a), hi = Math.min(t1, (h + 1) * 3600e3, b); if (hi <= lo) continue; const o = hr[h] || (hr[h] = {}); o[dev] = (o[dev] || 0) + n * (hi - lo) / (t1 - t0); }
    }
    by[k] = whole.length ? Math.max(...whole.map(x => +x.value || 0)) : Object.values(hr).reduce((sum, o) => sum + Math.max(...Object.values(o)), 0);
    // walked minutes that day: minutes with 40+ steps, from records short enough to say which minute
    const per = {};
    for (const x of S) {
      const t0 = Date.parse(x.startDate), t1 = Math.max(t0 + 60000, Date.parse(x.endDate) || t0), n = +x.value || 0, dev = hcDev(x);
      const m0 = Math.floor(t0 / 60000), m1 = Math.max(m0 + 1, Math.ceil(t1 / 60000)); if (m1 - m0 > 10) continue;
      for (let m = m0; m < m1; m++) { const o = per[m] || (per[m] = {}); o[dev] = (o[dev] || 0) + n / (m1 - m0); }
    }
    const am = Object.values(per).filter(o => Math.max(...Object.values(o)) >= 40).length;
    if (am > 0) day(k).amin = am; else if (DB.days[k]) delete DB.days[k].amin;
    // distance that day, merged the same way as steps (phone and watch both log it)
    if (ok.includes('distance')) try {
      const r = await P.Health.readSamples({ dataType: 'distance', startDate: new Date(a).toISOString(), endDate: new Date(b).toISOString(), limit: 20000, ascending: true }); let D = (r && r.samples) || [];
      const ds = D.filter(x => /shealth|samsung/i.test(`${x.sourceId || ''} ${x.sourceName || ''}`)); if (ds.length) D = ds;
      const dWhole = D.filter(x => Date.parse(x.endDate) - Date.parse(x.startDate) >= 20 * 3600e3); D = hcDedupe(D.filter(x => !dWhole.includes(x)));
      const dh = {};
      for (const x of D) { const t0 = Date.parse(x.startDate), t1 = Math.max(t0 + 1000, Date.parse(x.endDate) || t0), n = +x.value || 0, dev = hcDev(x);
        for (let h = Math.floor(t0 / 3600e3); h * 3600e3 < t1; h++) { const lo = Math.max(t0, h * 3600e3, a), hi = Math.min(t1, (h + 1) * 3600e3, b); if (hi <= lo) continue; const o = dh[h] || (dh[h] = {}); o[dev] = (o[dev] || 0) + n * (hi - lo) / (t1 - t0); } }
      const m = dWhole.length ? Math.max(...dWhole.map(x => +x.value || 0)) : Object.values(dh).reduce((sum, o) => sum + Math.max(...Object.values(o)), 0); // metres
      if (m >= 50) day(k).dkm = Math.round(m / 10) / 100; else if (DB.days[k]) delete DB.days[k].dkm;
    } catch (e) {}
  }
  if (!got) try { // couldn't read the records: Health Connect's total is the next best
    const r = await P.Health.queryAggregated({ dataType: 'steps', startDate: new Date(start).toISOString(), endDate: new Date(to).toISOString(), bucket: 'day', aggregation: 'sum' });
    for (const x of (r && r.samples) || []) { const k = toKey(new Date(Date.parse(x.startDate) + 3600e3)); by[k] = (by[k] || 0) + (+((x.values || {}).sum ?? x.value) || 0); }
  } catch (e) { return; }
  // when nothing could be read, Health Connect's total (phone + watch added up, too high) only fills days with no count yet
  for (let k = toKey(new Date(start)); k <= today(); k = addDays(k, 1)) { if (failed.has(k) && (got || dayRO(k).steps)) continue; const n = Math.round(by[k] || 0); if (n > 0) day(k).steps = n; else if (DB.days[k] && DB.days[k].steps && got) delete DB.days[k].steps; }
  // active calories per day, as Samsung Health counts them (walking included): the number its 활동 칼로리 shows
  if (ok.includes('calories')) try {
    const r = await P.Health.queryAggregated({ dataType: 'calories', startDate: new Date(start).toISOString(), endDate: new Date(to).toISOString(), bucket: 'day', aggregation: 'sum' });
    for (const x of (r && r.samples) || []) { const k = toKey(new Date(Date.parse(x.startDate) + 3600e3)), v = Math.round(+((x.values || {}).sum ?? x.value) || 0); if (v > 0) day(k).akcal = v; }
  } catch (e) {}
  if (ok.includes('calories')) for (let k = toKey(new Date(start)); k <= today(); k = addDays(k, 1)) try {
    const a = fromKey(k).getTime(), r = await P.Health.readSamples({ dataType: 'calories', startDate: new Date(a).toISOString(), endDate: new Date(Math.min(to, a + 864e5)).toISOString(), limit: 5000 });
    const W = ((r && r.samples) || []).filter(x => Date.parse(x.endDate) - Date.parse(x.startDate) >= 20 * 3600e3 && /shealth|samsung/i.test(`${x.sourceId || ''} ${x.sourceName || ''}`));
    if (W.length) day(k).akcal = Math.round(Math.max(...W.map(x => +x.value || 0)));
  } catch (e) {}
  state.stepsAt = Date.now();
}
function stepsMaybe() { if (P.Health && hcOn() && !state.hcBusy && Date.now() - (state.stepsAt || 0) > 30000) { state.stepsAt = Date.now(); hcSyncSteps(Date.now() - 2 * 864e5, Date.now()).then(() => { save(); if (state.tab === 'records') render(); }).catch(() => {}); } }
if (P.Health) {
  setTimeout(() => { if (hcOn()) hcSyncRuns(false); }, 4000);
  document.addEventListener('visibilitychange', () => { if (document.hidden || !hcOn()) return; const fresh = (dayRO(today()).sets || []).some(x => x.hid && x.end && Date.now() - x.end < 60 * 60000); if (Date.now() - ((DB.settings.hc || {}).runAt || 0) > (fresh ? 2 : 10) * 60000) hcSyncRuns(false); else stepsMaybe(); });
}
/* ---------- the 오운완 watch app: workout mode mirrored on the wrist ----------
   phone → watch: current exercise, set, weight/reps, rest end (Data Layer). watch → phone: 완료 / +15초 / 휴식 끝. */
let wearLast = '', wearSentAt = 0;
function wearState() {
  const F = state.fx, open = !!(state.sheet && state.sheet.kind === 'focus' && F);
  // the set table (자세히 기록) drives the notification too: its first open row is the next set
  const S = state.sheet;
  if (!open && S && S.kind === 'set' && isLive(state.date) && S.rows && S.rows.length) {
    const e = S.e || eqOrRecord(S.eq) || {}, done = (dayRO(state.date).sets || []).filter(s => s.eq === S.eq).length, row = S.rows[0];
    return { active: true, finished: false, id: S.eq, name: e.name || '', set: done, target: done + S.rows.length, w: +row.w || 0, r: +row.r || 10, u: S.u,
      step: (DB.eqStep || {})[S.eq + S.u] || (S.u === 'lb' ? 5 : /덤벨/.test(e.name || '') ? 2 : 2.5), rest: restFor(S.eq), noRestAfter: false, ss: '',
      start: Date.now(), kcal: 0, restEnd: DB.timer.endAt > Date.now() ? DB.timer.endAt : 0, restCleared: !(DB.timer.endAt > Date.now()),
      nextLine: S.rows[1] ? `${done + 2}/${done + S.rows.length}세트 ${trimNum(+S.rows[1].w || 0)}${S.u} × ${S.rows[1].r}` : '' };
  }
  // nothing open but a rest is running: keep the card (rest left, +15 / 휴식 끝, 세트 완료 repeats the last set)
  if (!open && isLive(state.date) && DB.timer.endAt > Date.now()) {
    const ls = (dayRO(state.date).sets || []).filter(x => !isCardioSet(x)).pop();
    if (ls) {
      const n = dayRO(state.date).sets.filter(x => x.eq === ls.eq).length, u = ls.u || 'kg';
      return { active: true, finished: false, id: ls.eq, name: ls.name || '', set: n, target: n + 1, w: +ls.w || 0, r: +ls.r || 10, u, step: u === 'lb' ? 5 : 2.5, rest: 0, noRestAfter: false, ss: '', start: Date.now(), kcal: 0, restEnd: DB.timer.endAt, restCleared: false, nextLine: '', loose: true };
    }
  }
  if (!open) return { active: false };
  const L = fxList(), id = L[F.i]; if (!id) return { active: false };
  const e = eqById(id) || eqOrRecord(id) || {}, u = unitFor(id), done = (dayRO(state.date).sets || []).filter(s => s.eq === id).length, tgt = fxTarget(id).n;
  const allDone = L.every(x => (dayRO(state.date).sets || []).filter(s => s.eq === x).length >= fxTarget(x).n);
  const g = ssPair(state.date, id), nxId = g && g[0] === id ? g[1] : L[F.i + (done + 1 >= tgt ? 1 : 0)];
  const ne = nxId && (eqById(nxId) || eqOrRecord(nxId));
  return {
    active: true, finished: allDone, id, name: e.name || '', set: done, target: tgt, w: +F.w || 0, r: +F.r || 10, u,
    step: (DB.eqStep || {})[id + u] || (u === 'lb' ? 5 : /덤벨/.test(e.name || '') ? 2 : 2.5),
    rest: restFor(id), noRestAfter: !!(g && g[0] === id), ss: g ? (eqById(g.find(x => x !== id)) || {}).name || '' : '',
    start: Math.min(...[(dayRO(state.date).hr || [])[0], [((dayRO(state.date).sets || [])[0] || {}).t]].filter(x => x && x[0]).map(x => x[0]).concat([Date.now()])), kcal: (hs => hs ? hs.kcal : 0)(hrStats(state.date)),
    restEnd: DB.timer.endAt > Date.now() ? DB.timer.endAt : 0, restCleared: !(DB.timer.endAt > Date.now()), nextLine: nxId === id ? `${done + 2}/${tgt}세트` : ne ? ne.name : ''
  };
}
function wearPush() {
  if (!P.WearBridge) return;
  const st = wearState(), pb = state.prBanner; if (st.active && pb && Date.now() - pb.at < 60000) st.pr = `${pb.text}${pb.was ? ` (전 최고 ${pb.was})` : ''}`; // the watch buzzes once for a new best
  const s = JSON.stringify(st);
  // resend unchanged state every few seconds too: a notification posted before permission was granted (or swiped away) comes back
  if (s === wearLast && Date.now() - wearSentAt < 5000) return; wearLast = s; wearSentAt = Date.now();
  P.WearBridge.sendState({ json: s }).catch(() => {});
  // the same state as a phone notification: Galaxy Watch mirrors it with its buttons, so no watch app is needed
  if (DB.settings.wearNotif !== false && P.WearBridge.workoutNotif) P.WearBridge.workoutNotif({ json: s }).catch(() => {});
}
function wearAction(json) {
  let a; try { a = typeof json === 'string' ? JSON.parse(json) : json; } catch (e) { return; }
  if (!a || !a.a) return;
  if (a.a === 'hr') { const d = day(typeof liveDay === 'function' ? liveDay() : today()); /* after midnight the session's heart rate stays on the session's day */ d.hr = d.hr || []; const seen = new Set(d.hr.map(x => x[0])); for (const x of a.s || []) if (Array.isArray(x) && !seen.has(x[0]) && x[1] > 30 && x[1] < 230) d.hr.push([+x[0], +x[1]]); save(); wearPush(); return; }
  if (a.id === 'test') { toast('시험 알림이라 기록하지 않았어요 — 운동 모드에서 뜨는 알림으로 해 보세요'); return; }
  if (a.ts && Date.now() - a.ts > 30 * 60e3) { toast('오래전에 누른 워치 버튼이라 기록하지 않았어요'); return; }
  state.liveTap = true; state.tapTs = a.ts && Date.now() - a.ts > 5000 ? a.ts : null; try { wearAct(a); } finally { state.liveTap = false; state.tapTs = null; }
}
function wearAct(a) {
  const S = state.sheet;
  if (S && S.kind === 'set' && S.rows && S.rows.length && (!a.id || a.id === S.eq)) {
    if (a.a === 'done') { if (a.w != null) S.rows[0].w = +a.w; if (a.r != null) S.rows[0].r = +a.r; state.lastSetAt = 0; ACT['row-check']({ dataset: { i: '0', zok: '1', fut: '1' } }); }
    else if (a.a === 'wAdj') { S.rows[0].w = Math.max(0, r1((+S.rows[0].w || 0) + (+a.d || 0))); S.rows[0].touched = true; refreshSetSheet(); }
    else if (a.a === 'rest15') ACT['timer-add']({ dataset: { d: '15' } });
    else if (a.a === 'restMore') timerStart(15);
    else if (a.a === 'restStop') timerStop();
    wearPush(); return;
  }
  // no workout screen open: 세트 완료 logs the same set again on that exercise, rest buttons just work the timer
  if (!(state.sheet && state.sheet.kind === 'focus')) {
    const e = a.id && eqOrRecord(a.id);
    if (a.a === 'done' && e) { state.date = liveDay(); state.lastSetAt = 0; addStrengthSet(e, +a.w || 0, unitFor(e.id), +a.r || 10, null); render(); }
    else if (a.a === 'rest15') ACT['timer-add']({ dataset: { d: '15' } });
    else if (a.a === 'restMore') timerStart(15);
    else if (a.a === 'restStop') timerStop();
    wearPush(); return;
  }
  if (!(state.sheet && state.sheet.kind === 'focus')) { state.date = today(); openFocus(); }
  const F = state.fx; if (!F) return;
  if (a.a === 'done') {
    const L = fxList(), i = a.id ? L.indexOf(a.id) : F.i;
    const ex = a.id && i < 0 && eqOrRecord(a.id);
    if (ex) { state.lastSetAt = 0; addStrengthSet(ex, +a.w || 0, unitFor(ex.id), +a.r || 10, null); fxRender(); wearPush(); return; } // a tap from an older card: log it on its own exercise
    if (i >= 0) F.i = i;
    if (a.w != null) F.w = +a.w; if (a.r != null) F.r = +a.r;
    state.lastSetAt = 0; ACT['fx-done'](null, { zeroOk: 1 });
  } else if (a.a === 'rest15') ACT['timer-add']({ dataset: { d: '15' } });
  else if (a.a === 'restMore') timerStart(15);
  else if (a.a === 'restStop') timerStop();
  else if (a.a === 'wAdj') { F.w = Math.max(0, r1((+F.w || 0) + (+a.d || 0))); fxRender(); }
  wearPush();
}
if (P.WearBridge) {
  try { P.WearBridge.addListener('watchAction', d => wearAction(d && d.json)); } catch (e) {}
  try { P.WearBridge.addListener('mediaButton', () => { if (state.tc && ACT['tc-pause']) { state.tcEar = 1; ACT['tc-pause'](); state.tcEar = 0; haptic(60); tcBeep(state.tc.paused ? 330 : 660, 160, 0.3); } }); } catch (e) {}
  const pull = () => P.WearBridge.pullActions().then(r => { let q = []; try { q = JSON.parse(r.actions || '[]'); } catch (e) {} q.forEach(wearAction); }).catch(() => {});
  setTimeout(pull, 1200);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
  setInterval(wearPush, 1500); // cheap: only sends when something changed
}
/* ---------- in-app update (Android app): newest release on GitHub vs the installed build ---------- */
const REL_API = 'https://api.github.com/repos/jeonghyeonhan045-eng/gggoattttt/releases/latest';
async function checkUpdate(manual) {
  if (!P.WearBridge || !P.WearBridge.selfUpdate) return;
  try {
    const v0 = await P.WearBridge.appVersion();
    if (v0 && /vending/.test(v0.installer || '')) { if (manual) toast('플레이스토어에서 설치한 앱은 스토어에서 업데이트돼요'); return; }
    const [v, r] = [v0, await fetch(REL_API, { cache: 'no-store' }).then(x => x.json())];
    const n = +String(r.tag_name || '').replace(/\D/g, ''), a = (r.assets || []).find(x => x.name === 'ounwan.apk');
    if (n > (+v.code || 0) && a) { state.upd = { n, name: String(r.name || '').replace(/^오운완\s*/, '').replace(/\s*\(.*$/, ''), url: a.browser_download_url }; render(); if (manual) toast('새 버전이 있어요 — 오늘 화면 위에서 업데이트'); }
    else { if (state.upd) { state.upd = null; render(); } if (manual) toast(`최신 버전이에요 (${v.name || ''})`); }
  } catch (e) { if (manual) toast('업데이트를 확인하지 못했어요 — 인터넷 연결을 봐 주세요'); }
}
if (P.WearBridge) {
  setTimeout(() => checkUpdate(false), 3000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - (state.updAt || 0) > 60e3) { state.updAt = Date.now(); checkUpdate(false); } });
  try { P.WearBridge.addListener('updProgress', d => { state.updBusy = `받는 중 ${d.pct}%`; const b = document.querySelector('[data-act="app-update"]'); if (b) b.textContent = state.updBusy; }); } catch (e) {}
}
/* raw Health Connect data for the last 7 days, to see what the watch actually sends before building imports on it */
/* what Health Connect actually hands us, in plain words: so "0 steps" can be told apart as
   no permission / Samsung not writing to Health Connect / something on our side */
async function hcDiag() {
  const el = document.getElementById('hc-diag'); if (!el) return;
  if (!hcOn()) { el.innerHTML = '건강 데이터가 연결돼 있지 않아요. 위의 연결하기를 먼저 눌러 주세요.'; return; }
  el.innerHTML = '확인하는 중…';
  state.stepsAt = 0; try { await hcSyncSteps(Date.now() - 2 * 864e5, Date.now()); save(); } catch (e) {}
  const L = [], now = Date.now(), mid = fromKey(today()).getTime(), iso = t => new Date(t).toISOString();
  try { const a = await P.Health.checkAuthorization({ read: ['steps', 'workouts', 'heartRate'] }); const yes = (a && a.readAuthorized) || [];
    L.push(`권한: 걸음 ${yes.includes('steps') ? '허용' : '<b>없음</b>'} · 운동 ${yes.includes('workouts') ? '허용' : '<b>없음</b>'} · 심박 ${yes.includes('heartRate') ? '허용' : '<b>없음</b>'}`);
    if (DB.settings.hc) { const ok = new Set(DB.settings.hc.ok || []); ['steps', 'workouts', 'heartRate'].forEach(t => yes.includes(t) ? ok.add(t) : ok.delete(t)); DB.settings.hc.ok = [...ok]; save(); }
  } catch (e) { L.push(`권한 확인 실패: ${esc(String(e && e.message || e))}`); }
  try { const r = await P.Health.queryAggregated({ dataType: 'steps', startDate: iso(mid), endDate: iso(now), bucket: 'day', aggregation: 'sum' }); const v = ((r && r.samples) || []).reduce((x, y) => x + (+((y.values || {}).sum ?? y.value) || 0), 0); L.push(`오늘 걸음: Health Connect 합계 ${fmtInt(Math.round(v))} · 오운완 <b>${fmtInt(dayRO(today()).steps || 0)}</b>`); }
  catch (e) { L.push(`오늘 걸음 합계: 실패 (${esc(String(e && e.message || e))})`); }
  try { const r = await P.Health.readSamples({ dataType: 'steps', startDate: iso(mid), endDate: iso(now), limit: 20000, ascending: true }); const S = (r && r.samples) || [], by = {};
    for (const x of S) { const k = `${x.sourceName || x.sourceId || '?'}${x.deviceType ? '/' + x.deviceType : ''}`; by[k] = (by[k] || 0) + (+x.value || 0); }
    const lens = S.map(x => (Date.parse(x.endDate) - Date.parse(x.startDate)) / 60000).sort((p, q) => p - q), last = S.length ? S.reduce((p, q) => Date.parse(q.endDate) > Date.parse(p.endDate) ? q : p) : null;
    L.push(`오늘 걸음 기록: ${S.length}개 · 출처별 합 ${Object.entries(by).map(([k, n]) => `${esc(k)} ${fmtInt(Math.round(n))}`).join(', ') || '없음'}`);
    { const sam = S.filter(x => /shealth|samsung/i.test(`${x.sourceId || ''} ${x.sourceName || ''}`)), D = hcDedupe(sam.length ? sam : S), d2 = {}; for (const x of D) { const k = `${x.sourceName || x.sourceId || '?'}${x.deviceType ? '/' + x.deviceType : ''}`; d2[k] = (d2[k] || 0) + (+x.value || 0); }
      L.push(`겹친 기록 뺀 뒤: ${Object.entries(d2).map(([k, n]) => `${esc(k)} ${fmtInt(Math.round(n))}`).join(', ') || '없음'} (겹쳐서 뺀 기록 ${hcDedupe.last.n}개, ${fmtInt(Math.round(hcDedupe.last.v))}걸음)`); }
    { const W = S.filter(x => Date.parse(x.endDate) - Date.parse(x.startDate) >= 20 * 3600e3); L.push(W.length ? `삼성 하루 합계 기록: ${fmtInt(Math.max(...W.map(x => +x.value || 0)))}걸음 (이 숫자를 씀)` : '삼성 하루 합계 기록: 없음 (시간대별로 계산)'); }
    if (S.length) L.push(`기록 하나 길이: 보통 ${Math.round(lens[lens.length >> 1] * 10) / 10}분 · 마지막 기록 끝: ${esc(new Date(Date.parse(last.endDate)).toLocaleTimeString('ko-KR'))}`);
    const d = dayRO(today()); L.push(`오운완에 저장된 오늘: 걸음 ${fmtInt(d.steps || 0)} · 활동 칼로리 ${fmtInt(d.akcal || 0)} · 걸은 시간 ${d.amin || 0}분 · 마지막으로 가져온 시각 ${state.stepsAt ? esc(new Date(state.stepsAt).toLocaleTimeString('ko-KR')) : '없음'}`);
  } catch (e) { L.push(`오늘 걸음 기록 읽기 실패: ${esc(String(e && e.message || e))}`); }
  try { const r = await P.Health.readSamples({ dataType: 'steps', startDate: iso(now - 7 * 864e5), endDate: iso(now), limit: 20000, ascending: true }); const S = (r && r.samples) || [], by = {};
    for (const x of S) { const k = x.sourceName || x.sourceId || '알 수 없음'; by[k] = (by[k] || 0) + 1; }
    L.push(`최근 7일 걸음 기록: ${S.length}개${S.length ? ` — ${Object.entries(by).map(([k, n]) => `${esc(k)} ${n}개`).join(', ')}` : ''}`);
    if (S.length) L.push(`마지막 기록: ${esc(new Date(Math.max(...S.map(x => Date.parse(x.endDate || x.startDate) || 0))).toLocaleString('ko-KR'))}`);
  } catch (e) { L.push(`걸음 기록 읽기 실패: ${esc(String(e && e.message || e))}`); }
  try { const r = await P.Health.readSamples({ dataType: 'calories', startDate: iso(mid), endDate: iso(now), limit: 5000 }); const C = (r && r.samples) || [], W = C.filter(x => Date.parse(x.endDate) - Date.parse(x.startDate) >= 20 * 3600e3);
    L.push(`오늘 활동 칼로리 기록: ${C.length}개 · 삼성 하루 합계 ${W.length ? fmtInt(Math.round(Math.max(...W.map(x => +x.value || 0)))) + 'kcal (이 숫자를 씀)' : '없음'}`); } catch (e) { L.push('칼로리 읽기 실패'); }
  try { const r = await P.Health.readSamples({ dataType: 'heartRate', startDate: iso(now - 864e5), endDate: iso(now), limit: 5000 }); const H = (r && r.samples) || []; L.push(`최근 24시간 심박 기록: ${H.length}개${H.length ? ` (${esc([...new Set(H.map(x => x.sourceName || x.sourceId))].slice(0, 2).join(', '))})` : ''}`); } catch (e) { L.push('심박 읽기 실패'); }
  try {
    const w = await P.Health.queryWorkouts({ startDate: iso(now - 30 * 864e5), endDate: iso(now), limit: 200, ascending: false }); const W = (w && w.workouts) || [];
    L.push(`최근 30일 운동 기록: ${W.length}개`);
    const seen = new Set((DB.settings.hc || {}).seen || []), mine = new Set(allSets().map(x => x.hid).filter(Boolean));
    // each session and what 오운완 does with it, newest first
    for (const x of W.slice().sort((p, q) => Date.parse(q.startDate) - Date.parse(p.startDate)).slice(0, 10)) {
      const a = Date.parse(x.startDate), b = Date.parse(x.endDate), mins = Math.round((x.duration > 0 ? x.duration : (b - a) / 1000) / 60), sp = HC_SPORT[x.workoutType], hid = x.platformId || `${x.workoutType}@${a}`;
      const why = mine.has(hid) ? '<b style="color:var(--good)">달력에 있음</b>' : !sp ? '안 가져오는 종류' : seen.has(hid) ? '지웠거나 직접 적은 기록과 겹침' : (x.workoutType === 'walking' && mins < 10) || mins < 3 ? '너무 짧음' : x.workoutType === 'walking' ? '폰만 들고 걸은 걷기는 뺌 (워치로 쟀다면 불러오기를 눌러 보세요)' : '<b>아직 안 들어옴 — 불러오기를 눌러 보세요</b>';
      const d = new Date(a);
      L.push(`· ${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} ${esc(sp ? sp[1] : x.workoutType)} ${mins}분${x.totalDistance > 0 ? ` ${trimNum(Math.round(x.totalDistance / 10) / 100)}km` : ''} <span class="muted">(${esc(x.sourceName || '?')})</span> → ${why}`);
    }
  }
  catch (e) { L.push(`운동 기록 읽기 실패: ${esc(String(e && e.message || e))}`); }
  el.innerHTML = L.map(x => `<div>${x}</div>`).join('') + '<div class="muted" style="margin-top:6px">어느 항목이 0개면 삼성 헬스가 그걸 Health Connect에 안 넘기는 거예요: 삼성 헬스 → ⋮ → 설정 → Health Connect에서 걸음 수·운동·심박수를 켜 주세요.</div>';
}
async function hcExport() {
  if (!hcOn()) { toast('먼저 연결하기로 건강 데이터를 연결해 주세요'); return; }
  toast('최근 7일 건강 데이터를 모으는 중…');
  const to = Date.now(), from = to - 7 * 864e5, out = { app: 'ounwan-health', at: new Date().toISOString(), granted: (DB.settings.hc || {}).ok || [], data: {} };
  for (const t of HC_READ) { try { const r = await P.Health.readSamples({ dataType: t, startDate: new Date(from).toISOString(), endDate: new Date(to).toISOString(), limit: 3000, ascending: true }); out.data[t] = (r && r.samples) || []; } catch (e) { out.data[t] = { error: String(e && e.message || e) }; } }
  try { const w = await P.Health.queryWorkouts({ startDate: new Date(from).toISOString(), endDate: new Date(to).toISOString(), limit: 200, ascending: true }); out.sessions = (w && (w.workouts || w.samples)) || w; } catch (e) { out.sessions = { error: String(e && e.message || e) }; }
  const text = JSON.stringify(out, null, 1), name = `ounwan-health-${today()}.json`;
  try {
    if (P.Filesystem && P.Share) { const r = await P.Filesystem.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' }); await P.Share.share({ title: '오운완 건강 데이터', text: name, url: r.uri, dialogTitle: 'Claude에 보내거나 저장하기' }); }
    else saveBlob(text, 'application/json', name);
  } catch (e) { if (!/cancel/i.test(String(e && e.message))) toast('내보내지 못했어요'); }
}
function wearStatusFill() {
  const el = document.getElementById('wear-status'); if (!el) return;
  if (!P.WearBridge) { el.textContent = ''; return; }
  P.WearBridge.status().then(r => { const x = document.getElementById('wear-status'); if (x) x.innerHTML = r.nodes ? `워치 연결됨 · ${esc(r.name || '갤럭시 워치')}` : '워치가 연결돼 있지 않아요. 블루투스와 갤럭시 웨어러블 연결을 확인해 주세요.'; }).catch(() => {});
}
function watchSettingsHtml() {
  const on = hcOn(), ok = (DB.settings.hc && DB.settings.hc.ok) || [];
  const L = { heartRate: '심박', calories: '칼로리', sleep: '수면', restingHeartRate: '안정 심박', steps: '걸음', weight: '체중', workouts: '운동 기록', distance: '거리', bodyFat: '체지방', heartRateVariability: '심박 변이', vo2Max: '최대 산소' };
  if (!isNative) return `<div class="small muted">갤럭시 워치 연결은 안드로이드 앱에서만 돼요. 웹에서는 폰이 워치 데이터에 접근할 수 없어요.</div>
    <a class="btn primary block" style="margin-top:8px" href="https://github.com/jeonghyeonhan045-eng/gggoattttt/releases/latest" target="_blank" rel="noopener">안드로이드 앱 받기 (APK)</a>
    <div class="small muted" style="margin-top:6px">깃허브 페이지가 열리면 아래 Assets에서 <b>ounwan.apk</b>를 누르세요. 하얀 화면만 나오면 오른쪽 위 ⋮ → <b>Chrome에서 열기</b>로 열면 받아져요. 다 받으면 알림을 눌러 설치하고, "출처를 알 수 없는 앱"은 허용하면 돼요.</div>`;
  const nOn = DB.settings.wearNotif !== false;
  return `<div class="row between" style="gap:8px"><div><b class="small">워치 알림으로 기록</b><div class="small muted">운동 모드를 켜면 알림이 떠요. 워치에서 알림의 <b>세트 완료</b>를 누르면 기록되고, 휴식이 끝나면 워치가 진동해요. 워치에 설치할 건 없어요.</div></div><button class="btn sm ${nOn ? 'primary' : ''}" style="flex:0 0 auto;white-space:nowrap" data-act="wear-notif">${nOn ? '켜짐' : '꺼짐'}</button></div>
    <div class="small muted" style="margin:4px 0 10px">워치에 안 뜨면: 갤럭시 웨어러블 앱 → 워치 설정 → 알림 → 오운완 켜기. 폰 화면이 켜져 있으면 워치엔 안 뜰 수 있어요.</div>
    <div class="grid2" style="margin-bottom:10px"><button class="btn sm" data-act="wear-test">알림 시험 보내기</button><button class="btn sm" data-act="upd-check">앱 업데이트 확인</button></div>
    <div class="small" id="wear-status">워치 앱 확인 중…</div>${on ? `<div class="small" style="margin-top:6px">건강 데이터 연결됨 · ${ok.map(x => L[x] || x).join(', ')}</div>` : '<div class="small muted">워치 → 삼성 헬스 → Health Connect → 오운완 순서로 들어와요. 읽기만 해요.</div>'}
    <div class="grid2" style="margin-top:8px"><button class="btn ${on ? '' : 'primary'}" data-act="hc-connect">${on ? '권한 다시 받기' : '연결하기'}</button><button class="btn" data-act="hc-settings">Health Connect 설정</button></div>
    ${on ? '<button class="btn sm block" style="margin-top:8px" data-act="hc-diag">걸음·운동이 안 들어올 때: 연결 상태 확인</button><div id="hc-diag" class="small" style="margin-top:6px;line-height:1.6"></div><button class="btn sm block" style="margin-top:8px" data-act="hc-runs">삼성 헬스 운동 지금 불러오기</button><div class="small muted" style="margin-top:4px">삼성 헬스로 기록한 러닝·자전거·등산(워치든 폰이든)과 워치로 잰 걷기가 달력에 자동으로 들어가요 (앱을 열 때). 안 들어오면 삼성 헬스 → 설정 → Health Connect에서 운동 동기화를 켜 주세요.</div><button class="btn sm block" style="margin-top:8px" data-act="hc-export">건강 데이터 내보내기 (최근 7일, 확인용)</button><button class="linkbtn small" style="margin-top:6px" data-act="hc-off">연결 끊기</button>' : ''}`;
}


async function scheduleRestNotif(sec) {
  if (!isNative || !P.LocalNotifications || !DB.settings.notify) return;
  if (P.WearBridge && P.WearBridge.workoutNotif && DB.settings.wearNotif !== false) return; // the app's own notification buzzes phone and watch at rest end, with buttons // the workout notification already buzzes phone and watch
  try {
    if (!notifPermAsked) { notifPermAsked = true; await P.LocalNotifications.requestPermissions(); }
    await P.LocalNotifications.cancel({ notifications: [{ id: 101 }] });
    await P.LocalNotifications.schedule({ notifications: [{ id: 101, title: '휴식 끝', body: '다음 세트를 시작하세요', schedule: { at: new Date(Date.now() + sec * 1000), allowWhileIdle: true } }] });
  } catch (e) { /* notifications are optional */ }
}
async function cancelRestNotif() {
  if (!isNative || !P.LocalNotifications) return;
  try { await P.LocalNotifications.cancel({ notifications: [{ id: 101 }] }); } catch (e) {}
}
function haptic(ms) {
  try { if (isNative && P.Haptics) P.Haptics.vibrate({ duration: ms || 300 }); else if (navigator.vibrate) navigator.vibrate(ms || 300); } catch (e) {}
}

/* =====================================================================
   5. rest timer (wall-clock based: survives tab switches and app backgrounding)
   ===================================================================== */
let timerIv = null, audioCtx = null;
function ensureAudio() {
  try { if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume(); } catch (e) {}
}
function beep() {
  try {
    ensureAudio(); if (!audioCtx) return;
    [0, .22, .44].forEach(t => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.connect(g); g.connect(audioCtx.destination); o.frequency.value = 880; g.gain.value = .18;
      o.start(audioCtx.currentTime + t); o.stop(audioCtx.currentTime + t + .14);
    });
  } catch (e) {}
}
function timerRemain() {
  const t = DB.timer;
  if (t.paused != null) return t.paused;
  if (!t.endAt) return null;
  return Math.max(0, (t.endAt - Date.now()) / 1000);
}
function timerStart(sec) {
  ensureAudio();
  DB.timer = { endAt: Date.now() + sec * 1000, dur: sec, paused: null };
  save(); scheduleRestNotif(sec); timerLoop();
}
function timerToggle() {
  const t = DB.timer;
  if (t.paused != null) { t.endAt = Date.now() + t.paused * 1000; scheduleRestNotif(t.paused); t.paused = null; }
  else if (t.endAt) { t.paused = timerRemain(); t.endAt = null; cancelRestNotif(); }
  save(); timerLoop();
}
function timerStop() { DB.timer.endAt = null; DB.timer.paused = null; save(); cancelRestNotif(); timerLoop(); }
function timerAdd(d) {
  const t = DB.timer;
  if (t.paused != null) t.paused = Math.max(0, t.paused + d);
  else if (t.endAt) { t.endAt = Math.max(Date.now() + 1000, t.endAt + d * 1000); t.dur = Math.max(t.dur, d > 0 ? t.dur + d : t.dur); scheduleRestNotif(timerRemain()); }
  save(); renderTimer();
}
/* minutes since the first set of today's session, shown while you are training.
   Hidden when the sets look like they were logged afterwards, or the session was finished. */
function elapsedTxt(k) {
  if (!isLive(k)) return '';
  const d = dayRO(k), ts = (d.sets || []).map(s => s.t).filter(Boolean).sort((a, b) => a - b);
  if (!ts.length || d.fin) return '';
  const now = Date.now(), first = ts[0], last = ts[ts.length - 1];
  const loggedLive = ts.length < 2 || last - first >= (ts.length - 1) * 20000; // batch entry = seconds apart
  if (!loggedLive || now - last > 45 * 60000 || now - first > 4 * 3600000) return '';
  const m = Math.max(1, Math.round((now - first) / 60000));
  return ` · <b>${m}분째</b>`;
}
setInterval(() => { const el = document.getElementById('wk-elapsed'); if (el && state.tab === 'workout') el.innerHTML = elapsedTxt(state.date); }, 30000);
function timerLoop() {
  clearInterval(timerIv);
  if (DB.timer.endAt) {
    timerIv = setInterval(() => {
      if (DB.timer.endAt && Date.now() >= DB.timer.endAt) { DB.timer.endAt = null; save(); clearInterval(timerIv); timerDone(); }
      renderTimer();
    }, 250);
  }
  renderTimer();
}
function timerDone() {
  beep(); haptic(500);
  const bar = $('#timerbar');
  bar.classList.remove('hidden'); bar.classList.add('done');
  $('#tb-time').textContent = '0:00'; $('#tb-lbl').textContent = '휴식 끝!'; $('#tb-prog').style.width = '100%';
  $('#tb-toggle').textContent = '다시';
  toast('휴식 끝 — 다음 세트!');
  setTimeout(() => { bar.classList.remove('done'); if (!DB.timer.endAt && DB.timer.paused == null) renderTimer(); }, 6000);
}
function renderTimer() {
  const bar = $('#timerbar');
  const r = timerRemain();
  const active = r != null;
  const fr = $('#fx-rest-t'); if (fr) { if (r == null) fxRender(); else fr.textContent = fmtSec(Math.ceil(r)); }
  const tr = $('#tc-rest-t'); if (tr) { if (r == null) restRender(); else { tr.textContent = fmtSec(Math.ceil(r)); const tp = $('#tc-rest-p'); if (tp) tp.style.width = `${Math.min(100, (1 - r / (DB.timer.dur || 1)) * 100)}%`; } } else if (r != null && $('#rest-box') && !$('#rest-box').innerHTML) restRender();
  const st = $('#sheet-timer');
  if (st) {
    const show = active && state.sheet && (state.sheet.kind === 'set' || state.sheet.kind === 'cardio');
    st.classList.toggle('hidden', !show);
    if (show) { $('#st-time').textContent = fmtSec(Math.ceil(r)); st.classList.toggle('low', r <= 10); }
  }
  if (!active && state.sheet && state.sheet.kind === 'set' && !document.querySelector('#sheet-body [data-act="timer-start"]') && dayRO(state.date).sets.some(x => x.eq === state.sheet.eq) && isLive(state.date) && !document.activeElement.matches('#sheet-body input')) refreshSetSheet();
  if (!active) {
    if (!bar.classList.contains('done')) { bar.classList.add('hidden'); document.body.classList.remove('has-timer'); }
    return;
  }
  bar.classList.remove('hidden', 'done'); document.body.classList.add('has-timer');
  $('#tb-time').textContent = fmtSec(Math.ceil(r));
  const paused = DB.timer.paused != null;
  $('#tb-lbl').textContent = paused ? '일시정지' : '휴식 중';
  $('#tb-toggle').textContent = paused ? '계속' : '멈춤';
  const dur = DB.timer.dur || 1;
  $('#tb-prog').style.width = `${Math.min(100, (1 - r / dur) * 100)}%`;
}
