package app.ounwan.log;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** A button on the workout notification (on the phone or mirrored on the watch): same path as a watch-app tap. */
public class NotifAction extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        String json = i.getStringExtra("json");
        if (json == null) return;
        // stamp the tap time: a tap queued while the app was closed is dropped by the app if it's replayed much later
        try { json = new org.json.JSONObject(json).put("ts", System.currentTimeMillis()).toString(); } catch (Exception ignored) {}
        WearBridgePlugin p = WearBridgePlugin.instance;
        if (p != null && p.getBridge() != null) p.emit(json);
        else WearBridgePlugin.queue(c.getApplicationContext(), json);
    }
}
