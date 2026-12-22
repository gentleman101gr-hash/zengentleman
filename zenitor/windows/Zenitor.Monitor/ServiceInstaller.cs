using System.Diagnostics;
using System.Security.Principal;

namespace Zenitor.Monitor;

internal static class ServiceInstaller
{
    public const string ServiceName = "ZenitorMonitor";

    public static bool IsAdministrator()
    {
        using var identity = WindowsIdentity.GetCurrent();
        return new WindowsPrincipal(identity).IsInRole(WindowsBuiltInRole.Administrator);
    }

    public static string Install()
    {
        var exe = Environment.ProcessPath ?? Application.ExecutablePath;
        Run("sc.exe", $"stop {ServiceName}");
        Run("sc.exe", $"delete {ServiceName}");
        var create = Run("sc.exe", $"create {ServiceName} binPath= \"\\\"{exe}\\\" --service\" start= auto DisplayName= \"Zenitor Monitor\"");
        Run("sc.exe", $"description {ServiceName} \"Zenitor activity monitor. Starts with Windows.\"");
        var start = Run("sc.exe", $"start {ServiceName}");
        return create + Environment.NewLine + start;
    }

    public static string Uninstall()
    {
        Run("sc.exe", $"stop {ServiceName}");
        return Run("sc.exe", $"delete {ServiceName}");
    }

    private static string Run(string file, string args)
    {
        var psi = new ProcessStartInfo
        {
            FileName = file,
            Arguments = args,
            UseShellExecute = false,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            CreateNoWindow = true,
        };
        using var process = Process.Start(psi);
        if (process == null) return "failed to start " + file;
        var output = process.StandardOutput.ReadToEnd() + process.StandardError.ReadToEnd();
        process.WaitForExit(15000);
        return output.Trim();
    }
}
