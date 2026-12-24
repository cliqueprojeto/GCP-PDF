import React, { useEffect, useState } from "react";
import { Bell, Camera, Check, FolderOpen, Settings } from "lucide-react";
import { t as translateUi } from "./i18n";
import { Modal } from "./Dialogs";
import { mobileShell, type MobilePermission } from "./MobileChrome";

const ABOUT = {
  camera: { icon: Camera, name: "Câmera", use: "Para digitalizar documentos com a câmera." },
  notifications: { icon: Bell, name: "Notificações", use: "Para avisar quando sair uma versão nova." },
} as const;

/** One button per permission: it asks, or opens the app's own page in the system settings once it was refused. */
export function PermissionList() {
  const permissions = mobileShell()?.permissions, [list, setList] = useState<MobilePermission[]>([]);
  useEffect(() => {
    if (!permissions) return;
    const refresh = () => void permissions.list().then(setList).catch(() => {});
    refresh();
    return permissions.changed(refresh);
  }, []);
  if (!permissions) return null;
  return (
    <ul className="permission-list">
      <li><span className="permission-icon"><FolderOpen size={20} /></span><div><strong>{translateUi("Arquivos")}</strong><small>{translateUi("O sistema libera cada arquivo ou pasta que você escolher.")}</small></div><span className="permission-done"><Check size={16} />{translateUi("Pronto")}</span></li>
      {list.map(({ id, state }) => { const { icon: Icon, name, use } = ABOUT[id]; return (
        <li key={id}>
          <span className="permission-icon"><Icon size={20} /></span>
          <div><strong>{translateUi(name)}</strong><small>{translateUi(use)}</small></div>
          {state === "granted" ? <span className="permission-done"><Check size={16} />{translateUi("Permitido")}</span>
            : <button className="button primary" onClick={() => void permissions.ask(id)}>{state === "denied" ? <><Settings size={15} />{translateUi("Abrir Ajustes")}</> : translateUi("Permitir")}</button>}
        </li>
      ); })}
    </ul>
  );
}
export function PermissionSettings() {
  if (!mobileShell()?.permissions) return null;
  return <section className="form-section"><h3>{translateUi("Permissões")}</h3><PermissionList /></section>;
}

const SEEN = "gcp.permissions-seen";
/** Shown once, on the first start on an iPhone or iPad. */
export function PermissionWelcome() {
  const [open, setOpen] = useState(() => !!mobileShell()?.permissions && localStorage.getItem(SEEN) !== "1");
  if (!open) return null;
  const close = () => { localStorage.setItem(SEEN, "1"); setOpen(false); };
  return (
    <Modal title={translateUi("Tudo pronto em poucos toques")} description={translateUi("Libere o que quiser usar. Dá para mudar depois em Configurações.")} onClose={close}>
      <PermissionList />
      <div className="modal-footer"><button className="button primary" onClick={close}>{translateUi("Começar a usar")}</button></div>
    </Modal>
  );
}
