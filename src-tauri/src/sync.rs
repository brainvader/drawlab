//! The desktop app's way to the sync server. It logs in with a Cloudflare Access service token, which is kept in the
//! system's credential store and never handed back to the web view.

use keyring::Entry;
use reqwest::{redirect::Policy, Client};

const SYNC_URL: &str = "https://drawlab.anykaku.com/api/sync";

/// A local server to use instead, which needs no token.
fn dev_url() -> Option<String> {
    std::env::var("DRAWLAB_SYNC_URL").ok().filter(|u| !u.is_empty())
}

fn entry(name: &str) -> Result<Entry, String> {
    Entry::new("com.brainvader.drawlab.sync", name).map_err(|e| e.to_string())
}

fn token() -> Result<Option<(String, String)>, String> {
    let read = |name| match entry(name)?.get_password() {
        Ok(v) => Ok(Some(v)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    };
    Ok(read("client-id")?.zip(read("client-secret")?))
}

/// Whether there is a token, so syncing can be tried.
#[tauri::command]
pub fn sync_ready() -> Result<bool, String> {
    Ok(dev_url().is_some() || token()?.is_some())
}

#[tauri::command]
pub fn sync_configure(client_id: String, client_secret: String) -> Result<(), String> {
    entry("client-id")?.set_password(client_id.trim()).map_err(|e| e.to_string())?;
    entry("client-secret")?.set_password(client_secret.trim()).map_err(|e| e.to_string())
}

/// Posts one exchange; returns the status and the body.
#[tauri::command]
pub async fn sync_post(body: String) -> Result<(u16, String), String> {
    // Access answers a bad token with a redirect to its login page, which must not be followed.
    let client = Client::builder().redirect(Policy::none()).build().map_err(|e| e.to_string())?;
    let mut request = client.post(dev_url().unwrap_or_else(|| SYNC_URL.into())).header("content-type", "application/json").body(body);
    if dev_url().is_none() {
        let (id, secret) = token()?.ok_or("同期用のトークンが登録されていません")?;
        request = request.header("CF-Access-Client-Id", id).header("CF-Access-Client-Secret", secret);
    }
    let response = request.send().await.map_err(|e| e.without_url().to_string())?;
    Ok((response.status().as_u16(), response.text().await.map_err(|e| e.without_url().to_string())?))
}
