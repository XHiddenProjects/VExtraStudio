//! Shared helpers for the optional integrations (AI singer, Blender, …): a log that outlives the integration's own folder,
//! readable sizes, update look-ups and a deletion that copes with Windows ("access denied": running programs, read-only files,
//! long paths). No Tauri dependency, so it can be tested on its own.

use crate::singer::{hide, Prog};
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
    process::Command,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

/// 1536 -> "1.5 KB", 15.5 GB … (binary units, one decimal from GB up)
pub fn fmt_bytes(n: u64) -> String {
    const K: f64 = 1024.0;
    let f = n as f64;
    if f >= K * K * K { format!("{:.1} GB", f / (K * K * K)) } else if f >= K * K { format!("{} MB", (f / (K * K)).round() as u64) } else if f >= K { format!("{} KB", (f / K).round() as u64) } else { format!("{} B", n) }
}

pub fn log_dir(base: &Path) -> PathBuf {
    base.join("logs")
}
pub fn log_file(base: &Path, id: &str) -> PathBuf {
    log_dir(base).join(format!("{}.log", id.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-').collect::<String>()))
}
fn stamp() -> String {
    let s = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0) % 86_400;
    format!("{:02}:{:02}:{:02}", s / 3600, (s / 60) % 60, s % 60)
}
/// appends one line (kept below ~400 KB: the older half is dropped)
pub fn log(base: &Path, id: &str, line: &str) {
    let f = log_file(base, id);
    let _ = fs::create_dir_all(log_dir(base));
    if fs::metadata(&f).map(|m| m.len() > 400_000).unwrap_or(false) {
        if let Ok(t) = fs::read_to_string(&f) { let cut = t.len() / 2; let keep = t.get(cut..).unwrap_or(""); let _ = fs::write(&f, keep.split_once('\n').map(|x| x.1).unwrap_or(keep)); }
    }
    if let Ok(mut h) = fs::OpenOptions::new().create(true).append(true).open(&f) { let _ = writeln!(h, "[{}] {}", stamp(), line.replace(['\r', '\n'], " ")); }
}
/// the last `lines` lines of a text file ("" when missing)
pub fn tail(p: &Path, lines: usize) -> String {
    let t = fs::read(p).map(|b| String::from_utf8_lossy(&b[b.len().saturating_sub(120_000)..]).to_string()).unwrap_or_default();
    let v: Vec<&str> = t.lines().collect();
    v[v.len().saturating_sub(lines)..].join("\n")
}
pub fn clear_log(base: &Path, id: &str) {
    let _ = fs::remove_file(log_file(base, id));
}

/// extended-length path on Windows so deep Python/model folders do not hit the 260-character limit
fn lp(p: &Path) -> PathBuf {
    #[cfg(windows)]
    {
        let s = p.to_string_lossy();
        if p.is_absolute() && !s.starts_with(r"\\?\") { return PathBuf::from(format!(r"\\?\{}", s)); }
    }
    p.to_path_buf()
}

/// stops programs that run from inside `d` (the singing bridge, Python, a Blender we started) – they would lock their own files
pub fn stop_programs_in(d: &Path) -> usize {
    #[cfg(windows)]
    {
        let dir = d.to_string_lossy().replace('\'', "''");
        let script = format!("$n=0; Get-Process | Where-Object {{ $_.Path -and $_.Path.StartsWith('{}', [StringComparison]::OrdinalIgnoreCase) }} | ForEach-Object {{ try {{ Stop-Process -Id $_.Id -Force -ErrorAction Stop; $n++ }} catch {{}} }}; Write-Output $n", dir);
        let mut c = Command::new("powershell");
        c.args(["-NoProfile", "-NonInteractive", "-Command", &script]);
        hide(&mut c);
        if let Ok(o) = c.output() { return String::from_utf8_lossy(&o.stdout).trim().parse().unwrap_or(0); }
        0
    }
    #[cfg(not(windows))]
    {
        let mut c = Command::new("pkill");
        c.arg("-f").arg(d.to_string_lossy().to_string());
        hide(&mut c);
        let _ = c.status();
        0
    }
}

fn rm_one(p: &Path, dir: bool) -> Result<(), String> {
    let q = lp(p);
    let mut last = String::new();
    for i in 0..6u64 {
        let r = if dir { fs::remove_dir(&q) } else { fs::remove_file(&q).or_else(|e| if q.is_dir() { fs::remove_dir(&q) } else { Err(e) }) };
        match r {
            Ok(_) => return Ok(()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(()),
            Err(e) => {
                last = e.to_string();
                if let Ok(m) = fs::symlink_metadata(&q) { let mut perm = m.permissions(); #[allow(clippy::permissions_set_readonly_false)] perm.set_readonly(false); let _ = fs::set_permissions(&q, perm); }
                std::thread::sleep(Duration::from_millis(150 * (i + 1)));
            }
        }
    }
    Err(last)
}

fn walk(d: &Path, files: &mut Vec<PathBuf>, dirs: &mut Vec<PathBuf>) {
    let Ok(rd) = fs::read_dir(lp(d)) else { return };
    for e in rd.flatten() {
        let p = e.path();
        let is_dir = fs::symlink_metadata(&p).map(|m| m.is_dir() && !m.file_type().is_symlink()).unwrap_or(false);
        if is_dir { walk(&p, files, dirs); dirs.push(p); } else { files.push(p); }
    }
}

/// Deletes a folder file by file with progress and log lines. Stops running programs first, clears read-only flags, retries,
/// and – if something is still locked – moves the folder aside so the integration is gone right now and the rest is swept up
/// the next time the app starts (`sweep`).
pub fn remove_tree(_base: &Path, _id: &str, d: &Path, progress: &dyn Fn(Prog), say: &dyn Fn(&str)) -> Result<(), String> {
    let p = |pct: u8, msg: &str| progress(Prog { step: "remove".into(), pct, msg: msg.into() });
    if !d.exists() { say("Nothing to remove."); return Ok(()); }
    p(1, "Stopping programs that use these files…");
    let n = stop_programs_in(d);
    say(&format!("Stopped {} running program(s) that used {}", n, d.display()));
    if n > 0 { std::thread::sleep(Duration::from_millis(600)); }
    p(3, "Counting files…");
    let (mut files, mut dirs) = (Vec::new(), Vec::new());
    walk(d, &mut files, &mut dirs);
    let total = files.len() + dirs.len() + 1;
    say(&format!("Removing {} files in {} folders", files.len(), dirs.len() + 1));
    let (mut done, mut failed, mut shown) = (0usize, Vec::<(PathBuf, String)>::new(), 0usize);
    let tick = |done: usize| (5 + done * 94 / total.max(1)).min(99) as u8;
    for f in &files {
        if let Err(e) = rm_one(f, false) { if shown < 25 { say(&format!("Could not delete {} ({})", f.display(), e)); shown += 1; } failed.push((f.clone(), e)); }
        done += 1;
        if done % 250 == 0 { p(tick(done), &format!("Deleting files… {} of {}", done, total)); }
    }
    dirs.sort_by_key(|x| std::cmp::Reverse(x.as_os_str().len()));
    for x in &dirs {
        let _ = rm_one(x, true);
        done += 1;
        if done % 250 == 0 { p(tick(done), &format!("Deleting folders… {} of {}", done, total)); }
    }
    let _ = rm_one(d, true);
    if !d.exists() { p(100, "Removed."); say("Removed completely."); return Ok(()); }
    // something is still held: move the folder aside
    let aside = d.with_file_name(format!("{}.removing-{}", d.file_name().and_then(|n| n.to_str()).unwrap_or("x"), SystemTime::now().duration_since(UNIX_EPOCH).map(|t| t.as_secs()).unwrap_or(0)));
    if fs::rename(lp(d), lp(&aside)).is_ok() {
        say(&format!("{} file(s) are still in use by Windows or a security program. The folder was moved aside ({}) and will be deleted the next time Vextra Studio starts.", failed.len(), aside.display()));
        p(100, "Removed (a few locked files are cleaned up at the next start).");
        return Ok(());
    }
    let first = failed.first().map(|(f, e)| format!("{} – {}", f.display(), e)).unwrap_or_default();
    say(&format!("Access denied: {}", first));
    Err(format!("Windows would not let go of {} file(s), for example {}. Close any program that uses them (a running Blender or Python window, an antivirus scan) and press Uninstall again.", failed.len().max(1), first))
}

/// deletes folders left aside by `remove_tree` (call at start-up, in the background)
pub fn sweep(base: &Path) {
    if let Ok(rd) = fs::read_dir(base) {
        for e in rd.flatten() {
            let p = e.path();
            if p.is_dir() && p.file_name().and_then(|n| n.to_str()).map(|n| n.contains(".removing-")).unwrap_or(false) {
                let (mut f, mut d) = (Vec::new(), Vec::new());
                walk(&p, &mut f, &mut d);
                for x in &f { let _ = rm_one(x, false); }
                d.sort_by_key(|x| std::cmp::Reverse(x.as_os_str().len()));
                for x in &d { let _ = rm_one(x, true); }
                let _ = rm_one(&p, true);
            }
        }
    }
}

/// small text GET (update look-ups); None when offline
pub fn http_text(url: &str) -> Option<String> {
    let agent = ureq::AgentBuilder::new().timeout_connect(Duration::from_secs(8)).timeout_read(Duration::from_secs(12)).user_agent("VextraStudio").build();
    agent.get(url).call().ok()?.into_string().ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn sizes() {
        assert_eq!(fmt_bytes(500), "500 B");
        assert_eq!(fmt_bytes(350 * 1024 * 1024), "350 MB");
        assert_eq!(fmt_bytes(1024 * 1024 * 1024 + 1024 * 1024 * 512), "1.5 GB");
    }
    #[test]
    fn removes_readonly_tree_with_progress() {
        let b = std::env::temp_dir().join(format!("vx-integ-{}", std::process::id()));
        let d = b.join("x");
        fs::create_dir_all(d.join("a/b")).unwrap();
        for i in 0..10 { fs::write(d.join(format!("a/b/f{}", i)), "x").unwrap(); }
        let mut perm = fs::metadata(d.join("a/b/f1")).unwrap().permissions(); perm.set_readonly(true); fs::set_permissions(d.join("a/b/f1"), perm).unwrap();
        let seen = std::cell::Cell::new(0u8);
        remove_tree(&b, "t", &d, &|p| seen.set(p.pct), &|l| log(&b, "t", l)).unwrap();
        assert!(!d.exists()); assert_eq!(seen.get(), 100);
        assert!(tail(&log_file(&b, "t"), 5).contains("Removed completely"));
        let _ = fs::remove_dir_all(&b);
    }
}
