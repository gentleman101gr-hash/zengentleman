package me.zengentleman.zenitor;

import android.app.AppOpsManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.widget.EditText;
import android.widget.TextView;
import android.app.Activity;

public class MainActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
        SharedPreferences prefs = getSharedPreferences("zenitor", MODE_PRIVATE);
        EditText hub = findViewById(R.id.hub);
        EditText token = findViewById(R.id.token);
        TextView kind = findViewById(R.id.kind);
        TextView status = findViewById(R.id.status);
        hub.setText(prefs.getString("hub", "http://192.168.1.10:8741"));
        token.setText(prefs.getString("token", ""));
        kind.setText(isTablet() ? "Android tablet monitor" : "Android phone monitor");
        status.setText(hasUsageAccess() ? "Usage access granted." : "Usage access is required to see the foreground app.");

        findViewById(R.id.usage).setOnClickListener(v -> startActivity(new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)));
        findViewById(R.id.start).setOnClickListener(v -> {
            prefs.edit().putString("hub", hub.getText().toString().trim()).putString("token", token.getText().toString().trim()).putBoolean("enabled", true).apply();
            Intent service = new Intent(this, MonitorService.class);
            if (Build.VERSION.SDK_INT >= 26) startForegroundService(service);
            else startService(service);
            status.setText("Monitoring started.");
        });
        findViewById(R.id.stop).setOnClickListener(v -> {
            prefs.edit().putBoolean("enabled", false).apply();
            stopService(new Intent(this, MonitorService.class));
            status.setText("Monitoring stopped.");
        });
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
