//! Skydive-style transparent click-through screen overlay (`draw`).
//!
//! [`OverlayScene`] is OS-neutral and unit-tested on every platform. On
//! Windows, [`WinOverlay`] renders the scene through Direct2D + DirectWrite
//! into a 32-bit premultiplied BGRA DIB presented with `UpdateLayeredWindow`
//! on a borderless click-through window marked `WDA_EXCLUDEFROMCAPTURE`.

use std::time::{Duration, Instant};

use freefall_client_core::draw::{DEFAULT_LIFE_SECS, DrawCommand, DrawShape, MAX_KEPT, MAX_ON_SCREEN, rects_overlap};

/// One active drawing item mapped into screen-space coordinates.
#[derive(Debug, Clone)]
pub struct SceneItem {
    pub cmd: DrawCommand,
    pub region: [f64; 4],
    pub frame: [u32; 2],
    pub expires_at: Option<Instant>,
}

/// Manages active overlay drawings, `@id` replacement, TTL expiry, and limits.
#[derive(Default)]
pub struct OverlayScene {
    pub items: Vec<SceneItem>,
}

impl OverlayScene {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn prune_expired(&mut self, now: Instant) -> bool {
        let before = self.items.len();
        self.items.retain(|it| it.expires_at.is_none_or(|t| now < t));
        self.items.len() != before
    }

    pub fn clear(&mut self) {
        self.items.clear();
    }

    pub fn has_drawings(&mut self, now: Instant) -> bool {
        self.prune_expired(now);
        !self.items.is_empty()
    }

    pub fn apply(&mut self, cmd: &DrawCommand, region: [f64; 4], frame: [u32; 2], now: Instant) -> Result<(), String> {
        self.prune_expired(now);

        match cmd.shape {
            DrawShape::Clear => {
                self.clear();
                return Ok(());
            }
            DrawShape::Erase => {
                if let Some(id) = cmd.id.as_deref() {
                    self.items.retain(|it| it.cmd.id.as_deref() != Some(id));
                } else if let Some(rect) = cmd.bounds() {
                    self.items
                        .retain(|it| it.cmd.bounds().is_none_or(|b| !rects_overlap(b, rect)));
                }
                return Ok(());
            }
            _ => {}
        }

        // Replace any existing drawing sharing the same `@id`.
        if let Some(id) = cmd.id.as_deref() {
            self.items.retain(|it| it.cmd.id.as_deref() != Some(id));
        }

        if cmd.keep && self.items.iter().filter(|it| it.cmd.keep).count() >= MAX_KEPT {
            return Err("draw_limit".into());
        }

        // Evict the oldest non-kept drawing when reaching MAX_ON_SCREEN.
        while self.items.len() >= MAX_ON_SCREEN {
            if let Some(pos) = self.items.iter().position(|it| !it.cmd.keep) {
                self.items.remove(pos);
            } else {
                return Err("draw_limit".into());
            }
        }

        let expires_at = if cmd.keep {
            None
        } else {
            let secs = cmd
                .ttl_ms
                .map(|ms| (ms as f64) / 1_000.0)
                .unwrap_or(DEFAULT_LIFE_SECS)
                .clamp(0.5, 60.0);
            Some(now + Duration::from_secs_f64(secs))
        };

        self.items.push(SceneItem {
            cmd: cmd.clone(),
            region,
            frame,
            expires_at,
        });
        Ok(())
    }
}

#[cfg(windows)]
mod win_d2d {
    use std::ffi::c_void;
    use std::sync::{Arc, Mutex};
    use std::thread::JoinHandle;
    use std::time::Instant;

    use freefall_client_core::backend::Overlay;
    use freefall_client_core::draw::{DrawCommand, DrawShape};
    use windows::Win32::Foundation::{COLORREF, HINSTANCE, HWND, LPARAM, LRESULT, POINT, RECT, SIZE, WPARAM};
    use windows::Win32::Graphics::Direct2D::Common::{
        D2D_POINT_2F, D2D_RECT_F, D2D1_ALPHA_MODE_PREMULTIPLIED, D2D1_COLOR_F, D2D1_PIXEL_FORMAT,
    };
    use windows::Win32::Graphics::Direct2D::{
        D2D1_ELLIPSE, D2D1_FACTORY_TYPE_SINGLE_THREADED, D2D1_RENDER_TARGET_PROPERTIES,
        D2D1_RENDER_TARGET_TYPE_DEFAULT, D2D1_ROUNDED_RECT, D2D1CreateFactory, ID2D1DCRenderTarget, ID2D1Factory,
    };
    use windows::Win32::Graphics::DirectWrite::{
        DWRITE_FACTORY_TYPE_SHARED, DWRITE_FONT_STRETCH_NORMAL, DWRITE_FONT_STYLE_NORMAL, DWRITE_FONT_WEIGHT_SEMIBOLD,
        DWriteCreateFactory, IDWriteFactory, IDWriteTextFormat,
    };
    use windows::Win32::Graphics::Dxgi::Common::DXGI_FORMAT_B8G8R8A8_UNORM;
    use windows::Win32::Graphics::Gdi::{
        AC_SRC_ALPHA, AC_SRC_OVER, BI_RGB, BITMAPINFO, BITMAPINFOHEADER, BLENDFUNCTION, CreateCompatibleDC,
        CreateDIBSection, DIB_RGB_COLORS, DeleteDC, DeleteObject, HBITMAP, HDC, SelectObject,
    };
    use windows::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetMessageW, GetSystemMetrics, MSG,
        PostMessageW, PostQuitMessage, RegisterClassW, SM_CXSCREEN, SM_CYSCREEN, SW_SHOWNOACTIVATE,
        SetWindowDisplayAffinity, ShowWindow, TranslateMessage, ULW_ALPHA, UpdateLayeredWindow, WDA_EXCLUDEFROMCAPTURE,
        WM_APP, WM_DESTROY, WNDCLASSW, WS_EX_LAYERED, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TOPMOST,
        WS_EX_TRANSPARENT, WS_POPUP,
    };
    use windows::core::{PCWSTR, w};

    use super::{OverlayScene, SceneItem};

    const WM_BLOW_REDRAW: u32 = WM_APP + 1;
    const WM_BLOW_QUIT: u32 = WM_APP + 2;

    struct SharedOverlay {
        scene: Mutex<OverlayScene>,
        hwnd: Mutex<isize>,
    }

    /// Win32 borderless click-through Direct2D overlay spanning the primary
    /// monitor with `WDA_EXCLUDEFROMCAPTURE` enabled.
    pub struct WinOverlay {
        shared: Arc<SharedOverlay>,
        thread: Option<JoinHandle<()>>,
    }

    impl WinOverlay {
        pub fn new() -> Result<Self, String> {
            let shared = Arc::new(SharedOverlay {
                scene: Mutex::new(OverlayScene::new()),
                hwnd: Mutex::new(0),
            });
            let bg = Arc::clone(&shared);
            let thread = std::thread::Builder::new()
                .name("blow-overlay".into())
                .spawn(move || {
                    let _ = run_overlay_window(bg);
                })
                .map_err(|e| format!("spawn overlay thread: {e}"))?;
            Ok(Self {
                shared,
                thread: Some(thread),
            })
        }

        fn signal(&self, msg: u32) {
            let raw = *self.shared.hwnd.lock().unwrap_or_else(|e| e.into_inner());
            if raw != 0 {
                // SAFETY: `raw` is our overlay HWND, valid until WM_BLOW_QUIT destroys it.
                unsafe {
                    let _ = PostMessageW(Some(HWND(raw as *mut c_void)), msg, WPARAM(0), LPARAM(0));
                }
            }
        }
    }

    impl Overlay for WinOverlay {
        fn apply(&mut self, cmd: &DrawCommand, region: [f64; 4], frame: [u32; 2]) -> Result<(), String> {
            {
                let mut scene = self.shared.scene.lock().unwrap_or_else(|e| e.into_inner());
                scene.apply(cmd, region, frame, Instant::now())?;
            }
            self.signal(WM_BLOW_REDRAW);
            Ok(())
        }

        fn clear(&mut self) {
            {
                let mut scene = self.shared.scene.lock().unwrap_or_else(|e| e.into_inner());
                scene.clear();
            }
            self.signal(WM_BLOW_REDRAW);
        }

        fn has_drawings(&self) -> bool {
            let mut scene = self.shared.scene.lock().unwrap_or_else(|e| e.into_inner());
            scene.has_drawings(Instant::now())
        }

        fn visible_in_capture(&self) -> bool {
            // WDA_EXCLUDEFROMCAPTURE hides Blow's own drawings from WGC.
            false
        }
    }

    impl Drop for WinOverlay {
        fn drop(&mut self) {
            self.clear();
            self.signal(WM_BLOW_QUIT);
            if let Some(handle) = self.thread.take() {
                let _ = handle.join();
            }
        }
    }

    unsafe extern "system" fn wnd_proc(hwnd: HWND, msg: u32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
        if msg == WM_DESTROY {
            unsafe { PostQuitMessage(0) };
            return LRESULT(0);
        }
        unsafe { DefWindowProcW(hwnd, msg, wparam, lparam) }
    }

    struct Surface {
        dc: HDC,
        bmp: HBITMAP,
        old_obj: windows::Win32::Graphics::Gdi::HGDIOBJ,
        width: i32,
        height: i32,
        target: ID2D1DCRenderTarget,
        text_fmt: IDWriteTextFormat,
    }

    impl Surface {
        fn new(width: i32, height: i32) -> Result<Self, String> {
            unsafe {
                let factory: ID2D1Factory = D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED, None)
                    .map_err(|e| format!("D2D1CreateFactory: {e}"))?;
                let dwrite: IDWriteFactory =
                    DWriteCreateFactory(DWRITE_FACTORY_TYPE_SHARED).map_err(|e| format!("DWriteCreateFactory: {e}"))?;
                let text_fmt = dwrite
                    .CreateTextFormat(
                        w!("Segoe UI"),
                        None,
                        DWRITE_FONT_WEIGHT_SEMIBOLD,
                        DWRITE_FONT_STYLE_NORMAL,
                        DWRITE_FONT_STRETCH_NORMAL,
                        15.0,
                        w!("en-US"),
                    )
                    .map_err(|e| format!("CreateTextFormat: {e}"))?;

                let props = D2D1_RENDER_TARGET_PROPERTIES {
                    r#type: D2D1_RENDER_TARGET_TYPE_DEFAULT,
                    pixelFormat: D2D1_PIXEL_FORMAT {
                        format: DXGI_FORMAT_B8G8R8A8_UNORM,
                        alphaMode: D2D1_ALPHA_MODE_PREMULTIPLIED,
                    },
                    ..Default::default()
                };
                let target = factory
                    .CreateDCRenderTarget(&props)
                    .map_err(|e| format!("CreateDCRenderTarget: {e}"))?;

                let dc = CreateCompatibleDC(None);
                let bmi = BITMAPINFO {
                    bmiHeader: BITMAPINFOHEADER {
                        biSize: size_of::<BITMAPINFOHEADER>() as u32,
                        biWidth: width,
                        biHeight: -height, // top-down DIB
                        biPlanes: 1,
                        biBitCount: 32,
                        biCompression: BI_RGB.0,
                        ..Default::default()
                    },
                    ..Default::default()
                };
                let mut bits: *mut c_void = std::ptr::null_mut();
                let bmp =
                    CreateDIBSection(Some(dc), &bmi, DIB_RGB_COLORS, &mut bits, None, 0).map_err(|e| format!("{e}"))?;
                let old_obj = SelectObject(dc, bmp.into());
                Ok(Self {
                    dc,
                    bmp,
                    old_obj,
                    width,
                    height,
                    target,
                    text_fmt,
                })
            }
        }

        fn render(&self, hwnd: HWND, items: &[SceneItem]) {
            let rect = RECT {
                left: 0,
                top: 0,
                right: self.width,
                bottom: self.height,
            };
            unsafe {
                if self.target.BindDC(self.dc, &rect).is_err() {
                    return;
                }
                self.target.BeginDraw();
                self.target.Clear(Some(&D2D1_COLOR_F {
                    r: 0.0,
                    g: 0.0,
                    b: 0.0,
                    a: 0.0,
                }));
                for item in items {
                    self.draw_item(item);
                }
                let _ = self.target.EndDraw(None, None);

                let pt_dst = POINT { x: 0, y: 0 };
                let pt_src = POINT { x: 0, y: 0 };
                let size = SIZE {
                    cx: self.width,
                    cy: self.height,
                };
                let blend = BLENDFUNCTION {
                    BlendOp: AC_SRC_OVER as u8,
                    BlendFlags: 0,
                    SourceConstantAlpha: 255,
                    AlphaFormat: AC_SRC_ALPHA as u8,
                };
                let _ = UpdateLayeredWindow(
                    hwnd,
                    None,
                    Some(&pt_dst),
                    Some(&size),
                    Some(self.dc),
                    Some(&pt_src),
                    COLORREF(0),
                    Some(&blend),
                    ULW_ALPHA,
                );
            }
        }

        fn map_pt(item: &SceneItem, px: i64, py: i64) -> (f32, f32) {
            let fw = item.frame[0].max(1) as f64;
            let fh = item.frame[1].max(1) as f64;
            let sx = item.region[0] + (px as f64 / fw) * item.region[2];
            let sy = item.region[1] + (py as f64 / fh) * item.region[3];
            (sx as f32, sy as f32)
        }

        unsafe fn draw_item(&self, item: &SceneItem) {
            let rgba = item.cmd.rgba();
            let stroke_w = item.cmd.width.unwrap_or(3) as f32;
            let color = D2D1_COLOR_F {
                r: rgba[0],
                g: rgba[1],
                b: rgba[2],
                a: rgba[3],
            };
            let fill_color = D2D1_COLOR_F {
                r: rgba[0],
                g: rgba[1],
                b: rgba[2],
                a: (rgba[3] * 0.22).min(0.45),
            };
            let Ok(brush) = (unsafe { self.target.CreateSolidColorBrush(&color, None) }) else {
                return;
            };
            let Ok(fill) = (unsafe { self.target.CreateSolidColorBrush(&fill_color, None) }) else {
                return;
            };
            let nums = &item.cmd.nums;
            unsafe {
                match item.cmd.shape {
                    DrawShape::Box | DrawShape::Highlight if nums.len() == 4 => {
                        let (x1, y1) = Self::map_pt(item, nums[0], nums[1]);
                        let (x2, y2) = Self::map_pt(item, nums[0] + nums[2], nums[1] + nums[3]);
                        let rr = D2D1_ROUNDED_RECT {
                            rect: D2D_RECT_F {
                                left: x1,
                                top: y1,
                                right: x2,
                                bottom: y2,
                            },
                            radiusX: 8.0,
                            radiusY: 8.0,
                        };
                        self.target.FillRoundedRectangle(&rr, &fill);
                        self.target.DrawRoundedRectangle(&rr, &brush, stroke_w, None);
                        if let Some(lbl) = item.cmd.text.as_deref() {
                            self.draw_text(lbl, x1, (y1 - 24.0).max(4.0), (x2 - x1).max(160.0), 24.0, &brush);
                        }
                    }
                    DrawShape::Circle if nums.len() == 3 => {
                        let (cx, cy) = Self::map_pt(item, nums[0], nums[1]);
                        let (rx_pt, _) = Self::map_pt(item, nums[0] + nums[2], nums[1]);
                        let r = (rx_pt - cx).abs().max(8.0);
                        let el = D2D1_ELLIPSE {
                            point: D2D_POINT_2F { x: cx, y: cy },
                            radiusX: r,
                            radiusY: r,
                        };
                        self.target.FillEllipse(&el, &fill);
                        self.target.DrawEllipse(&el, &brush, stroke_w, None);
                    }
                    DrawShape::Ellipse if nums.len() == 4 => {
                        let (x1, y1) = Self::map_pt(item, nums[0], nums[1]);
                        let (x2, y2) = Self::map_pt(item, nums[0] + nums[2], nums[1] + nums[3]);
                        let el = D2D1_ELLIPSE {
                            point: D2D_POINT_2F {
                                x: (x1 + x2) * 0.5,
                                y: (y1 + y2) * 0.5,
                            },
                            radiusX: ((x2 - x1) * 0.5).abs().max(4.0),
                            radiusY: ((y2 - y1) * 0.5).abs().max(4.0),
                        };
                        self.target.FillEllipse(&el, &fill);
                        self.target.DrawEllipse(&el, &brush, stroke_w, None);
                    }
                    DrawShape::Line | DrawShape::Arrow if nums.len() == 4 => {
                        let (x1, y1) = Self::map_pt(item, nums[0], nums[1]);
                        let (x2, y2) = Self::map_pt(item, nums[2], nums[3]);
                        self.target.DrawLine(
                            D2D_POINT_2F { x: x1, y: y1 },
                            D2D_POINT_2F { x: x2, y: y2 },
                            &brush,
                            stroke_w,
                            None,
                        );
                        if item.cmd.shape == DrawShape::Arrow {
                            let angle = (y2 - y1).atan2(x2 - x1);
                            let head = 14.0f32;
                            for delta in [-0.45f32, 0.45f32] {
                                let ax = x2 - head * (angle + delta).cos();
                                let ay = y2 - head * (angle + delta).sin();
                                self.target.DrawLine(
                                    D2D_POINT_2F { x: x2, y: y2 },
                                    D2D_POINT_2F { x: ax, y: ay },
                                    &brush,
                                    stroke_w,
                                    None,
                                );
                            }
                        }
                    }
                    DrawShape::Step if nums.len() == 2 => {
                        let (cx, cy) = Self::map_pt(item, nums[0], nums[1]);
                        let el = D2D1_ELLIPSE {
                            point: D2D_POINT_2F { x: cx, y: cy },
                            radiusX: 14.0,
                            radiusY: 14.0,
                        };
                        self.target.FillEllipse(&el, &brush);
                        if let Some(k) = item.cmd.step {
                            let s = k.to_string();
                            if let Ok(white) = self.target.CreateSolidColorBrush(
                                &D2D1_COLOR_F {
                                    r: 1.0,
                                    g: 1.0,
                                    b: 1.0,
                                    a: 1.0,
                                },
                                None,
                            ) {
                                self.draw_text(&s, cx - 8.0, cy - 10.0, 24.0, 24.0, &white);
                            }
                        }
                    }
                    DrawShape::Label | DrawShape::Text | DrawShape::Card | DrawShape::Answer => {
                        let (x, y) = if nums.len() == 2 {
                            Self::map_pt(item, nums[0], nums[1])
                        } else {
                            (self.width as f32 * 0.5 - 180.0, 64.0)
                        };
                        if let Some(text) = item.cmd.text.as_deref() {
                            let card_w = if matches!(item.cmd.shape, DrawShape::Answer) {
                                380.0
                            } else if matches!(item.cmd.shape, DrawShape::Card) {
                                300.0
                            } else {
                                220.0
                            };
                            let card_h = if matches!(item.cmd.shape, DrawShape::Answer) {
                                140.0
                            } else if matches!(item.cmd.shape, DrawShape::Card) {
                                88.0
                            } else {
                                34.0
                            };
                            let bg = D2D1_COLOR_F {
                                r: 0.05,
                                g: 0.1,
                                b: 0.2,
                                a: 0.86,
                            };
                            if let Ok(bg_brush) = self.target.CreateSolidColorBrush(&bg, None) {
                                let rr = D2D1_ROUNDED_RECT {
                                    rect: D2D_RECT_F {
                                        left: x,
                                        top: y,
                                        right: x + card_w,
                                        bottom: y + card_h,
                                    },
                                    radiusX: 10.0,
                                    radiusY: 10.0,
                                };
                                self.target.FillRoundedRectangle(&rr, &bg_brush);
                                self.target.DrawRoundedRectangle(&rr, &brush, 1.5, None);
                            }
                            if let Ok(white) = self.target.CreateSolidColorBrush(
                                &D2D1_COLOR_F {
                                    r: 0.96,
                                    g: 0.98,
                                    b: 1.0,
                                    a: 1.0,
                                },
                                None,
                            ) {
                                self.draw_text(text, x + 10.0, y + 6.0, card_w - 20.0, card_h - 12.0, &white);
                            }
                        }
                    }
                    DrawShape::Stroke if nums.len() >= 4 => {
                        for pair in nums.windows(4).step_by(2) {
                            let (x1, y1) = Self::map_pt(item, pair[0], pair[1]);
                            let (x2, y2) = Self::map_pt(item, pair[2], pair[3]);
                            self.target.DrawLine(
                                D2D_POINT_2F { x: x1, y: y1 },
                                D2D_POINT_2F { x: x2, y: y2 },
                                &brush,
                                stroke_w,
                                None,
                            );
                        }
                    }
                    DrawShape::Pen | DrawShape::Marker if nums.len() >= 4 => {
                        let (mut cx, mut cy) = (nums[0], nums[1]);
                        let w = if item.cmd.shape == DrawShape::Marker {
                            stroke_w.max(12.0)
                        } else {
                            stroke_w
                        };
                        for d in nums[2..].chunks_exact(2) {
                            let (nx, ny) = (cx + d[0], cy + d[1]);
                            let (x1, y1) = Self::map_pt(item, cx, cy);
                            let (x2, y2) = Self::map_pt(item, nx, ny);
                            self.target.DrawLine(
                                D2D_POINT_2F { x: x1, y: y1 },
                                D2D_POINT_2F { x: x2, y: y2 },
                                if item.cmd.shape == DrawShape::Marker {
                                    &fill
                                } else {
                                    &brush
                                },
                                w,
                                None,
                            );
                            cx = nx;
                            cy = ny;
                        }
                    }
                    _ => {}
                }
            }
        }

        unsafe fn draw_text(
            &self,
            text: &str,
            x: f32,
            y: f32,
            w: f32,
            h: f32,
            brush: &windows::Win32::Graphics::Direct2D::ID2D1SolidColorBrush,
        ) {
            let wide: Vec<u16> = text.encode_utf16().collect();
            let rect = D2D_RECT_F {
                left: x,
                top: y,
                right: x + w,
                bottom: y + h,
            };
            unsafe {
                self.target.DrawText(
                    &wide,
                    &self.text_fmt,
                    &rect,
                    brush,
                    windows::Win32::Graphics::Direct2D::D2D1_DRAW_TEXT_OPTIONS_CLIP,
                    windows::Win32::Graphics::DirectWrite::DWRITE_MEASURING_MODE_NATURAL,
                );
            }
        }
    }

    impl Drop for Surface {
        fn drop(&mut self) {
            unsafe {
                SelectObject(self.dc, self.old_obj);
                let _ = DeleteObject(self.bmp.into());
                let _ = DeleteDC(self.dc);
            }
        }
    }

    fn run_overlay_window(shared: Arc<SharedOverlay>) -> Result<(), String> {
        unsafe {
            let hinst: HINSTANCE = GetModuleHandleW(None).map_err(|e| format!("{e}"))?.into();
            let class_name = w!("BlowScreenOverlay");
            let wc = WNDCLASSW {
                lpfnWndProc: Some(wnd_proc),
                hInstance: hinst,
                lpszClassName: PCWSTR(class_name.as_ptr()),
                ..Default::default()
            };
            let _ = RegisterClassW(&wc);

            let width = GetSystemMetrics(SM_CXSCREEN).max(1);
            let height = GetSystemMetrics(SM_CYSCREEN).max(1);
            let ex_style = WS_EX_TOPMOST | WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW;
            let hwnd = CreateWindowExW(
                ex_style,
                class_name,
                w!("Blow Overlay"),
                WS_POPUP,
                0,
                0,
                width,
                height,
                None,
                None,
                Some(hinst),
                None,
            )
            .map_err(|e| format!("CreateWindowExW: {e}"))?;

            // Never capture Blow's own drawings in WGC screenshots.
            let _ = SetWindowDisplayAffinity(hwnd, WDA_EXCLUDEFROMCAPTURE);
            let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);
            *shared.hwnd.lock().unwrap_or_else(|e| e.into_inner()) = hwnd.0 as isize;

            let surface = Surface::new(width, height)?;
            let mut msg = MSG::default();
            while GetMessageW(&mut msg, None, 0, 0).as_bool() {
                if msg.message == WM_BLOW_REDRAW {
                    let snapshot: Vec<SceneItem> = {
                        let mut scene = shared.scene.lock().unwrap_or_else(|e| e.into_inner());
                        scene.prune_expired(Instant::now());
                        scene.items.clone()
                    };
                    surface.render(hwnd, &snapshot);
                    continue;
                }
                if msg.message == WM_BLOW_QUIT {
                    let _ = DestroyWindow(hwnd);
                    break;
                }
                let _ = TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
            *shared.hwnd.lock().unwrap_or_else(|e| e.into_inner()) = 0;
            Ok(())
        }
    }
}

#[cfg(windows)]
pub use win_d2d::WinOverlay;

#[cfg(test)]
mod tests {
    use super::*;
    use freefall_client_core::draw::parse_draw;

    #[test]
    fn scene_replaces_ids_evicts_oldest_and_enforces_kept_limit() {
        let mut scene = OverlayScene::new();
        let now = Instant::now();
        let reg = [0.0, 0.0, 1920.0, 1080.0];
        let fr = [1920, 1080];

        let c1 = parse_draw("box 10 10 50 50 @a").unwrap();
        let c2 = parse_draw("box 20 20 60 60 @a").unwrap();
        scene.apply(&c1, reg, fr, now).unwrap();
        scene.apply(&c2, reg, fr, now).unwrap();
        assert_eq!(scene.items.len(), 1);
        assert_eq!(scene.items[0].cmd.nums, vec![20, 20, 60, 60]);

        for i in 0..MAX_KEPT {
            let k = parse_draw(&format!("box {i} 0 10 10 @k{i} keep")).unwrap();
            scene.apply(&k, reg, fr, now).unwrap();
        }
        let extra_kept = parse_draw("box 0 0 10 10 @over keep").unwrap();
        assert_eq!(scene.apply(&extra_kept, reg, fr, now).unwrap_err(), "draw_limit");

        // Erase by @id and clear.
        scene.apply(&parse_draw("erase @a").unwrap(), reg, fr, now).unwrap();
        assert!(!scene.items.iter().any(|it| it.cmd.id.as_deref() == Some("a")));
        scene.apply(&parse_draw("clear").unwrap(), reg, fr, now).unwrap();
        assert!(!scene.has_drawings(now));
    }

    #[test]
    fn scene_expires_non_kept_drawings_after_ttl() {
        let mut scene = OverlayScene::new();
        let t0 = Instant::now();
        let mut cmd = parse_draw("circle 50 50 20").unwrap();
        cmd.ttl_ms = Some(1000);
        scene.apply(&cmd, [0.0, 0.0, 100.0, 100.0], [100, 100], t0).unwrap();
        assert!(scene.has_drawings(t0 + Duration::from_millis(500)));
        assert!(!scene.has_drawings(t0 + Duration::from_millis(1200)));
    }
}
