mod sync;

use tauri_plugin_sql::{Migration, MigrationKind};

/// Must match the connection string the frontend passes to `Database.load`.
pub const DB_URL: &str = "sqlite:drawlab.db";

fn migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "create parts and characters",
            sql: include_str!("migrations/0001_init.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "store svg of registered parts",
            sql: include_str!("migrations/0002_part_svg.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "add the official character",
            sql: include_str!("migrations/0003_sachi.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "track changes to sync",
            sql: include_str!("migrations/0004_sync.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 5,
            description: "keep reference photos",
            sql: include_str!("migrations/0005_reference_photos.sql"),
            kind: MigrationKind::Up,
        },
    ]
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            tauri_plugin_sql::Builder::new()
                .add_migrations(DB_URL, migrations())
                .build(),
        )
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![sync::sync_ready, sync::sync_configure, sync::sync_post])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
