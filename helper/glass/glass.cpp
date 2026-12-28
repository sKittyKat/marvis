// marvis-glass <process id of Marvis>
// Puts glass right behind Marvis's own windows. A page can't bend what is behind its window, so this draws it in a window
// of its own that nobody can click, always directly below the page's. It looks at nothing else and keeps no picture.
// Marvis says where the glass goes, one line each, and it ends when Marvis does:
//   pane <window> <on> <dark> <scale in %> <count> {x y w h corner kind}...     in pixels, from the corner of the window
//   veil <window> <0|1>     left out of pictures of the screen, or not
//   rest <0|1>              no glass at all for now
// It answers: ready | off (Windows shows no transparency) | on | seen <window> | lost <window>
#include <cstdio>
#include <cstdlib>
#include <map>
#include <sstream>
#include <string>
#include <windows.h>
#include "shader/vs.h"
#include "shader/ps.h"
#include "shader/fine.h"
#include "shader/differs.h"
#include "shader/inked.h"
#ifdef GLASS_TRY
struct ID3D11Device;
struct ID3D11DeviceContext;
namespace loupe { struct View; struct Wish; }
static void Laid(loupe::View&, loupe::Wish const&, ID3D11Device*, ID3D11DeviceContext*);
#define LAID Laid
#endif
#include "scene.h"
#pragma comment(lib, "d3d11")
#pragma comment(lib, "dxgi")
#pragma comment(lib, "dcomp")
#pragma comment(lib, "dwmapi")
#pragma comment(lib, "user32")
#pragma comment(lib, "gdi32")
#pragma comment(lib, "advapi32")
#pragma comment(lib, "CoreMessaging")
#pragma comment(lib, "windowsapp")
using namespace loupe;

struct Pane {
    HWND owner{}, glass{};
    std::shared_ptr<View> view;
    std::vector<Piece> pieces;
    float scale = 1;
    bool on = false, dark = false, veil = false, up = false, seen = false, lost = false;
    DWORD since = 0;
};
static std::map<HWND, Pane> g_panes;
static Engine g_engine;
static DWORD g_parent = 0, g_main = 0;
static bool g_rest = false, g_wanted = true, g_filled = false;
static std::mutex g_mail;
static std::vector<std::string> g_lines;
constexpr UINT kMail = WM_APP + 1, kLook = WM_APP + 2;

static void Say(const char* what, HWND h = nullptr) {
    if (h) printf("%s %llu\n", what, (unsigned long long)(ULONG_PTR)h); else printf("%s\n", what);
    fflush(stdout);
}
// Windows' own switch for transparency, and its high contrast.
static bool Wanted() {
    HIGHCONTRAST c{sizeof(c)};
    if (SystemParametersInfo(SPI_GETHIGHCONTRAST, sizeof(c), &c, 0) && (c.dwFlags & HCF_HIGHCONTRASTON)) return false;
    DWORD v = 1, n = sizeof(v);
    RegGetValue(HKEY_CURRENT_USER, L"Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize", L"EnableTransparency", RRF_RT_REG_DWORD, nullptr, &v, &n);
    return v != 0;
}

// The same glass as in the rest of the look: how much of what is behind stays, and how much light is added.
enum Kind { kBar, kSheet, kCard, kTag, kDialog };
static Piece Cut(int id, float x, float y, float w, float h, float corner, int kind, float k, bool dark) {
    struct Recipe { float depth, bend, frost, keep, add, darkKeep, darkAdd; };
    static const Recipe all[] = {
        {11, 17, 9, .46f, .56f, .40f, .115f},   // the bar
        {14, 24, 16, .30f, .70f, .30f, .125f},  // text to read, and menus
        {14, 24, 12, .40f, .62f, .36f, .115f},  // a notification
        {7, 12, 10, .30f, .66f, .30f, .115f},   // a name tag
        {18, 28, 14, .34f, .67f, .32f, .12f},   // a question
    };
    const Recipe& r = all[(std::min)((std::max)(kind, 0), 4)];
    Piece p{};
    p.id = (float)id;
    p.x = x; p.y = y; p.w = w; p.h = h;
    p.radius = (std::min)(corner, (std::min)(w, h) / 2);
    // A low piece has no room for a deep edge.
    float low = (std::min)(1.f, h / (2.2f * r.depth * k));
    p.depth = r.depth * k * low; p.bend = r.bend * k * low; p.split = .36f; p.frost = r.frost * k;
    p.cap = dark ? r.darkKeep : r.keep; p.lift = dark ? r.darkAdd : r.add; p.light = dark ? .6f : 1;
    return p;
}

// A window that fills a screen and has no title bar is a game or a film. No picture is taken of those.
static bool Filled() {
    HWND h = GetForegroundWindow();
    DWORD pid = 0;
    if (!h || !GetWindowThreadProcessId(h, &pid) || pid == g_parent || h == GetShellWindow() || IsZoomed(h)) return false;
    if ((GetWindowLong(h, GWL_STYLE) & WS_CAPTION) == WS_CAPTION) return false;
    WCHAR kind[32]{};
    GetClassName(h, kind, 32);
    if (!wcscmp(kind, L"WorkerW") || !wcscmp(kind, L"Progman")) return false;
    RECT r;
    MONITORINFO m{sizeof(m)};
    return GetWindowRect(h, &r) && GetMonitorInfo(MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST), &m) && r.left <= m.rcMonitor.left && r.top <= m.rcMonitor.top && r.right >= m.rcMonitor.right && r.bottom >= m.rcMonitor.bottom;
}
static bool Cloaked(HWND h) { DWORD c = 0; DwmGetWindowAttribute(h, DWMWA_CLOAKED, &c, sizeof(c)); return c != 0; }
static void Hide(Pane& p, bool now) {
    if (p.up) { std::lock_guard<std::mutex> hold(p.view->lock); p.view->wish.shown = false; p.view->wish.leave = now ? 0 : 150; p.view->changed = true; }
    if (now && p.glass) ShowWindow(p.glass, SW_HIDE);
    p.up = false;
    g_engine.Wake();
}
static void Place(Pane& p) {
    bool there = !g_rest && g_wanted && !g_filled && IsWindowVisible(p.owner) && !IsIconic(p.owner) && !Cloaked(p.owner);
    if (!there || !p.on || p.pieces.empty()) { if (p.up || !there) Hide(p, !there); return; }
    RECT at;
    if (!GetWindowRect(p.owner, &at)) return;
    float k = p.scale;
    // In a window as large as the screen only the part with glass is looked at.
    RECT all{0, 0, at.right - at.left, at.bottom - at.top};
    if ((LONGLONG)all.right * all.bottom > 1600000) {
        float l = 1e9f, t = 1e9f, r = -1e9f, b = -1e9f;
        for (auto& q : p.pieces) { l = (std::min)(l, q.x); t = (std::min)(t, q.y); r = (std::max)(r, q.x + q.w); b = (std::max)(b, q.y + q.h); }
        all = {(LONG)floorf(l), (LONG)floorf(t), (LONG)ceilf(r), (LONG)ceilf(b)};
    }
    int room = (int)(16 * k);  // for its shadow
    InflateRect(&all, room, room);
    std::vector<Piece> pieces = p.pieces;
    for (auto& q : pieces) { q.x -= all.left; q.y -= all.top; }
    OffsetRect(&all, at.left, at.top);
    if (!p.glass) {
        p.glass = CreateWindowEx(WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_NOREDIRECTIONBITMAP | WS_EX_TRANSPARENT | WS_EX_LAYERED | WS_EX_TOPMOST, L"Static", L"Marvis glass", WS_POPUP | WS_DISABLED, all.left, all.top, 1, 1, nullptr, nullptr, nullptr, nullptr);
        if (!p.glass) return;
        if (p.veil) SetWindowDisplayAffinity(p.glass, 0x11 /* WDA_EXCLUDEFROMCAPTURE */);
        p.view = std::make_shared<View>();
        p.view->owner = p.owner;
        p.view->wnd = p.glass;
    }
    bool fresh = !p.up;
    {
        std::lock_guard<std::mutex> hold(p.view->lock);
        Wish& w = p.view->wish;
        bool same = w.shown && EqualRect(&w.at, &all) && w.dusk == p.dark && w.pieces.size() == pieces.size() && !memcmp(w.pieces.data(), pieces.data(), pieces.size() * sizeof(Piece));
        if (!same) {
            w.at = all; w.shown = true; w.night = false; w.dusk = p.dark; w.scale = k; w.strip = true; w.still = true;
            w.fade = 130; w.leave = 150; w.bases = (int)pieces.size(); w.pieces = std::move(pieces);
            p.view->changed = true;
        }
    }
    RECT was;
    bool put = !IsWindowVisible(p.glass) || !GetWindowRect(p.glass, &was) || !EqualRect(&was, &all) || GetWindow(p.owner, GW_HWNDNEXT) != p.glass;
    if (put) {
        // A page that is not above everything has its glass there too.
        if (!(GetWindowLong(p.owner, GWL_EXSTYLE) & WS_EX_TOPMOST) && GetWindowLong(p.glass, GWL_EXSTYLE) & WS_EX_TOPMOST) SetWindowPos(p.glass, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER);
        SetWindowPos(p.glass, p.owner, all.left, all.top, all.right - all.left, all.bottom - all.top, SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_NOSENDCHANGING | SWP_SHOWWINDOW);
    }
    if (fresh) { p.up = true; p.since = GetTickCount(); if (p.view.use_count() == 1) g_engine.Add(p.view); }
    g_engine.Wake();
}
static void Forget(HWND h) {
    auto it = g_panes.find(h);
    if (it == g_panes.end()) return;
    Pane& p = it->second;
    if (p.view) { std::lock_guard<std::mutex> hold(p.view->lock); p.view->wish.shown = false; p.view->gone = true; }
    if (p.glass) { ShowWindow(p.glass, SW_HIDE); DestroyWindow(p.glass); }
    g_panes.erase(it);
    g_engine.Wake();
}
static void PlaceAll() {
    for (auto it = g_panes.begin(); it != g_panes.end();) {
        HWND h = it->first;
        ++it;
        if (!IsWindow(h)) Forget(h); else Place(g_panes[h]);
    }
}
static void Take(std::string const& line) {
    std::istringstream in(line);
    std::string what;
    unsigned long long id = 0;
    in >> what >> id;
    if (what == "rest") { if (g_rest != (id != 0)) { g_rest = id != 0; PlaceAll(); } return; }
    HWND h = (HWND)(ULONG_PTR)id;
    DWORD pid = 0;
    // Only behind windows of the Marvis that started this.
    if (!IsWindow(h) || !GetWindowThreadProcessId(h, &pid) || pid != g_parent || GetAncestor(h, GA_ROOT) != h) { Forget(h); return; }
    Pane& p = g_panes[h];
    p.owner = h;
    if (what == "veil") {
        int v = 0;
        in >> v;
        if (p.veil != (v != 0)) { p.veil = v != 0; if (p.glass) SetWindowDisplayAffinity(p.glass, p.veil ? 0x11 : 0); }
        return;
    }
    if (what != "pane") return;
    int on = 0, dark = 0, scale = 100, n = 0;
    in >> on >> dark >> scale >> n;
    std::vector<Piece> pieces;
    float k = (std::min)((std::max)(scale, 50), 500) / 100.f;
    for (int i = 0; i < n && i < 12; i++) {
        float x, y, w, hh, corner;
        int kind;
        if (!(in >> x >> y >> w >> hh >> corner >> kind)) break;
        if (!(w >= 4 && hh >= 4 && w < 9000 && hh < 9000 && fabsf(x) < 20000 && fabsf(y) < 20000)) continue;
        pieces.push_back(Cut(i + 1, x, y, w, hh, corner, kind, k, dark != 0));
    }
    p.on = on != 0; p.dark = dark != 0; p.scale = k;
    // On its way out it keeps the shape it had.
    if (p.on || p.pieces.empty()) p.pieces = std::move(pieces);
    Place(p);
}
// Says so when there is none for a while, and when there is again.
static void Look() {
    bool filled = Filled(), was = g_wanted && !g_filled;
    g_wanted = Wanted();
    g_filled = filled;
    bool now = g_wanted && !g_filled;
    if (now != was) Say(now ? "on" : "off");
    PlaceAll();
}
static void CALLBACK Heard(HWINEVENTHOOK, DWORD e, HWND h, LONG obj, LONG child, DWORD, DWORD) {
    if (obj != OBJID_WINDOW || child || !h) return;
    if (e == EVENT_SYSTEM_FOREGROUND) return Look();
    auto it = g_panes.find(h);
    if (it == g_panes.end()) return;
    if (e == EVENT_OBJECT_DESTROY) Forget(h); else Place(it->second);
}
static LRESULT CALLBACK Ear(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (m == WM_SETTINGCHANGE || m == WM_THEMECHANGED || m == WM_DISPLAYCHANGE) {
        Look();
    }
    if (m == WM_TIMER) {
        for (auto& [who, p] : g_panes) {
            if (!p.view) continue;
            if (p.view->failed) { Say("off"); PostThreadMessage(g_main, WM_QUIT, 1, 0); return 0; }
            if (p.up && !p.seen && p.view->seen) { p.seen = true; p.lost = false; Say("seen", who); }
            if (p.up && !p.seen && !p.lost && GetTickCount() - p.since > 900) { p.lost = true; Say("lost", who); }
        }
        Look();
        return 0;
    }
    return DefWindowProc(h, m, w, l);
}
#ifdef GLASS_TRY
#include "try.h"
#endif

int wmain(int n, wchar_t** a) {
    g_parent = n > 1 ? wcstoul(a[1], nullptr, 10) : 0;
    if (!g_parent) { puts("This belongs to Marvis, which starts it by itself."); return 2; }
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    winrt::init_apartment(winrt::apartment_type::single_threaded);
    g_main = GetCurrentThreadId();
    MSG m;
    PeekMessage(&m, nullptr, WM_USER, WM_USER, PM_NOREMOVE);
    WNDCLASS c{};
    c.lpfnWndProc = Ear;
    c.lpszClassName = L"MarvisGlass";
    c.hInstance = GetModuleHandle(nullptr);
    RegisterClass(&c);
    HWND ear = CreateWindowEx(WS_EX_TOOLWINDOW, c.lpszClassName, L"", WS_POPUP, 0, 0, 0, 0, nullptr, nullptr, c.hInstance, nullptr);
    SetTimer(ear, 1, 250, nullptr);
    // Its windows move, come and go without asking this program.
    auto hook1 = SetWinEventHook(EVENT_OBJECT_DESTROY, EVENT_OBJECT_REORDER, nullptr, Heard, g_parent, 0, WINEVENT_OUTOFCONTEXT);
    auto hook2 = SetWinEventHook(EVENT_OBJECT_LOCATIONCHANGE, EVENT_OBJECT_LOCATIONCHANGE, nullptr, Heard, g_parent, 0, WINEVENT_OUTOFCONTEXT);
    auto hook3 = SetWinEventHook(EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND, nullptr, Heard, 0, 0, WINEVENT_OUTOFCONTEXT);
    g_wanted = Wanted();
    g_filled = Filled();
    Say(g_wanted && !g_filled ? "ready" : "off");
    g_engine.Warm();
    std::thread([] {
        std::string rest;
        char buf[8192];
        DWORD got = 0;
        HANDLE in = GetStdHandle(STD_INPUT_HANDLE);
        while (ReadFile(in, buf, sizeof(buf), &got, nullptr) && got) {
            rest.append(buf, got);
            size_t end;
            bool any = false;
            {
                std::lock_guard<std::mutex> hold(g_mail);
                while ((end = rest.find('\n')) != std::string::npos) { g_lines.push_back(rest.substr(0, end)); rest.erase(0, end + 1); any = true; }
            }
            if (rest.size() > 65536) rest.clear();
            if (any) PostThreadMessage(g_main, kMail, 0, 0);
        }
        PostThreadMessage(g_main, WM_QUIT, 0, 0);
    }).detach();
    while (GetMessage(&m, nullptr, 0, 0) > 0) {
        if (m.message == kMail && !m.hwnd) {
            std::vector<std::string> lines;
            { std::lock_guard<std::mutex> hold(g_mail); lines.swap(g_lines); }
            // While something moves only the last word about each window counts.
            for (size_t i = 0; i < lines.size(); i++) {
                auto who = [](std::string const& s) { return s.substr(0, s.find(' ', 5)); };
                bool old = false;
                if (!lines[i].compare(0, 5, "pane ")) for (size_t j = i + 1; j < lines.size() && !old; j++) old = who(lines[j]) == who(lines[i]);
                if (!old) Take(lines[i]);
            }
            continue;
        }
        TranslateMessage(&m);
        DispatchMessage(&m);
    }
    for (auto h : {hook1, hook2, hook3}) if (h) UnhookWinEvent(h);
    while (!g_panes.empty()) Forget(g_panes.begin()->first);
    g_engine.Stop();
    fflush(stdout);
    TerminateProcess(GetCurrentProcess(), (UINT)m.wParam);
}
