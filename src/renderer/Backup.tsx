import { t as translateUi } from "./i18n";
import React, { useEffect, useState } from "react";
import { CheckCircle2, CloudUpload, Download, FileKey, LoaderCircle, LogOut, RefreshCw, Upload } from "lucide-react";

type Status = Awaited<ReturnType<typeof window.gcp.backupStatus>>["drive"];
const GUIDE = "https://github.com/cliqueprojeto/GCP-PDF/blob/main/docs/google-drive.md";

/** Interface choices the window keeps (stamps, comment author, readers, panels…). */
export function localChoices(): Record<string, string> {
  const out: Record<string, string> = {};
  try { for (let i = 0; i < localStorage.length; i++) { const key = localStorage.key(i); if (key?.startsWith("gcp.")) out[key] = localStorage.getItem(key) ?? ""; } } catch {}
  return out;
}
function applyLocal(values: Record<string, string>) {
  try { for (const [key, value] of Object.entries(values)) if (key.startsWith("gcp.")) localStorage.setItem(key, value); } catch {}
}
const message = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '[^']+': (Error: )?/, "").replace(/^Error: /, "");
const when = (iso: string) => iso ? new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }) : translateUi("nunca");

/** Keeps this computer and the others in step while Drive sync is on: at start, when the window comes back to
 * the front (at most every 10 minutes) and shortly after signatures change. */
export function useDriveSync() {
  useEffect(() => {
    let last = 0, timer: ReturnType<typeof setTimeout> | undefined, running = false;
    const run = async (force = false) => {
      if (running || (!force && Date.now() - last < 10 * 60_000)) return;
      running = true;
      try {
        const { drive } = await window.gcp.backupStatus();
        if (!drive.available || !drive.connected || !drive.auto) return;
        last = Date.now();
        const result = await window.gcp.driveSync(localChoices());
        applyLocal(result.local);
        window.dispatchEvent(new Event("gcp:signatures-synced"));
      } catch {} finally { running = false; }
    };
    void run(true);
    const focus = () => void run();
    const changed = () => { clearTimeout(timer); timer = setTimeout(() => void run(true), 15_000); };
    window.addEventListener("focus", focus);
    window.addEventListener("gcp:signatures-changed", changed);
    return () => { window.removeEventListener("focus", focus); window.removeEventListener("gcp:signatures-changed", changed); clearTimeout(timer); };
  }, []);
}

export function BackupSettings() {
  const [status, setStatus] = useState<Status | null>(null), [busy, setBusy] = useState(""), [note, setNote] = useState(""), [error, setError] = useState("");
  const [protect, setProtect] = useState(false), [password, setPassword] = useState(""), [restorePassword, setRestorePassword] = useState<{ path: string } | null>(null);
  const refresh = () => window.gcp.backupStatus().then((s) => setStatus(s.drive)).catch((e) => setError(message(e)));
  useEffect(() => { void refresh(); }, []);
  const act = async (label: string, run: () => Promise<string | void>) => {
    setBusy(label); setError(""); setNote("");
    try { const done = await run(); if (done) setNote(done); await refresh(); }
    catch (e) { setError(message(e)); } finally { setBusy(""); }
  };
  const restore = (path?: string, pass?: string) => act("import", async () => {
    const result = await window.gcp.importBackup(localChoices(), pass || undefined, path);
    if (!result) return;
    if ("needsPassword" in result) { setRestorePassword({ path: result.path }); setPassword(""); return; }
    setRestorePassword(null); setPassword("");
    applyLocal(result.local);
    window.dispatchEvent(new Event("gcp:signatures-synced"));
    return `${translateUi("Backup restaurado.")} ${result.signatures} ${translateUi(result.signatures === 1 ? "assinatura disponível." : "assinaturas disponíveis.")} ${translateUi("Algumas preferências da interface aparecem ao reabrir o programa.")}`;
  });
  const spinner = (label: string, icon: React.ReactNode) => busy === label ? <LoaderCircle size={15} className="spin" /> : icon;
  return (
    <>
      <section className="form-section">
        <h3>{translateUi("Backup das suas assinaturas e configurações")}</h3>
        <p className="muted">{translateUi("Um arquivo com as assinaturas digitalizadas, tema, idiomas, cores salvas, dicionário, carimbos personalizados, seu nome nos comentários e as demais preferências. Use para guardar uma cópia ou levar tudo para outro computador. As chaves de IA não vão no arquivo, por segurança.")}</p>
        <label className="check-row"><input type="checkbox" checked={protect} onChange={(e) => setProtect(e.target.checked)} />{" "}{translateUi("Proteger o arquivo com senha")}</label>
        {protect && <label className="field">{translateUi("Senha do backup")}<input type="password" value={password} autoComplete="new-password" onChange={(e) => setPassword(e.target.value)} placeholder={translateUi("Guarde esta senha: sem ela o backup não abre")} /></label>}
        <div className="button-row">
          <button className="button primary" disabled={!!busy || (protect && password.length < 6)} onClick={() => void act("export", async () => { const path = await window.gcp.exportBackup(localChoices(), protect ? password : undefined); return path ? `${translateUi("Backup salvo em")} ${path}` : undefined; })}>{spinner("export", <Download size={15} />)}{" "}{translateUi("Exportar backup…")}</button>
          <button className="button secondary" disabled={!!busy} onClick={() => void restore()}>{spinner("import", <Upload size={15} />)}{" "}{translateUi("Restaurar backup…")}</button>
        </div>
        {protect && password.length > 0 && password.length < 6 && <p className="muted">{translateUi("Use pelo menos 6 caracteres.")}</p>}
        {restorePassword && (
          <div className="inline-form">
            <label className="field">{translateUi("Este backup é protegido. Digite a senha:")}<input type="password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && password) void restore(restorePassword.path, password); }} /></label>
            <div className="button-row"><button className="button primary" disabled={!password || !!busy} onClick={() => void restore(restorePassword.path, password)}>{translateUi("Restaurar")}</button><button className="button secondary" onClick={() => { setRestorePassword(null); setPassword(""); }}>{translateUi("Cancelar")}</button></div>
          </div>
        )}
      </section>
      <section className="form-section">
        <h3>{translateUi("Sincronizar com o Google Drive")}</h3>
        {!status ? <div className="cert-loading"><LoaderCircle className="spin" size={16} />{" "}{translateUi("Carregando…")}</div>
          : !status.available ? <p className="muted">{translateUi("No celular, use Exportar backup e escolha o Google Drive no seletor de arquivos; para trazer as assinaturas de outro aparelho, use Restaurar backup e escolha o arquivo no Drive.")}</p>
          : status.connected ? (
            <>
              <p className="success-note"><CheckCircle2 size={14} />{" "}{translateUi("Conectado como")}{" "}<b>{status.email || translateUi("sua conta Google")}</b>{". "}{translateUi("Última sincronização:")}{" "}{when(status.lastSync)}</p>
              <label className="check-row"><input type="checkbox" checked={status.auto} onChange={(e) => void act("auto", async () => { await window.gcp.driveSetAuto(e.target.checked); })} />{" "}{translateUi("Sincronizar automaticamente (ao abrir o programa e quando as assinaturas mudarem)")}</label>
              <div className="button-row">
                <button className="button primary" disabled={!!busy} onClick={() => void act("sync", async () => { const r = await window.gcp.driveSync(localChoices()); applyLocal(r.local); window.dispatchEvent(new Event("gcp:signatures-synced")); return `${translateUi("Sincronizado.")} ${r.signatures} ${translateUi(r.signatures === 1 ? "assinatura em todos os seus computadores." : "assinaturas em todos os seus computadores.")}`; })}>{spinner("sync", <RefreshCw size={15} />)}{" "}{translateUi("Sincronizar agora")}</button>
                <button className="button secondary" disabled={!!busy} onClick={() => void act("disconnect", async () => { await window.gcp.driveDisconnect(); return translateUi("Google Drive desconectado. Os arquivos que já estão no seu Drive continuam lá."); })}>{spinner("disconnect", <LogOut size={15} />)}{" "}{translateUi("Desconectar")}</button>
              </div>
              <p className="muted">{translateUi("Os dados ficam na pasta GCP-PDF do seu Drive. O GCP-PDF só tem acesso aos arquivos que ele mesmo criou.")}</p>
            </>
          ) : (
            <>
              <p className="muted">{translateUi("Mantenha as assinaturas e as configurações iguais em todos os seus computadores. O GCP-PDF guarda os dados numa pasta GCP-PDF do seu Google Drive e só tem acesso aos arquivos que ele mesmo criou.")}</p>
              {status.configured ? (
                <div className="button-row">
                  <button className="button primary google-button" disabled={!!busy} onClick={() => void act("connect", async () => { const email = await window.gcp.driveConnect(); const r = await window.gcp.driveSync(localChoices()); applyLocal(r.local); window.dispatchEvent(new Event("gcp:signatures-synced")); return `${translateUi("Google Drive conectado")}${email ? ` (${email})` : ""}. ${translateUi("Sincronização concluída.")}`; })}>{spinner("connect", <CloudUpload size={15} />)}{" "}{translateUi("Conectar ao Google Drive")}</button>
                </div>
              ) : <p className="muted">{translateUi("Esta versão do programa não traz o cadastro do Google. Você pode usar o seu próprio, criado de graça em poucos minutos.")}</p>}
              {busy === "connect" && <p className="muted">{translateUi("Conclua o login na página do Google que abriu no navegador.")}</p>}
              <div className="button-row">
                <button className="button secondary" disabled={!!busy} onClick={() => void act("client", async () => (await window.gcp.driveUseClientFile()) ? translateUi("Cadastro do Google carregado. Agora clique em Conectar ao Google Drive.") : undefined)}><FileKey size={15} />{" "}{status.custom ? translateUi("Trocar meu cadastro do Google…") : translateUi("Usar meu cadastro do Google…")}</button>
                {status.custom && <button className="text-button" onClick={() => void act("forget", async () => { await window.gcp.driveForgetClient(); })}>{translateUi("Voltar ao cadastro do programa")}</button>}
                <button className="text-button" onClick={() => void window.gcp.openExternal(GUIDE)}>{translateUi("Passo a passo do cadastro")}</button>
              </div>
            </>
          )}
        {note && <p className="success-note"><CheckCircle2 size={14} />{" "}{note}</p>}
        {error && <p className="quick-error">{error}</p>}
      </section>
    </>
  );
}
