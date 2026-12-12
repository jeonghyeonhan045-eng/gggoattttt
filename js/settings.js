/* 오운완 — settings sheet. Part of the app split into classic scripts that share one global scope; load order is fixed in index.html. */
'use strict';
/* =====================================================================
   13. settings
   ===================================================================== */
function openSettings(focus) {
  const S = DB.settings, G = S.goals;
  state.sheet = { kind: 'settings' };
  openSheet('설정', '오운완', `
    <button class="btn block" style="margin-bottom:10px" data-act="tut-open">처음 사용법 다시 보기 (2분)</button>
    <div class="setlist">
      <div class="item"><div class="main"><div class="t">기본 무게 단위</div><div class="d">새 기구의 기본값. 기구별로 마지막 단위를 따로 기억해요.</div></div>
        <div class="unitseg"><button class="${S.unit === 'kg' ? 'on' : ''}" data-act="st-unit" data-u="kg">kg</button><button class="${S.unit === 'lb' ? 'on' : ''}" data-act="st-unit" data-u="lb">lb</button></div></div>
      <div class="item"><div class="main"><div class="t">세트 후 휴식 타이머 자동 시작</div></div>
        <label class="switch"><input type="checkbox" ${S.autoRest ? 'checked' : ''} data-on="st-autorest"><span></span></label></div>
      ${isNative ? `<div class="item"><div class="main"><div class="t">휴식 끝 알림</div><div class="d">화면이 꺼져 있어도 알림으로 알려줘요.</div></div>
        <label class="switch"><input type="checkbox" ${S.notify ? 'checked' : ''} data-on="st-notify"><span></span></label></div>` : ''}
      <div class="item"><div class="main"><div class="t">테마</div></div>
        <div class="seg" style="width:180px">${[['auto', '자동'], ['dark', '다크'], ['light', '라이트']].map(([v, l]) => `<button class="${S.theme === v ? 'on' : ''}" data-act="st-theme" data-v="${v}">${l}</button>`).join('')}</div></div>
    </div>
    ${SHOW_DIET ? `<div class="sec-h" id="goals-h"><h2 style="font-size: 15px">식단 목표</h2></div>
    <div class="field"><label>체중 (kg) — 단백질 g/kg 계산용 · 비우면 인바디 최근값 사용</label><input type="number" inputmode="decimal" id="st-bw" value="${S.bw || ''}" placeholder="${latestBodyweight() || '예: 72'}"></div>
    <div class="grid2">
      <div class="field"><label>칼로리 (kcal)</label><input type="number" id="st-k" value="${G.kcal}"></div>
      <div class="field"><label>단백질 (g)</label><input type="number" id="st-p" value="${G.p}"></div>
      <div class="field"><label>탄수화물 (g)</label><input type="number" id="st-c" value="${G.c}"></div>
      <div class="field"><label>지방 (g)</label><input type="number" id="st-f" value="${G.f}"></div>
    </div>
    <div class="field"><label>목표 — 누르면 식단 목표가 자동 계산돼요</label><div class="chips goalchips">${GOAL_ORDER.map(v => `<button class="chip ${goalKey() === v && GOALS[S.mode] ? 'on' : ''}" data-act="st-auto" data-v="${v}">${GOALS[v].l}</button>`).join('')}</div>
      <div class="note">체중 기준 대략적인 시작값이에요. 칼로리는 체중×30(유지)에 목표별 배수(살 빼기 80% · 체형 바꾸기 95% · 천천히 증량 107% · 빠르게 증량 115%), 단백질은 살 빼기·체형 바꾸기 1.8g/kg, 바프 컷팅 2.0g/kg, 나머지 1.6g/kg, 지방 0.9g/kg, 나머지는 탄수화물. 2–3주 체중 변화를 보고 조정하세요.</div></div>
    <button class="btn primary block" style="margin-top:12px" data-act="st-save-goals">목표 저장</button>` : ''}

    <div class="sec-h"><h2 style="font-size: 15px">내 헬스장</h2><span class="aside">${(DB.settings.gym || []).length}개 체크</span></div>
    <button class="btn block" data-act="gym-open">헬스장 머신 등록·수정</button>
    <div class="sec-h"><h2 style="font-size: 15px">기능 설명</h2><span class="aside">누르면 펼쳐져요</span></div>
    ${guideHtml()}
    <div class="sec-h"><h2 style="font-size: 15px">갤럭시 워치 · 삼성 헬스</h2></div>
    <section class="card">${watchSettingsHtml()}</section>
    <div class="sec-h"><h2 style="font-size: 15px">데이터</h2></div>
    <div class="grid2"><button class="btn" data-act="export">백업 내보내기</button><button class="btn" data-act="import">백업 가져오기</button></div>${lsGet('ironlog_v2_before_import') ? `<button class="linkbtn small" style="margin-top:6px" data-act="import-undo">가져오기 전으로 되돌리기 (${shortDate(new Date(+lsGet('ironlog_v2_before_import_at') || Date.now()).toISOString().slice(0, 10))} 가져오기)</button>` : ''}
    <div class="note">기록은 이 기기에만 저장돼요. 폰을 바꾸거나 앱을 지우기 전에 백업 파일을 꼭 저장하세요. 인바디 사진도 백업에 포함돼요.</div>
    <button class="btn block danger ghost" style="margin-top:14px" data-act="reset">모든 데이터 초기화</button>
    <details class="more" style="margin-top:14px"><summary>추천 근거 (연구 ${REFS.length}편)</summary>
      <ol class="reflist" style="padding-left:18px;margin:6px 0 0">${REFS.map(r => `<li>${esc(r.text)} <a href="${esc(r.url)}" target="_blank" rel="noopener">링크</a><span class="use">→ ${esc(r.use)}</span></li>`).join('')}</ol>
      <div class="note">연구의 평균적인 결과를 규칙으로 옮긴 참고용이에요. 개인차가 크고, 통증·부상은 전문가와 상담하세요.</div></details>

    <div class="note" style="text-align:center;margin-top:14px">오운완 7.18.3 · ${isNative ? 'Android 앱' : '웹'}</div>`, state.sheet);
  wearStatusFill();
  if (focus === 'goals') setTimeout(() => { const g = $('#goals-h'); if (g) g.scrollIntoView({ block: 'start' }); }, 260);
}

const markBackup = () => { DB.settings.lastBackup = today(); save(); };
async function exportData() {
  let eye = {}; try { eye = await eyeAll(); } catch (e) {}
  const data = JSON.stringify({ app: 'ironlog', exported: new Date().toISOString(), db: DB, photos: PHOTOS, eye });
  const name = `ounwan-backup-${today()}.json`;
  if (isNative && P.Filesystem && P.Share) {
    try {
      const r = await P.Filesystem.writeFile({ path: name, data, directory: 'CACHE', encoding: 'utf8' });
      await P.Share.share({ title: '오운완 백업', text: name, url: r.uri, dialogTitle: '백업 파일 저장/보내기' });
      markBackup(); return;
    } catch (e) { if (String(e && e.message || e).includes('cancel')) return; }
  }
  // no giant text box: inbody photos make the backup several MB, and putting that in a textarea froze phones
  const lite = JSON.stringify({ app: 'ironlog', exported: new Date().toISOString(), db: DB, photos: {} });
  const mb = n => n > 1e6 ? `${(n / 1e6).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1e3))}KB`;
  state.bkData = data; state.bkLite = lite; state.bkName = name;
  openSheet('백업 내보내기', '백업 파일', `<div class="small muted">파일로 저장해서 보관하거나 카톡 '나에게 보내기'로 보내두세요. 나중에 '백업 가져오기'에서 그 파일을 고르면 복원돼요.</div>
    <button class="btn primary block" style="margin-top:12px" data-act="bk-file">파일로 저장 · 전체 (${mb(data.length)})</button>
    ${Object.keys(PHOTOS || {}).length ? `<button class="btn block" style="margin-top:8px" data-act="bk-file" data-lite="1">사진 빼고 저장 (${mb(lite.length)})</button><div class="small muted" style="margin-top:4px">인바디 사진이 용량 대부분이에요. 기록만 필요하면 사진 빼고 저장하세요.</div>` : ''}
    <button class="btn block" style="margin-top:8px" data-act="bk-copy">코드로 복사 (사진 빼고)</button>
    <button class="btn block" style="margin-top:8px" data-act="bk-csv">엑셀로 내보내기 (세트 전체 .csv)</button><div class="small muted" style="margin-top:4px">엑셀·구글 시트에서 열려요. 되돌려 넣을 땐 위의 백업 파일을 쓰세요.</div>`, { kind: 'backup' });
}
function importData(file) {
  const rd = new FileReader();
  rd.onload = () => importText(rd.result);
  rd.readAsText(file);
}
function importText(text) {
  let j, db;
  try { j = JSON.parse(text); db = j.db || j; if (!db || !db.days || typeof db.days !== 'object') throw new Error('형식'); }
  catch (e) { toast('백업 내용을 읽을 수 없어요'); return; }
  const bad = ['customEq', 'inbody'].find(k => db[k] != null && !Array.isArray(db[k])) || (db.settings != null && typeof db.settings !== 'object' ? 'settings' : '');
  if (bad) { toast(`백업 파일이 손상됐어요 (${bad}) — 다른 파일로 해 주세요`); return; }
  askConfirm('현재 기록을 백업 내용으로 바꿀까요? 지금 기록은 앱 안에 한 벌 남겨둬요.', '바꾸기', async () => {
    try {
      const keepUndo = lsGet('ironlog_v2_before_import') && Date.now() - (+lsGet('ironlog_v2_before_import_at') || 0) < 7 * 864e5; // importing twice keeps the original undo point
      if (!keepUndo && !lsSet('ironlog_v2_before_import', JSON.stringify(DB))) { toast('지금 기록을 따로 남길 공간이 없어요 — 먼저 백업을 내보내세요'); return; }
      if (!keepUndo) lsSet('ironlog_v2_before_import_at', String(Date.now())); // one level of undo: 설정 → 가져오기 전으로 되돌리기 (kept 7 days)
      const def = DEFAULTS(), defSettings = def.settings;
      DB = Object.assign(def, db); DB.settings = Object.assign(defSettings, db.settings || {});
      DB.settings.goals = Object.assign(DEFAULTS().settings.goals, (db.settings || {}).goals || {});
      DB.timer = { endAt: null, dur: DB.settings.rest, paused: null };
      if (j.photos && Object.keys(j.photos).length) { PHOTOS = j.photos; savePhotos(); } // a photo-less backup ('사진 빼고') keeps the photos already here
      let eyeFail = 0;
      if (j.eye) await Promise.all(Object.entries(j.eye).map(([id, u]) => eyePut(id, u).catch(() => { eyeFail++; })));
      save(); applyTheme(); closeSheet(); render();
      toast(eyeFail ? `백업을 불러왔어요 · 눈바디 사진 ${eyeFail}장은 못 넣었어요` : '백업을 불러왔어요');
    } catch (e) { toast('백업을 적용하지 못했어요'); }
  });
}
