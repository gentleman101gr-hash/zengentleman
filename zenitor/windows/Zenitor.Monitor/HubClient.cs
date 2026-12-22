using System.Net.Http.Json;
using System.Text.Json;

namespace Zenitor.Monitor;

internal sealed class HubClient
{
    private readonly HttpClient _http = new() { Timeout = TimeSpan.FromSeconds(4) };
    private readonly Queue<Dictionary<string, object?>> _pending = new();
    public string HubUrl { get; set; } = "http://127.0.0.1:8765";
    public string Token { get; set; } = "";
    public string DeviceId { get; set; } = "win-main";

    public static string[] LanIps()
    {
        return System.Net.NetworkInformation.NetworkInterface.GetAllNetworkInterfaces()
            .Where(nic => nic.OperationalStatus == System.Net.NetworkInformation.OperationalStatus.Up)
            .SelectMany(nic => nic.GetIPProperties().UnicastAddresses)
            .Select(addr => addr.Address)
            .Where(addr => addr.AddressFamily == System.Net.Sockets.AddressFamily.InterNetwork && !System.Net.IPAddress.IsLoopback(addr))
            .Select(addr => addr.ToString())
            .Distinct()
            .ToArray();
    }

    public async Task PairAsync()
    {
        if (string.IsNullOrWhiteSpace(Token)) return;
        using var req = new HttpRequestMessage(HttpMethod.Post, HubUrl.TrimEnd('/') + "/api/pair");
        req.Headers.Add("X-Zenitor-Token", Token);
        req.Content = JsonContent.Create(new { token = Token, deviceId = DeviceId, kind = "windows", name = Environment.MachineName, lanIps = LanIps() });
        try { await _http.SendAsync(req); } catch { /* hub may be down */ }
    }

    public void Enqueue(string type, string? app, string? title, int durationMs = 0, Dictionary<string, object?>? meta = null)
    {
        _pending.Enqueue(new Dictionary<string, object?>
        {
            ["ts"] = DateTime.UtcNow.ToString("o"),
            ["deviceId"] = DeviceId,
            ["source"] = "windows",
            ["type"] = type,
            ["app"] = app,
            ["title"] = title,
            ["durationMs"] = durationMs,
            ["meta"] = meta ?? new Dictionary<string, object?>(),
        });
        while (_pending.Count > 500) _pending.Dequeue();
    }

    public async Task FlushAsync()
    {
        if (string.IsNullOrWhiteSpace(Token) || _pending.Count == 0) return;
        var batch = new List<Dictionary<string, object?>>();
        while (_pending.Count > 0 && batch.Count < 40) batch.Add(_pending.Dequeue());
        using var req = new HttpRequestMessage(HttpMethod.Post, HubUrl.TrimEnd('/') + "/api/events");
        req.Headers.Add("X-Zenitor-Token", Token);
        req.Content = JsonContent.Create(new { token = Token, deviceId = DeviceId, kind = "windows", events = batch });
        try
        {
            var res = await _http.SendAsync(req);
            if (!res.IsSuccessStatusCode)
            {
                foreach (var item in batch) _pending.Enqueue(item);
            }
        }
        catch
        {
            foreach (var item in batch) _pending.Enqueue(item);
        }
    }

    public async Task<List<HubAction>> PollActionsAsync()
    {
        if (string.IsNullOrWhiteSpace(Token)) return new();
        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, HubUrl.TrimEnd('/') + "/api/actions?deviceId=" + Uri.EscapeDataString(DeviceId) + "&token=" + Uri.EscapeDataString(Token));
            req.Headers.Add("X-Zenitor-Token", Token);
            var res = await _http.SendAsync(req);
            if (!res.IsSuccessStatusCode) return new();
            var json = await res.Content.ReadFromJsonAsync<ActionResponse>();
            return json?.Actions ?? new();
        }
        catch
        {
            return new();
        }
    }

    public async Task AckAsync(string id)
    {
        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, HubUrl.TrimEnd('/') + "/api/actions/" + id + "/ack");
            req.Headers.Add("X-Zenitor-Token", Token);
            req.Content = JsonContent.Create(new { token = Token });
            await _http.SendAsync(req);
        }
        catch { /* ignore */ }
    }

    public sealed class ActionResponse
    {
        public List<HubAction> Actions { get; set; } = new();
    }

    public sealed class HubAction
    {
        public string Id { get; set; } = "";
        public string Title { get; set; } = "";
        public JsonElement Payload { get; set; }
    }
}
