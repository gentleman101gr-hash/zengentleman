using System.ServiceProcess;

namespace Zenitor.Monitor;

internal sealed class ZenitorService : ServiceBase
{
    private MonitorEngine? _engine;
    private HubClient? _hub;
    private Form? _hidden;

    public ZenitorService()
    {
        ServiceName = ServiceInstaller.ServiceName;
        CanHandleSessionChangeEvent = true;
    }

    protected override void OnStart(string[] args)
    {
        _hidden = new Form { ShowInTaskbar = false, Opacity = 0, Width = 0, Height = 0 };
        _hidden.Load += (_, _) =>
        {
            LocalHub.Start();
            if (LocalHub.Running) LocalHub.SelfTest();
            _hub = new HubClient
            {
                HubUrl = LocalHub.DashboardUrl(),
                Token = LocalHub.Running ? LocalHub.Token : Settings.Get("token", ""),
            };
            _engine = new MonitorEngine(_hub);
            _engine.Start();
        };
        _hidden.Show();
    }

    protected override void OnSessionChange(SessionChangeDescription changeDescription)
    {
        if (changeDescription.Reason == SessionChangeReason.SessionLock) _engine?.NotifyLock(true);
        if (changeDescription.Reason == SessionChangeReason.SessionUnlock) _engine?.NotifyLock(false);
    }

    protected override void OnStop()
    {
        _engine?.Dispose();
        LocalHub.Stop();
        _hidden?.Close();
    }
}
