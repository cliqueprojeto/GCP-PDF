import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FilePlus2,
  Layers,
  LoaderCircle,
  RefreshCw,
  RotateCw,
  ScanLine,
  Shuffle,
  Trash2,
  Usb,
  Wifi,
  Wrench,
} from 'lucide-react';
import { Modal } from './Dialogs';
import { DeviceDiagnosticsModal } from './DeviceDiagnosticsModal';
import {
  PAPER_SIZES,
  interleaveDuplexPages,
  isDuplexSource,
  isFeederSource,
  type BlankOptions,
  type ScanOptions,
  type ScanPage,
  type ScannerCapabilities,
  type ScannerDevice,
} from '../shared/scanner';
import type { DocumentInfo } from '../shared/types';
import './Scan.css';
import { t } from './i18n';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function NewPdfDialog({ onClose }: { onClose: () => void }) {
  const [o, set] = useState<BlankOptions>({ paper: 'A4', landscape: false, pages: 1 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <Modal
      className="new-pdf-modal"
      title={t('Criar um PDF')}
      description={t('Comece com páginas em branco. Você poderá adicionar mais páginas em Organizar.')}
      onClose={() => !busy && onClose()}
    >
      <div className="scan-fields">
        <label className="field">
          {t('Papel')}
          <select value={o.paper} onChange={(e) => set({ ...o, paper: e.target.value as BlankOptions['paper'] })}>
            {Object.entries(PAPER_SIZES).map(([key, size]) => (
              <option key={key} value={key}>
                {key} · {size.join(' × ')} mm
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {t('Orientação')}
          <select value={String(o.landscape)} onChange={(e) => set({ ...o, landscape: e.target.value === 'true' })}>
            <option value="false">{t('Retrato')}</option>
            <option value="true">{t('Paisagem')}</option>
          </select>
        </label>
        <label className="field">
          {t('Páginas')}
          <input type="number" min={1} max={500} value={o.pages} onChange={(e) => set({ ...o, pages: Number(e.target.value) })} />
        </label>
      </div>
      {error && (
        <p role="alert" className="scan-error">
          {error}
        </p>
      )}
      <div className="modal-footer">
        <button className="button secondary" disabled={busy} onClick={onClose}>
          {t('Cancelar')}
        </button>
        <button
          className="button primary"
          disabled={busy || !Number.isInteger(o.pages) || o.pages < 1 || o.pages > 500}
          onClick={async () => {
            setBusy(true);
            try {
              await window.gcp.newDocument(o);
              onClose();
            } catch (e) {
              setError(message(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <FilePlus2 size={16} /> {t('Criar PDF')}
        </button>
      </div>
    </Modal>
  );
}

type Preview = ScanPage & { rotation: number };
const scanColors: Record<ScanOptions['color'], string> = {
  color: 'Colorido',
  gray: 'Tons de cinza',
  bw: 'Preto e branco',
};

export function ScanDialog({
  doc,
  index,
  onClose,
  onError,
}: {
  doc?: DocumentInfo;
  index: number;
  onClose: () => void;
  onError: (error: unknown) => void;
}) {
  const [devices, setDevices] = useState<ScannerDevice[]>([]);
  const [caps, setCaps] = useState<ScannerCapabilities | null>(null);
  const [o, set] = useState<ScanOptions>({
    device: '',
    source: '',
    dpi: 300,
    color: 'color',
    paper: 'A4',
    nativeUi: false,
    ocr: true,
    batch: true,
  });
  const [pages, setPages] = useState<Preview[]>([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [closing, setClosing] = useState(false);
  const [insert, setInsert] = useState(false);
  const [showDiag, setShowDiag] = useState(false);
  const mounted = useRef(true);
  const request = useRef(0);
  const [inventoryVersion, setInventoryVersion] = useState(0);

  async function refresh() {
    setBusy('Procurando scanners…');
    setError('');
    try {
      const list = await window.gcp.listScanners();
      if (mounted.current) {
        setDevices(list);
        setInventoryVersion((version) => version + 1);
        set((v) => ({ ...v, device: list.some((d) => d.id === v.device) ? v.device : list[0]?.id ?? '' }));
      }
    } catch (e) {
      if (mounted.current) setError(message(e));
    } finally {
      if (mounted.current) setBusy('');
    }
  }

  useEffect(() => {
    mounted.current = true;
    void refresh();
    void window.gcp.scannedPages().then((list) => {
      if (mounted.current) setPages(list.map((p) => ({ ...p, rotation: 0 })));
    });
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const id = ++request.current;
    setCaps(null);
    if (!o.device) return;
    setBusy('Consultando o driver…');
    void window.gcp
      .scannerCapabilities(o.device)
      .then((c) => {
        if (mounted.current && id === request.current) {
          setCaps(c);
          const nextSource = c.sources[0] ?? '';
          set((v) => ({
            ...v,
            source: nextSource,
            color: c.colors && !c.colors.includes(v.color) ? c.colors[0] ?? v.color : v.color,
            nativeUi: false,
            batch: isFeederSource(nextSource),
          }));
        }
      })
      .catch((e) => {
        if (mounted.current && id === request.current) setError(message(e));
      })
      .finally(() => {
        if (mounted.current && id === request.current) setBusy('');
      });
  }, [o.device, inventoryVersion]);

  async function selectSource(source: string) {
    setBusy('Consultando o driver…');
    setError('');
    try {
      const next = await window.gcp.scannerCapabilities(o.device, source);
      if (mounted.current) {
        setCaps(next);
        set((v) => ({
          ...v,
          source,
          batch: isFeederSource(source) ? (v.batch ?? true) : false,
          color: next.colors && !next.colors.includes(v.color) ? next.colors[0] ?? v.color : v.color,
        }));
      }
    } catch (e) {
      if (mounted.current) setError(message(e));
    } finally {
      if (mounted.current) setBusy('');
    }
  }

  useEffect(
    () =>
      window.gcp.onAction((action) => {
        if (action.startsWith('progress:')) setStatus(action.slice(9));
      }),
    [],
  );

  const close = () => {
    if (busy) return;
    if (pages.length) setClosing(true);
    else onClose();
  };

  async function acquire() {
    setBusy('Digitalizando…');
    setError('');
    try {
      await window.gcp.scanPages(o);
    } catch (e) {
      setError(message(e));
    } finally {
      try {
        const list = await window.gcp.scannedPages();
        setPages((old) => [
          ...old.filter((p) => list.some((v) => v.id === p.id)),
          ...list.filter((p) => !old.some((v) => v.id === p.id)).map((p) => ({ ...p, rotation: 0 })),
        ]);
      } catch (e) {
        setError(message(e));
      }
      setBusy('');
      setStatus('');
    }
  }

  function move(at: number, delta: number) {
    setPages((old) => {
      const copy = [...old];
      [copy[at], copy[at + delta]] = [copy[at + delta]!, copy[at]!];
      return copy;
    });
  }

  const activeDevice = devices.find((d) => d.id === o.device);
  const feederActive = isFeederSource(o.source);
  const duplexActive = isDuplexSource(o.source);

  return (
    <>
      <Modal
        className="scan-modal"
        title="Digitalizar para PDF"
        description="Digitalização local (USB e Wi-Fi) • lote contínuo, frente e verso e revisão antes de salvar"
        onClose={close}
        wide
      >
        <div className="scan-layout">
          <section className="scan-settings" aria-label="Configuração do scanner">
            <div className="scan-device-card">
              <div className="scan-device-header">
                <span>{t('Scanner USB, Wi-Fi ou multifuncional')}</span>
              </div>
              <div className="scan-device">
                <select
                  aria-label="Scanner USB, Wi-Fi ou multifuncional"
                  disabled={!!busy}
                  value={o.device}
                  onChange={(e) => set({ ...o, device: e.target.value })}
                >
                  <option value="">{t('Selecione um scanner')}</option>
                  {devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <button
                  className="icon-button"
                  aria-label="Atualizar scanners"
                  title="Atualizar scanners"
                  disabled={!!busy}
                  onClick={() => void refresh()}
                >
                  <RefreshCw size={15} className={busy === 'Procurando scanners…' ? 'spin' : ''} />
                </button>
              </div>

              {activeDevice && (
                <div className="scan-badges">
                  <span className="scan-badge">
                    {activeDevice.transport === 'network' ? <Wifi size={11} /> : <Usb size={11} />}
                    {activeDevice.transport === 'network' ? 'Wi-Fi / Rede' : activeDevice.transport === 'usb' ? 'USB' : t('Conectado')}
                  </span>
                  {caps?.supportsDuplex && <span className="scan-badge neutral">Duplex</span>}
                  {caps?.supportsBatch && (
                    <span className="scan-badge neutral">
                      <Layers size={11} /> {t('Lote ADF')}
                    </span>
                  )}
                </div>
              )}

              {!devices.length && !busy && (
                <p className="scan-hint">
                  {t('Nenhum scanner detectado. Ligue o equipamento (USB ou mesma rede Wi-Fi) ou use o diagnóstico para instalar o driver.')}
                </p>
              )}

              <button
                type="button"
                className="scan-diag-trigger"
                disabled={!!busy}
                onClick={() => setShowDiag(true)}
              >
                <Wrench size={13} /> {t('Diagnóstico e drivers')}
              </button>
            </div>

            <fieldset disabled={!!busy || !caps}>
              <legend>{t('Preferências de aquisição')}</legend>
              <label className="field">
                {t('Origem / frente e verso')}
                <select value={o.source} onChange={(e) => void selectSource(e.target.value)}>
                  {caps?.sources.length ? (
                    caps.sources.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))
                  ) : (
                    <option value="">{t('Padrão do driver')}</option>
                  )}
                </select>
              </label>

              {feederActive && (
                <label className="scan-check">
                  <input
                    type="checkbox"
                    checked={o.batch ?? true}
                    onChange={(e) => set({ ...o, batch: e.target.checked })}
                  />
                  <span className="scan-check-col">
                    <span>{t('Digitalização contínua (lote)')}</span>
                    <span className="scan-check-sub">
                      {duplexActive
                        ? t('Digitaliza frente e verso de todas as folhas no alimentador.')
                        : t('Digitaliza automaticamente todas as folhas colocadas no alimentador.')}
                    </span>
                  </span>
                </label>
              )}

              <div className="scan-fields">
                <label className="field">
                  {t('Resolução')}
                  <select disabled={o.nativeUi} value={o.dpi} onChange={(e) => set({ ...o, dpi: Number(e.target.value) })}>
                    {[75, 150, 200, 300, 600].map((d) => (
                      <option key={d} value={d}>
                        {d} dpi
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  {t('Cor')}
                  <select
                    disabled={o.nativeUi}
                    value={o.color}
                    onChange={(e) => set({ ...o, color: e.target.value as ScanOptions['color'] })}
                  >
                    {(caps?.colors ?? (Object.keys(scanColors) as ScanOptions['color'][])).map((mode) => (
                      <option key={mode} value={mode}>
                        {t(scanColors[mode])}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="field">
                {t('Tamanho do papel')}
                <select value={o.paper} onChange={(e) => set({ ...o, paper: e.target.value as ScanOptions['paper'] })}>
                  {Object.entries(PAPER_SIZES).map(([p, size]) => (
                    <option key={p} value={p}>
                      {p} · {size.join(' × ')} mm
                    </option>
                  ))}
                </select>
              </label>

              <label className="scan-check">
                <input type="checkbox" checked={o.ocr} onChange={(e) => set({ ...o, ocr: e.target.checked })} />
                <span>{t('OCR automático em cada digitalização')}</span>
              </label>

              {caps?.nativeUi && (
                <label className="scan-check">
                  <input
                    type="checkbox"
                    checked={o.nativeUi}
                    onChange={(e) => set({ ...o, nativeUi: e.target.checked })}
                  />
                  <span>{t('Usar interface do scanner')}</span>
                </label>
              )}
            </fieldset>

            {caps?.description && <p className="scan-hint">{caps.description}</p>}

            {doc && (
              <label className="scan-check">
                <input type="checkbox" disabled={!!busy} checked={insert} onChange={(e) => setInsert(e.target.checked)} />
                <span>
                  {t('Inserir após a página')} {index + 1} de “{doc.name}”
                </span>
              </label>
            )}
          </section>

          <section className="scan-preview" aria-label="Prévia das páginas">
            <div className="scan-preview-heading">
              <div className="scan-preview-title">
                <strong>{pages.length} página(s)</strong>
                <span>{t('Gire, organize ou remova')}</span>
              </div>
              {pages.length > 0 && (
                <div className="scan-preview-tools">
                  <button
                    type="button"
                    className="scan-mini-btn"
                    disabled={!!busy}
                    title="Girar todas as páginas em 90°"
                    onClick={() => setPages((list) => list.map((p) => ({ ...p, rotation: (p.rotation + 90) % 360 })))}
                  >
                    <RotateCw size={12} /> {t('Girar todas')}
                  </button>
                  {pages.length >= 2 && (
                    <button
                      type="button"
                      className="scan-mini-btn"
                      disabled={!!busy}
                      title="Intercalar frentes e versos digitalizados em duas passagens (duplex manual)"
                      onClick={() => setPages((list) => interleaveDuplexPages(list, true))}
                    >
                      <Shuffle size={12} /> {t('Intercalar frente/verso')}
                    </button>
                  )}
                </div>
              )}
            </div>

            {!pages.length ? (
              <div className="scan-empty">
                <div className="scan-empty-icon">
                  <ScanLine size={32} />
                </div>
                <h3>{t('Seu documento começa aqui')}</h3>
                <p>{t('Coloque o papel no scanner (mesa ou alimentador) e clique em Digitalizar.')}</p>
              </div>
            ) : (
              <div className="scan-grid">
                {pages.map((p, i) => (
                  <article className="scan-card" key={p.id}>
                    <div className="scan-image">
                      <img src={p.preview} style={{ transform: `rotate(${p.rotation}deg)` }} alt={`Página digitalizada ${i + 1}`} />
                    </div>
                    <div className="scan-card-heading">
                      <strong>Página {i + 1}</strong>
                      <span className={p.ocr ? '' : 'plain'}>{p.ocr ? 'OCR ✓' : 'Imagem'}</span>
                    </div>
                    {p.warning && <p className="scan-error">{p.warning}</p>}
                    <div className="scan-page-actions">
                      <button
                        className="icon-button"
                        aria-label="Mover página para cima"
                        title="Mover página para cima"
                        disabled={!!busy || i === 0}
                        onClick={() => move(i, -1)}
                      >
                        <ArrowUp size={15} />
                      </button>
                      <button
                        className="icon-button"
                        aria-label="Mover página para baixo"
                        title="Mover página para baixo"
                        disabled={!!busy || i === pages.length - 1}
                        onClick={() => move(i, 1)}
                      >
                        <ArrowDown size={15} />
                      </button>
                      <button
                        className="icon-button"
                        aria-label="Girar página"
                        title="Girar página"
                        disabled={!!busy}
                        onClick={() =>
                          setPages((v) => v.map((x) => (x.id === p.id ? { ...x, rotation: (x.rotation + 90) % 360 } : x)))
                        }
                      >
                        <RotateCw size={15} />
                      </button>
                      <button
                        className="icon-button"
                        aria-label="Remover página"
                        title="Remover página"
                        disabled={!!busy}
                        onClick={() =>
                          void window.gcp
                            .removeScannedPage(p.id)
                            .then(() => setPages((v) => v.filter((x) => x.id !== p.id)))
                            .catch((e) => setError(message(e)))
                        }
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>

        {error && (
          <div className="scan-error-banner" role="alert">
            <p className="scan-error">{error}</p>
            <button type="button" className="button secondary" onClick={() => setShowDiag(true)}>
              <Wrench size={14} /> {t('Diagnosticar e corrigir')}
            </button>
          </div>
        )}

        <div className="scan-status" role="status">
          {busy ? (
            <>
              <LoaderCircle size={16} className="spin" /> {status || busy}
            </>
          ) : pages.length ? (
            t('Deseja inserir mais páginas? Digitalize novamente ou finalize para salvar.')
          ) : (
            t('Pronto para digitalizar.')
          )}
        </div>

        {closing ? (
          <div className="scan-discard">
            <p>{t('Descartar as páginas digitalizadas desta sessão?')}</p>
            <button className="button secondary" onClick={() => setClosing(false)}>
              {t('Continuar revisando')}
            </button>
            <button
              className="button secondary"
              onClick={async () => {
                try {
                  await window.gcp.discardScans();
                  onClose();
                } catch (e) {
                  setError(message(e));
                }
              }}
            >
              {t('Descartar páginas')}
            </button>
          </div>
        ) : (
          <div className="modal-footer">
            <button className="button secondary" disabled={!!busy} onClick={close}>
              Fechar
            </button>
            {busy === 'Digitalizando…' && (
              <button
                className="button secondary"
                onClick={() => void window.gcp.cancelScan().catch((e) => setError(message(e)))}
              >
                Cancelar digitalização
              </button>
            )}
            <button className="button secondary" disabled={!!busy || !caps || !o.device} onClick={() => void acquire()}>
              <ScanLine size={16} />
              {pages.length ? 'Digitalizar mais páginas' : 'Digitalizar'}
            </button>
            <button
              className="button primary"
              disabled={!!busy || !pages.length}
              onClick={async () => {
                setBusy('Montando PDF…');
                setError('');
                try {
                  const id = await window.gcp.finishScans(
                    pages.map((p) => ({ id: p.id, rotation: p.rotation })),
                    insert && doc ? { id: doc.id, revision: doc.revision, index: index + 1 } : undefined,
                  );
                  onClose();
                  void window.gcp.saveDocument(id).catch(onError);
                } catch (e) {
                  setError(message(e));
                } finally {
                  setBusy('');
                }
              }}
            >
              {insert ? 'Inserir e salvar' : 'Finalizar e salvar PDF'}
            </button>
          </div>
        )}
      </Modal>

      {showDiag && (
        <DeviceDiagnosticsModal
          kind="scanner"
          errorText={error || undefined}
          deviceName={activeDevice?.name}
          knownDevices={devices.map((d) => d.name)}
          onClose={() => setShowDiag(false)}
          onDevicesChanged={() => void refresh()}
        />
      )}
    </>
  );
}
