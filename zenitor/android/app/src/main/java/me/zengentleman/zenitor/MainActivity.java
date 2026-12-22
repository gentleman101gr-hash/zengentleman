package me.zengentleman.zenitor;

import android.Manifest;
import android.app.Activity;
import android.app.AppOpsManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.widget.EditText;
import android.widget.TextView;

public class MainActivity extends Activity {
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final Runnable refreshStatus = new Runnable() {
        @Override
        public void run() {
            TextView status = findViewById(R.id.status);
            String saved = getSharedPreferences("zenitor", MODE_PRIVATE).getString("status", "");
            if (!saved.isEmpty()) status.setText(saved);
            ui.postDelayed(this, 2000);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
        SharedPreferences prefs = getSharedPreferences("zenitor", MODE_PRIVATE);
        EditText hub = findViewById(R.id.hub);
        EditText token = findViewById(R.id.token);
        TextView kind = findViewById(R.id.kind);
        TextView status = findViewById(R.id.status);
        String savedHub = prefs.getString("hub", "");
        if (savedHub.isEmpty() || savedHub.contains(":8741") || savedHub.contains(":8742")) {
            savedHub = "http://192.168.2.3:8765";
        }
        hub.setText(savedHub);
        token.setText(prefs.getString("token", ""));
        kind.setText(isTablet() ? "Android tablet monitor" : "Android phone monitor");
        status.setText(hasUsageAccess()
            ? "Usage access granted. Use the PC LAN URL from the Zenitor dashboard, not 127.0.0.1."
            : "Usage access is required to see the foreground app.");

        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 11);
        }

        findViewById(R.id.usage).setOnClickListener(v -> startActivity(new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)));
        findViewById(R.id.test).setOnClickListener(v -> testConnection(hub.getText().toString(), token.getText().toString()));
        findViewById(R.id.start).setOnClickListener(v -> {
            String hubUrl = MonitorService.normalizeHub(hub.getText().toString());
            String pairing = token.getText().toString().trim();
            prefs.edit().putString("hub", hubUrl).putString("token", pairing).putBoolean("enabled", true).apply();
            if (hubUrl.contains("127.0.0.1") || hubUrl.contains("localhost")) {
                status.setText("That URL is this phone. Use the PC server address, like http://192.168.2.3:8765");
                return;
            }
            Intent service = new Intent(this, MonitorService.class);
            if (Build.VERSION.SDK_INT >= 26) startForegroundService(service);
            else startService(service);
            status.setText("Monitoring started. Waiting for the hub…");
            testConnection(hubUrl, pairing);
        });
        findViewById(R.id.stop).setOnClickListener(v -> {
            prefs.edit().putBoolean("enabled", false).apply();
            stopService(new Intent(this, MonitorService.class));
            status.setText("Monitoring stopped.");
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        ui.post(refreshStatus);
    }

    @Override
    protected void onPause() {
        ui.removeCallbacks(refreshStatus);
        super.onPause();
    }

    private void testConnection(String hubRaw, String tokenRaw) {
        TextView status = findViewById(R.id.status);
        String hub = MonitorService.normalizeHub(hubRaw);
        String token = tokenRaw == null ? "" : tokenRaw.trim();
        status.setText("Testing " + hub + " …");
        new Thread(() -> {
            String result;
            try {
                if (hub.contains("127.0.0.1") || hub.contains("localhost")) {
                    throw new Exception("Use the Windows PC Wi-Fi address, not 127.0.0.1");
                }
                if (hub.contains("172.30.") || hub.contains("172.17.")) {
                    throw new Exception("172.30.0.2 is the cloud machine, not your PC. Start the hub on Windows and use the PC address, usually 192.168.2.x");
                }
                MonitorService.get(hub + "/api/health", "");
                org.json.JSONObject pair = new org.json.JSONObject();
                pair.put("token", token);
                pair.put("deviceId", isTablet() ? "tablet-main" : "phone-main");
                pair.put("kind", isTablet() ? "android-tablet" : "android-phone");
                pair.put("name", Build.MODEL);
                MonitorService.post(hub + "/api/pair", token, pair.toString());
                result = "Connected to hub. This device should now appear on the dashboard.";
            } catch (Exception err) {
                result = "Cannot reach the PC server: " + err.getMessage() + ". Start Zenitor.exe on the PC, then use http://192.168.2.3:8765 and the token from that window.";
            }
            String message = result;
            ui.post(() -> status.setText(message));
            getSharedPreferences("zenitor", MODE_PRIVATE).edit().putString("status", message).apply();
        }).start();
    }

    private boolean isTablet() {
        return (getResources().getConfiguration().screenLayout & Configuration.SCREENLAYOUT_SIZE_MASK) >= Configuration.SCREENLAYOUT_SIZE_LARGE;
    }

    private boolean hasUsageAccess() {
        AppOpsManager ops = (AppOpsManager) getSystemService(Context.APP_OPS_SERVICE);
        int mode = ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, android.os.Process.myUid(), getPackageName());
        return mode == AppOpsManager.MODE_ALLOWED;
    }
}
