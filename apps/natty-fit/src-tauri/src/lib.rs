//! Lado nativo da Natty: liga o Benjamim (cérebro) sozinho, sem o usuário abrir terminal.
//!
//! - O servidor do Benjamim vem embutido em `recursos/benjamim.mjs` e roda com o Node do sistema.
//! - A configuração é da Natty (`~/.natty-fit/benjamim.json`): porta própria, origem do app liberada,
//!   só a pasta `~/.natty-fit` permitida e só os agentes encontrados nesta máquina.
//! - O token é aleatório a cada início e só o app conhece.

use serde::Serialize;
use std::fs;
use std::net::TcpStream;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{Manager, RunEvent, State};

const PORTA: u16 = 7788;

#[derive(Default)]
struct Cerebro(Mutex<Option<(Child, StatusIa)>>);

#[derive(Serialize, Clone)]
struct Agente { id: String, label: String, instalado: bool, dica: String }

#[derive(Serialize, Clone)]
struct StatusIa {
    ok: bool,
    url: String,
    token: String,
    pasta: String,
    node: Option<String>,
    agentes: Vec<Agente>,
    erro: Option<String>,
}

fn casa() -> Result<PathBuf, String> {
    std::env::home_dir().ok_or_else(|| "não achei a pasta pessoal".into())
}

/// PATH de um app aberto pelo menu costuma ser curto; junta os lugares onde CLIs costumam ficar.
fn path_ampliado(casa: &Path) -> String {
    let mut dirs: Vec<PathBuf> = [".local/bin", ".opencode/bin", ".npm-global/bin", ".bun/bin", ".volta/bin", ".cargo/bin", ".deno/bin"]
        .iter().map(|d| casa.join(d)).collect();
    if let Ok(nvm) = fs::read_dir(casa.join(".nvm/versions/node")) {
        let mut v: Vec<PathBuf> = nvm.flatten().map(|e| e.path().join("bin")).collect();
        v.sort();
        dirs.extend(v.into_iter().rev());
    }
    dirs.extend(["/usr/local/bin", "/opt/homebrew/bin", "/usr/bin", "/bin"].iter().map(PathBuf::from));
    let atual = std::env::var("PATH").unwrap_or_default();
    let mut partes: Vec<String> = atual.split(':').filter(|s| !s.is_empty()).map(String::from).collect();
    for d in dirs { let s = d.to_string_lossy().into_owned(); if !partes.contains(&s) { partes.push(s); } }
    partes.join(":")
}

fn achar(exe: &str, path: &str) -> Option<PathBuf> {
    path.split(':').map(|d| Path::new(d).join(exe)).find(|p| p.is_file())
}

fn token() -> Result<String, String> {
    let mut b = [0u8; 24];
    getrandom::fill(&mut b).map_err(|e| e.to_string())?;
    Ok(b.iter().map(|x| format!("{x:02x}")).collect())
}

/// Agentes que o Benjamim sabe usar, se estiverem instalados aqui.
fn agentes(path: &str) -> (Vec<Agente>, Vec<serde_json::Value>) {
    let npx = achar("npx", path).is_some();
    let lista = [
        ("claude", "Claude Code", achar("claude", path).is_some() && npx, "npx", vec!["-y", "@agentclientprotocol/claude-agent-acp@0.113.0"],
         "Instale o Claude Code (claude.ai/code) e faça login uma vez com `claude`."),
        ("codex", "Codex", achar("codex", path).is_some() && npx, "npx", vec!["-y", "@agentclientprotocol/codex-acp@2.12.1"],
         "Instale o Codex (`npm i -g @openai/codex`) e faça login com `codex login`."),
        ("opencode", "OpenCode", achar("opencode", path).is_some(), "opencode", vec!["acp"],
         "Instale o OpenCode (opencode.ai) e faça login com `opencode auth login`."),
    ];
    let mut info = vec![];
    let mut cfg = vec![];
    for (id, label, ok, cmd, args, dica) in lista {
        info.push(Agente { id: id.into(), label: label.into(), instalado: ok, dica: dica.into() });
        if ok { cfg.push(serde_json::json!({ "id": id, "label": label, "kind": "acp", "command": cmd, "args": args })); }
    }
    (info, cfg)
}

fn preparar_pasta(dir: &Path, instrucoes: &str) -> Result<(), String> {
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    for nome in ["AGENTS.md", "CLAUDE.md"] { fs::write(dir.join(nome), instrucoes).map_err(|e| e.to_string())?; }
    Ok(())
}

/// Cria a pasta do cérebro com a personalidade (usado também no modo manual).
#[tauri::command]
fn preparar_cerebro(pasta: Option<String>, instrucoes: String) -> Result<String, String> {
    let dir = match pasta.filter(|p| !p.trim().is_empty()) { Some(p) => PathBuf::from(p), None => casa()?.join(".natty-fit/cerebro") };
    preparar_pasta(&dir, &instrucoes)?;
    Ok(dir.to_string_lossy().into_owned())
}

/// Liga o Benjamim embutido (ou devolve o que já está ligado).
#[tauri::command]
fn ligar_ia(app: tauri::AppHandle, estado: State<Cerebro>, instrucoes: String) -> Result<StatusIa, String> {
    let mut guarda = estado.0.lock().map_err(|e| e.to_string())?;
    if let Some((filho, st)) = guarda.as_mut() {
        if filho.try_wait().map_err(|e| e.to_string())?.is_none() { return Ok(st.clone()); }
    }
    *guarda = None;
    let oficial = app.path().resolve("recursos/benjamim.mjs", tauri::path::BaseDirectory::Resource).ok();
    let script = oficial.filter(|p| p.is_file()).unwrap_or_else(achar_script);
    let (filho, st) = iniciar(&script, &instrucoes)?;
    if let Some(f) = filho { *guarda = Some((f, st.clone())); }
    Ok(st)
}

fn iniciar(script: &Path, instrucoes: &str) -> Result<(Option<Child>, StatusIa), String> {
    let casa = casa()?;
    let base = casa.join(".natty-fit");
    let pasta = base.join("cerebro");
    preparar_pasta(&pasta, instrucoes)?;
    let path = path_ampliado(&casa);
    let (info, cfg_agentes) = agentes(&path);
    let mut st = StatusIa {
        ok: false, url: format!("http://127.0.0.1:{PORTA}"), token: String::new(),
        pasta: pasta.to_string_lossy().into_owned(), node: None, agentes: info, erro: None,
    };
    let Some(node) = achar("node", &path) else {
        st.erro = Some("Preciso do Node.js 22 ou mais novo (nodejs.org) para ligar a IA.".into());
        return Ok((None, st));
    };
    st.node = Some(node.to_string_lossy().into_owned());
    if cfg_agentes.is_empty() {
        st.erro = Some("Não achei nenhum agente de IA instalado. Instale um da lista e ligue de novo.".into());
        return Ok((None, st));
    }
    if !script.is_file() { st.erro = Some(format!("O Benjamim não veio junto com este app ({}).", script.display())); return Ok((None, st)); }

    let config = serde_json::json!({
        "server": {
            "host": "127.0.0.1", "port": PORTA,
            "allowedRoots": [base.to_string_lossy()],
            "allowedOrigins": ["http://localhost:*", "http://127.0.0.1:*", "tauri://localhost", "http://tauri.localhost", "https://tauri.localhost"]
        },
        "agents": cfg_agentes
    });
    let arq = base.join("benjamim.json");
    // Um Benjamim de uma execução anterior (app fechado à força) segura a porta com o token velho.
    // Sem isso, o app acharia "porta aberta = ok" e falaria com ele usando o token novo: IA muda.
    encerrar_orfaos(&base, &arq);
    if !porta_livre(Duration::from_secs(4)) {
        st.erro = Some(format!("A porta {PORTA} está ocupada por outro programa. Feche-o e ligue a IA de novo."));
        return Ok((None, st));
    }
    fs::write(&arq, serde_json::to_string_pretty(&config).unwrap()).map_err(|e| e.to_string())?;
    st.token = token()?;
    let log = fs::File::create(base.join("benjamim.log")).map_err(|e| e.to_string())?;
    let mut filho = Command::new(&node)
        .arg(script).arg("dev").arg("--config").arg(&arq).arg("--port").arg(PORTA.to_string())
        .env("PATH", &path).env("BENJAMIM_TOKEN", &st.token).env("BENJAMIM_HOME", base.join("benjamim"))
        .stdin(Stdio::null()).stdout(log.try_clone().map_err(|e| e.to_string())?).stderr(log)
        .spawn().map_err(|e| format!("não consegui iniciar o Benjamim: {e}"))?;
    let _ = fs::write(base.join("benjamim.pid"), filho.id().to_string());

    // espera a porta abrir (até 10 s)
    let inicio = Instant::now();
    while TcpStream::connect(("127.0.0.1", PORTA)).is_err() {
        if inicio.elapsed() > Duration::from_secs(10) || matches!(filho.try_wait(), Ok(Some(_))) {
            parar(&mut filho);
            st.erro = Some("O Benjamim não iniciou. Detalhes em ~/.natty-fit/benjamim.log".into());
            return Ok((None, st));
        }
        std::thread::sleep(Duration::from_millis(150));
    }
    // a porta estava livre antes; ainda assim, confirma que quem abriu foi o nosso processo
    std::thread::sleep(Duration::from_millis(200));
    if !matches!(filho.try_wait(), Ok(None)) {
        st.erro = Some("O Benjamim fechou logo depois de abrir. Detalhes em ~/.natty-fit/benjamim.log".into());
        return Ok((None, st));
    }
    st.ok = true;
    Ok((Some(filho), st))
}

fn porta_livre(espera: Duration) -> bool {
    let inicio = Instant::now();
    loop {
        if TcpStream::connect(("127.0.0.1", PORTA)).is_err() { return true; }
        if inicio.elapsed() > espera { return false; }
        std::thread::sleep(Duration::from_millis(150));
    }
}

/// Encerra Benjamins que a Natty abriu antes e ficaram para trás (pid salvo + varredura no /proc).
fn encerrar_orfaos(base: &Path, config: &Path) {
    let mut pids: Vec<u32> = fs::read_to_string(base.join("benjamim.pid")).ok()
        .and_then(|s| s.trim().parse().ok()).into_iter().collect();
    let cfg = config.to_string_lossy();
    if let Ok(dir) = fs::read_dir("/proc") {
        for e in dir.flatten() {
            let Some(pid) = e.file_name().to_str().and_then(|n| n.parse::<u32>().ok()) else { continue };
            let Ok(cmd) = fs::read(e.path().join("cmdline")) else { continue };
            let cmd = String::from_utf8_lossy(&cmd).replace('\0', " ");
            if cmd.contains("benjamim.mjs") && cmd.contains(cfg.as_ref()) && !pids.contains(&pid) { pids.push(pid); }
        }
    }
    for pid in pids {
        // só mata se ainda for um Benjamim (o pid pode ter sido reaproveitado)
        let cmd = fs::read(format!("/proc/{pid}/cmdline")).map(|c| String::from_utf8_lossy(&c).into_owned()).unwrap_or_default();
        if cfg!(target_os = "linux") && !cmd.contains("benjamim.mjs") { continue; }
        #[cfg(unix)]
        { let _ = Command::new("kill").arg("-TERM").arg(pid.to_string()).status(); }
    }
    let _ = fs::remove_file(base.join("benjamim.pid"));
}

/// Procura o benjamim.mjs nos lugares em que os instaladores (rpm, deb, AppImage, cópia manual) o colocam.
fn achar_script() -> PathBuf {
    let exe = std::env::current_exe().unwrap_or_default();
    let dir = exe.parent().map(Path::to_path_buf).unwrap_or_default();
    let mut c = vec![dir.join("recursos/benjamim.mjs"), dir.join("../lib/Natty Fit/recursos/benjamim.mjs"), dir.join("../lib/natty-fit/recursos/benjamim.mjs")];
    if let Ok(appdir) = std::env::var("APPDIR") { c.push(PathBuf::from(appdir).join("usr/lib/Natty Fit/recursos/benjamim.mjs")); }
    c.push(PathBuf::from("/usr/lib/Natty Fit/recursos/benjamim.mjs"));
    c.iter().find(|p| p.is_file()).cloned().unwrap_or_else(|| c[0].clone())
}

/// `natty-fit --diagnostico-ia`: liga a IA, mostra o status em JSON e desliga. Para suporte.
fn diagnostico() -> ! {
    let script = achar_script();
    let segundos: u64 = std::env::args().skip_while(|a| a != "--diagnostico-ia").nth(1).and_then(|s| s.parse().ok()).unwrap_or(0);
    match iniciar(&script, "# Natty Fit (diagnóstico)") {
        Ok((filho, st)) => {
            println!("{}", serde_json::to_string_pretty(&st).unwrap());
            if let Some(mut f) = filho { std::thread::sleep(Duration::from_secs(segundos)); parar(&mut f); }
            std::process::exit(if st.ok { 0 } else { 1 });
        }
        Err(e) => { eprintln!("erro: {e}"); std::process::exit(2); }
    }
}

fn parar(filho: &mut Child) {
    // SIGTERM primeiro, para o Benjamim encerrar os agentes que ele abriu
    #[cfg(unix)]
    { let _ = Command::new("kill").arg("-TERM").arg(filho.id().to_string()).status(); }
    let inicio = Instant::now();
    while inicio.elapsed() < Duration::from_secs(3) {
        if let Ok(Some(_)) = filho.try_wait() { return; }
        std::thread::sleep(Duration::from_millis(100));
    }
    let _ = filho.kill();
}

#[tauri::command]
fn desligar_ia(estado: State<Cerebro>) -> Result<(), String> {
    if let Some((mut filho, _)) = estado.0.lock().map_err(|e| e.to_string())?.take() { parar(&mut filho); }
    Ok(())
}

// Ponto de entrada compartilhado entre desktop e mobile.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    if std::env::args().any(|a| a == "--diagnostico-ia") { diagnostico(); }
    tauri::Builder::default()
        // Banco de dados da pessoa (SQLite). O esquema é criado e atualizado pelo próprio app (armazem-sql.ts).
        .plugin(tauri_plugin_sql::Builder::default().build())
        .manage(Cerebro::default())
        .invoke_handler(tauri::generate_handler![preparar_cerebro, ligar_ia, desligar_ia])
        .build(tauri::generate_context!())
        .expect("erro ao iniciar o Natty Fit")
        .run(|app, evento| {
            if let RunEvent::Exit = evento {
                if let Some(estado) = app.try_state::<Cerebro>() {
                    if let Ok(mut g) = estado.0.lock() { if let Some((mut filho, _)) = g.take() { parar(&mut filho); } }
                }
            }
        });
}
