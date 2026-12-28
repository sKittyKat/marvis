// The live side of the glass. One thread keeps, for each window with glass, a private stage of
// Windows' own live thumbnails of whatever is behind it, takes that stage as a texture whenever it
// changes, and draws the glass from it. Nothing runs while nothing changes.
#pragma once
#include <windows.h>
#include <dwmapi.h>
#include <dcomp.h>
#include <DispatcherQueue.h>
#include <inspectable.h>
#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Foundation.Collections.h>
#include <winrt/Windows.Foundation.Numerics.h>
#include <winrt/Windows.Graphics.Capture.h>
#include <winrt/Windows.Graphics.DirectX.h>
#include <winrt/Windows.Graphics.DirectX.Direct3D11.h>
#include <winrt/Windows.System.h>
#include <winrt/Windows.UI.Composition.h>
#include <winrt/Windows.UI.Composition.Desktop.h>
#include <atomic>
#include <memory>
#include <mutex>
#include <thread>
#include <algorithm>
#include "liquid.h"
#ifndef LOUPE_LOG
#define LOUPE_LOG(...) (void)0
#endif

namespace loupe {
namespace wuc = winrt::Windows::UI::Composition;
namespace wgc = winrt::Windows::Graphics::Capture;
namespace wgd = winrt::Windows::Graphics::DirectX;

struct ISharedCompositorFactory : ::IInspectable {
    virtual HRESULT STDMETHODCALLTYPE CreateInteropCompositor(IUnknown* device, IUnknown* callback, REFIID iid, void** out) = 0;
};
struct ISwapChainSurfaces : IUnknown {
    virtual HRESULT STDMETHODCALLTYPE CreateCompositionSurfaceForHandle(HANDLE, void**) = 0;
    virtual HRESULT STDMETHODCALLTYPE CreateCompositionSurfaceForSwapChain(IUnknown*, void**) = 0;
};
struct IWindowTargets : IUnknown {
    virtual HRESULT STDMETHODCALLTYPE CreateDesktopWindowTarget(HWND, BOOL, void**) = 0;
};
struct ISurfaceAccess : IUnknown {
    virtual HRESULT STDMETHODCALLTYPE GetInterface(REFIID, void**) = 0;
};
static constexpr GUID kSharedCompositorFactory = {0x22118adf, 0x23f1, 0x4801, {0xbc, 0xfa, 0x66, 0xcb, 0xf4, 0x8c, 0xc5, 0x1b}};
static constexpr GUID kSwapChainSurfaces = {0x25297D5C, 0x3AD4, 0x4C9C, {0xB5, 0xCF, 0xE3, 0x6A, 0x38, 0x51, 0x23, 0x30}};
static constexpr GUID kWindowTargets = {0x29E691FA, 0x4567, 0x4DCA, {0xB3, 0x19, 0xD0, 0xF2, 0x07, 0xEB, 0x68, 0x07}};
static constexpr GUID kSurfaceAccess = {0xA9B3D012, 0x3DF2, 0x4EE3, {0xB8, 0xD1, 0x86, 0x95, 0xF4, 0x57, 0xD3, 0xC1}};
using ThumbnailVisual = HRESULT(WINAPI*)(HWND to, HWND from, DWORD flags, DWM_THUMBNAIL_PROPERTIES*, void* device, void** visual, HTHUMBNAIL*);

// What the window's own thread tells the drawing thread.
struct Wish {
    RECT at{};
    bool shown = false, flat = false, night = true;
    bool dusk = false;          // the Mac's dark mode: drawn as by day (`night` off), with white ink on dark glass
    float scale = 1;
    std::vector<Piece> pieces;  // the first is the whole window
    int bases = 1;              // or the first few are sheets of their own, as on the taskbar
    bool strip = false;         // only what is right behind matters, not the whole screen
    bool plain = false;         // nothing behind it shows, so nothing behind it is looked at
    bool still = false;         // its pieces go where they are told at once
    int fade = 160, leave = 110;  // how long it takes to come and to go, in ms
    bool off = false;           // its picked row is off for a moment
    bool kept = false;          // what it was made from may be gone: it is drawn from the pictures already taken
    // A menu of some program, hidden under this glass: its words and icons are lifted from its live picture.
    HWND words = nullptr;
    bool worded = false;        // comes only once there are words in it, and is never drawn without them
    RECT wordsAt{}, row{};      // on the screen: the whole menu, and the row that is picked
};

// Menus and name tags that are hidden under a glass of their own. They must not show up behind other glass.
inline std::mutex g_ghostLock;
inline std::vector<HWND> g_ghosts;
inline bool Ghost(HWND h) { std::lock_guard<std::mutex> hold(g_ghostLock); return std::find(g_ghosts.begin(), g_ghosts.end(), h) != g_ghosts.end(); }

struct Thumb {
    HWND from{};
    HTHUMBNAIL id{};
    wuc::Visual visual{nullptr};
    RECT at{}, part{};
    bool desktop = false;
};

struct View;
// What takes the picture of what is behind. Windows keeps one picture for good each time one of these is closed (28 December 2026:
// every menu and name tag left 1 to 14 MB behind in its program), so they are never made to another size and never closed: one that
// is done with waits for the next view, with nothing in it.
struct Catch {
    wuc::ContainerVisual stage{nullptr}, wing{nullptr};
    wgc::GraphicsCaptureItem item{nullptr};
    wgc::Direct3D11CaptureFramePool pool{nullptr};
    wgc::GraphicsCaptureSession session{nullptr};
    SIZE room{}, size{};  // the size of its pictures, and how much of them is in use
    LONGLONG since = 0;   // when it was last given something else to show; pictures from before that are not for this view
    View* who = nullptr;
    int pace = 11;        // the least time between two pictures, in ms
};

struct View {
    HWND owner{}, wnd{};
    HWND tell = nullptr;  // who is told that a picture is ready, if not the owner
    bool hosted = false;  // no window of its own: the owner puts `ready` into its own picture when told
    bool copied = false;  // hosted, and the owner copies each new `picture` itself, for libraries that can't show `ready`
    winrt::com_ptr<ID3D11Texture2D> picture;
    bool handed = false;  // no window of its own: its sheet is a surface that another program shows
    HANDLE surface = nullptr;  // that surface, under the lock,
    int made = 0, laid = 0;    // how many there have been, and the last one that has a picture
    std::shared_ptr<View> lead;  // the view that looks at what is behind, for all that belong to it
    bool above = false;   // its window may be on a layer of Windows' own, above everything EnumWindows tells of
    std::atomic<bool> told{false};
    std::mutex lock;
    Wish wish;
    bool changed = true, gone = false;
    winrt::com_ptr<IDXGISwapChain1> ready;
    UINT rw = 0, rh = 0;
    std::atomic<bool> failed{false}, seen{false};  // seen: there is a picture on the screen

    // Only the drawing thread touches the rest.
    wuc::Desktop::DesktopWindowTarget target{nullptr};
    wuc::ContainerVisual root{nullptr};
    wuc::SpriteVisual sheet{nullptr};
    winrt::com_ptr<IDXGISwapChain1> chain;
    winrt::com_ptr<ID3D11RenderTargetView> to;
    UINT cw = 0, ch = 0;
    std::shared_ptr<Catch> stage;
    std::vector<Thumb> thumbs;
    Thumb words;     // the menu's own picture, below the picture of what is behind
    int drew = 0, why = 0;  // for the stand-ins
    int turn = 0, took = 0;  // which picture of what is behind this is, and the last one drawn from
    int below = 0;   // how much taller that makes the whole
    LONGLONG born = 0;
    RECT region{}, taken{};
    int same = 0;   // how many pictures in a row were no different
    wgc::Direct3D11CaptureFrame frame{nullptr};
    Liquid::Behind back;
    std::vector<Piece> now;  // the pieces as drawn, on their way to where they should be
    LONGLONG tick = 0;
    bool written = false, unsure = false;  // there are words in the last picture; not known yet
    bool visible = false, drawn = false, covered = false, moving = false;
    DWORD hiddenAt = 0;
};

// A graphics driver asks Windows which package it runs in while it is being loaded. If Windows is adding a package to
// the program at that moment, as a new Explorer process does for its interface, the two wait for each other for good
// (24 Dec 2026, 5 of 256 starts under load). So the first device waits until the library named here has arrived.
inline std::atomic<PCWSTR> g_waitFor{nullptr};  // several names, each ended by a zero: any of them will do
inline bool Early() {
    PCWSTR name = g_waitFor;
    if (!name) return false;
    static const DWORD since = GetTickCount();
    bool here = false;
    for (PCWSTR p = name; *p && !here; p += wcslen(p) + 1) here = GetModuleHandle(p) != nullptr;
    if (!here && GetTickCount() - since < 2500) return true;
    g_waitFor = nullptr;
    return false;
}

class Engine {
   public:
    std::atomic<long> draws{0}, frames{0}, looks{0}, events{0}, catches{0};

    void Add(std::shared_ptr<View> v) {
        std::lock_guard<std::mutex> hold(m_lock);
        m_new.push_back(std::move(v));
        Begin();
    }
    // Gets the graphics ready before the first window asks.
    void Warm() {
        std::lock_guard<std::mutex> hold(m_lock);
        m_warm = true;
        Begin();
    }
    void Begin() {
        if (!m_wake) m_wake = CreateEvent(nullptr, FALSE, FALSE, nullptr);
        if (!m_thread.joinable()) { m_stop = false; m_thread = std::thread([this] { Run(); }); }
        SetEvent(m_wake);
    }
    void Wake() { if (m_wake) SetEvent(m_wake); }
    void Stop() {
        m_stop = true;
        Wake();
        if (m_thread.joinable()) m_thread.join();
        if (m_wake) CloseHandle(m_wake);
        m_wake = nullptr;
    }

   private:
    std::mutex m_lock;
    std::vector<std::shared_ptr<View>> m_new, m_views;
    std::vector<std::shared_ptr<Catch>> m_spare;  // done with, for the next view
    HANDLE m_wake = nullptr;
    winrt::handle m_clock;
    LONGLONG m_beat = 0;
    std::thread m_thread;
    std::atomic<bool> m_stop{false}, m_warm{false};
    winrt::com_ptr<ID3D11Device> m_dev;
    winrt::com_ptr<IDXGIFactory2> m_dxgi;
    winrt::com_ptr<IDCompositionDevice> m_dc;
    wgd::Direct3D11::IDirect3DDevice m_rt{nullptr};
    wuc::Compositor m_comp{nullptr};
    Liquid m_liquid;
    HWND m_host{};
    wuc::Desktop::DesktopWindowTarget m_hostTarget{nullptr};
    wuc::ContainerVisual m_hostRoot{nullptr};
    ThumbnailVisual m_thumb{};
    inline static thread_local Engine* t_self = nullptr;
    // A window that just came or went may settle a moment later: look again a few times, further and further apart.
    static constexpr DWORD kAgain[] = {16, 48, 110, 220, 400};
    DWORD m_since = 0, m_again = 5;
    bool m_dragging = false, m_look = true;
    float m_freq = 1e7f;
    HWND m_dragged{};
    RECT m_dragAt{};
    std::vector<RECT> m_areas;  // where there is glass, with what can bend into it
    bool Near(HWND h) {
        RECT r, x;
        if (!GetWindowRect(h, &r)) return true;
        for (auto& a : m_areas) if (IntersectRect(&x, &a, &r)) return true;
        return m_areas.empty();
    }
    // While a window is dragged, only its passing the glass matters.
    bool Dragged() {
        RECT r{};
        if (!m_dragged || !GetWindowRect(m_dragged, &r)) return true;
        if (EqualRect(&r, &m_dragAt)) return false;
        RECT was = m_dragAt, x;
        m_dragAt = r;
        for (auto& a : m_areas) if (IntersectRect(&x, &a, &r) || IntersectRect(&x, &a, &was)) return true;
        return false;
    }

    static void CALLBACK OnEvent(HWINEVENTHOOK, DWORD e, HWND h, LONG obj, LONG child, DWORD, DWORD) {
        if (obj != OBJID_WINDOW || child || !h || !t_self) return;
        if (e >= EVENT_OBJECT_CREATE && GetAncestor(h, GA_ROOT) != h) return;
        t_self->events++;
        if (e == EVENT_SYSTEM_MOVESIZESTART) { t_self->m_dragging = true; t_self->m_dragged = h; }
        else if (e == EVENT_SYSTEM_MOVESIZEEND) { t_self->m_dragging = false; t_self->m_dragged = nullptr; }
        else if (!t_self->Near(h)) return;
        t_self->m_look = true;
#ifdef LOUPE_WHO
        { WCHAR c[64]{}; GetClassName(h, c, 64); DWORD p = 0; GetWindowThreadProcessId(h, &p); wprintf(L"  event %04lX %s of %lu%s\n", e, c, p, IsWindowVisible(h) ? L"" : L" (hidden)"); }
#endif
        t_self->m_since = GetTickCount();
        t_self->m_again = 0;
    }

    // Listening to every window on the PC is only worth it while there is glass to keep up to date.
    std::vector<HWINEVENTHOOK> m_hooks;
    void Listen() {
        if (!m_hooks.empty()) return;
        const DWORD spans[][2] = {{EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND}, {EVENT_SYSTEM_MOVESIZESTART, EVENT_SYSTEM_MOVESIZEEND}, {EVENT_SYSTEM_MINIMIZESTART, EVENT_SYSTEM_MINIMIZEEND}, {EVENT_OBJECT_SHOW, EVENT_OBJECT_HIDE}, {EVENT_OBJECT_CLOAKED, EVENT_OBJECT_UNCLOAKED}};
        for (auto& s : spans)
            if (auto h = SetWinEventHook(s[0], s[1], nullptr, OnEvent, 0, 0, WINEVENT_OUTOFCONTEXT)) m_hooks.push_back(h);
        m_look = true;
    }
    void Deaf() {
        for (auto h : m_hooks) UnhookWinEvent(h);
        m_hooks.clear();
        m_dragging = false;
    }
    // Lets go of everything; the thread sleeps until the next window.
    void Rest() {
        Deaf();
        Free();
        if (m_host) DestroyWindow(m_host);
        m_host = nullptr;
    }

    void Make() {
        UINT flags = D3D11_CREATE_DEVICE_BGRA_SUPPORT;
        winrt::check_hresult(D3D11CreateDevice(nullptr, D3D_DRIVER_TYPE_HARDWARE, nullptr, flags, nullptr, 0, D3D11_SDK_VERSION, m_dev.put(), nullptr, nullptr));
        m_dev.as<ID3D11Multithread>()->SetMultithreadProtected(TRUE);
        auto dxgi = m_dev.as<IDXGIDevice1>();
        dxgi->SetMaximumFrameLatency(1);
        winrt::com_ptr<IDXGIAdapter> ad;
        winrt::check_hresult(dxgi->GetAdapter(ad.put()));
        winrt::check_hresult(ad->GetParent(__uuidof(IDXGIFactory2), m_dxgi.put_void()));
        m_liquid = Liquid{};
        m_liquid.Make(m_dev.get());

        auto factory = winrt::get_activation_factory<wuc::Compositor>();
        winrt::com_ptr<ISharedCompositorFactory> shared;
        winrt::check_hresult(((IUnknown*)winrt::get_abi(factory))->QueryInterface(kSharedCompositorFactory, shared.put_void()));
        m_comp = nullptr;
        winrt::check_hresult(shared->CreateInteropCompositor(dxgi.get(), nullptr, winrt::guid_of<wuc::Compositor>(), winrt::put_abi(m_comp)));
        m_dc = nullptr;
        winrt::check_hresult(((IUnknown*)winrt::get_abi(m_comp))->QueryInterface(__uuidof(IDCompositionDevice), m_dc.put_void()));

        using MakeRt = HRESULT(WINAPI*)(IDXGIDevice*, ::IInspectable**);
        auto makeRt = (MakeRt)GetProcAddress(GetModuleHandle(L"d3d11.dll"), "CreateDirect3D11DeviceFromDXGIDevice");
        winrt::check_pointer(makeRt);
        winrt::com_ptr<::IInspectable> rt;
        winrt::check_hresult(makeRt(dxgi.get(), rt.put()));
        m_rt = rt.as<wgd::Direct3D11::IDirect3DDevice>();
        m_thumb = (ThumbnailVisual)GetProcAddress(GetModuleHandle(L"dwmapi.dll"), MAKEINTRESOURCEA(147));
        winrt::check_pointer(m_thumb);

        // The stages hang off a tiny window that is never on a screen.
        if (!m_host) m_host = CreateWindowEx(WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_NOREDIRECTIONBITMAP, L"Static", L"LoupeStage", WS_POPUP | WS_DISABLED, -32000, -32000, 8, 8, nullptr, nullptr, nullptr, nullptr);
        winrt::check_pointer(m_host);
        m_hostTarget = Target(m_host);
        m_hostRoot = m_comp.CreateContainerVisual();
        m_hostTarget.Root(m_hostRoot);
        SetWindowPos(m_host, HWND_BOTTOM, 0, 0, 0, 0, SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
        m_dc->Commit();
    }
    wuc::Desktop::DesktopWindowTarget Target(HWND h) {
        winrt::com_ptr<IWindowTargets> t;
        winrt::check_hresult(((IUnknown*)winrt::get_abi(m_comp))->QueryInterface(kWindowTargets, t.put_void()));
        wuc::Desktop::DesktopWindowTarget r{nullptr};
        winrt::check_hresult(t->CreateDesktopWindowTarget(h, FALSE, winrt::put_abi(r)));
        return r;
    }

    void Park(std::shared_ptr<Catch> k) {
        k->who = nullptr;
        try { k->stage.Children().RemoveAll(); k->stage.Size({1, 1}); } catch (...) { Close(*k); return; }
        m_spare.push_back(k);
        // A few are enough: as many as are ever done with at about the same time, and of the big ones two.
        auto big = [](std::shared_ptr<Catch> const& c) { return c->room.cx * c->room.cy > 2000000; };
        bool many = std::count_if(m_spare.begin(), m_spare.end(), big) > 2;
        if (!many && m_spare.size() <= 6) return;
        auto i = many ? std::find_if(m_spare.begin(), m_spare.end(), big) : m_spare.begin();
        Close(**i);
        m_spare.erase(i);
    }
    void Close(Catch& k) {
        try { if (k.session) k.session.Close(); } catch (...) {}
        try { if (k.pool) k.pool.Close(); } catch (...) {}
        try { if (k.wing && m_hostRoot) m_hostRoot.Children().Remove(k.wing); } catch (...) {}
    }
    void Drop(View& v, bool all) {
        v.frame = nullptr;
        for (auto& t : v.thumbs) DwmUnregisterThumbnail(t.id);
        v.thumbs.clear();
        if (v.words.id) DwmUnregisterThumbnail(v.words.id);
        v.words = {}; v.below = 0;
        if (v.stage) Park(std::move(v.stage));
        v.stage = nullptr;
        v.back = {}; v.written = v.unsure = false;
        v.region = v.taken = {};
        if (!all) return;
        v.to = nullptr; v.chain = nullptr; v.cw = v.ch = 0;
        if (v.copied) { std::lock_guard<std::mutex> hold(v.lock); v.picture = nullptr; }
        if (v.handed) { std::lock_guard<std::mutex> hold(v.lock); if (v.surface) CloseHandle(v.surface); v.surface = nullptr; v.laid = 0; }
        try { if (v.target) v.target.Root(nullptr); } catch (...) {}
        v.sheet = nullptr; v.root = nullptr; v.target = nullptr;
        v.visible = v.drawn = v.moving = false;
        v.now.clear();
    }

    static RECT Seen(HWND h) {
        RECT r{};
        if (FAILED(DwmGetWindowAttribute(h, DWMWA_EXTENDED_FRAME_BOUNDS, &r, sizeof(r)))) GetWindowRect(h, &r);
        return r;
    }
    static bool Solid(HWND h) {
        if (GetWindowLong(h, GWL_EXSTYLE) & (WS_EX_LAYERED | WS_EX_NOREDIRECTIONBITMAP | WS_EX_TRANSPARENT)) return false;
        WCHAR c[24]{};
        GetClassName(h, c, 24);
        return wcscmp(c, L"CabinetWClass") && wcscmp(c, L"Static");
    }
    struct Hunt { View* v; Engine* e; RECT need, at; std::vector<std::pair<HWND, RECT>> found; bool below = false, done = false, covered = false; };
    static BOOL CALLBACK OnWindow(HWND h, LPARAM l) {
        Hunt& k = *(Hunt*)l;
#ifdef LOUPE_LAB
        WCHAR only[16]{};
        if (h != k.v->owner && (!GetClassName(h, only, 16) || wcscmp(only, L"Progman"))) return TRUE;
#endif
        if (h == k.v->owner) { k.below = true; return TRUE; }
        if (k.done || h == k.v->wnd || h == k.e->m_host || !IsWindowVisible(h) || IsIconic(h) || Ghost(h)) return TRUE;
        RECT rough, any;
        if (!GetWindowRect(h, &rough) || !IntersectRect(&any, &rough, &k.need)) return TRUE;
        DWORD cloaked = 0;
        DwmGetWindowAttribute(h, DWMWA_CLOAKED, &cloaked, sizeof(cloaked));
        if (cloaked) return TRUE;
        RECT r = Seen(h), x;
        if (r.right - r.left < 2 || r.bottom - r.top < 2 || !IntersectRect(&x, &r, &k.need)) return TRUE;
        if (!k.below) {
            if (IntersectRect(&x, &r, &k.at) && EqualRect(&x, &k.at) && Solid(h)) k.covered = k.done = true;
            return TRUE;
        }
        k.found.push_back({h, r});
        // Whatever lies under a solid window that covers everything we need can't be seen.
        if (EqualRect(&x, &k.need) && Solid(h)) k.done = true;
        return TRUE;
    }

    // Puts the live thumbnails of what is behind the window where the windows really are.
    void Look(View& v, Wish const& w) {
        looks++;
        Hunt k{&v, this, w.at, w.at};
        InflateRect(&k.need, (int)(90 * w.scale), (int)(90 * w.scale));
        RECT region{};
        auto add = [](HMONITOR m, HDC, LPRECT, LPARAM l) -> BOOL { MONITORINFO i{sizeof(i)}; GetMonitorInfo(m, &i); UnionRect((RECT*)l, (RECT*)l, &i.rcMonitor); return TRUE; };
        EnumDisplayMonitors(nullptr, &w.at, add, (LPARAM)&region);
        if (IsRectEmpty(&region)) return;
        IntersectRect(&k.need, &k.need, &region);
        if (w.strip) region = k.need;
        if (v.above) {
            std::pair<HWND, bool> own{v.owner, false};
            EnumWindows([](HWND h, LPARAM l) -> BOOL { auto& o = *(std::pair<HWND, bool>*)l; o.second = o.second || h == o.first; return !o.second; }, (LPARAM)&own);
            k.below = !own.second;
        }
        EnumWindows(OnWindow, (LPARAM)&k);
        // Another window lies over all of it: leave everything as it is until that changes.
        if ((v.covered = k.covered)) return;
        bool commit = false;
        int below = w.words ? w.wordsAt.bottom - w.wordsAt.top + kGap : 0;
        // A bar on its way in or out sees another part of the screen at each step, but as much of it: only what it shows moves.
        bool moved = v.stage && !EqualRect(&region, &v.region) && below == v.below && region.right - region.left == v.region.right - v.region.left && region.bottom - region.top == v.region.bottom - v.region.top;
        if (moved) { v.region = region; v.frame = nullptr; v.stage->since = kNotYet; commit = true; }
        else if (!v.stage || !EqualRect(&region, &v.region) || below != v.below) { Drop(v, false); v.below = below; Open(v, region); commit = true; }
        Pace(v, w);

        bool order = k.found.size() != v.thumbs.size();
        for (size_t i = 0; !order && i < k.found.size(); i++) order = k.found[i].first != v.thumbs[i].from;
        std::vector<Thumb> next;
        for (auto& [h, r] : k.found) {
            auto it = std::find_if(v.thumbs.begin(), v.thumbs.end(), [&](Thumb& t) { return t.from == h; });
            Thumb t;
            if (it != v.thumbs.end()) { t = *it; it->from = nullptr; it->id = nullptr; }
            else { WCHAR c[16]{}; GetClassName(h, c, 16); t.desktop = !wcscmp(c, L"Progman"); }
            // The desktop is one window over every screen, and Windows cuts its picture off at the main
            // screen's size unless the part wanted is named. So it gives the part behind this glass.
            RECT part{};
            if (t.desktop) {
                part = region;
                OffsetRect(&part, -r.left, -r.top);
                r = region;
            }
            bool sized = !t.id || !EqualRect(&part, &t.part) || t.at.right - t.at.left != r.right - r.left || t.at.bottom - t.at.top != r.bottom - r.top;
            t.part = part;
            DWM_THUMBNAIL_PROPERTIES p{};
            p.dwFlags = DWM_TNP_RECTDESTINATION | DWM_TNP_VISIBLE | DWM_TNP_OPACITY;
            p.rcDestination = {0, 0, r.right - r.left, r.bottom - r.top};
            p.fVisible = TRUE;
            p.opacity = 255;
            if (t.desktop) { p.dwFlags |= DWM_TNP_RECTSOURCE; p.rcSource = part; }
            if (!t.id) {
                winrt::com_ptr<IUnknown> vis;
                p.dwFlags |= 0x4000000;
                if (FAILED(m_thumb(m_host, h, 2, &p, m_dc.get(), vis.put_void(), &t.id))) { order = true; continue; }
                t.visual = vis.as<wuc::Visual>();
                t.from = h;
                order = true;
                sized = true;
            } else if (sized) DwmUpdateThumbnailProperties(t.id, &p);
            if (moved || !EqualRect(&r, &t.at) || sized) { t.visual.Offset({(float)(r.left - region.left), (float)(r.top - region.top), 0}); t.at = r; commit = true; }
            next.push_back(std::move(t));
        }
        for (auto& t : v.thumbs) if (t.id) { DwmUnregisterThumbnail(t.id); order = true; }
        if (w.words && !v.words.id) {
            DWM_THUMBNAIL_PROPERTIES p{};
            p.dwFlags = DWM_TNP_RECTDESTINATION | DWM_TNP_VISIBLE | DWM_TNP_OPACITY | 0x4000000;
            p.rcDestination = {0, 0, w.wordsAt.right - w.wordsAt.left, w.wordsAt.bottom - w.wordsAt.top};
            p.fVisible = TRUE;
            p.opacity = 255;
            winrt::com_ptr<IUnknown> vis;
            // A menu can be gone again before it is looked at. Then only this one goes without glass.
            if (FAILED(m_thumb(m_host, w.words, 2, &p, m_dc.get(), vis.put_void(), &v.words.id))) { v.words = {}; v.failed = true; }
            else {
                v.words.visual = vis.as<wuc::Visual>();
                v.words.visual.Offset({(float)(w.wordsAt.left - region.left), (float)(region.bottom - region.top + kGap), 0});
            }
            order = true;
        }
        v.thumbs = std::move(next);
        if (order) {
            auto c = v.stage->stage.Children();
            c.RemoveAll();
            for (auto& t : v.thumbs) c.InsertAtBottom(t.visual);
            if (v.words.visual) c.InsertAtTop(v.words.visual);
            commit = true;
        }
        if (commit) m_dc->Commit();
        if (v.stage && v.stage->since == kNotYet) v.stage->since = Clock();
    }

    static constexpr int kGap = 32;  // between what is behind and the menu's own picture
    static constexpr LONGLONG kNotYet = LLONG_MAX;
    static LONGLONG Clock() {  // as pictures are stamped
        static const LONGLONG f = [] { LARGE_INTEGER v; QueryPerformanceFrequency(&v); return v.QuadPart; }();
        LARGE_INTEGER t;
        QueryPerformanceCounter(&t);
        return t.QuadPart / f * 10000000 + t.QuadPart % f * 10000000 / f;
    }
    void Open(View& v, RECT region) {
        v.region = region;
        SIZE size{region.right - region.left, region.bottom - region.top + v.below};
        auto area = [](SIZE const& z) { return z.cx * z.cy; };
        std::shared_ptr<Catch>* best = nullptr;
        for (auto& k : m_spare)
            if (k->room.cx >= size.cx && k->room.cy >= size.cy && (area(k->room) <= 800000 || area(k->room) <= 4 * area(size)) && (!best || area(k->room) < area((*best)->room))) best = &k;
        if (best) {
            v.stage = *best;
            m_spare.erase(m_spare.begin() + (best - m_spare.data()));
        } else {
            auto k = std::make_shared<Catch>();
            // Room for other views too: most menus, cards and name tags fit into the same.
            auto up = [](LONG n, LONG by) { return (n + by - 1) / by * by; };
            k->room = area(size) > 2000000 ? size : size.cx <= 768 ? SIZE{768, (std::max)(1024L, up(size.cy, 512))} : SIZE{up(size.cx, 512), up(size.cy, 256)};
            k->wing = m_comp.CreateContainerVisual();
            k->stage = m_comp.CreateContainerVisual();
            k->stage.Size({(float)size.cx, (float)size.cy});
            k->stage.Clip(m_comp.CreateInsetClip());
            k->wing.Children().InsertAtTop(k->stage);
            m_hostRoot.Children().InsertAtTop(k->wing);
            k->item = wgc::GraphicsCaptureItem::CreateFromVisual(k->stage);
            k->pool = wgc::Direct3D11CaptureFramePool::Create(m_rt, wgd::DirectXPixelFormat::B8G8R8A8UIntNormalized, 2, {k->room.cx, k->room.cy});
            k->pool.FrameArrived([w = std::weak_ptr(k), this](auto&& pool, auto&&) {
                auto k = w.lock();
                while (auto f = pool.TryGetNextFrame()) {
#ifdef SPARE
                    if (k && k->who) SPARE(*k, f.SystemRelativeTime().count() - k->since, Clock() - k->since);
#endif
                    if (k && k->who && f.SystemRelativeTime().count() > k->since) { k->who->frame = f; frames++; }
                }
            });
            k->session = k->pool.CreateCaptureSession(k->item);
            try { k->session.IsCursorCaptureEnabled(false); } catch (...) {}
            try { k->session.MinUpdateInterval(std::chrono::milliseconds(11)); } catch (...) {}
            k->session.StartCapture();
            v.stage = k;
            catches++;
            LOUPE_LOG(L"Glass: capture %d, %dx%d, for %dx%d", (int)catches, (int)k->room.cx, (int)k->room.cy, (int)size.cx, (int)size.cy);
        }
        v.stage->who = &v;
        v.stage->size = size;
        v.stage->stage.Size({(float)size.cx, (float)size.cy});
        v.stage->since = kNotYet;
        Pace(v, 11);
    }

    // Behind a thin bar thirty pictures a second look the same, except for a window being dragged there. With
    // a window near it that keeps changing somewhere else, a glance now and then is enough.
    void Pace(View& v, Wish const& w) {
        int pace = !w.strip || w.words || m_dragging ? 11 : v.same < 20 ? 33 : 150;
        Pace(v, pace);
    }
    void Pace(View& v, int pace) {
        if (!v.stage || pace == v.stage->pace) return;
        try { v.stage->session.MinUpdateInterval(std::chrono::milliseconds(pace)); } catch (...) {}
        v.stage->pace = pace;
    }

    // Takes in the new picture of what is behind; false when it is the one already there.
    bool Take(View& v, bool strip) {
        winrt::com_ptr<ISurfaceAccess> a;
        auto surface = v.frame.Surface();
        winrt::check_hresult(((IUnknown*)winrt::get_abi(surface))->QueryInterface(kSurfaceAccess, a.put_void()));
        winrt::com_ptr<ID3D11Texture2D> t;
        winrt::check_hresult(a->GetInterface(__uuidof(ID3D11Texture2D), t.put_void()));
        UINT wide = v.stage->size.cx, high = v.stage->size.cy;
        if (!v.back.tex || v.back.w != wide || v.back.h != high) m_liquid.Back(wide, high, v.back);
        bool moved = !EqualRect(&v.taken, &v.region);
        v.taken = v.region;
        bool fresh = !strip || m_liquid.Differs(t.get(), v.back) || moved;
        if (fresh) m_liquid.Take(t.get(), v.back);
        v.frame = nullptr;
        return fresh;
    }

    void Sheet(View& v, UINT w, UINT h) {
        if (!v.hosted && !v.handed && !v.target) {
            v.target = Target(v.wnd);
            v.root = m_comp.CreateContainerVisual();
            v.root.RelativeSizeAdjustment({1, 1});
            v.root.Opacity(0);
            v.target.Root(v.root);
        }
        if (v.handed ? v.to && w == v.cw && h == v.ch : v.to && w <= v.cw && h <= v.ch && (w + 512 > v.cw || h + 512 > v.ch)) return;
        // Room to grow, so sizing the window doesn't make a new one at every step.
        v.cw = v.handed ? w : (w + 255) & ~255u;  // whoever shows it stretches its middle while it is on the way to a new size
        v.ch = v.handed ? h : (h + 255) & ~255u;
        DXGI_SWAP_CHAIN_DESC1 d{};
        d.Width = v.cw; d.Height = v.ch;
        if (v.copied) {
            CD3D11_TEXTURE2D_DESC p(DXGI_FORMAT_B8G8R8A8_UNORM, v.cw, v.ch, 1, 1, D3D11_BIND_RENDER_TARGET);
            winrt::com_ptr<ID3D11Texture2D> made;
            winrt::check_hresult(m_dev->CreateTexture2D(&p, nullptr, made.put()));
            v.to = nullptr;
            winrt::check_hresult(m_dev->CreateRenderTargetView(made.get(), nullptr, v.to.put()));
            std::lock_guard<std::mutex> hold(v.lock);
            v.picture = made;
            v.drawn = false;
            return;
        }
        d.Format = DXGI_FORMAT_B8G8R8A8_UNORM;
        d.SampleDesc.Count = 1;
        d.BufferUsage = DXGI_USAGE_RENDER_TARGET_OUTPUT;
        d.BufferCount = 2;
        d.SwapEffect = DXGI_SWAP_EFFECT_FLIP_SEQUENTIAL;
        d.AlphaMode = DXGI_ALPHA_MODE_PREMULTIPLIED;
        v.to = nullptr;
        winrt::com_ptr<IDXGISwapChain1> chain;
        if (v.handed) {
            static auto make = (HRESULT(WINAPI*)(DWORD, SECURITY_ATTRIBUTES*, HANDLE*))GetProcAddress(LoadLibraryEx(L"dcomp.dll", nullptr, LOAD_LIBRARY_SEARCH_SYSTEM32), "DCompositionCreateSurfaceHandle");
            winrt::check_pointer(make);
            HANDLE h = nullptr;
            winrt::check_hresult(make(3 /* read and write */, nullptr, &h));
            HRESULT hr = m_dxgi.as<IDXGIFactoryMedia>()->CreateSwapChainForCompositionSurfaceHandle(m_dev.get(), h, &d, nullptr, chain.put());
            if (FAILED(hr)) { CloseHandle(h); winrt::throw_hresult(hr); }
            std::lock_guard<std::mutex> hold(v.lock);
            if (v.surface) CloseHandle(v.surface);
            v.surface = h;
            v.made++;
        } else
        winrt::check_hresult(m_dxgi->CreateSwapChainForComposition(m_dev.get(), &d, nullptr, chain.put()));
        v.chain = chain;
        winrt::com_ptr<ID3D11Texture2D> b;
        winrt::check_hresult(chain->GetBuffer(0, __uuidof(ID3D11Texture2D), b.put_void()));
        winrt::check_hresult(m_dev->CreateRenderTargetView(b.get(), nullptr, v.to.put()));
        v.drawn = false;  // shown once it has a picture
        if (v.hosted || v.handed) return;
        winrt::com_ptr<ISwapChainSurfaces> s;
        winrt::check_hresult(((IUnknown*)winrt::get_abi(m_comp))->QueryInterface(kSwapChainSurfaces, s.put_void()));
        wuc::ICompositionSurface surface{nullptr};
        winrt::check_hresult(s->CreateCompositionSurfaceForSwapChain(chain.get(), winrt::put_abi(surface)));
        auto brush = m_comp.CreateSurfaceBrush(surface);
        brush.Stretch(wuc::CompositionStretch::None);
        brush.HorizontalAlignmentRatio(0);
        brush.VerticalAlignmentRatio(0);
        auto next = m_comp.CreateSpriteVisual();
        next.Size({(float)v.cw, (float)v.ch});
        next.Brush(brush);
        v.sheet = next;
    }

    // Pieces run to their places like drops: the edge in front leaves first, the one behind follows,
    // so a piece stretches on the way. Sizing the window moves everything at once.
    void Glide(View& v, Wish const& w) {
        LARGE_INTEGER t, f;
        QueryPerformanceCounter(&t);
        QueryPerformanceFrequency(&f);
        m_freq = (float)f.QuadPart;
        float dt = v.moving ? (std::min)(.05f, (float)(t.QuadPart - v.tick) / f.QuadPart) : .006f;
        v.tick = t.QuadPart;
        BOOL motion = TRUE;
        SystemParametersInfo(SPI_GETCLIENTAREAANIMATION, 0, &motion, 0);
        bool jump = !motion || w.still || !v.visible || v.now.empty() || !v.hosted && (v.now[0].w != w.pieces[0].w || v.now[0].h != w.pieces[0].h);
        std::vector<Piece> next;
        next.reserve(w.pieces.size() + 4);
        v.moving = false;
        auto run = [&](float a, float b, float ms) {
            float x = b + (a - b) * expf(-dt * 1000 / ms);
            if (fabsf(x - b) < .3f) return b;
            v.moving = true;
            return x;
        };
        for (auto g : w.pieces) {
            if (g.sink == 2 || g.sink == 6 || g.sink == 8 || g.sink == 7 && g.body < 1) { next.push_back(g); continue; }  // the blue row jumps, as in a Mac's menu
            auto it = std::find_if(v.now.begin(), v.now.end(), [&](Piece& p) { return p.id == g.id; });
            if (!jump && it != v.now.end()) {
                float l = it->x, r = it->x + it->w, u = it->y, d = it->y + it->h, gr = g.x + g.w, gd = g.y + g.h;
                bool right = g.x + gr > l + r, down = g.y + gd > u + d;
                l = run(l, g.x, right ? 78.f : 40.f); r = run(r, gr, right ? 40.f : 78.f);
                u = run(u, g.y, down ? 78.f : 40.f); d = run(d, gd, down ? 40.f : 78.f);
                g.x = l; g.w = r - l; g.y = u; g.h = d - u;
            }
            float from = jump ? g.show : it == v.now.end() ? 0 : it->show, to = g.show;
            g.show = to + (from - to) * expf(-dt * 1000 / 55.f);
            if (fabsf(g.show - to) < .01f) g.show = to; else v.moving = true;
            next.push_back(g);
        }
        // Pieces that are no longer there melt away where they were.
        if (!jump) for (auto& p : v.now) {
            if (p.sink == 2 || p.sink == 6 || p.sink == 7 || p.sink == 8 || std::any_of(w.pieces.begin(), w.pieces.end(), [&](Piece const& g) { return g.id == p.id; })) continue;
            Piece g = p;
            if ((g.show *= expf(-dt * 1000 / 45.f)) < .02f) continue;
            v.moving = true;
            next.push_back(g);
        }
        v.now = std::move(next);
    }

    void Draw(View& v, Wish const& w) {
        UINT W = w.at.right - w.at.left, H = w.at.bottom - w.at.top;
        View& b = v.lead ? *v.lead : v;
        if (!W || !H || !w.plain && !b.back.view || w.pieces.empty()) return;
        Sheet(v, W, H);
        Glide(v, w);
        static GlassConstants c;  // one drawing thread
        c = {};
        c.size[0] = (float)W; c.size[1] = (float)H;
        c.origin[0] = (float)(w.at.left - b.taken.left); c.origin[1] = (float)(w.at.top - b.taken.top);
        c.backSize[0] = (float)(b.taken.right - b.taken.left); c.limit = (float)(b.taken.bottom - b.taken.top); c.backSize[1] = c.limit + b.below;
        if (w.plain) c.backSize[0] = c.backSize[1] = c.limit = 1;
        if (w.words) {
            // The glass is there first; its words come into focus right after.
            float ms = 1000.f * (v.tick - v.born) / m_freq, t = !w.fade ? 1 : v.born ? (std::min)(1.f, ms / 170) : 0, soft = 1 - t;
            BOOL motion = TRUE;
            SystemParametersInfo(SPI_GETCLIENTAREAANIMATION, 0, &motion, 0);
            if (!motion) t = 1, soft = 0;
            if (!v.born) v.born = v.tick;
            if (t < 1) v.moving = true;
            RECT const &m = w.wordsAt, &r = w.row;
            float menu[] = {(float)(m.left - v.taken.left), c.limit + kGap, soft * soft * 3.2f, (std::min)(1.f, t * 1.5f + .15f)};
            float box[] = {(float)(m.left - w.at.left), (float)(m.top - w.at.top), (float)(m.right - m.left), (float)(m.bottom - m.top)};
            float row[] = {(float)(r.left - w.at.left), (float)(r.top - w.at.top), (float)(r.right - r.left) * (w.off ? -1 : 1), (float)(r.bottom - r.top)};
            memcpy(c.menu, menu, 16); memcpy(c.menuBox, box, 16); memcpy(c.row, row, 16);
        }
        // The lamp hangs over the middle of the screen, so the light slides along the rims as the window moves.
        float across = (c.origin[0] + W * .5f) / c.backSize[0] - .5f, a = -2.24f - across * 1.1f;
        c.lightDir[0] = cosf(a); c.lightDir[1] = sinf(a);
        c.scale = w.scale;
        c.night = w.night ? 1.f : w.dusk ? .25f : 0.f; if (w.dusk) { c.pick[0] = 10 / 255.f; c.pick[1] = 132 / 255.f; }  // the lighter blue of the dark mode
        size_t n = (std::min)(v.now.size(), (size_t)kMaxPieces);
        c.count = (float)n;
        c.bases = (float)w.bases;
        std::copy_n(v.now.begin(), n, c.p);
        if (v.copied) {  // the owner's thread uses the same device, so each waits for the other to be done
            auto one = m_dev.as<ID3D11Multithread>();
            one->Enter();
            m_liquid.Draw(v.to.get(), v.cw, v.ch, v.back.view.get(), c);
            m_liquid.ctx->Flush();
            one->Leave();
            draws++;
            v.drawn = true;
            if (!v.told.exchange(true)) PostMessage(v.tell, RegisterWindowMessage(L"LoupeSheet"), (WPARAM)&v, 0);
            return;
        }
        m_liquid.Draw(v.to.get(), v.cw, v.ch, b.back.view.get(), c);
#ifdef LAID
        LAID(v, w, m_dev.get(), m_liquid.ctx.get());  // a check looks at what is really drawn
#endif
        HRESULT hr = v.chain->Present(0, 0);
        if (hr == DXGI_ERROR_DEVICE_REMOVED || hr == DXGI_ERROR_DEVICE_RESET) winrt::throw_hresult(hr);
        draws++;
        if (!v.drawn) {
            v.drawn = true;
            if (v.handed) { std::lock_guard<std::mutex> hold(v.lock); v.laid = v.made; v.seen = true; return; }
            if (v.hosted) {
                { std::lock_guard<std::mutex> hold(v.lock); v.ready = v.chain; v.rw = v.cw; v.rh = v.ch; }
                PostMessage(v.tell ? v.tell : v.owner, RegisterWindowMessage(L"LoupeSheet"), v.tell ? (WPARAM)&v : 0, 0);
                return;
            }
            v.root.Children().RemoveAll();
            v.root.Children().InsertAtTop(v.sheet);
            m_dc->Commit();
            v.seen = true;
        }
    }

    void Fade(View& v, float to, int ms) {
        if (!v.root) return;
        BOOL motion = TRUE;
        SystemParametersInfo(SPI_GETCLIENTAREAANIMATION, 0, &motion, 0);
        v.root.StopAnimation(L"Opacity");
        if (!motion || !ms) v.root.Opacity(to);
        else {
            auto a = m_comp.CreateScalarKeyFrameAnimation();
            a.InsertKeyFrame(1, to, m_comp.CreateCubicBezierEasingFunction({.2f, 0}, {0, 1}));
            a.Duration(std::chrono::milliseconds(ms));
            v.root.StartAnimation(L"Opacity", a);
        }
        m_dc->Commit();
    }

    void Step(View& v, bool look) {
        Wish w;
        bool changed;
        {
            std::lock_guard<std::mutex> hold(v.lock);
            w = v.wish;
            changed = v.changed;
            v.changed = false;
        }
        if (!w.shown) {
            if (v.visible) { v.visible = false; v.hiddenAt = GetTickCount(); Fade(v, 0, w.leave); }
            else if (v.stage && GetTickCount() - v.hiddenAt > 1500) { Drop(v, false); m_dc->Commit(); }
            return;
        }
        if (v.lead) {
            v.visible = true;
            if (!v.lead->back.view) return;
            bool fresh = v.took != v.lead->turn;
            v.took = v.lead->turn;
            if (fresh || changed || v.moving) { v.why = fresh ? 1 : 2; v.drew++; Draw(v, w); }
            return;
        }
        if (w.plain) {
            if (v.stage) { Drop(v, false); m_dc->Commit(); }
            v.covered = false;
            if (changed || v.moving) { v.why = changed ? 2 : 4; v.drew++; Draw(v, w); }
            if (!v.visible && v.drawn) { v.visible = true; Fade(v, 1, 90); }
            return;
        }
        if (w.kept && v.back.view) {
            if (changed || v.moving) { v.why = 2; v.drew++; Draw(v, w); }
            if (!v.visible && v.drawn) { v.visible = true; Fade(v, 1, 0); }
            return;
        }
        bool was = v.covered;
        if (changed || look) Look(v, w);
        if (v.failed) return;
        if (v.covered) { v.moving = false; return; }
        if (v.frame && w.words && v.back.view && !IsWindowVisible(w.words)) v.frame = nullptr;  // the menu just went: a picture without its words
        bool fresh = v.frame != nullptr;
        if (fresh) {
            fresh = Take(v, w.strip);
            if (fresh) v.turn++;
            v.same = fresh ? 0 : v.same + 1;
            Pace(v, w);
        }
        if (w.worded && (fresh || v.unsure)) {
            RECT r = w.wordsAt;
            OffsetRect(&r, -v.taken.left, v.taken.bottom - v.taken.top + kGap - r.top);
            InflateRect(&r, -4, -4);  // without its own border line
            int is = m_liquid.Inked(v.back, r);
            v.written = is > 0; v.unsure = is < 0;
        }
        // Windows puts a name tag up a picture or two before its words can be seen. If the tag is gone again by then, an empty glass was
        // left fading out (28 December 2026). So the glass waits for them; and one that is moved keeps what it shows until there is a
        // picture from its new place.
        if (w.worded && (!v.written || !EqualRect(&v.taken, &v.region) || !v.visible && !IsWindowVisible(w.words))) { v.moving = v.unsure; return; }
        if (fresh || changed || was || v.moving) { v.why = fresh ? 1 : changed ? 2 : was ? 3 : 4; v.drew++; Draw(v, w); }
        if (!v.visible && v.drawn) { v.visible = true; Fade(v, 1, w.fade); }
    }

    // Waits for the screen's next refresh. In some programs Windows answers at once, and a clock has to do it.
    void Beat() {
        LARGE_INTEGER a, b, f;
        QueryPerformanceFrequency(&f);
        QueryPerformanceCounter(&a);
        DwmFlush();
        QueryPerformanceCounter(&b);
        LONGLONG step = f.QuadPart / 165, left = m_beat + step - b.QuadPart;
        if ((b.QuadPart - a.QuadPart) * 1000 < f.QuadPart && left > 0 && left <= step) {
            if (!m_clock) m_clock.attach(CreateWaitableTimerEx(nullptr, nullptr, CREATE_WAITABLE_TIMER_HIGH_RESOLUTION, TIMER_ALL_ACCESS));
            LARGE_INTEGER due;
            due.QuadPart = -(left * 10000000 / f.QuadPart);
            if (m_clock && SetWaitableTimer(m_clock.get(), &due, 0, nullptr, nullptr, FALSE)) WaitForSingleObject(m_clock.get(), 20);
            else Sleep(5);
            QueryPerformanceCounter(&b);
        }
        m_beat = b.QuadPart;
    }

    void Run() {
        winrt::init_apartment(winrt::apartment_type::single_threaded);
        SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
        SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_ABOVE_NORMAL);
        t_self = this;
        PDISPATCHERQUEUECONTROLLER q{};
        DispatcherQueueOptions o{sizeof(o), DQTYPE_THREAD_CURRENT, DQTAT_COM_NONE};
        CreateDispatcherQueueController(o, &q);
        int trouble = 0;
        constexpr int kIdle = 700;  // how often to look anyway, for windows that move without saying so
        DWORD lastLook = 0, restAt = 0;
        bool early = false;
        while (!m_stop) {
            bool any = false, hiding = false, moving = false, glassy = false;
            m_areas.clear();
            for (auto& v : m_views) {
                std::lock_guard<std::mutex> hold(v->lock);
                bool here = v->visible || v->wish.shown;
                any |= here && !v->wish.plain;
                glassy |= !v->wish.plain;
                if (v->wish.shown && !v->wish.plain) { RECT a = v->wish.at; InflateRect(&a, (int)(90 * v->wish.scale), (int)(90 * v->wish.scale)); m_areas.push_back(a); }
                moving |= v->moving;
                hiding |= !v->wish.shown && v->stage;
            }
            DWORD since = GetTickCount() - m_since;
            int again = m_again < std::size(kAgain) ? (std::max)(1, (int)(kAgain[m_again] - since)) : kIdle;
            if (glassy) Listen(); else if (!m_hooks.empty()) Deaf();
            if (moving) Beat();  // one step a screen refresh
            // With no window left there is nothing to keep a graphics device for. A fixed moment, as
            // other programs' windows keep waking this thread.
            bool spare = m_views.empty() && (m_dev || !m_hooks.empty());
            if (!spare) restAt = 0;
            else if (!restAt) restAt = (GetTickCount() + (m_spare.empty() ? 4000 : 600000)) | 1;  // closing a spare costs a picture, so not soon
            else if ((int)(GetTickCount() - restAt) >= 0) { Rest(); restAt = 0; continue; }
            DWORD wait = early ? 8 : moving ? 0 : any ? (m_dragging ? 8 : (std::min)(again, kIdle)) : hiding ? 400 : spare ? (std::max)(1, (int)(restAt - GetTickCount())) : INFINITE;
            MsgWaitForMultipleObjectsEx(1, &m_wake, wait, QS_ALLINPUT, MWMO_INPUTAVAILABLE);
            MSG m;
            while (PeekMessage(&m, nullptr, 0, 0, PM_REMOVE)) { TranslateMessage(&m); DispatchMessage(&m); }
            {
                std::lock_guard<std::mutex> hold(m_lock);
                for (auto& v : m_new) m_views.push_back(v);
                m_new.clear();
            }
            DWORD now = GetTickCount();
            bool look = m_look || now - lastLook >= (DWORD)kIdle - 10;
            if (m_again < std::size(kAgain) && now - m_since >= kAgain[m_again]) { m_again++; look = true; }
            if (m_dragging && Dragged()) look = true;
            if (look) { lastLook = now; m_look = false; }
            try {
                if (!m_dev && (!m_views.empty() || m_warm)) {
                    if ((early = Early())) {
                        std::erase_if(m_views, [](auto& v) { std::lock_guard<std::mutex> hold(v->lock); return v->gone; });
                        early = !m_views.empty() || m_warm;
                        continue;
                    }
                    Make();
                }
                m_warm = false;
                for (size_t i = 0; i < m_views.size();) {
                    auto v = m_views[i];
                    bool gone;
                    { std::lock_guard<std::mutex> hold(v->lock); gone = v->gone; }
                    if (gone) { Drop(*v, true); m_views.erase(m_views.begin() + i); if (m_dc) m_dc->Commit(); continue; }
                    Step(*v, look);
                    i++;
                }
            } catch (winrt::hresult_error const& x) {
                LOUPE_LOG(L"Glass %08X %s", (unsigned)x.code(), x.message().c_str());
                for (auto& v : m_views) { Drop(*v, true); std::lock_guard<std::mutex> hold(v->lock); v->changed = true; }
                Free();
                if (++trouble > 3) { for (auto& v : m_views) { v->failed = true; PostMessage(v->owner, RegisterWindowMessage(L"LoupeGlassFailed"), 0, 0); } m_views.clear(); trouble = 0; }
                else Sleep(200);
            }
        }
        for (auto& v : m_views) Drop(*v, true);
        m_views.clear();
        Rest();
        if (q) {
            auto c = winrt::Windows::System::DispatcherQueueController{q, winrt::take_ownership_from_abi};
            auto done = c.ShutdownQueueAsync();
            DWORD end = GetTickCount() + 1500;
            MSG m;
            while (done.Status() == winrt::Windows::Foundation::AsyncStatus::Started && (int)(end - GetTickCount()) > 0) {
                while (PeekMessage(&m, nullptr, 0, 0, PM_REMOVE)) { TranslateMessage(&m); DispatchMessage(&m); }
                MsgWaitForMultipleObjects(0, nullptr, FALSE, 10, QS_ALLINPUT);
            }
        }
        t_self = nullptr;
        winrt::uninit_apartment();
    }
    void Free() {
        for (auto& k : m_spare) Close(*k);
        m_spare.clear();
        try { if (m_hostTarget) m_hostTarget.Root(nullptr); } catch (...) {}
        m_hostRoot = nullptr; m_hostTarget = nullptr; m_rt = nullptr;
        m_dc = nullptr;
        try { if (m_comp) m_comp.Close(); } catch (...) {}
        m_comp = nullptr;
        // The driver only lets go of what was drawn with once it has been told to finish.
        if (m_liquid.ctx) { m_liquid.ctx->ClearState(); m_liquid.ctx->Flush(); }
        m_liquid = Liquid{};
        if (auto d = m_dev.try_as<IDXGIDevice3>()) d->Trim();
        m_dxgi = nullptr; m_dev = nullptr;
    }
};
}  // namespace loupe
