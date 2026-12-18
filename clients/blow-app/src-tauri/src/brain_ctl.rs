use std::net::SocketAddr;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Mutex;
use std::time::Duration;

use freefall_client_core::owner::{self, Place};
use freefall_client_core::protocol::DEFAULT_BRAIN_URL;
use freefall_windows::brain::{self, START_WAIT, StartedBrain};

use crate::creds;
use crate::state::BlowSettings;

pub struct BrainHandle {
    pub url: String,
    pub owner_token: Option<String>,
    pub started: Option<StartedBrain>,
    pub note: Option<String>,
}

#[derive(Default)]
pub struct BrainManager {
    inner: Mutex<Option<BrainHandle>>,
}

impl BrainManager {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn ensure(&self, settings: &BlowSettings) -> Result<(String, Option<String>, Option<String>), String> {
        let mut guard = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(h) = guard.as_mut() {
            if let Some(b) = &mut h.started {
                if b.exited().is_none() {
                    return Ok((h.url.clone(), h.owner_token.clone(), h.note.clone()));
                }
                *guard = None;
            } else {
                return Ok((h.url.clone(), h.owner_token.clone(), h.note.clone()));
            }
        }
        let handle = start_or_connect(settings)?;
        let out = (handle.url.clone(), handle.owner_token.clone(), handle.note.clone());
        *guard = Some(handle);
        Ok(out)
    }

    pub fn restart(&self, settings: &BlowSettings) -> Result<(String, Option<String>, Option<String>), String> {
        self.stop();
        self.ensure(settings)
    }

    pub fn stop(&self) {
        let mut guard = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        *guard = None;
    }
}

fn find_python(exe: &Path) -> Option<PathBuf> {
    if let Some(bundled) = brain::bundled_python(exe) {
        return Some(bundled);
    }
    // Dev fallback: walk upward from the executable or cwd looking for `.venv\Scripts\python.exe`.
    let mut roots = Vec::new();
    if let Some(dir) = exe.parent() {
        roots.push(dir.to_path_buf());
    }
    if let Ok(cwd) = std::env::current_dir() {
        roots.push(cwd);
    }
    for start in roots {
        let mut cur = Some(start.as_path());
        while let Some(dir) = cur {
            let candidate = dir.join(".venv").join("Scripts").join("python.exe");
            if candidate.is_file() {
                return Some(candidate);
            }
            cur = dir.parent();
        }
    }
    None
}

fn configured_command(python: &Path, addr: SocketAddr, token: &str, settings: &BlowSettings) -> Command {
    let mut cmd = brain::command(python, addr, token);
    cmd.env("FREEFALL_PROVIDER", &settings.provider);
    cmd.env("FREEFALL_DECIDER", &settings.decider);
    for (env_var, secret) in creds::brain_env_keys() {
        cmd.env(env_var, secret);
    }
    cmd
}

fn start_or_connect(settings: &BlowSettings) -> Result<BrainHandle, String> {
    let exe = std::env::current_exe().unwrap_or_default();
    let Some(python) = find_python(&exe) else {
        // No local Python found: fall back to `brain::ensure` (connects to an
        // externally started brain or surfaces a clean error).
        let ensured = brain::ensure(DEFAULT_BRAIN_URL, &exe, START_WAIT)?;
        return Ok(BrainHandle {
            url: ensured.url,
            owner_token: ensured.owner_token,
            started: ensured.started,
            note: Some("Connected to existing brain".into()),
        });
    };

    let base_addr: SocketAddr = "127.0.0.1:8765".parse().map_err(|e| format!("addr: {e}"))?;
    let probe = |a: &SocketAddr| owner::probe(&a.to_string(), Duration::from_millis(300));
    let addr = match owner::place(base_addr, probe)? {
        Place::Freefall => {
            return Ok(BrainHandle {
                url: DEFAULT_BRAIN_URL.into(),
                owner_token: None,
                started: None,
                note: Some("Using already-running brain on port 8765".into()),
            });
        }
        Place::Use(addr) => addr,
    };

    let token = owner::random_hex()?;
    let cmd = configured_command(&python, addr, &token, settings);
    let started = StartedBrain::start(cmd, addr, START_WAIT)?;
    let notes = started.notes();
    let note = if notes.is_empty() { None } else { Some(notes.join("; ")) };
    Ok(BrainHandle {
        url: format!("ws://{addr}/v1/session"),
        owner_token: Some(token),
        started: Some(started),
        note,
    })
}
