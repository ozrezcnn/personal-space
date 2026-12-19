use std::fs;
use std::path::PathBuf;
use tauri::Manager;

fn vault_file_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
  let dir = app
    .path()
    .app_data_dir()
    .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
  fs::create_dir_all(&dir).map_err(|e| format!("Failed to create app data dir: {e}"))?;
  Ok(dir.join("vault.psvault"))
}

fn blobs_dir_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
  let dir = app
    .path()
    .app_data_dir()
    .map_err(|e| format!("Failed to resolve app data dir: {e}"))?
    .join("blobs");
  fs::create_dir_all(&dir).map_err(|e| format!("Failed to create blobs dir: {e}"))?;
  Ok(dir)
}

fn sanitize_blob_id(id: &str) -> Result<&str, String> {
  if id.is_empty()
    || !id
      .chars()
      .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
  {
    return Err("Invalid blob id".to_string());
  }
  Ok(id)
}

#[tauri::command]
fn load_vault(app: tauri::AppHandle) -> Result<Option<String>, String> {
  let path = vault_file_path(&app)?;
  if !path.exists() {
    return Ok(None);
  }
  let contents = fs::read_to_string(&path).map_err(|e| format!("Failed to read vault: {e}"))?;
  Ok(Some(contents))
}

#[tauri::command]
fn save_vault(app: tauri::AppHandle, data: String) -> Result<(), String> {
  let path = vault_file_path(&app)?;
  fs::write(&path, data).map_err(|e| format!("Failed to write vault: {e}"))?;
  Ok(())
}

#[tauri::command]
fn clear_vault(app: tauri::AppHandle) -> Result<(), String> {
  let path = vault_file_path(&app)?;
  if path.exists() {
    fs::remove_file(&path).map_err(|e| format!("Failed to remove vault: {e}"))?;
  }
  let blobs = blobs_dir_path(&app)?;
  if blobs.exists() {
    let _ = fs::remove_dir_all(&blobs);
  }
  Ok(())
}

#[tauri::command]
fn save_blob(app: tauri::AppHandle, id: String, data: Vec<u8>) -> Result<(), String> {
  let safe_id = sanitize_blob_id(&id)?;
  let path = blobs_dir_path(&app)?.join(format!("{safe_id}.enc"));
  fs::write(&path, data).map_err(|e| format!("Failed to write blob: {e}"))?;
  Ok(())
}

#[tauri::command]
fn load_blob(app: tauri::AppHandle, id: String) -> Result<Option<Vec<u8>>, String> {
  let safe_id = sanitize_blob_id(&id)?;
  let path = blobs_dir_path(&app)?.join(format!("{safe_id}.enc"));
  if !path.exists() {
    return Ok(None);
  }
  let bytes = fs::read(&path).map_err(|e| format!("Failed to read blob: {e}"))?;
  Ok(Some(bytes))
}

#[tauri::command]
fn delete_blob(app: tauri::AppHandle, id: String) -> Result<(), String> {
  let safe_id = sanitize_blob_id(&id)?;
  let path = blobs_dir_path(&app)?.join(format!("{safe_id}.enc"));
  if path.exists() {
    let _ = fs::remove_file(&path);
  }
  Ok(())
}

#[tauri::command]
fn save_backup_as(default_name: String, data: String) -> Result<Option<String>, String> {
  let picked = rfd::FileDialog::new()
    .set_file_name(&default_name)
    .add_filter("Personal Space Vault", &["psvault", "json"])
    .save_file();

  match picked {
    Some(path) => {
      fs::write(&path, data).map_err(|e| format!("Failed to save backup: {e}"))?;
      Ok(Some(path.to_string_lossy().to_string()))
    }
    None => Ok(None),
  }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .invoke_handler(tauri::generate_handler![
      load_vault,
      save_vault,
      clear_vault,
      save_blob,
      load_blob,
      delete_blob,
      save_backup_as
    ])
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
