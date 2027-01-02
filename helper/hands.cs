// Reads and works other apps' windows through Windows UI Automation: their real
// buttons, fields and text. No picture and no mouse. Marvis starts it, sends one
// request per line and reads one answer per line. It opens no connection, saves
// nothing and ends with Marvis. It never reads or fills a password.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Data.OleDb;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.ExceptionServices;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Automation;
using Point = System.Windows.Point;
using Rect = System.Windows.Rect;

static class Hands
{
    class Item
    {
        public int Id;
        public AutomationElement El;
        public string Role, Name, Key;
        // Window is the one it was read with, Host the one it is really in: a pop-up is read with its window.
        public IntPtr Window, Host;
        public bool Secret;
        public Rect Box;
    }
    class Line
    {
        public int Depth;
        public string Text;
        public bool Heading, Hidden;
    }
    class Problem : Exception
    {
        public Problem(string text) : base(text) { }
    }

    static readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 32000000 };
    static readonly object gate = new object(), output = new object();
    static readonly Dictionary<string, Item> byKey = new Dictionary<string, Item>();
    static readonly Dictionary<int, Item> byId = new Dictionary<int, Item>();
    static readonly Dictionary<IntPtr, List<string>> last = new Dictionary<IntPtr, List<string>>();
    static readonly HashSet<IntPtr> known = new HashSet<IntPtr>(), woken = new HashSet<IntPtr>();
    static int count;
    static int self;
    static StreamWriter writer;

    static void Main(string[] args)
    {
        try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch { }
        if (args.Length > 0) int.TryParse(args[0], out self);
        var utf8 = new UTF8Encoding(false);
        writer = new StreamWriter(Console.OpenStandardOutput(), utf8) { AutoFlush = true };
        var reader = new StreamReader(Console.OpenStandardInput(), utf8);
        new Thread(Refold) { IsBackground = true }.Start();
        string text;
        while ((text = reader.ReadLine()) != null)
        {
            var line = text;
            var thread = new Thread(() => Handle(line)) { IsBackground = true };
            thread.SetApartmentState(ApartmentState.MTA);
            thread.Start();
        }
        FoldAll();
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
        catch (ElementNotAvailableException) { answer = Map("error", "That part of the window is gone. Read the window again."); }
        catch (Exception e)
        {
            var real = e is TargetInvocationException && e.InnerException != null ? e.InnerException : e;
            answer = Map("error", "Windows couldn’t do that (" + real.GetType().Name + ": " + Clean(real.Message, 200) + ").");
        }
        answer["id"] = id;
        var heavy = answer.ContainsKey("image");
        var said = json.Serialize(answer);
        lock (output) writer.WriteLine(said);
        if (!heavy) return;
        // A large picture would stay in memory long after it was sent.
        answer = null;
        said = null;
        System.Runtime.GCSettings.LargeObjectHeapCompactionMode = System.Runtime.GCLargeObjectHeapCompactionMode.CompactOnce;
        GC.Collect();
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
    static int N(Dictionary<string, object> r, string key, int other)
    {
        object v;
        return r.TryGetValue(key, out v) && v != null ? Convert.ToInt32(v) : other;
    }
    static bool B(Dictionary<string, object> r, string key)
    {
        object v;
        return r.TryGetValue(key, out v) && v is bool && (bool)v;
    }
    static IntPtr W(Dictionary<string, object> r)
    {
        object v;
        if (!r.TryGetValue("window", out v) || v == null) return IntPtr.Zero;
        return new IntPtr(Convert.ToInt64(v));
    }

    static Dictionary<string, object> Run(Dictionary<string, object> r)
    {
        // Asked every few seconds, so this isn't work that keeps it awake.
        switch (S(r, "op"))
        {
            case "copied":
                try { return Around.Copied(r.ContainsKey("since") ? Convert.ToInt64(r["since"]) : -1, B(r, "pictures")); }
                catch (Exception e) { throw new Problem(Clean(e.Message, 200)); }
            case "screen":
            {
                var full = Around.Filling();
                return full == IntPtr.Zero ? Map("full", false) : Map("full", true, "exe", Info(full)["exe"], "title", Info(full)["title"]);
            }
        }
        used = Environment.TickCount;
        switch (S(r, "op"))
        {
            case "tabs": return Around.Tabs(Live(W(r)));
            case "put":
            {
                var files = r.ContainsKey("files") ? r["files"] as IEnumerable : null;
                try { return Around.Put(S(r, "text"), files == null ? null : files.Cast<object>().Select(one => one.ToString()), S(r, "image")); }
                catch (Exception e) { throw new Problem(Clean(e.Message, 200)); }
            }
            case "ready": return null;
            case "windows":
            {
                var open = Windows(true);
                var front = GetAncestor(GetForegroundWindow(), 3);
                // Its app is what is in front, even if a window nobody sees has the keyboard.
                var shown = front == IntPtr.Zero || IsWindowVisible(front) ? null : open.FirstOrDefault(w => Convert.ToInt64(w["pid"]) == Pid(front) && !(bool)w["minimized"] && !w.ContainsKey("aside"));
                return Map("windows", open.Select(w => (object)w).ToList(), "front", shown != null ? shown["window"] : front.ToInt64());
            }
            case "read": return Read(Live(W(r)), S(r, "find"), N(r, "max", 260), B(r, "all"), N(r, "ms", patience), B(r, "still"));
            case "text": return Text(r);
            case "at": return At(N(r, "x", 0), N(r, "y", 0));
            case "item": return Describe(Get(r));
            case "press": { var item = May(Get(r)); return Beside(item.Window, () => Press(item, S(r, "how"))); }
            case "locate": return (S(r, "known") != null ? Known(Live(W(r)), S(r, "name") ?? "", S(r, "role")) : null) ?? Locate(Live(W(r)), S(r, "name") ?? "", S(r, "role"), N(r, "ms", 2500));
            case "drag": return Drag(May(Get(r)), r);
            case "choose": { var item = May(Get(r)); return Beside(item.Window, () => Choose(item, S(r, "text") ?? "")); }
            case "type": { var item = May(Get(r)); return Beside(item.Window, () => Type(item, S(r, "text") ?? "", B(r, "add"), B(r, "soft"))); }
            case "keys": return Keys(May(Live(W(r))), r);
            case "scroll": May(S(r, "ref") != null ? Get(r).Window : W(r)); return Scroll(r);
            case "blank": return Map("blank", Blank(Live(W(r))), "cores", Cores(Pid(W(r))));
            case "picture": return Picture(r);
            case "weight": using (var me = Process.GetCurrentProcess()) return Map("mb", (int)(me.PrivateMemorySize64 / 1000000));
            case "busy": return Map("busy", Busy(Live(W(r)), N(r, "ms", 250)));
            case "work": return Map("seconds", Worked(Pid(W(r))));
            case "mic": { var by = MicrophoneUsers(); return Map("used", by.Count > 0, "by", by); }
            case "programs":
            {
                var names = r.ContainsKey("names") ? r["names"] as IEnumerable : null;
                return Map("programs", Programs.List(names == null ? null : names.Cast<object>().Select(one => one.ToString()), S(r, "find"), B(r, "files"), N(r, "max", 12), self));
            }
            case "running": return Running(Convert.ToInt64(r["since"]));
            case "after": return After(Live(W(r)), N(r, "ms", 1400));
            case "window": return Arrange(Live(W(r)), S(r, "how"));
            case "open": return Open(S(r, "target"), S(r, "with"));
            case "files": return Files(S(r, "find") ?? "", N(r, "max", 20));
            case "volume": return Volume(r);
            case "script": return Script(S(r, "app"), S(r, "code"));
        }
        throw new Problem("Unknown request");
    }

    // ---- Windows

    static readonly Dictionary<uint, string[]> programs = new Dictionary<uint, string[]>();
    static Dictionary<string, object> Info(IntPtr h)
    {
        uint pid;
        GetWindowThreadProcessId(h, out pid);
        string exe = "", name = "";
        long began = 0;
        var parent = 0;
        string[] known;
        lock (programs) programs.TryGetValue(pid, out known);
        // Reading a program's name from its file is slow. Its start time tells
        // whether Windows has given the number to another program since.
        var p = OpenProcess(0x1000, false, pid);
        if (p != IntPtr.Zero)
            try
            {
                long ended, kernel, user;
                GetProcessTimes(p, out began, out ended, out kernel, out user);
                if (known != null && known[1] == began.ToString()) { exe = known[0]; name = known[2]; int.TryParse(known[3], out parent); }
                else
                {
                    var about = new IntPtr[6];
                    int got;
                    if (NtQueryInformationProcess(p, 0, about, IntPtr.Size * 6, out got) == 0) parent = (int)about[5].ToInt64();
                    var path = new StringBuilder(1024);
                    var size = path.Capacity;
                    if (QueryFullProcessImageName(p, 0, path, ref size))
                    {
                        exe = Path.GetFileNameWithoutExtension(path.ToString());
                        try { name = FileVersionInfo.GetVersionInfo(path.ToString()).FileDescription ?? ""; } catch { }
                        lock (programs) programs[pid] = new[] { exe, began.ToString(), name, parent.ToString() };
                    }
                }
            }
            finally { CloseHandle(p); }
        RECT f;
        GetWindowRect(h, out f);
        return Map("window", h.ToInt64(), "title", Clean(Title(h), 120), "exe", exe, "app", Clean(name, 60),
            "pid", (int)pid, "minimized", IsIconic(h), "x", f.L, "y", f.T, "w", f.R - f.L, "h", f.B - f.T,
            "owner", Owner(h).ToInt64(), "blocked", !IsWindowEnabled(h), "bare", (GetWindowLongPtr(h, -16).ToInt64() & 0xC00000) != 0xC00000,
            "parent", parent, "began", began == 0 ? 0 : began / 10000 - 11644473600000L);
    }
    // The window this one belongs to, such as the one a dialog is about.
    static IntPtr Owner(IntPtr h)
    {
        var top = IntPtr.Zero;
        for (var i = 0; i < 8 && (h = Above(h)) != IntPtr.Zero; i++) if (Shown(h)) top = h;
        return top;
    }
    // A menu can hang on a control inside the window rather than on the window.
    static IntPtr Above(IntPtr h)
    {
        var owner = GetWindow(h, 4);
        var root = owner == IntPtr.Zero ? owner : GetAncestor(owner, 2);
        return root == IntPtr.Zero || root == h ? owner : root;
    }
    static bool Owns(IntPtr window, IntPtr h)
    {
        for (var i = 0; i < 8 && (h = Above(h)) != IntPtr.Zero; i++) if (h == window) return true;
        return false;
    }
    // While a dialog is up, its window takes no input. This is the one that does.
    static IntPtr Enabled(IntPtr window)
    {
        if (IsWindowEnabled(window)) return window;
        var up = GetWindow(window, 6);
        if (up != IntPtr.Zero && up != window && Shown(up) && IsWindowEnabled(up)) return up;
        up = Popups(window).FirstOrDefault(h => IsWindowEnabled(h) && Class(h) != "#32768");
        return up == IntPtr.Zero ? window : up;
    }
    // Whether it is still too busy to answer, as most apps are while they start.
    static bool Busy(IntPtr h, int ms)
    {
        IntPtr answer;
        return IsHungAppWindow(h) || SendMessageTimeout(h, 0, IntPtr.Zero, IntPtr.Zero, 2, (uint)ms, out answer) == IntPtr.Zero;
    }
    // How many processor cores a program used since this was last asked, or -1.
    static readonly Dictionary<uint, KeyValuePair<long, double>> spent = new Dictionary<uint, KeyValuePair<long, double>>();
    static double Cores(uint pid)
    {
        try
        {
            using (var p = Process.GetProcessById((int)pid))
            {
                var now = Stopwatch.GetTimestamp();
                var used = p.TotalProcessorTime.TotalSeconds;
                KeyValuePair<long, double> last;
                var known = spent.TryGetValue(pid, out last);
                spent[pid] = new KeyValuePair<long, double>(now, used);
                var over = (now - last.Key) / (double)Stopwatch.Frequency;
                return known && over > 0.05 && over < 5 ? Math.Round((used - last.Value) / over, 2) : -1;
            }
        }
        catch (Exception) { return -1; }
    }
    // Whether a window still shows nothing but one colour, as many do for a
    // while after they open. Its picture stays in memory here and goes nowhere.
    static bool Blank(IntPtr h)
    {
        RECT f;
        GetWindowRect(h, out f);
        int w = f.R - f.L, t = f.B - f.T;
        if (w < 160 || t < 140 || w > 12000 || t > 12000 || IsIconic(h)) return false;
        if (Busy(h, 300)) return true;
        var blank = false;
        var one = new Thread(() => { try { blank = Plain(h, w, t); } catch (Exception) { } }) { IsBackground = true };
        one.Start();
        return one.Join(2000) && blank;
    }
    static bool Plain(IntPtr h, int w, int t)
    {
        var dc = CreateCompatibleDC(IntPtr.Zero);
        var head = new BITMAPINFOHEADER { Size = 40, Width = w, Height = -t, Planes = 1, Bits = 32 };
        IntPtr bits;
        var map = CreateDIBSection(dc, ref head, 0, out bits, IntPtr.Zero, 0);
        if (map == IntPtr.Zero) { DeleteDC(dc); return false; }
        var before = SelectObject(dc, map);
        try
        {
            if (!PrintWindow(h, dc, 2)) return false;
            GdiFlush();
            var seen = new Dictionary<int, int>();
            var all = 0;
            // Title bars and menus are there from the start.
            for (var y = 60; y < t - 12; y += 6)
                for (var x = 12; x < w - 12; x += 6)
                {
                    var c = Marshal.ReadInt32(bits, (y * w + x) * 4) & 0xF0F0F0;
                    int n;
                    seen.TryGetValue(c, out n);
                    seen[c] = n + 1;
                    all++;
                }
            return all > 0 && seen.Values.Max() >= all * 0.996;
        }
        finally
        {
            SelectObject(dc, before);
            DeleteObject(map);
            DeleteDC(dc);
        }
    }
    // A picture of a window, also behind others, or of an image file, and only a
    // part of it if asked. So work can be checked up close without the screen.
    static Dictionary<string, object> Picture(Dictionary<string, object> r)
    {
        var file = S(r, "file");
        using (var all = file != null ? Opened(file) : Drawn(Live(W(r))))
        {
            int x = N(r, "x", 0), y = N(r, "y", 0), w = N(r, "w", 1000), h = N(r, "h", 1000), most = Math.Max(200, Math.Min(2000, N(r, "max", 1400)));
            x = Math.Max(0, Math.Min(990, x)); y = Math.Max(0, Math.Min(990, y));
            w = Math.Max(10, Math.Min(1000 - x, w)); h = Math.Max(10, Math.Min(1000 - y, h));
            var part = new System.Drawing.Rectangle((int)((long)all.Width * x / 1000), (int)((long)all.Height * y / 1000), Math.Max(1, (int)((long)all.Width * w / 1000)), Math.Max(1, (int)((long)all.Height * h / 1000)));
            // A small part comes larger, so its edges can be seen.
            var scale = Math.Min(4.0, most / (double)Math.Max(part.Width, part.Height));
            int tw = Math.Max(1, (int)(part.Width * scale)), th = Math.Max(1, (int)(part.Height * scale));
            using (var made = new System.Drawing.Bitmap(tw, th, System.Drawing.Imaging.PixelFormat.Format24bppRgb))
            {
                using (var g = System.Drawing.Graphics.FromImage(made))
                {
                    // What is clear shows as the usual light and dark squares.
                    using (var squares = new System.Drawing.Drawing2D.HatchBrush(System.Drawing.Drawing2D.HatchStyle.LargeCheckerBoard, System.Drawing.Color.FromArgb(205, 205, 205), System.Drawing.Color.White))
                        g.FillRectangle(squares, 0, 0, tw, th);
                    g.InterpolationMode = scale >= 1.5 ? System.Drawing.Drawing2D.InterpolationMode.NearestNeighbor : System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                    g.PixelOffsetMode = System.Drawing.Drawing2D.PixelOffsetMode.Half;
                    g.DrawImage(all, new System.Drawing.Rectangle(0, 0, tw, th), part, System.Drawing.GraphicsUnit.Pixel);
                }
                var jpeg = System.Drawing.Imaging.ImageCodecInfo.GetImageEncoders().First(c => c.MimeType == "image/jpeg");
                using (var how = new System.Drawing.Imaging.EncoderParameters(1))
                using (var bytes = new MemoryStream())
                {
                    how.Param[0] = new System.Drawing.Imaging.EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 86L);
                    made.Save(bytes, jpeg, how);
                    return Map("image", Convert.ToBase64String(bytes.ToArray()), "width", all.Width, "height", all.Height);
                }
            }
        }
    }
    static System.Drawing.Bitmap Opened(string file)
    {
        if (!Path.IsPathRooted(file) || !File.Exists(file)) throw new Problem("There is no such file.");
        if (new FileInfo(file).Length > 300000000) throw new Problem("That picture is too large to look at. Export a smaller copy of it first.");
        try
        {
            // A copy in memory, so the file isn’t held open.
            using (var bytes = new MemoryStream(File.ReadAllBytes(file)))
            using (var one = System.Drawing.Image.FromStream(bytes, false, false))
                return new System.Drawing.Bitmap(one);
        }
        catch (Exception) { throw new Problem("That file can’t be shown as a picture. Export it as PNG or JPG first."); }
    }
    static System.Drawing.Bitmap Drawn(IntPtr h)
    {
        RECT f;
        GetWindowRect(h, out f);
        int w = f.R - f.L, t = f.B - f.T;
        if (IsIconic(h)) throw new Problem("That window is minimized, so there is nothing to see. Restore it first.");
        if (w < 20 || t < 20 || w > 12000 || t > 12000) throw new Problem("That window can’t be pictured.");
        System.Drawing.Bitmap made = null;
        var one = new Thread(() =>
        {
            var map = new System.Drawing.Bitmap(w, t, System.Drawing.Imaging.PixelFormat.Format32bppRgb);
            using (var g = System.Drawing.Graphics.FromImage(map))
            {
                var dc = g.GetHdc();
                var ok = PrintWindow(h, dc, 2);
                g.ReleaseHdc(dc);
                if (ok) made = map;
            }
        }) { IsBackground = true };
        one.Start();
        if (!one.Join(5000) || made == null) throw new Problem("That app didn’t give a picture of its window. Use look instead.");
        return made;
    }
    // Processor time so far, in seconds, of a program and everything it started.
    // A render often runs in programs of its own.
    static double Worked(uint root)
    {
        var all = new Dictionary<int, long[]>();
        foreach (var one in Process.GetProcesses())
            using (one)
            {
                var p = OpenProcess(0x1000, false, (uint)one.Id);
                if (p == IntPtr.Zero) continue;
                try
                {
                    long began, ended, kernel, user;
                    var about = new IntPtr[6];
                    int got;
                    if (!GetProcessTimes(p, out began, out ended, out kernel, out user)) continue;
                    var parent = NtQueryInformationProcess(p, 0, about, IntPtr.Size * 6, out got) == 0 ? about[5].ToInt64() : 0;
                    all[one.Id] = new[] { parent, began, kernel + user };
                }
                finally { CloseHandle(p); }
            }
        double seconds = 0;
        var next = new Queue<int>();
        var seen = new HashSet<int>();
        next.Enqueue((int)root);
        while (next.Count > 0)
        {
            var id = next.Dequeue();
            long[] own;
            if (!seen.Add(id) || !all.TryGetValue(id, out own)) continue;
            seconds += own[2] / 1e7;
            // A number can belong to a program that ended before this one began.
            foreach (var one in all) if (one.Value[0] == id && one.Value[1] >= own[1]) next.Enqueue(one.Key);
        }
        return Math.Round(seconds, 2);
    }
    // Whether another app uses the microphone, as in a call. Windows keeps that
    // for its own sign in the taskbar.
    static List<object> MicrophoneUsers()
    {
        var by = new List<object>();
        const string path = @"Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\microphone";
        using (var apps = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(path))
        {
            if (apps == null) return by;
            foreach (var name in apps.GetSubKeyNames())
            {
                if (name == "NonPackaged") continue;
                using (var app = apps.OpenSubKey(name)) if (InUse(app)) by.Add(name);
            }
            using (var others = apps.OpenSubKey("NonPackaged"))
            {
                if (others == null) return by;
                var mine = "";
                try { using (var one = Process.GetProcessById((int)self)) mine = one.ProcessName; } catch (Exception) { }
                foreach (var name in others.GetSubKeyNames())
                    using (var app = others.OpenSubKey(name))
                    {
                        if (!InUse(app)) continue;
                        var exe = name.Substring(name.LastIndexOf('#') + 1);
                        if (exe.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)) exe = exe.Substring(0, exe.Length - 4);
                        if (exe.Equals(mine, StringComparison.OrdinalIgnoreCase)) continue;
                        // An app that crashed never says that it stopped.
                        var open = Process.GetProcessesByName(exe);
                        foreach (var one in open) one.Dispose();
                        if (open.Length > 0) by.Add(exe);
                    }
            }
        }
        return by;
    }
    static bool InUse(Microsoft.Win32.RegistryKey app)
    {
        if (app == null) return false;
        var began = app.GetValue("LastUsedTimeStart");
        var ended = app.GetValue("LastUsedTimeStop");
        if (!(began is long) || !(ended is long) || (long)ended != 0 || (long)began == 0) return false;
        return DateTime.UtcNow - DateTime.FromFileTimeUtc((long)began) < TimeSpan.FromHours(12);
    }
    // Programs that started since then. They can take a while to show a window.
    static Dictionary<string, object> Running(long since)
    {
        var found = new List<object>();
        foreach (var one in Process.GetProcesses())
            using (one)
            {
                var p = OpenProcess(0x1000, false, (uint)one.Id);
                if (p == IntPtr.Zero) continue;
                try
                {
                    long began, ended, kernel, user;
                    if (!GetProcessTimes(p, out began, out ended, out kernel, out user) || began / 10000 - 11644473600000L < since) continue;
                    found.Add(Map("pid", one.Id, "exe", one.ProcessName));
                }
                catch (InvalidOperationException) { }
                finally { CloseHandle(p); }
            }
        return Map("running", found);
    }
    static string Title(IntPtr h)
    {
        var s = new StringBuilder(512);
        GetWindowText(h, s, s.Capacity);
        return s.ToString();
    }
    static string Class(IntPtr h)
    {
        var s = new StringBuilder(256);
        GetClassName(h, s, s.Capacity);
        return s.ToString();
    }
    static uint Pid(IntPtr h)
    {
        uint pid;
        GetWindowThreadProcessId(h, out pid);
        return pid;
    }
    static bool Shown(IntPtr h)
    {
        int cloaked;
        return IsWindowVisible(h) && !(DwmGetWindowAttribute(h, 14, out cloaked, 4) == 0 && cloaked != 0);
    }
    // From front to back, as they lie on the screen.
    static List<Dictionary<string, object>> Windows(bool note)
    {
        var found = new List<IntPtr>();
        var aside = new HashSet<IntPtr>();
        EnumWindows((h, l) =>
        {
            if (!Shown(h) || Pid(h) == self) return true;
            var style = GetWindowLongPtr(h, -20).ToInt64();
            var kind = Class(h);
            // Splash screens and some pop-ups have no title, or aren't in the taskbar.
            var apart = GetWindowTextLength(h) == 0 || (style & 0x80) != 0 && (style & 0x40000) == 0;
            if (kind == "Progman" || kind == "WorkerW" || kind == "Shell_TrayWnd") return true;
            RECT f;
            GetWindowRect(h, out f);
            if (!IsIconic(h) && (f.R - f.L < 60 || f.B - f.T < 40)) return true;
            // Untouchable, see-through layers that apps keep over the screen.
            if ((style & 0x20) != 0 && (style & 0x80000) != 0) return true;
            if (apart && (note == false || IsIconic(h) || f.R - f.L < 160 || f.B - f.T < 70 || passing.IsMatch(kind))) return true;
            if (apart) aside.Add(h);
            found.Add(h);
            return true;
        }, IntPtr.Zero);
        if (note) lock (gate) foreach (var h in found) known.Add(h);
        return found.Select(h => { var info = Info(h); if (aside.Contains(h)) info["aside"] = true; return info; }).ToList();
    }
    // Menus, hints, shadows and typing helpers.
    static readonly Regex passing = new Regex("^(?:#32768|tooltips_class|SysShadow|IME|MSCTFIME|Xaml_Windowed|DummyDWM|Ghost|ComboLBox|Auto-Suggest|TaskList|Shell_|Windows\\.UI\\.Core)", RegexOptions.IgnoreCase);
    static IntPtr Live(IntPtr h)
    {
        if (h == IntPtr.Zero || !IsWindow(h)) throw new Problem("That window is closed.");
        if (Pid(h) == self) throw new Problem("That is Marvis itself.");
        return h;
    }

    // ---- Reading

    static readonly Dictionary<ControlType, string> roles = new Dictionary<ControlType, string>
    {
        { ControlType.Button, "button" }, { ControlType.SplitButton, "button" }, { ControlType.Hyperlink, "link" },
        { ControlType.Edit, "field" }, { ControlType.CheckBox, "checkbox" }, { ControlType.ComboBox, "choice" },
        { ControlType.MenuItem, "menu item" }, { ControlType.TabItem, "tab" }, { ControlType.ListItem, "item" },
        { ControlType.TreeItem, "item" }, { ControlType.DataItem, "row" }, { ControlType.RadioButton, "option" },
        { ControlType.Slider, "slider" }, { ControlType.Spinner, "number" }, { ControlType.HeaderItem, "column" },
        { ControlType.Text, "text" }, { ControlType.Image, "image" }, { ControlType.Document, "page" },
        { ControlType.List, "list" }, { ControlType.Tree, "list" }, { ControlType.Table, "table" },
        { ControlType.DataGrid, "table" }, { ControlType.Menu, "menu" }, { ControlType.MenuBar, "menu" },
        { ControlType.ToolBar, "toolbar" }, { ControlType.Tab, "tabs" }, { ControlType.Window, "window" },
        { ControlType.Group, "group" }, { ControlType.Pane, "group" }, { ControlType.Custom, "group" },
        { ControlType.StatusBar, "status" }, { ControlType.ProgressBar, "progress" }, { ControlType.TitleBar, "title bar" },
        { ControlType.ScrollBar, "scroll bar" }, { ControlType.Thumb, "handle" }, { ControlType.Separator, "line" },
    };
    static readonly HashSet<string> always = new HashSet<string> { "button", "link", "field", "checkbox", "choice", "menu item", "tab", "item", "row", "option", "slider", "number" };
    static readonly HashSet<string> never = new HashSet<string> { "scroll bar", "handle", "line", "title bar" };

    static readonly AutomationProperty[] wanted =
    {
        AutomationElement.NameProperty, AutomationElement.ControlTypeProperty, AutomationElement.IsOffscreenProperty,
        AutomationElement.IsEnabledProperty, AutomationElement.BoundingRectangleProperty, AutomationElement.IsPasswordProperty,
        AutomationElement.HasKeyboardFocusProperty, AutomationElement.RuntimeIdProperty, AutomationElement.HelpTextProperty,
        AutomationElement.AutomationIdProperty, AutomationElement.IsInvokePatternAvailableProperty, AutomationElement.NativeWindowHandleProperty,
        ValuePattern.ValueProperty, ValuePattern.IsReadOnlyProperty, TogglePattern.ToggleStateProperty,
        SelectionItemPattern.IsSelectedProperty, ExpandCollapsePattern.ExpandCollapseStateProperty,
        ScrollPattern.VerticallyScrollableProperty, RangeValuePattern.ValueProperty,
    };
    static CacheRequest Everything(TreeScope scope)
    {
        var req = new CacheRequest { TreeScope = scope, TreeFilter = Automation.ControlViewCondition };
        foreach (var p in wanted) req.Add(p);
        return req;
    }
    static T Cached<T>(AutomationElement e, AutomationProperty p, T other)
    {
        try
        {
            var v = e.GetCachedPropertyValue(p, true);
            return v is T ? (T)v : other;
        }
        catch { return other; }
    }
    static string Clean(string text, int most)
    {
        if (string.IsNullOrEmpty(text)) return "";
        // Private-use letters are icons. They say nothing.
        text = Regex.Replace(text, "[\\uE000-\\uF8FF\\u200B-\\u200F\\u202A-\\u202E\\u2060-\\u2069\\uFEFF\\uFFFC]", "");
        text = Regex.Replace(text, "\\s+", " ").Trim();
        return text.Length > most ? text.Substring(0, most) + "…" : text;
    }

    class Walk
    {
        public IntPtr Window, Host;
        public bool All;
        public List<Line> Lines = new List<Line>();
        public List<Item> Items = new List<Item>();
        public HashSet<int> Weak = new HashSet<int>();
        public int Hidden, Seen;
        public bool Slow, Named;
        // Its pop-ups. Windows lists some of them inside it, and those are read
        // there: asking for one by itself can take seconds.
        public List<IntPtr> Ups = new List<IntPtr>();
        public Dictionary<IntPtr, List<Line>> Within = new Dictionary<IntPtr, List<Line>>();
        // One of them hasn't said anything yet.
        public bool Blank;
        public Stopwatch Clock = Stopwatch.StartNew();
    }
    static Item Remember(AutomationElement e, IntPtr window, IntPtr host, string role, string name, bool secret, Rect box)
    {
        var ids = Cached<int[]>(e, AutomationElement.RuntimeIdProperty, null) ?? e.GetRuntimeId();
        var key = window.ToInt64() + ":" + string.Join(".", ids ?? new int[0]);
        lock (gate)
        {
            Item item;
            if (!byKey.TryGetValue(key, out item))
            {
                if (byId.Count > 30000) { byId.Clear(); byKey.Clear(); }
                item = new Item { Id = ++count, Key = key, Window = window };
                byKey[key] = item;
                byId[item.Id] = item;
            }
            item.El = e;
            item.Role = role;
            item.Name = name;
            item.Secret = secret;
            item.Box = box;
            item.Host = host;
            return item;
        }
    }
    static IntPtr Which(AutomationElement e, List<IntPtr> ups)
    {
        var h = new IntPtr(Cached(e, AutomationElement.NativeWindowHandleProperty, 0));
        if (h != IntPtr.Zero) return ups.Contains(h) ? h : IntPtr.Zero;
        var box = Cached(e, AutomationElement.BoundingRectangleProperty, Rect.Empty);
        if (box.IsEmpty) return IntPtr.Zero;
        return ups.FirstOrDefault(up =>
        {
            RECT r;
            GetWindowRect(up, out r);
            return Math.Abs(r.L - box.Left) < 2 && Math.Abs(r.T - box.Top) < 2 && Math.Abs(r.R - box.Right) < 2 && Math.Abs(r.B - box.Bottom) < 2;
        });
    }
    static void Visit(AutomationElement e, Walk walk, int depth, string above)
    {
        if (++walk.Seen > 20000) return;
        if (walk.Ups.Count > 0 && walk.Host == IntPtr.Zero)
        {
            var up = Which(e, walk.Ups);
            if (up != IntPtr.Zero)
            {
                if (walk.Within.ContainsKey(up)) return;
                var from = walk.Lines.Count;
                walk.Host = up;
                try { Visit(e, walk, 1, ""); }
                finally { walk.Host = IntPtr.Zero; }
                var lines = walk.Lines.GetRange(from, walk.Lines.Count - from);
                walk.Lines.RemoveRange(from, lines.Count);
                walk.Within[up] = lines;
                return;
            }
        }
        var type = Cached<ControlType>(e, AutomationElement.ControlTypeProperty, ControlType.Custom);
        string role;
        if (!roles.TryGetValue(type, out role)) role = "group";
        if (never.Contains(role)) return;
        var name = Clean(Cached(e, AutomationElement.NameProperty, ""), 220);
        var off = Cached(e, AutomationElement.IsOffscreenProperty, false);
        var secret = Cached(e, AutomationElement.IsPasswordProperty, false);
        var writable = !Cached(e, ValuePattern.IsReadOnlyProperty, true);
        var toggle = Cached<object>(e, TogglePattern.ToggleStateProperty, null) as ToggleState?;
        var open = Cached<object>(e, ExpandCollapsePattern.ExpandCollapseStateProperty, null) as ExpandCollapseState?;
        var selected = Cached<object>(e, SelectionItemPattern.IsSelectedProperty, null) as bool?;
        var scrolls = Cached(e, ScrollPattern.VerticallyScrollableProperty, false);
        var invokes = Cached(e, AutomationElement.IsInvokePatternAvailableProperty, false);
        var box = Cached(e, AutomationElement.BoundingRectangleProperty, Rect.Empty);
        var container = role == "group" || role == "window" || role == "list" || role == "table" || role == "menu" ||
            role == "toolbar" || role == "tabs" || role == "page" || role == "status";
        var works = always.Contains(role) || toggle != null || (invokes && (name != "" || role == "image")) ||
            (writable && role != "page") || (open != null && open != ExpandCollapseState.LeafNode && !container);
        var start = walk.Lines.Count;
        var inside = above;
        if (works)
        {
            var value = secret ? "" : Clean(Cached(e, ValuePattern.ValueProperty, ""), 300);
            if (value == "" && role == "slider") value = Cached(e, RangeValuePattern.ValueProperty, double.NaN).ToString();
            if (name == "" && role != "field") name = Clean(Cached(e, AutomationElement.HelpTextProperty, ""), 120);
            var label = name;
            if (label == "" && value == "" && role != "field")
            {
                var id = Clean(Cached(e, AutomationElement.AutomationIdProperty, ""), 40);
                if (Regex.IsMatch(id, "^[A-Za-z][A-Za-z _-]{2,}$")) label = "(" + id + ")";
            }
            if (off && !walk.All) walk.Hidden++;
            else
            {
                var item = Remember(e, walk.Window, walk.Host, role, name, secret, box);
                walk.Items.Add(item);
                var flags = new List<string>();
                if (!Cached(e, AutomationElement.IsEnabledProperty, true)) flags.Add("disabled");
                if (toggle != null) flags.Add(toggle == ToggleState.On ? "on" : "off");
                if (selected == true) flags.Add("selected");
                if (open == ExpandCollapseState.Expanded) flags.Add("open");
                if (secret) flags.Add("password");
                if (Cached(e, AutomationElement.HasKeyboardFocusProperty, false)) flags.Add("focus");
                if (off) flags.Add("out of view");
                if (off || !Cached(e, AutomationElement.IsEnabledProperty, true)) walk.Weak.Add(item.Id);
                walk.Lines.Add(new Line
                {
                    Depth = depth,
                    Hidden = off,
                    Text = item.Id + " " + role + (label == "" ? "" : " “" + label + "”") +
                        (value != "" && value != name && role != "link" ? " = “" + value + "”" : "") +
                        (flags.Count > 0 ? " [" + string.Join(", ", flags) + "]" : "")
                });
            }
            inside = above + "\n" + name + "\n" + value;
            depth++;
        }
        else if (container)
        {
            if (name != "" && !above.EndsWith("\n" + name) && role != "window")
            {
                var text = "— " + name;
                if (role == "page")
                {
                    var address = Clean(Cached(e, ValuePattern.ValueProperty, ""), 200);
                    if (Regex.IsMatch(address, "^https?://")) text += " · " + address;
                }
                if (scrolls) text = Remember(e, walk.Window, walk.Host, role, name, false, box).Id + " " + text + " [scrolls]";
                walk.Lines.Add(new Line { Depth = depth, Text = text, Heading = true });
                inside = above + "\n" + name;
                depth++;
            }
        }
        else if (name != "")
        {
            // What a button or an entry already says needn't come again.
            if (off && !walk.All) walk.Hidden++;
            else if (above.IndexOf(name, StringComparison.Ordinal) < 0)
            {
                var text = role == "text" ? name : role + ": " + name;
                if (role == "image" || walk.Named)
                {
                    var item = Remember(e, walk.Window, walk.Host, role, name, secret, box);
                    walk.Items.Add(item);
                    if (off) walk.Weak.Add(item.Id);
                    text = item.Id + " " + role + " “" + name + "”";
                }
                walk.Lines.Add(new Line { Depth = depth, Hidden = off, Text = text });
            }
        }
        AutomationElementCollection children = null;
        try { children = (walk.Slow ? e.GetUpdatedCache(Everything(TreeScope.Element | TreeScope.Children)) : e).CachedChildren; } catch { }
        if (children != null && (!walk.Slow || walk.Clock.ElapsedMilliseconds < 5000)) foreach (AutomationElement child in children) Visit(child, walk, depth, inside);
        // An entry that only holds a button isn't one to press itself.
        if (works && (role == "item" || role == "row") && !invokes && toggle == null && selected == null && open == null && walk.Lines.Count > start + 1 &&
            walk.Lines[start].Depth == depth - 1 && walk.Lines.Skip(start + 1).Any(l => Regex.IsMatch(l.Text, "^\\d+ ")))
        {
            if (name == "" || walk.Lines.Skip(start + 1).Any(l => l.Text.Contains(name)))
            {
                walk.Lines.RemoveAt(start);
                for (var i = start; i < walk.Lines.Count; i++) walk.Lines[i].Depth--;
            }
            else walk.Lines[start].Text = "— " + name;
        }
        // A heading with nothing under it.
        if (!works && container && walk.Lines.Count == start + 1 && walk.Lines[start].Heading && !walk.Lines[start].Text.EndsWith("[scrolls]"))
            walk.Lines.RemoveAt(start);
    }
    // Menus, lists and small panels open in windows of their own.
    static List<IntPtr> Popups(IntPtr window)
    {
        var pid = Pid(window);
        var found = new List<IntPtr>();
        var blocked = !IsWindowEnabled(window);
        var above = true;
        EnumWindows((h, l) =>
        {
            if (h == window) { above = false; return true; }
            if (!Shown(h) || Pid(h) != pid || IsIconic(h)) return true;
            var kind = Class(h);
            RECT f;
            GetWindowRect(h, out f);
            if (f.R - f.L < 12 || f.B - f.T < 12) return true;
            if ((GetWindowLongPtr(h, -20).ToInt64() & 0x20) != 0 && kind != "#32768") return true;
            if (kind == "#32768" || Owns(window, h)) found.Add(h);
            else if (blocked && above && IsWindowEnabled(h) && f.R - f.L >= 160 && f.B - f.T >= 70 && !passing.IsMatch(kind)) found.Add(h);
            return true;
        }, IntPtr.Zero);
        return found;
    }
    // Everything in one question. Windows trips over a few apps that way, and
    // those are asked level by level.
    static void Visit(IntPtr h, Walk walk, int depth, string above)
    {
        var root = AutomationElement.FromHandle(h);
        AutomationElement all = null;
        try { all = root.GetUpdatedCache(Everything(TreeScope.Subtree)); }
        catch (ElementNotAvailableException) { throw; }
        catch (Exception) { walk.Slow = true; }
        Visit(all ?? root.GetUpdatedCache(Everything(TreeScope.Element)), walk, depth, above);
    }
    // Windows this unfolded, with how they were. They go back once nothing was
    // asked for a while, unless the person has taken one up meanwhile.
    static readonly Dictionary<IntPtr, WINDOWPLACEMENT> unfolded = new Dictionary<IntPtr, WINDOWPLACEMENT>();
    static volatile int used;
    static volatile bool borrowing;
    static void Refold()
    {
        while (true)
        {
            Thread.Sleep(400);
            lock (unfolded)
            {
                if (unfolded.Count == 0) continue;
                var front = GetForegroundWindow();
                foreach (var h in unfolded.Keys.ToList())
                    if (!IsWindow(h) || IsIconic(h) || (h == front && !borrowing && watching == 0)) unfolded.Remove(h);
            }
            if (unchecked(Environment.TickCount - used) > 25000 && !borrowing) FoldAll();
        }
    }
    static void FoldAll()
    {
        lock (unfolded)
        {
            foreach (var pair in unfolded)
            {
                if (!IsWindow(pair.Key) || IsIconic(pair.Key) || GetForegroundWindow() == pair.Key) continue;
                // Minimized without taking the keyboard. Its flags keep “was maximized”.
                var place = pair.Value;
                place.Show = 7;
                SetWindowPlacement(pair.Key, ref place);
            }
            unfolded.Clear();
        }
    }
    static void Keep(IntPtr window)
    {
        lock (unfolded) unfolded.Remove(window);
    }
    // A minimized web app shows nothing to anybody. Put it back, behind all others.
    static void Unfold(IntPtr window)
    {
        var place = new WINDOWPLACEMENT { Length = Marshal.SizeOf(typeof(WINDOWPLACEMENT)) };
        if (GetWindowPlacement(window, ref place)) lock (unfolded) unfolded[window] = place;
        SetWindowPos(window, new IntPtr(1), 0, 0, 0, 0, 0x4013);
        ShowWindow(window, 4);
        SetWindowPos(window, new IntPtr(1), 0, 0, 0, 0, 0x4013);
        lock (gate) woken.Remove(window);
        Thread.Sleep(350);
    }
    // A few apps, such as After Effects, never finish listing their controls.
    // Nobody waits for those: a read ends in time, and the same app isn't asked
    // again for a while.
    class Silent : Problem
    {
        public Silent() : base("This app doesn’t list its controls. Use its scripting, its keys or a look instead.") { }
    }
    class Work
    {
        public Walk Walk;
        public Exception Failed;
        public Thread Thread;
        public Stopwatch Clock = Stopwatch.StartNew();
    }
    const int patience = 4500;
    static readonly Dictionary<uint, int> silent = new Dictionary<uint, int>();
    static readonly Dictionary<string, Work> reading = new Dictionary<string, Work>();
    static bool Silenced(IntPtr window)
    {
        int at;
        var exe = Info(window)["exe"] as string ?? "";
        if (string.Equals(exe, "AfterFX", StringComparison.OrdinalIgnoreCase)) return true;
        // These draw everything themselves too. Asking only keeps them busy. Their
        // file dialogs are Windows' own.
        if (Regex.IsMatch(exe, "^Adobe (Premiere Pro|Audition|Media Encoder)", RegexOptions.IgnoreCase) && Class(window) != "#32770") return true;
        lock (silent) return silent.TryGetValue(Pid(window), out at) && unchecked(Environment.TickCount - at) < 600000;
    }
    static void Silence(IntPtr window)
    {
        if (!IsWindow(window) || Busy(window, 100)) return;
        var began = Convert.ToInt64(Info(window)["began"]);
        if ((DateTime.UtcNow - new DateTime(1970, 1, 1)).TotalMilliseconds - began < 180000) return;
        lock (silent) silent[Pid(window)] = Environment.TickCount;
    }
    // share takes up a read that is already under way, for one that comes a moment later.
    static Walk Outline(IntPtr window, bool all, bool named = false, int limit = patience, bool share = false)
    {
        if (Silenced(window)) throw new Silent();
        var key = window.ToInt64() + (all ? "a" : "") + (named ? "n" : "");
        Work work;
        lock (reading)
        {
            if (reading.Any(r => r.Key.StartsWith(window.ToInt64().ToString()) && r.Value.Clock.ElapsedMilliseconds > patience))
            {
                Silence(window);
                throw new Silent();
            }
            if (!share || !reading.TryGetValue(key, out work))
            {
                work = new Work();
                var mine = work;
                work.Thread = new Thread(() =>
                {
                    try { mine.Walk = OutlineNow(window, all, named); }
                    catch (Exception e) { mine.Failed = e; }
                    if (mine.Clock.ElapsedMilliseconds > patience) Silence(window);
                    lock (reading) { Work now; if (reading.TryGetValue(key, out now) && now == mine) reading.Remove(key); }
                }) { IsBackground = true };
                reading[key] = work;
                work.Thread.Start();
            }
        }
        if (!work.Thread.Join((int)Math.Max(1, Math.Min(limit, patience - work.Clock.ElapsedMilliseconds))))
        {
            if (work.Clock.ElapsedMilliseconds >= patience - 20) Silence(window);
            throw new Silent();
        }
        if (work.Failed != null) ExceptionDispatchInfo.Capture(work.Failed).Throw();
        return work.Walk;
    }
    static Walk OutlineNow(IntPtr window, bool all, bool named)
    {
        var walk = new Walk { Window = window, Named = named, All = all || IsIconic(window) || (MonitorFromWindow(window, 0) == IntPtr.Zero && !Class(window).StartsWith("Chrome_")) };
        for (var tries = 0; ; tries++)
        {
            walk.Ups = Popups(window);
            Visit(window, walk, 0, "\n" + Clean(Title(window), 220));
            // Web apps build this only once somebody asks for it.
            bool first;
            lock (gate) first = !woken.Contains(window);
            if (!first || tries >= 5 || walk.Lines.Count(l => !l.Heading) >= 8 || !Class(window).StartsWith("Chrome_")) break;
            Thread.Sleep(220);
            walk = new Walk { Window = window, All = walk.All, Named = named };
        }
        lock (gate) woken.Add(window);
        foreach (var h in walk.Ups)
        {
            var before = walk.Lines.Count;
            walk.Lines.Add(new Line { Depth = 0, Text = "— Open on top" + (Title(h) == "" ? "" : ": " + Clean(Title(h), 80)), Heading = true });
            List<Line> inside;
            if (walk.Within.TryGetValue(h, out inside) && inside.Count > 0) walk.Lines.AddRange(inside);
            else
                try
                {
                    walk.Host = h;
                    Visit(h, walk, 1, "");
                }
                catch (ElementNotAvailableException) { }
            if (walk.Lines.Count == before + 1)
            {
                walk.Lines.RemoveAt(before);
                walk.Blank = true;
            }
        }
        return walk;
    }
    static string Print(IEnumerable<Line> lines, int max, out int left)
    {
        var text = new StringBuilder();
        var shown = 0;
        left = 0;
        foreach (var line in lines)
        {
            if (shown >= max || text.Length > 24000) { left++; continue; }
            text.Append(new string(' ', Math.Min(line.Depth, 6))).Append(line.Text).Append('\n');
            shown++;
        }
        return text.ToString();
    }
    static Dictionary<string, object> Read(IntPtr window, string find, int max, bool all, int limit, bool still)
    {
        Walk walk;
        // Before anything was asked for, a silent app is no mistake.
        try { walk = Outline(window, all || find != null, false, limit, still); }
        catch (Silent) { if (still) return Map("text", "", "left", 0, "hidden", 0, "count", 0, "silent", true); throw; }
        if (!still && IsIconic(window) && walk.Lines.Count < 12)
        {
            Unfold(window);
            walk = Outline(window, all || find != null);
        }
        int left;
        if (find != null)
        {
            var words = Regex.Split(find.ToLowerInvariant().Trim(), "\\s+").Where(w => w != "").ToArray();
            var hits = new List<Line>();
            foreach (var enough in new[] { words.Length, 1 })
            {
                hits = walk.Lines.Where(l => words.Count(w => l.Text.ToLowerInvariant().Contains(w)) >= enough).ToList();
                if (hits.Count > 0) break;
            }
            foreach (var hit in hits) hit.Depth = 0;
            var text = Print(hits, 60, out left);
            return Map("text", text == "" ? "Nothing there matches." : text, "left", left, "hidden", 0, "count", hits.Count);
        }
        lock (gate) last[window] = walk.Lines.Select(l => l.Text).ToList();
        return Map("text", Print(walk.Lines, max, out left), "left", left, "hidden", walk.Hidden, "count", walk.Lines.Count, "up", Up(walk));
    }
    // How many controls its pop-ups have. A pop-up that draws its own has none.
    static int Up(Walk walk)
    {
        return walk.Items.Count(i => i.Host != IntPtr.Zero);
    }
    static Dictionary<string, object> Text(Dictionary<string, object> r)
    {
        const int most = 20000;
        if (S(r, "ref") == null)
        {
            var walk = Outline(Live(W(r)), true);
            int left;
            return Map("text", Print(walk.Lines, 600, out left), "left", left);
        }
        var item = Get(r);
        if (item.Secret) throw new Problem("That is a password. Marvis doesn’t read those.");
        var e = Fresh(item);
        object pattern;
        var text = "";
        if (e.TryGetCurrentPattern(TextPattern.Pattern, out pattern))
            try { text = ((TextPattern)pattern).DocumentRange.GetText(most); } catch { }
        if (text.Trim() == "" && e.TryGetCurrentPattern(ValuePattern.Pattern, out pattern)) text = ((ValuePattern)pattern).Current.Value ?? "";
        if (text.Trim() == "")
        {
            var walk = new Walk { Window = item.Window, All = true };
            Visit(e.GetUpdatedCache(Everything(TreeScope.Subtree)), walk, 0, "");
            int left;
            text = Print(walk.Lines, 400, out left);
        }
        return Map("text", text.Length > most ? text.Substring(0, most) + "…" : text);
    }
    // One that was read before and is still there needs no search. Only if it's
    // surely the one: the same name and kind, and no second one like it.
    static Dictionary<string, object> Known(IntPtr window, string name, string role)
    {
        var wanted = Plain(name).ToLowerInvariant();
        List<Item> same;
        lock (gate) same = byKey.Values.Where(i => i.Window == window && (role == null || i.Role == role) && Plain(i.Name).ToLowerInvariant() == wanted).ToList();
        if (same.Count == 0 || same.Count > 12) return null;
        var seen = !IsIconic(window) && MonitorFromWindow(window, 0) != IntPtr.Zero;
        var live = same.Where(i =>
        {
            try { return NameOf(i.El) == i.Name && i.El.Current.BoundingRectangle.Width > 0 && !(seen && i.El.Current.IsOffscreen); }
            catch { return false; }
        }).ToList();
        return live.Count == 1 ? Map("ref", live[0].Id) : null;
    }
    static Dictionary<string, object> Locate(IntPtr window, string name, string role, int ms)
    {
        var wantedName = Plain(name).ToLowerInvariant();
        var clock = Stopwatch.StartNew();
        for (var round = 0; ; round++)
        {
            Live(window);
            var walk = Outline(window, true, round % 2 == 1);
            var all = walk.Items.Where(i => role == null || i.Role == role).ToList();
            foreach (var test in new Func<string, bool>[] { n => n == wantedName, n => n.StartsWith(wantedName), n => n.Contains(wantedName) })
            {
                var hits = all.Where(i => i.Name != "" && test(Plain(i.Name).ToLowerInvariant())).ToList();
                if (hits.Count > 1 && hits.Any(i => !walk.Weak.Contains(i.Id))) hits = hits.Where(i => !walk.Weak.Contains(i.Id)).ToList();
                // An open menu is listed in its window as well. The one on top is meant.
                if (hits.Count > 1 && hits.Count(i => i.Host != IntPtr.Zero && i.Role == "menu item") == 1 && hits.All(i => i.Role == "menu item")) hits = hits.Where(i => i.Host != IntPtr.Zero).ToList();
                if (hits.Count == 1) return Map("ref", hits[0].Id);
                if (hits.Count > 1)
                    throw new Problem("Several controls are called “" + name + "”: " + string.Join(", ", hits.Take(12).Select(i => i.Id + " " + i.Role + " “" + i.Name + "”")) + ". Use one of these numbers.");
            }
            if (round > 0 && clock.ElapsedMilliseconds > ms) throw new Problem("Nothing there is called “" + name + "”.");
            Thread.Sleep(120);
        }
    }
    static string Calm(string line)
    {
        return line.Replace(", focus]", "]").Replace("[focus, ", "[").Replace(" [focus]", "");
    }
    // What changed in a window after a step, once it has settled.
    static Dictionary<string, object> After(IntPtr window, int ms)
    {
        List<string> old;
        lock (gate) if (!last.TryGetValue(window, out old)) old = null;
        var clock = Stopwatch.StartNew();
        Thread.Sleep(90);
        Walk walk = null;
        List<string> now = null;
        var still = 0;
        while (IsWindow(window) && Shown(window))
        {
            try { walk = Outline(window, false); }
            catch (Silent) { now = null; break; }
            var lines = walk.Lines.Select(l => l.Text).ToList();
            still = now != null && now.SequenceEqual(lines) ? still + 1 : 0;
            now = lines;
            var different = old == null || !old.Select(Calm).SequenceEqual(lines.Select(Calm));
            // A page that does something shows it soon. One that doesn't gets a
            // little longer, and no more.
            // Something opened while it was being read, such as a menu.
            if (clock.ElapsedMilliseconds < ms + 1500 && !Popups(window).SequenceEqual(walk.Ups) || clock.ElapsedMilliseconds < ms && walk.Blank) continue;
            if (clock.ElapsedMilliseconds > ms || (different ? still >= 1 : clock.ElapsedMilliseconds > 750)) break;
            Thread.Sleep(110);
        }
        var opened = Windows(false).Where(w =>
        {
            lock (gate) return known.Add(new IntPtr((long)w["window"]));
        }).ToList();
        var fresh = opened.Select(w => (object)w).ToList();
        if (!IsWindow(window) || !Shown(window)) return Map("closed", true, "opened", fresh);
        if (now == null) return Map("silent", true, "opened", fresh);
        lock (gate) last[window] = now;
        int left;
        if (old == null) return Map("text", Print(walk.Lines, 200, out left), "whole", true, "left", left, "opened", fresh, "up", Up(walk));
        var before = new Dictionary<string, int>();
        foreach (var line in old) before[line] = (before.ContainsKey(line) ? before[line] : 0) + 1;
        var added = new List<Line>();
        foreach (var line in walk.Lines)
        {
            int n;
            if (before.TryGetValue(line.Text, out n) && n > 0) before[line.Text] = n - 1;
            else added.Add(line);
        }
        var gone = before.Values.Sum();
        if (added.Count > 40 && added.Count > walk.Lines.Count * 0.6)
            return Map("text", Print(walk.Lines, 260, out left), "whole", true, "left", left, "hidden", walk.Hidden, "opened", fresh, "up", Up(walk));
        return Map("text", Print(added, 120, out left), "whole", false, "left", left, "gone", gone, "opened", fresh, "up", Up(walk));
    }
    static Dictionary<string, object> At(int x, int y)
    {
        var top = GetAncestor(WindowFromPoint(new POINT { X = x, Y = y }), 2);
        if (top == IntPtr.Zero || Pid(top) == self) return null;
        if (Silenced(top)) return Map("window", top.ToInt64());
        Dictionary<string, object> found = null;
        var thread = new Thread(() => { try { found = Under(top, x, y); } catch { } }) { IsBackground = true };
        thread.Start();
        thread.Join(500);
        return found ?? Map("window", top.ToInt64());
    }
    static Dictionary<string, object> Under(IntPtr top, int x, int y)
    {
        var e = AutomationElement.FromPoint(new Point(x, y));
        var walker = TreeWalker.ControlViewWalker;
        for (var i = 0; e != null && i < 6; i++, e = walker.GetParent(e))
        {
            var c = e.GetUpdatedCache(Everything(TreeScope.Element));
            var walk = new Walk { Window = top, All = true };
            Visit(c, walk, 0, "");
            var line = walk.Lines.FirstOrDefault();
            if (line != null && !line.Heading) return Map("window", top.ToInt64(), "text", line.Text);
        }
        return Map("window", top.ToInt64());
    }

    // ---- Acting

    // A game with anti-cheat gets nothing from here.
    static IntPtr May(IntPtr h)
    {
        var path = Shield.PathOf(h);
        if (path != "" && Shield.Of(path) != null) throw new Problem("This game has anti-cheat or is played online against others, so Marvis doesn’t press anything in it. Don’t try another way. Tell them.");
        return h;
    }
    static Item May(Item item) { May(item.Window); return item; }
    static Item Get(Dictionary<string, object> r)
    {
        Item item;
        lock (gate)
            if (byId.TryGetValue(N(r, "ref", -1), out item)) return item;
        throw new Problem("There is no " + S(r, "ref") + ". Read the window again and use its numbers.");
    }
    static string NameOf(AutomationElement e)
    {
        var name = Clean(e.Current.Name, 220);
        return name == "" && e.Current.ControlType != ControlType.Edit ? Clean(e.Current.HelpText, 120) : name;
    }
    // The same control as when it was read. A list can reuse one for another entry.
    static AutomationElement Fresh(Item item)
    {
        Live(item.Window);
        try
        {
            var name = NameOf(item.El);
            if (name == item.Name) return item.El;
            var was = item.Name;
            lock (gate) item.Name = name;
            throw new Problem(item.Id + " changed. It was “" + was + "” and is now “" + name + "”. Decide again.");
        }
        catch (ElementNotAvailableException) { }
        // Web apps rebuild parts of a page. The only one with this name is it.
        var walk = Outline(item.Window, true);
        List<Item> same;
        lock (gate)
            same = byKey.Values.Where(i => i != item && i.Window == item.Window && i.Role == item.Role && i.Name == item.Name && i.Id > item.Id).ToList();
        same = same.Where(i => { try { return NameOf(i.El) == i.Name; } catch { return false; } }).ToList();
        if (same.Count != 1 || item.Name == "") throw new Problem(item.Id + " is gone. Read the window again.");
        lock (gate) item.El = same[0].El;
        return item.El;
    }
    static Dictionary<string, object> Describe(Item item)
    {
        var e = Fresh(item);
        var box = e.Current.BoundingRectangle;
        var info = Info(item.Window);
        var found = Map("window", item.Window.ToInt64(), "role", item.Role, "name", item.Name, "secret", item.Secret,
            "exe", info["exe"], "app", info["app"], "title", info["title"], "enabled", e.Current.IsEnabled,
            "blocked", !IsWindowEnabled(item.Host != IntPtr.Zero && IsWindow(item.Host) ? item.Host : item.Window));
        // A switch pressed twice is back where it was.
        try
        {
            object state;
            if (e.TryGetCurrentPattern(TogglePattern.Pattern, out state)) found["on"] = ((TogglePattern)state).Current.ToggleState == ToggleState.On;
            else if (e.TryGetCurrentPattern(ExpandCollapsePattern.Pattern, out state) && ((ExpandCollapsePattern)state).Current.ExpandCollapseState != ExpandCollapseState.LeafNode)
                found["on"] = ((ExpandCollapsePattern)state).Current.ExpandCollapseState == ExpandCollapseState.Expanded;
        }
        catch { }
        if (box.IsEmpty || double.IsInfinity(box.Width) || box.Width < 1 || box.Height < 1) return found;
        found["box"] = new[] { (int)box.X, (int)box.Y, (int)box.Width, (int)box.Height };
        var middle = new POINT { X = (int)(box.X + box.Width / 2), Y = (int)(box.Y + box.Height / 2) };
        // Whether the person can see it, or another window lies over it.
        var over = GetAncestor(WindowFromPoint(middle), 2);
        found["seen"] = !IsIconic(item.Window) && MonitorFromPoint(middle, 0) != IntPtr.Zero && (over == item.Window || over == item.Host);
        return found;
    }
    // Some apps answer a press only when the dialog it opened is closed again.
    static bool Soon(Action act)
    {
        Exception failed = null;
        var thread = new Thread(() => { try { act(); } catch (Exception e) { failed = e; } }) { IsBackground = true };
        thread.Start();
        var ended = thread.Join(1500);
        if (failed is ElementNotEnabledException) throw new Problem("That is disabled now.");
        if (failed != null) throw failed;
        return ended;
    }
    static Dictionary<string, object> Press(Item item, string how)
    {
        var e = Fresh(item);
        if (!e.Current.IsEnabled) throw new Problem("“" + item.Name + "” is disabled now.");
        object invoke, toggle, select, expand;
        e.TryGetCurrentPattern(InvokePattern.Pattern, out invoke);
        e.TryGetCurrentPattern(TogglePattern.Pattern, out toggle);
        e.TryGetCurrentPattern(SelectionItemPattern.Pattern, out select);
        e.TryGetCurrentPattern(ExpandCollapsePattern.Pattern, out expand);
        if (expand != null && ((ExpandCollapsePattern)expand).Current.ExpandCollapseState == ExpandCollapseState.LeafNode) expand = null;
        Action act = null;
        switch (how)
        {
            case "select":
                if (select != null) act = () => ((SelectionItemPattern)select).Select();
                break;
            case "expand":
                if (expand != null) act = () => ((ExpandCollapsePattern)expand).Expand();
                break;
            case "collapse":
                if (expand != null) act = () => ((ExpandCollapsePattern)expand).Collapse();
                break;
            case "focus":
                act = () => e.SetFocus();
                break;
            case "mouse":
            case "double":
            case "right":
                return Click(item, e, how);
            default:
                var chooses = item.Role == "tab" || item.Role == "option";
                if (toggle != null && (item.Role == "checkbox" || invoke == null)) act = () => ((TogglePattern)toggle).Toggle();
                else if (chooses && select != null) act = () => ((SelectionItemPattern)select).Select();
                else if (invoke != null) act = () => ((InvokePattern)invoke).Invoke();
                else if (expand != null)
                {
                    var x = (ExpandCollapsePattern)expand;
                    act = () => { if (x.Current.ExpandCollapseState == ExpandCollapseState.Expanded) x.Collapse(); else x.Expand(); };
                }
                else if (select != null) act = () => ((SelectionItemPattern)select).Select();
                break;
        }
        var above = e;
        for (var i = 0; act == null && how == null && i < 3; i++)
        {
            above = TreeWalker.ControlViewWalker.GetParent(above);
            if (above == null || above.Current.ControlType == ControlType.Window || above.Current.ControlType == ControlType.Document) break;
            object own;
            if (above.TryGetCurrentPattern(InvokePattern.Pattern, out own)) act = () => ((InvokePattern)own).Invoke();
        }
        if (act != null)
        {
            var ended = Soon(act);
            var old = e.Current.FrameworkId == "Win32" || e.Current.FrameworkId == "WinForm";
            if (old && item.Role == "item" && how == null && invoke == null && ended && !IsIconic(item.Window)) Tap(item.Window, e.Current.BoundingRectangle);
            return Map("ok", true, "waiting", !ended);
        }
        if (how != null && how != "press") throw new Problem("“" + item.Name + "” can’t do that.");
        // Older apps hear a click sent straight to them, without the mouse.
        object into;
        if (e.Current.IsOffscreen && e.TryGetCurrentPattern(ScrollItemPattern.Pattern, out into))
        {
            ((ScrollItemPattern)into).ScrollIntoView();
            Thread.Sleep(120);
        }
        if (e.Current.FrameworkId == "Chrome" || e.Current.FrameworkId == "XAML" || e.Current.FrameworkId == "WPF") return Click(item, e, "mouse");
        var box = e.Current.BoundingRectangle;
        if (box.IsEmpty || IsIconic(item.Window)) throw new Problem("“" + item.Name + "” can’t be pressed directly.");
        // Some of these only answer a click where nothing lies over them.
        var middle = new POINT { X = (int)(box.X + box.Width / 2), Y = (int)(box.Y + box.Height / 2) };
        if (e.Current.FrameworkId == "WinForm" && MonitorFromPoint(middle, 0) != IntPtr.Zero && GetAncestor(WindowFromPoint(middle), 2) != item.Window) return Click(item, e, "mouse");
        Tap(item.Window, box);
        return Map("ok", true, "unsure", true);
    }
    static void Tap(IntPtr window, Rect box)
    {
        if (box.IsEmpty) return;
        var at = new POINT { X = (int)(box.X + box.Width / 2), Y = (int)(box.Y + box.Height / 2) };
        var target = window;
        for (var i = 0; i < 12; i++)
        {
            var local = at;
            ScreenToClient(target, ref local);
            var child = ChildWindowFromPointEx(target, local, 5);
            if (child == IntPtr.Zero || child == target) break;
            target = child;
        }
        ScreenToClient(target, ref at);
        var place = new IntPtr((at.Y << 16) | (at.X & 0xffff));
        PostMessage(target, 0x200, IntPtr.Zero, place);
        PostMessage(target, 0x201, new IntPtr(1), place);
        PostMessage(target, 0x202, IntPtr.Zero, place);
    }
    static Dictionary<string, object> Drag(Item item, Dictionary<string, object> r)
    {
        var e = Fresh(item);
        Item other;
        lock (gate) if (!byId.TryGetValue(N(r, "to", -1), out other)) throw new Problem("There is no " + S(r, "to") + ". Read the window again and use its numbers.");
        var goal = Fresh(other);
        Borrow(item.Window, true, () =>
        {
            Rect a = e.Current.BoundingRectangle, b = goal.Current.BoundingRectangle;
            if (a.IsEmpty || b.IsEmpty) throw new Problem("Both have to be on the screen for that.");
            POINT was;
            GetCursorPos(out was);
            double x = a.X + a.Width / 2, y = a.Y + a.Height / 2, tx = b.X + b.Width / 2, ty = b.Y + b.Height / 2;
            SetCursorPos((int)x, (int)y);
            Thread.Sleep(40);
            Send(new List<INPUT> { new INPUT { Type = 0, Mouse = new MOUSEINPUT { Flags = 2 } } });
            try
            {
                for (var i = 1; i <= 24; i++)
                {
                    SetCursorPos((int)(x + (tx - x) * i / 24), (int)(y + (ty - y) * i / 24));
                    // Programs see moves only from real input.
                    Send(new List<INPUT> { new INPUT { Type = 0, Mouse = new MOUSEINPUT { Flags = 1 } } });
                    Thread.Sleep(12);
                }
                Thread.Sleep(120);
            }
            finally { Send(new List<INPUT> { new INPUT { Type = 0, Mouse = new MOUSEINPUT { Flags = 4 } } }); }
            Thread.Sleep(80);
            SetCursorPos(was.X, was.Y);
        });
        return Map("ok", true, "borrowed", true);
    }
    // As a person would, once they pause. The mouse goes back to where it was.
    static Dictionary<string, object> Click(Item item, AutomationElement e, string how)
    {
        object into;
        if (e.Current.IsOffscreen && e.TryGetCurrentPattern(ScrollItemPattern.Pattern, out into))
        {
            ((ScrollItemPattern)into).ScrollIntoView();
            Thread.Sleep(120);
        }
        Borrow(item.Window, true, () =>
        {
            var box = e.Current.BoundingRectangle;
            if (box.IsEmpty || box.Width < 1 || box.Height < 1) throw new Problem("“" + item.Name + "” isn’t on the screen.");
            Point spot;
            if (!e.TryGetClickablePoint(out spot)) spot = new Point(box.X + box.Width / 2, box.Y + box.Height / 2);
            var at = new POINT { X = (int)spot.X, Y = (int)spot.Y };
            // Something else may lie over it, and would get the click.
            var top = GetAncestor(WindowFromPoint(at), 2);
            if (top != item.Window && Pid(top) != Pid(item.Window)) throw new Problem("Something lies over “" + item.Name + "”. Nothing was clicked.");
            POINT was;
            GetCursorPos(out was);
            SetCursorPos(at.X, at.Y);
            Thread.Sleep(30);
            uint down = how == "right" ? 8u : 2u, up = how == "right" ? 16u : 4u;
            var clicks = new List<INPUT>();
            for (var i = 0; i < (how == "double" ? 2 : 1); i++)
            {
                clicks.Add(new INPUT { Type = 0, Mouse = new MOUSEINPUT { Flags = down } });
                clicks.Add(new INPUT { Type = 0, Mouse = new MOUSEINPUT { Flags = up } });
            }
            Send(clicks);
            Arrive(item.Window);
            Thread.Sleep(60);
            SetCursorPos(was.X, was.Y);
        });
        return Map("ok", true, "borrowed", true);
    }
    static Dictionary<string, object> Choose(Item item, string text)
    {
        var e = Fresh(item);
        if (!e.Current.IsEnabled) throw new Problem("“" + item.Name + "” is disabled now.");
        object expand;
        if (!e.TryGetCurrentPattern(ExpandCollapsePattern.Pattern, out expand)) expand = null;
        var names = new List<string>();
        // Browsers shut a list again when their window isn't the active one. Then
        // it gets the front for a moment, as typing does.
        var behind = expand != null && e.Current.FrameworkId == "Chrome" && GetForegroundWindow() != item.Window;
        var done = Pick(item, e, (ExpandCollapsePattern)expand, text, names, behind ? 350 : e.Current.FrameworkId == "Chrome" ? 1000 : 2000);
        // Twice at most, as another window can come up in the middle of it.
        for (var i = 0; i < 2 && done == null && expand != null && e.Current.FrameworkId == "Chrome" && names.Count == 0; i++)
            Borrow(item.Window, true, () => done = Pick(item, e, (ExpandCollapsePattern)expand, text, names, 1000));
        if (done == null) throw new Problem("“" + text + "” isn’t a choice there." + (names.Count > 0 ? " The choices are: " + string.Join(", ", names) + "." : ""));
        return done;
    }
    static Dictionary<string, object> Pick(Item item, AutomationElement e, ExpandCollapsePattern folds, string text, List<string> names, int patience)
    {
        var opened = false;
        var wanted = Plain(text).ToLowerInvariant();
        var clock = Stopwatch.StartNew();
        while (true)
        {
            var choices = new List<AutomationElement>();
            foreach (AutomationElement one in e.FindAll(TreeScope.Descendants, Condition.TrueCondition))
                if (one.Current.ControlType == ControlType.ListItem || one.Current.ControlType == ControlType.MenuItem || one.Current.ControlType == ControlType.DataItem) choices.Add(one);
            if (opened)
                foreach (var h in Popups(item.Window))
                    try
                    {
                        foreach (AutomationElement one in AutomationElement.FromHandle(h).FindAll(TreeScope.Descendants, new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.ListItem))) choices.Add(one);
                    }
                    catch (ElementNotAvailableException) { }
            try
            {
                if (choices.Count > names.Count)
                {
                    var all = choices.Take(30).Select(c => Clean(c.Current.Name, 60)).ToList();
                    names.Clear();
                    names.AddRange(all);
                }
                var hit = choices.FirstOrDefault(c => Plain(c.Current.Name).ToLowerInvariant() == wanted) ?? choices.FirstOrDefault(c => Plain(c.Current.Name).ToLowerInvariant().Contains(wanted));
                if (hit != null)
                {
                    object pattern;
                    var name = Clean(hit.Current.Name, 120);
                    if (hit.TryGetCurrentPattern(SelectionItemPattern.Pattern, out pattern)) Soon(() => ((SelectionItemPattern)pattern).Select());
                    else if (hit.TryGetCurrentPattern(InvokePattern.Pattern, out pattern)) Soon(() => ((InvokePattern)pattern).Invoke());
                    else throw new Problem("“" + name + "” can’t be chosen directly.");
                    Thread.Sleep(60);
                    if (folds != null && opened) try { folds.Collapse(); } catch { }
                    return Map("ok", true, "value", name, "now", Clean(ValueOf(e), 120));
                }
            }
            // The list was shut while it was being read.
            catch (ElementNotAvailableException) { names.Clear(); }
            // Web apps fill the list some time after it unfolds.
            var over = clock.ElapsedMilliseconds > (names.Count > 0 ? Math.Min(700, patience) : patience);
            if (folds == null || (opened && over))
            {
                if (folds != null) try { folds.Collapse(); } catch { }
                return null;
            }
            if (!opened)
            {
                try { folds.Expand(); } catch (InvalidOperationException) { }
                clock.Restart();
            }
            opened = true;
            Thread.Sleep(50);
        }
    }
    static string Plain(string text)
    {
        return Regex.Replace(text ?? "", "\\s+", " ").Trim();
    }
    static string ValueOf(AutomationElement e)
    {
        object pattern;
        if (e.TryGetCurrentPattern(ValuePattern.Pattern, out pattern))
        {
            var value = ((ValuePattern)pattern).Current.Value;
            if (!string.IsNullOrEmpty(value)) return value;
        }
        if (e.TryGetCurrentPattern(TextPattern.Pattern, out pattern))
            try { return ((TextPattern)pattern).DocumentRange.GetText(20000); } catch { }
        return "";
    }
    // Boxes that web apps draw themselves only take keys. Setting their text goes
    // around the app, which then loses it.
    static bool OnlyKeys(AutomationElement e)
    {
        if (e.Current.FrameworkId != "Chrome") return false;
        var child = TreeWalker.RawViewWalker.GetFirstChild(e);
        return child != null || e.Current.ControlType != ControlType.Edit;
    }
    static Dictionary<string, object> Type(Item item, string text, bool add, bool soft)
    {
        if (item.Secret) throw new Problem("That is a password. The person types those.");
        var e = Fresh(item);
        if (e.Current.IsPassword) throw new Problem("That is a password. The person types those.");
        if (!e.Current.IsEnabled) throw new Problem("“" + item.Name + "” is disabled now.");
        object pattern;
        var before = ValueOf(e);
        if (e.TryGetCurrentPattern(ValuePattern.Pattern, out pattern) && !((ValuePattern)pattern).Current.IsReadOnly && !OnlyKeys(e))
        {
            var full = add && before != "" ? before + text : text;
            try
            {
                Soon(() => ((ValuePattern)pattern).SetValue(full));
                for (var i = 0; i < 6; i++)
                {
                    if (Plain(ValueOf(e)) == Plain(full)) return Map("ok", true, "value", Clean(full, 300));
                    Thread.Sleep(40);
                }
            }
            catch (InvalidOperationException) { }
        }
        double number;
        if (e.TryGetCurrentPattern(RangeValuePattern.Pattern, out pattern) && !((RangeValuePattern)pattern).Current.IsReadOnly && double.TryParse(text.Trim().TrimEnd('%'), System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out number))
        {
            var range = (RangeValuePattern)pattern;
            number = Math.Max(range.Current.Minimum, Math.Min(range.Current.Maximum, number));
            Soon(() => range.SetValue(number));
            return Map("ok", true, "value", range.Current.Value.ToString());
        }
        var now = "";
        text = text.Replace("\r\n", "\n");
        // The keyboard is lent for a moment, once the person pauses.
        Borrow(item.Window, true, () =>
        {
            e.SetFocus();
            for (var i = 0; i < 20 && !Holds(e); i++) Thread.Sleep(15);
            if (!Holds(e)) throw new Problem("“" + item.Name + "” didn’t take the keyboard. Nothing was typed.");
            var keys = new List<INPUT>();
            if (add) Chord(keys, new[] { "ctrl", "end" });
            else if (before.Trim() != "") Chord(keys, new[] { "ctrl", "a" });
            for (var from = 0; from < text.Length || keys.Count > 0; from += 60)
            {
                if (from < text.Length) Letters(keys, text.Substring(from, Math.Min(60, text.Length - from)), soft);
                Send(keys);
                keys.Clear();
                Arrive(item.Window);
            }
            // The app reads them in its own time. Until then it keeps the front, or
            // the rest would land in the person's window.
            var clock = Stopwatch.StartNew();
            Thread.Sleep(40);
            while (clock.ElapsedMilliseconds < 800 && GetForegroundWindow() == item.Window)
            {
                try { now = Plain(ValueOf(e)); } catch { }
                if (now.Contains(Plain(text))) break;
                Thread.Sleep(30);
            }
        });
        return Map("ok", true, "borrowed", true, "sure", now.Contains(Plain(text)), "value", Clean(now, 300));
    }
    static bool Holds(AutomationElement e)
    {
        try
        {
            if (e.Current.HasKeyboardFocus) return true;
            var focus = AutomationElement.FocusedElement;
            for (var i = 0; focus != null && i < 8; i++, focus = TreeWalker.RawViewWalker.GetParent(focus))
                if (Automation.Compare(focus, e)) return true;
        }
        catch { }
        return false;
    }
    static Dictionary<string, object> Keys(IntPtr window, Dictionary<string, object> r)
    {
        var item = S(r, "ref") == null ? null : Get(r);
        if (item != null && item.Secret) throw new Problem("That is a password. The person types those.");
        var chord = (S(r, "keys") ?? "").ToLowerInvariant().Split('+').Select(k => k.Trim()).ToArray();
        var keys = new List<INPUT>();
        for (var i = 0; i < Math.Max(1, Math.Min(50, N(r, "times", 1))); i++) Chord(keys, chord);
        Borrow(window, !B(r, "stay"), () =>
        {
            if (item != null)
            {
                var e = Fresh(item);
                e.SetFocus();
                for (var i = 0; i < 20 && !Holds(e); i++) Thread.Sleep(15);
                if (!Holds(e)) throw new Problem("“" + item.Name + "” didn’t take the keyboard. Nothing was pressed.");
            }
            Send(keys);
            Arrive(window);
            Thread.Sleep(90);
        });
        return Map("ok", true);
    }

    // ---- The keyboard, for the few things that need it

    static bool Resting()
    {
        var info = new LASTINPUTINFO { Size = 8 };
        GetLastInputInfo(ref info);
        if (unchecked((uint)Environment.TickCount - info.Time) < 380) return false;
        // Buttons and keys that change what a key means.
        return new[] { 1, 2, 4, 16, 17, 18, 91, 92 }.All(k => (GetAsyncKeyState(k) & 0x8000) == 0);
    }
    static void Borrow(IntPtr window, bool giveBack, Action act)
    {
        window = Enabled(window);
        var clock = Stopwatch.StartNew();
        while (!Resting())
        {
            if (clock.ElapsedMilliseconds > 9000) throw new Problem("The person is typing, and this needs the keyboard for a moment. Nothing was sent. Tell them.");
            Thread.Sleep(30);
        }
        var before = GetForegroundWindow();
        borrowing = giveBack;
        if (!giveBack) Keep(window);
        try
        {
            if (GetAncestor(before, 3) != GetAncestor(window, 3) || !IsWindowEnabled(before)) Front(window);
            // Keys that come while it is still waking up are lost.
            for (var i = 0; i < 40 && Busy(window, 100); i++) Thread.Sleep(20);
            act();
        }
        finally
        {
            if (giveBack && before != IntPtr.Zero && before != window && Pid(before) != Pid(window) && GetForegroundWindow() == window && IsWindow(before) && !IsIconic(before))
                try { Front(before); } catch (Problem) { }
            used = Environment.TickCount;
            borrowing = false;
        }
    }
    static int watching;
    // Some apps come to the front when something in them is pressed. The person
    // is working elsewhere, so their window gets it back at once.
    static Dictionary<string, object> Beside(IntPtr window, Func<Dictionary<string, object>> act)
    {
        var before = GetForegroundWindow();
        if (before == IntPtr.Zero || Pid(before) == Pid(window)) return act();
        var ended = new ManualResetEvent(false);
        Interlocked.Increment(ref watching);
        new Thread(() =>
        {
            try
            {
                var clock = Stopwatch.StartNew();
                while (true)
                {
                    if (!ended.WaitOne(0)) clock.Restart();
                    else if (clock.ElapsedMilliseconds > 700) return;
                    if (!borrowing && GetForegroundWindow() == window)
                    {
                        if (!Clicked(window) && IsWindow(before) && !IsIconic(before)) Front(before);
                        return;
                    }
                    Thread.Sleep(10);
                }
            }
            catch (Problem) { }
            finally { Interlocked.Decrement(ref watching); }
        }) { IsBackground = true }.Start();
        try { return act(); }
        finally { ended.Set(); }
    }
    // Whether the person went to that window with the mouse just now.
    static bool Clicked(IntPtr window)
    {
        var info = new LASTINPUTINFO { Size = 8 };
        GetLastInputInfo(ref info);
        POINT at;
        GetCursorPos(out at);
        return unchecked((uint)Environment.TickCount - info.Time) < 300 && GetAncestor(WindowFromPoint(at), 2) == window;
    }
    // Some apps hold the keyboard with a window nobody sees. Then the app is in
    // front all the same.
    static bool Leads(IntPtr window)
    {
        var front = GetForegroundWindow();
        return front == window || (front != IntPtr.Zero && !IsWindowVisible(front) && IsWindowVisible(window) && Pid(front) == Pid(window));
    }
    static void Front(IntPtr window)
    {
        if (IsIconic(window)) ShowWindow(window, 9);
        var clock = Stopwatch.StartNew();
        for (var i = 0; i < 12; i++)
        {
            // Windows lets the program with the latest input choose the window.
            // This input moves nothing.
            Send(new List<INPUT> { new INPUT { Type = 0, Mouse = new MOUSEINPUT { Flags = 1 } } });
            SetForegroundWindow(window);
            for (var j = 0; j < 6; j++)
            {
                if (Leads(window)) return;
                Thread.Sleep(10);
            }
            // A large app can take seconds over it. Nothing is in front meanwhile.
            while (clock.ElapsedMilliseconds < 8000 && !Leads(window) && (GetForegroundWindow() == IntPtr.Zero || Busy(window, 60))) Thread.Sleep(20);
            if (Leads(window)) return;
        }
        throw new Problem("Windows didn’t bring that window to the front.");
    }
    static readonly Dictionary<string, ushort> codes = new Dictionary<string, ushort>
    {
        { "ctrl", 17 }, { "primary", 17 }, { "win", 91 }, { "meta", 91 }, { "printscreen", 44 }, { "shift", 16 }, { "alt", 18 }, { "enter", 13 }, { "return", 13 }, { "tab", 9 },
        { "escape", 27 }, { "esc", 27 }, { "space", 32 }, { "backspace", 8 }, { "delete", 46 }, { "insert", 45 },
        { "home", 36 }, { "end", 35 }, { "pageup", 33 }, { "pagedown", 34 }, { "left", 37 }, { "up", 38 }, { "right", 39 },
        { "down", 40 }, { ",", 188 }, { ".", 190 }, { "/", 191 }, { "-", 189 }, { "=", 187 }, { "[", 219 }, { "]", 221 },
        { ";", 186 }, { "'", 222 }, { "`", 192 }, { "\\", 220 },
    };
    static readonly HashSet<ushort> far = new HashSet<ushort> { 33, 34, 35, 36, 37, 38, 39, 40, 45, 46 };
    static ushort Code(string key)
    {
        ushort code;
        if (codes.TryGetValue(key, out code)) return code;
        if (Regex.IsMatch(key, "^[a-z0-9]$")) return char.ToUpperInvariant(key[0]);
        var f = Regex.Match(key, "^f(\\d{1,2})$");
        if (f.Success && int.Parse(f.Groups[1].Value) >= 1 && int.Parse(f.Groups[1].Value) <= 12) return (ushort)(111 + int.Parse(f.Groups[1].Value));
        throw new Problem("Unknown key “" + key + "”.");
    }
    static void Chord(List<INPUT> keys, string[] chord)
    {
        var all = chord.Select(Code).ToArray();
        foreach (var k in all) keys.Add(Key(k, 0));
        foreach (var k in all.Reverse()) keys.Add(Key(k, 2));
    }
    static INPUT Key(ushort code, uint flags)
    {
        return new INPUT { Type = 1, Key = new KEYBDINPUT { Code = code, Scan = (ushort)MapVirtualKey(code, 0), Flags = flags | (far.Contains(code) ? 1u : 0u) } };
    }
    static void Letters(List<INPUT> keys, string text, bool soft)
    {
        foreach (var c in text.Replace("\r\n", "\n"))
        {
            if (c == '\n') Chord(keys, soft ? new[] { "shift", "enter" } : new[] { "enter" });
            else if (c == '\t') Chord(keys, new[] { "tab" });
            else if (c >= ' ')
            {
                keys.Add(new INPUT { Type = 1, Key = new KEYBDINPUT { Scan = c, Flags = 4 } });
                keys.Add(new INPUT { Type = 1, Key = new KEYBDINPUT { Scan = c, Flags = 6 } });
            }
        }
    }
    // In one piece, so nothing the person types lands in between.
    static void Send(List<INPUT> keys)
    {
        if (keys.Count == 0) return;
        if (SendInput((uint)keys.Count, keys.ToArray(), Marshal.SizeOf(typeof(INPUT))) != keys.Count)
            throw new Problem("Windows didn’t let Marvis use the keyboard there. That app may run as administrator.");
    }

    // Keys wait in line, behind every program that listens in on them. One more
    // that no keyboard has tells when all before it are through.
    static void Arrive(IntPtr window)
    {
        const ushort last = 0xE8;
        Send(new List<INPUT> { Key(last, 0) });
        var clock = Stopwatch.StartNew();
        while ((GetAsyncKeyState(last) & 0x8000) == 0 && clock.ElapsedMilliseconds < 2000) Thread.Sleep(2);
        Send(new List<INPUT> { Key(last, 2) });
        var front = GetForegroundWindow();
        if (front != window && Pid(front) != Pid(window)) throw new Problem("The person went to another window in the middle of it, so it stopped there. Part of it may have arrived. Read the window before you go on.");
    }

    static Dictionary<string, object> Scroll(Dictionary<string, object> r)
    {
        var how = S(r, "how") ?? "down";
        object pattern;
        AutomationElement e = null;
        if (S(r, "ref") != null)
        {
            var item = Get(r);
            e = Fresh(item);
            if (how == "to")
            {
                if (!e.TryGetCurrentPattern(ScrollItemPattern.Pattern, out pattern)) throw new Problem("That can’t be scrolled to.");
                ((ScrollItemPattern)pattern).ScrollIntoView();
                return Map("ok", true, "window", item.Window.ToInt64());
            }
            for (var i = 0; e != null && i < 20; i++, e = TreeWalker.ControlViewWalker.GetParent(e))
                if (e.TryGetCurrentPattern(ScrollPattern.Pattern, out pattern) && ((ScrollPattern)pattern).Current.VerticallyScrollable) break;
        }
        else
        {
            // The largest part of the window that scrolls.
            var window = Live(W(r));
            if (Silenced(window)) throw new Silent();
            AutomationElementCollection all = null;
            var find = new Thread(() => { try { all = AutomationElement.FromHandle(window).FindAll(TreeScope.Subtree, new PropertyCondition(ScrollPattern.VerticallyScrollableProperty, true)); } catch { } }) { IsBackground = true };
            find.Start();
            if (!find.Join(2500) || all == null) throw new Problem("Nothing there scrolls.");
            double most = 0;
            foreach (AutomationElement one in all)
            {
                var box = one.Current.BoundingRectangle;
                if (box.IsEmpty || one.Current.IsOffscreen || box.Width * box.Height <= most) continue;
                most = box.Width * box.Height;
                e = one;
            }
        }
        if (e == null || !e.TryGetCurrentPattern(ScrollPattern.Pattern, out pattern)) throw new Problem("Nothing there scrolls.");
        var scroll = (ScrollPattern)pattern;
        var now = scroll.Current.VerticalScrollPercent;
        // Nearly one screenful, so a line or two stays for the thread.
        var page = Math.Max(1, scroll.Current.VerticalViewSize);
        var step = page >= 100 ? 0 : N(r, "part", 90) * page / (100 - page);
        var goal = how == "top" ? 0 : how == "bottom" ? 100 : now + (how == "up" ? -step : step);
        goal = Math.Max(0, Math.Min(100, goal));
        if (Math.Abs(goal - now) < 0.01) return Map("ok", true, "end", true);
        scroll.SetScrollPercent(ScrollPattern.NoScroll, goal);
        return Map("ok", true, "end", goal <= 0 || goal >= 100);
    }

    static Dictionary<string, object> Arrange(IntPtr h, string how)
    {
        Keep(h);
        switch (how)
        {
            case "front":
                Front(Enabled(h));
                break;
            case "minimize":
                ShowWindowAsync(h, 7);
                break;
            case "maximize":
                ShowWindowAsync(h, 3);
                break;
            case "restore":
                ShowWindowAsync(h, 4);
                break;
            case "close":
                PostMessage(h, 0x10, IntPtr.Zero, IntPtr.Zero);
                break;
            case "left":
            case "right":
            case "top":
            case "bottom":
            case "other screen":
                Place(h, how);
                break;
            default:
                throw new Problem("Unknown window action.");
        }
        return Map("ok", true);
    }
    static void Place(IntPtr h, string how)
    {
        var big = IsZoomed(h);
        if (IsIconic(h) || big) ShowWindow(h, 4);
        var here = MonitorFromWindow(h, 2);
        var area = Area(here);
        RECT f, seen;
        GetWindowRect(h, out f);
        // Windows draws a clear edge around most windows. Leave it out.
        if (DwmGetWindowAttribute(h, 9, out seen, 16) != 0) seen = f;
        int x, y, w, t;
        if (how == "other screen")
        {
            var screens = new List<IntPtr>();
            EnumDisplayMonitors(IntPtr.Zero, IntPtr.Zero, (IntPtr m, IntPtr dc, ref RECT box, IntPtr l) => { screens.Add(m); return true; }, IntPtr.Zero);
            if (screens.Count < 2) throw new Problem("There is only one screen.");
            var next = Area(screens[(screens.IndexOf(here) + 1) % screens.Count]);
            w = Math.Min(f.R - f.L, next.R - next.L);
            t = Math.Min(f.B - f.T, next.B - next.T);
            x = next.L + Math.Max(0, Math.Min(f.L - area.L, next.R - next.L - w));
            y = next.T + Math.Max(0, Math.Min(f.T - area.T, next.B - next.T - t));
            SetWindowPos(h, IntPtr.Zero, x, y, w, t, 0x4014);
            if (big) ShowWindow(h, 3);
            return;
        }
        int wide = area.R - area.L, tall = area.B - area.T;
        x = area.L + (how == "right" ? wide / 2 : 0);
        y = area.T + (how == "bottom" ? tall / 2 : 0);
        w = how == "left" || how == "right" ? wide / 2 : wide;
        t = how == "top" || how == "bottom" ? tall / 2 : tall;
        SetWindowPos(h, IntPtr.Zero, x - (seen.L - f.L), y - (seen.T - f.T), w + (seen.L - f.L) + (f.R - seen.R), t + (seen.T - f.T) + (f.B - seen.B), 0x4014);
    }
    static RECT Area(IntPtr monitor)
    {
        var info = new MONITORINFO { Size = Marshal.SizeOf(typeof(MONITORINFO)) };
        GetMonitorInfo(monitor, ref info);
        return info.Work;
    }

    // ---- Opening things

    // The desktop opens it, just as if it were clicked there. It then belongs to Windows and not to Marvis, so what
    // people have added to the apps that they open themselves is in this one too.
    static Dictionary<string, object> Open(string target, string with)
    {
        if (string.IsNullOrEmpty(target)) throw new Problem("There is nothing to open.");
        Exception failed = null;
        var thread = new Thread(() => { try { FromDesktop(target, with ?? ""); } catch (Exception e) { failed = e; } }) { IsBackground = true };
        thread.SetApartmentState(ApartmentState.STA);
        thread.Start();
        // Windows can have a question first, such as about a download. That is no reason to open it twice.
        if (thread.Join(5000) && failed != null) throw new Problem("The desktop couldn’t open that.");
        return null;
    }
    static void FromDesktop(string target, string with)
    {
        // The desktop may only put what it opens in front if it's told so.
        uint desktop;
        GetWindowThreadProcessId(GetShellWindow(), out desktop);
        AllowSetForegroundWindow(desktop);
        object place = 0, none = null, found;
        int window;
        var windows = (IShellWindows)new ShellWindows();
        if (windows.FindWindowSW(ref place, ref none, 8, out window, 1, out found) != 0 || found == null) throw new InvalidOperationException();
        Guid browser = typeof(IShellBrowser).GUID, top = new Guid("4C96BE40-915C-11CF-99D3-00AA004AE837"), any = new Guid("00020400-0000-0000-C000-000000000046");
        object shell, items;
        ((IServiceProvider)found).QueryService(ref top, ref browser, out shell);
        IShellView view;
        ((IShellBrowser)shell).QueryActiveShellView(out view);
        view.GetItemObject(0, ref any, out items);
        var application = items.GetType().InvokeMember("Application", BindingFlags.GetProperty, null, items, null);
        var folder = "";
        try { if (Path.IsPathRooted(target)) folder = Path.GetDirectoryName(target) ?? ""; } catch (ArgumentException) { }
        application.GetType().InvokeMember("ShellExecute", BindingFlags.InvokeMethod, null, application, new object[] { target, with, folder, "", 1 });
    }

    // ---- Files, by name

    static readonly HashSet<string> skip = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
    { "node_modules", ".git", "$RECYCLE.BIN", "System Volume Information", "AppData", "Windows", "Program Files", "Program Files (x86)", "ProgramData", "Temp", "obj", ".cache", "Recovery" };
    static Dictionary<string, object> Files(string find, int max)
    {
        var words = Regex.Matches(find.ToLowerInvariant(), "[\\p{L}\\p{N}]+").Cast<Match>().Select(m => m.Value).Take(8).ToArray();
        if (words.Length == 0) throw new Problem("Give a word from the name.");
        var found = new Dictionary<string, DateTime>(StringComparer.OrdinalIgnoreCase);
        // The index of Windows itself, and the folders it leaves out at the same time.
        var indexed = new Dictionary<string, DateTime>(StringComparer.OrdinalIgnoreCase);
        var index = new Thread(() =>
        {
            try
            {
                using (var c = new OleDbConnection("Provider=Search.CollatorDSO;Extended Properties='Application=Windows';"))
                {
                    c.Open();
                    var where = string.Join(" AND ", words.Select(w => "System.FileName LIKE '%" + w + "%'"));
                    var ask = new OleDbCommand("SELECT TOP 60 System.ItemPathDisplay, System.DateModified FROM SystemIndex WHERE SCOPE='file:' AND " + where + " ORDER BY System.DateModified DESC", c) { CommandTimeout = 3 };
                    using (var rows = ask.ExecuteReader())
                        while (rows.Read())
                            if (!rows.IsDBNull(0)) lock (indexed) indexed[rows.GetString(0)] = rows.IsDBNull(1) ? DateTime.MinValue : Convert.ToDateTime(rows.GetValue(1)).ToLocalTime();
                }
            }
            catch { }
        }) { IsBackground = true };
        index.Start();
        var clock = Stopwatch.StartNew();
        var folders = new Queue<string>();
        foreach (var name in new[] { "Desktop", "Downloads", "Documents", "Pictures", "Videos", "Music" })
            folders.Enqueue(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), name));
        var system = Path.GetPathRoot(Environment.SystemDirectory);
        foreach (var drive in DriveInfo.GetDrives())
            if (drive.DriveType == DriveType.Fixed && drive.IsReady && !string.Equals(drive.Name, system, StringComparison.OrdinalIgnoreCase)) folders.Enqueue(drive.Name);
        while (folders.Count > 0 && clock.ElapsedMilliseconds < 2400 && found.Count < 400)
        {
            var folder = folders.Dequeue();
            try
            {
                foreach (var one in new DirectoryInfo(folder).EnumerateFileSystemInfos())
                {
                    var lower = one.Name.ToLowerInvariant();
                    if (words.All(lower.Contains)) found[one.FullName] = one.LastWriteTime;
                    if ((one.Attributes & (FileAttributes.Directory | FileAttributes.ReparsePoint)) == FileAttributes.Directory && !skip.Contains(one.Name) && !one.Name.StartsWith(".")) folders.Enqueue(one.FullName);
                }
            }
            catch { }
        }
        index.Join((int)Math.Max(1, 2600 - clock.ElapsedMilliseconds));
        lock (indexed) foreach (var one in indexed) if (!found.ContainsKey(one.Key)) found[one.Key] = one.Value;
        var list = found.OrderByDescending(p => p.Value).Take(max).Select(p => (object)Map("path", p.Key, "changed", p.Value == DateTime.MinValue ? "" : p.Value.ToString("yyyy-MM-dd HH:mm"), "folder", Directory.Exists(p.Key))).ToList();
        return Map("files", list, "more", Math.Max(0, found.Count - max), "complete", folders.Count == 0);
    }

    // ---- Sound

    static Dictionary<string, object> Volume(Dictionary<string, object> r)
    {
        var devices = (IMMDeviceEnumerator)new MMDeviceEnumerator();
        IMMDevice device;
        Marshal.ThrowExceptionForHR(devices.GetDefaultAudioEndpoint(0, 1, out device));
        object found;
        var id = typeof(IAudioEndpointVolume).GUID;
        Marshal.ThrowExceptionForHR(device.Activate(ref id, 23, IntPtr.Zero, out found));
        var volume = (IAudioEndpointVolume)found;
        var none = Guid.Empty;
        if (S(r, "level") != null) volume.SetMasterVolumeLevelScalar(Math.Max(0, Math.Min(100, N(r, "level", 50))) / 100f, ref none);
        float now;
        volume.GetMasterVolumeLevelScalar(out now);
        if (S(r, "by") != null)
        {
            volume.SetMasterVolumeLevelScalar(Math.Max(0, Math.Min(1, now + N(r, "by", 0) / 100f)), ref none);
            volume.GetMasterVolumeLevelScalar(out now);
        }
        if (r.ContainsKey("mute")) volume.SetMute(B(r, "mute"), ref none);
        bool mute;
        volume.GetMute(out mute);
        var key = S(r, "media");
        // Windows has one key for play and pause. When nothing sounds, it would start something.
        if (key == "pause" && !mute && !Sounds(device)) return Map("level", (int)Math.Round(now * 100), "mute", mute, "quiet", true);
        if (key != null)
        {
            var code = (ushort)(key == "next" ? 0xB0 : key == "previous" ? 0xB1 : 0xB3);
            Send(new List<INPUT> { new INPUT { Type = 1, Key = new KEYBDINPUT { Code = code, Flags = 1 } }, new INPUT { Type = 1, Key = new KEYBDINPUT { Code = code, Flags = 3 } } });
        }
        return Map("level", (int)Math.Round(now * 100), "mute", mute);
    }

    static bool Sounds(IMMDevice device)
    {
        object found;
        var id = typeof(IAudioMeterInformation).GUID;
        if (device.Activate(ref id, 23, IntPtr.Zero, out found) != 0) return true;
        for (var i = 0; i < 14; i++)
        {
            float peak;
            if (((IAudioMeterInformation)found).GetPeakValue(out peak) != 0 || peak > 0.0004f) return true;
            Thread.Sleep(25);
        }
        return false;
    }

    // ---- Illustrator and Photoshop, through their own scripting

    static Dictionary<string, object> Script(string app, string code)
    {
        if (app == "aftereffects") return AfterEffects(code);
        var names = new Dictionary<string, string> { { "illustrator", "Illustrator" }, { "photoshop", "Photoshop" }, { "indesign", "InDesign" } };
        string name;
        if (!names.TryGetValue(app ?? "", out name)) throw new Problem("That app has no scripting that Marvis can use. Work it through its window.");
        if (Process.GetProcessesByName(name).Length == 0) throw new Problem(name + " isn’t open. Open it first.");
        object result = null;
        Exception failed = null;
        var thread = new Thread(() =>
        {
            for (var i = 0; ; i++)
                try
                {
                    var type = System.Type.GetTypeFromProgID(name + ".Application", true);
                    var it = Activator.CreateInstance(type);
                    result = name == "InDesign"
                        ? type.InvokeMember("DoScript", BindingFlags.InvokeMethod, null, it, new object[] { code, 1246973031 })
                        : type.InvokeMember("DoJavaScript", BindingFlags.InvokeMethod, null, it, new object[] { code });
                    return;
                }
                catch (Exception e)
                {
                    failed = e is TargetInvocationException && e.InnerException != null ? e.InnerException : e;
                    var com = failed as COMException;
                    // Busy, for example while the person drags something.
                    if (com == null || i >= 20 || (com.ErrorCode != unchecked((int)0x80010001) && com.ErrorCode != unchecked((int)0x8001010A))) return;
                    failed = null;
                    Thread.Sleep(250);
                }
        }) { IsBackground = true };
        thread.SetApartmentState(ApartmentState.STA);
        thread.Start();
        if (!thread.Join(120000)) throw new Problem(name + " didn’t answer. A dialog may be open there.");
        if (failed != null) throw new Problem(name + " said: " + Clean(failed.Message, 400));
        var text = result == null ? "" : result.ToString();
        return Map("text", text.Length > 12000 ? text.Substring(0, 12000) + "…" : text);
    }
    // It takes a script file from its own program and gives no answer back, so the
    // script writes one down.
    static Dictionary<string, object> AfterEffects(string code)
    {
        var running = Process.GetProcessesByName("AfterFX").FirstOrDefault();
        if (running == null) throw new Problem("After Effects isn’t open. Open it first.");
        var folder = Path.Combine(Path.GetTempPath(), "marvis-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(folder);
        try
        {
            var script = Path.Combine(folder, "step.jsx");
            var said = Path.Combine(folder, "said.txt");
            File.WriteAllText(script, "(function () { var said; app.beginUndoGroup(\"Marvis\"); try { said = \"ok:\" + eval(" + json.Serialize(code) + "); } catch (e) { said = \"no:\" + e; } app.endUndoGroup(); var f = new File(" + json.Serialize(said.Replace('\\', '/')) + "); f.encoding = \"UTF-8\"; if (f.open(\"w\")) { f.write(said); f.close(); } })();", new UTF8Encoding(true));
            Process.Start(new ProcessStartInfo(running.MainModule.FileName, "-r \"" + script + "\"") { UseShellExecute = false });
            var clock = Stopwatch.StartNew();
            while (clock.ElapsedMilliseconds < 20000)
            {
                Thread.Sleep(120);
                if (!File.Exists(said)) continue;
                Thread.Sleep(60);
                var text = File.ReadAllText(said);
                if (text.StartsWith("no:")) throw new Problem("After Effects said: " + Clean(text.Substring(3), 400));
                return Map("text", text.StartsWith("ok:") ? text.Substring(3) : text);
            }
            return Map("text", "It was sent, but After Effects gave no answer. If scripts can’t write files there, turn that on under Preferences, Scripting & Expressions. Read its window to check.");
        }
        finally { try { Directory.Delete(folder, true); } catch { } }
    }

    // ---- What Windows offers

    [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
    [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int X, Y; public uint Data, Flags, Time; public IntPtr Extra; }
    [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort Code, Scan; public uint Flags, Time; public IntPtr Extra; }
    [StructLayout(LayoutKind.Explicit)] struct INPUT { [FieldOffset(0)] public uint Type; [FieldOffset(8)] public MOUSEINPUT Mouse; [FieldOffset(8)] public KEYBDINPUT Key; }
    [StructLayout(LayoutKind.Sequential)] struct LASTINPUTINFO { public uint Size, Time; }
    [StructLayout(LayoutKind.Sequential)] struct MONITORINFO { public int Size; public RECT Monitor, Work; public uint Flags; }
    delegate bool EnumProc(IntPtr h, IntPtr l);
    delegate bool MonitorProc(IntPtr monitor, IntPtr dc, ref RECT box, IntPtr l);
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr value);
    [StructLayout(LayoutKind.Sequential)] struct BITMAPINFOHEADER { public int Size, Width, Height; public short Planes, Bits; public int Compression, SizeImage, XPels, YPels, Used, Important; public int Mask; }
    [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr h, IntPtr dc, uint how);
    [DllImport("gdi32.dll")] static extern IntPtr CreateCompatibleDC(IntPtr dc);
    [DllImport("gdi32.dll")] static extern IntPtr CreateDIBSection(IntPtr dc, ref BITMAPINFOHEADER head, uint use, out IntPtr bits, IntPtr section, uint offset);
    [DllImport("gdi32.dll")] static extern IntPtr SelectObject(IntPtr dc, IntPtr one);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr one);
    [DllImport("gdi32.dll")] static extern bool DeleteDC(IntPtr dc);
    [DllImport("gdi32.dll")] static extern bool GdiFlush();
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
    [DllImport("user32.dll")] static extern bool EnumDisplayMonitors(IntPtr dc, IntPtr clip, MonitorProc f, IntPtr l);
    [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref MONITORINFO info);
    [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint flags);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsHungAppWindow(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr h, uint m, IntPtr w, IntPtr l, uint flags, uint ms, out IntPtr answer);
    [DllImport("ntdll.dll")] static extern int NtQueryInformationProcess(IntPtr p, int what, IntPtr[] about, int size, out int got);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [StructLayout(LayoutKind.Sequential)] struct WINDOWPLACEMENT { public int Length, Flags, Show, MinX, MinY, MaxX, MaxY, L, T, R, B; }
    [DllImport("user32.dll")] static extern bool GetWindowPlacement(IntPtr h, ref WINDOWPLACEMENT place);
    [DllImport("user32.dll")] static extern bool SetWindowPlacement(IntPtr h, ref WINDOWPLACEMENT place);
    [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll")] static extern IntPtr GetWindowLongPtr(IntPtr h, int index);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint which);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint which);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT p);
    [DllImport("user32.dll")] static extern IntPtr MonitorFromPoint(POINT p, uint flags);
    [DllImport("user32.dll")] static extern IntPtr ChildWindowFromPointEx(IntPtr h, POINT p, uint flags);
    [DllImport("user32.dll")] static extern bool ScreenToClient(IntPtr h, ref POINT p);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int how);
    [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr h, int how);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int t, uint flags);
    [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LASTINPUTINFO info);
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT p);
    [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] static extern uint MapVirtualKey(uint code, uint how);
    [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, INPUT[] inputs, int size);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int what, out int value, int size);
    [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll")] static extern bool GetProcessTimes(IntPtr p, out long began, out long ended, out long kernel, out long user);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr p, uint flags, StringBuilder path, ref int size);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int what, out RECT value, int size);

    [DllImport("user32.dll")] static extern IntPtr GetShellWindow();
    [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(uint pid);
    [ComImport, Guid("9BA05972-F6A8-11CF-A442-00A0C90A8F39")] class ShellWindows { }
    [ComImport, Guid("85CB6900-4D95-11CF-960C-0080C7F4EE85"), InterfaceType(ComInterfaceType.InterfaceIsDual)]
    interface IShellWindows
    {
        void A(); void B(); void C(); void D(); void E(); void F(); void G(); void H();
        [PreserveSig] int FindWindowSW([In] ref object place, [In] ref object root, int kind, out int window, int options, [MarshalAs(UnmanagedType.IDispatch)] out object found);
    }
    [ComImport, Guid("6D5140C1-7436-11CE-8034-00AA006009FA"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IServiceProvider
    {
        void QueryService(ref Guid service, ref Guid id, [MarshalAs(UnmanagedType.IUnknown)] out object found);
    }
    [ComImport, Guid("000214E2-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IShellBrowser
    {
        void A(); void B(); void C(); void D(); void E(); void F(); void G(); void H(); void I(); void J(); void K(); void L();
        void QueryActiveShellView(out IShellView view);
    }
    [ComImport, Guid("000214E3-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IShellView
    {
        void A(); void B(); void C(); void D(); void E(); void F(); void G(); void H(); void I(); void J(); void K(); void L();
        void GetItemObject(uint what, ref Guid id, [MarshalAs(UnmanagedType.IDispatch)] out object found);
    }

    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumerator { }
    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceEnumerator
    {
        int Skip();
        [PreserveSig] int GetDefaultAudioEndpoint(int flow, int role, out IMMDevice device);
    }
    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDevice
    {
        [PreserveSig] int Activate(ref Guid id, int context, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object found);
    }
    [ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioEndpointVolume
    {
        int A(); int B(); int C(); int D();
        int SetMasterVolumeLevelScalar(float level, ref Guid context);
        int E();
        int GetMasterVolumeLevelScalar(out float level);
        int F(); int G(); int H(); int I();
        int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid context);
        int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
    }
    [ComImport, Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioMeterInformation
    {
        [PreserveSig] int GetPeakValue(out float peak);
    }
}
