//! Screen drawing command parser and limits (`x-draw` in
//! `protocol/freefall-protocol.v1.json`, mirror of
//! `app/Sources/FreefallCore/Draw.swift`).
//!
//! Draw lines never post input events. Overlay-capable clients advertise
//! `"draw"` (and `"draw.visible"` when their drawings remain visible to
//! capture), check password bounding rects (`draw_secure_field`), and clear
//! drawings on single `Esc` (`draw.event` with `kind: "cleared"`).

use freefall_protocol::{InkDraw, InkShape};

pub const MAX_LABEL: usize = 120;
pub const MAX_TEXT: usize = 120;
pub const MAX_CARD: usize = 600;
pub const MAX_ANSWER: usize = 4_000;
pub const MAX_STROKE_POINTS: usize = 48;
pub const MAX_INK_MOVES: usize = 64;
pub const MAX_STEP: u32 = 99;
pub const MAX_WIDTH: u32 = 24;
pub const MIN_SPEED: u32 = 50;
pub const MAX_SPEED: u32 = 4_000;
pub const MAX_ON_SCREEN: usize = 24;
pub const MAX_KEPT: usize = 8;
pub const DEFAULT_LIFE_SECS: f64 = 6.0;

pub const NAMED_COLORS: &[(&str, [f32; 4])] = &[
    ("red", [0.95, 0.25, 0.28, 1.0]),
    ("orange", [0.98, 0.56, 0.16, 1.0]),
    ("yellow", [0.98, 0.82, 0.18, 1.0]),
    ("green", [0.16, 0.78, 0.42, 1.0]),
    ("mint", [0.15, 0.85, 0.68, 1.0]),
    ("teal", [0.09, 0.68, 0.74, 1.0]),
    ("cyan", [0.09, 0.85, 0.96, 1.0]),
    ("blue", [0.16, 0.48, 1.0, 1.0]),
    ("indigo", [0.36, 0.36, 0.96, 1.0]),
    ("purple", [0.53, 0.38, 1.0, 1.0]),
    ("pink", [0.96, 0.34, 0.66, 1.0]),
    ("brown", [0.62, 0.42, 0.26, 1.0]),
    ("gray", [0.55, 0.58, 0.65, 1.0]),
    ("white", [1.0, 1.0, 1.0, 1.0]),
    ("black", [0.06, 0.08, 0.12, 1.0]),
];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DrawShape {
    Box,
    Highlight,
    Circle,
    Ellipse,
    Line,
    Arrow,
    Stroke,
    Step,
    Label,
    Card,
    Text,
    Pen,
    Marker,
    Erase,
    Clear,
    Answer,
}

impl DrawShape {
    pub fn from_verb(verb: &str) -> Option<Self> {
        Some(match verb {
            "box" | "rect" | "rectangle" => Self::Box,
            "highlight" => Self::Highlight,
            "circle" => Self::Circle,
            "ellipse" | "oval" => Self::Ellipse,
            "line" => Self::Line,
            "arrow" => Self::Arrow,
            "stroke" | "polyline" => Self::Stroke,
            "step" | "badge" => Self::Step,
            "label" => Self::Label,
            "card" | "callout" => Self::Card,
            "text" => Self::Text,
            "pen" => Self::Pen,
            "marker" | "highlighter" => Self::Marker,
            "erase" | "eraser" => Self::Erase,
            "clear" => Self::Clear,
            "answer" => Self::Answer,
            _ => return None,
        })
    }

    pub fn takes_element(self) -> bool {
        matches!(
            self,
            Self::Box
                | Self::Highlight
                | Self::Circle
                | Self::Ellipse
                | Self::Arrow
                | Self::Step
                | Self::Label
                | Self::Card
                | Self::Answer
        )
    }

    pub fn takes_label(self) -> bool {
        matches!(
            self,
            Self::Box | Self::Highlight | Self::Circle | Self::Ellipse | Self::Arrow | Self::Step
        )
    }

    pub fn needs_text(self) -> bool {
        matches!(self, Self::Label | Self::Card | Self::Text | Self::Answer)
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct DrawCommand {
    pub shape: DrawShape,
    /// Frame pixels as parsed:
    /// - box/highlight/ellipse/erase: `[x, y, w, h]`
    /// - circle: `[x, y, r]`
    /// - line/arrow: `[x1, y1, x2, y2]`
    /// - stroke: `[x1, y1, x2, y2, ...]`
    /// - pen/marker: `[x, y, dx1, dy1, ...]`
    /// - step/label/card/text/answer: `[x, y]`
    pub nums: Vec<i64>,
    pub element: Option<u32>,
    pub step: Option<u32>,
    pub text: Option<String>,
    pub id: Option<String>,
    pub color: Option<String>,
    pub keep: bool,
    pub width: Option<u32>,
    pub speed: Option<u32>,
    pub straight: bool,
    pub ttl_ms: Option<u64>,
}

impl DrawCommand {
    /// Parses a named color or `#RRGGBB[AA]` into normalized `[r, g, b, a]`.
    pub fn rgba(&self) -> [f32; 4] {
        self.color
            .as_deref()
            .and_then(parse_color)
            .unwrap_or([0.09, 0.85, 0.96, 1.0]) // default BLOW cyan
    }

    /// Bounding rect in frame pixels (`[x, y, w, h]`), when defined by `nums`.
    pub fn bounds(&self) -> Option<[i64; 4]> {
        match self.shape {
            DrawShape::Box | DrawShape::Highlight | DrawShape::Ellipse | DrawShape::Erase if self.nums.len() == 4 => {
                Some([self.nums[0], self.nums[1], self.nums[2], self.nums[3]])
            }
            DrawShape::Circle if self.nums.len() == 3 => {
                let (cx, cy, r) = (self.nums[0], self.nums[1], self.nums[2].abs());
                Some([cx - r, cy - r, r * 2, r * 2])
            }
            DrawShape::Line | DrawShape::Arrow if self.nums.len() == 4 => {
                let min_x = self.nums[0].min(self.nums[2]);
                let min_y = self.nums[1].min(self.nums[3]);
                let max_x = self.nums[0].max(self.nums[2]);
                let max_y = self.nums[1].max(self.nums[3]);
                Some([min_x, min_y, (max_x - min_x).max(1), (max_y - min_y).max(1)])
            }
            DrawShape::Stroke if self.nums.len() >= 4 => {
                let (mut min_x, mut min_y, mut max_x, mut max_y) =
                    (self.nums[0], self.nums[1], self.nums[0], self.nums[1]);
                for pair in self.nums.chunks_exact(2) {
                    min_x = min_x.min(pair[0]);
                    min_y = min_y.min(pair[1]);
                    max_x = max_x.max(pair[0]);
                    max_y = max_y.max(pair[1]);
                }
                Some([min_x, min_y, (max_x - min_x).max(1), (max_y - min_y).max(1)])
            }
            DrawShape::Pen | DrawShape::Marker if self.nums.len() >= 4 => {
                let (mut cx, mut cy) = (self.nums[0], self.nums[1]);
                let (mut min_x, mut min_y, mut max_x, mut max_y) = (cx, cy, cx, cy);
                for delta in self.nums[2..].chunks_exact(2) {
                    cx += delta[0];
                    cy += delta[1];
                    min_x = min_x.min(cx);
                    min_y = min_y.min(cy);
                    max_x = max_x.max(cx);
                    max_y = max_y.max(cy);
                }
                Some([min_x, min_y, (max_x - min_x).max(1), (max_y - min_y).max(1)])
            }
            DrawShape::Step if self.nums.len() == 2 => Some([self.nums[0] - 14, self.nums[1] - 14, 28, 28]),
            DrawShape::Label | DrawShape::Text if self.nums.len() == 2 => Some([self.nums[0], self.nums[1], 160, 28]),
            DrawShape::Card if self.nums.len() == 2 => Some([self.nums[0], self.nums[1], 280, 96]),
            DrawShape::Answer if self.nums.len() == 2 => Some([self.nums[0], self.nums[1], 360, 140]),
            _ => None,
        }
    }

    /// Converts a legacy `ink.draw` brain event into a [`DrawCommand`].
    pub fn from_ink(ink: &InkDraw) -> Option<Self> {
        let shape = match ink.shape {
            InkShape::Circle => DrawShape::Circle,
            InkShape::Rect => DrawShape::Box,
            InkShape::Arrow => DrawShape::Arrow,
            InkShape::Line => DrawShape::Line,
            InkShape::Text => DrawShape::Text,
            InkShape::Clear => DrawShape::Clear,
        };
        let get_i = |k: &str| ink.params.get(k).and_then(|v| v.as_f64()).map(|n| n.round() as i64);
        let nums = match shape {
            DrawShape::Clear => Vec::new(),
            DrawShape::Circle => vec![get_i("x")?, get_i("y")?, get_i("r").unwrap_or(24)],
            DrawShape::Box => vec![get_i("x")?, get_i("y")?, get_i("w")?, get_i("h")?],
            DrawShape::Arrow | DrawShape::Line => {
                vec![get_i("x1")?, get_i("y1")?, get_i("x2")?, get_i("y2")?]
            }
            DrawShape::Text => vec![get_i("x")?, get_i("y")?],
            _ => return None,
        };
        let text = ink.params.get("text").and_then(|v| v.as_str()).map(String::from);
        Some(DrawCommand {
            shape,
            nums,
            element: None,
            step: None,
            text,
            id: None,
            color: ink.color.clone(),
            keep: false,
            width: None,
            speed: None,
            straight: false,
            ttl_ms: ink.ttl_ms,
        })
    }
}

pub fn parse_color(raw: &str) -> Option<[f32; 4]> {
    let lower = raw.trim().to_ascii_lowercase();
    if let Some((_, rgba)) = NAMED_COLORS.iter().find(|(name, _)| *name == lower) {
        return Some(*rgba);
    }
    let hex = lower.strip_prefix('#')?;
    if !matches!(hex.len(), 6 | 8) || !hex.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    let r = u8::from_str_radix(&hex[0..2], 16).ok()? as f32 / 255.0;
    let g = u8::from_str_radix(&hex[2..4], 16).ok()? as f32 / 255.0;
    let b = u8::from_str_radix(&hex[4..6], 16).ok()? as f32 / 255.0;
    let a = if hex.len() == 8 {
        u8::from_str_radix(&hex[6..8], 16).ok()? as f32 / 255.0
    } else {
        1.0
    };
    Some([r, g, b, a])
}

pub fn rects_overlap(a: [i64; 4], b: [i64; 4]) -> bool {
    let (ax1, ay1, ax2, ay2) = (a[0], a[1], a[0] + a[2], a[1] + a[3]);
    let (bx1, by1, bx2, by2) = (b[0], b[1], b[0] + b[2], b[1] + b[3]);
    ax1 < bx2 && ax2 > bx1 && ay1 < by2 && ay2 > by1
}

pub fn overlaps_any_password_rect(rect: [i64; 4], password_rects: &[[i64; 4]]) -> bool {
    password_rects
        .iter()
        .any(|&pw| pw[2] > 0 && pw[3] > 0 && rects_overlap(rect, pw))
}

fn tokenize(rest: &str) -> Result<Vec<String>, String> {
    let mut out = Vec::new();
    let mut chars = rest.chars().peekable();
    while let Some(&c) = chars.peek() {
        if matches!(c, ' ' | '\t' | ',' | '\n' | '\r') {
            chars.next();
            continue;
        }
        if c == '"' || c == '\'' {
            let quote = chars.next().unwrap();
            let mut s = String::new();
            s.push(quote);
            let mut closed = false;
            while let Some(ch) = chars.next() {
                s.push(ch);
                if ch == '\\' {
                    if let Some(esc) = chars.next() {
                        s.push(esc);
                    }
                    continue;
                }
                if ch == quote {
                    closed = true;
                    break;
                }
            }
            if !closed {
                return Err("unterminated string".into());
            }
            out.push(s);
        } else {
            let mut tok = String::new();
            while let Some(&ch) = chars.peek() {
                if matches!(ch, ' ' | '\t' | ',' | '\n' | '\r' | '"' | '\'') {
                    break;
                }
                tok.push(chars.next().unwrap());
            }
            if !tok.is_empty() {
                out.push(tok);
            }
        }
    }
    Ok(out)
}

fn unquote_token(tok: &str) -> String {
    let quote = match tok.chars().next() {
        Some(q @ ('"' | '\'')) if tok.len() >= 2 && tok.ends_with(q) => q,
        _ => return tok.to_string(),
    };
    let mut out = String::new();
    let mut chars = tok[1..tok.len() - quote.len_utf8()].chars();
    while let Some(c) = chars.next() {
        if c != '\\' {
            out.push(c);
            continue;
        }
        match chars.next() {
            Some('n') => out.push('\n'),
            Some('t') => out.push('\t'),
            Some(c @ ('"' | '\'' | '\\')) => out.push(c),
            Some(c) => out.extend(['\\', c]),
            None => out.push('\\'),
        }
    }
    out
}

fn parse_int(tok: &str) -> Result<i64, String> {
    let unsigned = tok.strip_prefix('-').unwrap_or(tok);
    let (whole, part) = unsigned.split_once('.').unwrap_or((unsigned, "0"));
    if [whole, part]
        .iter()
        .any(|s| s.is_empty() || !s.bytes().all(|b| b.is_ascii_digit()))
    {
        return Err(format!("invalid number {tok:?}"));
    }
    let v = tok.parse::<f64>().map_err(|_| format!("invalid number {tok:?}"))?;
    if !(i32::MIN as f64..=i32::MAX as f64).contains(&v) {
        return Err("number out of range".into());
    }
    Ok(v.round_ties_even() as i64)
}

fn parse_element(tok: &str) -> Option<u32> {
    let rest = tok.strip_prefix('#')?;
    if rest.is_empty() || rest.len() > 6 || !rest.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let n = rest.parse::<u32>().ok()?;
    (1..=100_000).contains(&n).then_some(n)
}

fn valid_id(id: &str) -> bool {
    (1..=24).contains(&id.len()) && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}

fn parse_speed(raw: &str) -> Result<u32, String> {
    match raw.to_ascii_lowercase().as_str() {
        "slow" => Ok(300),
        "normal" => Ok(700),
        "fast" => Ok(1_600),
        other => {
            let n = other.parse::<u32>().map_err(|_| format!("invalid speed {raw:?}"))?;
            if (MIN_SPEED..=MAX_SPEED).contains(&n) {
                Ok(n)
            } else {
                Err(format!("speed must be {MIN_SPEED}..={MAX_SPEED}"))
            }
        }
    }
}

fn validate_text(raw: String, shape: DrawShape) -> Result<String, String> {
    let allow_nl = matches!(shape, DrawShape::Card | DrawShape::Answer);
    let limit = match shape {
        DrawShape::Answer => MAX_ANSWER,
        DrawShape::Card => MAX_CARD,
        DrawShape::Text => MAX_TEXT,
        _ => MAX_LABEL,
    };
    let s = if allow_nl {
        raw.trim().to_string()
    } else {
        raw.split_whitespace().collect::<Vec<_>>().join(" ")
    };
    if s.is_empty() {
        return Err(format!("empty text for {shape:?}"));
    }
    if s.chars().count() > limit {
        return Err(format!("text longer than {limit} chars"));
    }
    if s.chars()
        .any(|c| c.is_control() && !(allow_nl && matches!(c, '\n' | '\t')))
    {
        return Err("text contains control characters".into());
    }
    Ok(s)
}

/// Parses a single draw command (`box ...`, `circle ...`, `arrow ...`, `clear`, etc.).
pub fn parse_draw(verb: &str, rest: &str) -> Result<DrawCommand, String> {
    let shape = DrawShape::from_verb(verb).ok_or_else(|| format!("unknown draw verb {verb}"))?;
    let toks = tokenize(rest)?;

    let mut cmd = DrawCommand {
        shape,
        nums: Vec::new(),
        element: None,
        step: None,
        text: None,
        id: None,
        color: None,
        keep: false,
        width: None,
        speed: None,
        straight: false,
        ttl_ms: None,
    };

    if shape == DrawShape::Clear {
        if !toks.is_empty() {
            return Err("clear takes no arguments".into());
        }
        return Ok(cmd);
    }

    // Peel trailing options (@id, color=..., keep, width=..., speed=..., straight, bare color).
    let mut core = Vec::new();
    for tok in toks {
        if let Some(id) = tok.strip_prefix('@') {
            if !valid_id(id) {
                return Err(format!("invalid draw id @{id}"));
            }
            cmd.id = Some(id.to_string());
        } else if tok.eq_ignore_ascii_case("keep") {
            cmd.keep = true;
        } else if tok.eq_ignore_ascii_case("straight") {
            cmd.straight = true;
        } else if let Some(val) = tok.strip_prefix("color=") {
            if parse_color(val).is_none() {
                return Err(format!("invalid color {val:?}"));
            }
            cmd.color = Some(val.to_string());
        } else if let Some(val) = tok.strip_prefix("width=") {
            let w = val.parse::<u32>().map_err(|_| format!("invalid width {val:?}"))?;
            if !(1..=MAX_WIDTH).contains(&w) {
                return Err(format!("width must be 1..={MAX_WIDTH}"));
            }
            cmd.width = Some(w);
        } else if let Some(val) = tok.strip_prefix("speed=") {
            cmd.speed = Some(parse_speed(val)?);
        } else if tok.starts_with("icon=") {
            // Optional SF Symbol hint ignored gracefully on Windows.
        } else if !tok.starts_with(['"', '\'']) && parse_color(&tok).is_some() && !core.is_empty() {
            cmd.color = Some(tok.to_ascii_lowercase());
        } else {
            core.push(tok);
        }
    }

    let mut idx = 0usize;
    if shape == DrawShape::Step {
        let k_tok = core.get(idx).ok_or("step requires a step number")?;
        let k = parse_int(k_tok)?;
        if !(1..=MAX_STEP as i64).contains(&k) {
            return Err(format!("step must be 1..={MAX_STEP}"));
        }
        cmd.step = Some(k as u32);
        idx += 1;
    }

    if shape == DrawShape::Erase {
        if cmd.id.is_some() && core.is_empty() {
            return Ok(cmd);
        }
        if core.len() == 4 {
            for t in &core {
                cmd.nums.push(parse_int(t)?);
            }
            return Ok(cmd);
        }
        return Err("erase requires @id or X Y W H".into());
    }

    // Optional `#N` element reference.
    if shape.takes_element()
        && let Some(tok) = core.get(idx)
        && let Some(el) = parse_element(tok)
    {
        cmd.element = Some(el);
        idx += 1;
    } else if shape == DrawShape::Answer && core.get(idx).is_some_and(|t| t.starts_with(['"', '\''])) {
        // `answer "markdown"` with no coordinates.
    } else {
        let needed = match shape {
            DrawShape::Box | DrawShape::Highlight | DrawShape::Ellipse | DrawShape::Line | DrawShape::Arrow => 4,
            DrawShape::Circle => 3,
            DrawShape::Step | DrawShape::Label | DrawShape::Card | DrawShape::Text | DrawShape::Answer => 2,
            DrawShape::Stroke | DrawShape::Pen | DrawShape::Marker => 4,
            DrawShape::Erase | DrawShape::Clear => 0,
        };
        if matches!(shape, DrawShape::Stroke | DrawShape::Pen | DrawShape::Marker) {
            while let Some(tok) = core.get(idx) {
                if tok.starts_with(['"', '\'']) {
                    break;
                }
                cmd.nums.push(parse_int(tok)?);
                idx += 1;
            }
            if cmd.nums.len() < needed || cmd.nums.len() % 2 != 0 {
                return Err(format!("{verb} requires an even number of coordinates (>= {needed})"));
            }
            let max_nums = if shape == DrawShape::Stroke {
                MAX_STROKE_POINTS * 2
            } else {
                2 + MAX_INK_MOVES * 2
            };
            if cmd.nums.len() > max_nums {
                return Err(format!("{verb} has too many points"));
            }
        } else {
            for _ in 0..needed {
                let tok = core.get(idx).ok_or_else(|| format!("{verb} missing coordinate"))?;
                cmd.nums.push(parse_int(tok)?);
                idx += 1;
            }
        }
    }

    if let Some(tok) = core.get(idx) {
        if !shape.takes_label() && !shape.needs_text() {
            return Err(format!("{verb} takes no text"));
        }
        cmd.text = Some(validate_text(unquote_token(tok), shape)?);
        idx += 1;
    } else if shape.needs_text() {
        return Err(format!("{verb} requires text"));
    }

    if idx != core.len() {
        return Err(format!("unexpected extra argument {:?}", core[idx]));
    }

    Ok(cmd)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_core_draw_shapes_and_options() {
        let b = parse_draw("box", r#"10 20 100 40 "Save" @save color=cyan keep width=3"#).unwrap();
        assert_eq!(b.shape, DrawShape::Box);
        assert_eq!(b.nums, vec![10, 20, 100, 40]);
        assert_eq!(b.text.as_deref(), Some("Save"));
        assert_eq!(b.id.as_deref(), Some("save"));
        assert!(b.keep);
        assert_eq!(b.width, Some(3));
        assert_eq!(b.bounds(), Some([10, 20, 100, 40]));

        let el = parse_draw("circle", "#4 red").unwrap();
        assert_eq!(el.shape, DrawShape::Circle);
        assert_eq!(el.element, Some(4));
        assert_eq!(el.color.as_deref(), Some("red"));

        let s = parse_draw("step", r#"2 120 80 "Click Next""#).unwrap();
        assert_eq!(s.step, Some(2));
        assert_eq!(s.nums, vec![120, 80]);

        let a = parse_draw("answer", r#""Line 1\nLine 2""#).unwrap();
        assert_eq!(a.shape, DrawShape::Answer);
        assert_eq!(a.text.as_deref(), Some("Line 1\nLine 2"));

        let p = parse_draw("pen", "10 20 5 5 5 -5 speed=fast").unwrap();
        assert_eq!(p.speed, Some(1600));
        assert_eq!(p.bounds(), Some([10, 20, 10, 5]));

        assert_eq!(parse_draw("clear", "").unwrap().shape, DrawShape::Clear);
        assert_eq!(parse_draw("erase", "@save").unwrap().id.as_deref(), Some("save"));
    }

    #[test]
    fn validates_colors_limits_and_password_overlap() {
        assert!(parse_color("#16D9F5").is_some());
        assert!(parse_color("#16D9F580").is_some());
        assert!(parse_color("#12345").is_none());
        assert!(parse_draw("clear", "extra").is_err());
        assert!(parse_draw("step", "0 10 10").is_err());
        assert!(parse_draw("erase", "1 2").is_err());

        let pw = [[100, 100, 200, 30]];
        assert!(overlaps_any_password_rect([120, 110, 40, 20], &pw));
        assert!(!overlaps_any_password_rect([10, 10, 40, 20], &pw));
    }
}
