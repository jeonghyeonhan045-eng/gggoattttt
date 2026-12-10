package app.ounwan.log.wear;

import android.content.Context;
import android.content.Intent;
import com.google.android.gms.wearable.DataEvent;
import com.google.android.gms.wearable.DataEventBuffer;
import com.google.android.gms.wearable.DataMapItem;
import com.google.android.gms.wearable.WearableListenerService;

/** Keeps the latest workout state from the phone, even when the watch app is closed. */
public class StateListener extends WearableListenerService {
    static final String PREFS = "ounwan_watch";
    static final String ACTION = "app.ounwan.log.wear.STATE";

    @Override
    public void onDataChanged(DataEventBuffer events) {
        for (DataEvent ev : events) {
            if (ev.getType() != DataEvent.TYPE_CHANGED) continue;
            if (!"/ounwan/state".equals(ev.getDataItem().getUri().getPath())) continue;
            String json = DataMapItem.fromDataItem(ev.getDataItem()).getDataMap().getString("json", "{}");
            getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("json", json).apply();
            Intent i = new Intent(ACTION);
            i.setPackage(getPackageName());
            i.putExtra("json", json);
            sendBroadcast(i);
        }
    }
}
