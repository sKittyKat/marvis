// Gives a program file another name, version and, if there is one, icon in its
// details, and changes nothing else. The signature goes, because it was for the
// file as it came. The licence that names the authors lies beside the program.
//   program.exe <from.exe> <to.exe> <icon.ico or -> <file name> <title> <product> <version>
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

static class Program
{
    const int Icon = 3, GroupIcon = 14, VersionInfo = 16;
    delegate bool EachName(IntPtr module, IntPtr type, IntPtr name, IntPtr more);
    delegate bool EachLanguage(IntPtr module, IntPtr type, IntPtr name, ushort language, IntPtr more);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr LoadLibraryEx(string file, IntPtr no, uint flags);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool FreeLibrary(IntPtr module);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool EnumResourceNames(IntPtr module, IntPtr type, EachName each, IntPtr more);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool EnumResourceLanguages(IntPtr module, IntPtr type, IntPtr name, EachLanguage each, IntPtr more);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr BeginUpdateResource(string file, bool empty);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool UpdateResource(IntPtr update, IntPtr type, IntPtr name, ushort language, byte[] data, int size);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool EndUpdateResource(IntPtr update, bool discard);
    [DllImport("imagehlp.dll", SetLastError = true)] static extern bool ImageRemoveCertificate(IntPtr file, uint index);

    static void Must(bool done, string what)
    {
        if (!done) throw new Exception(what + ": " + new Win32Exception(Marshal.GetLastWin32Error()).Message);
    }

    // One block of the version details: its length, the length of its value, whether
    // that is text, a key, then the value and the blocks inside, each on 4 bytes.
    static byte[] Block(string key, bool text, byte[] value, params byte[][] inside)
    {
        var body = new MemoryStream();
        var write = new BinaryWriter(body, Encoding.Unicode);
        Action pad = () => { while (body.Length % 4 != 0) write.Write((byte)0); };
        write.Write((ushort)0);
        write.Write((ushort)(text ? value.Length / 2 : value.Length));
        write.Write((ushort)(text ? 1 : 0));
        write.Write(Encoding.Unicode.GetBytes(key + "\0"));
        pad();
        write.Write(value);
        foreach (var one in inside) { pad(); write.Write(one); }
        var all = body.ToArray();
        BitConverter.GetBytes((ushort)all.Length).CopyTo(all, 0);
        return all;
    }

    static byte[] Details(string file, string title, string product, string version)
    {
        var parts = Array.ConvertAll((version + ".0").Split('.'), uint.Parse);
        uint high = parts[0] << 16 | parts[1], low = parts[2] << 16 | parts[3];
        var fixedInfo = new MemoryStream();
        var write = new BinaryWriter(fixedInfo);
        foreach (var number in new uint[] { 0xFEEF04BD, 0x10000, high, low, high, low, 0x3F, 0, 0x40004, 1, 0, 0, 0 }) write.Write(number);
        var texts = new List<byte[]>();
        Action<string, string> say = (key, value) => texts.Add(Block(key, true, Encoding.Unicode.GetBytes((value ?? "") + "\0")));
        say("CompanyName", product);
        say("FileDescription", title);
        say("FileVersion", version);
        say("InternalName", file);
        say("LegalCopyright", "MIT licence, see the LICENSE file");
        say("OriginalFilename", file);
        say("ProductName", product);
        say("ProductVersion", version);
        return Block("VS_VERSION_INFO", false, fixedInfo.ToArray(),
            Block("StringFileInfo", true, new byte[0], Block("040904b0", true, new byte[0], texts.ToArray())),
            Block("VarFileInfo", true, new byte[0], Block("Translation", false, new byte[] { 0x09, 0x04, 0xB0, 0x04 })));
    }

    // An .ico is a list and then the pictures. In a program each picture is on its
    // own, and the list has their numbers in place of where they start.
    static void Icons(IntPtr update, byte[] ico, IntPtr name, ushort language)
    {
        const int first = 700;
        var list = new MemoryStream();
        list.Write(ico, 0, 6);
        for (int i = 0; i < BitConverter.ToUInt16(ico, 4); i++)
        {
            int at = 6 + i * 16, size = BitConverter.ToInt32(ico, at + 8), start = BitConverter.ToInt32(ico, at + 12);
            var picture = new byte[size];
            Array.Copy(ico, start, picture, 0, size);
            Must(UpdateResource(update, new IntPtr(Icon), new IntPtr(first + i), language, picture, size), "Icon");
            list.Write(ico, at, 12);
            list.Write(BitConverter.GetBytes((ushort)(first + i)), 0, 2);
        }
        var names = list.ToArray();
        Must(UpdateResource(update, new IntPtr(GroupIcon), name, language, names, names.Length), "Icons");
    }

    static int Main(string[] args)
    {
        string from = args[0], to = args[1], icon = args[2];
        // Where the details and the first icon are. A name can be a number or text.
        ushort versionLanguage = 1033, iconLanguage = 1033;
        var versionName = new IntPtr(1);
        var iconName = IntPtr.Zero;
        string iconText = null;
        var module = LoadLibraryEx(from, IntPtr.Zero, 2);
        Must(module != IntPtr.Zero, "Open");
        EnumResourceNames(module, new IntPtr(VersionInfo), (m, t, n, x) =>
        {
            versionName = n;
            EnumResourceLanguages(m, t, n, (m2, t2, n2, language, x2) => { versionLanguage = language; return false; }, IntPtr.Zero);
            return false;
        }, IntPtr.Zero);
        EnumResourceNames(module, new IntPtr(GroupIcon), (m, t, n, x) =>
        {
            if ((long)n >> 16 == 0) iconName = n; else iconText = Marshal.PtrToStringUni(n);
            EnumResourceLanguages(m, t, n, (m2, t2, n2, language, x2) => { iconLanguage = language; return false; }, IntPtr.Zero);
            return false;
        }, IntPtr.Zero);
        FreeLibrary(module);

        File.Copy(from, to, true);
        using (var file = new FileStream(to, FileMode.Open, FileAccess.ReadWrite))
            if (!ImageRemoveCertificate(file.SafeFileHandle.DangerousGetHandle(), 0))
                Console.WriteLine("It had no signature.");

        var update = BeginUpdateResource(to, false);
        Must(update != IntPtr.Zero, "Change");
        if (icon != "-") Icons(update, File.ReadAllBytes(icon), iconText == null ? iconName : Marshal.StringToHGlobalUni(iconText), iconLanguage);
        var details = Details(args[3], args[4], args[5], args[6]);
        Must(UpdateResource(update, new IntPtr(VersionInfo), versionName, versionLanguage, details, details.Length), "Details");
        Must(EndUpdateResource(update, false), "Save");
        return 0;
    }
}
