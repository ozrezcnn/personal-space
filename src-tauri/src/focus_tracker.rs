use serde::Serialize;
use std::collections::VecDeque;
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};

const MAX_RECENT_APPS: usize = 15;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ActiveAppInfo {
  pub process_name: String,
  pub title: String,
  pub url: String,
  pub last_seen_at: u64,
}

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct FocusTrackerSnapshot {
  pub current: Option<ActiveAppInfo>,
  pub recent: Vec<ActiveAppInfo>,
}

pub struct FocusTrackerState {
  pub inner: Mutex<FocusTrackerInner>,
}

#[derive(Default)]
pub struct FocusTrackerInner {
  pub current: Option<ActiveAppInfo>,
  pub recent: VecDeque<ActiveAppInfo>,
}

impl FocusTrackerState {
  pub fn new() -> Self {
    Self {
      inner: Mutex::new(FocusTrackerInner::default()),
    }
  }

  pub fn snapshot(&self) -> FocusTrackerSnapshot {
    let guard = self.inner.lock().unwrap_or_else(|e| e.into_inner());
    FocusTrackerSnapshot {
      current: guard.current.clone(),
      recent: guard.recent.iter().cloned().collect(),
    }
  }
}

fn now_ms() -> u64 {
  SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map(|d| d.as_millis() as u64)
    .unwrap_or(0)
}

#[cfg(target_os = "windows")]
fn is_browser_process(process_name: &str) -> bool {
  matches!(
    process_name,
    "chrome.exe"
      | "msedge.exe"
      | "brave.exe"
      | "opera.exe"
      | "vivaldi.exe"
      | "yandex.exe"
      | "browser.exe"
      | "firefox.exe"
      | "zen.exe"
  )
}

#[cfg(target_os = "windows")]
unsafe fn extract_url_from_element(
  el: &windows::Win32::UI::Accessibility::IUIAutomationElement,
) -> Option<String> {
  use windows::Win32::UI::Accessibility::{IUIAutomationValuePattern, UIA_ValuePatternId};

  let pattern_unk = unsafe { el.GetCurrentPattern(UIA_ValuePatternId) }.ok()?;
  let val_pattern: IUIAutomationValuePattern =
    windows::core::Interface::cast(&pattern_unk).ok()?;
  let bstr = unsafe { val_pattern.CurrentValue() }.ok()?;
  let val = bstr.to_string();
  let trimmed = val.trim();
  if trimmed.is_empty() || trimmed.contains(' ') {
    return None;
  }
  if trimmed.contains("://")
    || trimmed.contains("localhost")
    || trimmed.contains("127.0.0.1")
    || trimmed.contains('.')
  {
    Some(trimmed.to_string())
  } else {
    None
  }
}

#[cfg(target_os = "windows")]
unsafe fn is_address_bar_name(name: &str) -> bool {
  let lower = name.to_lowercase();
  lower.contains("address")
    || lower.contains("адрес")
    || lower.contains("urlbar")
    || lower.contains("location bar")
    || lower.contains("строка адреса")
}

#[cfg(target_os = "windows")]
unsafe fn read_browser_url(
  automation: &windows::Win32::UI::Accessibility::IUIAutomation,
  hwnd: windows::Win32::Foundation::HWND,
) -> Option<String> {
  use windows::Win32::System::Variant::VARIANT;
  use windows::Win32::UI::Accessibility::{
    TreeScope_Descendants, UIA_AutomationIdPropertyId, UIA_ClassNamePropertyId,
    UIA_ControlTypePropertyId, UIA_EditControlTypeId,
  };

  let root = unsafe { automation.ElementFromHandle(hwnd) }.ok()?;

  // 1. Gecko browsers (Firefox, Zen Browser, etc.): #urlbar-input
  let urlbar_id = VARIANT::from("urlbar-input");
  if let Ok(cond) = unsafe {
    automation.CreatePropertyCondition(UIA_AutomationIdPropertyId, &urlbar_id)
  } {
    if let Ok(el) = unsafe { root.FindFirst(TreeScope_Descendants, &cond) } {
      return unsafe { extract_url_from_element(&el) };
    }
  }

  // 2. Chromium browsers (Chrome, Edge, Brave, Opera, Vivaldi, Yandex): OmniboxViewViews
  let omnibox_cls = VARIANT::from("OmniboxViewViews");
  if let Ok(cond) = unsafe {
    automation.CreatePropertyCondition(UIA_ClassNamePropertyId, &omnibox_cls)
  } {
    if let Ok(el) = unsafe { root.FindFirst(TreeScope_Descendants, &cond) } {
      return unsafe { extract_url_from_element(&el) };
    }
  }

  // 3. Fallback: only accept on-screen Edit controls whose Name clearly identifies an address bar
  let prop_val = VARIANT::from(UIA_EditControlTypeId.0 as i32);
  let cond = unsafe {
    automation.CreatePropertyCondition(UIA_ControlTypePropertyId, &prop_val)
  }
  .ok()?;

  let found = unsafe { root.FindAll(TreeScope_Descendants, &cond) }.ok()?;
  let len = unsafe { found.Length() }.ok()?;

  for i in 0..len.min(40) {
    let Ok(el) = (unsafe { found.GetElement(i) }) else {
      continue;
    };
    let is_offscreen = unsafe { el.CurrentIsOffscreen() }
      .ok()
      .map(|b| b.as_bool())
      .unwrap_or(false);
    if is_offscreen {
      continue;
    }
    let name = unsafe { el.CurrentName() }
      .ok()
      .map(|b| b.to_string())
      .unwrap_or_default();
    if unsafe { is_address_bar_name(&name) } {
      if let Some(url) = unsafe { extract_url_from_element(&el) } {
        return Some(url);
      }
    }
  }

  None
}

#[cfg(target_os = "windows")]
fn read_foreground_app(
  automation: Option<&windows::Win32::UI::Accessibility::IUIAutomation>,
) -> Option<ActiveAppInfo> {
  use std::path::Path;
  use windows::core::PWSTR;
  use windows::Win32::Foundation::CloseHandle;
  use windows::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
    PROCESS_QUERY_LIMITED_INFORMATION,
  };
  use windows::Win32::UI::WindowsAndMessaging::{
    GetForegroundWindow, GetWindowTextW, GetWindowThreadProcessId,
  };

  unsafe {
    let hwnd = GetForegroundWindow();
    if hwnd.is_invalid() || hwnd.0.is_null() {
      return None;
    }

    let mut pid: u32 = 0;
    GetWindowThreadProcessId(hwnd, Some(&mut pid));
    if pid == 0 {
      return None;
    }

    let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
    let mut path_buf = [0u16; 1024];
    let mut path_len = path_buf.len() as u32;
    let query_ok = QueryFullProcessImageNameW(
      handle,
      PROCESS_NAME_WIN32,
      PWSTR(path_buf.as_mut_ptr()),
      &mut path_len,
    )
    .is_ok();
    let _ = CloseHandle(handle);

    if !query_ok || path_len == 0 {
      return None;
    }

    let full_path = String::from_utf16_lossy(&path_buf[..path_len as usize]);
    let process_name = Path::new(&full_path)
      .file_name()
      .and_then(|s| s.to_str())
      .map(|s| s.to_lowercase())
      .filter(|s| !s.is_empty())?;

    let mut title_buf = [0u16; 512];
    let title_len = GetWindowTextW(hwnd, &mut title_buf);
    let title = if title_len > 0 {
      String::from_utf16_lossy(&title_buf[..title_len as usize])
        .trim()
        .to_string()
    } else {
      String::new()
    };

    let url = if is_browser_process(&process_name) {
      automation
        .and_then(|uia| read_browser_url(uia, hwnd))
        .unwrap_or_default()
    } else {
      String::new()
    };

    Some(ActiveAppInfo {
      process_name,
      title,
      url,
      last_seen_at: now_ms(),
    })
  }
}

#[cfg(not(target_os = "windows"))]
fn read_foreground_app() -> Option<ActiveAppInfo> {
  None
}

pub fn start_focus_watcher(app: AppHandle) {
  std::thread::spawn(move || {
    #[cfg(target_os = "windows")]
    let automation = unsafe {
      use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CLSCTX_INPROC_SERVER,
        COINIT_APARTMENTTHREADED,
      };
      use windows::Win32::UI::Accessibility::{CUIAutomation, IUIAutomation};
      let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
      CoCreateInstance::<_, IUIAutomation>(&CUIAutomation, None, CLSCTX_INPROC_SERVER).ok()
    };

    let mut last_proc = String::new();
    let mut last_title = String::new();
    let mut last_url = String::new();

    loop {
      #[cfg(target_os = "windows")]
      let current_info = read_foreground_app(automation.as_ref());
      #[cfg(not(target_os = "windows"))]
      let current_info = read_foreground_app();

      if let Some(info) = current_info {
        let changed = info.process_name != last_proc
          || info.title != last_title
          || info.url != last_url;

        if changed {
          last_proc = info.process_name.clone();
          last_title = info.title.clone();
          last_url = info.url.clone();

          let state = app.state::<FocusTrackerState>();
          let snapshot = {
            let mut guard = state.inner.lock().unwrap_or_else(|e| e.into_inner());
            guard.current = Some(info.clone());

            // Deduplicate by (process_name, title) so different chats/tabs appear in the 15-item list
            if let Some(pos) = guard.recent.iter().position(|r| {
              r.process_name == info.process_name && r.title == info.title
            }) {
              guard.recent.remove(pos);
            }
            guard.recent.push_front(info);
            while guard.recent.len() > MAX_RECENT_APPS {
              guard.recent.pop_back();
            }

            FocusTrackerSnapshot {
              current: guard.current.clone(),
              recent: guard.recent.iter().cloned().collect(),
            }
          };

          let _ = app.emit("foreground-app-changed", snapshot);
        }
      }

      std::thread::sleep(Duration::from_millis(750));
    }
  });
}

#[tauri::command]
pub fn get_focus_tracker_state(
  state: tauri::State<'_, FocusTrackerState>,
) -> FocusTrackerSnapshot {
  state.snapshot()
}

#[tauri::command]
pub fn clear_recent_apps(
  app: AppHandle,
  state: tauri::State<'_, FocusTrackerState>,
) -> FocusTrackerSnapshot {
  let snapshot = {
    let mut guard = state.inner.lock().unwrap_or_else(|e| e.into_inner());
    guard.recent.clear();
    if let Some(cur) = guard.current.clone() {
      guard.recent.push_front(cur);
    }
    FocusTrackerSnapshot {
      current: guard.current.clone(),
      recent: guard.recent.iter().cloned().collect(),
    }
  };
  let _ = app.emit("foreground-app-changed", &snapshot);
  snapshot
}

#[tauri::command]
pub fn get_system_idle_ms() -> u64 {
  #[cfg(target_os = "windows")]
  unsafe {
    use windows::Win32::System::SystemInformation::GetTickCount;
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
    let mut info = LASTINPUTINFO {
      cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32,
      dwTime: 0,
    };
    if GetLastInputInfo(&mut info).as_bool() {
      let now = GetTickCount();
      return now.wrapping_sub(info.dwTime) as u64;
    }
    0
  }
  #[cfg(not(target_os = "windows"))]
  0
}
