/* 오운완 — startup. Part of the app split into classic scripts that share one global scope; load order is fixed in index.html. */
'use strict';
/* =====================================================================
   15. init
   ===================================================================== */
/* one-time: re-classify custom machines with the expanded name rules (e.g. "바이킹 프레스" used to land on 레그 프레스) */
function reclassifyCustom() {
  if (DB.settings.reclass >= 1) return;
  let n = 0;
  for (const e of DB.customEq) {
    const t = inferType(`${e.brand || ''} ${e.name}`, e.m), m2 = t && TYPE_INFO[t] && TYPE_INFO[t].m;
    if (!t || (t === e.type && (!m2 || m2 === e.m))) continue;
    const t2 = m2 ? inferType(`${e.brand || ''} ${e.name}`, m2) || t : t;
    e.type = t2; if (m2) e.m = m2; n++;
    for (const k in DB.days) for (const st of DB.days[k].sets || []) if (st.eq === e.id) { st.type = t2; if (m2) st.m = m2; }
  }
  DB.settings.reclass = 1; save();
  if (n) setTimeout(() => toast(`직접 추가한 기구 ${n}개의 부위를 이름에 맞게 다시 분류했어요`), 1200);
}

load();
state.date = liveDay();
try { const at = +lsGet('ironlog_v2_before_import_at'); if (at && Date.now() - at > 7 * 864e5) { localStorage.removeItem('ironlog_v2_before_import'); localStorage.removeItem('ironlog_v2_before_import_at'); } } catch (e) {}
photosReady = photosBoot();
protectStorage();
if (LOAD_BROKEN) setTimeout(() => openSheet('저장된 기록을 못 읽었어요', '복구', `<div class="small">기록 파일이 손상돼서 열 수 없었어요. 원본은 지우지 않고 따로 보관해 뒀어요.</div><div class="small muted" style="margin-top:8px">백업 파일이 있으면 설정 → 백업 가져오기로 되돌리세요. 없으면 원본을 파일로 받아 두세요(개발자에게 보내면 살릴 수 있어요).</div><button class="btn primary block" style="margin-top:12px" data-act="import">백업 가져오기</button><button class="btn block" style="margin-top:8px" data-act="broken-save">손상된 원본 파일로 받기</button>`, { kind: 'broken' }), 500);
reclassifyCustom();
if (DB.timer.endAt && Date.now() - DB.timer.endAt > 60 * 1000) { DB.timer.endAt = null; save(); } // a rest that ended over a minute ago doesn't beep on opening
applyTheme();
state._lastToday = today();
render();
timerLoop();
hintsMigrate(); declineMigrate();
if (DB.settings.tutV !== 2) setTimeout(() => openTutorial(0), 400);
else if (DB.settings.newSeen !== NOTES[0].v) setTimeout(() => {
  if (state.sheet) return;
  // everything since the last version they saw: the big changes as large cards first, the small print folded
  const seenAt = NOTES.findIndex(n => n.v === DB.settings.newSeen), unseen = NOTES.slice(0, seenAt < 0 ? 3 : seenAt);
  const ok = x => isNative || !/^(워치|앱|자동 백업|삼성)/.test(x), bigs = unseen.filter(n => n.big).slice(0, 3);
  openSheet('새로 생긴 것', `오운완 ${NOTES[0].v}`, `${bigs.map(n => `<div class="newbig"><div class="nb-t">${esc(n.big.t)}</div><div class="nb-d">${esc(n.big.d)}</div>${n.big.where ? `<div class="nb-w">어디서: ${esc(n.big.where)}</div>` : ''}</div>`).join('')}
    <details class="newmore" ${bigs.length ? '' : 'open'}><summary>자세한 변경 ${unseen.reduce((t, n) => t + n.items.filter(ok).length, 0)}개</summary>${unseen.map(n => `<div class="small muted" style="margin-top:8px">${esc(n.v)}</div><ul class="tut-ol">${n.items.filter(ok).map(x => `<li>${esc(x)}</li>`).join('')}</ul>`).join('')}</details>
    <button class="btn primary block" style="margin-top:14px;padding:13px" data-act="new-ok">확인</button>`, { kind: 'new' });
  DB.settings.newSeen = NOTES[0].v; save();
}, 600);
if (isNative) setTimeout(() => autoBackup(false), 15000); // weekly copy to Documents/오운완
if (isNative && P.App) {
  try {
    P.App.addListener('backButton', () => {
      if (state.sheet) closeSheet();
      else if (state.tab !== 'workout') { state.tab = 'workout'; render(); }
      else P.App.exitApp();
    });
  } catch (e) {}
}
if (!isNative && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  const bootAt = Date.now(); let reloaded = false;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // a new version just installed: refresh once if the app was only just opened and nothing is in progress
    if (!hadController || reloaded) return;
    if (Date.now() - bootAt < 15000 && !state.sheet) { reloaded = true; location.reload(); }
    else toast('새 버전이 준비됐어요 · 다음에 열 때 적용돼요');
  });
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}
if (isNative && P.SplashScreen) { try { P.SplashScreen.hide(); } catch (e) {} }
