use crate::state::{PROVIDERS, provider_preset};

pub fn target_name(vendor: &str) -> Result<String, String> {
    let preset = provider_preset(vendor).ok_or_else(|| format!("unknown provider {vendor:?}"))?;
    if !preset.needs_key {
        return Err(format!("provider {} does not use an API key", preset.vendor));
    }
    Ok(format!("Blow/{}", preset.vendor))
}

#[cfg(windows)]
mod imp {
    use std::ffi::c_void;

    use windows::Win32::Foundation::ERROR_NOT_FOUND;
    use windows::Win32::Security::Credentials::{
        CRED_PERSIST_LOCAL_MACHINE, CRED_TYPE_GENERIC, CREDENTIALW, CredDeleteW, CredFree, CredReadW, CredWriteW,
    };
    use windows::core::{PCWSTR, PWSTR};

    use super::target_name;

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    pub fn write_secret(vendor: &str, secret: &str) -> Result<(), String> {
        let trimmed = secret.trim();
        if trimmed.is_empty() {
            return Err("API key cannot be empty".into());
        }
        let target = wide(&target_name(vendor)?);
        let user = wide("Blow");
        let mut blob: Vec<u8> = trimmed.encode_utf16().flat_map(|u| u.to_le_bytes()).collect();
        let cred = CREDENTIALW {
            Flags: Default::default(),
            Type: CRED_TYPE_GENERIC,
            TargetName: PWSTR(target.as_ptr() as *mut u16),
            Comment: PWSTR::null(),
            LastWritten: Default::default(),
            CredentialBlobSize: u32::try_from(blob.len()).map_err(|_| "API key is too long")?,
            CredentialBlob: blob.as_mut_ptr(),
            Persist: CRED_PERSIST_LOCAL_MACHINE,
            AttributeCount: 0,
            Attributes: std::ptr::null_mut(),
            TargetAlias: PWSTR::null(),
            UserName: PWSTR(user.as_ptr() as *mut u16),
        };
        // SAFETY: `cred` pointers (`target`, `user`, `blob`) live across `CredWriteW`.
        unsafe { CredWriteW(&cred, 0) }.map_err(|e| format!("CredWriteW failed: {e}"))
    }

    pub fn read_secret(vendor: &str) -> Result<Option<String>, String> {
        let target = wide(&target_name(vendor)?);
        let mut ptr: *mut CREDENTIALW = std::ptr::null_mut();
        // SAFETY: `target` is NUL-terminated UTF-16; `ptr` is freed via `CredFree` on success.
        let res = unsafe { CredReadW(PCWSTR(target.as_ptr()), CRED_TYPE_GENERIC, None, &mut ptr) };
        if let Err(err) = res {
            if err.code() == ERROR_NOT_FOUND.to_hresult() {
                return Ok(None);
            }
            return Err(format!("CredReadW failed: {err}"));
        }
        if ptr.is_null() {
            return Ok(None);
        }
        // SAFETY: `ptr` was allocated by `CredReadW` and is valid until `CredFree`.
        let out = unsafe {
            let cred = &*ptr;
            let bytes = std::slice::from_raw_parts(cred.CredentialBlob, cred.CredentialBlobSize as usize);
            let words: Vec<u16> = bytes
                .as_chunks::<2>()
                .0
                .iter()
                .map(|c| u16::from_le_bytes(*c))
                .collect();
            let text = String::from_utf16_lossy(&words);
            CredFree(ptr as *const c_void);
            text
        };
        Ok((!out.trim().is_empty()).then_some(out))
    }

    pub fn delete_secret(vendor: &str) -> Result<(), String> {
        let target = wide(&target_name(vendor)?);
        // SAFETY: `target` is NUL-terminated UTF-16.
        let res = unsafe { CredDeleteW(PCWSTR(target.as_ptr()), CRED_TYPE_GENERIC, None) };
        if let Err(err) = res
            && err.code() != ERROR_NOT_FOUND.to_hresult()
        {
            return Err(format!("CredDeleteW failed: {err}"));
        }
        Ok(())
    }
}

#[cfg(not(windows))]
mod imp {
    pub fn write_secret(_vendor: &str, _secret: &str) -> Result<(), String> {
        Err("Windows Credential Manager is only available on Windows".into())
    }
    pub fn read_secret(_vendor: &str) -> Result<Option<String>, String> {
        Ok(None)
    }
    pub fn delete_secret(_vendor: &str) -> Result<(), String> {
        Ok(())
    }
}

pub use imp::{delete_secret, read_secret, write_secret};

pub fn has_secret(vendor: &str) -> bool {
    matches!(read_secret(vendor), Ok(Some(_)))
}

/// Returns `(ENV_VAR, SECRET)` pairs from Windows Credential Manager for spawning
/// the local brain process without writing secrets to disk.
pub fn brain_env_keys() -> Vec<(&'static str, String)> {
    let mut out = Vec::new();
    for preset in PROVIDERS {
        if let Some(env_var) = preset.env_var
            && let Ok(Some(secret)) = read_secret(preset.vendor)
        {
            out.push((env_var, secret));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn credential_target_names_reject_unknown_or_keyless_vendors() {
        assert_eq!(target_name("openai").unwrap(), "Blow/openai");
        assert_eq!(target_name("OpenRouter").unwrap(), "Blow/openrouter");
        assert!(target_name("ollama").is_err());
        assert!(target_name("evil/../../path").is_err());
    }
}
