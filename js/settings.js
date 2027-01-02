/* 오운완 — settings sheet. Part of the app split into classic scripts that share one global scope; load order is fixed in index.html. */
'use strict';
/* =====================================================================
   13. settings
   ===================================================================== */
/* invite links for friends: iPhone gets the web app (home-screen install), Galaxy the APK (direct download of the latest release) */
const APP_WEB = 'https://ounwan-log.vercel.app', APP_APK = 'https://github.com/jeonghyeonhan045-eng/gggoattttt/releases/latest/download/ounwan.apk';
const INVITE = {
  ios: `오운완 — 헬스 기록 앱 (아이폰용)\n${APP_WEB}\n\n설치 방법\n1. 링크를 사파리로 열기 (카톡에서 열렸으면 오른쪽 아래 ⋯ → 다른 브라우저로 열기 → Safari)\n2. 아래 가운데 공유 버튼(네모에 위 화살표) → "홈 화면에 추가"\n3. 홈 화면의 오운완 아이콘으로 열면 앱처럼 써져요\n\n기록은 폰 안에만 저장돼요. 사파리 방문 기록을 지우면 기록도 지워질 수 있으니, 가끔 설정 → 백업을 해두세요.`,
  galaxy: `오운완 — 헬스 기록 앱 (갤럭시용)\n${APP_APK}\n\n설치 방법\n1. 링크를 누르면 ounwan.apk가 받아져요 (카톡에서 안 받아지면 오른쪽 위 ⋮ → 다른 브라우저로 열기 → Chrome)\n2. 다 받으면 알림을 누르거나 내 파일 → 다운로드에서 ounwan.apk 누르기\n3. "출처를 알 수 없는 앱" 창이 뜨면 설정 → 이 출처 허용 → 뒤로 가서 설치\n\n갤럭시 워치·삼성 헬스 연동은 이 앱에서만 돼요. 설치 없이 먼저 써보려면: ${APP_WEB}`,
};
function openSettings(focus) {
  const S = DB.settings, G = S.goals;
  state.sheet = { kind: 'settings' };
  openSheet('설정', '오운완', `
    <button class="btn block" style="margin-bottom:10px" data-act="tut-open">처음 사용법 다시 보기 (2분)</button>
    <div class="sec-h"><h2 style="font-size: 15px">친구한테 오운완 보내기</h2><span class="aside">설치 방법까지 같이 가요</span></div>
    <div class="grid2" style="margin-bottom:6px"><button class="btn sm" data-act="invite" data-k="ios">아이폰용 링크</button><button class="btn sm" data-act="invite" data-k="galaxy">갤럭시용 링크</button></div>
    <div class="small muted" style="margin-bottom:12px">아이폰은 웹앱(홈 화면에 추가), 갤럭시는 앱(APK)이에요. 누르면 카톡 등으로 보낼 수 있어요.</div>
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

    <div class="grid2" style="margin:10px 0 4px"><button class="btn sm" data-act="gym-send"${(DB.customEq || []).length ? '' : ' disabled'}>내 기구 ${(DB.customEq || []).length}개 보내기</button><button class="btn sm" data-act="code-open" data-k="G">기구 코드로 받기</button></div>
    <div class="small muted" style="margin-bottom:10px">같은 헬스장 친구는 받기만 하면 기구 등록을 안 해도 돼요.</div>
    <div class="sec-h"><h2 style="font-size: 15px">내 헬스장</h2><span class="aside">${(DB.settings.gym || []).length}개 체크</span></div>
    <button class="btn block" data-act="gym-open">헬스장 머신 등록·수정</button>
    <div class="sec-h"><h2 style="font-size: 15px">기능 설명</h2><span class="aside">누르면 펼쳐져요</span></div>
    ${guideHtml()}
    <div class="sec-h"><h2 style="font-size: 15px">갤럭시 워치 · 삼성 헬스</h2></div>
    <section class="card">${watchSettingsHtml()}</section>
    <div class="sec-h"><h2 style="font-size: 15px">데이터</h2></div>
    <div class="grid2"><button class="btn" data-act="export">백업 내보내기</button><button class="btn" data-act="import">백업 가져오기</button></div>${lsGet('ironlog_v2_before_import') ? `<button class="linkbtn small" style="margin-top:6px" data-act="import-undo">가져오기 전으로 되돌리기 (${shortDate(new Date(+lsGet('ironlog_v2_before_import_at') || Date.now()).toISOString().slice(0, 10))} 가져오기)</button>` : ''}
    ${isNative ? (() => { const A = DB.settings.autoBk || {}; return `<div class="infobox" style="margin-top:10px"><div class="k">자동 백업 · 일주일에 한 번</div>${A.at ? `마지막 ${new Date(A.at).getMonth() + 1}/${new Date(A.at).getDate()} · ${esc(A.name || '')}` : '아직 없어요'}${A.err && (!A.at || A.errAt > A.at) ? `<div class="small" style="color:var(--bad)">마지막 시도 실패 — 백업 내보내기로 직접 저장해 주세요</div>` : ''}<div class="small muted">내 파일 → Documents → 오운완 폴더에 최근 4개를 남겨요. 앱을 지워도 남아요. 복원: 백업 가져오기에서 그 파일 선택.</div><button class="btn sm" style="margin-top:8px" data-act="auto-bk">지금 저장</button></div>`; })() : ''}
    <div class="note">기록은 이 기기에만 저장돼요. 폰을 바꾸거나 앱을 지우기 전에 백업 파일을 꼭 저장하세요. 인바디 사진도 백업에 포함돼요.</div>
    <button class="btn block danger ghost" style="margin-top:14px" data-act="reset">모든 데이터 초기화</button>
    <details class="more" style="margin-top:14px"><summary>추천 근거 (연구 ${REFS.length}편)</summary>
      <ol class="reflist" style="padding-left:18px;margin:6px 0 0">${REFS.map(r => `<li>${esc(r.text)} <a href="${esc(r.url)}" target="_blank" rel="noopener">링크</a><span class="use">→ ${esc(r.use)}</span></li>`).join('')}</ol>
      <div class="note">연구의 평균적인 결과를 규칙으로 옮긴 참고용이에요. 개인차가 크고, 통증·부상은 전문가와 상담하세요.</div></details>

    <div class="note" style="text-align:center;margin-top:14px">오운완 7.36.0 · ${isNative ? 'Android 앱' : '웹'}<br>페이스메이커 녹음 목소리: ElevenLabs (elevenlabs.io)</div>`, state.sheet);
  wearStatusFill();
  if (focus === 'goals') setTimeout(() => { const g = $('#goals-h'); if (g) g.scrollIntoView({ block: 'start' }); }, 260);
}

/* shown once after an update (newest first). Add an entry when a release changes something people will notice. */
const NOTES = [
  { v: '7.36.0', big: { t: '다음 루틴을 알아서 추천해요', d: '루틴을 일정 기간 꾸준히 하고 목표 횟수를 넘기면(예: 입문 4주·인클라인 푸시업 12회·스쿼트 15회) "다음 단계로 갈 때예요"가 떠요. 헬스장 초급은 6개월, 또는 3개월에 무게가 정체되면 추천해요.', where: '운동 탭 · 진행 중인 루틴 카드' }, items: [
    '"맨몸 기능성 기초 3일"이 생겼어요. 기어가기·한 발 균형·터키시 겟업처럼 잘 움직이는 몸을 만드는 루틴이에요. 근력 루틴 주 2일 + 기능성 1일로 섞어도 돼요.',
    '새 기능성 동작: 베어 크롤, 인치웜, 월드 그레이티스트 스트레치, 맨몸 터키시 겟업, 싱글레그 RDL, 한 발 서기, 스케이터 점프, 스쿼트 투 리치.',
    '루틴 상세 화면에 다음 단계로 가는 기준(기간·횟수·목표 동작)과 지금 얼마나 왔는지가 보여요.',
  ] },
  { v: '7.35.0', big: { t: '맨몸 운동 루틴이 늘었어요', d: '집에서 기구 없이 하는 초급 주 3일 루틴 3개(완전 입문 · 상체·하체·전신 · 20분)를 더했어요. 루틴 추천에서 "집·맨몸"을 고르면 맨몸 루틴만 추천해요.', where: '운동 탭 → 루틴 → 추천' }, items: [
    '초급 맨몸 루틴에서 인버티드 로우(식탁·철봉 필요)를 빼고, 바닥에서 하는 등 운동(엎드려 랫 풀다운·리버스 스노엔젤)으로 바꿨어요.',
    '새 맨몸 동작: 벽 푸시업, 의자 스쿼트, 스텝업, 사이드 런지, 두 발 카프 레이즈, 버드독, 플랭크 숄더 탭 등. 쉬워지면 다음 단계 동작을 알려줘요.',
    '운동 장소를 안 골라도 최근 기록이 대부분 맨몸이면 맨몸 루틴을 추천해요.',
  ] },
  { v: '7.34.0', items: [
    '설정 맨 위에 "친구한테 오운완 보내기"가 생겼어요. 아이폰용(웹앱·홈 화면에 추가)과 갤럭시용(앱 바로 받기) 링크를 설치 방법과 같이 카톡으로 보낼 수 있어요.',
  ] },
  { v: '7.33.2', items: [
    '등을 한 다음 날 "등·어깨"를 추천하던 문제를 고쳤어요. 이번 바퀴에 이미 한 부위는 추천과 계획에서 빠져요.',
    '디로딩 중에 평소만큼 운동하면(코어 빼고 평소 세트의 80% 이상) 알아서 디로딩을 끝내요. "끝내기"를 안 눌러도 그날부터 분석이 다시 시작돼요.',
    '디로딩이 끝나고 얼마 안 됐는데 "코어 세트 급증 · 디로딩 시작"이 뜨던 문제를 고쳤어요. 디로딩 날 기록과 코어는 급증 계산에서 빼고, 디로딩 후 2주는 디로딩을 권하지 않아요.',
  ] },
  { v: '7.33.1', items: [
    '루틴을 등록해 두고 다른 운동을 하면, 루틴이 같은 날(예: 하체)을 계속 추천하던 문제를 고쳤어요. 최근 운동이 루틴과 다르면 내 순서대로 추천하고, "루틴 이어하기"로 언제든 돌아갈 수 있어요.',
    '루틴을 따르다가 하루를 직접 골라 했으면(예: 하체), 루틴도 그날을 한 걸로 보고 다음 날로 넘어가요.',
  ] },
  { v: '7.33.0', big: { t: '세부 근육 피드백이 더 정확해졌어요', d: '직접 하는 운동이 없는 부위뿐 아니라, 하긴 하는데 너무 적은 부위(예: 옆어깨 주 4세트)도 알려줘요. 디로딩 주간은 분석에서 정체·하락으로 잡지 않아요.', where: '분석 탭 · 이번 주 · 세부 근육' }, items: [
    '디로딩이 끝난 뒤 세트 표와 추천이 디로딩 때 가벼운 기록이 아니라 그 전 평소 기록을 기준으로 나와요.',
    '디로딩 주간엔 세트 표도 평소 절반, 평소 무게, 2–3회 남기기로 채워져요.',
    '디로딩을 안 켰는데 마무리 평가에 "디로딩" 이야기가 나오던 문제를 고쳤어요.',
    '자정을 넘겨 운동하면 운동 모드·휴식 버튼이 사라지던 문제를 고쳤어요. 워치 심박도 운동한 날로 들어가요.',
    '운동 모드에서 완료 버튼을 두 번 눌러도 한 세트만 기록돼요. 마무리하면 휴식 타이머도 멈춰요.',
    '지난 날짜에 "세트 끝"을 누르면 그날 마지막 세트가 그대로 복사돼요. 나중에 채운 날의 운동 시간은 "약"으로 보여줘요.',
    '삼성 헬스 권한을 다시 받아도 지웠던 러닝 기록이 다시 들어오지 않아요. 손으로 먼저 적은 러닝은 두 번 들어가지 않고, 짧게 두 번 뛴 건 둘 다 들어와요.',
    '수면에서 깨어 있던 시간을 빼요. 걸음 수를 못 읽은 날 숫자가 부풀지 않고, 자정을 걸친 기록은 날마다 나눠서 세요.',
    '오늘 체중을 지우면 다시 들어오지 않아요(새로 잰 체중은 들어와요).',
    '"가져오기 전으로 되돌리기"를 하면 인바디 사진이 모두 사라지던 문제를 고쳤어요.',
    '사진 인식 중에 저장하면 기록이 반쪽 두 개로 나뉘던 문제, 사진을 고르면 측정일이 오늘로 바뀌던 문제를 고쳤어요.',
    '체지방률(%)만 넣어도 체지방량을 계산해서 목표 피드백과 또래 비교가 나와요.',
    '직접 추가한 기구 분류를 고쳤어요: 트라이셉 킥백, 인클라인 컬, 업라이트 로우, 페이스 풀, 이너·아웃 타이 등.',
    '기록이 2주 안 된 사람의 주간 세트가 부풀려 나오던 문제를 고쳤어요.',
  ] },
  { v: '7.32.2', items: [
    '안드로이드 앱에서 인바디 결과지·기구 스티커 글자 인식이 아예 시작되지 않던 문제를 고쳤어요. 앱 안에 든 글자 데이터 파일을 못 찾고 있었어요.',
    '사진 한 장을 고르면 인식이 두 번 동시에 돌던 문제를 고쳐서 더 빨라졌어요.',
    '인식 엔진이 1분 안에 안 켜지면 기다리게 두지 않고 바로 알려줘요.',
  ] },
  { v: '7.32.1', items: [
    '인바디 결과지를 앨범에서 올릴 때 "읽는 중" 표시가 사라져 멈춘 것처럼 보이던 문제를 고쳤어요. 이제 몇 초째인지 보여주고, 3분이 넘으면 멈추고 알려줘요.',
    '글자가 깨져 못 읽던 골격근량도 읽어요. 확실하지 않으면 노란 표시가 떠요.',
    '인식 중에 화면이 바뀌어도 채운 숫자나 직접 입력한 숫자가 지워지지 않아요.',
  ] },
  { v: '7.32.0', big: { t: '갤럭시 연동 고침', d: '삼성 헬스 러닝 거리·칼로리가 끝난 직후엔 덜 들어오던 문제, 워치와 폰에 나눠 기록된 러닝 거리가 짧게 나오던 문제, 잠이 두 배로 잡히던 문제, 걸음 수가 사라지던 문제를 고쳤어요.', where: '운동 탭 · 러닝 기록' }, items: [
    '방금 끝난 러닝은 10분·30분 뒤 다시 확인해서 거리와 칼로리를 맞춰요. 맞춰지면 알려줘요.',
    '걸음 수를 읽다 실패한 날, 이미 있던 걸음 수가 지워지던 문제를 고쳤어요.',
    '디로딩 주간엔 마무리 화면이 "다음 목표" 대신 디로딩 전 기록 기준 "복귀 후 목표"를 보여줘요.',
    '무게를 낮춘 날(디로딩·가볍게)은 마무리 화면에서 "낮아짐"이 아니라 "가볍게"로 나와요.',
  ] },
  { v: '7.31.2', big: { t: '디로딩 버튼 위치', d: '디로딩 주간 시작·끝내기를 운동 탭 맨 위로 옮겼어요. 앱이 피로를 감지하면 강조돼서 보여요.', where: '운동 탭 맨 위' }, items: [] },
  { v: '7.31.0', big: { t: '오늘 평가', d: '운동 마무리 화면 맨 위에 그날을 내 기록과 비교한 평가가 나와요: 평소 그 부위 날보다 몇 % 했는지, 한계까지 간 세트, 같은 무게 첫 세트가 지난번보다 늘었는지. 디로딩 주간이면 디로딩답게 했는지도 봐줘요.', where: '운동 마무리 → 결과 보기' }, items: [
    '같은 무게끼리만 비교해서, 가볍게 한 날을 "떨어졌다"고 하지 않아요.',
  ] },
  { v: '7.30.2', big: { t: '숫자 통일', d: '세트 수를 모든 화면에서 같은 방식으로 세요: 본세트만, 주로 쓰는 근육은 1, 돕는 근육은 0.5세트. 기간은 "최근 7일" 또는 "주 평균"으로 숫자 옆에 적었어요.', where: '분석·기록·리포트 전부' }, items: [
    '해부도 순위, 부위별 세트, 월별 세트, 디로딩, 리포트가 같은 계산을 써요. 숫자가 다르면 기간이 다른 거예요(최근 7일 / 2주 평균 / 4주 평균).',
    '세부 부위는 한 세트가 여러 곳에 겹쳐 들어가서, 더하면 큰 근육군 숫자보다 커져요.',
  ] },
  { v: '7.30.1', big: { t: '운동 끝 체크', d: '운동 마무리를 누르면 오늘 컨디션·근육통·관절 불편·운동별 힘듦(가볍게/보통/한계까지)을 고르는 창이 떠요. 안 고르고 넘겨도 돼요. 앱이 "가볍게 한 날"과 "힘이 빠진 날"을 구분하는 데 써요.', where: '운동 탭 → 운동 마무리' }, items: [
    '전부 선택이에요. 건너뛰기나 ✕로 닫을 수 있어요.',
    '"가볍게"로 고른 운동은 무게 하락 비교에서 빠져요. 관절 불편이 일주일에 2번 이상이면 디로딩 판단에 들어가요.',
  ] },
  { v: '7.29.0', big: { t: '세부 근육 피드백', d: '주간 피드백에 "세부 근육" 칸이 생겼어요. 윗가슴·옆어깨·뒤어깨·허벅지 뒤·삼두 장두를 직접 하는 운동이 있는지 보고, 없으면 내가 하던 운동으로 채우는 법을 알려줘요.', where: '분석 → 이번 주' }, items: [
    '하락 판정을 고쳤어요: 같은 무게의 첫 세트 횟수가 2번 연속 2개 이상 줄어야 "내려감"이에요. 가볍게 고른 날은 비교하지 않아요.',
    '디로딩은 기록 하락과 회복 신호(컨디션·잠·근육통)가 같이 있어야 권장해요. 한 부위만 몰렸으면 그 부위만 줄이라고 해요.',
    '세트 계산을 논문(Pelland 2026)에 맞춰 주동 1 · 보조 0.5 · 약한 보조 0으로 바꿨고, 세부 부위는 세트 기준 없이 "직접 하는 운동이 있나"만 봐요(삼두 장두 추가, Maeo 2023).',
    '워밍업은 본세트 전에 한 가벼운 세트만 빼요. 드롭세트·백오프는 세트로 세요.',
  ] },
  { v: '7.28.3', items: [
    '세부 부위 판정을 논문 근거에 맞췄어요: 근거 없던 "짝 비율" 대신, 윗가슴·옆/뒤어깨·허벅지 뒤가 직접 하는 운동 없이 간접으로만 채워지는지를 봐요.',
    '세부 부위를 더 많은 곳에 써요: 주간 카드의 아쉬운 것, 운동 추가 목록의 "OO 채우기" 표시, 루틴 점검의 한 번에 많이 한 부위(약 11세트 기준), Claude에 보내는 주간 요약.',
  ] },
  { v: '7.28.1', items: [
    '리포트의 고칠 점을 세부 부위로 바꿨어요: 기준보다 적은 부위(예: 기립근, 허벅지 뒤), 한쪽으로 쏠린 짝(앞·뒤어깨, 허벅지 앞·뒤 등), 많이 하는데 기록이 정체된 부위만 최대 3개. 고칠 방법엔 내가 하던 운동 이름이 나와요.',
    '어깨·팔은 여러 근육 합계라 "많은 편"으로 판정하지 않아요. 리포트에 세부 부위 적은 순·많은 순도 보여줘요.',
  ] },
  { v: '7.28.0', big: { t: '화면 나눔', d: '긴 탭을 위쪽 버튼으로 나눴어요. 분석 [이번 주 | 부위 | 회복·루틴], 기록 [달력 | 종목], 바디 [인바디 | 눈바디 | 체중·식단].', where: '각 탭 맨 위' }, items: [
    '긴 화면을 나눴어요. 분석: [이번 주 | 부위 | 회복·루틴], 기록: [달력 | 종목], 바디: [인바디 | 눈바디 | 체중·식단].',
    '겹치던 건 한곳으로 모았어요: 부위 세트는 분석 → 부위, 종목별 추이·PR·통계는 기록 → 종목. 부위 막대를 누르면 그 부위 운동 목록으로 가요.',
  ] },
  { v: '7.27.4', items: [
    '기록 탭 위에 [달력 | 부위·운동] 전환이 생겼어요. 부위·운동에서는 월별 부위 세트와 내 운동을 한 화면에서 보고, 부위 막대를 누르면 그 부위 운동 목록으로 바뀌어요.',
  ] },
  { v: '7.27.3', items: [
    '아이폰 홈 화면 아이콘이 새 아이콘으로 받아지도록 고쳤어요. 이미 추가해 둔 아이콘은 아이폰이 바꿔주지 않아서, 백업 후 다시 추가해야 해요.',
  ] },
  { v: '7.27.2', items: [
    '기록 탭에 "내 운동"이 생겼어요: 가슴·등·어깨·팔·하체·코어별로 최근 8주에 많이 한 운동, 마지막 날짜와 무게, 추세를 보여줘요. 누르면 그 기구 전체 기록이 열려요.',
  ] },
  { v: '7.27.1', items: [
    '분석 피드백을 덜 단정적으로 고쳤어요: "기구를 너무 돌려 써요"는 "기록이 여러 기구로 나뉨"으로, "뒤처짐"은 비교 종목이 3개 이상일 때만 "변화 적음"으로 보여줘요.',
    '운동 순서와 한 번에 13세트 넘는 부위는 그 종목이 정체됐을 때만 짚어요. 선피로처럼 일부러 한 순서는 괜찮다고 적었어요.',
  ] },
  { v: '7.27.0', big: { t: '주간 피드백 카드', d: '분석 탭 맨 위에서 이번 주 잘한 것, 아쉬운 것, 할 일 하나만 보여줘요.', where: '분석 → 이번 주' }, items: [
    '분석 탭 맨 위가 주간 피드백 카드로 바뀌었어요: 이번 주 잘한 것, 아쉬운 것, 할 일 하나만 보여줘요. 나머지는 접어뒀어요.',
    '"Claude한테 더 자세히 물어보기"를 누르면 주간 기록이 복사돼요. Claude에 붙여넣으면 더 길게 피드백을 받을 수 있어요.',
  ] },
  { v: '7.26.7', items: [
    '삼성헬스 달리기 거리가 짧게 들어오던 문제 고침: 거리 기록을 직접 더해서 가져오고, 3일 안에 들어온 기록은 거리가 늦게 들어오면 다시 맞춰요.',
  ] },
  { v: '7.26.6', items: [
    '운동 패턴에 "디클라인 프레스"를 따로 만들었어요 (가슴 아래쪽 위주). 디클라인 머신·바벨·덤벨·스미스가 이 패턴으로 묶여요.',
    '디클라인 프레스 추가: 덤벨 · 스미스 머신. 바벨은 "바벨 디클라인 프레스"로 이름을 바꿔 "디클라인 프레스"로 검색돼요.',
  ] },
  { v: '7.26.4', items: [
    '유니래터럴(좌우 따로)을 켜면 그립도 한 손 손잡이용으로 바뀌어요 (뉴트럴·오버·언더 등). 쓰는 부위에 옆구리(몸통 버티기)가 더해져요.',
  ] },
  { v: '7.26.3', items: [
    '좌우 따로 기록할 때 왼/오 칸을 넓혔어요.',
    '운동 마무리 공유 고침: "이미지 저장"은 갤러리(사진 › 오운완)에 바로 저장, "인스타 스토리로"는 공유 창이 떠요.',
  ] },
  { v: '7.26.1', items: [
    '페이스메이커는 다시 기본으로 펼쳐져 있어요. 카드의 "접기"로 접을 수 있어요.',
    '그날 첫 운동을 열면 웜업 세트가 맨 위에 하나 들어가 있어요. "웜업 ✕"로 지울 수 있어요.',
    '도구 이름을 알기 쉽게: 슈퍼세트 (같이하기), 유니래터럴 (좌우 따로), 페이스메이커 (숫자 세기).',
  ] },
  { v: '7.26', items: [
    '세트 표가 단순해졌어요: 무게·횟수 표가 위로, 페이스메이커·같이하기·좌우 따로·메모는 표 아래 "도구" 줄로. 쓰고 있거나 켜둔 건 그대로 위에 보여요.',
    '휴식 시간은 세트 표 위에 따로 크게 떠요 (+15초 · 바로 시작).',
    '처음 쓰는 사람용 안내를 3단계로 줄였어요. 기존 사용자에겐 안 떠요.',
  ] },
  { v: '7.25.7', items: [
    '앱 아이콘을 다듬었어요.',
    '누적 등급(브론즈·실버·골드)은 없앴어요.',
    '앱 아이콘을 새로 바꿨어요 — 초록 완료 링 + 덤벨 + 체크.',
    '페이스메이커 목소리를 실제 녹음 목소리로 바꿨어요: Sekou · Frank · Christina · Jessica (각각 한국어/영어). 운동 탭 목소리 카드에서 골라요.',
  ] },
  { v: '7.24', items: [
    '업데이트 버튼을 누르면 그 순간 가장 최신 버전을 받아요 (중간 버전을 거치지 않아요).',
    '이어폰 버튼 한 번 누르면 페이스메이커 일시정지 / 계속 (폰 앱, 숫자 세는 동안만). 음악 앱을 같이 틀어두면 버튼이 음악 쪽으로 갈 수 있어요.',
    '세트 화면 페이스메이커에 "템포 듣기" — 시작 전에 2회만 미리 들어봐요. 목소리는 운동 탭 카드에서 바꿔요.',
    '템포를 0.5초 단위로 맞출 수 있어요. 풀업처럼 올라가는 게 먼저인 운동도 맞게 "가기·멈춤·돌아오기"로 바꿨어요.',
    '좌우 따로: 세트 표 kg/lb 옆 "좌우 따로"를 켜면 왼쪽·오른쪽 횟수를 따로 적어요. 다음 목표는 약한 쪽 기준이에요.',
    '페이스메이커도 좌우 따로면 왼쪽을 다 센 뒤 "오른쪽"으로 넘어가서 다시 세요.',
    '운동 탭 휴식 카드 아래에서 페이스메이커 목소리를 바로 바꾸고 들어볼 수 있어요.',
    '페이스메이커 일시정지 → 횟수 입력칸이 떠요. 숫자 고치고 바로 기록.',
    '세트 끝나면 휴식 시간이 페이스메이커 카드 맨 위에 떠요 (+15초·바로 시작).',
  ] },
  { v: '7.22', items: [
    '세트 표 맨 위 "페이스메이커"(숫자 세기): ▶ 시작 → 3초 준비 후 템포에 맞춰 목표 횟수까지 세어줘요. 목표를 넘기면 계속 세고, 종료를 누르면 그 횟수로 기록돼요.',
    '템포(보통·느리게·빠르게·네거티브·직접)와 목소리(기본 코치·헬창 형님·조교·차분한 코치·보디빌더(영어)·삑 소리만)는 같은 카드에서 바로 바꿔요.',
  ] },
  { v: '7.21', items: [
    '기록 탭: 이번 달 결산 — 최고 갱신·볼륨 최고인 날·제일 꾸준한 부위, "공유 카드"로 인스타 스토리 3장.',
    '새 최고 기록: 3번 넘게 한 기구에서 나오면 세트 표에 배너 + 워치 진동, 마무리 화면에 PR 카드.',
    '운동 고르기: 같은 동작 기구는 "체스트 프레스 계열"로 묶이고, 한 번 쓰고 안 쓰는 기구는 접혀요.',
    '루틴·헬스장 기구를 코드로 친구한테 보내기/받기 (루틴 → 내 루틴, 설정 → 내 헬스장).',
  ] },
  { v: '7.20', items: [
    '자동 백업: 일주일에 한 번 내 파일 → Documents → 오운완 폴더에 저장돼요(최근 4개). 앱을 지워도 남아요.',
    '2주 넘게 안 한 운동은 바로 무게를 올리지 않고, 지난 무게로 다시 확인하자고 해요.',
    '탑세트 1개 + 가벼운 세트 구성도 다음 목표가 나와요(탑세트만 올리고 나머지는 그대로).',
    '세트 표: + 다른 운동 같이하기(슈퍼·자이언트 세트), + 웜업(W) 줄 — 웜업은 세트 수·볼륨에서 빠져요.',
    '삼성 헬스: 걸음·활동 칼로리·러닝이 달력과 오늘 활동에 들어와요. 안 들어오면 설정 → 연결 상태 확인.',
  ] },
];
const markBackup = () => { DB.settings.lastBackup = today(); save(); };
/* a copy of everything, once a week, in the phone's Documents/오운완 folder (Android app). Survives deleting the app;
   bring it back with 백업 가져오기 → 내 파일 → Documents → 오운완. Keeps the newest 4. */
async function autoBackup(force) {
  if (!isNative || !P.Filesystem) return false;
  const A = DB.settings.autoBk || {};
  if (!force && A.at && Date.now() - A.at < 6.5 * 864e5) return false;
  if (!Object.keys(DB.days || {}).length) return false;
  let dir = '오운완', name = '';
  try {
    try { const ps = await P.Filesystem.checkPermissions(); if (ps && ps.publicStorage && ps.publicStorage !== 'granted' && force) await P.Filesystem.requestPermissions(); } catch (e) {} // Android 8–10 only
    let eye = {}; try { eye = await eyeAll(); } catch (e) {}
    const data = JSON.stringify({ app: 'ironlog', exported: new Date().toISOString(), auto: true, db: DB, photos: PHOTOS, eye });
    const hm = (d => `${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}`)(new Date());
    name = `ounwan-auto-${today()}-${hm}.json`; // time in the name: a second run the same day never overwrites the first
    await P.Filesystem.writeFile({ path: `${dir}/${name}`, data, directory: 'DOCUMENTS', encoding: 'utf8', recursive: true });
    // read it back and parse it before trusting it (and before any old copy is deleted)
    const back = await P.Filesystem.readFile({ path: `${dir}/${name}`, directory: 'DOCUMENTS', encoding: 'utf8' });
    const txt = typeof back.data === 'string' ? back.data : ''; if (txt.length !== data.length) throw new Error('backup size mismatch');
    const chk = JSON.parse(txt); if (!chk || !chk.db || !chk.db.days) throw new Error('backup unreadable');
    try { const L = ((await P.Filesystem.readdir({ path: dir, directory: 'DOCUMENTS' })).files || []).map(f => f.name || f).filter(n => /^ounwan-auto-\d{4}-\d{2}-\d{2}(-\d{4,6})?\.json$/.test(n)).sort();
      for (const n of L.slice(0, Math.max(0, L.length - 4))) await P.Filesystem.deleteFile({ path: `${dir}/${n}`, directory: 'DOCUMENTS' }).catch(() => {}); } catch (e) {}
    DB.settings.autoBk = { at: Date.now(), name, mb: Math.round(data.length / 1e5) / 10 }; DB.settings.lastBackup = today(); save();
    if (force) toast(`백업 저장됨 · 내 파일 → Documents → 오운완 · ${name}`);
    return true;
  } catch (e) {
    if (name) await P.Filesystem.deleteFile({ path: `${dir}/${name}`, directory: 'DOCUMENTS' }).catch(() => {}); // don't leave a broken copy behind
    DB.settings.autoBk = Object.assign({}, A, { err: String(e && e.message || e).slice(0, 80), errAt: Date.now() }); save();
    if (force) toast('자동 백업을 못 했어요 — 백업 내보내기로 직접 저장해 주세요');
    return false;
  }
}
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
      if (j.photos && Object.keys(j.photos).length) { PHOTOS = Object.assign({}, PHOTOS, j.photos); savePhotos(); } // merged: photos already here stay, so 되돌리기 still has them // a photo-less backup ('사진 빼고') keeps the photos already here
      let eyeFail = 0;
      // a backup without 눈바디 photos ('사진 빼고' or a code) would leave empty tiles: keep only entries whose photo exists
      if (!j.eye && (DB.eye || []).length) { const have = new Set(); for (const x of DB.eye) { try { if (await eyeGet(x.id)) have.add(x.id); } catch (e) {} } DB.eye = DB.eye.filter(x => have.has(x.id)); }
      if (j.eye) await Promise.all(Object.entries(j.eye).map(([id, u]) => eyePut(id, u).catch(() => { eyeFail++; })));
      save(); applyTheme(); closeSheet(); render();
      toast(eyeFail ? `백업을 불러왔어요 · 눈바디 사진 ${eyeFail}장은 못 넣었어요` : '백업을 불러왔어요');
    } catch (e) { toast('백업을 적용하지 못했어요'); }
  });
}
