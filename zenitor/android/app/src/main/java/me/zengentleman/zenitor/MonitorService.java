package me.zengentleman.zenitor;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.PowerManager;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

public class MonitorService extends Service {
    private HandlerThread worker;
    private Handler handler;
    private String lastApp = "";
    private boolean lastScreen = true;
    private final Runnable tick = this::sample;

    @Override
    public void onCreate() {
        super.onCreate();
        createChannel();
        startForeground(7, notification("Watching this device"));
        worker = new HandlerThread("zenitor-monitor");
        worker.start();
        handler = new Handler(worker.getLooper());
        handler.post(tick);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        if (handler != null) handler.removeCallbacks(tick);
        if (worker != null) worker.quitSafely();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void sample() {
        try {
            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
            boolean screen = pm.isInteractive();
            if (screen != lastScreen) {
                send(screen ? "screen_on" : "screen_off", "android", screen ? "Screen on" : "Screen off", 0);
                lastScreen = screen;
            }
            String app = foregroundApp();
            if (app != null && !app.equals(lastApp)) {
                send("focus", app, app, 0);
                lastApp = app;
            }
            send("heartbeat", "zenitor", charging() ? "charging" : "alive", 0);
            pollActions();
            setStatus("Connected. Last send " + isoNow());
        } catch (Exception err) {
            setStatus("Cannot reach hub: " + err.getMessage());
        }
        handler.postDelayed(tick, 15000);
    }

    private String foregroundApp() {
        UsageStatsManager usm = (UsageStatsManager) getSystemService(USAGE_STATS_SERVICE);
        if (usm == null) return null;
        long end = System.currentTimeMillis();
        UsageEvents events = usm.queryEvents(end - 60_000, end);
        UsageEvents.Event event = new UsageEvents.Event();
        String last = null;
        while (events.hasNextEvent()) {
            events.getNextEvent(event);
            if (event.getEventType() == UsageEvents.Event.ACTIVITY_RESUMED) last = event.getPackageName();
        }
        return last;
    }

    private boolean charging() {
        Intent battery = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        if (battery == null) return false;
        int status = battery.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
        return status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL;
    }

    private String kind() {
        int size = getResources().getConfiguration().screenLayout & Configuration.SCREENLAYOUT_SIZE_MASK;
        return size >= Configuration.SCREENLAYOUT_SIZE_LARGE ? "android-tablet" : "android-phone";
    }

    private String deviceId() {
        return kind().equals("android-tablet") ? "tablet-main" : "phone-main";
    }

    static String normalizeHub(String hub) {
        if (hub == null) return "";
        String value = hub.trim();
        while (value.endsWith("/")) value = value.substring(0, value.length() - 1);
        return value;
    }

    private void send(String type, String app, String title, int durationMs) throws Exception {
        SharedPreferences prefs = getSharedPreferences("zenitor", MODE_PRIVATE);
        String hub = normalizeHub(prefs.getString("hub", ""));
        String token = prefs.getString("token", "").trim();
        if (hub.isEmpty() || token.isEmpty()) throw new Exception("Hub URL or pairing token is empty");
        if (hub.contains("127.0.0.1") || hub.contains("localhost")) {
            throw new Exception("Use the PC LAN address, not 127.0.0.1");
        }
        JSONObject event = new JSONObject();
        event.put("ts", isoNow());
        event.put("deviceId", deviceId());
        event.put("source", kind());
        event.put("type", type);
        event.put("app", app);
        event.put("title", title);
        event.put("durationMs", durationMs);
        JSONObject body = new JSONObject();
        body.put("token", token);
        body.put("deviceId", deviceId());
        body.put("kind", kind());
        body.put("events", new JSONArray().put(event));
        post(hub + "/api/events", token, body.toString());
        JSONObject pair = new JSONObject();
        pair.put("token", token);
        pair.put("deviceId", deviceId());
        pair.put("kind", kind());
        pair.put("name", Build.MODEL);
        post(hub + "/api/pair", token, pair.toString());
    }

    private void pollActions() throws Exception {
        SharedPreferences prefs = getSharedPreferences("zenitor", MODE_PRIVATE);
        String hub = normalizeHub(prefs.getString("hub", ""));
        String token = prefs.getString("token", "").trim();
        if (hub.isEmpty() || token.isEmpty()) return;
        String json = get(hub + "/api/actions?deviceId=" + deviceId() + "&token=" + token, token);
        JSONArray actions = new JSONObject(json).optJSONArray("actions");
        if (actions == null) return;
        for (int i = 0; i < actions.length(); i++) {
            JSONObject action = actions.getJSONObject(i);
            String title = action.optString("title", "Zenitor trial");
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            nm.notify(20 + i, notification(title));
            post(hub + "/api/actions/" + action.getString("id") + "/ack", token, "{\"token\":\"" + token + "\"}");
        }
    }

    static void post(String url, String token, String body) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setConnectTimeout(4000);
        conn.setReadTimeout(4000);
        conn.setRequestMethod("POST");
        conn.setDoOutput(true);
        conn.setRequestProperty("Content-Type", "application/json");
        conn.setRequestProperty("X-Zenitor-Token", token);
        try (OutputStream out = conn.getOutputStream()) {
            out.write(body.getBytes(StandardCharsets.UTF_8));
        }
        int code = conn.getResponseCode();
        conn.disconnect();
        if (code < 200 || code >= 300) throw new Exception("Hub HTTP " + code);
    }

    static String get(String url, String token) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setConnectTimeout(4000);
        conn.setReadTimeout(4000);
        if (token != null && !token.isEmpty()) conn.setRequestProperty("X-Zenitor-Token", token);
        int code = conn.getResponseCode();
        java.io.InputStream stream = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        if (stream != null) {
            try (java.io.InputStream in = stream) {
                byte[] buf = new byte[4096];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            }
        }
        conn.disconnect();
        if (code < 200 || code >= 300) throw new Exception("Hub HTTP " + code);
        return out.toString(StandardCharsets.UTF_8);
    }

    private void setStatus(String text) {
        getSharedPreferences("zenitor", MODE_PRIVATE).edit().putString("status", text).apply();
    }

    private Notification notification(String text) {
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
            ? new Notification.Builder(this, "zenitor")
            : new Notification.Builder(this);
        return builder
            .setContentTitle("Zenitor")
            .setContentText(text)
            .setSmallIcon(android.R.drawable.ic_menu_view)
            .setOngoing(true)
            .build();
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel("zenitor", "Zenitor", NotificationManager.IMPORTANCE_LOW);
            ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).createNotificationChannel(channel);
        }
    }

    private String isoNow() {
        SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        fmt.setTimeZone(TimeZone.getTimeZone("UTC"));
        return fmt.format(new Date());
    }
}
