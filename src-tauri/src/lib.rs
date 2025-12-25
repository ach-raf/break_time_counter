use tauri_plugin_sql::{Migration, MigrationKind};

// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

// Rust commands for timestamp calculations using chrono
#[tauri::command]
fn calculate_elapsed_seconds(start_time: String) -> Result<u64, String> {
    use chrono::{DateTime, Utc};

    let start: DateTime<Utc> = start_time
        .parse()
        .map_err(|e| format!("Failed to parse start time: {}", e))?;

    let now = Utc::now();
    let duration = now.signed_duration_since(start);

    Ok(duration.num_seconds().max(0) as u64)
}

#[tauri::command]
fn get_current_utc_timestamp() -> String {
    use chrono::Utc;
    Utc::now().to_rfc3339()
}

#[tauri::command]
fn parse_and_calculate_duration(start: String, end: String) -> Result<u64, String> {
    use chrono::{DateTime, Utc};

    let start_time: DateTime<Utc> = start
        .parse()
        .map_err(|e| format!("Failed to parse start time: {}", e))?;

    let end_time: DateTime<Utc> = end
        .parse()
        .map_err(|e| format!("Failed to parse end time: {}", e))?;

    let duration = end_time.signed_duration_since(start_time);

    Ok(duration.num_seconds().max(0) as u64)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let migrations = vec![
        Migration {
            version: 1,
            description: "create_initial_tables",
            sql: r#"
                CREATE TABLE IF NOT EXISTS break_sessions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    start_time TEXT NOT NULL,
                    end_time TEXT,
                    duration_seconds INTEGER,
                    date TEXT NOT NULL
                );
                
                CREATE TABLE IF NOT EXISTS daily_totals (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    date TEXT NOT NULL UNIQUE,
                    total_seconds INTEGER NOT NULL DEFAULT 0,
                    session_count INTEGER NOT NULL DEFAULT 0
                );
                
                CREATE INDEX IF NOT EXISTS idx_break_sessions_date ON break_sessions(date);
                CREATE INDEX IF NOT EXISTS idx_break_sessions_start_time ON break_sessions(start_time);
            "#,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "create_work_day_sessions_table",
            sql: r#"
                CREATE TABLE IF NOT EXISTS work_day_sessions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    start_time TEXT NOT NULL,
                    date TEXT NOT NULL UNIQUE
                );
                
                CREATE INDEX IF NOT EXISTS idx_work_day_sessions_date ON work_day_sessions(date);
            "#,
            kind: MigrationKind::Up,
        },
    ];

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:break_counter.db", migrations)
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            greet,
            calculate_elapsed_seconds,
            get_current_utc_timestamp,
            parse_and_calculate_duration
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
