use std::fs;
use std::path::PathBuf;

/// Cria a pasta onde os agentes do Benjamim trabalham para a Natty, com a personalidade
/// dela em AGENTS.md (Codex/OpenCode) e CLAUDE.md (Claude Code). Devolve o caminho absoluto.
#[tauri::command]
fn preparar_cerebro(pasta: Option<String>, instrucoes: String) -> Result<String, String> {
    let dir = match pasta.filter(|p| !p.trim().is_empty()) {
        Some(p) => PathBuf::from(p),
        None => std::env::home_dir()
            .ok_or("não achei a pasta pessoal")?
            .join(".natty-fit")
            .join("cerebro"),
    };
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    for nome in ["AGENTS.md", "CLAUDE.md"] {
        fs::write(dir.join(nome), &instrucoes).map_err(|e| e.to_string())?;
    }
    Ok(dir.to_string_lossy().into_owned())
}

// Ponto de entrada compartilhado entre desktop e mobile.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![preparar_cerebro])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o Natty Fit");
}
