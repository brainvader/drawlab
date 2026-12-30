//! One exchange: store what the device changed, return what it has not seen.

use serde::{Deserialize, Serialize};
use serde_json::json;
use wasm_bindgen::JsValue;
use worker::{Env, Request, Response, Result};

use crate::http::{error, ok};
use crate::request::{validate, Item, SyncRequest};

const PAGE: usize = 50;

/// The newer change wins; an older or repeated one leaves the row, and its seq, alone.
const PUT: &str = "INSERT INTO items (kind, id, body, changed_at, seq) \
    VALUES (?1, ?2, ?3, ?4, (SELECT COALESCE(MAX(seq), 0) + 1 FROM items)) \
    ON CONFLICT (kind, id) DO UPDATE SET body = excluded.body, changed_at = excluded.changed_at, seq = excluded.seq \
    WHERE excluded.changed_at > items.changed_at";

#[derive(Serialize, Deserialize)]
struct Row {
    kind: String,
    id: String,
    body: Option<String>,
    changed_at: String,
    seq: i64,
}

#[derive(Deserialize)]
struct Store {
    id: String,
}

impl From<Row> for Item {
    fn from(r: Row) -> Item {
        Item { kind: r.kind, id: r.id, body: r.body, changed_at: r.changed_at }
    }
}

pub async fn exchange(mut req: Request, env: &Env) -> Result<Response> {
    let Ok(input) = req.json::<SyncRequest>().await else { return error("同期の内容を読み取れません", 400) };
    if let Err(message) = validate(&input) {
        return error(message, 400);
    }
    let db = env.d1("DB")?;
    let text = |v: &str| JsValue::from_str(v);

    let mut statements = Vec::new();
    for i in &input.items {
        let body = i.body.as_deref().map(text).unwrap_or(JsValue::NULL);
        statements.push(db.prepare(PUT).bind(&[text(&i.kind), text(&i.id), body, text(&i.changed_at)])?);
    }
    // A change that lost must be answered with the winner, even if the device was sent it before.
    for i in &input.items {
        statements.push(
            db.prepare("SELECT * FROM items WHERE kind = ?1 AND id = ?2 AND changed_at > ?3")
                .bind(&[text(&i.kind), text(&i.id), text(&i.changed_at)])?,
        );
    }
    statements.push(
        db.prepare("SELECT * FROM items WHERE seq > ?1 ORDER BY seq LIMIT ?2")
            .bind(&[JsValue::from_f64(input.cursor as f64), JsValue::from_f64((PAGE + 1) as f64)])?,
    );
    statements.push(db.prepare("SELECT id FROM store"));
    let results = db.batch(statements).await?;

    let pushed = input.items.len();
    let mut items: Vec<Item> = Vec::new();
    for r in &results[pushed..pushed * 2] {
        items.extend(r.results::<Row>()?.into_iter().map(Item::from));
    }
    let mut page = results[pushed * 2].results::<Row>()?;
    let more = page.len() > PAGE;
    page.truncate(PAGE);
    let cursor = page.last().map_or(input.cursor, |r| r.seq);
    items.extend(page.into_iter().map(Item::from));
    let store = results[pushed * 2 + 1].results::<Store>()?.into_iter().next().map(|s| s.id);
    ok(&json!({ "store": store, "cursor": cursor, "more": more, "items": items }))
}
