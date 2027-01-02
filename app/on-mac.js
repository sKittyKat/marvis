// What is different on a Mac: its keys, its settings pages, and what Claude is
// told about it. Everything else is the same as on Windows.
const mac = process.platform === "darwin";

// Marvis's own shortcuts are written as on Windows.
const same = { "ctrl+tab": "ctrl+tab", "ctrl+shift+tab": "ctrl+shift+tab", f5: "cmd+r", "alt+left": "cmd+[", "alt+right": "cmd+]", "ctrl+y": "cmd+shift+z", "ctrl+home": "cmd+up", "ctrl+end": "cmd+down", "alt+f4": "cmd+q", "ctrl+f4": "cmd+w" };
const keys = (text) => (mac ? same[text] || text.replace(/\bctrl\b/g, "cmd") : text);

const pages = {
  "network-wifi": "com.apple.wifi-settings-extension", bluetooth: "com.apple.BluetoothSettings", display: "com.apple.Displays-Settings.extension",
  sound: "com.apple.Sound-Settings.extension", powersleep: "com.apple.Battery-Settings.extension", windowsupdate: "com.apple.Software-Update-Settings.extension",
  appsfeatures: "com.apple.settings.Storage", "personalization-background": "com.apple.Wallpaper-Settings.extension", personalization: "com.apple.Appearance-Settings.extension",
  mousetouchpad: "com.apple.Mouse-Settings.extension", typing: "com.apple.Keyboard-Settings.extension", notifications: "com.apple.Notifications-Settings.extension",
  printers: "com.apple.Print-Scan-Settings.extension", regionlanguage: "com.apple.Localization-Settings.extension", "network-vpn": "com.apple.NetworkExtensionSettingsUI.NESettingsUIExtension",
  storagesense: "com.apple.settings.Storage", startupapps: "com.apple.LoginItems-Settings.extension",
};
const settingsPage = (page) => (mac ? "x-apple.systempreferences:" + (pages[page] || "") : "ms-settings:" + page);

const actions = {
  keys: "Press keys in a window, such as cmd+s, cmd+shift+4, down, f5. cmd, ctrl, alt (option) and shift are the keys that are held. times repeats them.",
  press: "Press a control, by ref or by name. An entry of the menus at the top of the screen can be named with its way, such as “File > Export > PNG…”, and needs no menu opened first. how can be double, right (menu), expand, collapse, select, focus, or mouse if a plain press did nothing.",
  open: "Open an app, web address, folder, file (full path) or page of System Settings (x-apple.systempreferences:…) given in text.",
  script: "Run a script inside an app that has its own scripting. app is illustrator, photoshop, indesign or aftereffects (ExtendScript), applescript for every app that macOS can script, such as Finder, Mail, Notes, Pages, Keynote, Numbers, Word, Excel, PowerPoint and Outlook, or shell for zsh and files. Its last value or output comes back.",
};
// The same instructions, in the words of a Mac.
function told(text) {
  if (!mac) return text;
  return text
    .replace("this person’s Windows computer", "this person’s Mac")
    .replace("every app and all of Windows, also files", "every app and all of macOS, also files")
    .replace("In Word, Excel, PowerPoint and Outlook, work on the open document through COM in powershell with [Runtime.InteropServices.Marshal]::GetActiveObject. Otherwise use controls first, then menus and keys.", "In Finder, Mail, Notes, Pages, Keynote, Numbers, Word, Excel, PowerPoint and Outlook, work on the open document through applescript where that is surer. Otherwise use controls first, then the menus at the top of the screen, which can do nearly everything on a Mac and are pressed by their way, such as “Format > Font > Bold”, then keys. The main key here is cmd, not ctrl. Paths look like /Users/name/Desktop. What macOS or an app asks about access, such as to files, the screen or other apps, is theirs to answer.");
}

// What zsh and AppleScript can change or take away, and what only reads.
const shell = {
  reads: /^\s*(?:(?:ls|cat|head|tail|stat|file|du|df|ps|sw_vers|uname|which|whoami|date|wc|mdls|mdfind|system_profiler|pmset -g|diskutil list|sips -g|defaults read|grep|sort|uniq|cut|echo|pwd|uptime|vm_stat|ioreg|sysctl -n|plutil -p|networksetup -get\w+)\b[^;&`$<>(){}\r\n]*)$/,
  changes: /(?:^|[\s;&|(])(?:rm|rmdir|mv|cp|ditto|rsync|touch|tee|sed\s+-i|truncate|ln|unzip|zip|tar|sips|convert|magick|ffmpeg|install|trash|srm|dd|textutil|python3?|perl|ruby|node|osascript)\b|(?<![-=0-9&])>{1,2}\s*["'$~\/\w]|\b(?:delete|move|duplicate|make new|save|set)\b/i,
  takes: /(?:^|[\s;&|(])(?:rm|rmdir|mv|srm|trash)\b|\bdelete\b/i,
  // Programs, and what starts something by being opened.
  runs: /\.(?:command|tool|sh|zsh|bash|pkg|mpkg|dmg|scpt|scptd|applescript|workflow|terminal|py|rb|pl|jar|js|inetloc|webloc|fileloc|prefpane|kext|mobileconfig)$/i,
  // A board's script runs again and again, so it only reads.
  board: /(?:^|[\s;&|(`])(?:rm|rmdir|mv|cp|ditto|rsync|touch|tee|truncate|ln|kill|killall|pkill|shutdown|reboot|launchctl|open|osascript|defaults\s+(?:write|delete)|sudo|chmod|chown|mkdir|dd|install|brew|npm|pip3?|git|ssh|scp|nc|eval|exec|source)\b|\bsed\s+-i|(?<![-=0-9&])>{1,2}\s*(?!\/dev\/null)\S|\bcurl\b[^\n|;]*\s(?:-X|--request|-d|--data\S*|-F|--form|-T|--upload-file|-o|-O|--output)\b/,
};

// The guides name keys as on Windows.
const guide = (text) => (mac ? text.replace(/\bctrl\b/g, "cmd").replace(/\bCtrl\b/g, "Cmd").replace(/\balt\b(?=\+| and| key)/g, "option").replace(/read its pixels in powershell with System\.Drawing/, "read its pixels in shell with sips -g pixelWidth -g pixelHeight -g dpiWidth").replace(/\bpowershell\b/gi, "shell") : text);

module.exports = { mac, guide, keys, settingsPage, actions, told, shell };
