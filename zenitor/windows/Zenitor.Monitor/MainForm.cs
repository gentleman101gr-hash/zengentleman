using Microsoft.Win32;

namespace Zenitor.Monitor;

internal sealed class MainForm : Form
{
    private readonly HubClient _hub = new();
    private readonly MonitorEngine _engine;
    private readonly Label _status = new() { AutoSize = true };
    private readonly Label _live = new() { AutoSize = true };
    private readonly TextBox _hubUrl = new() { Width = 320 };
    private readonly TextBox _token = new() { Width = 320 };
    private readonly CheckBox _pause = new() { Text = "Pause monitoring", AutoSize = true };
    private readonly NotifyIcon _tray;

    public MainForm()
    {
        Text = "Zenitor";
        Width = 520;
        Height = 480;
        StartPosition = FormStartPosition.CenterScreen;
        Font = new Font("Segoe UI", 10);
        _engine = new MonitorEngine(_hub);
        _engine.ForegroundChanged += (app, title) => BeginInvoke(() => _live.Text = app + "  ·  " + title);

        var layout = new FlowLayoutPanel { Dock = DockStyle.Fill, FlowDirection = FlowDirection.TopDown, Padding = new Padding(16), WrapContents = false, AutoScroll = true };
        layout.Controls.Add(new Label { Text = "This PC is the Zenitor server. Windows, Zen, and Android connect here.", AutoSize = true, MaximumSize = new Size(460, 0) });
        layout.Controls.Add(_status);
        layout.Controls.Add(_live);
        layout.Controls.Add(Labeled("PC server URL", _hubUrl));
        layout.Controls.Add(Labeled("Pairing token", _token));
        layout.Controls.Add(_pause);

        var buttons = new FlowLayoutPanel { AutoSize = true, WrapContents = true, Width = 460 };
        buttons.Controls.Add(MakeButton("Start PC server", (_, _) => SaveAndStart()));
        buttons.Controls.Add(MakeButton("Stop PC server", (_, _) => StopServer()));
        buttons.Controls.Add(MakeButton("Open dashboard", (_, _) => OpenDashboard()));
        buttons.Controls.Add(MakeButton("Install service", (_, _) => InstallService()));
        buttons.Controls.Add(MakeButton("Remove service", (_, _) => MessageBox.Show(ServiceInstaller.Uninstall(), "Zenitor")));
        layout.Controls.Add(buttons);
        layout.Controls.Add(new Label
        {
            AutoSize = true,
            MaximumSize = new Size(460, 0),
            Text = "The service starts Zenitor when Windows loads. Installing it needs Administrator. Portable mode can stay open in the tray. Keystrokes, passwords, clipboard, and screenshots are never collected.",
        });
        Controls.Add(layout);

        _tray = new NotifyIcon { Text = "Zenitor", Visible = true, Icon = SystemIcons.Application };
        _tray.DoubleClick += (_, _) => { Show(); WindowState = FormWindowState.Normal; };
        Resize += (_, _) => { if (WindowState == FormWindowState.Minimized) Hide(); };

        LocalHub.Start();
        LoadSettings();
        SystemEvents.SessionSwitch += OnSessionSwitch;
        Shown += (_, _) => SaveAndStart();
        FormClosed += (_, _) =>
        {
            SystemEvents.SessionSwitch -= OnSessionSwitch;
            _engine.Dispose();
            _tray.Visible = false;
        };
    }

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == Native.WM_WTSSESSION_CHANGE)
        {
            if (m.WParam.ToInt32() == Native.WTS_SESSION_LOCK) _engine.NotifyLock(true);
            if (m.WParam.ToInt32() == Native.WTS_SESSION_UNLOCK) _engine.NotifyLock(false);
        }
        base.WndProc(ref m);
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        Native.WTSRegisterSessionNotification(Handle, Native.NOTIFY_FOR_THIS_SESSION);
    }

    protected override void OnHandleDestroyed(EventArgs e)
    {
        Native.WTSUnRegisterSessionNotification(Handle);
        base.OnHandleDestroyed(e);
    }

    private void OnSessionSwitch(object sender, SessionSwitchEventArgs e)
    {
        if (e.Reason == SessionSwitchReason.SessionLock) _engine.NotifyLock(true);
        if (e.Reason == SessionSwitchReason.SessionUnlock) _engine.NotifyLock(false);
    }

    private void LoadSettings()
    {
        _hubUrl.Text = LocalHub.LocalUrl;
        _hubUrl.ReadOnly = true;
        _token.ReadOnly = true;
        _token.Text = LocalHub.Running ? LocalHub.Token : "";
    }

    private void SaveAndStart()
    {
        LocalHub.Start();
        if (LocalHub.Running) LocalHub.SelfTest();
        var openUrl = LocalHub.DashboardUrl();
        _hub.HubUrl = openUrl;
        _hub.Token = LocalHub.Running ? LocalHub.Token : "";
        _hubUrl.Text = openUrl;
        _token.Text = _hub.Token;
        Settings.Set("hub", _hub.HubUrl);
        Settings.Set("token", _hub.Token);
        _engine.Paused = _pause.Checked;
        _engine.Start();
        var phone = LocalHub.PhoneUrls();
        var phoneText = phone.Length > 0 ? string.Join("  or  ", phone) : "http://192.168.2.3:8765";
        _token.Text = LocalHub.Running ? LocalHub.Token : "";
        _status.Text = LocalHub.Running && !string.IsNullOrWhiteSpace(LocalHub.WorkingUrl)
            ? "PC server is running. On this PC open " + LocalHub.WorkingUrl + " . Phone and tablet: " + phoneText
            : LocalHub.Running
                ? LocalHub.LastError + " Phone and tablet: " + phoneText
                : "PC server is stopped. " + LocalHub.LastError;
    }

    private void StopServer()
    {
        _engine.Dispose();
        LocalHub.Stop();
        _status.Text = "PC server stopped. Windows, Zen, and Android cannot connect until you start it again.";
    }

    private void OpenDashboard()
    {
        var url = LocalHub.DashboardUrl().TrimEnd('/') + "/?token=" + Uri.EscapeDataString(_token.Text.Trim());
        System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo { FileName = url, UseShellExecute = true });
    }

    private void InstallService()
    {
        if (!ServiceInstaller.IsAdministrator())
        {
            MessageBox.Show("Right-click Zenitor.exe and choose Run as administrator, then press Install service.", "Zenitor");
            return;
        }
        MessageBox.Show(ServiceInstaller.Install(), "Zenitor service");
    }

    private static Control Labeled(string text, Control input)
    {
        var panel = new FlowLayoutPanel { AutoSize = true, FlowDirection = FlowDirection.TopDown, WrapContents = false };
        panel.Controls.Add(new Label { Text = text, AutoSize = true });
        panel.Controls.Add(input);
        return panel;
    }

    private static Button MakeButton(string text, EventHandler onClick)
    {
        var button = new Button { Text = text, AutoSize = true, Padding = new Padding(8, 4, 8, 4) };
        button.Click += onClick;
        return button;
    }
}

internal static class Settings
{
    private static readonly string Dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Zenitor");
    private static readonly string FilePath = Path.Combine(Dir, "windows.json");

    public static string Get(string key, string fallback)
    {
        try
        {
            var json = System.Text.Json.JsonDocument.Parse(File.ReadAllText(FilePath));
            return json.RootElement.TryGetProperty(key, out var value) ? value.GetString() ?? fallback : fallback;
        }
        catch { return fallback; }
    }

    public static void Set(string key, string value)
    {
        Directory.CreateDirectory(Dir);
        var map = new Dictionary<string, string>
        {
            ["hub"] = Get("hub", "http://127.0.0.1:8765"),
            ["token"] = Get("token", ""),
        };
        map[key] = value;
        File.WriteAllText(FilePath, System.Text.Json.JsonSerializer.Serialize(map));
    }
}
