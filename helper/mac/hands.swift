// Reads and works other apps' windows through macOS Accessibility: their real
// buttons, fields and text. No picture and no mouse. Marvis starts it, sends one
// request per line and reads one answer per line. It opens no connection, saves
// nothing and ends with Marvis. It never reads or fills a password.
import AppKit
import ApplicationServices
import AudioToolbox
import CoreAudio
import Foundation
import ScreenCaptureKit

typealias Map = [String: Any]
struct Problem: Error {
    let text: String
    init(_ text: String) { self.text = text }
}
let quiet = "This app doesn’t list its controls. Use its scripting, its keys or a look instead."

@_silgen_name("_AXUIElementGetWindow")
func windowNumber(_ element: AXUIElement, _ number: UnsafeMutablePointer<CGWindowID>) -> AXError

// ---- What is asked

extension Dictionary where Key == String, Value == Any {
    func s(_ key: String) -> String? {
        guard let value = self[key], !(value is NSNull) else { return nil }
        return value as? String ?? "\(value)"
    }
    func n(_ key: String, _ other: Int) -> Int { (self[key] as? NSNumber)?.intValue ?? other }
    func b(_ key: String) -> Bool { (self[key] as? NSNumber)?.boolValue ?? false }
}
let output = NSLock()
func say(_ answer: Map) {
    guard let data = try? JSONSerialization.data(withJSONObject: answer, options: [.fragmentsAllowed]) else { return }
    output.lock()
    FileHandle.standardOutput.write(data + Data([10]))
    output.unlock()
}
let own = pid_t(CommandLine.arguments.dropFirst().first ?? "") ?? 0
func now() -> Double { ProcessInfo.processInfo.systemUptime * 1000 }
func rest(_ ms: Double) { Thread.sleep(forTimeInterval: ms / 1000) }

// One thing at a time may hold these.
final class Kept {
    let lock = NSRecursiveLock()
    var items: [Int: Item] = [:]
    var byKey: [AXKey: Item] = [:]
    var count = 0
    var last: [CGWindowID: [String]] = [:]
    var known = Set<CGWindowID>()
    var windows: [CGWindowID: (element: AXUIElement, pid: pid_t)] = [:]
    var woken = Set<pid_t>()
    var silent: [pid_t: Double] = [:]
    var spent: [pid_t: (at: Double, used: Double)] = [:]
    func with<T>(_ act: () throws -> T) rethrows -> T {
        lock.lock()
        defer { lock.unlock() }
        return try act()
    }
}
let kept = Kept()
struct AXKey: Hashable {
    let element: AXUIElement
    static func == (a: AXKey, b: AXKey) -> Bool { CFEqual(a.element, b.element) }
    func hash(into hasher: inout Hasher) { hasher.combine(CFHash(element)) }
}
final class Item {
    let id: Int
    var element: AXUIElement
    var role: String
    var name: String
    var window: CGWindowID
    // Inside a menu, a sheet or a panel that lies over the window.
    var above = false
    var web = false
    var secret = false
    var box = CGRect.null
    init(id: Int, element: AXUIElement, role: String, name: String, window: CGWindowID) {
        self.id = id
        self.element = element
        self.role = role
        self.name = name
        self.window = window
    }
}

// ---- Asking an element

func get(_ element: AXUIElement, _ name: String) -> CFTypeRef? {
    var value: CFTypeRef?
    return AXUIElementCopyAttributeValue(element, name as CFString, &value) == .success ? value : nil
}
func words(_ value: CFTypeRef?) -> String {
    guard let value else { return "" }
    if let text = value as? String { return text }
    if let text = value as? NSAttributedString { return text.string }
    if let number = value as? NSNumber { return number.stringValue }
    if let url = value as? URL { return url.absoluteString }
    return ""
}
func flag(_ element: AXUIElement, _ name: String) -> Bool { (get(element, name) as? NSNumber)?.boolValue ?? false }
func element(_ value: CFTypeRef?) -> AXUIElement? {
    guard let value, CFGetTypeID(value) == AXUIElementGetTypeID() else { return nil }
    return (value as! AXUIElement)
}
func elements(_ value: CFTypeRef?) -> [AXUIElement] { (value as? [AXUIElement]) ?? [] }
func point(_ value: CFTypeRef?) -> CGPoint? {
    guard let value, CFGetTypeID(value) == AXValueGetTypeID() else { return nil }
    var it = CGPoint.zero
    return AXValueGetValue(value as! AXValue, .cgPoint, &it) ? it : nil
}
func size(_ value: CFTypeRef?) -> CGSize? {
    guard let value, CFGetTypeID(value) == AXValueGetTypeID() else { return nil }
    var it = CGSize.zero
    return AXValueGetValue(value as! AXValue, .cgSize, &it) ? it : nil
}
func frame(_ element: AXUIElement) -> CGRect {
    guard let at = point(get(element, "AXPosition")), let big = size(get(element, "AXSize")) else { return .null }
    return CGRect(origin: at, size: big)
}
func settable(_ element: AXUIElement, _ name: String) -> Bool {
    var can: DarwinBoolean = false
    return AXUIElementIsAttributeSettable(element, name as CFString, &can) == .success && can.boolValue
}
@discardableResult
func put(_ element: AXUIElement, _ name: String, _ value: CFTypeRef) -> Bool {
    AXUIElementSetAttributeValue(element, name as CFString, value) == .success
}
func actions(_ element: AXUIElement) -> [String] {
    var names: CFArray?
    return AXUIElementCopyActionNames(element, &names) == .success ? (names as? [String]) ?? [] : []
}
func pidOf(_ element: AXUIElement) -> pid_t {
    var pid: pid_t = 0
    AXUIElementGetPid(element, &pid)
    return pid
}
let odd = try! NSRegularExpression(pattern: "[\u{E000}-\u{F8FF}\u{200B}-\u{200F}\u{202A}-\u{202E}\u{2060}-\u{2069}\u{FEFF}\u{FFFC}]")
func clean(_ text: String, _ most: Int) -> String {
    if text.isEmpty { return "" }
    let short = text.count > most * 4 ? String(text.prefix(most * 4)) : text
    let plain = odd.stringByReplacingMatches(in: short, range: NSRange(short.startIndex..., in: short), withTemplate: "")
    let one = plain.split(whereSeparator: { $0.isWhitespace || $0.isNewline }).joined(separator: " ")
    return one.count > most ? one.prefix(most) + "…" : one
}
func plain(_ text: String) -> String { text.split(whereSeparator: { $0.isWhitespace || $0.isNewline }).joined(separator: " ") }

// ---- Programs

// Marvis knows apps by the names their programs have on Windows.
let usual: [String: String] = [
    "com.google.chrome": "chrome", "com.google.chrome.canary": "chrome", "com.microsoft.edgemac": "msedge", "org.mozilla.firefox": "firefox",
    "com.brave.browser": "brave", "com.operasoftware.opera": "opera", "com.vivaldi.vivaldi": "vivaldi", "company.thebrowser.browser": "arc",
    "com.apple.safari": "safari", "com.adobe.photoshop": "Photoshop", "com.adobe.illustrator": "Illustrator", "com.adobe.indesign": "InDesign",
    "com.adobe.aftereffects": "AfterFX", "com.microsoft.word": "winword", "com.microsoft.excel": "excel", "com.microsoft.powerpoint": "powerpnt",
    "com.microsoft.outlook": "outlook", "com.microsoft.vscode": "Code", "com.apple.finder": "finder", "com.apple.terminal": "terminal",
    "com.tinyspeck.slackmacgap": "slack", "net.whatsapp.whatsapp": "WhatsApp", "ru.keepcoder.telegram": "Telegram", "com.hnc.discord": "Discord",
    "com.microsoft.teams2": "ms-teams", "us.zoom.xos": "zoom", "com.spotify.client": "Spotify", "com.figma.desktop": "Figma",
    "org.blenderfoundation.blender": "blender", "org.videolan.vlc": "vlc", "com.apple.mobilesms": "messages", "com.canva.canvaeditor": "Canva",
    "com.canva.CanvaDesktop": "Canva",
]
func exeOf(_ app: NSRunningApplication) -> String {
    let id = (app.bundleIdentifier ?? "").lowercased()
    if let name = usual[id] { return name }
    if id.hasPrefix("com.adobe.premierepro") { return "Adobe Premiere Pro" }
    if id.hasPrefix("com.adobe.aftereffects") { return "AfterFX" }
    return app.executableURL?.lastPathComponent ?? app.localizedName ?? ""
}
struct Program {
    var pid: pid_t, parent: pid_t, began: Double, name: String
}
func program(_ pid: pid_t) -> Program? {
    var info = proc_bsdinfo()
    guard proc_pidinfo(pid, PROC_PIDTBSDINFO, 0, &info, Int32(MemoryLayout<proc_bsdinfo>.size)) > 0 else { return nil }
    let name = withUnsafeBytes(of: info.pbi_name) { String(decoding: $0.prefix { $0 != 0 }, as: UTF8.self) }
    let comm = withUnsafeBytes(of: info.pbi_comm) { String(decoding: $0.prefix { $0 != 0 }, as: UTF8.self) }
    return Program(pid: pid, parent: pid_t(info.pbi_ppid), began: Double(info.pbi_start_tvsec) * 1000 + Double(info.pbi_start_tvusec) / 1000, name: name.isEmpty ? comm : name)
}
func programs() -> [Program] {
    var pids = [pid_t](repeating: 0, count: 8192)
    let bytes = proc_listallpids(&pids, Int32(pids.count * MemoryLayout<pid_t>.size))
    return pids.prefix(max(0, Int(bytes))).filter { $0 > 0 }.compactMap(program)
}
var ticks: Double = {
    var info = mach_timebase_info_data_t()
    mach_timebase_info(&info)
    return Double(info.numer) / Double(info.denom) / 1e9
}()
// Processor time so far, in seconds.
func spent(_ pid: pid_t) -> Double? {
    var info = proc_taskinfo()
    guard proc_pidinfo(pid, PROC_PIDTASKINFO, 0, &info, Int32(MemoryLayout<proc_taskinfo>.size)) > 0 else { return nil }
    return Double(info.pti_total_user + info.pti_total_system) * ticks
}
func cores(_ pid: pid_t) -> Double {
    guard let used = spent(pid) else { return -1 }
    return kept.with {
        let before = kept.spent[pid]
        kept.spent[pid] = (now(), used)
        guard let before else { return -1 }
        let over = (now() - before.at) / 1000
        return over > 0.05 && over < 5 ? ((used - before.used) / over * 100).rounded() / 100 : -1
    }
}
// A program and everything it started, as a render often runs in programs of its own.
func worked(_ root: pid_t) -> Double {
    let all = programs()
    var sum = 0.0, next = [root], seen = Set<pid_t>()
    while let id = next.popLast() {
        guard seen.insert(id).inserted else { continue }
        sum += spent(id) ?? 0
        next += all.filter { $0.parent == id }.map(\.pid)
    }
    return (sum * 100).rounded() / 100
}
func commandOf(_ pid: pid_t) -> String {
    var mib = [CTL_KERN, KERN_PROCARGS2, pid]
    var length = 0
    guard sysctl(&mib, 3, nil, &length, nil, 0) == 0, length > 4 else { return "" }
    var bytes = [UInt8](repeating: 0, count: length)
    guard sysctl(&mib, 3, &bytes, &length, nil, 0) == 0 else { return "" }
    let count = bytes.withUnsafeBytes { Int($0.load(as: Int32.self)) }
    let parts = bytes[4 ..< length].split(separator: 0, omittingEmptySubsequences: true).map { String(decoding: $0, as: UTF8.self) }
    // The program's path comes first, and then again as its first argument.
    return parts.dropFirst().prefix(count).map { $0.contains(" ") ? "\"\($0)\"" : $0 }.joined(separator: " ")
}
func run(_ file: String, _ args: [String], input: String? = nil, limit: Double = 10) throws -> (code: Int32, out: String, err: String) {
    let one = Process()
    one.executableURL = URL(fileURLWithPath: file)
    one.arguments = args
    let out = Pipe(), err = Pipe(), into = Pipe()
    one.standardOutput = out
    one.standardError = err
    one.standardInput = input == nil ? FileHandle.nullDevice : into
    try one.run()
    if let input {
        into.fileHandleForWriting.write(Data(input.utf8))
        try? into.fileHandleForWriting.close()
    }
    var said = Data(), wrong = Data()
    let group = DispatchGroup()
    DispatchQueue.global().async(group: group) { said = out.fileHandleForReading.readDataToEndOfFile() }
    DispatchQueue.global().async(group: group) { wrong = err.fileHandleForReading.readDataToEndOfFile() }
    if group.wait(timeout: .now() + limit) == .timedOut {
        one.terminate()
        throw Problem("It took too long and was stopped.")
    }
    one.waitUntilExit()
    return (one.terminationStatus, String(decoding: said, as: UTF8.self), String(decoding: wrong, as: UTF8.self))
}
func listed(_ r: Map) -> [Map] {
    let all = programs()
    let names = (r["names"] as? [String]).map { Set($0.map { $0.lowercased() }) }
    let find = (r.s("find") ?? "").split(separator: " ").map { $0.lowercased() }
    let byPid = Dictionary(uniqueKeysWithValues: all.map { ($0.pid, $0) })
    var some = all.filter { one in
        guard one.pid != own, one.parent != own, one.pid != getpid() else { return false }
        if let names, !names.contains(one.name.lowercased()) { return false }
        if find.isEmpty { return true }
        let text = (one.name + " " + commandOf(one.pid)).lowercased()
        return find.allSatisfy(text.contains)
    }
    var busy = Dictionary(uniqueKeysWithValues: some.map { ($0.pid, cores($0.pid)) })
    if names == nil && find.isEmpty {
        let before = Dictionary(uniqueKeysWithValues: some.map { ($0.pid, spent($0.pid) ?? 0) })
        rest(350)
        for one in some { if let used = spent(one.pid) { busy[one.pid] = ((used - (before[one.pid] ?? used)) / 0.35 * 100).rounded() / 100 } }
        some = some.filter { (busy[$0.pid] ?? 0) >= 0.2 }
    }
    let cut = { (text: String) in String(text.prefix(1500)) }
    return some.sorted { (busy[$0.pid] ?? 0, $0.began) > (busy[$1.pid] ?? 0, $1.began) }.prefix(r.n("max", 12)).map { one in
        let parent = byPid[one.parent]
        var about: Map = ["pid": Int(one.pid), "exe": one.name, "command": cut(commandOf(one.pid)), "began": one.began, "cores": busy[one.pid] ?? -1, "spent": ((spent(one.pid) ?? 0) * 10).rounded() / 10, "parent": parent?.name ?? "", "started": parent.map { cut(commandOf($0.pid)) } ?? ""]
        if r.b("files"), let got = try? run("/usr/sbin/lsof", ["-a", "-p", "\(one.pid)", "-Fatn", "-w"], limit: 2) {
            var writes: [Map] = [], access = "", kind = ""
            for line in got.out.split(separator: "\n") {
                let value = String(line.dropFirst())
                switch line.first {
                case "f": (access, kind) = ("", "")
                    if value == "cwd" { access = "cwd" }
                case "a": if access != "cwd" { access = value }
                case "t": kind = value
                case "n":
                    if access == "cwd" { about["folder"] = value } else if kind == "REG", access == "w" || access == "u", !value.hasPrefix("/System"), !value.hasPrefix("/private/var/db"), writes.count < 20, let facts = try? FileManager.default.attributesOfItem(atPath: value) {
                        writes.append(["path": value, "size": (facts[.size] as? NSNumber)?.intValue ?? 0, "changed": ((facts[.modificationDate] as? Date)?.timeIntervalSince1970 ?? 0) * 1000])
                    }
                default: break
                }
            }
            about["writes"] = writes
        }
        return about
    }
}

// ---- Windows

func appElement(_ pid: pid_t) -> AXUIElement {
    let app = AXUIElementCreateApplication(pid)
    AXUIElementSetMessagingTimeout(app, 1.2)
    return app
}
func numberOf(_ window: AXUIElement) -> CGWindowID {
    var number: CGWindowID = 0
    return windowNumber(window, &number) == .success ? number : 0
}
// Every window on the screen from front to back, as the window server has them.
func stacked() -> [(number: CGWindowID, pid: pid_t, box: CGRect, layer: Int, alpha: Double)] {
    let all = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
    return all.compactMap { one in
        guard let number = one[kCGWindowNumber as String] as? NSNumber, let pid = one[kCGWindowOwnerPID as String] as? NSNumber, let bounds = one[kCGWindowBounds as String] as? NSDictionary, let box = CGRect(dictionaryRepresentation: bounds) else { return nil }
        return (number.uint32Value, pid.int32Value, box, (one[kCGWindowLayer as String] as? NSNumber)?.intValue ?? 0, (one[kCGWindowAlpha as String] as? NSNumber)?.doubleValue ?? 1)
    }
}
func front() -> CGWindowID {
    guard let app = NSWorkspace.shared.frontmostApplication else { return 0 }
    if let window = element(get(appElement(app.processIdentifier), "AXFocusedWindow")) {
        let number = numberOf(window)
        if number != 0 { return number }
    }
    return stacked().first { $0.pid == app.processIdentifier && $0.layer == 0 }?.number ?? 0
}
let screens = { (box: CGRect) -> Bool in
    var count: UInt32 = 0
    CGGetDisplaysWithRect(box, 0, nil, &count)
    return count > 0
}
func describe(_ window: AXUIElement, _ number: CGWindowID, _ app: NSRunningApplication, owner: CGWindowID = 0, title: String? = nil) -> Map {
    let box = frame(window)
    let minimized = flag(window, "AXMinimized")
    let subrole = words(get(window, "AXSubrole"))
    let name = title ?? clean(words(get(window, "AXTitle")), 120)
    let about = program(app.processIdentifier)
    var one: Map = [
        "window": Int(number), "title": name, "exe": exeOf(app), "app": clean(app.localizedName ?? "", 60), "pid": Int(app.processIdentifier), "minimized": minimized,
        "x": Int(box.isNull ? 0 : box.minX), "y": Int(box.isNull ? 0 : box.minY), "w": Int(box.isNull ? 0 : box.width), "h": Int(box.isNull ? 0 : box.height),
        "owner": Int(owner), "blocked": false, "bare": subrole == "AXUnknown", "parent": Int(about?.parent ?? 0), "began": about?.began ?? 0,
    ]
    if owner == 0, name.isEmpty || ["AXFloatingWindow", "AXSystemDialog", "AXSystemFloatingWindow", "AXUnknown"].contains(subrole) { one["aside"] = true }
    return one
}
// A sheet belongs to its window, which takes no input while it is up.
func sheets(_ window: AXUIElement) -> [AXUIElement] {
    elements(get(window, "AXChildren")).filter { words(get($0, "AXRole")) == "AXSheet" }
}
func windowsNow(_ note: Bool) -> [Map] {
    let order = Dictionary(stacked().enumerated().map { ($1.number, $0) }, uniquingKeysWith: { a, _ in a })
    let apps = NSWorkspace.shared.runningApplications.filter { $0.processIdentifier != own && $0.processIdentifier != getpid() && $0.activationPolicy != .prohibited && !$0.isTerminated }
    let lock = NSLock()
    var found: [(Int, Map)] = []
    let onScreen = Set(stacked().map(\.pid))
    DispatchQueue.concurrentPerform(iterations: apps.count) { i in
        let app = apps[i]
        // Helpers without a window aren't asked. That only costs time.
        guard app.activationPolicy == .regular || onScreen.contains(app.processIdentifier) else { return }
        guard program(app.processIdentifier)?.parent != own else { return }
        let root = appElement(app.processIdentifier)
        AXUIElementSetMessagingTimeout(root, 0.6)
        let all = elements(get(root, "AXWindows"))
        guard !all.isEmpty else { return }
        let modal = all.first { flag($0, "AXModal") }
        for window in all {
            let number = numberOf(window)
            guard number != 0 else { continue }
            var one = describe(window, number, app)
            let big = (one["w"] as! Int) >= 60 && (one["h"] as! Int) >= 40
            let minimized = one["minimized"] as! Bool
            if !minimized && !big { continue }
            // Another desktop's windows are left out, as Windows does it.
            if !minimized && order[number] == nil && !app.isHidden { continue }
            if app.isHidden { one["minimized"] = true }
            if one["aside"] != nil && (!note || minimized || (one["w"] as! Int) < 160 || (one["h"] as! Int) < 70) { continue }
            kept.with { kept.windows[number] = (window, app.processIdentifier) }
            if let modal, !CFEqual(modal, window) { one["blocked"] = true }
            let over = sheets(window)
            for sheet in over {
                let own = numberOf(sheet)
                guard own != 0, own != number else { continue }
                one["blocked"] = true
                let first = elements(get(sheet, "AXChildren")).first { words(get($0, "AXRole")) == "AXStaticText" }
                let title = clean(words(get(sheet, "AXTitle")), 120)
                kept.with { kept.windows[own] = (sheet, app.processIdentifier) }
                let up = describe(sheet, own, app, owner: number, title: title.isEmpty ? clean(words(first.flatMap { get($0, "AXValue") }), 120) : title)
                lock.lock()
                found.append((order[own] ?? order[number] ?? 9999, up))
                lock.unlock()
            }
            lock.lock()
            found.append((order[number] ?? 9999, one))
            lock.unlock()
        }
    }
    let list = found.sorted { $0.0 < $1.0 }.map(\.1)
    if note { kept.with { for one in list { kept.known.insert(CGWindowID(one["window"] as! Int)) } } }
    return list
}
func live(_ r: Map) throws -> (number: CGWindowID, element: AXUIElement, pid: pid_t) { try live(CGWindowID(max(0, r.n("window", 0)))) }
func live(_ number: CGWindowID) throws -> (number: CGWindowID, element: AXUIElement, pid: pid_t) {
    guard number != 0 else { throw Problem("That window is closed.") }
    var one = kept.with { kept.windows[number] }
    if one == nil {
        _ = windowsNow(false)
        one = kept.with { kept.windows[number] }
    }
    guard let one else { throw Problem("That window is closed.") }
    if one.pid == own { throw Problem("That is Marvis itself.") }
    var role: CFTypeRef?
    let got = AXUIElementCopyAttributeValue(one.element, "AXRole" as CFString, &role)
    if got == .invalidUIElement || NSRunningApplication(processIdentifier: one.pid) == nil {
        kept.with { _ = kept.windows.removeValue(forKey: number) }
        throw Problem("That window is closed.")
    }
    return (number, one.element, one.pid)
}
func shown(_ number: CGWindowID) -> Bool { (try? live(number)) != nil }
func isBusy(_ pid: pid_t, _ ms: Int) -> Bool {
    let app = AXUIElementCreateApplication(pid)
    AXUIElementSetMessagingTimeout(app, Float(ms) / 1000)
    var role: CFTypeRef?
    return AXUIElementCopyAttributeValue(app, "AXRole" as CFString, &role) == .cannotComplete
}

// ---- Reading

let roles: [String: String] = [
    "AXButton": "button", "AXMenuButton": "button", "AXDisclosureTriangle": "button", "AXColorWell": "button", "AXLink": "link", "AXTextField": "field",
    "AXTextArea": "field", "AXSearchField": "field", "AXCheckBox": "checkbox", "AXSwitch": "checkbox", "AXPopUpButton": "choice", "AXComboBox": "choice",
    "AXMenuItem": "menu item", "AXMenuBarItem": "menu item", "AXRadioButton": "option", "AXRow": "row", "AXSlider": "slider", "AXIncrementor": "number",
    "AXStaticText": "text", "AXHeading": "text", "AXImage": "image", "AXWebArea": "page", "AXList": "list", "AXOutline": "list", "AXBrowser": "list",
    "AXTable": "table", "AXGrid": "table", "AXMenu": "menu", "AXMenuBar": "menu", "AXToolbar": "toolbar", "AXTabGroup": "tabs", "AXWindow": "window",
    "AXSheet": "window", "AXDrawer": "window", "AXPopover": "window", "AXProgressIndicator": "progress", "AXBusyIndicator": "progress", "AXLevelIndicator": "progress",
    "AXScrollBar": "scroll bar", "AXSplitter": "line", "AXGrowArea": "handle", "AXHandle": "handle", "AXValueIndicator": "handle", "AXRuler": "handle", "AXMatte": "handle",
]
let always: Set<String> = ["button", "link", "field", "checkbox", "choice", "menu item", "tab", "item", "row", "option", "slider", "number"]
let never: Set<String> = ["scroll bar", "handle", "line", "title bar"]
let wanted = ["AXRole", "AXSubrole", "AXTitle", "AXDescription", "AXValue", "AXEnabled", "AXPosition", "AXSize", "AXFocused", "AXHelp", "AXSelected", "AXExpanded", "AXPlaceholderValue", "AXTitleUIElement", "AXURL", "AXChildren", "AXVisibleChildren", "AXVisibleRows", "AXDisclosing", "AXIdentifier"]

struct Line {
    var depth: Int, text: String, heading = false, hidden = false
}
final class Walk {
    let window: CGWindowID
    let all: Bool, named: Bool
    var lines: [Line] = [], items: [Item] = [], weak = Set<Int>()
    var hidden = 0, seen = 0, above = false, web = false, blank = false
    let from = now()
    let limit: Double
    // Another thread asks no longer, or it took too long.
    var over: Bool { seen > 20000 || now() - from > limit }
    init(window: CGWindowID, all: Bool, named: Bool, limit: Double = 4500) {
        self.window = window
        self.all = all
        self.named = named
        self.limit = limit
    }
}
func facts(_ one: AXUIElement) -> [String: CFTypeRef]? {
    var values: CFArray?
    let got = AXUIElementCopyMultipleAttributeValues(one, wanted as CFArray, AXCopyMultipleAttributeOptions(), &values)
    guard got == .success, let values = values as? [CFTypeRef], values.count == wanted.count else { return nil }
    var all: [String: CFTypeRef] = [:]
    for (i, value) in values.enumerated() {
        if CFGetTypeID(value) == AXValueGetTypeID(), AXValueGetType(value as! AXValue) == .axError { continue }
        if value is NSNull { continue }
        all[wanted[i]] = value
    }
    return all
}
func roleOf(_ f: [String: CFTypeRef], _ above: String) -> String {
    let role = words(f["AXRole"]), sub = words(f["AXSubrole"])
    if sub == "AXTabButton" || (role == "AXRadioButton" && above == "tabs") { return "tab" }
    if sub == "AXSwitch" || sub == "AXToggle" { return "checkbox" }
    if sub == "AXOutlineRow" { return "item" }
    return roles[role] ?? "group"
}
// The round buttons of every window have no names of their own, or odd ones.
let lights = ["AXCloseButton": "Close", "AXMinimizeButton": "Minimize", "AXZoomButton": "Zoom", "AXFullScreenButton": "Full screen", "AXToolbarButton": "Toolbar"]
func nameOf(_ f: [String: CFTypeRef], _ role: String) -> String {
    if let usual = lights[words(f["AXSubrole"])] { return usual }
    var name = clean(words(f["AXTitle"]), 220)
    if name.isEmpty { name = clean(words(f["AXDescription"]), 220) }
    if name.isEmpty, role == "text" { name = clean(words(f["AXValue"]), 220) }
    if name.isEmpty, let title = element(f["AXTitleUIElement"]) { name = clean(words(get(title, "AXValue")) + " " + words(get(title, "AXTitle")), 120) }
    if name.isEmpty, role == "field" { name = clean(words(f["AXPlaceholderValue"]), 120) }
    return name
}
func remember(_ one: AXUIElement, _ walk: Walk, _ role: String, _ name: String, _ secret: Bool, _ box: CGRect) -> Item {
    kept.with {
        let key = AXKey(element: one)
        let item: Item
        if let old = kept.byKey[key] { item = old } else {
            if kept.items.count > 30000 {
                kept.items.removeAll()
                kept.byKey.removeAll()
            }
            kept.count += 1
            item = Item(id: kept.count, element: one, role: role, name: name, window: walk.window)
            kept.items[item.id] = item
            kept.byKey[key] = item
        }
        item.role = role
        item.name = name
        item.secret = secret
        item.box = box
        item.window = walk.window
        item.above = walk.above
        item.web = walk.web
        return item
    }
}
let numbered = try! NSRegularExpression(pattern: "^\\d+ ")
func isNumbered(_ text: String) -> Bool { numbered.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)) != nil }
func visit(_ one: AXUIElement, _ walk: Walk, _ depthNow: Int, _ above: String, _ parent: String, _ clip: CGRect) {
    walk.seen += 1
    if walk.over { return }
    guard let f = facts(one) else { return }
    var depth = depthNow
    let kind = words(f["AXRole"]), sub = words(f["AXSubrole"])
    let role = roleOf(f, parent)
    if never.contains(role) { return }
    var name = nameOf(f, role)
    let secret = sub == "AXSecureTextField"
    var box = CGRect.null
    if let at = point(f["AXPosition"]), let big = size(f["AXSize"]) { box = CGRect(origin: at, size: big) }
    let off = !box.isNull && !clip.isNull && (box.width < 1 || box.height < 1 || !clip.intersects(box))
    let container = ["group", "window", "list", "table", "menu", "toolbar", "tabs", "page"].contains(role)
    let disclosed = (f["AXExpanded"] as? NSNumber)?.boolValue ?? (f["AXDisclosing"] as? NSNumber)?.boolValue
    // What web pages make of a plain box with a click on it.
    var works = always.contains(role)
    if !works, role == "image" || role == "group" && !name.isEmpty && walk.web { works = actions(one).contains("AXPress") }
    let start = walk.lines.count
    var inside = above
    if works {
        var value = ""
        if !secret, let raw = f["AXValue"], !["checkbox", "option", "tab", "button", "menu item"].contains(role) { value = clean(words(raw), 300) }
        if let usual = lights[sub] { name = usual }
        if name.isEmpty, role != "field" { name = clean(words(f["AXHelp"]), 120) }
        var label = name
        if label.isEmpty, value.isEmpty, role != "field" {
            let id = clean(words(f["AXIdentifier"]), 40)
            if id.range(of: "^[A-Za-z][A-Za-z _-]{2,}$", options: .regularExpression) != nil, !id.hasPrefix("_NS") { label = "(\(id))" }
        }
        if off && !walk.all { walk.hidden += 1 } else if role == "menu item", label.isEmpty {
            // The lines between the groups of a menu.
        } else {
            let item = remember(one, walk, role, name, secret, box)
            walk.items.append(item)
            let enabled = (f["AXEnabled"] as? NSNumber)?.boolValue ?? true
            var flags: [String] = []
            if !enabled { flags.append("disabled") }
            if role == "checkbox" || role == "option", let on = f["AXValue"] as? NSNumber { flags.append(on.intValue == 1 ? "on" : on.intValue == 2 ? "mixed" : "off") }
            if role == "tab" ? (f["AXValue"] as? NSNumber)?.boolValue == true || (f["AXSelected"] as? NSNumber)?.boolValue == true : (f["AXSelected"] as? NSNumber)?.boolValue == true { flags.append("selected") }
            if disclosed == true { flags.append("open") }
            if secret { flags.append("password") }
            if (f["AXFocused"] as? NSNumber)?.boolValue == true { flags.append("focus") }
            if off { flags.append("out of view") }
            if off || !enabled { walk.weak.insert(item.id) }
            let text = "\(item.id) \(role)" + (label.isEmpty ? "" : " “\(label)”") + (!value.isEmpty && value != name && role != "link" ? " = “\(value)”" : "") + (flags.isEmpty ? "" : " [\(flags.joined(separator: ", "))]")
            walk.lines.append(Line(depth: depth, text: text, hidden: off))
        }
        inside = above + "\n" + name + "\n" + value
        depth += 1
    } else if container {
        if !name.isEmpty, !above.hasSuffix("\n" + name), role != "window" {
            var text = "— " + name
            if role == "page" {
                let address = clean(words(f["AXURL"]), 200)
                if address.hasPrefix("http") { text += " · " + address }
            }
            walk.lines.append(Line(depth: depth, text: text, heading: true))
            inside = above + "\n" + name
            depth += 1
        }
    } else if !name.isEmpty || role == "progress" {
        if off && !walk.all { walk.hidden += 1 } else if name.isEmpty || above.range(of: name) == nil {
            var text = role == "text" ? name : "\(role): \(name)"
            if role == "progress", let value = f["AXValue"] as? NSNumber { text += " \(value)" }
            if role == "image" || walk.named {
                let item = remember(one, walk, role, name, secret, box)
                walk.items.append(item)
                if off { walk.weak.insert(item.id) }
                text = "\(item.id) \(role) “\(name)”"
            }
            walk.lines.append(Line(depth: depth, text: text, hidden: off))
        }
    }
    // A long table only tells of the rows that are to be seen, or a read would never end.
    var children = elements(f["AXVisibleRows"])
    if children.isEmpty, kind != "AXWebArea", kind != "AXMenu" { children = elements(f["AXVisibleChildren"]) }
    let whole = elements(f["AXChildren"])
    if children.isEmpty || walk.all && whole.count < 400 { children = whole }
    // Closed menus are left out. They are found by name when one is wanted.
    if role == "menu item", kind == "AXMenuBarItem" || kind == "AXMenuItem" {
        let open = (f["AXSelected"] as? NSNumber)?.boolValue == true
        children = open || walk.all ? children : []
    }
    let wasAbove = walk.above, wasWeb = walk.web
    if ["AXMenu", "AXSheet", "AXPopover"].contains(kind) { walk.above = true }
    if kind == "AXWebArea" { walk.web = true }
    var next = clip
    if kind == "AXScrollArea" || kind == "AXWebArea", !box.isNull { next = clip.isNull ? box : clip.intersection(box) }
    if walk.above && !wasAbove { next = .null }
    for child in children { visit(child, walk, depth, inside, role, next) }
    walk.above = wasAbove
    walk.web = wasWeb
    // An entry that only holds a button isn't one to press itself.
    if works, role == "item" || role == "row", walk.lines.count > start + 1, walk.lines[start].depth == depth - 1, name.isEmpty {
        let parts = walk.lines[(start + 1)...]
        if parts.contains(where: { isNumbered($0.text) }) {
            walk.lines.remove(at: start)
            for i in start ..< walk.lines.count { walk.lines[i].depth -= 1 }
        } else {
            // Its name is what stands in it.
            let text = clean(parts.map { $0.text.hasPrefix("— ") ? String($0.text.dropFirst(2)) : $0.text }.joined(separator: ", "), 160)
            if let item = walk.items.first(where: { walk.lines[start].text.hasPrefix("\($0.id) ") }) {
                kept.with { item.name = text }
                let rest = walk.lines[start].text.dropFirst("\(item.id) \(role)".count)
                walk.lines[start].text = "\(item.id) \(role) “\(text)”\(rest)"
            }
            walk.lines.removeSubrange((start + 1)...)
        }
    }
    // A heading with nothing under it.
    if !works, container, walk.lines.count == start + 1, walk.lines[start].heading { walk.lines.remove(at: start) }
}
let mute: Set<String> = ["AfterFX", "Adobe Premiere Pro", "Adobe Audition", "Adobe Media Encoder"]
func silenced(_ pid: pid_t) -> Bool {
    if let app = NSRunningApplication(processIdentifier: pid), mute.contains(exeOf(app)) { return true }
    return kept.with { kept.silent[pid].map { now() - $0 < 600_000 } ?? false }
}
// Apps made with web parts list what is in them only once somebody says that it reads them.
func webby(_ pid: pid_t) -> Bool {
    guard let app = NSRunningApplication(processIdentifier: pid), let at = app.bundleURL else { return false }
    if ["chrome", "msedge", "brave", "opera", "vivaldi", "arc"].contains(exeOf(app)) { return true }
    let parts = (try? FileManager.default.contentsOfDirectory(atPath: at.appendingPathComponent("Contents/Frameworks").path)) ?? []
    return parts.contains { $0.hasPrefix("Electron Framework") || $0.hasPrefix("Chromium Embedded") }
}
func wake(_ pid: pid_t) -> Bool {
    let first = kept.with { kept.woken.insert(pid).inserted }
    guard first, webby(pid) else { return false }
    let app = appElement(pid)
    put(app, "AXManualAccessibility", kCFBooleanTrue)
    if let one = NSRunningApplication(processIdentifier: pid), ["chrome", "msedge", "brave", "opera", "vivaldi", "arc"].contains(exeOf(one)) { put(app, "AXEnhancedUserInterface", kCFBooleanTrue) }
    return true
}
func outline(_ window: (number: CGWindowID, element: AXUIElement, pid: pid_t), all: Bool, named: Bool = false, limit: Double = 4500) throws -> Walk {
    if silenced(window.pid) { throw Problem(quiet) }
    let first = wake(window.pid)
    var walk = Walk(window: window.number, all: all, named: named, limit: limit)
    for round in 0 ..< 6 {
        walk = Walk(window: window.number, all: all, named: named, limit: limit)
        let title = clean(words(get(window.element, "AXTitle")), 220)
        let clip = all ? CGRect.null : frame(window.element)
        visit(window.element, walk, 0, "\n" + title, "", clip)
        if !first || round >= 5 || walk.lines.filter({ !$0.heading }).count >= 12 { break }
        rest(220)
    }
    // The menus at the top of the screen belong to the app in front of you as much as its window does.
    if let bar = element(get(appElement(window.pid), "AXMenuBar")) {
        let before = walk.lines.count
        walk.lines.append(Line(depth: 0, text: "— Menus at the top of the screen", heading: true))
        for one in elements(get(bar, "AXChildren")).dropFirst() { visit(one, walk, 1, "", "menu", .null) }
        if walk.lines.count == before + 1 { walk.lines.removeLast() }
    }
    if walk.over, walk.lines.count < 3 {
        kept.with { kept.silent[window.pid] = now() }
        throw Problem(quiet)
    }
    return walk
}
func printed(_ lines: [Line], _ max: Int) -> (String, Int) {
    var text = "", shown = 0, left = 0
    for line in lines {
        if shown >= max || text.utf16.count > 24000 {
            left += 1
            continue
        }
        text += String(repeating: " ", count: min(line.depth, 6)) + line.text + "\n"
        shown += 1
    }
    return (text, left)
}
func ups(_ walk: Walk) -> Int { walk.items.filter(\.above).count }
func read(_ r: Map) throws -> Map {
    let window = try live(r)
    let still = r.b("still")
    let find = r.s("find")
    let walk: Walk
    do { walk = try outline(window, all: r.b("all") || find != nil, limit: Double(r.n("ms", 4500))) } catch let problem as Problem {
        if still, problem.text == quiet { return ["text": "", "left": 0, "hidden": 0, "count": 0, "silent": true] }
        throw problem
    }
    if let find {
        let parts = find.lowercased().split(whereSeparator: \.isWhitespace).map(String.init)
        var hits: [Line] = []
        for enough in [parts.count, 1] {
            hits = walk.lines.filter { line in
                let text = line.text.lowercased()
                return parts.filter(text.contains).count >= enough
            }
            if !hits.isEmpty { break }
        }
        for i in hits.indices { hits[i].depth = 0 }
        let (text, left) = printed(hits, 60)
        return ["text": text.isEmpty ? "Nothing there matches." : text, "left": left, "hidden": 0, "count": hits.count]
    }
    kept.with { kept.last[window.number] = walk.lines.map(\.text) }
    let (text, left) = printed(walk.lines, r.n("max", 260))
    return ["text": text, "left": left, "hidden": walk.hidden, "count": walk.lines.count, "up": ups(walk)]
}
func text(_ r: Map) throws -> Map {
    guard r.s("ref") != nil else {
        let (text, left) = printed(try outline(live(r), all: true).lines, 600)
        return ["text": text, "left": left]
    }
    let item = try got(r)
    if item.secret { throw Problem("That is a password. Marvis doesn’t read those.") }
    let one = try fresh(item)
    var text = words(get(one, "AXValue"))
    if text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
        let walk = Walk(window: item.window, all: true, named: false)
        visit(one, walk, 0, "", "", .null)
        text = printed(walk.lines, 400).0
    }
    return ["text": text.count > 20000 ? text.prefix(20000) + "…" : text]
}

// ---- Finding one again

func got(_ r: Map, _ key: String = "ref") throws -> Item {
    guard let item = kept.with({ kept.items[r.n(key, -1)] }) else { throw Problem("There is no \(r.s(key) ?? "such number"). Read the window again and use its numbers.") }
    return item
}
func nameNow(_ one: AXUIElement, _ role: String) -> String? {
    guard let f = facts(one) else { return nil }
    let name = nameOf(f, role)
    return name.isEmpty && role != "field" ? clean(words(f["AXHelp"]), 120) : name
}
// The same control as when it was read. A list can use one again for another entry.
func fresh(_ item: Item) throws -> AXUIElement {
    _ = try live(item.window)
    if let name = nameNow(item.element, item.role) {
        // The names of rows and of the red, yellow and green buttons were put together here.
        if name == item.name || name.isEmpty { return item.element }
        let was = item.name
        kept.with { item.name = name }
        throw Problem("\(item.id) changed. It was “\(was)” and is now “\(name)”. Decide again.")
    }
    // Web pages rebuild parts of themselves. The only one with this name is it.
    let walk = try outline(live(item.window), all: true)
    let same = walk.items.filter { $0.id != item.id && $0.role == item.role && $0.name == item.name }
    guard same.count == 1, !item.name.isEmpty else { throw Problem("\(item.id) is gone. Read the window again.") }
    kept.with { item.element = same[0].element }
    return item.element
}
func known(_ r: Map) -> Map? {
    let wanted = plain(r.s("name") ?? "").lowercased(), role = r.s("role"), window = CGWindowID(max(0, r.n("window", 0)))
    let same = kept.with { kept.items.values.filter { $0.window == window && (role == nil || $0.role == role) && plain($0.name).lowercased() == wanted } }
    if same.isEmpty || same.count > 12 { return nil }
    let there = same.filter { item in
        guard nameNow(item.element, item.role) == item.name else { return false }
        let box = frame(item.element)
        return !box.isNull && box.width > 0 && screens(box)
    }
    return there.count == 1 ? ["ref": there[0].id] : nil
}
// “File > Export > PNG” goes through the menus without opening them.
func menu(_ path: [String], _ window: (number: CGWindowID, element: AXUIElement, pid: pid_t)) -> Item? {
    guard var here = element(get(appElement(window.pid), "AXMenuBar")) else { return nil }
    for (i, part) in path.enumerated() {
        var children = elements(get(here, "AXChildren"))
        if children.count == 1, words(get(children[0], "AXRole")) == "AXMenu" { children = elements(get(children[0], "AXChildren")) }
        let wanted = plain(part).lowercased().replacingOccurrences(of: "...", with: "…")
        let names = children.map { plain(words(get($0, "AXTitle"))).lowercased() }
        let bare = { (text: String) in text.replacingOccurrences(of: "…", with: "") }
        guard let at = names.firstIndex(of: wanted) ?? names.firstIndex(where: { bare($0) == bare(wanted) }) ?? names.firstIndex(where: { !wanted.isEmpty && $0.hasPrefix(bare(wanted)) }) else { return nil }
        here = children[at]
        if i == path.count - 1 {
            let walk = Walk(window: window.number, all: true, named: false)
            return remember(here, walk, "menu item", clean(words(get(here, "AXTitle")), 220), false, frame(here))
        }
    }
    return nil
}
func locate(_ r: Map) throws -> Map {
    if r.s("known") != nil, let one = known(r) { return one }
    let window = try live(r), name = r.s("name") ?? "", role = r.s("role"), ms = Double(r.n("ms", 2500))
    let wanted = plain(name).lowercased()
    if name.contains(">"), let one = menu(name.split(separator: ">").map { plain(String($0)) }, window) { return ["ref": one.id] }
    let from = now()
    var round = 0
    while true {
        _ = try live(window.number)
        let walk = try outline(window, all: true, named: round % 2 == 1)
        let all = walk.items.filter { role == nil || $0.role == role }
        let tests: [(String) -> Bool] = [{ $0 == wanted }, { $0.hasPrefix(wanted) }, { $0.contains(wanted) }]
        for test in tests {
            var hits = all.filter { !$0.name.isEmpty && test(plain($0.name).lowercased()) }
            if hits.count > 1, hits.contains(where: { !walk.weak.contains($0.id) }) { hits = hits.filter { !walk.weak.contains($0.id) } }
            // What is in the window is meant before what is in a closed menu.
            if hits.count > 1, role == nil, hits.contains(where: { $0.role != "menu item" }) { hits = hits.filter { $0.role != "menu item" } }
            if hits.count == 1 { return ["ref": hits[0].id] }
            if hits.count > 1 { throw Problem("Several controls are called “\(name)”: " + hits.prefix(12).map { "\($0.id) \($0.role) “\($0.name)”" }.joined(separator: ", ") + ". Use one of these numbers.") }
        }
        if round > 0, now() - from > ms { throw Problem("Nothing there is called “\(name)”.") }
        round += 1
        rest(120)
    }
}
func calm(_ line: String) -> String { line.replacingOccurrences(of: ", focus]", with: "]").replacingOccurrences(of: "[focus, ", with: "[").replacingOccurrences(of: " [focus]", with: "") }
// What changed in a window after a step, once it has settled.
func after(_ r: Map) throws -> Map {
    let window = try live(r), ms = Double(r.n("ms", 1400))
    let old = kept.with { kept.last[window.number] }
    let from = now()
    rest(90)
    var walk: Walk?, lines: [String]?, still = 0, silent = false
    while shown(window.number) {
        do { walk = try outline(window, all: false) } catch let problem as Problem {
            if problem.text == quiet { silent = true }
            break
        }
        let next = walk!.lines.map(\.text)
        still = lines == next ? still + 1 : 0
        lines = next
        let different = old == nil || old!.map(calm) != next.map(calm)
        if now() - from > ms || (different ? still >= 1 : now() - from > 750) { break }
        rest(110)
    }
    let opened = windowsNow(false).filter { one in kept.with { kept.known.insert(CGWindowID(one["window"] as! Int)).inserted } }
    if !shown(window.number) { return ["closed": true, "opened": opened] }
    guard let walk, let lines, !silent else { return ["silent": true, "opened": opened] }
    kept.with { kept.last[window.number] = lines }
    guard let old else {
        let (text, left) = printed(walk.lines, 200)
        return ["text": text, "whole": true, "left": left, "opened": opened, "up": ups(walk)]
    }
    var before: [String: Int] = [:]
    for line in old { before[line, default: 0] += 1 }
    var added: [Line] = []
    for line in walk.lines {
        if let n = before[line.text], n > 0 { before[line.text] = n - 1 } else { added.append(line) }
    }
    let gone = before.values.reduce(0, +)
    if added.count > 40, Double(added.count) > Double(walk.lines.count) * 0.6 {
        let (text, left) = printed(walk.lines, 260)
        return ["text": text, "whole": true, "left": left, "hidden": walk.hidden, "opened": opened, "up": ups(walk)]
    }
    let (text, left) = printed(added, 120)
    return ["text": text, "whole": false, "left": left, "gone": gone, "opened": opened, "up": ups(walk)]
}
func windowAt(_ x: Double, _ y: Double) -> (number: CGWindowID, pid: pid_t)? {
    stacked().first { $0.layer < 25 && $0.alpha > 0.05 && $0.pid != own && $0.box.contains(CGPoint(x: x, y: y)) }.map { ($0.number, $0.pid) }
}
func at(_ x: Int, _ y: Int) -> Map? {
    guard let top = windowAt(Double(x), Double(y)), program(top.pid)?.parent != own else { return nil }
    if silenced(top.pid) { return ["window": Int(top.number)] }
    let root = AXUIElementCreateApplication(top.pid)
    AXUIElementSetMessagingTimeout(root, 0.4)
    var hit: AXUIElement?
    guard AXUIElementCopyElementAtPosition(root, Float(x), Float(y), &hit) == .success else { return ["window": Int(top.number)] }
    for _ in 0 ..< 6 {
        guard let one = hit else { break }
        let walk = Walk(window: top.number, all: true, named: false, limit: 500)
        visit(one, walk, 0, "", "", .null)
        if let line = walk.lines.first, !line.heading { return ["window": Int(top.number), "text": line.text] }
        hit = element(get(one, "AXParent"))
    }
    return ["window": Int(top.number)]
}

// ---- Acting

func describe(_ item: Item) throws -> Map {
    let one = try fresh(item), window = try live(item.window)
    let app = NSRunningApplication(processIdentifier: window.pid)
    var found: Map = ["window": Int(item.window), "role": item.role, "name": item.name, "secret": item.secret, "exe": app.map(exeOf) ?? "", "app": app?.localizedName ?? "", "title": clean(words(get(window.element, "AXTitle")), 120), "enabled": (get(one, "AXEnabled") as? NSNumber)?.boolValue ?? true, "blocked": !item.above && !sheets(window.element).isEmpty]
    if item.role == "checkbox" || item.role == "option", let on = get(one, "AXValue") as? NSNumber { found["on"] = on.intValue == 1 }
    else if let open = get(one, "AXExpanded") as? NSNumber { found["on"] = open.boolValue }
    let box = frame(one)
    if box.isNull || box.width < 1 || box.height < 1 { return found }
    found["box"] = [Int(box.minX), Int(box.minY), Int(box.width), Int(box.height)]
    let over = windowAt(box.midX, box.midY)
    found["seen"] = !flag(window.element, "AXMinimized") && screens(box) && over?.pid == window.pid
    return found
}
// Some apps answer a press only once the dialog it opened is closed again.
func soon(_ act: @escaping () -> AXError) throws -> Bool {
    var result = AXError.success
    let done = DispatchSemaphore(value: 0)
    Thread.detachNewThread {
        result = act()
        done.signal()
    }
    if done.wait(timeout: .now() + 1.5) == .timedOut { return false }
    switch result {
    case .success, .cannotComplete: return result == .success
    case .actionUnsupported, .attributeUnsupported: throw Problem("It can’t do that.")
    case .invalidUIElement: throw Problem("That part of the window is gone. Read the window again.")
    default: throw Problem("The app didn’t take that (\(result.rawValue)).")
    }
}
func perform(_ one: AXUIElement, _ action: String) -> () -> AXError { { AXUIElementPerformAction(one, action as CFString) } }
func press(_ item: Item, _ how: String?) throws -> Map {
    let one = try fresh(item)
    if (get(one, "AXEnabled") as? NSNumber)?.boolValue == false { throw Problem("“\(item.name)” is disabled now.") }
    let can = actions(one)
    func set(_ name: String, _ value: Bool) -> (() -> AXError)? {
        settable(one, name) ? { AXUIElementSetAttributeValue(one, name as CFString, value ? kCFBooleanTrue : kCFBooleanFalse) } : nil
    }
    var act: (() -> AXError)?
    switch how {
    case "select": act = set("AXSelected", true) ?? (can.contains("AXPick") ? perform(one, "AXPick") : nil) ?? (["tab", "option"].contains(item.role) && can.contains("AXPress") ? perform(one, "AXPress") : nil)
    case "expand": act = set("AXExpanded", true) ?? set("AXDisclosing", true) ?? (flag(one, "AXExpanded") ? nil : can.contains("AXShowMenu") ? perform(one, "AXShowMenu") : nil)
    case "collapse": act = set("AXExpanded", false) ?? set("AXDisclosing", false)
    case "focus": act = set("AXFocused", true)
    case "right":
        if can.contains("AXShowMenu") { act = perform(one, "AXShowMenu") } else { return try click(item, one, "right") }
    case "mouse", "double": return try click(item, one, how!)
    default:
        if let name = ["AXPress", "AXConfirm", "AXOpen", "AXPick"].first(where: can.contains) { act = perform(one, name) }
        else if item.role == "row" || item.role == "item" { act = set("AXSelected", true) }
        // What is in a button or an entry often does nothing itself.
        var above = element(get(one, "AXParent"))
        for _ in 0 ..< 3 where act == nil {
            guard let up = above, !["AXWindow", "AXWebArea", "AXSheet"].contains(words(get(up, "AXRole"))) else { break }
            if actions(up).contains("AXPress") { act = perform(up, "AXPress") }
            above = element(get(up, "AXParent"))
        }
    }
    if let act { return ["ok": true, "waiting": !(try soon(act))] }
    if let how, how != "press" { throw Problem("“\(item.name)” can’t do that.") }
    return try click(item, one, "mouse")
}
func cursor() -> CGPoint { CGEvent(source: nil)?.location ?? .zero }
let source = CGEventSource(stateID: .hidSystemState)
func mouse(_ kind: CGEventType, _ at: CGPoint, _ button: CGMouseButton = .left, clicks: Int = 1) {
    let event = CGEvent(mouseEventSource: source, mouseType: kind, mouseCursorPosition: at, mouseButton: button)
    event?.setIntegerValueField(.mouseEventClickState, value: Int64(clicks))
    event?.post(tap: .cghidEventTap)
}
func click(_ item: Item, _ one: AXUIElement, _ how: String) throws -> Map {
    if actions(one).contains("AXScrollToVisible") { AXUIElementPerformAction(one, "AXScrollToVisible" as CFString) }
    let window = try live(item.window)
    try borrow(window, back: true) {
        let box = frame(one)
        guard !box.isNull, box.width >= 1, box.height >= 1, screens(box) else { throw Problem("“\(item.name)” isn’t on the screen.") }
        let spot = CGPoint(x: box.midX, y: box.midY)
        // Something else may lie over it, and would get the click.
        if let top = windowAt(spot.x, spot.y), top.pid != window.pid { throw Problem("Something lies over “\(item.name)”. Nothing was clicked.") }
        let was = cursor()
        mouse(.mouseMoved, spot)
        rest(30)
        let right = how == "right"
        for i in 1 ... (how == "double" ? 2 : 1) {
            mouse(right ? .rightMouseDown : .leftMouseDown, spot, right ? .right : .left, clicks: i)
            mouse(right ? .rightMouseUp : .leftMouseUp, spot, right ? .right : .left, clicks: i)
        }
        try arrive(window.pid)
        rest(60)
        CGWarpMouseCursorPosition(was)
        mouse(.mouseMoved, was)
    }
    return ["ok": true, "borrowed": true]
}
func drag(_ item: Item, _ r: Map) throws -> Map {
    let one = try fresh(item), goal = try fresh(got(r, "to"))
    try borrow(live(item.window), back: true) {
        let a = frame(one), b = frame(goal)
        guard !a.isNull, !b.isNull else { throw Problem("Both have to be on the screen for that.") }
        let was = cursor(), from = CGPoint(x: a.midX, y: a.midY), to = CGPoint(x: b.midX, y: b.midY)
        mouse(.mouseMoved, from)
        rest(40)
        mouse(.leftMouseDown, from)
        for i in 1 ... 24 {
            let part = Double(i) / 24
            mouse(.leftMouseDragged, CGPoint(x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part))
            rest(12)
        }
        rest(120)
        mouse(.leftMouseUp, to)
        rest(80)
        CGWarpMouseCursorPosition(was)
        mouse(.mouseMoved, was)
    }
    return ["ok": true, "borrowed": true]
}
func choose(_ item: Item, _ text: String) throws -> Map {
    let one = try fresh(item), wanted = plain(text).lowercased()
    if (get(one, "AXEnabled") as? NSNumber)?.boolValue == false { throw Problem("“\(item.name)” is disabled now.") }
    func choices() -> [(AXUIElement, String)] {
        var found: [(AXUIElement, String)] = []
        func look(_ up: AXUIElement, _ depth: Int) {
            if depth > 6 || found.count > 300 { return }
            for child in elements(get(up, "AXChildren")) {
                let role = words(get(child, "AXRole"))
                if ["AXMenuItem", "AXStaticText", "AXRow", "AXCell", "AXTextField"].contains(role) {
                    var name = plain(words(get(child, "AXTitle")))
                    if name.isEmpty { name = plain(words(get(child, "AXValue"))) }
                    if name.isEmpty { name = plain(words(get(child, "AXDescription"))) }
                    if !name.isEmpty { found.append((child, name)) }
                }
                look(child, depth + 1)
            }
        }
        look(one, 0)
        return found
    }
    var all = choices(), opened = false
    if !all.contains(where: { $0.1.lowercased().contains(wanted) }) {
        let can = actions(one)
        if can.contains("AXPress") || can.contains("AXShowMenu") {
            _ = try soon(perform(one, can.contains("AXPress") ? "AXPress" : "AXShowMenu"))
            opened = true
            for _ in 0 ..< 30 {
                all = choices()
                if all.contains(where: { $0.1.lowercased().contains(wanted) }) { break }
                rest(60)
            }
        }
    }
    guard let hit = all.first(where: { $0.1.lowercased() == wanted }) ?? all.first(where: { $0.1.lowercased().contains(wanted) }) else {
        if opened { try? keys(live(item.window), ["escape"], back: true) }
        throw Problem("“\(text)” isn’t a choice there." + (all.isEmpty ? "" : " The choices are: " + all.prefix(30).map(\.1).joined(separator: ", ") + "."))
    }
    let can = actions(hit.0)
    if can.contains("AXPress") { _ = try soon(perform(hit.0, "AXPress")) } else if can.contains("AXPick") { _ = try soon(perform(hit.0, "AXPick")) } else if settable(hit.0, "AXSelected") { put(hit.0, "AXSelected", kCFBooleanTrue) } else { throw Problem("“\(hit.1)” can’t be chosen directly.") }
    rest(80)
    return ["ok": true, "value": clean(hit.1, 120), "now": clean(words(get(one, "AXValue")), 120)]
}
func type(_ item: Item, _ raw: String, add: Bool, soft: Bool) throws -> Map {
    if item.secret { throw Problem("That is a password. The person types those.") }
    let one = try fresh(item), window = try live(item.window)
    if words(get(one, "AXSubrole")) == "AXSecureTextField" { throw Problem("That is a password. The person types those.") }
    if (get(one, "AXEnabled") as? NSNumber)?.boolValue == false { throw Problem("“\(item.name)” is disabled now.") }
    let text = raw.replacingOccurrences(of: "\r\n", with: "\n")
    let before = words(get(one, "AXValue"))
    if let number = Double(text.trimmingCharacters(in: CharacterSet(charactersIn: " %"))), item.role == "slider" || item.role == "number", settable(one, "AXValue") {
        put(one, "AXValue", NSNumber(value: number))
        return ["ok": true, "value": words(get(one, "AXValue"))]
    }
    // A field of a Mac app takes text as if it were typed, and can undo it. What
    // web pages draw only takes keys: setting its text goes around the page.
    if !item.web, settable(one, "AXValue") {
        let full = add ? before + text : text
        put(one, "AXFocused", kCFBooleanTrue)
        var range = CFRange(location: add ? (before as NSString).length : 0, length: add ? 0 : (before as NSString).length)
        if settable(one, "AXSelectedTextRange"), let chosen = AXValueCreate(.cfRange, &range), put(one, "AXSelectedTextRange", chosen), settable(one, "AXSelectedText") {
            put(one, "AXSelectedText", text as CFString)
        }
        if plain(words(get(one, "AXValue"))) != plain(full) { put(one, "AXValue", full as CFString) }
        for _ in 0 ..< 6 {
            if plain(words(get(one, "AXValue"))) == plain(full) { return ["ok": true, "value": clean(full, 300)] }
            rest(40)
        }
    }
    var read = ""
    try borrow(window, back: true) {
        put(one, "AXFocused", kCFBooleanTrue)
        for _ in 0 ..< 20 where !holds(one) { rest(15) }
        if !holds(one) { throw Problem("“\(item.name)” didn’t take the keyboard. Nothing was typed.") }
        if add { try chord(["cmd", "down"]) } else if !before.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { try chord(["cmd", "a"]) }
        var part = ""
        func flush() throws {
            if part.isEmpty { return }
            letters(part)
            part = ""
            try arrive(window.pid)
        }
        for c in text {
            if c == "\n" {
                try flush()
                try chord(soft ? ["shift", "enter"] : ["enter"])
            } else if c == "\t" {
                try flush()
                try chord(["tab"])
            } else {
                part.append(c)
                if part.utf16.count >= 18 { try flush() }
            }
        }
        try flush()
        let from = now()
        rest(40)
        while now() - from < 800 {
            read = plain(words(get(one, "AXValue")))
            if read.contains(plain(text)) { break }
            rest(30)
        }
    }
    return ["ok": true, "borrowed": true, "sure": read.contains(plain(text)), "value": clean(read, 300)]
}
func holds(_ one: AXUIElement) -> Bool {
    if flag(one, "AXFocused") { return true }
    guard let focus = element(get(AXUIElementCreateSystemWide(), "AXFocusedUIElement")) else { return false }
    var here: AXUIElement? = focus
    for _ in 0 ..< 8 {
        guard let up = here else { return false }
        if CFEqual(up, one) { return true }
        here = element(get(up, "AXParent"))
    }
    return false
}

// ---- The keyboard, for the few things that need it

let codes: [String: CGKeyCode] = [
    "a": 0, "s": 1, "d": 2, "f": 3, "h": 4, "g": 5, "z": 6, "x": 7, "c": 8, "v": 9, "b": 11, "q": 12, "w": 13, "e": 14, "r": 15, "y": 16, "t": 17, "1": 18, "2": 19,
    "3": 20, "4": 21, "6": 22, "5": 23, "=": 24, "9": 25, "7": 26, "-": 27, "8": 28, "0": 29, "]": 30, "o": 31, "u": 32, "[": 33, "i": 34, "p": 35, "l": 37, "j": 38,
    "'": 39, "k": 40, ";": 41, "\\": 42, ",": 43, "/": 44, "n": 45, "m": 46, ".": 47, "`": 50, "enter": 36, "return": 36, "tab": 48, "space": 49, "backspace": 51,
    "escape": 53, "esc": 53, "delete": 117, "home": 115, "end": 119, "pageup": 116, "pagedown": 121, "left": 123, "right": 124, "down": 125, "up": 126,
    "f1": 122, "f2": 120, "f3": 99, "f4": 118, "f5": 96, "f6": 97, "f7": 98, "f8": 100, "f9": 101, "f10": 109, "f11": 103, "f12": 111,
]
let held: [String: (CGKeyCode, CGEventFlags)] = [
    "cmd": (55, .maskCommand), "command": (55, .maskCommand), "primary": (55, .maskCommand), "meta": (55, .maskCommand), "win": (55, .maskCommand),
    "ctrl": (59, .maskControl), "control": (59, .maskControl), "shift": (56, .maskShift), "alt": (58, .maskAlternate), "option": (58, .maskAlternate), "opt": (58, .maskAlternate), "fn": (63, .maskSecondaryFn),
]
func chord(_ parts: [String], times: Int = 1) throws {
    var flags: CGEventFlags = [], keys: [CGKeyCode] = [], mods: [(CGKeyCode, CGEventFlags)] = []
    for part in parts {
        if let one = held[part] {
            flags.insert(one.1)
            mods.append(one)
        } else if let code = codes[part] { keys.append(code) } else { throw Problem("Unknown key “\(part)”.") }
    }
    func send(_ code: CGKeyCode, _ down: Bool, _ flags: CGEventFlags) {
        let event = CGEvent(keyboardEventSource: source, virtualKey: code, keyDown: down)
        event?.flags = flags
        event?.post(tap: .cghidEventTap)
    }
    var on: CGEventFlags = []
    for one in mods {
        on.insert(one.1)
        send(one.0, true, on)
    }
    for _ in 0 ..< times {
        for code in keys { send(code, true, flags) }
        for code in keys.reversed() { send(code, false, flags) }
        if times > 1 { rest(8) }
    }
    for one in mods.reversed() {
        on.remove(one.1)
        send(one.0, false, on)
    }
}
func letters(_ text: String) {
    let units = Array(text.utf16)
    for down in [true, false] {
        let event = CGEvent(keyboardEventSource: source, virtualKey: 0, keyDown: down)
        event?.flags = []
        event?.keyboardSetUnicodeString(stringLength: units.count, unicodeString: units)
        event?.post(tap: .cghidEventTap)
    }
}
func resting() -> Bool {
    if CGEventSource.secondsSinceLastEventType(.hidSystemState, eventType: CGEventType(rawValue: ~0)!) < 0.38 { return false }
    let flags = CGEventSource.flagsState(.hidSystemState)
    if !flags.intersection([.maskCommand, .maskControl, .maskShift, .maskAlternate]).isEmpty { return false }
    return !CGEventSource.buttonState(.hidSystemState, button: .left) && !CGEventSource.buttonState(.hidSystemState, button: .right)
}
func lead(_ window: (number: CGWindowID, element: AXUIElement, pid: pid_t)) throws {
    let app = appElement(window.pid)
    if flag(window.element, "AXMinimized") { put(window.element, "AXMinimized", kCFBooleanFalse) }
    let one = NSRunningApplication(processIdentifier: window.pid)
    if one?.isHidden == true { one?.unhide() }
    for i in 0 ..< 60 {
        if i % 12 == 0 {
            one?.activate(options: [])
            put(app, "AXFrontmost", kCFBooleanTrue)
            AXUIElementPerformAction(window.element, "AXRaise" as CFString)
            put(window.element, "AXMain", kCFBooleanTrue)
        }
        if flag(app, "AXFrontmost") {
            let focus = element(get(app, "AXFocusedWindow"))
            if focus == nil || CFEqual(focus!, window.element) || i > 24 { return }
        }
        rest(20)
    }
    throw Problem("The Mac didn’t bring that window to the front.")
}
let keyboard = NSLock()
func borrow(_ window: (number: CGWindowID, element: AXUIElement, pid: pid_t), back: Bool, _ act: () throws -> Void) throws {
    keyboard.lock()
    defer { keyboard.unlock() }
    let from = now()
    while !resting() {
        if now() - from > 9000 { throw Problem("The person is typing, and this needs the keyboard for a moment. Nothing was sent. Tell them.") }
        rest(30)
    }
    let before = NSWorkspace.shared.frontmostApplication
    let other = before?.processIdentifier != window.pid
    try lead(window)
    for _ in 0 ..< 40 where isBusy(window.pid, 100) { rest(20) }
    defer { if back, other, let before, !before.isTerminated, flag(appElement(window.pid), "AXFrontmost") {
        before.activate(options: [])
        put(appElement(before.processIdentifier), "AXFrontmost", kCFBooleanTrue)
    } }
    try act()
}
// Keys wait in line. Once the app answers again, those before are through.
func arrive(_ pid: pid_t) throws {
    rest(25)
    for _ in 0 ..< 20 where isBusy(pid, 100) { rest(10) }
    if !flag(appElement(pid), "AXFrontmost") { throw Problem("The person went to another window in the middle of it, so it stopped there. Part of it may have arrived. Read the window before you go on.") }
}
func keys(_ window: (number: CGWindowID, element: AXUIElement, pid: pid_t), _ parts: [String], times: Int = 1, item: Item? = nil, back: Bool) throws {
    try borrow(window, back: back) {
        if let item {
            let one = try fresh(item)
            put(one, "AXFocused", kCFBooleanTrue)
            for _ in 0 ..< 20 where !holds(one) { rest(15) }
            if !holds(one) { throw Problem("“\(item.name)” didn’t take the keyboard. Nothing was pressed.") }
        }
        try chord(parts, times: times)
        // Closing or quitting leaves nothing to ask.
        rest(60)
        if NSRunningApplication(processIdentifier: window.pid) != nil, !["w", "q", "h", "m", "tab"].contains(parts.last ?? "") { try arrive(window.pid) }
        rest(60)
    }
}
// Some apps come to the front when something in them is pressed. The person is
// working elsewhere, so their window gets it back at once.
func beside(_ item: Item, _ act: () throws -> Map) throws -> Map {
    let before = NSWorkspace.shared.frontmostApplication
    guard let before, before.processIdentifier != (try live(item.window)).pid else { return try act() }
    let pid = try live(item.window).pid
    let out = try act()
    Thread.detachNewThread {
        for _ in 0 ..< 60 {
            if flag(appElement(pid), "AXFrontmost"), keyboard.try() {
                keyboard.unlock()
                // They may have gone there themselves just now.
                if CGEventSource.secondsSinceLastEventType(.hidSystemState, eventType: .leftMouseDown) > 0.5, !before.isTerminated {
                    before.activate(options: [])
                    put(appElement(before.processIdentifier), "AXFrontmost", kCFBooleanTrue)
                }
                return
            }
            rest(12)
        }
    }
    return out
}
func scroll(_ r: Map) throws -> Map {
    let how = r.s("how") ?? "down"
    var area: AXUIElement?, number = CGWindowID(max(0, r.n("window", 0)))
    if r.s("ref") != nil {
        let item = try got(r), one = try fresh(item)
        number = item.window
        if how == "to" {
            guard AXUIElementPerformAction(one, "AXScrollToVisible" as CFString) == .success else { throw Problem("That can’t be scrolled to.") }
            return ["ok": true, "window": Int(item.window)]
        }
        var here: AXUIElement? = one
        for _ in 0 ..< 20 {
            guard let up = here else { break }
            if words(get(up, "AXRole")) == "AXScrollArea" { area = up; break }
            here = element(get(up, "AXParent"))
        }
    }
    let window = try live(number)
    if silenced(window.pid) { throw Problem(quiet) }
    if area == nil {
        // The largest part of the window that scrolls.
        var most = 0.0, left = 1500
        func look(_ one: AXUIElement, _ depth: Int) {
            left -= 1
            if left < 0 || depth > 18 { return }
            let role = words(get(one, "AXRole"))
            if role == "AXScrollArea", get(one, "AXVerticalScrollBar") != nil {
                let box = frame(one)
                if !box.isNull, box.width * box.height > most { (most, area) = (box.width * box.height, one) }
            }
            if role == "AXWebArea" { return }
            for child in elements(get(one, "AXChildren")) { look(child, depth + 1) }
        }
        look(window.element, 0)
    }
    if let area, let bar = element(get(area, "AXVerticalScrollBar")), settable(bar, "AXValue"), let value = get(bar, "AXValue") as? NSNumber {
        let inner = elements(get(area, "AXContents")).first ?? elements(get(area, "AXChildren")).first
        let seen = frame(area).height, whole = max(seen + 1, inner.map { frame($0).height } ?? seen * 4)
        let step = Double(r.n("part", 90)) / 100 * seen / (whole - seen)
        let goal = how == "top" ? 0 : how == "bottom" ? 1 : max(0, min(1, value.doubleValue + (how == "up" ? -step : step)))
        if abs(goal - value.doubleValue) < 0.0001 { return ["ok": true, "end": true] }
        if put(bar, "AXValue", NSNumber(value: goal)) { return ["ok": true, "end": goal <= 0 || goal >= 1] }
    }
    // Web pages have bars that only show. The wheel reaches them, also behind other windows.
    let box = area.map(frame) ?? frame(window.element)
    guard !box.isNull else { throw Problem("Nothing there scrolls.") }
    if how == "top" || how == "bottom" {
        try keys(window, ["cmd", how == "top" ? "up" : "down"], back: true)
        return ["ok": true, "end": true]
    }
    let much = Int32(box.height * Double(r.n("part", 90)) / 100) * (how == "up" ? 1 : -1)
    for _ in 0 ..< 6 {
        let wheel = CGEvent(scrollWheelEvent2Source: source, units: .pixel, wheelCount: 1, wheel1: much / 6, wheel2: 0, wheel3: 0)
        wheel?.location = CGPoint(x: box.midX, y: box.midY)
        wheel?.postToPid(window.pid)
        rest(12)
    }
    return ["ok": true, "end": false]
}
func area(_ box: CGRect) -> CGRect {
    // The screen with the middle of it, without the menu bar and the Dock.
    let high = NSScreen.screens.first?.frame.height ?? 0
    let flip = { (r: CGRect) in CGRect(x: r.minX, y: high - r.maxY, width: r.width, height: r.height) }
    let all = NSScreen.screens
    let one = all.first { flip($0.frame).contains(CGPoint(x: box.midX, y: box.midY)) } ?? all.first
    return one.map { flip($0.visibleFrame) } ?? CGRect(x: 0, y: 25, width: 1440, height: 800)
}
func place(_ window: AXUIElement, _ box: CGRect) {
    var at = box.origin, big = box.size
    // Twice, as a window can't always be that large where it still is.
    for _ in 0 ..< 2 {
        if let value = AXValueCreate(.cgPoint, &at) { put(window, "AXPosition", value) }
        if let value = AXValueCreate(.cgSize, &big) { put(window, "AXSize", value) }
    }
}
var earlier: [CGWindowID: CGRect] = [:]
func arrange(_ r: Map) throws -> Map {
    let window = try live(r), how = r.s("how") ?? "", one = window.element
    if how != "front", how != "close", flag(one, "AXFullScreen") {
        put(one, "AXFullScreen", kCFBooleanFalse)
        rest(900)
    }
    let box = frame(one), room = area(box)
    switch how {
    case "front": try lead(window)
    case "minimize": put(one, "AXMinimized", kCFBooleanTrue)
    case "restore":
        put(one, "AXMinimized", kCFBooleanFalse)
        if let was = kept.with({ earlier.removeValue(forKey: window.number) }) { place(one, was) }
    case "close":
        guard let button = element(get(one, "AXCloseButton")) else { throw Problem("That window has no close button.") }
        _ = try soon(perform(button, "AXPress"))
    case "maximize", "left", "right", "top", "bottom":
        put(one, "AXMinimized", kCFBooleanFalse)
        kept.with { earlier[window.number] = earlier[window.number] ?? box }
        var to = room
        if how == "left" || how == "right" { to.size.width /= 2 }
        if how == "top" || how == "bottom" { to.size.height /= 2 }
        if how == "right" { to.origin.x += to.width }
        if how == "bottom" { to.origin.y += to.height }
        place(one, to)
    case "other screen":
        let all = NSScreen.screens
        guard all.count > 1 else { throw Problem("There is only one screen.") }
        let high = all[0].frame.height
        let here = all.firstIndex { CGRect(x: $0.frame.minX, y: high - $0.frame.maxY, width: $0.frame.width, height: $0.frame.height).contains(CGPoint(x: box.midX, y: box.midY)) } ?? 0
        let v = all[(here + 1) % all.count].visibleFrame
        let next = CGRect(x: v.minX, y: high - v.maxY, width: v.width, height: v.height)
        place(one, CGRect(x: next.minX + max(0, min(box.minX - room.minX, next.width - box.width)), y: next.minY + max(0, min(box.minY - room.minY, next.height - box.height)), width: min(box.width, next.width), height: min(box.height, next.height)))
    default: throw Problem("Unknown window action.")
    }
    return ["ok": true]
}

// ---- Pictures

func drawn(_ number: CGWindowID) throws -> CGImage {
    let window = try live(number)
    if flag(window.element, "AXMinimized") { throw Problem("That window is minimized, so there is nothing to see. Restore it first.") }
    guard CGPreflightScreenCaptureAccess() else { throw Problem("macOS doesn’t let Marvis see the screen yet. They turn it on in System Settings, Privacy & Security, Screen & System Audio Recording.") }
    let file = NSTemporaryDirectory() + "marvis-\(UUID().uuidString).png"
    defer { try? FileManager.default.removeItem(atPath: file) }
    if #available(macOS 14.0, *) {
        let done = DispatchSemaphore(value: 0)
        var image: CGImage?
        Task {
            if let all = try? await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: false), let one = all.windows.first(where: { $0.windowID == number }) {
                let how = SCStreamConfiguration()
                let filter = SCContentFilter(desktopIndependentWindow: one)
                how.width = Int(filter.contentRect.width * CGFloat(filter.pointPixelScale))
                how.height = Int(filter.contentRect.height * CGFloat(filter.pointPixelScale))
                how.showsCursor = false
                how.ignoreShadowsSingleWindow = true
                image = try? await SCScreenshotManager.captureImage(contentFilter: filter, configuration: how)
            }
            done.signal()
        }
        if done.wait(timeout: .now() + 5) == .success, let image { return image }
    }
    _ = try run("/usr/sbin/screencapture", ["-x", "-o", "-l\(number)", file], limit: 6)
    return try opened(file)
}
func opened(_ file: String) throws -> CGImage {
    guard file.hasPrefix("/"), FileManager.default.fileExists(atPath: file) else { throw Problem("There is no such file.") }
    guard let from = CGImageSourceCreateWithURL(URL(fileURLWithPath: file) as CFURL, nil), let image = CGImageSourceCreateImageAtIndex(from, 0, nil) else {
        if let pdf = NSImage(contentsOfFile: file), let image = pdf.cgImage(forProposedRect: nil, context: nil, hints: nil) { return image }
        throw Problem("That file can’t be shown as a picture. Export it as PNG or JPG first.")
    }
    return image
}
func picture(_ r: Map) throws -> Map {
    let all = try r.s("file").map(opened) ?? drawn(CGWindowID(max(0, r.n("window", 0))))
    let x = max(0, min(990, r.n("x", 0))), y = max(0, min(990, r.n("y", 0)))
    let w = max(10, min(1000 - x, r.n("w", 1000))), h = max(10, min(1000 - y, r.n("h", 1000))), most = max(200, min(2000, r.n("max", 1400)))
    let part = CGRect(x: all.width * x / 1000, y: all.height * y / 1000, width: max(1, all.width * w / 1000), height: max(1, all.height * h / 1000))
    guard let piece = all.cropping(to: part) else { throw Problem("That part can’t be shown.") }
    let scale = min(4.0, Double(most) / Double(max(piece.width, piece.height)))
    let tw = max(1, Int(Double(piece.width) * scale)), th = max(1, Int(Double(piece.height) * scale))
    guard let into = CGContext(data: nil, width: tw, height: th, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { throw Problem("That part can’t be shown.") }
    // What is clear shows as the usual light and dark squares.
    into.setFillColor(gray: 1, alpha: 1)
    into.fill(CGRect(x: 0, y: 0, width: tw, height: th))
    if ![.none, .noneSkipFirst, .noneSkipLast].contains(all.alphaInfo), r.s("file") != nil {
        into.setFillColor(gray: 0.8, alpha: 1)
        for i in 0 ... tw / 8 { for j in 0 ... th / 8 where (i + j) % 2 == 0 { into.fill(CGRect(x: i * 8, y: j * 8, width: 8, height: 8)) } }
    }
    into.interpolationQuality = scale >= 1.5 ? .none : .high
    into.draw(piece, in: CGRect(x: 0, y: 0, width: tw, height: th))
    let data = NSMutableData()
    guard let made = into.makeImage(), let to = CGImageDestinationCreateWithData(data, "public.jpeg" as CFString, 1, nil) else { throw Problem("That part can’t be shown.") }
    CGImageDestinationAddImage(to, made, [kCGImageDestinationLossyCompressionQuality: 0.86] as CFDictionary)
    CGImageDestinationFinalize(to)
    return ["image": (data as Data).base64EncodedString(), "width": all.width, "height": all.height]
}
// Whether a window still shows nothing but one colour.
func blank(_ r: Map) -> Bool {
    guard let window = try? live(r), !flag(window.element, "AXMinimized") else { return false }
    let box = frame(window.element)
    if box.width < 160 || box.height < 140 { return false }
    if isBusy(window.pid, 300) { return true }
    guard let image = try? drawn(window.number), let small = CGContext(data: nil, width: 120, height: 90, bitsPerComponent: 8, bytesPerRow: 480, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return false }
    small.draw(image, in: CGRect(x: 0, y: 0, width: 120, height: 90))
    guard let bytes = small.data?.assumingMemoryBound(to: UInt8.self) else { return false }
    var seen: [Int: Int] = [:]
    for y in 12 ..< 88 { for x in 2 ..< 118 {
        let i = y * 480 + x * 4
        seen[Int(bytes[i] & 0xF0) << 16 | Int(bytes[i + 1] & 0xF0) << 8 | Int(bytes[i + 2] & 0xF0), default: 0] += 1
    } }
    return Double(seen.values.max() ?? 0) >= 76.0 * 116 * 0.996
}

// ---- Opening, files and sound

func open(_ target: String, _ with: String) throws -> Map {
    if target.isEmpty { throw Problem("There is nothing to open.") }
    var args: [String] = []
    if target.contains("://") || target.hasPrefix("mailto:") || target.hasPrefix("x-apple.") || target.hasPrefix("/") { args = [target] } else if target.hasPrefix("~") { args = [(target as NSString).expandingTildeInPath] } else { args = ["-a", target] }
    if !with.isEmpty { args += target.hasSuffix(".app") || args.first == "-a" ? [with] : ["--args", with] }
    let got = try run("/usr/bin/open", args, limit: 15)
    if got.code != 0 { throw Problem("The Mac couldn’t open that. " + clean(got.err, 200)) }
    return [:]
}
func files(_ find: String, _ max: Int) throws -> Map {
    let parts = find.lowercased().components(separatedBy: CharacterSet.alphanumerics.inverted).filter { !$0.isEmpty }.prefix(8)
    if parts.isEmpty { throw Problem("Give a word from the name.") }
    var found: [String: Date] = [:]
    let query = parts.map { "kMDItemFSName == \"*\($0)*\"cd" }.joined(separator: " && ")
    let home = NSHomeDirectory()
    if let got = try? run("/usr/bin/mdfind", ["-onlyin", home, query], limit: 3) { for path in got.out.split(separator: "\n").prefix(400) { found[String(path)] = .distantPast } }
    // The index can be off, or behind. The usual folders are looked at as well.
    let skip: Set<String> = ["node_modules", "Library", ".git", ".Trash", "Applications"]
    var folders = ["Desktop", "Downloads", "Documents", "Pictures", "Movies", "Music"].map { home + "/" + $0 }
    folders += ((try? FileManager.default.contentsOfDirectory(atPath: "/Volumes")) ?? []).map { "/Volumes/" + $0 }.filter { (try? FileManager.default.destinationOfSymbolicLink(atPath: $0)) == nil }
    let from = now()
    var i = 0
    while i < folders.count, now() - from < 2000, found.count < 400 {
        let folder = URL(fileURLWithPath: folders[i])
        i += 1
        for one in (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: [.isDirectoryKey, .isPackageKey, .contentModificationDateKey], options: [.skipsHiddenFiles])) ?? [] {
            let name = one.lastPathComponent.lowercased()
            if parts.allSatisfy(name.contains) { found[one.path] = .distantPast }
            let facts = try? one.resourceValues(forKeys: [.isDirectoryKey, .isPackageKey])
            if facts?.isDirectory == true, facts?.isPackage != true, !skip.contains(one.lastPathComponent) { folders.append(one.path) }
        }
    }
    let when = DateFormatter()
    when.dateFormat = "yyyy-MM-dd HH:mm"
    when.locale = Locale(identifier: "en_US_POSIX")
    let all = found.keys.filter { path in !path.hasPrefix(home + "/Library/") && parts.allSatisfy((path as NSString).lastPathComponent.lowercased().contains) }.compactMap { path -> (String, Date, Bool)? in
        guard let facts = try? URL(fileURLWithPath: path).resourceValues(forKeys: [.contentModificationDateKey, .isDirectoryKey, .isPackageKey]) else { return nil }
        return (path, facts.contentModificationDate ?? .distantPast, facts.isDirectory == true && facts.isPackage != true)
    }.sorted { $0.1 > $1.1 }
    return ["files": all.prefix(max).map { ["path": $0.0, "changed": when.string(from: $0.1), "folder": $0.2] as Map }, "more": Swift.max(0, all.count - max), "complete": i >= folders.count]
}
func audio<T>(_ object: AudioObjectID, _ selector: AudioObjectPropertySelector, _ scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal, _ start: T) -> T? {
    var at = AudioObjectPropertyAddress(mSelector: selector, mScope: scope, mElement: kAudioObjectPropertyElementMain)
    var value = start, size = UInt32(MemoryLayout<T>.size)
    return AudioObjectGetPropertyData(object, &at, 0, nil, &size, &value) == noErr ? value : nil
}
func setAudio<T>(_ object: AudioObjectID, _ selector: AudioObjectPropertySelector, _ value: T) {
    var at = AudioObjectPropertyAddress(mSelector: selector, mScope: kAudioDevicePropertyScopeOutput, mElement: kAudioObjectPropertyElementMain)
    var value = value
    AudioObjectSetPropertyData(object, &at, 0, nil, UInt32(MemoryLayout<T>.size), &value)
}
// Which apps hear or make a sound right now, by name. macOS tells that from 14.2 on.
func sounding(_ selector: AudioObjectPropertySelector) -> [pid_t] {
    guard #available(macOS 14.2, *) else { return [] }
    var at = AudioObjectPropertyAddress(mSelector: kAudioHardwarePropertyProcessObjectList, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
    var size: UInt32 = 0
    guard AudioObjectGetPropertyDataSize(AudioObjectID(kAudioObjectSystemObject), &at, 0, nil, &size) == noErr, size > 0 else { return [] }
    var all = [AudioObjectID](repeating: 0, count: Int(size) / MemoryLayout<AudioObjectID>.size)
    guard AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &at, 0, nil, &size, &all) == noErr else { return [] }
    return all.filter { audio($0, selector, kAudioObjectPropertyScopeGlobal, UInt32(0)) == 1 }.compactMap { audio($0, kAudioProcessPropertyPID, kAudioObjectPropertyScopeGlobal, pid_t(0)) }
}
func microphones() -> [String] {
    guard #available(macOS 14.2, *) else { return [] }
    return sounding(kAudioProcessPropertyIsRunningInput).compactMap { pid in
        var one = program(pid)
        // A browser hears through a helper of its own.
        for _ in 0 ..< 4 {
            guard let here = one else { return nil }
            if here.pid == own { return nil }
            if let app = NSRunningApplication(processIdentifier: here.pid), app.activationPolicy == .regular { return exeOf(app) }
            one = here.parent > 1 ? program(here.parent) : nil
        }
        return program(pid)?.name
    }
}
func volume(_ r: Map) throws -> Map {
    guard let device = audio(AudioObjectID(kAudioObjectSystemObject), kAudioHardwarePropertyDefaultOutputDevice, kAudioObjectPropertyScopeGlobal, AudioObjectID(0)), device != 0 else { throw Problem("There is no sound output.") }
    let main = kAudioHardwareServiceDeviceProperty_VirtualMainVolume
    var level = audio(device, main, kAudioDevicePropertyScopeOutput, Float32(0)) ?? 0
    if r.s("level") != nil { level = Float32(max(0, min(100, r.n("level", 50)))) / 100 }
    if r.s("by") != nil { level = max(0, min(1, level + Float32(r.n("by", 0)) / 100)) }
    if r.s("level") != nil || r.s("by") != nil { setAudio(device, main, level) }
    if r["mute"] != nil { setAudio(device, kAudioDevicePropertyMute, UInt32(r.b("mute") ? 1 : 0)) }
    let silent = audio(device, kAudioDevicePropertyMute, kAudioDevicePropertyScopeOutput, UInt32(0)) == 1
    let said: Map = ["level": Int((audio(device, main, kAudioDevicePropertyScopeOutput, level) ?? level) * 100 + 0.5), "mute": silent]
    guard let media = r.s("media") else { return said }
    // One key plays and pauses. When nothing sounds, it would start something.
    if media == "pause", #available(macOS 14.2, *), sounding(kAudioProcessPropertyIsRunningOutput).filter({ $0 != own }).isEmpty { return said.merging(["quiet": true]) { $1 } }
    let code = media == "next" ? 17 : media == "previous" ? 18 : 16
    for down in [true, false] {
        let event = NSEvent.otherEvent(with: .systemDefined, location: .zero, modifierFlags: NSEvent.ModifierFlags(rawValue: down ? 0xA00 : 0xB00), timestamp: 0, windowNumber: 0, context: nil, subtype: 8, data1: code << 16 | (down ? 0xA : 0xB) << 8, data2: -1)
        event?.cgEvent?.post(tap: .cghidEventTap)
    }
    return said
}

// ---- Scripts of apps

func script(_ r: Map) throws -> Map {
    let code = r.s("code") ?? "", app = r.s("app") ?? ""
    let limit = 120.0
    if app == "applescript" {
        let got = try run("/usr/bin/osascript", ["-"], input: code, limit: limit)
        if got.code != 0 { throw Problem("macOS said: " + clean(got.err.replacingOccurrences(of: "^\\d+:\\d+: ", with: "", options: .regularExpression), 400)) }
        return ["text": String(got.out.trimmingCharacters(in: .newlines).prefix(12000))]
    }
    let names = ["photoshop": ("com.adobe.Photoshop", "Photoshop"), "illustrator": ("com.adobe.illustrator", "Illustrator"), "indesign": ("com.adobe.InDesign", "InDesign"), "aftereffects": ("com.adobe.AfterEffects", "After Effects")]
    guard let (id, name) = names[app] else { throw Problem("That app has no scripting that Marvis can use. Work it through its window.") }
    guard let open = NSWorkspace.shared.runningApplications.first(where: { ($0.bundleIdentifier ?? "").lowercased().hasPrefix(id.lowercased()) }) else { throw Problem("\(name) isn’t open. Open it first.") }
    let path = NSTemporaryDirectory() + "marvis-\(UUID().uuidString).jsx"
    defer { try? FileManager.default.removeItem(atPath: path) }
    let told = "tell application \"\(open.bundleURL?.path ?? name)\"\nwith timeout of 118 seconds\n"
    let quoted = { (text: String) in "\"" + text.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: "\"", with: "\\\"") + "\"" }
    // The script goes through a file, so nothing in it has to be quoted twice.
    let json = String(decoding: try JSONSerialization.data(withJSONObject: [code]), as: UTF8.self).dropFirst().dropLast()
    let line: String
    if app == "aftereffects" {
        try "(function () { app.beginUndoGroup(\"Marvis\"); try { return \"ok:\" + eval(\(json)); } catch (e) { return \"no:\" + e; } finally { app.endUndoGroup(); } })();".write(toFile: path, atomically: true, encoding: .utf8)
        line = "DoScript \(quoted("$.evalFile(\"" + path + "\")"))"
    } else {
        try "(function () { try { return \"ok:\" + eval(\(json)); } catch (e) { return \"no:\" + e; } })();".write(toFile: path, atomically: true, encoding: .utf8)
        let inner = "$.evalFile(\"" + path + "\")"
        line = app == "indesign" ? "do script \(quoted(inner)) language javascript" : "do javascript \(quoted(inner))"
    }
    let got = try run("/usr/bin/osascript", ["-"], input: told + line + "\nend timeout\nend tell\n", limit: limit)
    if got.code != 0 { throw Problem("\(name) said: " + clean(got.err, 400)) }
    let text = got.out.trimmingCharacters(in: .newlines)
    if text.hasPrefix("no:") { throw Problem("\(name) said: " + clean(String(text.dropFirst(3)), 400)) }
    let out = text.hasPrefix("ok:") ? String(text.dropFirst(3)) : text
    return ["text": out == "undefined" || out == "null" ? "" : String(out.prefix(12000))]
}

// ---- What goes on around the work

func filling() -> Map {
    guard let app = NSWorkspace.shared.frontmostApplication, app.processIdentifier != own, let window = element(get(appElement(app.processIdentifier), "AXFocusedWindow")) else { return ["full": false] }
    let box = frame(window)
    let whole = flag(window, "AXFullScreen") || NSScreen.screens.contains { abs($0.frame.width - box.width) < 2 && abs($0.frame.height - box.height) < 2 }
    return whole ? ["full": true, "exe": exeOf(app), "title": clean(words(get(window, "AXTitle")), 120)] : ["full": false]
}
func tabs(_ r: Map) throws -> Map {
    let window = try live(r)
    var names: [String] = [], chosen = "", left = 900
    func look(_ one: AXUIElement, _ depth: Int, _ group: Bool) {
        for child in elements(get(one, "AXChildren")) {
            left -= 1
            if left < 0 { return }
            let role = words(get(child, "AXRole"))
            if role == "AXWebArea" { continue }
            if words(get(child, "AXSubrole")) == "AXTabButton" || (group && role == "AXRadioButton") {
                var name = words(get(child, "AXTitle"))
                if name.isEmpty { name = words(get(child, "AXDescription")) }
                names.append(name)
                if (get(child, "AXValue") as? NSNumber)?.boolValue == true || flag(child, "AXSelected") { chosen = name }
            } else if depth < 14 { look(child, depth + 1, role == "AXTabGroup" || group && role == "AXGroup") }
        }
    }
    look(window.element, 0, false)
    return ["names": names, "chosen": chosen]
}
func copied(_ since: Int, _ pictures: Bool) -> Map {
    let board = NSPasteboard.general, count = board.changeCount
    if count == since || since < 0 { return ["seq": count] }
    let kinds = (board.types ?? []).map(\.rawValue)
    // Password managers mark what nobody should keep.
    if kinds.contains(where: { ["org.nspasteboard.ConcealedType", "org.nspasteboard.TransientType", "com.agilebits.onepassword"].contains($0) }) { return ["seq": count, "secret": true] }
    if let all = board.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL], !all.isEmpty { return ["seq": count, "files": all.prefix(50).map(\.path)] }
    if let text = board.string(forType: .string) { return ["seq": count, "text": String(text.prefix(20000))] }
    if pictures, let data = board.data(forType: .png) ?? board.data(forType: .tiff), let image = NSBitmapImageRep(data: data), image.pixelsWide * image.pixelsHigh <= 9_000_000, let png = image.representation(using: .png, properties: [:]) {
        return ["seq": count, "image": png.base64EncodedString(), "width": image.pixelsWide, "height": image.pixelsHigh]
    }
    return ["seq": count]
}
func putBack(_ r: Map) throws -> Map {
    let board = NSPasteboard.general
    if let files = r["files"] as? [String] {
        let all = files.filter { FileManager.default.fileExists(atPath: $0) }.map { URL(fileURLWithPath: $0) as NSURL }
        if all.isEmpty { throw Problem("Those files aren’t there anymore.") }
        board.clearContents()
        board.writeObjects(all)
    } else if let image = r.s("image"), let data = Data(base64Encoded: image) {
        board.clearContents()
        board.setData(data, forType: .png)
    } else {
        board.clearContents()
        board.setString(r.s("text") ?? "", forType: .string)
    }
    return ["seq": board.changeCount]
}

// ---- One request

func answer(_ r: Map) throws -> Map? {
    let op = r.s("op") ?? ""
    if !["ready", "copied", "put", "programs", "running", "files", "volume", "open", "mic", "weight", "script"].contains(op), !AXIsProcessTrusted() {
        throw Problem("macOS doesn’t let Marvis work in other apps yet. They turn it on in System Settings, Privacy & Security, Accessibility.")
    }
    switch op {
    case "ready": return ["trusted": AXIsProcessTrusted(), "screen": CGPreflightScreenCaptureAccess()]
    case "windows": return ["windows": windowsNow(true), "front": Int(front())]
    case "read": return try read(r)
    case "text": return try text(r)
    case "at": return at(r.n("x", 0), r.n("y", 0))
    case "item": return try describe(got(r))
    case "press":
        let item = try got(r)
        return try beside(item) { try press(item, r.s("how")) }
    case "locate": return try locate(r)
    case "drag": return try drag(got(r), r)
    case "choose":
        let item = try got(r)
        return try beside(item) { try choose(item, r.s("text") ?? "") }
    case "type":
        let item = try got(r)
        return try beside(item) { try type(item, r.s("text") ?? "", add: r.b("add"), soft: r.b("soft")) }
    case "keys":
        let item = r.s("ref") == nil ? nil : try got(r)
        if item?.secret == true { throw Problem("That is a password. The person types those.") }
        // “-” and “+” are keys too.
        let parts = (r.s("keys") ?? "").lowercased().replacingOccurrences(of: "++", with: "+=").split(separator: "+").map { $0.trimmingCharacters(in: .whitespaces) }
        try keys(live(item?.window ?? CGWindowID(max(0, r.n("window", 0)))), parts, times: max(1, min(50, r.n("times", 1))), item: item, back: !r.b("stay"))
        return ["ok": true]
    case "scroll": return try scroll(r)
    case "blank":
        let pid = (try? live(r))?.pid ?? 0
        return ["blank": blank(r), "cores": cores(pid)]
    case "picture": return try picture(r)
    case "weight":
        var info = task_vm_info_data_t(), count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<natural_t>.size)
        _ = withUnsafeMutablePointer(to: &info) { $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count) } }
        return ["mb": Int(info.phys_footprint / 1_000_000)]
    case "busy": return ["busy": isBusy(try live(r).pid, r.n("ms", 250))]
    case "work": return ["seconds": worked(try live(r).pid)]
    case "mic":
        let by = microphones()
        return ["used": !by.isEmpty, "by": by]
    case "programs": return ["programs": listed(r)]
    case "running":
        let since = (r["since"] as? NSNumber)?.doubleValue ?? 0
        return ["running": programs().filter { $0.began >= since }.map { ["pid": Int($0.pid), "exe": $0.name] as Map }]
    case "after": return try after(r)
    case "window": return try arrange(r)
    case "open": return try open(r.s("target") ?? "", r.s("with") ?? "")
    case "files": return try files(r.s("find") ?? "", r.n("max", 20))
    case "volume": return try volume(r)
    case "script": return try script(r)
    case "screen": return filling()
    case "tabs": return try tabs(r)
    case "copied": return copied(r.n("since", -1), r.b("pictures"))
    case "put": return try putBack(r)
    default: throw Problem("Unknown request")
    }
}
func handle(_ line: Data) {
    guard let r = (try? JSONSerialization.jsonObject(with: line)) as? Map else { return }
    var said: Map
    do { said = try answer(r) ?? [:] } catch let problem as Problem { said = ["error": problem.text] } catch { said = ["error": "The Mac couldn’t do that (\(clean(error.localizedDescription, 200)))."] }
    said["id"] = r["id"]
    say(said)
}
signal(SIGPIPE, SIG_IGN)
_ = CGMainDisplayID()
AXUIElementSetMessagingTimeout(AXUIElementCreateSystemWide(), 1.2)
Thread.detachNewThread {
    while let line = readLine(strippingNewline: true) {
        let data = Data(line.utf8)
        let one = Thread { autoreleasepool { handle(data) } }
        // Windows full of parts within parts go deep.
        one.stackSize = 16 << 20
        one.start()
    }
    exit(0)
}
// Which apps are open and in front only changes here while this runs.
RunLoop.main.add(Timer(timeInterval: 3600, repeats: true) { _ in }, forMode: .default)
RunLoop.main.run()
