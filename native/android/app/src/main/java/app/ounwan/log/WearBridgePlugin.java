package app.ounwan.log;

import android.content.Context;
import android.content.SharedPreferences;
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
