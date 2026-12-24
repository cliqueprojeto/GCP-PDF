//! The editing engine of GCP-PDF on iPhone and iPad.
//!
//! iOS does not let an app start other programs, so the two PdfCraft commands the shared engine uses
//! (`mcp --root DIR` and `run --script FILE --root DIR --report`) run here on threads of the app, with the
//! same arguments, the same input and the same output as `pdfcraft-cli` on the computer. Each run plays the
//! part of a process: it has an input the app writes to, an output reported through a callback and an exit code.

use std::collections::{HashMap, VecDeque};
use std::ffi::{CStr, c_char};
use std::io::{BufReader, Read, Write};
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, LazyLock, Mutex, PoisonError};

use pdfcraft_automation::{Automation, Content};
use serde_json::{Value, json};

/// Kinds of event: 1 = output, 2 = error text, 3 = exit (the code, as text).
pub type Callback = extern "C" fn(id: i32, kind: i32, data: *const u8, length: usize);

const OUT: i32 = 1;
const ERR: i32 = 2;
const EXIT: i32 = 3;
/// PDF structures nest deeply; the computer's main thread has this much too.
const STACK: usize = 16 * 1024 * 1024;

#[derive(Default)]
struct Pending {
    bytes: VecDeque<u8>,
    closed: bool,
}

struct Run {
    input: Mutex<Pending>,
    ready: Condvar,
    /// Set when the app gave up on this run: a thread cannot be killed, so it is left to end by itself, silent.
    abandoned: AtomicBool,
}

static RUNS: LazyLock<Mutex<HashMap<i32, Arc<Run>>>> = LazyLock::new(Mutex::default);

fn lock<T>(mutex: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

struct Input(Arc<Run>);
impl Read for Input {
    fn read(&mut self, buffer: &mut [u8]) -> std::io::Result<usize> {
        let mut pending = lock(&self.0.input);
        while pending.bytes.is_empty() && !pending.closed {
            pending = self.0.ready.wait(pending).unwrap_or_else(PoisonError::into_inner);
        }
        pending.bytes.read(buffer)
    }
}

struct Output {
    id: i32,
    kind: i32,
    run: Arc<Run>,
    emit: Callback,
    line: Vec<u8>,
}
impl Write for Output {
    fn write(&mut self, bytes: &[u8]) -> std::io::Result<usize> {
        self.line.extend_from_slice(bytes);
        Ok(bytes.len())
    }
    /// Whole messages only: the text that reaches the app is never cut in the middle of a character.
    fn flush(&mut self) -> std::io::Result<()> {
        if self.run.abandoned.load(Ordering::Acquire) {
            return Err(std::io::ErrorKind::BrokenPipe.into());
        }
        if !self.line.is_empty() {
            (self.emit)(self.id, self.kind, self.line.as_ptr(), self.line.len());
            self.line.clear();
        }
        Ok(())
    }
}

fn option<'a>(args: &'a [String], name: &str) -> Option<&'a str> {
    args.iter().position(|a| a == name).and_then(|at| args.get(at + 1)).map(String::as_str)
}

fn automation(args: &[String]) -> Result<Automation, String> {
    match option(args, "--root") {
        Some(root) => Automation::new().with_root(root).map_err(|e| format!("--root {root}: {e}")),
        None => Err("--root is required".into()),
    }
}

/// `pdfcraft-cli run --script FILE --report`: one JSON document with the outcome of every step.
fn script(args: &[String], out: &mut Output) -> Result<(), String> {
    let mut auto = automation(args)?;
    let file = option(args, "--script").ok_or("run: --script is required")?;
    let text = std::fs::read_to_string(file).map_err(|e| format!("{file}: {e}"))?;
    let steps: Vec<Value> = serde_json::from_str(&text).map_err(|e| format!("{file}: {e}"))?;
    let mut report = Vec::with_capacity(steps.len());
    let mut failure: Option<String> = None;
    for (i, step) in steps.iter().enumerate() {
        let (n, tool) = (i + 1, step["tool"].as_str());
        if failure.is_some() {
            report.push(json!({ "step": n, "tool": tool, "status": "skipped" }));
            continue;
        }
        let outcome = match tool {
            None => Err(format!("step {n}: missing \"tool\"")),
            Some(name) => auto.call(name, &step["args"]).map_err(|e| format!("step {n} ({name}): {e}")).and_then(|content| {
                content
                    .into_iter()
                    .map(|c| match c {
                        Content::Json(value) => Ok(value),
                        Content::Png { data, width, height } => match step["out"].as_str() {
                            Some(path) => auto
                                .write_output(path, &data)
                                .map(|p| json!({ "image": p.to_string_lossy(), "width": width, "height": height }))
                                .map_err(|e| format!("step {n} ({name}): {e}")),
                            None => Ok(json!({ "image": "png", "width": width, "height": height, "bytes": data.len() })),
                        },
                    })
                    .collect::<Result<Vec<_>, _>>()
            }),
        };
        match outcome {
            Ok(result) => report.push(json!({ "step": n, "tool": tool, "status": "ok", "result": result })),
            Err(message) => {
                report.push(json!({ "step": n, "tool": tool, "status": "error", "error": message }));
                failure = Some(message);
            }
        }
    }
    let document = json!({ "ok": failure.is_none(), "steps": report });
    writeln!(out, "{document}").and_then(|()| out.flush()).map_err(|e| e.to_string())?;
    failure.map_or(Ok(()), Err)
}

fn command(args: &[String], run: &Arc<Run>, out: &mut Output) -> Result<(), String> {
    match args.first().map(String::as_str) {
        Some("mcp") => pdfcraft_automation::mcp::McpServer::new(automation(args)?)
            .serve(BufReader::new(Input(run.clone())), out)
            .map_err(|e| e.to_string()),
        Some("run") => script(args, out),
        other => Err(format!("unknown command {other:?}")),
    }
}

/// Starts a run. `args` is a JSON array of strings. Returns false when it could not start.
///
/// # Safety
/// `args` must be a valid NUL-terminated string; `emit` must stay callable from any thread.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn gcp_engine_start(id: i32, args: *const c_char, emit: Callback) -> bool {
    if args.is_null() {
        return false;
    }
    // SAFETY: the caller passes a valid C string, read before returning.
    let text = unsafe { CStr::from_ptr(args) };
    let Some(args) = text.to_str().ok().and_then(|t| serde_json::from_str::<Vec<String>>(t).ok()) else { return false };
    let run = Arc::new(Run { input: Mutex::default(), ready: Condvar::new(), abandoned: AtomicBool::new(false) });
    lock(&RUNS).insert(id, run.clone());
    let work = move || {
        let sink = |kind| Output { id, kind, run: run.clone(), emit, line: Vec::new() };
        let result = catch_unwind(AssertUnwindSafe(|| command(&args, &run, &mut sink(OUT))));
        lock(&RUNS).remove(&id);
        let code = match result {
            Ok(Ok(())) => 0,
            Ok(Err(message)) => {
                let mut err = sink(ERR);
                let _ = writeln!(err, "pdfcraft: {message}").and_then(|()| err.flush());
                1
            }
            Err(_) => 101,
        };
        // An abandoned run already reported its end.
        if !run.abandoned.swap(true, Ordering::AcqRel) {
            exit(id, code, emit);
        }
    };
    if std::thread::Builder::new().name(format!("gcp-engine-{id}")).stack_size(STACK).spawn(work).is_err() {
        lock(&RUNS).remove(&id);
        return false;
    }
    true
}

fn exit(id: i32, code: i32, emit: Callback) {
    let text = code.to_string();
    emit(id, EXIT, text.as_ptr(), text.len());
}

/// Appends to the input of a run. Returns false when it already ended.
///
/// # Safety
/// `data` must point to `length` readable bytes.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn gcp_engine_write(id: i32, data: *const u8, length: usize) -> bool {
    let Some(run) = lock(&RUNS).get(&id).cloned() else { return false };
    if length > 0 && !data.is_null() {
        // SAFETY: the caller guarantees `length` readable bytes, copied before returning.
        lock(&run.input).bytes.extend(unsafe { std::slice::from_raw_parts(data, length) });
        run.ready.notify_all();
    }
    true
}

/// Closes the input of a run: the server ends after answering what it already received.
#[unsafe(no_mangle)]
pub extern "C" fn gcp_engine_close(id: i32) {
    if let Some(run) = lock(&RUNS).get(&id).cloned() {
        lock(&run.input).closed = true;
        run.ready.notify_all();
    }
}

/// Gives up on a run: it reports its end now and says nothing more, even if a step is still finishing.
#[unsafe(no_mangle)]
pub extern "C" fn gcp_engine_kill(id: i32, emit: Callback) {
    let Some(run) = lock(&RUNS).remove(&id) else { return };
    let mut pending = lock(&run.input);
    pending.bytes.clear();
    pending.closed = true;
    drop(pending);
    run.ready.notify_all();
    if !run.abandoned.swap(true, Ordering::AcqRel) {
        exit(id, 143, emit);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc::{Receiver, Sender, channel};
    use std::time::Duration;

    static EVENTS: LazyLock<Mutex<HashMap<i32, Sender<(i32, String)>>>> = LazyLock::new(Mutex::default);
    extern "C" fn collect(id: i32, kind: i32, data: *const u8, length: usize) {
        let text = String::from_utf8(unsafe { std::slice::from_raw_parts(data, length) }.to_vec()).unwrap();
        if let Some(sender) = lock(&EVENTS).get(&id) {
            let _ = sender.send((kind, text));
        }
    }
    fn start(id: i32, args: &[&str]) -> Receiver<(i32, String)> {
        let (sender, receiver) = channel();
        lock(&EVENTS).insert(id, sender);
        let args = std::ffi::CString::new(serde_json::to_string(args).unwrap()).unwrap();
        assert!(unsafe { gcp_engine_start(id, args.as_ptr(), collect) });
        receiver
    }
    fn next(events: &Receiver<(i32, String)>) -> (i32, String) {
        events.recv_timeout(Duration::from_secs(20)).unwrap()
    }

    #[test]
    fn serves_and_ends_when_the_input_closes() {
        let root = std::env::temp_dir();
        let events = start(1, &["mcp", "--root", root.to_str().unwrap()]);
        for id in 1..=2 {
            let line = format!("{{\"jsonrpc\":\"2.0\",\"id\":{id},\"method\":\"ping\"}}\n");
            // In two pieces: a request may arrive split.
            for piece in [&line[..9], &line[9..]] {
                assert!(unsafe { gcp_engine_write(1, piece.as_ptr(), piece.len()) });
            }
            let (kind, text) = next(&events);
            assert_eq!(kind, OUT);
            assert_eq!(serde_json::from_str::<Value>(&text).unwrap()["id"], id);
        }
        gcp_engine_close(1);
        assert_eq!(next(&events), (EXIT, "0".into()));
        assert!(!unsafe { gcp_engine_write(1, b"x".as_ptr(), 1) });
    }

    #[test]
    fn reports_a_failing_script() {
        let root = std::env::temp_dir().join(format!("gcp-engine-{}", std::process::id()));
        std::fs::create_dir_all(&root).unwrap();
        let file = root.join("steps.json");
        std::fs::write(&file, r#"[{"tool":"doc_open","args":{"path":"falta.pdf"}},{"tool":"doc_save","args":{"doc":1}}]"#).unwrap();
        let events = start(2, &["run", "--script", file.to_str().unwrap(), "--root", root.to_str().unwrap(), "--report"]);
        let (kind, text) = next(&events);
        let report: Value = serde_json::from_str(&text).unwrap();
        assert_eq!((kind, report["ok"].clone()), (OUT, json!(false)));
        assert_eq!(report["steps"][1]["status"], "skipped");
        assert_eq!(next(&events).0, ERR);
        assert_eq!(next(&events), (EXIT, "1".into()));
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_killed_run_ends_once_and_stays_silent() {
        let events = start(3, &["mcp", "--root", std::env::temp_dir().to_str().unwrap()]);
        gcp_engine_kill(3, collect);
        assert_eq!(next(&events), (EXIT, "143".into()));
        assert!(events.recv_timeout(Duration::from_millis(300)).is_err());
    }
}
