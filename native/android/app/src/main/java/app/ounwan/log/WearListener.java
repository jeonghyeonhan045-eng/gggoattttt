package app.ounwan.log;

import com.google.android.gms.wearable.MessageEvent;
import com.google.android.gms.wearable.WearableListenerService;
import java.nio.charset.StandardCharsets;

/** Receives taps from the watch app ("/ounwan/action"). Live app: straight to the page; otherwise kept until it opens. */
public class WearListener extends WearableListenerService {
    @Override
    public void onMessageReceived(MessageEvent e) {
        if (!e.getPath().startsWith("/ounwan/action")) return;
        String json = new String(e.getData(), StandardCharsets.UTF_8);
        try { org.json.JSONObject o = new org.json.JSONObject(json); if (!o.has("ts") && !"hr".equals(o.optString("a"))) json = o.put("ts", System.currentTimeMillis()).toString(); } catch (Exception ignored) {}
        WearBridgePlugin p = WearBridgePlugin.instance;
        if (p != null && p.getBridge() != null) p.emit(json);
        else WearBridgePlugin.queue(getApplicationContext(), json);
    }
}
