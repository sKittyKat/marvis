// What the programs on this computer are doing, also those without a window: how
// they were started, how hard they work, and which files they write to. So a
// render or a conversion can be followed by what it writes, without a picture.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

static class Programs
{
    class One
    {
        public int Id, Parent;
        public long Began;
        public double Spent;
        public string Exe = "", Path = "", Command = "";
    }
    static readonly object gate = new object();
    static readonly Dictionary<string, KeyValuePair<long, double>> before = new Dictionary<string, KeyValuePair<long, double>>();
    // Asking about some files never returns. A program that had one isn't asked again.
    static readonly HashSet<string> stuck = new HashSet<string>();
    static int fileKind = -1;

    static List<One> All()
    {
        var all = new List<One>();
        foreach (var process in Process.GetProcesses())
            using (process)
            {
                var p = OpenProcess(0x1000, false, process.Id);
                if (p == IntPtr.Zero) continue;
                try
                {
                    long began, ended, kernel, user;
                    if (!GetProcessTimes(p, out began, out ended, out kernel, out user)) continue;
                    var about = new IntPtr[6];
                    int got;
                    var one = new One { Id = process.Id, Began = began, Spent = (kernel + user) / 1e7 };
                    if (Query(p, 0, about, IntPtr.Size * 6, out got) == 0) one.Parent = (int)about[5].ToInt64();
                    var path = new StringBuilder(1024);
                    var size = path.Capacity;
                    if (QueryFullProcessImageName(p, 0, path, ref size)) one.Path = path.ToString();
                    one.Exe = one.Path == "" ? process.ProcessName : Path.GetFileNameWithoutExtension(one.Path);
                    one.Command = Command(p);
                    all.Add(one);
                }
                catch (Exception) { }
                finally { CloseHandle(p); }
            }
        return all;
    }
    static string Command(IntPtr p)
    {
        int size;
        QueryBytes(p, 60, IntPtr.Zero, 0, out size);
        if (size <= 16 || size > 200000) return "";
        var at = Marshal.AllocHGlobal(size);
        try
        {
            int got;
            if (QueryBytes(p, 60, at, size, out got) != 0) return "";
            var text = Marshal.ReadIntPtr(at, 8);
            return text == IntPtr.Zero ? "" : Marshal.PtrToStringUni(text, (Marshal.ReadInt16(at) & 0xFFFF) / 2);
        }
        finally { Marshal.FreeHGlobal(at); }
    }
    // Processor cores in use since this was last asked, or -1 the first time.
    static double Cores(One one)
    {
        var key = one.Id + " " + one.Began;
        var now = Stopwatch.GetTimestamp();
        KeyValuePair<long, double> last;
        var known = before.TryGetValue(key, out last);
        var over = (now - last.Key) / (double)Stopwatch.Frequency;
        if (known && over < 0.2) return -1;
        before[key] = new KeyValuePair<long, double>(now, one.Spent);
        return known && over < 120 ? Math.Round(Math.Max(0, one.Spent - last.Value) / over, 2) : -1;
    }

    // names: exact names of programs. find: words in the name or in how it was
    // started. Without either, those that work hardest right now.
    public static List<object> List(IEnumerable<string> names, string find, bool files, int most, int self)
    {
        lock (gate)
        {
            var all = All();
            var wanted = names == null ? null : new HashSet<string>(names, StringComparer.OrdinalIgnoreCase);
            var words = (find ?? "").Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries);
            Func<One, bool> fits = one => one.Id != self && one.Parent != self &&
                (wanted == null || wanted.Contains(one.Exe)) &&
                words.All(word => (one.Exe + " " + one.Command).IndexOf(word, StringComparison.OrdinalIgnoreCase) >= 0);
            var some = all.Where(fits).ToList();
            var cores = some.ToDictionary(one => one, Cores);
            if (wanted == null && words.Length == 0)
            {
                Thread.Sleep(350);
                var later = All().ToDictionary(one => one.Id + " " + one.Began);
                foreach (var one in some)
                {
                    One then;
                    if (later.TryGetValue(one.Id + " " + one.Began, out then)) cores[one] = Math.Round((then.Spent - one.Spent) / 0.35, 2);
                }
                some = some.Where(one => cores[one] >= 0.2 && one.Exe != "").ToList();
            }
            if (before.Count > 3000) before.Clear();
            var said = new List<object>();
            foreach (var one in some.OrderByDescending(one => cores[one]).ThenByDescending(one => one.Began).Take(most))
            {
                var parent = all.FirstOrDefault(x => x.Id == one.Parent && x.Began <= one.Began);
                var about = new Dictionary<string, object> {
                    { "pid", one.Id }, { "exe", one.Exe }, { "command", Cut(one.Command) },
                    { "began", one.Began / 10000 - 11644473600000L }, { "cores", cores[one] }, { "spent", Math.Round(one.Spent, 1) },
                    { "parent", parent == null ? "" : parent.Exe }, { "started", parent == null ? "" : Cut(parent.Command) },
                };
                // Protected games are left alone altogether.
                if (files && one.Path != "" && Shield.Of(one.Path) == null) Files(one, about);
                said.Add(about);
            }
            return said;
        }
    }
    static string Cut(string text) { return text.Length > 1500 ? text.Substring(0, 1500) : text; }

    // The folder it works in, and the files it has open to write to.
    static void Files(One one, Dictionary<string, object> about)
    {
        var key = one.Id + " " + one.Began;
        if (stuck.Contains(key)) return;
        var found = new List<KeyValuePair<string, bool>>();
        var over = false;
        var look = new Thread(() => { try { Open(one.Id, found); } catch (Exception) { } over = true; }) { IsBackground = true };
        look.Start();
        look.Join(700);
        if (!over) stuck.Add(key);
        var windows = Environment.GetFolderPath(Environment.SpecialFolder.Windows);
        var writes = new List<object>();
        lock (found)
            foreach (var file in found.GroupBy(x => x.Key).Select(x => x.First()))
            {
                if (file.Key.StartsWith(windows, StringComparison.OrdinalIgnoreCase)) continue;
                try
                {
                    if ((File.GetAttributes(file.Key) & FileAttributes.Directory) != 0) { if (!about.ContainsKey("folder")) about["folder"] = file.Key; continue; }
                    if (!file.Value || writes.Count >= 20) continue;
                    var size = new FileInfo(file.Key);
                    writes.Add(new Dictionary<string, object> { { "path", file.Key }, { "size", size.Length }, { "changed", (size.LastWriteTimeUtc.Ticks - 621355968000000000L) / 10000 } });
                }
                catch (Exception) { }
            }
        about["writes"] = writes;
    }
    static void Open(int id, List<KeyValuePair<string, bool>> found)
    {
        if (fileKind < 0) fileKind = Kind();
        var p = OpenProcess(0x440, false, id);
        if (p == IntPtr.Zero) return;
        try
        {
            foreach (var one in Handles(p))
            {
                if (one[2] != fileKind) continue;
                IntPtr mine;
                if (!DuplicateHandle(p, new IntPtr(one[0]), GetCurrentProcess(), out mine, 0, false, 2)) continue;
                try
                {
                    // A pipe or a console, rather than a file.
                    if (GetFileType(mine) != 1) continue;
                    var path = new StringBuilder(1100);
                    var size = GetFinalPathNameByHandle(mine, path, path.Capacity, 0);
                    if (size == 0 || size >= path.Capacity) continue;
                    var name = path.ToString();
                    if (name.StartsWith(@"\\?\UNC\")) name = @"\\" + name.Substring(8);
                    else if (name.StartsWith(@"\\?\")) name = name.Substring(4);
                    lock (found) found.Add(new KeyValuePair<string, bool>(name, (one[1] & 6) != 0));
                }
                finally { CloseHandle(mine); }
            }
        }
        finally { CloseHandle(p); }
    }
    // Each one as its number, what it may do, and its kind.
    static List<long[]> Handles(IntPtr p)
    {
        var all = new List<long[]>();
        var size = 1 << 17;
        for (var i = 0; i < 8; i++)
        {
            var at = Marshal.AllocHGlobal(size);
            try
            {
                int got;
                var said = QueryBytes(p, 51, at, size, out got);
                if (said == unchecked((int)0xC0000004)) { size = Math.Max(size * 2, got + 8192); continue; }
                if (said != 0) return all;
                var count = Marshal.ReadInt64(at);
                for (long n = 0; n < count && 16 + (n + 1) * 40 <= size; n++)
                {
                    var one = 16 + (int)n * 40;
                    all.Add(new[] { Marshal.ReadInt64(at, one), Marshal.ReadInt32(at, one + 24) & 0xFFFFFFFFL, Marshal.ReadInt32(at, one + 28) });
                }
                return all;
            }
            finally { Marshal.FreeHGlobal(at); }
        }
        return all;
    }
    // Windows numbers its kinds of handles anew each time it starts.
    static int Kind()
    {
        using (var own = new FileStream(Process.GetCurrentProcess().MainModule.FileName, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        {
            var mine = own.SafeFileHandle.DangerousGetHandle().ToInt64();
            foreach (var one in Handles(GetCurrentProcess())) if (one[0] == mine) return (int)one[2];
        }
        return -1;
    }

    [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, int pid);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
    [DllImport("kernel32.dll")] static extern int GetFileType(IntPtr h);
    [DllImport("kernel32.dll")] static extern bool GetProcessTimes(IntPtr p, out long began, out long ended, out long kernel, out long user);
    [DllImport("kernel32.dll")] static extern bool DuplicateHandle(IntPtr from, IntPtr h, IntPtr to, out IntPtr mine, uint access, bool inherit, uint how);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern int GetFinalPathNameByHandle(IntPtr h, StringBuilder path, int size, uint how);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr p, uint flags, StringBuilder path, ref int size);
    [DllImport("ntdll.dll", EntryPoint = "NtQueryInformationProcess")] static extern int Query(IntPtr p, int what, IntPtr[] about, int size, out int got);
    [DllImport("ntdll.dll", EntryPoint = "NtQueryInformationProcess")] static extern int QueryBytes(IntPtr p, int what, IntPtr about, int size, out int got);
}
