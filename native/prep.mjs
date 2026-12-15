// Copies the web app (repo root) into native/www for Capacitor, plus the privacy policy Health Connect asks for.
import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..'), www = join(here, 'www');
rmSync(www, { recursive: true, force: true }); mkdirSync(www, { recursive: true });
for (const f of ['index.html', 'styles.css', 'js', 'data.js', 'anatomy.js', 'capacitor.js', 'manifest.webmanifest', 'icons', 'tess', 'voice']) {
  if (existsSync(join(root, f))) cpSync(join(root, f), join(www, f), { recursive: true });
}
// the Capacitor runtime that matches the native side (the repo's capacitor.js is an older copy for the web build)
const core = join(here, 'node_modules', '@capacitor', 'core', 'dist', 'capacitor.js');
if (existsSync(core)) cpSync(core, join(www, 'capacitor.js'));
writeFileSync(join(www, 'privacypolicy.html'), `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>개인정보 처리</title>
<style>body{font:16px/1.6 system-ui,sans-serif;margin:0;padding:24px;color:#191f28;background:#fff}h1{font-size:22px}</style></head><body>
<h1>오운완 · 건강 데이터</h1>
<p>오운완은 Health Connect에서 심박, 칼로리, 수면, 안정 심박, 걸음 수, 거리, 체중, 체지방, 심박 변이, 최대 산소 섭취량, 운동 기록을 <b>읽기만</b> 해요.</p>
<p>읽은 값은 이 폰 안에서 운동 기록 옆에 보여주고 피로도·칼로리 계산에만 써요. 어떤 서버로도 보내지 않고, 다른 앱이나 사람과 공유하지 않아요.</p>
<p>권한은 언제든 Health Connect 설정에서 끌 수 있고, 앱을 지우면 앱이 저장한 값도 함께 지워져요.</p>
</body></html>`);
console.log('www ready');
