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
        WearBridgePlugin p = WearBridgePlugin.instance;
        if (p != null && p.getBridge() != null) p.emit(json);
        else WearBridgePlugin.queue(c.getApplicationContext(), json);
    }
}
