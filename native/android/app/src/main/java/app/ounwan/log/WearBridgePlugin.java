package app.ounwan.log;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.media.AudioAttributes;
import android.content.ContentValues;
import android.provider.MediaStore;
import java.io.OutputStream;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.view.KeyEvent;
import android.os.Handler;
import android.os.Looper;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import org.json.JSONObject;
import android.net.Uri;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.wearable.PutDataMapRequest;
import com.google.android.gms.wearable.PutDataRequest;
import com.google.android.gms.wearable.Wearable;
import org.json.JSONArray;

/** Phone side of the watch link: pushes the workout state to the watch (Data Layer) and hands watch taps to the web app. */
@CapacitorPlugin(name = "WearBridge")
public class WearBridgePlugin extends Plugin {
    static volatile WearBridgePlugin instance;
    static final String PREFS = "ounwan_wear";

    @Override
    public void load() { instance = this; }

    @Override
    protected void handleOnDestroy() { if (instance == this) instance = null; }

    // save a picture into the phone's gallery (Pictures/오운완) — Android 10+ needs no permission for this
    @PluginMethod
    public void saveImage(PluginCall call) {
        String data = call.getString("data", ""), name = call.getString("name", "ounwan.png");
        if (Build.VERSION.SDK_INT < 29) { call.reject("old-android"); return; }
        try {
            byte[] bytes = android.util.Base64.decode(data, android.util.Base64.DEFAULT);
            ContentValues v = new ContentValues();
            v.put(MediaStore.Images.Media.DISPLAY_NAME, name);
            v.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
            v.put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/오운완");
            v.put(MediaStore.Images.Media.IS_PENDING, 1);
            android.content.ContentResolver cr = getContext().getContentResolver();
            Uri uri = cr.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
            if (uri == null) { call.reject("insert-failed"); return; }
            try (OutputStream os = cr.openOutputStream(uri)) { os.write(bytes); }
            v.clear(); v.put(MediaStore.Images.Media.IS_PENDING, 0); cr.update(uri, v, null, null);
            JSObject r = new JSObject(); r.put("uri", uri.toString()); call.resolve(r);
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    // earphone button while the rep counter runs: one press = pause / resume
    private MediaSession media;
    @PluginMethod
    public void mediaKeys(PluginCall call) {
        final boolean on = call.getBoolean("on", false);
        new Handler(Looper.getMainLooper()).post(() -> {
            try {
                if (on) {
                    if (media == null) {
                        media = new MediaSession(getContext(), "ounwan-counter");
                        media.setCallback(new MediaSession.Callback() {
                            @Override public boolean onMediaButtonEvent(Intent i) {
                                KeyEvent k = i.getParcelableExtra(Intent.EXTRA_KEY_EVENT);
                                if (k == null) return false;
                                int c = k.getKeyCode();
                                if (c != KeyEvent.KEYCODE_HEADSETHOOK && c != KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE && c != KeyEvent.KEYCODE_MEDIA_PLAY && c != KeyEvent.KEYCODE_MEDIA_PAUSE) return false;
                                if (k.getAction() == KeyEvent.ACTION_DOWN && k.getRepeatCount() == 0) notifyListeners("mediaButton", new JSObject());
                                return true;
                            }
                        });
                    }
                    media.setPlaybackState(new PlaybackState.Builder()
                        .setActions(PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE)
                        .setState(PlaybackState.STATE_PLAYING, 0, 1f).build());
                    media.setActive(true);
                    silentBlip(); // Android hands the button to the app that last played sound
                } else if (media != null) {
                    media.setActive(false); media.release(); media = null;
                }
            } catch (Exception e) {}
        });
        call.resolve();
    }
    private void silentBlip() {
        try {
            int rate = 22050, n = rate / 5;
            AudioTrack t = new AudioTrack.Builder()
                .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                .setAudioFormat(new AudioFormat.Builder().setSampleRate(rate).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(n * 2).build();
            t.write(new short[n], 0, n); t.play();
            new Handler(Looper.getMainLooper()).postDelayed(() -> { try { t.release(); } catch (Exception e) {} }, 600);
        } catch (Exception e) {}
    }

    @PluginMethod
    public void sendState(PluginCall call) {
        String json = call.getString("json", "{}");
        PutDataMapRequest req = PutDataMapRequest.create("/ounwan/state");
        req.getDataMap().putString("json", json);
        req.getDataMap().putLong("ts", System.currentTimeMillis());
        PutDataRequest put = req.asPutDataRequest().setUrgent();
        Wearable.getDataClient(getContext()).putDataItem(put)
            .addOnSuccessListener(x -> call.resolve())
            .addOnFailureListener(e -> call.reject(String.valueOf(e.getMessage())));
    }

    @PluginMethod
    public void status(PluginCall call) {
        Wearable.getNodeClient(getContext()).getConnectedNodes()
            .addOnSuccessListener(nodes -> {
                JSObject r = new JSObject();
                r.put("nodes", nodes.size());
                if (!nodes.isEmpty()) r.put("name", nodes.get(0).getDisplayName());
                call.resolve(r);
            })
            .addOnFailureListener(e -> { JSObject r = new JSObject(); r.put("nodes", 0); call.resolve(r); });
    }

    /** Taps that arrived while the web app was not running. */
    @PluginMethod
    public void pullActions(PluginCall call) {
        SharedPreferences p = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String q = p.getString("q", "[]");
        p.edit().putString("q", "[]").apply();
        JSObject r = new JSObject();
        r.put("actions", q);
        call.resolve(r);
    }

    /* ---- workout notification: Galaxy Watch mirrors phone notifications and their buttons,
       so the watch can log a set and buzz at rest end with nothing installed on it ---- */
    static final String CH_WORK = "workout2", CH_REST = "rest_end";
    static final int ID_WORK = 7101, ID_REST = 7102;
    final Handler main = new Handler(Looper.getMainLooper());
    Runnable restAlarm;
    long restAt = 0;
    String lastRestLine = "";

    void channels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel("workout") != null) nm.deleteNotificationChannel("workout"); // 7.9.0–7.9.4: silent, so the watch never buzzed
        if (nm.getNotificationChannel(CH_WORK) == null) {
            NotificationChannel w = new NotificationChannel(CH_WORK, "운동 모드", NotificationManager.IMPORTANCE_DEFAULT);
            w.setDescription("지금 할 세트와 완료 버튼. 세트를 끝내면 워치가 짧게 진동해요.");
            w.setSound(null, null); w.enableVibration(true); w.setVibrationPattern(new long[]{0, 180});
            nm.createNotificationChannel(w);
        }
        if (nm.getNotificationChannel(CH_REST) == null) {
            NotificationChannel r = new NotificationChannel(CH_REST, "휴식 끝", NotificationManager.IMPORTANCE_HIGH);
            r.setDescription("휴식이 끝나면 진동으로 알려줘요.");
            r.enableVibration(true); r.setVibrationPattern(new long[]{0, 400, 200, 400});
            nm.createNotificationChannel(r);
        }
    }

    PendingIntent act(Context c, int code, String json) {
        Intent i = new Intent(c, NotifAction.class).setAction("app.ounwan.log.ACT" + code).putExtra("json", json);
        return PendingIntent.getBroadcast(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    PendingIntent openApp(Context c) {
        Intent i = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, 7000, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    boolean canNotify(Context c) {
        return Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
    }

    @PluginMethod
    public void notifPermission(PluginCall call) {
        Context c = getContext();
        if (!canNotify(c) && getActivity() != null) ActivityCompat.requestPermissions(getActivity(), new String[]{Manifest.permission.POST_NOTIFICATIONS}, 7001);
        JSObject r = new JSObject(); r.put("granted", canNotify(c)); call.resolve(r);
    }

    @PluginMethod
    public void openNotifSettings(PluginCall call) {
        Context c = getContext();
        Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, c.getPackageName()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { c.startActivity(i); } catch (Exception e) {}
        call.resolve();
    }

    static String num(double v) { return v == Math.floor(v) ? String.valueOf((long) v) : String.valueOf(v); }

    @PluginMethod
    public void workoutNotif(PluginCall call) {
        String st = post(getContext(), call.getString("json", "{}"));
        JSObject r = new JSObject(); r.put("status", st);
        r.put("enabled", NotificationManagerCompat.from(getContext()).areNotificationsEnabled());
        call.resolve(r);
    }

    String lastJson = "{}", lastSig = "", lastAlertSig = "", lastPr = "";

    String post(Context c, String json) {
        lastJson = json;
        NotificationManagerCompat nm = NotificationManagerCompat.from(c);
        try {
            JSONObject s = new JSONObject(json);
            if (!s.optBoolean("active") || !canNotify(c)) { lastSig = ""; lastAlertSig = ""; nm.cancel(ID_WORK); nm.cancel(ID_REST); cancelRest(); return !canNotify(c) ? "noperm" : "inactive"; }
            channels(c);
            String id = s.optString("id"), u = s.optString("u", "kg");
            double w = s.optDouble("w", 0), step = s.optDouble("step", 2.5);
            int r = s.optInt("r", 10), set = s.optInt("set", 0), tgt = s.optInt("target", 3);
            long restEnd = s.optLong("restEnd", 0), now = System.currentTimeMillis();
            boolean resting = restEnd > now, fin = s.optBoolean("finished");
            String load = (w > 0 ? num(w) + u + " × " : "") + r + "회";
            String title = fin ? "오늘 계획 끝" : s.optString("name") + " · " + Math.min(set + 1, Math.max(tgt, set + 1)) + "/" + tgt + "세트";
            // the watch doesn't show a live countdown, so the text carries time left (refreshed every few seconds) and the end time
            String left = "";
            if (resting) { long sec = Math.max(0, (restEnd - now + 999) / 1000); sec = (sec + 4) / 5 * 5; left = sec / 60 + ":" + String.format("%02d", sec % 60);
                left += " 남음 (" + new java.text.SimpleDateFormat("H:mm:ss", java.util.Locale.KOREA).format(new java.util.Date(restEnd)) + "까지)"; }
            String text = fin ? "폰에서 운동 끝내기를 누르세요" : resting ? "휴식 " + left + "\n다음 " + load : load;
            String next = s.optString("nextLine", "");
            NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH_WORK)
                .setSmallIcon(R.drawable.ic_stat_ounwan)
                .setContentTitle(title).setContentText(text)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(text + (next.isEmpty() || fin ? "" : (resting ? "\n그다음: " : "\n다음: ") + next)))
                // a changed card alerts again (Galaxy Watch forwards alerting notifications, not quiet updates);
                // the channel has no sound or vibration, so the phone itself stays quiet
                .setOngoing(false).setAutoCancel(false).setVibrate(new long[]{0, 180})
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setContentIntent(openApp(c));
            if (resting) b.setWhen(restEnd).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true);
            if (!fin) {
                String done = new JSONObject().put("a", "done").put("id", id).put("w", w).put("r", r).toString();
                b.addAction(0, "세트 완료", act(c, 1, done));
                if (resting) {
                    b.addAction(0, "+15초", act(c, 2, "{\"a\":\"rest15\"}"));
                    b.addAction(0, "휴식 끝", act(c, 3, "{\"a\":\"restStop\"}"));
                } else {
                    b.addAction(0, "+" + num(step) + u, act(c, 4, new JSONObject().put("a", "wAdj").put("d", step).toString()));
                    b.addAction(0, "−" + num(step) + u, act(c, 5, new JSONObject().put("a", "wAdj").put("d", -step).toString()));
                }
            }
            // buzz only when the set or the rest state changes; a weight tweak updates the card quietly
            String sig = title + "|" + text + "|" + resting, alertSig = title + "|" + resting;
            if (!sig.equals(lastSig)) {
                b.setOnlyAlertOnce(alertSig.equals(lastAlertSig));
                nm.notify(ID_WORK, b.build()); lastSig = sig; lastAlertSig = alertSig;
            }
            // a new personal best: one buzzing card on the watch (once per record)
            String pr = s.optString("pr", "");
            if (!pr.isEmpty() && !pr.equals(lastPr)) {
                NotificationCompat.Builder pb = new NotificationCompat.Builder(c, CH_REST)
                    .setSmallIcon(R.drawable.ic_stat_ounwan).setContentTitle("새 최고 기록").setContentText(pr)
                    .setPriority(NotificationCompat.PRIORITY_HIGH).setVibrate(new long[]{0, 120, 80, 120, 80, 260})
                    .setAutoCancel(true).setTimeoutAfter(20000).setContentIntent(openApp(c));
                try { nm.notify(ID_WORK + 7, pb.build()); } catch (SecurityException e) {}
            }
            lastPr = pr;
            // rest end: a separate high-priority notification so phone and watch vibrate
            String restLine = fin ? "" : s.optString("name") + " · " + load;
            if (resting && (restEnd != restAt || !restLine.equals(lastRestLine))) { schedRest(c, restEnd, restLine); nm.cancel(ID_REST); }
            else if (!resting && restAt > now) cancelRest();
            return nm.areNotificationsEnabled() ? "ok" : "disabled";
        } catch (Exception e) { return "err: " + e.getClass().getSimpleName() + " " + e.getMessage(); } /* never breaks the workout screen */
    }

    void cancelRest() { if (restAlarm != null) main.removeCallbacks(restAlarm); restAlarm = null; restAt = 0; }

    void schedRest(Context c, long at, String line) {
        cancelRest(); restAt = at; lastRestLine = line;
        restAlarm = () -> {
            restAt = 0;
            if (!canNotify(c)) return;
            NotificationCompat.Builder b = new NotificationCompat.Builder(c, CH_REST)
                .setSmallIcon(R.drawable.ic_stat_ounwan).setContentTitle("휴식 끝").setContentText(line)
                .setPriority(NotificationCompat.PRIORITY_HIGH).setCategory(NotificationCompat.CATEGORY_ALARM)
                .setVibrate(new long[]{0, 400, 200, 400}).setAutoCancel(true).setTimeoutAfter(90000)
                .setContentIntent(openApp(c));
            // the buzz itself carries the next step, so the watch can log the set right from it
            try {
                JSONObject st = new JSONObject(lastJson);
                if (st.optBoolean("active") && !st.optBoolean("finished")) {
                    b.addAction(0, "세트 완료", act(c, 6, new JSONObject().put("a", "done").put("id", st.optString("id")).put("w", st.optDouble("w", 0)).put("r", st.optInt("r", 10)).toString()));
                    b.addAction(0, "+15초 더", act(c, 7, "{\"a\":\"restMore\"}"));
                }
            } catch (Exception e) {}
            try { NotificationManagerCompat.from(c).notify(ID_REST, b.build()); } catch (SecurityException e) {}
            post(c, lastJson); // the workout card drops its rest buttons now
        };
        main.postDelayed(restAlarm, Math.max(0, at - System.currentTimeMillis()));
    }

    /* ---- in-app update: download the newest APK from the release page and hand it to the system installer ---- */
    @PluginMethod
    public void appVersion(PluginCall call) {
        JSObject r = new JSObject();
        try {
            android.content.pm.PackageInfo pi = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            r.put("code", Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode);
            r.put("name", pi.versionName);
            // who installed us: a Play Store install must update through the store, never through selfUpdate (Play policy)
            String inst = null;
            try {
                if (Build.VERSION.SDK_INT >= 30) inst = getContext().getPackageManager().getInstallSourceInfo(getContext().getPackageName()).getInstallingPackageName();
                else inst = getContext().getPackageManager().getInstallerPackageName(getContext().getPackageName());
            } catch (Exception ignored) {}
            r.put("installer", inst == null ? "" : inst);
        } catch (Exception e) { r.put("code", 0); }
        call.resolve(r);
    }

    @PluginMethod
    public void selfUpdate(PluginCall call) {
        Context c = getContext();
        try {
            String inst = Build.VERSION.SDK_INT >= 30 ? c.getPackageManager().getInstallSourceInfo(c.getPackageName()).getInstallingPackageName() : c.getPackageManager().getInstallerPackageName(c.getPackageName());
            if ("com.android.vending".equals(inst)) { JSObject r = new JSObject(); r.put("state", "store"); call.resolve(r); return; }
        } catch (Exception ignored) {}
        String url = call.getString("url", "");
        if (Build.VERSION.SDK_INT >= 26 && !c.getPackageManager().canRequestPackageInstalls()) {
            // one-time switch: "allow installs from this app"
            Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + c.getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try { c.startActivity(i); } catch (Exception e) {}
            JSObject r = new JSObject(); r.put("state", "needPermission"); call.resolve(r); return;
        }
        new Thread(() -> {
            File f = new File(c.getCacheDir(), "ounwan-update.apk");
            try {
                HttpURLConnection con = (HttpURLConnection) new URL(url).openConnection();
                con.setInstanceFollowRedirects(true); con.setConnectTimeout(15000); con.setReadTimeout(30000);
                int code = con.getResponseCode();
                if (code / 100 == 3) { con = (HttpURLConnection) new URL(con.getHeaderField("Location")).openConnection(); code = con.getResponseCode(); }
                if (code != 200) throw new Exception("HTTP " + code);
                long total = con.getContentLengthLong(), got = 0, lastPct = -1;
                try (InputStream in = con.getInputStream(); FileOutputStream out = new FileOutputStream(f)) {
                    byte[] buf = new byte[65536]; int n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n); got += n;
                        long pct = total > 0 ? got * 100 / total : -1;
                        if (pct != lastPct && pct % 5 == 0) { lastPct = pct; JSObject d = new JSObject(); d.put("pct", pct); notifyListeners("updProgress", d); }
                    }
                }
                Uri uri = FileProvider.getUriForFile(c, c.getPackageName() + ".fileprovider", f);
                Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                c.startActivity(i);
                JSObject r = new JSObject(); r.put("state", "installing"); call.resolve(r);
            } catch (Exception e) {
                call.reject("download failed: " + e.getMessage());
            }
        }).start();
    }

    void emit(String json) {
        JSObject d = new JSObject();
        d.put("json", json);
        notifyListeners("watchAction", d, true);
    }

    static void queue(Context ctx, String json) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        try {
            JSONArray a = new JSONArray(p.getString("q", "[]"));
            a.put(json);
            p.edit().putString("q", a.toString()).apply();
        } catch (Exception e) {
            p.edit().putString("q", "[]").apply();
        }
    }
}
