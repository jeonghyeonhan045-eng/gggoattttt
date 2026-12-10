package app.ounwan.log.wear;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.Gravity;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import com.google.android.gms.wearable.DataItem;
import com.google.android.gms.wearable.DataMapItem;
import com.google.android.gms.wearable.Node;
import com.google.android.gms.wearable.Wearable;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 오운완 on the watch: the current exercise from the phone's workout mode, weight and reps to adjust
 * (bezel turns the weight), 완료 logs the set on the phone, then the rest countdown runs here and buzzes at zero.
 */
public class MainActivity extends Activity implements SensorEventListener {
    static final int BLUE = 0xFF3182F6, INK2 = 0xFFB0B8C1, CARD = 0xFF1E2025;

    private final Handler h = new Handler(Looper.getMainLooper());
    private JSONObject st = new JSONObject();
    private double w = 0, step = 2.5;
    private int r = 10;
    private String unit = "kg", editKey = "";
    private long restEnd = 0;
    private boolean buzzed = true;

    private LinearLayout work, rest, idle;
    private TextView tvTop, tvName, tvW, tvR, tvRest, tvNext, tvIdle, tvHr, tvHr2;

    // live heart rate: shown here, sent to the phone every 30 s in a small batch
    static final int RED = 0xFFFF5A66;
    private SensorManager sm;
    private int bpm = 0;
    private long lastSample = 0, lastSend = 0;
    private JSONArray hrBuf = new JSONArray();

    private final BroadcastReceiver rx = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { apply(i.getStringExtra("json")); }
    };
    private final Runnable tick = new Runnable() {
        @Override public void run() { drawRest(); h.postDelayed(this, 250); }
    };

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        int pad = dp(22);
        root.setPadding(pad, dp(26), pad, dp(20));

        // workout screen
        work = col();
        tvTop = text(12, INK2, false);
        tvName = text(16, Color.WHITE, true);
        tvName.setMaxLines(2);
        tvHr = text(13, RED, true);
        work.addView(tvHr);
        work.addView(tvTop);
        work.addView(tvName);
        tvW = text(30, Color.WHITE, true);
        work.addView(stepper(tvW, v -> bumpW(-1), v -> bumpW(1)));
        tvR = text(22, Color.WHITE, true);
        work.addView(stepper(tvR, v -> bumpR(-1), v -> bumpR(1)));
        Button done = pill("완료", BLUE, Color.WHITE);
        done.setOnClickListener(v -> doneSet());
        LinearLayout.LayoutParams dlp = new LinearLayout.LayoutParams(dp(130), dp(44));
        dlp.topMargin = dp(6);
        work.addView(done, dlp);

        // rest screen
        rest = col();
        TextView rl = text(13, INK2, false);
        rl.setText("휴식");
        tvRest = text(46, Color.WHITE, true);
        tvRest.setTypeface(Typeface.create("sans-serif-condensed", Typeface.BOLD));
        tvNext = text(12, INK2, false);
        tvNext.setMaxLines(2);
        tvHr2 = text(13, RED, true);
        rest.addView(tvHr2);
        rest.addView(rl);
        rest.addView(tvRest);
        rest.addView(tvNext);
        LinearLayout rb = new LinearLayout(this);
        rb.setGravity(Gravity.CENTER);
        Button plus = pill("+15초", CARD, Color.WHITE);
        plus.setOnClickListener(v -> { restEnd += 15000; send("{\"a\":\"rest15\"}"); drawRest(); });
        Button skip = pill("건너뛰기", CARD, Color.WHITE);
        skip.setOnClickListener(v -> { restEnd = 0; buzzed = true; send("{\"a\":\"restStop\"}"); show(); });
        LinearLayout.LayoutParams bl = new LinearLayout.LayoutParams(dp(78), dp(40));
        bl.setMargins(dp(3), dp(8), dp(3), 0);
        rb.addView(plus, bl);
        rb.addView(skip, bl);
        rest.addView(rb);

        // nothing running on the phone
        idle = col();
        tvIdle = text(14, INK2, false);
        tvIdle.setText("폰 오운완에서\n운동 모드를 열면\n여기에 나와요");
        idle.addView(tvIdle);

        FrameLayout.LayoutParams fill = new FrameLayout.LayoutParams(-1, -1);
        root.addView(work, fill);
        root.addView(rest, fill);
        root.addView(idle, fill);
        setContentView(root);
        root.setFocusable(true);
        root.setFocusableInTouchMode(true);
        root.requestFocus();

        apply(getSharedPreferences(StateListener.PREFS, MODE_PRIVATE).getString("json", "{}"));
    }

    @Override
    protected void onResume() {
        super.onResume();
        IntentFilter f = new IntentFilter(StateListener.ACTION);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(rx, f, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(rx, f);
        // the newest state straight from the Data Layer, in case a change came while we were closed
        Wearable.getDataClient(this).getDataItems().addOnSuccessListener(buf -> {
            for (DataItem it : buf) {
                if ("/ounwan/state".equals(it.getUri().getPath())) apply(DataMapItem.fromDataItem(it).getDataMap().getString("json", "{}"));
            }
            buf.release();
        });
        h.post(tick);
        startHr();
    }

    @Override
    protected void onPause() {
        super.onPause();
        try { unregisterReceiver(rx); } catch (Exception ignored) {}
        h.removeCallbacks(tick);
        if (sm != null) sm.unregisterListener(this);
        flushHr();
    }

    private String hrPerm() { return Build.VERSION.SDK_INT >= 36 ? "android.permission.health.READ_HEART_RATE" : "android.permission.BODY_SENSORS"; }

    private void startHr() {
        if (checkSelfPermission(hrPerm()) != PackageManager.PERMISSION_GRANTED) { requestPermissions(new String[]{hrPerm()}, 7); return; }
        sm = (SensorManager) getSystemService(SENSOR_SERVICE);
        Sensor s = sm == null ? null : sm.getDefaultSensor(Sensor.TYPE_HEART_RATE);
        if (s != null) sm.registerListener(this, s, SensorManager.SENSOR_DELAY_NORMAL);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        if (code == 7 && res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED) startHr();
    }

    @Override
    public void onSensorChanged(SensorEvent e) {
        if (e.sensor.getType() != Sensor.TYPE_HEART_RATE || e.values.length == 0) return;
        int v = Math.round(e.values[0]);
        if (v < 35 || v > 230) return;
        bpm = v;
        long now = System.currentTimeMillis();
        if (now - lastSample >= 5000) { // one sample per 5 s is plenty
            lastSample = now;
            try { hrBuf.put(new JSONArray().put(now).put(v)); } catch (Exception ignored) {}
        }
        if (now - lastSend >= 30000) flushHr();
        drawHr();
    }

    @Override
    public void onAccuracyChanged(Sensor s, int a) {}

    private void flushHr() {
        if (hrBuf.length() == 0) return;
        lastSend = System.currentTimeMillis();
        try { JSONObject a = new JSONObject(); a.put("a", "hr"); a.put("s", hrBuf); send(a.toString()); } catch (Exception ignored) {}
        hrBuf = new JSONArray();
    }

    private void drawHr() {
        StringBuilder b = new StringBuilder();
        if (bpm > 0) b.append("♥ ").append(bpm);
        long start = st.optLong("start", 0);
        if (start > 0) { long m = (System.currentTimeMillis() - start) / 60000; if (b.length() > 0) b.append("  "); b.append(m).append("분"); }
        int kcal = st.optInt("kcal", 0);
        if (kcal > 0) b.append("  ").append(kcal).append("kcal");
        if (tvHr != null) tvHr.setText(b.toString());
        if (tvHr2 != null) tvHr2.setText(b.toString());
    }

    // bezel / crown turns the weight
    @Override
    public boolean dispatchGenericMotionEvent(MotionEvent ev) {
        if (ev.getAction() == MotionEvent.ACTION_SCROLL && ev.isFromSource(InputDevice.SOURCE_ROTARY_ENCODER) && work.getVisibility() == View.VISIBLE) {
            float d = -ev.getAxisValue(MotionEvent.AXIS_SCROLL);
            bumpW(d > 0 ? 1 : -1);
            return true;
        }
        return super.dispatchGenericMotionEvent(ev);
    }

    private void apply(String json) {
        try { st = new JSONObject(json == null ? "{}" : json); } catch (Exception e) { st = new JSONObject(); }
        String key = st.optString("id") + "#" + st.optInt("set");
        if (!key.equals(editKey)) { // a new set: take the phone's numbers
            editKey = key;
            w = st.optDouble("w", 0);
            r = st.optInt("r", 10);
        }
        unit = st.optString("u", "kg");
        step = st.optDouble("step", unit.equals("lb") ? 5 : 2.5);
        long pe = st.optLong("restEnd", 0);
        if (pe > System.currentTimeMillis()) { restEnd = pe; buzzed = false; }
        else if (pe == 0 && st.optBoolean("restCleared", false)) restEnd = 0;
        show();
    }

    private void show() {
        boolean active = st.optBoolean("active", false);
        boolean resting = restEnd > System.currentTimeMillis();
        idle.setVisibility(active ? View.GONE : View.VISIBLE);
        work.setVisibility(active && !resting ? View.VISIBLE : View.GONE);
        rest.setVisibility(active && resting ? View.VISIBLE : View.GONE);
        if (!active) return;
        if (st.optBoolean("finished", false)) {
            tvTop.setText("오늘 계획 끝");
            tvName.setText("수고했어요");
        } else {
            String ss = st.optString("ss", "");
            tvTop.setText(String.format(Locale.KOREA, "%d/%d세트%s", st.optInt("set") + 1, st.optInt("target"), ss.isEmpty() ? "" : " · 슈퍼세트"));
            tvName.setText(st.optString("name"));
        }
        tvW.setText(w > 0 ? fmt(w) + unit : "맨몸");
        tvR.setText(r + "회");
        String nx = st.optString("nextLine", "");
        tvNext.setText(nx.isEmpty() ? "" : "다음 " + nx);
        drawRest();
    }

    private void drawRest() {
        drawHr();
        long left = restEnd - System.currentTimeMillis();
        if (restEnd > 0 && left <= 0 && !buzzed) {
            buzzed = true;
            restEnd = 0;
            buzz(new long[]{0, 400, 150, 400, 150, 600});
            show();
            return;
        }
        if (left > 0) {
            long s = (left + 999) / 1000;
            tvRest.setText(String.format(Locale.KOREA, "%d:%02d", s / 60, s % 60));
            if (rest.getVisibility() != View.VISIBLE) show();
        }
    }

    private void doneSet() {
        if (st.optBoolean("finished", false)) return;
        try {
            JSONObject a = new JSONObject();
            a.put("a", "done");
            a.put("id", st.optString("id"));
            a.put("w", w);
            a.put("r", r);
            send(a.toString());
        } catch (Exception ignored) {}
        buzz(new long[]{0, 60});
        int rs = st.optInt("rest", 90);
        if (st.optBoolean("noRestAfter", false)) rs = 0; // first half of a superset: straight on
        restEnd = rs > 0 ? System.currentTimeMillis() + rs * 1000L : 0;
        buzzed = rs <= 0;
        editKey = "";
        show();
    }

    private void send(String json) {
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        Wearable.getNodeClient(this).getConnectedNodes().addOnSuccessListener(nodes -> {
            for (Node n : nodes) Wearable.getMessageClient(this).sendMessage(n.getId(), "/ounwan/action", bytes);
        });
    }

    private void bumpW(int d) { w = Math.max(0, Math.round((w + d * step) * 100) / 100.0); tvW.setText(w > 0 ? fmt(w) + unit : "맨몸"); }
    private void bumpR(int d) { r = Math.max(1, r + d); tvR.setText(r + "회"); }

    private void buzz(long[] pattern) {
        Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
        if (v != null) v.vibrate(VibrationEffect.createWaveform(pattern, -1));
    }

    // ---- small view helpers ----
    private LinearLayout col() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER);
        return l;
    }
    private TextView text(int sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setGravity(Gravity.CENTER);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }
    private Button pill(String label, int bg, int fg) {
        Button b = new Button(this);
        b.setText(label);
        b.setTextColor(fg);
        b.setTextSize(14);
        b.setAllCaps(false);
        b.setPadding(0, 0, 0, 0);
        GradientDrawable g = new GradientDrawable();
        g.setColor(bg);
        g.setCornerRadius(dp(22));
        b.setBackground(g);
        return b;
    }
    private LinearLayout stepper(TextView mid, View.OnClickListener minus, View.OnClickListener plus) {
        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.CENTER);
        Button m = pill("−", CARD, Color.WHITE), p = pill("+", CARD, Color.WHITE);
        m.setOnClickListener(minus);
        p.setOnClickListener(plus);
        LinearLayout.LayoutParams bl = new LinearLayout.LayoutParams(dp(36), dp(36));
        LinearLayout.LayoutParams ml = new LinearLayout.LayoutParams(dp(110), -2);
        row.addView(m, bl);
        row.addView(mid, ml);
        row.addView(p, bl);
        return row;
    }
    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
    private static String fmt(double v) { return v == Math.floor(v) ? String.valueOf((long) v) : String.valueOf(Math.round(v * 100) / 100.0); }
}
