//! Real-time audio helpers and WASAPI backend (`cpal`) for 24 kHz mono PCM16.
//!
//! The resampler and playback queue are OS-neutral so they are unit-tested on
//! every platform. [`WasapiAudio`] is compiled only on Windows and lazily opens
//! the default microphone/speaker devices so non-voice sessions never light up
//! the Windows microphone privacy indicator.

use std::collections::VecDeque;
use std::sync::Mutex;

pub use freefall_client_core::backend::AUDIO_SAMPLE_RATE;

/// Upper bound on buffered playback audio (30 seconds at 24 kHz mono).
const MAX_PLAYBACK_SAMPLES: usize = (AUDIO_SAMPLE_RATE as usize) * 30;

fn clamp_i16(sample: f32) -> i16 {
    (sample.clamp(-1.0, 1.0) * 32_767.0).round() as i16
}

/// Streaming channel downmixer and linear resampler from an arbitrary input
/// sample rate into 24 kHz mono PCM16 little-endian bytes.
#[derive(Debug, Clone)]
pub struct PcmResampler {
    in_rate: u32,
    out_rate: u32,
    step: f64,
    phase: f64,
    prev: f32,
    has_prev: bool,
}

impl PcmResampler {
    pub fn new(in_rate: u32, out_rate: u32) -> Self {
        let in_rate = in_rate.max(1);
        let out_rate = out_rate.max(1);
        Self {
            in_rate,
            out_rate,
            step: (in_rate as f64) / (out_rate as f64),
            phase: 0.0,
            prev: 0.0,
            has_prev: false,
        }
    }

    pub fn to_target(in_rate: u32) -> Self {
        Self::new(in_rate, AUDIO_SAMPLE_RATE)
    }

    pub fn reset(&mut self) {
        self.phase = 0.0;
        self.prev = 0.0;
        self.has_prev = false;
    }

    /// Push interleaved `f32` frames (`channels` per frame) and append
    /// resampled mono PCM16 LE bytes to `out`.
    pub fn push_f32_interleaved(&mut self, samples: &[f32], channels: usize, out: &mut Vec<u8>) {
        if channels == 0 || samples.is_empty() {
            return;
        }
        let inv_ch = 1.0 / (channels as f32);
        let mut mono = Vec::with_capacity(samples.len() / channels);
        for frame in samples.chunks_exact(channels) {
            let sum: f32 = frame.iter().copied().sum();
            mono.push(sum * inv_ch);
        }
        self.push_mono_f32(&mono, out);
    }

    /// Push interleaved `i16` frames and append resampled mono PCM16 LE bytes.
    pub fn push_i16_interleaved(&mut self, samples: &[i16], channels: usize, out: &mut Vec<u8>) {
        if channels == 0 || samples.is_empty() {
            return;
        }
        let inv_ch = 1.0 / (channels as f32);
        let mut mono = Vec::with_capacity(samples.len() / channels);
        for frame in samples.chunks_exact(channels) {
            let sum: f32 = frame.iter().map(|&s| (s as f32) / 32_768.0).sum();
            mono.push(sum * inv_ch);
        }
        self.push_mono_f32(&mono, out);
    }

    /// Push interleaved `i32` frames and append resampled mono PCM16 LE bytes.
    pub fn push_i32_interleaved(&mut self, samples: &[i32], channels: usize, out: &mut Vec<u8>) {
        if channels == 0 || samples.is_empty() {
            return;
        }
        let inv_ch = 1.0 / (channels as f32);
        let mut mono = Vec::with_capacity(samples.len() / channels);
        for frame in samples.chunks_exact(channels) {
            let sum: f32 = frame.iter().map(|&s| (s as f32) / 2_147_483_648.0).sum();
            mono.push(sum * inv_ch);
        }
        self.push_mono_f32(&mono, out);
    }

    fn push_mono_f32(&mut self, mono: &[f32], out: &mut Vec<u8>) {
        if mono.is_empty() {
            return;
        }
        if self.in_rate == self.out_rate {
            out.reserve(mono.len() * 2);
            for &s in mono {
                out.extend_from_slice(&clamp_i16(s).to_le_bytes());
            }
            self.prev = *mono.last().unwrap_or(&0.0);
            self.has_prev = true;
            return;
        }
        if !self.has_prev {
            self.prev = mono[0];
            self.has_prev = true;
        }
        let len = mono.len() as f64;
        while self.phase < len {
            let idx = self.phase.floor() as usize;
            let frac = (self.phase - (idx as f64)) as f32;
            let s0 = if idx == 0 { self.prev } else { mono[idx - 1] };
            let s1 = mono[idx.min(mono.len() - 1)];
            let interp = s0 + (s1 - s0) * frac;
            out.extend_from_slice(&clamp_i16(interp).to_le_bytes());
            self.phase += self.step;
        }
        self.phase -= len;
        self.prev = mono[mono.len() - 1];
    }
}

struct PlaybackInner {
    samples: VecDeque<i16>,
    pending_byte: Option<u8>,
    phase: f64,
    prev: f32,
    curr: f32,
    has_curr: bool,
}

impl Default for PlaybackInner {
    fn default() -> Self {
        Self {
            samples: VecDeque::new(),
            pending_byte: None,
            phase: 0.0,
            prev: 0.0,
            curr: 0.0,
            has_curr: false,
        }
    }
}

/// Thread-safe playback jitter buffer receiving 24 kHz mono PCM16 LE bytes and
/// rendering them to any output sample rate and channel count. Calling
/// [`PlaybackQueue::flush`] cuts off audio on the very next output callback.
#[derive(Default)]
pub struct PlaybackQueue {
    inner: Mutex<PlaybackInner>,
}

impl PlaybackQueue {
    pub fn new() -> Self {
        Self::default()
    }

    /// Append 24 kHz mono PCM16 LE bytes, safely handling odd-length splits.
    pub fn push_pcm16_bytes(&self, bytes: &[u8]) {
        if bytes.is_empty() {
            return;
        }
        let mut inner = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        let mut iter = bytes.iter().copied();
        if let Some(lo) = inner.pending_byte.take() {
            if let Some(hi) = iter.next() {
                inner.samples.push_back(i16::from_le_bytes([lo, hi]));
            } else {
                inner.pending_byte = Some(lo);
                return;
            }
        }
        while let Some(lo) = iter.next() {
            if let Some(hi) = iter.next() {
                inner.samples.push_back(i16::from_le_bytes([lo, hi]));
            } else {
                inner.pending_byte = Some(lo);
                break;
            }
        }
        if inner.samples.len() > MAX_PLAYBACK_SAMPLES {
            let excess = inner.samples.len() - MAX_PLAYBACK_SAMPLES;
            inner.samples.drain(..excess);
        }
    }

    /// Immediately discard all queued audio and reset interpolation state.
    pub fn flush(&self) {
        let mut inner = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        inner.samples.clear();
        inner.pending_byte = None;
        inner.phase = 0.0;
        inner.prev = 0.0;
        inner.curr = 0.0;
        inner.has_curr = false;
    }

    pub fn queued_samples(&self) -> usize {
        self.inner.lock().unwrap_or_else(|e| e.into_inner()).samples.len()
    }

    /// Fill an interleaved `f32` output buffer (writing silence when empty).
    pub fn fill_f32(&self, out: &mut [f32], channels: usize, out_rate: u32) {
        if channels == 0 || out.is_empty() {
            return;
        }
        let mut inner = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        let out_rate = out_rate.max(1);
        let step = (AUDIO_SAMPLE_RATE as f64) / (out_rate as f64);

        for frame in out.chunks_exact_mut(channels) {
            let mono = if out_rate == AUDIO_SAMPLE_RATE {
                match inner.samples.pop_front() {
                    Some(s) => (s as f32) / 32_768.0,
                    None => 0.0,
                }
            } else {
                if !inner.has_curr {
                    if let Some(s) = inner.samples.pop_front() {
                        inner.curr = (s as f32) / 32_768.0;
                        inner.prev = inner.curr;
                        inner.has_curr = true;
                        inner.phase = 0.0;
                    } else {
                        frame.fill(0.0);
                        continue;
                    }
                }
                let mut underrun = false;
                while inner.phase >= 1.0 {
                    if let Some(s) = inner.samples.pop_front() {
                        inner.prev = inner.curr;
                        inner.curr = (s as f32) / 32_768.0;
                        inner.phase -= 1.0;
                    } else {
                        inner.has_curr = false;
                        inner.phase = 0.0;
                        underrun = true;
                        break;
                    }
                }
                if underrun {
                    0.0
                } else {
                    let frac = inner.phase as f32;
                    let val = inner.prev + (inner.curr - inner.prev) * frac;
                    inner.phase += step;
                    val
                }
            };
            frame.fill(mono);
        }
    }

    pub fn fill_i16(&self, out: &mut [i16], channels: usize, out_rate: u32) {
        let mut tmp = vec![0.0f32; out.len()];
        self.fill_f32(&mut tmp, channels, out_rate);
        for (dst, src) in out.iter_mut().zip(tmp) {
            *dst = clamp_i16(src);
        }
    }

    pub fn fill_i32(&self, out: &mut [i32], channels: usize, out_rate: u32) {
        let mut tmp = vec![0.0f32; out.len()];
        self.fill_f32(&mut tmp, channels, out_rate);
        for (dst, src) in out.iter_mut().zip(tmp) {
            *dst = (src.clamp(-1.0, 1.0) * 2_147_483_647.0).round() as i32;
        }
    }
}

#[cfg(windows)]
mod wasapi {
    use std::sync::{Arc, Mutex};

    use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
    use cpal::{SampleFormat, Stream, StreamConfig};
    use freefall_client_core::backend::Audio;

    use super::{AUDIO_SAMPLE_RATE, PcmResampler, PlaybackQueue};

    /// Upper bound on buffered microphone capture audio (10 seconds at 24 kHz mono).
    const MAX_CAPTURE_BYTES: usize = (AUDIO_SAMPLE_RATE as usize) * 2 * 10;

    /// Windows WASAPI audio backend (`cpal`) providing 24 kHz mono PCM16 LE
    /// microphone capture and low-latency interruptible speaker playback.
    pub struct WasapiAudio {
        capture_buf: Arc<Mutex<Vec<u8>>>,
        playback: Arc<PlaybackQueue>,
        input_stream: Option<Stream>,
        output_stream: Option<Stream>,
        has_output_device: bool,
    }

    impl WasapiAudio {
        pub fn new() -> Self {
            let has_output_device = cpal::default_host().default_output_device().is_some();
            Self {
                capture_buf: Arc::new(Mutex::new(Vec::new())),
                playback: Arc::new(PlaybackQueue::new()),
                input_stream: None,
                output_stream: None,
                has_output_device,
            }
        }

        /// Cloneable handle so UI Stop buttons can flush playback immediately
        /// from any thread without waiting for the session pump loop.
        pub fn playback_handle(&self) -> Arc<PlaybackQueue> {
            Arc::clone(&self.playback)
        }

        fn ensure_output_stream(&mut self) -> Result<(), String> {
            if self.output_stream.is_some() {
                return Ok(());
            }
            let host = cpal::default_host();
            let device = host
                .default_output_device()
                .ok_or_else(|| "no default audio output device found".to_string())?;
            let supported = device
                .default_output_config()
                .map_err(|e| format!("default output config: {e}"))?;
            let format = supported.sample_format();
            let rate = supported.sample_rate();
            let channels = supported.channels() as usize;
            let config: StreamConfig = supported.into();
            let err_fn = |err: cpal::Error| {
                let _ = err;
            };
            let q = Arc::clone(&self.playback);
            let stream = match format {
                SampleFormat::F32 => device.build_output_stream(
                    config,
                    move |data: &mut [f32], _| q.fill_f32(data, channels, rate),
                    err_fn,
                    None,
                ),
                SampleFormat::I16 => device.build_output_stream(
                    config,
                    move |data: &mut [i16], _| q.fill_i16(data, channels, rate),
                    err_fn,
                    None,
                ),
                SampleFormat::I32 => device.build_output_stream(
                    config,
                    move |data: &mut [i32], _| q.fill_i32(data, channels, rate),
                    err_fn,
                    None,
                ),
                other => return Err(format!("unsupported output sample format: {other:?}")),
            }
            .map_err(|e| format!("build output stream: {e}"))?;
            stream.play().map_err(|e| format!("play output stream: {e}"))?;
            self.output_stream = Some(stream);
            Ok(())
        }
    }

    impl Default for WasapiAudio {
        fn default() -> Self {
            Self::new()
        }
    }

    impl Audio for WasapiAudio {
        fn start_capture(&mut self) -> Result<(), String> {
            if self.input_stream.is_some() {
                return Ok(());
            }
            let host = cpal::default_host();
            let device = host
                .default_input_device()
                .ok_or_else(|| "no default microphone device found".to_string())?;
            let supported = device
                .default_input_config()
                .map_err(|e| format!("default input config: {e}"))?;
            let format = supported.sample_format();
            let rate = supported.sample_rate();
            let channels = supported.channels() as usize;
            let config: StreamConfig = supported.into();
            let buf = Arc::clone(&self.capture_buf);
            buf.lock().unwrap_or_else(|e| e.into_inner()).clear();
            let err_fn = |err: cpal::Error| {
                let _ = err;
            };
            let push = |buf: &Arc<Mutex<Vec<u8>>>, chunk: &[u8]| {
                if chunk.is_empty() {
                    return;
                }
                let mut guard = buf.lock().unwrap_or_else(|e| e.into_inner());
                guard.extend_from_slice(chunk);
                if guard.len() > MAX_CAPTURE_BYTES {
                    let drop_n = (guard.len() - MAX_CAPTURE_BYTES) & !1;
                    guard.drain(..drop_n);
                }
            };
            let stream = match format {
                SampleFormat::F32 => {
                    let mut rs = PcmResampler::to_target(rate);
                    let mut tmp = Vec::new();
                    device.build_input_stream(
                        config,
                        move |data: &[f32], _| {
                            tmp.clear();
                            rs.push_f32_interleaved(data, channels, &mut tmp);
                            push(&buf, &tmp);
                        },
                        err_fn,
                        None,
                    )
                }
                SampleFormat::I16 => {
                    let mut rs = PcmResampler::to_target(rate);
                    let mut tmp = Vec::new();
                    device.build_input_stream(
                        config,
                        move |data: &[i16], _| {
                            tmp.clear();
                            rs.push_i16_interleaved(data, channels, &mut tmp);
                            push(&buf, &tmp);
                        },
                        err_fn,
                        None,
                    )
                }
                SampleFormat::I32 => {
                    let mut rs = PcmResampler::to_target(rate);
                    let mut tmp = Vec::new();
                    device.build_input_stream(
                        config,
                        move |data: &[i32], _| {
                            tmp.clear();
                            rs.push_i32_interleaved(data, channels, &mut tmp);
                            push(&buf, &tmp);
                        },
                        err_fn,
                        None,
                    )
                }
                other => return Err(format!("unsupported input sample format: {other:?}")),
            }
            .map_err(|e| format!("build input stream: {e}"))?;
            stream.play().map_err(|e| format!("play input stream: {e}"))?;
            self.input_stream = Some(stream);
            Ok(())
        }

        fn stop_capture(&mut self) {
            self.input_stream = None;
            self.capture_buf.lock().unwrap_or_else(|e| e.into_inner()).clear();
        }

        fn take_input(&mut self) -> Vec<u8> {
            let mut guard = self.capture_buf.lock().unwrap_or_else(|e| e.into_inner());
            let even_len = guard.len() & !1;
            if even_len == 0 {
                return Vec::new();
            }
            guard.drain(..even_len).collect()
        }

        fn play_output(&mut self, pcm16: &[u8]) -> Result<(), String> {
            if !self.has_output_device || pcm16.is_empty() {
                return Ok(());
            }
            self.ensure_output_stream()?;
            self.playback.push_pcm16_bytes(pcm16);
            Ok(())
        }

        fn flush_output(&mut self) {
            self.playback.flush();
        }

        fn can_play(&self) -> bool {
            self.has_output_device
        }
    }

    impl Drop for WasapiAudio {
        fn drop(&mut self) {
            self.stop_capture();
            self.flush_output();
            self.output_stream = None;
        }
    }

    /// Probes the default WASAPI microphone device by opening its input stream
    /// configuration and immediately dropping it (no audio is recorded or kept).
    pub fn probe_microphone() -> Result<String, String> {
        let host = cpal::default_host();
        let device = host
            .default_input_device()
            .ok_or_else(|| "no default microphone device found".to_string())?;
        let supported = device
            .default_input_config()
            .map_err(|e| format!("microphone unavailable or access denied: {e}"))?;
        let format = supported.sample_format();
        let rate = supported.sample_rate();
        let channels = supported.channels() as usize;
        let config: StreamConfig = supported.into();
        let err_fn = |_err: cpal::Error| {};
        let stream = match format {
            SampleFormat::F32 => device.build_input_stream(config, move |_: &[f32], _| {}, err_fn, None),
            SampleFormat::I16 => device.build_input_stream(config, move |_: &[i16], _| {}, err_fn, None),
            SampleFormat::I32 => device.build_input_stream(config, move |_: &[i32], _| {}, err_fn, None),
            other => return Err(format!("unsupported microphone format: {other:?}")),
        }
        .map_err(|e| format!("cannot open microphone stream: {e}"))?;
        drop(stream);
        Ok(format!("{rate} Hz · {channels} ch"))
    }
}

#[cfg(windows)]
pub use wasapi::{WasapiAudio, probe_microphone};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resampler_downsamples_48khz_stereo_to_24khz_mono_pcm16() {
        let mut rs = PcmResampler::to_target(48_000);
        // 48 stereo frames at +0.5 / +0.5 -> 24 mono PCM16 samples (~+16384).
        let input: Vec<f32> = (0..96).map(|_| 0.5).collect();
        let mut out = Vec::new();
        rs.push_f32_interleaved(&input, 2, &mut out);
        assert_eq!(out.len(), 48); // 24 samples * 2 bytes
        let first = i16::from_le_bytes([out[0], out[1]]);
        assert!((first - 16_384).abs() <= 2, "got {first}");
    }

    #[test]
    fn resampler_handles_44100hz_fractional_streaming_chunks() {
        let mut rs = PcmResampler::to_target(44_100);
        let mut out = Vec::new();
        for _ in 0..10 {
            let chunk = vec![0i16; 441]; // 10 ms mono at 44.1 kHz (100 ms total)
            rs.push_i16_interleaved(&chunk, 1, &mut out);
        }
        let samples = out.len() / 2;
        assert!(
            (2398..=2402).contains(&samples),
            "expected ~2400 samples, got {samples}"
        );
    }

    #[test]
    fn playback_queue_handles_split_bytes_upsampling_and_flush() {
        let q = PlaybackQueue::new();
        let sample = 16_384i16.to_le_bytes();
        // Split one 16-bit sample across two calls.
        q.push_pcm16_bytes(&sample[..1]);
        assert_eq!(q.queued_samples(), 0);
        q.push_pcm16_bytes(&sample[1..]);
        assert_eq!(q.queued_samples(), 1);

        // Push 10 more constant samples and upsample 24 kHz -> 48 kHz stereo.
        let mut more = Vec::new();
        for _ in 0..10 {
            more.extend_from_slice(&sample);
        }
        q.push_pcm16_bytes(&more);
        let mut out = vec![0.0f32; 8];
        q.fill_f32(&mut out, 2, 48_000);
        assert!(out[0] > 0.4 && (out[0] - out[1]).abs() < 1e-5);

        // Flush cuts off audio immediately.
        q.flush();
        assert_eq!(q.queued_samples(), 0);
        let mut after = vec![1.0f32; 8];
        q.fill_f32(&mut after, 2, 48_000);
        assert!(after.iter().all(|&s| s == 0.0));
    }
}
