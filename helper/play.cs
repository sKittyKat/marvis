// Presses keys and mouse buttons in the game in front, and watches parts of its
// picture so that a reaction doesn't wait for an AI. Marvis starts it, sends one
// request per line and reads one answer per line. It opens no connection and
// saves nothing. What it presses is ordinary Windows input that any program can
// see as such, and it never touches a game's files or memory. A game with
// anti-cheat gets nothing from it but single spoken commands, and those only
// when the person has turned that on.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;

static class Play
{
    class Problem : Exception
    {
        public Problem(string text) : base(text) { }
    }
    class Act
    {
        public string Do;
        public ushort[] Keys;
        public int Button, Ms, X, Y;
    }
    class Rule
    {
        public string Name, See;
        public double X, Y, W, H;
        public int R, G, B, Near, Every;
        public double Share;
        public Act[] Then;
        public byte[] Before;
        public bool Was;
        public long Last = -100000;
        public int Times;
    }

    static readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 32000000 };
    static readonly object output = new object(), input = new object();
    static readonly Stopwatch clock = Stopwatch.StartNew();
    static StreamWriter writer;
    // What Marvis holds down now, and when it last let go of something.
    static readonly HashSet<int> down = new HashSet<int>();
    static readonly Dictionary<int, long> let = new Dictionary<int, long>();
    static long beat;
    static IntPtr game;
    // Playing by itself, rather than one spoken command.
    static volatile bool alone;
    static volatile int turn;
    static List<Rule> rules = new List<Rule>();
    static long rulesEnd;

    static void Main()
    {
        try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch { }
        timeBeginPeriod(1);
        // A game can keep every core busy. This needs next to nothing, but at once.
        try { Process.GetCurrentProcess().PriorityClass = ProcessPriorityClass.High; } catch { }
        var utf8 = new UTF8Encoding(false);
        writer = new StreamWriter(Console.OpenStandardOutput(), utf8) { AutoFlush = true };
        var reader = new StreamReader(Console.OpenStandardInput(), utf8);
        AppDomain.CurrentDomain.ProcessExit += (s, e) => Free();
        new Thread(Watch) { IsBackground = true, Priority = ThreadPriority.AboveNormal }.Start();
        new Thread(Mind) { IsBackground = true }.Start();
        string text;
        while ((text = reader.ReadLine()) != null)
        {
            beat = clock.ElapsedMilliseconds;
            var line = text;
            new Thread(() => Handle(line)) { IsBackground = true, Priority = ThreadPriority.AboveNormal }.Start();
        }
        Free();
        Environment.Exit(0);
    }
    static void Handle(string line)
    {
        object id = null;
        Dictionary<string, object> answer;
        try
        {
            var r = json.Deserialize<Dictionary<string, object>>(line);
            id = r["id"];
            answer = Run(r) ?? new Dictionary<string, object>();
        }
        catch (Problem e) { answer = Map("error", e.Message); }
        catch (Exception e) { answer = Map("error", "Windows couldn’t do that (" + e.GetType().Name + ": " + e.Message + ")."); }
        answer["id"] = id;
        Say(answer);
    }
    static void Say(Dictionary<string, object> what)
    {
        var said = json.Serialize(what);
        lock (output) writer.WriteLine(said);
    }
    static Dictionary<string, object> Map(params object[] pairs)
    {
        var map = new Dictionary<string, object>();
        for (var i = 0; i < pairs.Length; i += 2) map[(string)pairs[i]] = pairs[i + 1];
        return map;
    }
    static string S(Dictionary<string, object> r, string key)
    {
        object v;
        return r.TryGetValue(key, out v) && v != null ? v.ToString() : null;
    }
    static double D(Dictionary<string, object> r, string key, double other)
    {
        object v;
        return r.TryGetValue(key, out v) && v != null ? Convert.ToDouble(v) : other;
    }
    static int N(Dictionary<string, object> r, string key, int other, int least, int most)
    {
        return (int)Math.Max(least, Math.Min(most, D(r, key, other)));
    }
    static bool B(Dictionary<string, object> r, string key)
    {
        object v;
        return r.TryGetValue(key, out v) && v is bool && (bool)v;
    }
    static IEnumerable<Dictionary<string, object>> L(Dictionary<string, object> r, string key)
    {
        object v;
        if (!r.TryGetValue(key, out v) || !(v is IEnumerable) || v is string) return new Dictionary<string, object>[0];
        return ((IEnumerable)v).OfType<Dictionary<string, object>>();
    }

    static Dictionary<string, object> Run(Dictionary<string, object> r)
    {
        switch (S(r, "op"))
        {
            case "ready":
            case "beat": return null;
            case "front": return About(GetForegroundWindow());
            case "about": return About(Window(r));
            case "do": return Do(r);
            case "watch": return React(r);
            case "see": try { return See(r); } finally { Drop(); }
            case "print": try { return Glance(r); } finally { Drop(); }
            case "stop": End(); return null;
        }
        throw new Problem("Unknown request");
    }
    static IntPtr Window(Dictionary<string, object> r)
    {
        object v;
        var h = r.TryGetValue("window", out v) && v != null ? new IntPtr(Convert.ToInt64(v)) : GetForegroundWindow();
        if (h == IntPtr.Zero || !IsWindow(h)) throw new Problem("That window is closed.");
        return h;
    }

    // ---- Which game it is

    static Dictionary<string, object> About(IntPtr h)
    {
        if (h == IntPtr.Zero) return Map("window", 0);
        var path = Shield.PathOf(h);
        var title = new StringBuilder(160);
        GetWindowText(h, title, title.Capacity);
        var box = Client(h);
        var m = new MONITORINFO { Size = Marshal.SizeOf(typeof(MONITORINFO)) };
        GetMonitorInfo(MonitorFromWindow(h, 2), ref m);
        var full = box.L <= m.Monitor.L && box.T <= m.Monitor.T && box.R >= m.Monitor.R && box.B >= m.Monitor.B;
        uint pid;
        GetWindowThreadProcessId(h, out pid);
        return Map("window", h.ToInt64(), "pid", (int)pid, "path", path, "exe", Path.GetFileNameWithoutExtension(path), "title", title.ToString(),
            "x", box.L, "y", box.T, "w", box.R - box.L, "h", box.B - box.T, "full", full, "guarded", Shield.Of(path));
    }
    // What this window may get. Playing by itself is out of the question with
    // anti-cheat, whatever the settings say.
    static void Allow(IntPtr window, bool spoken, bool risk)
    {
        if (Shield.Of(Shield.PathOf(window)) == null) return;
        if (!spoken) throw new Problem("This game has anti-cheat or is played online against others, so Marvis doesn’t play it by itself.");
        if (!risk) throw new Problem("guarded");
    }

    // ---- Pressing

    static readonly Dictionary<string, ushort> codes = new Dictionary<string, ushort>
    {
        { "ctrl", 0xA2 }, { "control", 0xA2 }, { "shift", 0xA0 }, { "alt", 0xA4 }, { "enter", 13 }, { "return", 13 }, { "tab", 9 }, { "capslock", 20 },
        { "escape", 27 }, { "esc", 27 }, { "space", 32 }, { "backspace", 8 }, { "delete", 46 }, { "insert", 45 },
        { "home", 36 }, { "end", 35 }, { "pageup", 33 }, { "pagedown", 34 }, { "left", 37 }, { "up", 38 }, { "right", 39 },
        { "down", 40 }, { ",", 188 }, { ".", 190 }, { "/", 191 }, { "-", 189 }, { "=", 187 }, { "[", 219 }, { "]", 221 },
        { ";", 186 }, { "'", 222 }, { "`", 192 }, { "\\", 220 },
    };
    static readonly HashSet<int> far = new HashSet<int> { 33, 34, 35, 36, 37, 38, 39, 40, 45, 46 };
    static ushort Code(string key)
    {
        ushort code;
        key = key.Trim().ToLowerInvariant();
        if (codes.TryGetValue(key, out code)) return code;
        if (Regex.IsMatch(key, "^[a-z0-9]$")) return char.ToUpperInvariant(key[0]);
        var f = Regex.Match(key, "^f(\\d{1,2})$");
        if (f.Success && int.Parse(f.Groups[1].Value) >= 1 && int.Parse(f.Groups[1].Value) <= 12) return (ushort)(111 + int.Parse(f.Groups[1].Value));
        var pad = Regex.Match(key, "^num(\\d)$");
        if (pad.Success) return (ushort)(96 + int.Parse(pad.Groups[1].Value));
        throw new Problem("Unknown key “" + key + "”.");
    }
    static int Button(string name)
    {
        switch (name ?? "left")
        {
            case "left": return 1;
            case "right": return 2;
            case "middle": return 4;
            case "back": return 5;
            case "forward": return 6;
        }
        throw new Problem("Unknown mouse button.");
    }
    static Act Read(Dictionary<string, object> r)
    {
        var act = new Act { Do = S(r, "do") ?? "tap", Ms = N(r, "ms", -1, -1, 20000), X = N(r, "x", int.MinValue, int.MinValue, 1000000), Y = N(r, "y", int.MinValue, int.MinValue, 1000000) };
        switch (act.Do)
        {
            case "tap":
            case "hold":
            case "release":
                var key = S(r, "key");
                if (key == null && act.Do == "release") break;
                if (key == null) throw new Problem("Which key?");
                if (Regex.IsMatch(key, "^(left|right|middle|back|forward) (mouse|click|button)$")) act.Button = Button(key.Split(' ')[0]);
                else act.Keys = (key.Length > 1 ? key.Split('+') : new[] { key }).Select(Code).ToArray();
                // Closing the game or leaving it isn't playing.
                if (act.Keys != null && act.Keys.Contains((ushort)0xA4) && act.Keys.Any(k => k == 115 || k == 9)) throw new Problem("That would leave the game.");
                break;
            case "click": act.Button = Button(S(r, "key")); break;
            case "look": case "point": case "wheel": case "wait": break;
            default: throw new Problem("Unknown action “" + act.Do + "”.");
        }
        return act;
    }
    static bool Ours(IntPtr window)
    {
        var front = GetForegroundWindow();
        if (front == window) return true;
        uint a, b;
        GetWindowThreadProcessId(front, out a);
        GetWindowThreadProcessId(window, out b);
        return front != IntPtr.Zero && a == b;
    }
    static void Send(INPUT one)
    {
        if (SendInput(1, new[] { one }, Marshal.SizeOf(typeof(INPUT))) != 1)
            throw new Problem("Windows didn’t let Marvis press anything there. That game may run as administrator.");
    }
    // Games go by the scan code, others by the key, so it gets both.
    static void Key(int code, bool press)
    {
        lock (input)
        {
            if (press) { if (!Ours(game)) throw new Problem("The game isn’t in front any more, so nothing was pressed."); down.Add(code); }
            else { down.Remove(code); let[code] = clock.ElapsedMilliseconds; }
            if (code < 8)
            {
                uint flag = code == 1 ? 2u : code == 2 ? 8u : code == 4 ? 0x20u : 0x80u;
                Send(new INPUT { Type = 0, Mouse = new MOUSEINPUT { Flags = press ? flag : flag * 2, Data = code == 5 ? 1u : code == 6 ? 2u : 0u } });
            }
            else Send(new INPUT { Type = 1, Key = new KEYBDINPUT { Code = (ushort)code, Scan = (ushort)MapVirtualKey((uint)code, 0), Flags = (press ? 0u : 2u) | (far.Contains(code) ? 1u : 0u) } });
        }
    }
    static void Free()
    {
        int[] all;
        lock (input) all = down.ToArray();
        foreach (var code in all) try { Key(code, false); } catch { }
    }
    static void End()
    {
        turn++;
        alone = false;
        lock (rules) rules.Clear();
        Free();
    }
    static void Rest(int ms, int mine)
    {
        var end = clock.ElapsedMilliseconds + ms;
        for (long left; (left = end - clock.ElapsedMilliseconds) > 0; Thread.Sleep((int)Math.Min(left, 10)))
        {
            if (mine != turn) throw new Problem("Stopped.");
            if (!Ours(game)) { End(); throw new Problem("The game isn’t in front any more, so it stopped."); }
        }
    }
    static void Perform(Act act, int mine)
    {
        if (mine != turn) throw new Problem("Stopped.");
        switch (act.Do)
        {
            case "tap":
            case "click":
                if (act.X != int.MinValue && act.Do == "click") Point(act.X, act.Y);
                var all = act.Keys != null ? act.Keys.Select(k => (int)k).ToArray() : new[] { act.Button };
                // Games look at the keys once a frame, so a press lasts a few frames.
                foreach (var k in all) Key(k, true);
                try { Rest(act.Ms < 0 ? 55 : act.Ms, mine); }
                finally { foreach (var k in all.Reverse()) Key(k, false); }
                break;
            case "hold":
                foreach (var k in act.Keys != null ? act.Keys.Select(k => (int)k).ToArray() : new[] { act.Button }) Key(k, true);
                break;
            case "release":
                if (act.Keys == null && act.Button == 0) Free();
                else foreach (var k in act.Keys != null ? act.Keys.Select(k => (int)k).ToArray() : new[] { act.Button }) Key(k, false);
                break;
            case "look":
                // The camera turns with how far the mouse moves, in small steps as a hand does.
                int x = act.X == int.MinValue ? 0 : act.X, y = act.Y == int.MinValue ? 0 : act.Y, ms = act.Ms < 0 ? 120 : act.Ms, steps = Math.Max(1, ms / 8), sx = 0, sy = 0;
                for (var i = 1; i <= steps; i++)
                {
                    int nx = (int)((long)x * i / steps), ny = (int)((long)y * i / steps);
                    if (!Ours(game)) throw new Problem("The game isn’t in front any more, so it stopped.");
                    Send(new INPUT { Type = 0, Mouse = new MOUSEINPUT { X = nx - sx, Y = ny - sy, Flags = 1 } });
                    sx = nx; sy = ny;
                    Rest(8, mine);
                }
                break;
            case "point": Point(act.X, act.Y); break;
            case "wheel":
                if (!Ours(game)) throw new Problem("The game isn’t in front any more, so it stopped.");
                Send(new INPUT { Type = 0, Mouse = new MOUSEINPUT { Data = unchecked((uint)((act.Y == int.MinValue ? -1 : Math.Max(-20, Math.Min(20, act.Y))) * 120)), Flags = 0x800 } });
                break;
            case "wait": Rest(act.Ms < 0 ? 200 : act.Ms, mine); break;
        }
    }
    // Places are from 0 to 1000 across the picture of the game.
    static void Point(int x, int y)
    {
        if (x == int.MinValue || y == int.MinValue) throw new Problem("Where? Give x and y.");
        if (!Ours(game)) throw new Problem("The game isn’t in front any more, so it stopped.");
        var box = Client(game);
        SetCursorPos(box.L + (int)((box.R - box.L - 1) * (long)Math.Max(0, Math.Min(1000, x)) / 1000), box.T + (int)((box.B - box.T - 1) * (long)Math.Max(0, Math.Min(1000, y)) / 1000));
        // Many games take the mouse only when it moves.
        Send(new INPUT { Type = 0, Mouse = new MOUSEINPUT { X = 1, Flags = 1 } });
        Send(new INPUT { Type = 0, Mouse = new MOUSEINPUT { X = -1, Flags = 1 } });
        Thread.Sleep(12);
    }
    static Dictionary<string, object> Do(Dictionary<string, object> r)
    {
        var started = clock.Elapsed.TotalMilliseconds;
        var window = Window(r);
        var spoken = B(r, "spoken");
        Allow(window, spoken, B(r, "risk"));
        var acts = L(r, "acts").Select(Read).ToArray();
        if (acts.Length == 0) return null;
        // One key for each thing said. More than that would be playing by itself.
        if (Shield.Of(Shield.PathOf(window)) != null && (acts.Count(a => a.Do != "release") > 1 || acts.Any(a => a.Do == "look" || a.Do == "point")))
            throw new Problem("This game has anti-cheat, so it gets one key at a time.");
        if (!Ours(window)) throw new Problem("The game isn’t in front, so nothing was pressed.");
        game = window;
        if (!spoken) alone = true;
        var mine = turn;
        foreach (var act in acts) Perform(act, mine);
        return Map("ms", Math.Round(clock.Elapsed.TotalMilliseconds - started, 1));
    }

    // ---- Reacting

    static Dictionary<string, object> React(Dictionary<string, object> r)
    {
        var window = Window(r);
        Allow(window, false, false);
        var next = new List<Rule>();
        foreach (var one in L(r, "rules").Take(12))
        {
            var hex = Regex.Match(S(one, "colour") ?? "", "^#?([0-9a-fA-F]{6})$");
            var rgb = hex.Success ? Convert.ToInt32(hex.Groups[1].Value, 16) : 0;
            var rule = new Rule
            {
                Name = S(one, "name") ?? "rule " + (next.Count + 1), See = S(one, "see") ?? "change",
                X = D(one, "x", 0), Y = D(one, "y", 0), W = Math.Max(1, D(one, "w", 20)), H = Math.Max(1, D(one, "h", 20)),
                R = rgb >> 16, G = rgb >> 8 & 255, B = rgb & 255, Near = N(one, "near", 40, 4, 200), Every = N(one, "every", 150, 20, 60000),
                Share = Math.Max(0.2, Math.Min(100, D(one, "share", 4))) / 100, Then = L(one, "then").Take(8).Select(Read).ToArray(),
            };
            if (!Regex.IsMatch(rule.See, "^(?:colour|no colour|change)$")) throw new Problem("see is colour, no colour or change.");
            if (rule.See != "change" && !hex.Success) throw new Problem("Give the colour as #rrggbb.");
            if (rule.Then.Length == 0) throw new Problem("What should happen then?");
            next.Add(rule);
        }
        var said = Fired();
        if (next.Count > 0 && !Ours(window)) throw new Problem("The game isn’t in front.");
        game = window;
        alone = true;
        lock (rules) { rules.Clear(); rules.AddRange(next); }
        rulesEnd = clock.ElapsedMilliseconds + N(r, "ms", 15000, 100, 60000);
        return Map("before", said);
    }
    static Dictionary<string, object> Fired()
    {
        lock (rules) return rules.GroupBy(x => x.Name).ToDictionary(g => g.Key, g => (object)g.Sum(x => x.Times));
    }
    static void Watch()
    {
        for (; ; )
        {
            Rule[] now;
            lock (rules) now = rules.ToArray();
            if (now.Length == 0) { Thread.Sleep(15); continue; }
            var mine = turn;
            try
            {
                if (clock.ElapsedMilliseconds > rulesEnd) { lock (rules) rules.Clear(); continue; }
                if (!Ours(game)) { End(); Say(Map("event", "left")); continue; }
                var box = Client(game);
                double w = box.R - box.L, h = box.B - box.T;
                var from = clock.ElapsedMilliseconds;
                foreach (var rule in now)
                {
                    int rw = Math.Max(2, Math.Min(400, (int)(rule.W * w / 1000))), rh = Math.Max(2, Math.Min(400, (int)(rule.H * h / 1000)));
                    var px = Grab(box.L + (int)(rule.X * w / 1000), box.T + (int)(rule.Y * h / 1000), rw, rh);
                    var hits = 0;
                    if (rule.See == "change")
                    {
                        if (rule.Before != null && rule.Before.Length == px.Length)
                            for (var i = 0; i < px.Length; i += 4) if (Math.Abs(px[i] - rule.Before[i]) + Math.Abs(px[i + 1] - rule.Before[i + 1]) + Math.Abs(px[i + 2] - rule.Before[i + 2]) > rule.Near) hits++;
                        rule.Before = px;
                    }
                    else for (var i = 0; i < px.Length; i += 4) if (Math.Abs(px[i] - rule.B) <= rule.Near && Math.Abs(px[i + 1] - rule.G) <= rule.Near && Math.Abs(px[i + 2] - rule.R) <= rule.Near) hits++;
                    var share = hits / (px.Length / 4.0);
                    var is_ = rule.See == "no colour" ? share < rule.Share : share >= rule.Share;
                    var at = clock.ElapsedMilliseconds;
                    if (!is_ || at - rule.Last < rule.Every) continue;
                    rule.Last = at;
                    rule.Times++;
                    foreach (var act in rule.Then) Perform(act, mine);
                }
                var took = clock.ElapsedMilliseconds - from;
                if (took < 8) Thread.Sleep((int)(8 - took));
            }
            catch (Problem e)
            {
                if (mine == turn) { End(); Say(Map("event", "left", "text", e.Message)); }
            }
            catch { Thread.Sleep(30); }
        }
    }
    // Lets go of everything when the person leaves the game or presses something
    // themself, and when Marvis has gone quiet.
    static void Mind()
    {
        for (; ; Thread.Sleep(25))
        {
            try
            {
                var now = clock.ElapsedMilliseconds;
                bool any;
                lock (input) any = down.Count > 0;
                if (!any && !alone) continue;
                if (now - beat > 6000) { End(); continue; }
                if (!Ours(game)) { End(); Say(Map("event", "left")); continue; }
                if (!alone) continue;
                for (var code = 1; code < 255; code++)
                {
                    if (code == 3 || code == 16 || code == 17 || code == 18 || (GetAsyncKeyState(code) & 0x8000) == 0) continue;
                    lock (input)
                    {
                        long when;
                        if (down.Contains(code) || (let.TryGetValue(code, out when) && now - when < 250)) continue;
                    }
                    End();
                    Say(Map("event", "taken"));
                    break;
                }
            }
            catch { }
        }
    }

    // ---- Seeing

    static RECT Client(IntPtr h)
    {
        RECT c;
        GetClientRect(h, out c);
        var p = new POINT();
        ClientToScreen(h, ref p);
        return new RECT { L = p.X, T = p.Y, R = p.X + c.R, B = p.Y + c.B };
    }
    [ThreadStatic] static IntPtr canvas, bitmap, bits;
    [ThreadStatic] static int cw, ch;
    static byte[] Grab(int x, int y, int w, int h)
    {
        var screen = GetDC(IntPtr.Zero);
        try
        {
            if (canvas == IntPtr.Zero) canvas = CreateCompatibleDC(screen);
            if (cw != w || ch != h)
            {
                var head = new BITMAPINFOHEADER { Size = 40, Width = w, Height = -h, Planes = 1, Bits = 32 };
                var made = CreateDIBSection(screen, ref head, 0, out bits, IntPtr.Zero, 0);
                var old = SelectObject(canvas, made);
                if (bitmap != IntPtr.Zero) DeleteObject(bitmap);
                bitmap = made;
                cw = w; ch = h;
            }
            if (!BitBlt(canvas, 0, 0, w, h, screen, x, y, 0x00CC0020)) throw new Problem("The game’s picture can’t be read.");
            GdiFlush();
            var px = new byte[w * h * 4];
            Marshal.Copy(bits, px, 0, px.Length);
            return px;
        }
        finally { ReleaseDC(IntPtr.Zero, screen); }
    }
    // Each request has a thread of its own, which has to leave nothing behind.
    static void Drop()
    {
        if (canvas != IntPtr.Zero) DeleteDC(canvas);
        if (bitmap != IntPtr.Zero) DeleteObject(bitmap);
        canvas = bitmap = bits = IntPtr.Zero;
        cw = ch = 0;
    }
    // What a picture looks like in 24 by 14 cells, 4 bits a colour. Enough to tell
    // whether the game is where it was before, and nobody could read it.
    static string Print(byte[] px, int w, int h)
    {
        const int across = 24, down = 14;
        var half = new byte[across * down * 3];
        for (var cy = 0; cy < down; cy++)
            for (var cx = 0; cx < across; cx++)
            {
                int l = cx * w / across, t = cy * h / down, right = Math.Max(l + 1, (cx + 1) * w / across), b = Math.Max(t + 1, (cy + 1) * h / down);
                int sx = Math.Max(1, (right - l) / 12), sy = Math.Max(1, (b - t) / 12);
                long red = 0, green = 0, blue = 0, n = 0;
                for (var y = t; y < b && y < h; y += sy)
                    for (var x = l; x < right && x < w; x += sx)
                    {
                        var i = (y * w + x) * 4;
                        blue += px[i]; green += px[i + 1]; red += px[i + 2]; n++;
                    }
                var at = (cy * across + cx) * 3;
                if (n == 0) continue;
                half[at] = (byte)(red / n >> 4); half[at + 1] = (byte)(green / n >> 4); half[at + 2] = (byte)(blue / n >> 4);
            }
        var whole = new byte[half.Length / 2];
        for (var i = 0; i < whole.Length; i++) whole[i] = (byte)(half[2 * i] << 4 | half[2 * i + 1]);
        return Convert.ToBase64String(whole);
    }
    static Dictionary<string, object> Glance(Dictionary<string, object> r)
    {
        var window = Window(r);
        Allow(window, false, false);
        if (!Ours(window)) throw new Problem("The game isn’t in front.");
        var box = Client(window);
        int w = box.R - box.L, h = box.B - box.T;
        if (w < 48 || h < 28) throw new Problem("The game’s window is too small to see.");
        return Map("print", Print(Grab(box.L, box.T, w, h), w, h));
    }
    static Dictionary<string, object> See(Dictionary<string, object> r)
    {
        var window = Window(r);
        Allow(window, false, false);
        if (!Ours(window)) throw new Problem("The game isn’t in front.");
        var box = Client(window);
        int w = box.R - box.L, h = box.B - box.T;
        if (w < 8 || h < 8) throw new Problem("The game’s window is too small to see.");
        var px = Grab(box.L, box.T, w, h);
        long light = 0;
        for (var i = 0; i < px.Length; i += 4 * 997) light += px[i] + px[i + 1] + px[i + 2];
        var wide = Math.Min(w, N(r, "width", 960, 200, 1600));
        var tall = Math.Max(1, (int)((long)h * wide / w));
        var pin = GCHandle.Alloc(px, GCHandleType.Pinned);
        try
        {
            using (var whole = new Bitmap(w, h, w * 4, PixelFormat.Format32bppRgb, pin.AddrOfPinnedObject()))
            using (var small = new Bitmap(wide, tall, PixelFormat.Format24bppRgb))
            using (var to = new MemoryStream())
            {
                using (var g = Graphics.FromImage(small))
                {
                    g.InterpolationMode = InterpolationMode.Bilinear;
                    g.DrawImage(whole, new Rectangle(0, 0, wide, tall), 0, 0, w, h, GraphicsUnit.Pixel);
                }
                var codec = ImageCodecInfo.GetImageEncoders().First(x => x.MimeType == "image/jpeg");
                var how = new EncoderParameters(1);
                how.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 72L);
                small.Save(to, codec, how);
                return Map("jpeg", Convert.ToBase64String(to.ToArray()), "w", w, "h", h, "black", light == 0, "fired", Fired(), "print", w < 48 || h < 28 ? null : Print(px, w, h));
            }
        }
        finally { pin.Free(); }
    }

    // ---- What Windows offers

    [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
    [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)] struct MONITORINFO { public int Size; public RECT Monitor, Work; public uint Flags; }
    [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int X, Y; public uint Data, Flags, Time; public IntPtr Extra; }
    [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort Code, Scan; public uint Flags, Time; public IntPtr Extra; }
    [StructLayout(LayoutKind.Explicit)] struct INPUT { [FieldOffset(0)] public uint Type; [FieldOffset(8)] public MOUSEINPUT Mouse; [FieldOffset(8)] public KEYBDINPUT Key; }
    [StructLayout(LayoutKind.Sequential)] struct BITMAPINFOHEADER { public int Size, Width, Height; public short Planes, Bits; public int Compression, SizeImage, XPels, YPels, Used, Important; public int Mask; }
    [DllImport("winmm.dll")] static extern uint timeBeginPeriod(uint ms);
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr value);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h, ref POINT p);
    [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint flags);
    [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref MONITORINFO info);
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] static extern uint MapVirtualKey(uint code, uint how);
    [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, INPUT[] inputs, int size);
    [DllImport("user32.dll")] static extern IntPtr GetDC(IntPtr h);
    [DllImport("user32.dll")] static extern int ReleaseDC(IntPtr h, IntPtr dc);
    [DllImport("gdi32.dll")] static extern IntPtr CreateCompatibleDC(IntPtr dc);
    [DllImport("gdi32.dll")] static extern IntPtr CreateDIBSection(IntPtr dc, ref BITMAPINFOHEADER head, uint use, out IntPtr bits, IntPtr section, uint offset);
    [DllImport("gdi32.dll")] static extern IntPtr SelectObject(IntPtr dc, IntPtr one);
    [DllImport("gdi32.dll")] static extern bool DeleteDC(IntPtr dc);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr one);
    [DllImport("gdi32.dll")] static extern bool BitBlt(IntPtr to, int x, int y, int w, int h, IntPtr from, int fx, int fy, uint how);
    [DllImport("gdi32.dll")] static extern bool GdiFlush();
}
