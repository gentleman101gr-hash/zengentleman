namespace Zenitor.Monitor;

internal sealed class MonitorEngine : IDisposable
{
    private readonly HubClient _hub;
    private readonly System.Windows.Forms.Timer _timer;
    private Native.WinEventDelegate? _hookProc;
    private IntPtr _hook;
    private string _app = "";
    private string _title = "";
    private DateTime _focusAt = DateTime.UtcNow;
    private bool _idle;
    public bool Paused { get; set; }
    public event Action<string, string>? ForegroundChanged;

    public MonitorEngine(HubClient hub)
    {
        _hub = hub;
        _timer = new System.Windows.Forms.Timer { Interval = 2000 };
        _timer.Tick += async (_, _) => await TickAsync();
    }

    public void Start()
    {
        if (_hook != IntPtr.Zero)
        {
            Native.UnhookWinEvent(_hook);
            _hook = IntPtr.Zero;
        }
        _hookProc = OnForeground;
        _hook = Native.SetWinEventHook(Native.EVENT_SYSTEM_FOREGROUND, Native.EVENT_SYSTEM_FOREGROUND, IntPtr.Zero, _hookProc, 0, 0, Native.WINEVENT_OUTOFCONTEXT);
        CaptureForeground();
        _timer.Start();
        _ = _hub.PairAsync();
    }

    public void NotifyLock(bool locked)
    {
        if (Paused) return;
        FlushFocus();
        _hub.Enqueue(locked ? "lock" : "unlock", locked ? "LockApp.exe" : "winlogon.exe", locked ? "Locked" : "Unlocked");
    }

    private void OnForeground(IntPtr hWinEventHook, uint eventType, IntPtr hwnd, int idObject, int idChild, uint dwEventThread, uint dwmsEventTime)
    {
        CaptureForeground();
    }

    private void CaptureForeground()
    {
        if (Paused) return;
        var (app, title) = Native.Foreground();
        if (app == _app && title == _title) return;
        FlushFocus();
        _app = app;
        _title = title;
        _focusAt = DateTime.UtcNow;
        ForegroundChanged?.Invoke(app, title);
        _hub.Enqueue("focus", app, title);
    }

    private void FlushFocus()
    {
        if (string.IsNullOrEmpty(_app)) return;
        var ms = (int)Math.Max(0, (DateTime.UtcNow - _focusAt).TotalMilliseconds);
        if (ms >= 1000) _hub.Enqueue("focus", _app, _title, ms);
    }

    private async Task TickAsync()
    {
        if (!Paused)
        {
            var idleMs = Native.IdleMilliseconds();
            var nowIdle = idleMs >= 90_000;
            if (nowIdle != _idle)
            {
                _idle = nowIdle;
                _hub.Enqueue(nowIdle ? "idle" : "active", _app, _title, (int)idleMs);
            }
            if (DateTime.UtcNow.Second % 30 < 2)
            {
                _hub.Enqueue("heartbeat", "Zenitor", Paused ? "paused" : "alive");
            }
        }

        await _hub.FlushAsync();
        foreach (var action in await _hub.PollActionsAsync())
        {
            var message = action.Title;
            if (action.Payload.ValueKind == System.Text.Json.JsonValueKind.Object && action.Payload.TryGetProperty("message", out var msg))
            {
                message = msg.GetString() ?? message;
            }
            try
            {
                if (action.Payload.ValueKind == System.Text.Json.JsonValueKind.Object &&
                    action.Payload.TryGetProperty("type", out var type) &&
                    type.GetString() == "launch" &&
                    action.Payload.TryGetProperty("target", out var target))
                {
                    var exe = target.GetString();
                    if (!string.IsNullOrWhiteSpace(exe))
                    {
                        System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo { FileName = exe, UseShellExecute = true });
                    }
                }
            }
            catch { /* launch can fail if the app name is not a path */ }

            System.Windows.Forms.MessageBox.Show(message, "Zenitor trial", System.Windows.Forms.MessageBoxButtons.OK, System.Windows.Forms.MessageBoxIcon.Information);
            await _hub.AckAsync(action.Id);
        }
    }

    public void Dispose()
    {
        _timer.Stop();
        if (_hook != IntPtr.Zero)
        {
            Native.UnhookWinEvent(_hook);
            _hook = IntPtr.Zero;
        }
        FlushFocus();
        _ = _hub.FlushAsync();
    }
}
