using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Zenitor.Monitor;

internal static class LocalHub
{
    public const int Port = 8765;
    public static string LocalUrl => $"http://127.0.0.1:{Port}";
    private static readonly object Gate = new();
    private static readonly string DataDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Zenitor", "hub");
    private static readonly string StatePath = Path.Combine(DataDir, "state.json");
    private static readonly List<TcpListener> Listeners = new();
    private static HubState _state = new();
    public static string LastError { get; private set; } = "";
    public static bool Running { get; private set; }
    public static string WorkingUrl { get; private set; } = "";

    public static string Token
    {
        get { lock (Gate) return _state.Token; }
    }

    public static string[] PhoneUrls()
    {
        return HubClient.LanIps().Select(ip => $"http://{ip}:{Port}").ToArray();
    }

    public static bool Start()
    {
        lock (Gate)
        {
            if (Running) return true;
            try
            {
                Load();
                Listen();
            }
            catch (Exception err)
            {
                StopListeners();
                if (ProbeUrl(LocalUrl) || PhoneUrls().Any(ProbeUrl))
                {
                    Running = true;
                    LastError = "";
                    return true;
                }
                LastError = "Port 8765 could not start. " + err.Message;
                Log(LastError);
                return false;
            }

            Running = true;
            LastError = "";
            foreach (var listener in Listeners.ToArray())
            {
                var thread = new Thread(() => AcceptLoop(listener)) { IsBackground = true, Name = "ZenitorHub" };
                thread.Start();
            }
            Log("PC server listening on " + LocalUrl);
        }

        TryOpenFirewall();
        return true;
    }

    public static void Stop()
    {
        lock (Gate)
        {
            Running = false;
            WorkingUrl = "";
            StopListeners();
            Log("PC server stopped");
        }
    }

    public static bool SelfTest()
    {
        WorkingUrl = "";
        foreach (var url in new[] { LocalUrl }.Concat(PhoneUrls()))
        {
            if (!ProbeUrl(url)) continue;
            WorkingUrl = url;
            LastError = "";
            Log("PC server answered at " + url);
            return true;
        }
        LastError = "PC server started, but http://127.0.0.1:8765 did not answer. Open the PC Wi-Fi address with port 8765.";
        Log(LastError);
        return false;
    }

    public static string DashboardUrl()
    {
        if (!string.IsNullOrWhiteSpace(WorkingUrl)) return WorkingUrl;
        var lan = PhoneUrls();
        return lan.Length > 0 ? lan[0] : LocalUrl;
    }

    private static void Listen()
    {
        StopListeners();
        var ipv4 = new TcpListener(IPAddress.Any, Port);
        ipv4.Start();
        Listeners.Add(ipv4);
        try
        {
            var ipv6 = new TcpListener(IPAddress.IPv6Any, Port);
            ipv6.Server.DualMode = false;
            ipv6.Start();
            Listeners.Add(ipv6);
        }
        catch
        {
            /* IPv4 is enough for the browser and the phone */
        }
    }

    private static void StopListeners()
    {
        foreach (var listener in Listeners)
        {
            try { listener.Stop(); } catch { /* already stopped */ }
        }
        Listeners.Clear();
    }

    private static bool IsThisMachine(IPAddress? remote)
    {
        if (remote == null) return false;
        if (remote.IsIPv4MappedToIPv6) remote = remote.MapToIPv4();
        if (IPAddress.IsLoopback(remote)) return true;
        return HubClient.LanIps().Contains(remote.ToString());
    }

    private static bool ProbeUrl(string url)
    {
        try
        {
            using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(2) };
            var json = http.GetStringAsync(url.TrimEnd('/') + "/api/health").GetAwaiter().GetResult();
            return json.Contains("zenitor", StringComparison.OrdinalIgnoreCase);
        }
        catch
        {
            return false;
        }
    }

    private static void Log(string message)
    {
        try
        {
            Directory.CreateDirectory(DataDir);
            File.AppendAllText(Path.Combine(DataDir, "hub.log"), DateTime.Now.ToString("s") + " " + message + Environment.NewLine);
        }
        catch { /* logging must not stop the server */ }
    }

    private static void TryOpenFirewall()
    {
        try
        {
            var start = new System.Diagnostics.ProcessStartInfo
            {
                FileName = "netsh",
                Arguments = "advfirewall firewall add rule name=\"Zenitor PC Server 8765\" dir=in action=allow protocol=TCP localport=8765",
                CreateNoWindow = true,
                UseShellExecute = false,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
            };
            using var process = System.Diagnostics.Process.Start(start);
            process?.WaitForExit(4000);
        }
        catch
        {
            /* firewall rule needs Administrator; localhost still works */
        }
    }

    private static void AcceptLoop(TcpListener listener)
    {
        while (Running)
        {
            try
            {
                var client = listener.AcceptTcpClient();
                ThreadPool.QueueUserWorkItem(_ => Handle(client));
            }
            catch
            {
                if (!Running) return;
            }
        }
    }

    private static void Handle(TcpClient client)
    {
        using (client)
        using (var stream = client.GetStream())
        {
            try
            {
                client.ReceiveTimeout = 8000;
                client.SendTimeout = 8000;
                var request = ReadRequest(stream);
                if (request == null) return;
                var remote = ((IPEndPoint?)client.Client.RemoteEndPoint)?.Address;
                WriteResponse(stream, Route(request, remote));
            }
            catch
            {
                try { WriteResponse(stream, new HubResponse(500, "text/plain; charset=utf-8", "hub error")); } catch { /* client gone */ }
            }
        }
    }

    private static HubRequest? ReadRequest(NetworkStream stream)
    {
        var header = new MemoryStream();
        var buffer = new byte[1];
        while (header.Length < 16384)
        {
            var read = stream.Read(buffer, 0, 1);
            if (read <= 0) return null;
            header.WriteByte(buffer[0]);
            if (header.Length >= 4)
            {
                var bytes = header.GetBuffer();
                var n = (int)header.Length;
                if (bytes[n - 4] == 13 && bytes[n - 3] == 10 && bytes[n - 2] == 13 && bytes[n - 1] == 10) break;
            }
        }

        var text = Encoding.ASCII.GetString(header.ToArray());
        var lines = text.Split(new[] { "\r\n" }, StringSplitOptions.None);
        var parts = lines[0].Split(' ');
        if (parts.Length < 2) return null;
        var headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        for (var i = 1; i < lines.Length; i++)
        {
            var split = lines[i].IndexOf(':');
            if (split <= 0) continue;
            headers[lines[i][..split].Trim()] = lines[i][(split + 1)..].Trim();
        }

        var length = 0;
        if (headers.TryGetValue("Content-Length", out var rawLength)) int.TryParse(rawLength, out length);
        if (length < 0 || length > 1_000_000) return null;
        var body = new byte[length];
        var offset = 0;
        while (offset < length)
        {
            var read = stream.Read(body, offset, length - offset);
            if (read <= 0) break;
            offset += read;
        }

        return new HubRequest(parts[0].ToUpperInvariant(), parts[1], headers, Encoding.UTF8.GetString(body, 0, offset));
    }

    private static HubResponse Route(HubRequest request, IPAddress? remote)
    {
        if (request.Method == "OPTIONS") return new HubResponse(204, "text/plain; charset=utf-8", "");

        var target = request.Target.StartsWith("http://", StringComparison.OrdinalIgnoreCase) || request.Target.StartsWith("https://", StringComparison.OrdinalIgnoreCase)
            ? request.Target
            : "http://127.0.0.1" + (request.Target.StartsWith('/') ? request.Target : "/" + request.Target);
        var uri = new Uri(target);
        var path = uri.AbsolutePath;
        if (path == "/api/health") return Json(200, new { ok = true, name = "zenitor", paused = Snapshot().Paused });

        if (path == "/api/local-token" && request.Method == "GET")
        {
            if (IsThisMachine(remote)) return Json(200, new { token = Token });
            return Json(403, new { error = "local only" });
        }

        if (path.StartsWith("/download/", StringComparison.Ordinal)) return Download(path);

        if (path.StartsWith("/api/", StringComparison.Ordinal))
        {
            var body = ParseBody(request.Body);
            var queryToken = Query(uri, "token");
            if (path == "/api/state" && request.Method == "GET")
            {
                if (!Authed(request, body, queryToken)) return Json(401, new { error = "token required" });
                return Json(200, DashboardState());
            }

            if (!Authed(request, body, queryToken)) return Json(401, new { error = "token required" });

            if (path == "/api/pair" && request.Method == "POST") return Pair(body);
            if (path == "/api/events" && request.Method == "POST") return Events(body);
            if (path == "/api/actions" && request.Method == "GET") return Json(200, new { actions = Array.Empty<object>() });
            if (Regex.IsMatch(path, "^/api/actions/[^/]+/ack$") && request.Method == "POST") return Json(200, new { ok = true });
            if (path == "/api/pause" && request.Method == "POST")
            {
                lock (Gate)
                {
                    _state.Paused = body.TryGetProperty("paused", out var paused) && paused.ValueKind == JsonValueKind.True;
                    Save();
                    return Json(200, new { paused = _state.Paused });
                }
            }
            if (path == "/api/analyze" && request.Method == "POST") return Json(200, new { ok = true, proposals = Array.Empty<object>() });
            if (path == "/api/settings" && request.Method == "POST") return Json(200, new { settings = new { } });
            if (path == "/api/demo/seed" && request.Method == "POST") return Json(200, new { ok = true, state = DashboardState() });
            if (path == "/api/demo/reset" && request.Method == "POST") return Json(200, new { ok = true });
            return Json(404, new { error = "unknown api" });
        }

        return StaticFile(path);
    }

    private static HubResponse Pair(JsonElement body)
    {
        var deviceId = Text(body, "deviceId");
        if (string.IsNullOrWhiteSpace(deviceId)) return Json(400, new { error = "deviceId required" });
        lock (Gate)
        {
            var device = _state.Devices.TryGetValue(deviceId, out var existing) ? existing : new HubDevice();
            device.Kind = Text(body, "kind") ?? device.Kind;
            device.Name = Text(body, "name") ?? device.Name ?? deviceId;
            device.LastSeen = DateTime.UtcNow.ToString("o");
            if (body.TryGetProperty("lanIps", out var lanIps) && lanIps.ValueKind == JsonValueKind.Array)
            {
                device.LanIps = lanIps.EnumerateArray().Select(item => item.GetString() ?? "").Where(ip => ip.Length > 0).ToArray();
            }
            _state.Devices[deviceId] = device;
            _state.SampleMode = false;
            Save();
            return Json(200, new { ok = true, device });
        }
    }

    private static HubResponse Events(JsonElement body)
    {
        lock (Gate)
        {
            if (_state.Paused) return Json(200, new { ok = true, paused = true, accepted = 0 });
            var deviceId = Text(body, "deviceId");
            if (!string.IsNullOrWhiteSpace(deviceId))
            {
                var device = _state.Devices.TryGetValue(deviceId, out var existing) ? existing : new HubDevice { Kind = Text(body, "kind") ?? "unknown", Name = deviceId };
                device.LastSeen = DateTime.UtcNow.ToString("o");
                _state.Devices[deviceId] = device;
            }

            var accepted = 0;
            if (body.TryGetProperty("events", out var events) && events.ValueKind == JsonValueKind.Array)
            {
                foreach (var item in events.EnumerateArray())
                {
                    var clean = Sanitize(item, deviceId, Text(body, "kind"));
                    if (clean == null) continue;
                    _state.Events.Add(clean);
                    accepted++;
                }
            }
            if (_state.Events.Count > 20000) _state.Events.RemoveRange(0, _state.Events.Count - 20000);
            Save();
            return Json(200, new { ok = true, accepted });
        }
    }

    private static HubEvent? Sanitize(JsonElement raw, string? deviceId, string? kind)
    {
        var app = Text(raw, "app");
        var title = Text(raw, "title");
        var url = Text(raw, "url");
        if (!string.IsNullOrWhiteSpace(url))
        {
            var cut = url.IndexOfAny(new[] { '?', '#' });
            if (cut >= 0) url = url[..cut];
        }
        if (!string.IsNullOrWhiteSpace(title) && Regex.IsMatch(title, "password|passwd|token|secret|otp|2fa", RegexOptions.IgnoreCase))
        {
            title = "[redacted title]";
        }
        return new HubEvent
        {
            Id = Text(raw, "id") ?? Guid.NewGuid().ToString("n"),
            Ts = Text(raw, "ts") ?? DateTime.UtcNow.ToString("o"),
            DeviceId = Text(raw, "deviceId") ?? deviceId ?? "unknown",
            Source = Text(raw, "source") ?? kind ?? "unknown",
            Type = Text(raw, "type") ?? "heartbeat",
            App = app,
            Title = title,
            Url = url,
            DurationMs = raw.TryGetProperty("durationMs", out var duration) && duration.TryGetInt32(out var ms) ? Math.Max(0, ms) : 0,
        };
    }

    private static object DashboardState()
    {
        lock (Gate)
        {
            var since = DateTime.UtcNow.AddHours(-24);
            var recent = _state.Events.Where(item => DateTime.TryParse(item.Ts, out var ts) && ts.ToUniversalTime() >= since).ToList();
            var focus = recent.Sum(item => (long)item.DurationMs);
            var hours = new long[24];
            var apps = new Dictionary<string, long>(StringComparer.OrdinalIgnoreCase);
            var hosts = new Dictionary<string, long>(StringComparer.OrdinalIgnoreCase);
            foreach (var item in recent)
            {
                if (DateTime.TryParse(item.Ts, out var ts)) hours[ts.ToLocalTime().Hour] += Math.Max(item.DurationMs, 0);
                if (!string.IsNullOrWhiteSpace(item.App)) apps[item.App] = apps.GetValueOrDefault(item.App) + Math.Max(item.DurationMs, 1000);
                var host = HostOf(item.Url);
                if (host != null) hosts[host] = hosts.GetValueOrDefault(host) + Math.Max(item.DurationMs, 1000);
            }
            var peak = 0;
            for (var i = 1; i < hours.Length; i++) if (hours[i] > hours[peak]) peak = i;
            var lan = PhoneUrls();
            return new
            {
                paused = _state.Paused,
                sampleMode = _state.SampleMode,
                token = _state.Token,
                lanUrls = lan,
                phoneHubUrls = lan,
                hubLocation = new { platform = "win32", cloudHub = false, lanUrls = lan, cloudOnly = false },
                settings = new { analyzeHourLocal = 21, trialHours = 24, idleSeconds = 90, redactTitles = false },
                devices = _state.Devices,
                summary = new
                {
                    eventCount = recent.Count,
                    focusMs = focus,
                    distractionMs = 0,
                    peakHour = peak,
                    topApps = Top(apps),
                    topHosts = Top(hosts),
                },
                automations = Array.Empty<object>(),
                reports = Array.Empty<object>(),
                recentEvents = _state.Events.TakeLast(80).Reverse().ToArray(),
                pendingActions = Array.Empty<object>(),
                eventCount = _state.Events.Count,
            };
        }
    }

    private static object[] Top(Dictionary<string, long> map)
    {
        return map.OrderByDescending(pair => pair.Value).Take(8).Select(pair => new object[] { pair.Key, pair.Value }).ToArray();
    }

    private static string? HostOf(string? url)
    {
        if (string.IsNullOrWhiteSpace(url)) return null;
        return Uri.TryCreate(url, UriKind.Absolute, out var uri) ? uri.Host : null;
    }

    private static HubResponse Download(string path)
    {
        var name = path["/download/".Length..];
        var allowed = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "Zenitor.zip", "Zenitor.exe", "zenitor-android.apk", "zenitor-zen.xpi",
        };
        if (!allowed.Contains(name)) return new HubResponse(404, "text/plain; charset=utf-8", "not found");
        foreach (var dir in new[] { AppContext.BaseDirectory, Path.Combine(AppContext.BaseDirectory, "dist") })
        {
            var file = Path.Combine(dir, name);
            if (!File.Exists(file)) continue;
            var type = name.EndsWith(".zip", StringComparison.OrdinalIgnoreCase) ? "application/zip"
                : name.EndsWith(".apk", StringComparison.OrdinalIgnoreCase) ? "application/vnd.android.package-archive"
                : name.EndsWith(".xpi", StringComparison.OrdinalIgnoreCase) ? "application/x-xpinstall"
                : "application/octet-stream";
            return new HubResponse(200, type, File.ReadAllBytes(file)) { FileName = name };
        }
        return new HubResponse(404, "text/plain; charset=utf-8", "file not found next to Zenitor.exe");
    }

    private static HubResponse StaticFile(string path)
    {
        var name = path == "/" ? "index.html" : path.TrimStart('/');
        if (name.Contains("..", StringComparison.Ordinal) || name.Contains('\\') || name.Contains('/')) return new HubResponse(404, "text/plain; charset=utf-8", "not found");
        var resource = "dashboard." + name;
        using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(resource);
        if (stream == null) return new HubResponse(404, "text/plain; charset=utf-8", "not found");
        using var memory = new MemoryStream();
        stream.CopyTo(memory);
        var type = name.EndsWith(".css") ? "text/css; charset=utf-8"
            : name.EndsWith(".js") ? "text/javascript; charset=utf-8"
            : name.EndsWith(".svg") ? "image/svg+xml"
            : "text/html; charset=utf-8";
        return new HubResponse(200, type, memory.ToArray());
    }

    private static bool Authed(HubRequest request, JsonElement body, string? queryToken)
    {
        var header = request.Headers.TryGetValue("X-Zenitor-Token", out var value) ? value : "";
        var bodyToken = Text(body, "token") ?? "";
        var token = Token;
        return header == token || bodyToken == token || queryToken == token;
    }

    private static JsonElement ParseBody(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return JsonDocument.Parse("{}").RootElement.Clone();
        try { return JsonDocument.Parse(raw).RootElement.Clone(); }
        catch { return JsonDocument.Parse("{}").RootElement.Clone(); }
    }

    private static string? Text(JsonElement body, string name)
    {
        return body.ValueKind == JsonValueKind.Object && body.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString()
            : null;
    }

    private static string? Query(Uri uri, string name)
    {
        var query = uri.Query.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries);
        foreach (var part in query)
        {
            var split = part.Split('=', 2);
            if (split.Length == 2 && Uri.UnescapeDataString(split[0]) == name) return Uri.UnescapeDataString(split[1]);
        }
        return null;
    }

    private static HubState Snapshot()
    {
        lock (Gate) return _state;
    }

    private static void Load()
    {
        Directory.CreateDirectory(DataDir);
        try
        {
            var loaded = JsonSerializer.Deserialize<HubState>(File.ReadAllText(StatePath), JsonOptions());
            if (loaded != null && !string.IsNullOrWhiteSpace(loaded.Token))
            {
                _state = loaded;
                _state.Devices ??= new Dictionary<string, HubDevice>();
                _state.Events ??= new List<HubEvent>();
                return;
            }
        }
        catch { /* first run */ }

        _state = new HubState { Token = Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(16)).ToLowerInvariant() };
        Save();
    }

    private static void Save()
    {
        Directory.CreateDirectory(DataDir);
        var tmp = StatePath + ".tmp";
        File.WriteAllText(tmp, JsonSerializer.Serialize(_state, JsonOptions()));
        File.Copy(tmp, StatePath, true);
        File.Delete(tmp);
    }

    private static JsonSerializerOptions JsonOptions() => new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        WriteIndented = true,
    };

    private static HubResponse Json(int status, object value)
    {
        return new HubResponse(status, "application/json; charset=utf-8", JsonSerializer.Serialize(value, JsonOptions()));
    }

    private static void WriteResponse(NetworkStream stream, HubResponse response)
    {
        var payload = response.Bytes;
        var disposition = string.IsNullOrEmpty(response.FileName) ? "" : $"Content-Disposition: attachment; filename=\"{response.FileName}\"\r\n";
        var header = $"HTTP/1.1 {response.Status} {Reason(response.Status)}\r\nContent-Type: {response.ContentType}\r\nContent-Length: {payload.Length}\r\n{disposition}Access-Control-Allow-Origin: *\r\nAccess-Control-Allow-Headers: Content-Type, X-Zenitor-Token\r\nAccess-Control-Allow-Methods: GET,POST,OPTIONS\r\nConnection: close\r\n\r\n";
        var head = Encoding.ASCII.GetBytes(header);
        stream.Write(head, 0, head.Length);
        stream.Write(payload, 0, payload.Length);
    }

    private static string Reason(int status) => status switch
    {
        200 => "OK",
        204 => "No Content",
        400 => "Bad Request",
        401 => "Unauthorized",
        403 => "Forbidden",
        404 => "Not Found",
        _ => "Error",
    };

    private sealed record HubRequest(string Method, string Target, Dictionary<string, string> Headers, string Body);

    private sealed class HubResponse
    {
        public HubResponse(int status, string contentType, string text) : this(status, contentType, Encoding.UTF8.GetBytes(text)) { }
        public HubResponse(int status, string contentType, byte[] bytes)
        {
            Status = status;
            ContentType = contentType;
            Bytes = bytes;
        }
        public int Status { get; }
        public string ContentType { get; }
        public byte[] Bytes { get; }
        public string FileName { get; set; } = "";
    }

    private sealed class HubState
    {
        public string Token { get; set; } = "";
        public bool Paused { get; set; }
        public bool SampleMode { get; set; }
        public Dictionary<string, HubDevice> Devices { get; set; } = new();
        public List<HubEvent> Events { get; set; } = new();
    }

    private sealed class HubDevice
    {
        public string Kind { get; set; } = "unknown";
        public string Name { get; set; } = "";
        public string LastSeen { get; set; } = "";
        public string[]? LanIps { get; set; }
    }

    private sealed class HubEvent
    {
        public string Id { get; set; } = "";
        public string Ts { get; set; } = "";
        public string DeviceId { get; set; } = "";
        public string Source { get; set; } = "";
        public string Type { get; set; } = "";
        public string? App { get; set; }
        public string? Title { get; set; }
        public string? Url { get; set; }
        public int DurationMs { get; set; }
    }
}
