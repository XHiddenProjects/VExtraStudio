// Generates `builtin.rs`: embeds every plugin (.js) and theme (.json) from ../plugins/<id>/ and ../themes/<id>/ into the executable.
// The .md files (readme, add-on pages) and the pictures that sit next to them are for the website and are not embedded.
use std::{env, fs, path::Path};

fn main() {
    let manifest = env::var("CARGO_MANIFEST_DIR").unwrap();
    let out = env::var("OUT_DIR").unwrap();
    let mut code = String::new();
    for kind in ["plugins", "themes"] {
        let want = if kind == "plugins" { ".js" } else { ".json" };
        let dir = Path::new(&manifest).join("..").join(kind);
        println!("cargo:rerun-if-changed={}", dir.display());
        code.push_str(&format!("pub const {}: &[(&str, &str)] = &[\n", kind.to_uppercase()));
        // every plugin / theme has its own folder (plugins/<id>/<id>.js); a file directly in plugins/ is still taken
        let mut found: Vec<(String, std::path::PathBuf)> = Vec::new();
        if let Ok(rd) = fs::read_dir(&dir) {
            for e in rd.flatten() {
                let p = e.path();
                let name = e.file_name().into_string().unwrap_or_default();
                if name.starts_with('.') {
                    continue;
                }
                if p.is_dir() {
                    if let Ok(inner) = fs::read_dir(&p) {
                        for f in inner.flatten() {
                            let n = f.file_name().into_string().unwrap_or_default();
                            if n.ends_with(want) && !n.starts_with('.') && f.path().is_file() {
                                found.push((n, f.path()));
                            }
                        }
                    }
                } else if name.ends_with(want) {
                    found.push((name, p));
                }
            }
        }
        found.sort();
        for (n, p) in found {
            let p = p.canonicalize().unwrap();
            code.push_str(&format!("    ({:?}, include_str!({:?})),\n", n, p.to_string_lossy().replace('\\', "/")));
        }
        code.push_str("];\n");
    }
    fs::write(Path::new(&out).join("builtin.rs"), code).unwrap();
    tauri_build::build();
}
