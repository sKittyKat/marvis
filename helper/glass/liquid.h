// Draws Loupe's liquid glass with Direct3D: give it the picture behind and the pieces of glass.
#pragma once
#include <windows.h>
#include <d3d11_4.h>
#include <dxgi1_6.h>
#include <winrt/base.h>
#include <algorithm>
#include <vector>
#include <cmath>
#include <cstring>

namespace loupe {
struct Piece {
    float x, y, w, h;
    float radius, depth, bend, split;
    float frost, cap, lift, light;
    float show = 1, body = 1, sink = 0;
    float id = 0;  // which piece this is, from one picture to the next; the shader does not read it
};
constexpr int kMaxPieces = 64;
struct GlassConstants {
    float size[2], origin[2], backSize[2], lightDir[2];
    float scale, night, count, bases;
    float menu[4], menuBox[4], row[4], limit, pick[3] = {0, .478f, 1};
    Piece p[kMaxPieces];
};
static_assert(sizeof(Piece) == 64 && sizeof(GlassConstants) == 112 + 64 * kMaxPieces);

struct Liquid {
    winrt::com_ptr<ID3D11Device> dev;
    winrt::com_ptr<ID3D11DeviceContext> ctx;
    winrt::com_ptr<ID3D11VertexShader> vs;
    winrt::com_ptr<ID3D11PixelShader> ps, fine, differs, inked;
    winrt::com_ptr<ID3D11SamplerState> smp;
    winrt::com_ptr<ID3D11Buffer> cb;
    winrt::com_ptr<ID3D11Query> marks;  // how many places differ
    winrt::handle done;

    void Make(ID3D11Device* d) {
        dev.copy_from(d);
        dev->GetImmediateContext(ctx.put());
        winrt::check_hresult(dev->CreateVertexShader(g_liquid_vs, sizeof(g_liquid_vs), nullptr, vs.put()));
        winrt::check_hresult(dev->CreatePixelShader(g_liquid_ps, sizeof(g_liquid_ps), nullptr, ps.put()));
        winrt::check_hresult(dev->CreatePixelShader(g_liquid_fine, sizeof(g_liquid_fine), nullptr, fine.put()));
        winrt::check_hresult(dev->CreatePixelShader(g_liquid_differs, sizeof(g_liquid_differs), nullptr, differs.put()));
        winrt::check_hresult(dev->CreatePixelShader(g_liquid_inked, sizeof(g_liquid_inked), nullptr, inked.put()));
        D3D11_SAMPLER_DESC s{};
        s.Filter = D3D11_FILTER_MIN_MAG_MIP_LINEAR;
        s.AddressU = s.AddressV = s.AddressW = D3D11_TEXTURE_ADDRESS_MIRROR;
        s.MaxLOD = D3D11_FLOAT32_MAX;
        winrt::check_hresult(dev->CreateSamplerState(&s, smp.put()));
        D3D11_BUFFER_DESC b{sizeof(GlassConstants), D3D11_USAGE_DYNAMIC, D3D11_BIND_CONSTANT_BUFFER, D3D11_CPU_ACCESS_WRITE};
        winrt::check_hresult(dev->CreateBuffer(&b, nullptr, cb.put()));
    }
    // A copy of what is behind, with smaller and smaller versions of itself for the frost.
    // `raw` is the last picture as it came, kept only where the next one is compared with it.
    struct Behind { winrt::com_ptr<ID3D11Texture2D> raw, spot; winrt::com_ptr<ID3D11ShaderResourceView> rawView; winrt::com_ptr<ID3D11RenderTargetView> spotTo; winrt::com_ptr<ID3D11Texture2D> tex; winrt::com_ptr<ID3D11ShaderResourceView> view; winrt::com_ptr<ID3D11RenderTargetView> to; UINT w = 0, h = 0; };
    void Back(UINT w, UINT h, Behind& b) {
        D3D11_TEXTURE2D_DESC t{w, h, 0, 1, DXGI_FORMAT_B8G8R8A8_TYPELESS, {1, 0}, D3D11_USAGE_DEFAULT, D3D11_BIND_SHADER_RESOURCE | D3D11_BIND_RENDER_TARGET, 0, D3D11_RESOURCE_MISC_GENERATE_MIPS};
        b = {};
        b.w = w; b.h = h;
        winrt::check_hresult(dev->CreateTexture2D(&t, nullptr, b.tex.put()));
        D3D11_SHADER_RESOURCE_VIEW_DESC v{DXGI_FORMAT_B8G8R8A8_UNORM_SRGB, D3D11_SRV_DIMENSION_TEXTURE2D};
        v.Texture2D.MipLevels = (UINT)-1;
        winrt::check_hresult(dev->CreateShaderResourceView(b.tex.get(), &v, b.view.put()));
        D3D11_RENDER_TARGET_VIEW_DESC r{DXGI_FORMAT_B8G8R8A8_UNORM_SRGB, D3D11_RTV_DIMENSION_TEXTURE2D};
        winrt::check_hresult(dev->CreateRenderTargetView(b.tex.get(), &r, b.to.put()));
    }
    // Is this picture any different from the last one? Windows says a window changed even when it did so far away.
    bool Differs(ID3D11Texture2D* from, Behind& b) {
        // `from` can be larger than what is behind: only as much of it counts.
        D3D11_TEXTURE2D_DESC d;
        from->GetDesc(&d);
        d.Width = b.w; d.Height = b.h;
        D3D11_BOX all{0, 0, 0, b.w, b.h, 1};
        bool first = !b.raw;
        if (first) {
            D3D11_TEXTURE2D_DESC t{d.Width, d.Height, 1, 1, d.Format, {1, 0}, D3D11_USAGE_DEFAULT, D3D11_BIND_SHADER_RESOURCE};
            winrt::check_hresult(dev->CreateTexture2D(&t, nullptr, b.raw.put()));
            winrt::check_hresult(dev->CreateShaderResourceView(b.raw.get(), nullptr, b.rawView.put()));
            t.Width = (d.Width + 1) / 2; t.Height = (d.Height + 1) / 2; t.Format = DXGI_FORMAT_R8_UNORM; t.BindFlags = D3D11_BIND_RENDER_TARGET;
            winrt::check_hresult(dev->CreateTexture2D(&t, nullptr, b.spot.put()));
            winrt::check_hresult(dev->CreateRenderTargetView(b.spot.get(), nullptr, b.spotTo.put()));
            if (!marks) { D3D11_QUERY_DESC q{D3D11_QUERY_OCCLUSION}; winrt::check_hresult(dev->CreateQuery(&q, marks.put())); }
            if (!done) done.attach(CreateEvent(nullptr, FALSE, FALSE, nullptr));
        } else {
            winrt::com_ptr<ID3D11ShaderResourceView> v;
            winrt::check_hresult(dev->CreateShaderResourceView(from, nullptr, v.put()));
            ID3D11ShaderResourceView* old = b.rawView.get();
            ctx->PSSetShaderResources(1, 1, &old);
            ctx->Begin(marks.get());
            Pass(b.spotTo.get(), (std::max)(1u, d.Width / 2), (std::max)(1u, d.Height / 2), v.get(), differs.get());
            ctx->End(marks.get());
            old = nullptr;
            ctx->PSSetShaderResources(1, 1, &old);
            // Asleep until the graphics card has counted; if it does not answer, the picture counts as new.
            if (auto c = ctx.try_as<ID3D11DeviceContext3>()) { c->Flush1(D3D11_CONTEXT_TYPE_ALL, done.get()); WaitForSingleObject(done.get(), 30); }
            UINT64 n = 1;
            if (ctx->GetData(marks.get(), &n, sizeof(n), 0) == S_OK && !n) return false;
        }
        ctx->CopySubresourceRegion(b.raw.get(), 0, 0, 0, 0, from, 0, &all);
        return true;
    }
    // Is anything written in this part of the last picture as it came? 1 yes, 0 no, -1 the graphics card has not said yet.
    // Only for pictures that are compared (see above).
    int Inked(Behind& b, RECT const& r) {
        if (!b.raw || !marks) return 1;
        RECT half{r.left / 2, r.top / 2, r.right / 2, r.bottom / 2};
        ctx->Begin(marks.get());
        Pass(b.spotTo.get(), 0, 0, b.rawView.get(), inked.get(), &half);
        ctx->End(marks.get());
        if (auto c = ctx.try_as<ID3D11DeviceContext3>()) { c->Flush1(D3D11_CONTEXT_TYPE_ALL, done.get()); WaitForSingleObject(done.get(), 30); }
        UINT64 n = 0;
        // `done` may still have been the answer to an earlier question that took too long.
        for (int i = 0; ctx->GetData(marks.get(), &n, sizeof(n), 0) != S_OK; i++) { if (i == 20) return -1; Sleep(1); }
        return n > 6;
    }
    // Takes in a new picture of what is behind.
    void Take(ID3D11Texture2D* from, Behind& b) {
        winrt::com_ptr<ID3D11ShaderResourceView> v;
        winrt::check_hresult(dev->CreateShaderResourceView(from, nullptr, v.put()));
        Pass(b.to.get(), b.w, b.h, v.get(), fine.get());
        ctx->GenerateMips(b.view.get());
    }
    void Draw(ID3D11RenderTargetView* to, UINT w, UINT h, ID3D11ShaderResourceView* back, GlassConstants const& c) {
        D3D11_MAPPED_SUBRESOURCE m;
        winrt::check_hresult(ctx->Map(cb.get(), 0, D3D11_MAP_WRITE_DISCARD, 0, &m));
        memcpy(m.pData, &c, sizeof(c));
        ctx->Unmap(cb.get(), 0);
        float none[4]{};
        ID3D11Buffer* b = cb.get();
        ID3D11SamplerState* s = smp.get();
        ctx->ClearRenderTargetView(to, none);
        ctx->PSSetConstantBuffers(0, 1, &b);
        ctx->PSSetSamplers(0, 1, &s);
        Pass(to, w, h, back, ps.get());
    }
    void Pass(ID3D11RenderTargetView* to, UINT w, UINT h, ID3D11ShaderResourceView* back, ID3D11PixelShader* with, RECT const* only = nullptr) {
        D3D11_VIEWPORT v{0, 0, (float)w, (float)h, 0, 1};
        if (only) v = {(float)only->left, (float)only->top, (float)(only->right - only->left), (float)(only->bottom - only->top), 0, 1};
        ctx->OMSetRenderTargets(1, &to, nullptr);
        ctx->OMSetBlendState(nullptr, nullptr, 0xFFFFFFFF);
        ctx->RSSetState(nullptr);
        ctx->RSSetViewports(1, &v);
        ctx->IASetInputLayout(nullptr);
        ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
        ctx->VSSetShader(vs.get(), nullptr, 0);
        ctx->PSSetShader(with, nullptr, 0);
        ctx->PSSetShaderResources(0, 1, &back);
        ctx->Draw(3, 0);
        back = nullptr;
        ctx->PSSetShaderResources(0, 1, &back);
        to = nullptr;
        ctx->OMSetRenderTargets(1, &to, nullptr);
    }
};
}  // namespace loupe
