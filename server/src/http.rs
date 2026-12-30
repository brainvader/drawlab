//! JSON responses.

use serde::Serialize;
use serde_json::json;
use worker::{Response, Result};

pub fn ok_status<T: Serialize>(body: &T, status: u16) -> Result<Response> {
    let mut res = Response::from_json(body)?.with_status(status);
    res.headers_mut().set("cache-control", "no-store")?;
    Ok(res)
}

pub fn ok<T: Serialize>(body: &T) -> Result<Response> {
    ok_status(body, 200)
}

pub fn error(message: &str, status: u16) -> Result<Response> {
    ok_status(&json!({ "error": message }), status)
}
