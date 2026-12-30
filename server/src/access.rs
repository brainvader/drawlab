//! Login is done by Cloudflare Access, which adds a signed JWT to each request it lets through. Its signature,
//! audience, issuer, expiry and identity are checked here too, so the API stays shut if Access is ever misconfigured.

use std::cell::RefCell;
use std::collections::HashMap;

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use serde::Deserialize;
use wasm_bindgen::{JsCast, JsValue};
use wasm_bindgen_futures::JsFuture;
use web_sys::{Crypto, CryptoKey, WorkerGlobalScope};
use worker::{Env, Fetch, Request, Result};

const CERTS_TTL_MS: f64 = 3600.0 * 1000.0;

thread_local! {
    /// Access's public keys by kid, and when they were fetched.
    static CERTS: RefCell<Option<(f64, HashMap<String, CryptoKey>)>> = const { RefCell::new(None) };
}

fn crypto() -> Crypto {
    js_sys::global().unchecked_into::<WorkerGlobalScope>().crypto().expect("no crypto")
}

pub enum User {
    /// Logged in with a browser.
    Person,
    /// The desktop app, through a service token.
    App,
    /// Local `wrangler dev` with DEV_USER set in .dev.vars.
    Dev,
}

#[derive(Deserialize)]
struct Header {
    alg: String,
    kid: Option<String>,
}

#[derive(Deserialize)]
#[serde(untagged)]
enum Aud {
    One(String),
    Many(Vec<String>),
}

#[derive(Deserialize)]
struct Claims {
    aud: Aud,
    email: Option<String>,
    /// The client ID, on a service token.
    common_name: Option<String>,
    exp: f64,
    iss: String,
}

#[derive(Deserialize)]
struct Certs {
    keys: Vec<serde_json::Value>,
}

fn var(env: &Env, name: &str) -> String {
    env.var(name).map(|v| v.to_string()).unwrap_or_default()
}

async fn signing_keys(env: &Env, refresh: bool) -> Result<HashMap<String, CryptoKey>> {
    let now = js_sys::Date::now();
    if !refresh {
        let cached = CERTS.with(|c| c.borrow().as_ref().filter(|(at, _)| now - at < CERTS_TTL_MS).map(|(_, k)| k.clone()));
        if let Some(keys) = cached {
            return Ok(keys);
        }
    }
    let team = var(env, "ACCESS_TEAM_DOMAIN");
    let mut res = Fetch::Url(format!("{team}/cdn-cgi/access/certs").parse()?).send().await?;
    if res.status_code() != 200 {
        return Err(format!("Access の公開鍵を取得できません({})", res.status_code()).into());
    }
    let certs: Certs = res.json().await?;
    let subtle = crypto().subtle();
    let algorithm = js_sys::Object::new();
    js_sys::Reflect::set(&algorithm, &"name".into(), &"RSASSA-PKCS1-v1_5".into())?;
    js_sys::Reflect::set(&algorithm, &"hash".into(), &"SHA-256".into())?;
    let usages = js_sys::Array::of1(&"verify".into());
    let mut keys = HashMap::new();
    for jwk in certs.keys {
        let Some(kid) = jwk.get("kid").and_then(|k| k.as_str()).map(str::to_owned) else { continue };
        let jwk_obj: js_sys::Object = to_js(&jwk)?.unchecked_into();
        let promise = subtle.import_key_with_object("jwk", &jwk_obj, &algorithm, false, &usages)?;
        let key: CryptoKey = JsFuture::from(promise).await?.unchecked_into();
        keys.insert(kid, key);
    }
    CERTS.with(|c| *c.borrow_mut() = Some((now, keys.clone())));
    Ok(keys)
}

fn to_js(v: &serde_json::Value) -> Result<JsValue> {
    js_sys::JSON::parse(&v.to_string()).map_err(|_| "JSON を JS の値にできません".into())
}

fn listed(list: &str, value: &str) -> bool {
    !value.is_empty() && list.split(',').any(|a| a.trim().eq_ignore_ascii_case(value))
}

/// Who sent the request, if Access let them through and they are on our own list.
pub async fn current_user(req: &Request, env: &Env) -> Result<Option<User>> {
    if !var(env, "DEV_USER").is_empty() {
        return Ok(Some(User::Dev));
    }
    let Some(token) = req.headers().get("cf-access-jwt-assertion")? else { return Ok(None) };
    let parts: Vec<&str> = token.split('.').collect();
    let [h, p, s] = parts[..] else { return Ok(None) };
    let (Ok(hb), Ok(pb), Ok(sig)) = (URL_SAFE_NO_PAD.decode(h), URL_SAFE_NO_PAD.decode(p), URL_SAFE_NO_PAD.decode(s))
    else {
        return Ok(None);
    };
    let (Ok(header), Ok(claims)) = (serde_json::from_slice::<Header>(&hb), serde_json::from_slice::<Claims>(&pb)) else {
        return Ok(None);
    };
    let Some(kid) = header.kid.filter(|_| header.alg == "RS256") else { return Ok(None) };

    // Keys rotate, so an unknown kid is looked up once more.
    let mut key = signing_keys(env, false).await?.get(&kid).cloned();
    if key.is_none() {
        key = signing_keys(env, true).await?.get(&kid).cloned();
    }
    let Some(key) = key else { return Ok(None) };
    let mut signed = format!("{h}.{p}").into_bytes();
    let promise = crypto().subtle().verify_with_str_and_u8_array_and_u8_array(
        "RSASSA-PKCS1-v1_5",
        &key,
        &sig,
        &mut signed,
    )?;
    if JsFuture::from(promise).await?.as_bool() != Some(true) {
        return Ok(None);
    }

    let aud_ok = match &claims.aud {
        Aud::One(a) => *a == var(env, "ACCESS_AUD"),
        Aud::Many(list) => list.contains(&var(env, "ACCESS_AUD")),
    };
    if !aud_ok || claims.iss != var(env, "ACCESS_TEAM_DOMAIN") || claims.exp * 1000.0 < js_sys::Date::now() {
        return Ok(None);
    }
    Ok(match (claims.email, claims.common_name) {
        (Some(email), None) if listed(&var(env, "ALLOWED_EMAILS"), &email) => Some(User::Person),
        (None, Some(id)) if listed(&var(env, "SERVICE_CLIENT_IDS"), &id) => Some(User::App),
        _ => None,
    })
}
