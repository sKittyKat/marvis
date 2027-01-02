// What goes on around the work: whether something fills the screen, which tabs a
// browser has, and what the person copied. What they copied is only handed to
// Marvis, which keeps it in its memory. Nothing is written down here.
using System;
using System.Collections.Generic;
using System.Collections.Specialized;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Automation;
using Forms = System.Windows.Forms;

static class Around
{
    [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
    [StructLayout(LayoutKind.Sequential)] struct MONITORINFO { public int Size; public RECT Monitor, Work; public uint Flags; }
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint flags);
    [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref MONITORINFO info);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder text, int size);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] static extern IntPtr GetWindowLongPtr(IntPtr h, int i);
    [DllImport("user32.dll")] static extern uint GetClipboardSequenceNumber();

    static Dictionary<string, object> Map(params object[] all)
    {
        var map = new Dictionary<string, object>();
        for (var i = 0; i + 1 < all.Length; i += 2) map[(string)all[i]] = all[i + 1];
        return map;
    }
    // The window in front, if it covers a whole screen and has no title bar.
    public static IntPtr Filling()
    {
        var h = GetForegroundWindow();
        if (h == IntPtr.Zero || (GetWindowLongPtr(h, -16).ToInt64() & 0xC00000) == 0xC00000) return IntPtr.Zero;
        var name = new StringBuilder(80);
        GetClassName(h, name, 80);
        if (new[] { "Progman", "WorkerW", "Shell_TrayWnd", "XamlExplorerHostIslandWindow" }.Contains(name.ToString())) return IntPtr.Zero;
        RECT r;
        var info = new MONITORINFO { Size = Marshal.SizeOf(typeof(MONITORINFO)) };
        if (!GetWindowRect(h, out r) || !GetMonitorInfo(MonitorFromWindow(h, 2), ref info)) return IntPtr.Zero;
        var m = info.Monitor;
        return r.L <= m.L && r.T <= m.T && r.R >= m.R && r.B >= m.B ? h : IntPtr.Zero;
    }
    // The tabs of a browser, without going through the page itself.
    public static Dictionary<string, object> Tabs(IntPtr window)
    {
        var names = new List<string>();
        var chosen = "";
        var left = 900;
        var walker = TreeWalker.RawViewWalker;
        Action<AutomationElement, int> look = null;
        look = (e, depth) =>
        {
            for (var one = walker.GetFirstChild(e); one != null && left-- > 0; one = walker.GetNextSibling(one))
            {
                ControlType type;
                try { type = one.Current.ControlType; } catch (ElementNotAvailableException) { continue; }
                if (type == ControlType.Document) continue;
                if (type == ControlType.TabItem)
                {
                    var name = one.Current.Name ?? "";
                    names.Add(name);
                    object pattern;
                    if (one.TryGetCurrentPattern(SelectionItemPattern.Pattern, out pattern) && ((SelectionItemPattern)pattern).Current.IsSelected) chosen = name;
                    continue;
                }
                if (depth < 14) look(one, depth + 1);
            }
        };
        look(AutomationElement.FromHandle(window), 0);
        return Map("names", names, "chosen", chosen);
    }

    static T Sta<T>(Func<T> act)
    {
        var result = default(T);
        Exception failed = null;
        var thread = new Thread(() => { try { result = act(); } catch (Exception e) { failed = e; } }) { IsBackground = true };
        thread.SetApartmentState(ApartmentState.STA);
        thread.Start();
        if (!thread.Join(4000)) throw new Exception("The clipboard didn’t answer.");
        if (failed != null) throw new Exception(failed.Message);
        return result;
    }
    // Nothing but a number, unless something was copied since.
    public static Dictionary<string, object> Copied(long since, bool pictures)
    {
        var now = (long)GetClipboardSequenceNumber();
        if (now == since || now == 0) return Map("seq", since);
        if (since < 0) return Map("seq", now);
        return Sta(() =>
        {
            var all = Forms.Clipboard.GetDataObject();
            if (all == null) return Map("seq", now);
            // Password managers mark what nobody should keep.
            var formats = all.GetFormats(false);
            if (formats.Any(one => one == "ExcludeClipboardContentFromMonitorProcessing" || one == "Clipboard Viewer Ignore" || one == "x-kde-passwordManagerHint")) return Map("seq", now, "secret", true);
            if (formats.Contains("CanIncludeInClipboardHistory"))
            {
                var stream = all.GetData("CanIncludeInClipboardHistory") as MemoryStream;
                if (stream != null && stream.Length >= 4 && BitConverter.ToInt32(stream.ToArray(), 0) == 0) return Map("seq", now, "secret", true);
            }
            if (Forms.Clipboard.ContainsFileDropList()) return Map("seq", now, "files", Forms.Clipboard.GetFileDropList().Cast<string>().Take(50).ToList());
            if (Forms.Clipboard.ContainsText())
            {
                var text = Forms.Clipboard.GetText();
                return Map("seq", now, "text", text.Length > 20000 ? text.Substring(0, 20000) : text);
            }
            if (pictures && Forms.Clipboard.ContainsImage())
                using (var image = Forms.Clipboard.GetImage())
                {
                    if (image == null || (long)image.Width * image.Height > 9000000) return Map("seq", now);
                    using (var bytes = new MemoryStream())
                    {
                        image.Save(bytes, ImageFormat.Png);
                        return Map("seq", now, "image", Convert.ToBase64String(bytes.ToArray()), "width", image.Width, "height", image.Height);
                    }
                }
            return Map("seq", now);
        });
    }
    public static Dictionary<string, object> Put(string text, IEnumerable<string> files, string image)
    {
        return Sta(() =>
        {
            if (files != null)
            {
                var list = new StringCollection();
                list.AddRange(files.Where(one => File.Exists(one) || Directory.Exists(one)).ToArray());
                if (list.Count == 0) throw new Exception("Those files aren’t there anymore.");
                Forms.Clipboard.SetFileDropList(list);
            }
            else if (image != null)
                using (var bytes = new MemoryStream(Convert.FromBase64String(image)))
                using (var one = Image.FromStream(bytes))
                    Forms.Clipboard.SetDataObject(new Forms.DataObject(Forms.DataFormats.Bitmap, new Bitmap(one)), true, 5, 60);
            else Forms.Clipboard.SetDataObject(text ?? "", true, 5, 60);
            return Map("seq", (long)GetClipboardSequenceNumber());
        });
    }
}
