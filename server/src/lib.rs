//! DrawLab's sync server (Cloudflare Workers). Only /api/* reaches it; the rest is served as static assets.

pub mod request;

#[cfg(target_arch = "wasm32")]
mod access;
#[cfg(target_arch = "wasm32")]
mod http;
#[cfg(target_arch = "wasm32")]
mod sync;

#[cfg(target_arch = "wasm32")]
mod entry {
    use worker::{event, Context, Env, Method, Request, Response, Result};

    use crate::access::{current_user, User};
    use crate::http::error;
    use crate::sync;

    #[event(fetch)]
    async fn fetch(req: Request, env: Env, _ctx: Context) -> Result<Response> {
        let path = req.path();
        if !path.starts_with("/api/") {
            return env.assets("ASSETS")?.fetch_request(req).await;
        }
        let Some(user) = current_user(&req, &env).await? else { return error("ログインが必要です", 401) };
        // A browser sends its login along with any site's request, so a change must come from our own pages.
        if matches!(user, User::Person) && req.method() != Method::Get {
            let origin = req.headers().get("origin")?.unwrap_or_default();
            if origin != env.var("ORIGIN")?.to_string() {
                return error("オリジンが正しくありません", 403);
            }
        }
        match (path.as_str(), req.method()) {
            ("/api/sync", Method::Post) => sync::exchange(req, &env).await,
            ("/api/sync", _) => error("許可されていないメソッドです", 405),
            _ => error("見つかりません", 404),
        }
    }
}
