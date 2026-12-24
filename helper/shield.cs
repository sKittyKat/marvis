// Tells games with anti-cheat from all other programs, by their names and the
// files beside them. Marvis doesn't work these by itself, and hides nothing from
// them. Both helpers are built with this.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;

static class Shield
{
    static readonly Dictionary<string, string> judged = new Dictionary<string, string>();
    public static string PathOf(IntPtr h)
    {
        uint pid;
        GetWindowThreadProcessId(h, out pid);
        var p = OpenProcess(0x1000, false, pid);
        if (p == IntPtr.Zero) return "";
        try
        {
            var path = new StringBuilder(1024);
            var size = path.Capacity;
            return QueryFullProcessImageName(p, 0, path, ref size) ? path.ToString() : "";
        }
        finally { CloseHandle(p); }
    }
    // Games whose anti-cheat leaves nothing beside them, or that are only played
    // online against others.
    static readonly Regex online = new Regex(@"^(?:cs2|csgo|tf|tf_win64|dota2|project8|deadlock|robloxplayer.*|league of legends|leagueclient.*|riotclient.*|valorant.*|lor|pathofexile.*|wow|wowclassic.*|overwatch|diablo.*|hearthstone|sc2.*|heroesofthestorm.*|genshinimpact|yuanshen|starrail|zenlesszonezero|bh3|wutheringwaves|client-win64-shipping|heartopia|xdt|fortniteclient.*|r5apex.*|tslgame.*|destiny2|rustclient|escapefromtarkov.*|rainbowsix.*|cod|modernwarfare.*|blackops.*|marvel-win64-shipping|lostark|ffxiv.*|gw2.*|eso64|rocketleague|fallguys_client.*|deadbydaylight.*|fivem.*|redm.*|playgtav|warframe.*|thefinals|discovery|hunt|squadgame.*|naraka.*|bf\d.*|albion-online|maplestory.*|blackdesert.*|newworld)$", RegexOptions.IgnoreCase);
    static readonly Regex shield = new Regex(@"easyanticheat|start_protected_game|battleye|^be(?:service|client|launcher)|^vgk|mhyprot|hoyokprotect|gameguard|nprotect|xigncode|anticheat|^ace-|punkbuster|^pbsvc|^equ8|^faceit|wellbia|uncheater|blackcipher|^ngs", RegexOptions.IgnoreCase);
    // Null if it is an ordinary program, else what gives it away.
    public static string Of(string path)
    {
        // Something that hides its own name is protected.
        if (path == "") return "unknown";
        lock (judged)
        {
            string known;
            if (judged.TryGetValue(path, out known)) return known;
            var name = Path.GetFileNameWithoutExtension(path);
            string found = online.IsMatch(name) ? name : null;
            try
            {
                var folder = new DirectoryInfo(Path.GetDirectoryName(path));
                for (var i = 0; i < 4 && found == null && folder != null && folder.Parent != null && !Regex.IsMatch(folder.Name, @"^(?:common|program files.*|games|windows|system32|steamapps|common files|programdata|windowsapps|packages|temp|users|appdata|local|roaming|programs)$", RegexOptions.IgnoreCase); i++, folder = folder.Parent)
                {
                    var hit = folder.EnumerateFileSystemInfos().Take(4000).FirstOrDefault(f => shield.IsMatch(f.Name));
                    if (hit != null) found = hit.Name;
                }
            }
            // A folder that nobody may list tells nothing either way.
            catch { }
            return judged[path] = found;
        }
    }
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr p, uint flags, StringBuilder path, ref int size);
}
