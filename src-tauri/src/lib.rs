mod focus_tracker;

use std::fs;
use std::path::PathBuf;
use tauri::menu::{CheckMenuItem, Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager};

fn vault_file_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
  let dir = app
    .path()
    .app_data_dir()
    .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
  fs::create_dir_all(&dir).map_err(|e| format!("Failed to create app data dir: {e}"))?;
  Ok(dir.join("vault.psvault"))
}

fn app_usage_file_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
  let dir = app
    .path()
    .app_data_dir()
    .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
  fs::create_dir_all(&dir).map_err(|e| format!("Failed to create app data dir: {e}"))?;
  Ok(dir.join("app_usage.json"))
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
fn load_app_usage(app: tauri::AppHandle) -> Result<Option<String>, String> {
  let path = app_usage_file_path(&app)?;
  if !path.exists() {
    return Ok(None);
  }
  let contents = fs::read_to_string(&path).map_err(|e| format!("Failed to read app usage: {e}"))?;
  Ok(Some(contents))
}

#[tauri::command]
fn save_app_usage(app: tauri::AppHandle, data: String) -> Result<(), String> {
  let path = app_usage_file_path(&app)?;
  fs::write(&path, data).map_err(|e| format!("Failed to write app usage: {e}"))?;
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
fn prune_blobs(app: tauri::AppHandle, keep_ids: Vec<String>) -> Result<usize, String> {
  use std::collections::HashSet;
  let keep: HashSet<String> = keep_ids.into_iter().collect();
  let dir = blobs_dir_path(&app)?;
  let mut removed = 0usize;
  if let Ok(entries) = fs::read_dir(&dir) {
    for entry in entries.flatten() {
      let path = entry.path();
      if path.extension().and_then(|e| e.to_str()) == Some("enc") {
        if let Some(stem) = path.file_stem().and_then(|s| s.to_str()) {
          if !keep.contains(stem) && fs::remove_file(&path).is_ok() {
            removed += 1;
          }
        }
      }
    }
  }
  Ok(removed)
}

const AUTOSTART_REG_KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
const AUTOSTART_VAL_NAME: &str = "Personal Space";

#[cfg(target_os = "windows")]
fn is_autostart_enabled() -> bool {
  use std::os::windows::process::CommandExt;
  const CREATE_NO_WINDOW: u32 = 0x08000000;
  std::process::Command::new("reg")
    .args(["query", AUTOSTART_REG_KEY, "/v", AUTOSTART_VAL_NAME])
    .creation_flags(CREATE_NO_WINDOW)
    .output()
    .map(|o| o.status.success())
    .unwrap_or(false)
}

#[cfg(not(target_os = "windows"))]
fn is_autostart_enabled() -> bool {
  false
}

#[cfg(target_os = "windows")]
fn set_autostart_enabled(enable: bool) -> Result<(), String> {
  use std::os::windows::process::CommandExt;
  const CREATE_NO_WINDOW: u32 = 0x08000000;
  if enable {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let exe_str = format!("\"{}\"", exe.to_string_lossy());
    let status = std::process::Command::new("reg")
      .args([
        "add",
        AUTOSTART_REG_KEY,
        "/v",
        AUTOSTART_VAL_NAME,
        "/t",
        "REG_SZ",
        "/d",
        &exe_str,
        "/f",
      ])
      .creation_flags(CREATE_NO_WINDOW)
      .status()
      .map_err(|e| e.to_string())?;
    if !status.success() {
      return Err("Failed to add autostart registry key".to_string());
    }
  } else {
    let _ = std::process::Command::new("reg")
      .args(["delete", AUTOSTART_REG_KEY, "/v", AUTOSTART_VAL_NAME, "/f"])
      .creation_flags(CREATE_NO_WINDOW)
      .status();
  }
  Ok(())
}

#[cfg(not(target_os = "windows"))]
fn set_autostart_enabled(_enable: bool) -> Result<(), String> {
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

#[cfg(target_os = "windows")]
#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct AiEditEventPayload {
  text: String,
  cursor_x: i32,
  cursor_y: i32,
}

#[cfg(target_os = "windows")]
static PREV_AI_HWND: std::sync::atomic::AtomicIsize =
  std::sync::atomic::AtomicIsize::new(0);

#[cfg(target_os = "windows")]
fn make_key_input(vk: u16, flags: u32) -> windows::Win32::UI::Input::KeyboardAndMouse::INPUT {
  use windows::Win32::UI::Input::KeyboardAndMouse::{
    INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS, VIRTUAL_KEY,
  };
  INPUT {
    r#type: INPUT_KEYBOARD,
    Anonymous: INPUT_0 {
      ki: KEYBDINPUT {
        wVk: VIRTUAL_KEY(vk),
        wScan: 0,
        dwFlags: KEYBD_EVENT_FLAGS(flags),
        time: 0,
        dwExtraInfo: 0,
      },
    },
  }
}

#[cfg(target_os = "windows")]
unsafe fn release_hotkey_modifiers(extra_vk: u16) {
  use windows::Win32::UI::Input::KeyboardAndMouse::{
    SendInput, INPUT, KEYEVENTF_KEYUP, VK_LMENU, VK_LSHIFT, VK_MENU, VK_RMENU, VK_RSHIFT,
    VK_SHIFT,
  };
  let flag = KEYEVENTF_KEYUP.0;
  let inputs: [INPUT; 7] = [
    make_key_input(extra_vk, flag),
    make_key_input(VK_SHIFT.0, flag),
    make_key_input(VK_LSHIFT.0, flag),
    make_key_input(VK_RSHIFT.0, flag),
    make_key_input(VK_MENU.0, flag),
    make_key_input(VK_LMENU.0, flag),
    make_key_input(VK_RMENU.0, flag),
  ];
  unsafe {
    let _ = SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
  }
}

#[cfg(target_os = "windows")]
unsafe fn send_ctrl_key(vk_key: u16) {
  use windows::Win32::UI::Input::KeyboardAndMouse::{
    SendInput, INPUT, KEYEVENTF_KEYUP, VK_CONTROL,
  };
  let inputs: [INPUT; 4] = [
    make_key_input(VK_CONTROL.0, 0),
    make_key_input(vk_key, 0),
    make_key_input(vk_key, KEYEVENTF_KEYUP.0),
    make_key_input(VK_CONTROL.0, KEYEVENTF_KEYUP.0),
  ];
  unsafe {
    let _ = SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
  }
}

#[cfg(target_os = "windows")]
unsafe fn read_clipboard_unicode_text() -> Option<String> {
  use windows::Win32::System::DataExchange::{CloseClipboard, GetClipboardData, OpenClipboard};
  use windows::Win32::System::Memory::{GlobalLock, GlobalUnlock};
  const CF_UNICODETEXT: u32 = 13;

  unsafe {
    if OpenClipboard(None).is_err() {
      return None;
    }
    let result = (|| {
      let handle = GetClipboardData(CF_UNICODETEXT).ok()?;
      let hmem = windows::Win32::Foundation::HGLOBAL(handle.0);
      let ptr = GlobalLock(hmem) as *const u16;
      if ptr.is_null() {
        return None;
      }
      let mut len = 0usize;
      while *ptr.add(len) != 0 {
        len += 1;
      }
      let slice = std::slice::from_raw_parts(ptr, len);
      let text = String::from_utf16_lossy(slice);
      let _ = GlobalUnlock(hmem);
      Some(text)
    })();
    let _ = CloseClipboard();
    result
  }
}

#[cfg(target_os = "windows")]
unsafe fn write_clipboard_unicode_text(text: &str) -> Result<(), String> {
  use windows::Win32::System::DataExchange::{
    CloseClipboard, EmptyClipboard, OpenClipboard, SetClipboardData,
  };
  use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
  const CF_UNICODETEXT: u32 = 13;

  let utf16: Vec<u16> = text.encode_utf16().chain(std::iter::once(0)).collect();
  let byte_len = utf16.len() * std::mem::size_of::<u16>();

  unsafe {
    OpenClipboard(None).map_err(|e| e.to_string())?;
    let res = (|| -> Result<(), String> {
      EmptyClipboard().map_err(|e| e.to_string())?;
      let hmem = GlobalAlloc(GMEM_MOVEABLE, byte_len).map_err(|e| e.to_string())?;
      let ptr = GlobalLock(hmem) as *mut u16;
      if ptr.is_null() {
        return Err("GlobalLock failed".into());
      }
      std::ptr::copy_nonoverlapping(utf16.as_ptr(), ptr, utf16.len());
      let _ = GlobalUnlock(hmem);
      SetClipboardData(
        CF_UNICODETEXT,
        Some(windows::Win32::Foundation::HANDLE(hmem.0)),
      )
      .map_err(|e| e.to_string())?;
      Ok(())
    })();
    let _ = CloseClipboard();
    res
  }
}

#[tauri::command]
fn paste_text_to_prev_window(text: String) -> Result<(), String> {
  #[cfg(target_os = "windows")]
  {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::SetForegroundWindow;

    unsafe {
      write_clipboard_unicode_text(&text)?;
      let raw_hwnd = PREV_AI_HWND.load(std::sync::atomic::Ordering::SeqCst);
      if raw_hwnd != 0 {
        let _ = SetForegroundWindow(HWND(raw_hwnd as *mut core::ffi::c_void));
      }
      std::thread::sleep(std::time::Duration::from_millis(75));
      send_ctrl_key(0x56); // 'V'
    }
  }
  #[cfg(not(target_os = "windows"))]
  {
    let _ = text;
  }
  Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .manage(focus_tracker::FocusTrackerState::new())
    .invoke_handler(tauri::generate_handler![
      load_vault,
      save_vault,
      load_app_usage,
      save_app_usage,
      clear_vault,
      save_blob,
      load_blob,
      delete_blob,
      prune_blobs,
      save_backup_as,
      focus_tracker::get_focus_tracker_state,
      focus_tracker::clear_recent_apps,
      focus_tracker::get_system_idle_ms,
      paste_text_to_prev_window
    ])
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      focus_tracker::start_focus_watcher(app.handle().clone());

      #[cfg(target_os = "windows")]
      {
        let hk_handle = app.handle().clone();
        std::thread::spawn(move || {
          use windows::Win32::UI::Input::KeyboardAndMouse::{
            RegisterHotKey, UnregisterHotKey, MOD_ALT, MOD_NOREPEAT, MOD_SHIFT, VK_SPACE,
          };
          use windows::Win32::UI::WindowsAndMessaging::{GetMessageW, MSG, WM_HOTKEY};

          const HOTKEY_ID: i32 = 1;
          const HOTKEY_AI_ID: i32 = 2;
          const HOTKEY_EDIT_ID: i32 = 3;
          unsafe {
            let _ = RegisterHotKey(
              None,
              HOTKEY_ID,
              MOD_ALT | MOD_SHIFT | MOD_NOREPEAT,
              VK_SPACE.0 as u32,
            );
            let _ = RegisterHotKey(
              None,
              HOTKEY_AI_ID,
              MOD_ALT | MOD_SHIFT | MOD_NOREPEAT,
              0x41, // 'A'
            );
            let _ = RegisterHotKey(
              None,
              HOTKEY_EDIT_ID,
              MOD_ALT | MOD_SHIFT | MOD_NOREPEAT,
              0x45, // 'E'
            );
            let mut msg = MSG::default();
            while GetMessageW(&mut msg, None, 0, 0).as_bool() {
              if msg.message == WM_HOTKEY && msg.wParam.0 as i32 == HOTKEY_ID {
                if let Some(win) = hk_handle.get_webview_window("quick-capture") {
                  let is_vis = win.is_visible().unwrap_or(false);
                  let is_foc = win.is_focused().unwrap_or(false);
                  if is_vis && is_foc {
                    let _ = win.hide();
                  } else {
                    let _ = win.show();
                    let _ = win.set_focus();
                    let _ = hk_handle.emit("quick-capture-open", ());
                  }
                }
              } else if msg.message == WM_HOTKEY && msg.wParam.0 as i32 == HOTKEY_AI_ID {
                if let Some(win) = hk_handle.get_webview_window("island") {
                  let is_vis = win.is_visible().unwrap_or(false);
                  let is_foc = win.is_focused().unwrap_or(false);
                  if !(is_vis && is_foc) {
                    let fg = windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow();
                    if !fg.0.is_null() {
                      PREV_AI_HWND.store(fg.0 as isize, std::sync::atomic::Ordering::SeqCst);
                    }
                    let _ = win.show();
                    let _ = win.set_focus();
                  }
                  let _ = hk_handle.emit("island-ai-open", ());
                }
              } else if msg.message == WM_HOTKEY && msg.wParam.0 as i32 == HOTKEY_EDIT_ID {
                let fg = windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow();
                if !fg.0.is_null() {
                  PREV_AI_HWND.store(fg.0 as isize, std::sync::atomic::Ordering::SeqCst);
                }
                release_hotkey_modifiers(0x45);
                std::thread::sleep(std::time::Duration::from_millis(25));
                let seq_before = windows::Win32::System::DataExchange::GetClipboardSequenceNumber();
                send_ctrl_key(0x43); // 'C'
                for _ in 0..12 {
                  std::thread::sleep(std::time::Duration::from_millis(15));
                  if windows::Win32::System::DataExchange::GetClipboardSequenceNumber() != seq_before {
                    break;
                  }
                }
                let captured = read_clipboard_unicode_text().unwrap_or_default();
                let mut cursor_pt = windows::Win32::Foundation::POINT::default();
                let _ = windows::Win32::UI::WindowsAndMessaging::GetCursorPos(&mut cursor_pt);
                if let Some(win) = hk_handle.get_webview_window("island") {
                  let _ = win.show();
                  let _ = win.set_focus();
                  let _ = hk_handle.emit(
                    "island-ai-edit",
                    AiEditEventPayload {
                      text: captured,
                      cursor_x: cursor_pt.x,
                      cursor_y: cursor_pt.y,
                    },
                  );
                }
              }
            }
            let _ = UnregisterHotKey(None, HOTKEY_ID);
            let _ = UnregisterHotKey(None, HOTKEY_AI_ID);
            let _ = UnregisterHotKey(None, HOTKEY_EDIT_ID);
          }
        });
      }

      let show_item = MenuItem::with_id(app, "show", "Открыть Personal Space", true, None::<&str>)?;
      let autostart_item = CheckMenuItem::with_id(
        app,
        "autostart",
        "Запускать с Windows",
        true,
        is_autostart_enabled(),
        None::<&str>,
      )?;
      let quit_item = MenuItem::with_id(app, "quit", "Выход", true, None::<&str>)?;
      let tray_menu = Menu::with_items(app, &[&show_item, &autostart_item, &quit_item])?;

      let autostart_handle = autostart_item.clone();
      let mut tray_builder = TrayIconBuilder::new()
        .menu(&tray_menu)
        .tooltip("Personal Space")
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, event| match event.id.as_ref() {
          "show" => {
            if let Some(win) = app.get_webview_window("main") {
              let _ = win.unminimize();
              let _ = win.show();
              let _ = win.set_focus();
            }
          }
          "autostart" => {
            let next = !is_autostart_enabled();
            if set_autostart_enabled(next).is_ok() {
              let _ = autostart_handle.set_checked(next);
            }
          }
          "quit" => {
            app.exit(0);
          }
          _ => {}
        })
        .on_tray_icon_event(|tray, event| {
          if let TrayIconEvent::Click {
            button: MouseButton::Left,
            button_state: MouseButtonState::Up,
            ..
          } = event
          {
            let app = tray.app_handle();
            if let Some(win) = app.get_webview_window("main") {
              let _ = win.unminimize();
              let _ = win.show();
              let _ = win.set_focus();
            }
          }
        });

      if let Some(icon) = app.default_window_icon().cloned() {
        tray_builder = tray_builder.icon(icon);
      }
      tray_builder.build(app)?;

      Ok(())
    })
    .on_window_event(|window, event| {
      if window.label() == "main" {
        if let tauri::WindowEvent::CloseRequested { api, .. } = event {
          api.prevent_close();
          let _ = window.hide();
        }
      } else if window.label() == "island" || window.label() == "quick-capture" {
        if let tauri::WindowEvent::CloseRequested { api, .. } = event {
          api.prevent_close();
          let _ = window.hide();
        }
      }
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
