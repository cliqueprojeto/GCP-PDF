import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  LoaderCircle,
  RefreshCw,
  Search,
  Usb,
  Wifi,
  Wrench,
  XCircle,
} from 'lucide-react';
import { Modal } from './Dialogs';
import type { DeviceDiagnosticReport, DeviceFixResult } from '../shared/scanner';
import { t } from './i18n';

export function DeviceDiagnosticsModal({
  kind,
  errorText,
  deviceName,
  knownDevices,
  onClose,
  onDevicesChanged,
}: {
  kind: 'scanner' | 'printer';
  errorText?: string;
  deviceName?: string;
  knownDevices?: string[];
  onClose: () => void;
  onDevicesChanged?: () => void;
}) {
  const [report, setReport] = useState<DeviceDiagnosticReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningAction, setRunningAction] = useState('');
  const [fixResult, setFixResult] = useState<DeviceFixResult | null>(null);
  const [modelQuery, setModelQuery] = useState(deviceName ?? '');

  async function analyze() {
    setLoading(true);
    setFixResult(null);
    try {
      const next = await window.gcp.diagnoseDevices({ kind, errorText, deviceName, knownDevices });
      setReport(next);
    } catch (error) {
      setFixResult({ ok: false, message: error instanceof Error ? error.message : String(error) });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void analyze();
  }, [kind, errorText, deviceName]);

  async function executeFix(actionId: string) {
    if (actionId === 'refresh-devices') {
      onDevicesChanged?.();
      await analyze();
      return;
    }
    setRunningAction(actionId);
    setFixResult(null);
    try {
      const res = await window.gcp.runDeviceFix(actionId);
      setFixResult(res);
      if (res.refreshRecommended) {
        onDevicesChanged?.();
        await analyze();
      }
    } catch (error) {
      setFixResult({ ok: false, message: error instanceof Error ? error.message : String(error) });
    } finally {
      setRunningAction('');
    }
  }

  const title = kind === 'scanner' ? 'Diagnóstico de scanners e drivers' : 'Diagnóstico de impressoras e drivers';
  const subtitle =
    kind === 'scanner'
      ? 'Verificação automática de USB, Wi-Fi, serviços do sistema e drivers oficiais'
      : 'Verificação automática de impressoras via cabo, Wi-Fi e serviço de impressão';

  return (
    <Modal className="diag-modal" title={title} description={subtitle} onClose={() => !runningAction && onClose()} wide>
      <div className="diag-body">
        {loading && !report ? (
          <div className="diag-loading">
            <LoaderCircle size={20} className="spin" />
            <span>{t('Analisando dispositivos, rede Wi-Fi, USB e drivers instalados…')}</span>
          </div>
        ) : (
          <>
            {report?.errorDiagnosis && (
              <div className="diag-alert error">
                <div className="diag-alert-head">
                  <XCircle size={18} />
                  <strong>{t(report.errorDiagnosis.title)}</strong>
                </div>
                <p className="diag-alert-cause">{report.errorDiagnosis.cause}</p>
                <p className="diag-alert-solution">{t(report.errorDiagnosis.solution)}</p>
                {report.errorDiagnosis.actionId && report.errorDiagnosis.actionLabel && (
                  <button
                    className="button primary diag-inline-btn"
                    disabled={!!runningAction}
                    onClick={() => void executeFix(report.errorDiagnosis!.actionId!)}
                  >
                    {runningAction === report.errorDiagnosis.actionId ? <LoaderCircle size={14} className="spin" /> : <Wrench size={14} />}
                    {t(report.errorDiagnosis.actionLabel)}
                  </button>
                )}
              </div>
            )}

            {report && (
              <div className="diag-summary">
                <span>{report.summary}</span>
                <button className="button secondary diag-refresh-btn" disabled={loading || !!runningAction} onClick={() => void analyze()}>
                  <RefreshCw size={14} className={loading ? 'spin' : ''} /> {t('Reavaliar')}
                </button>
              </div>
            )}

            {fixResult && (
              <div className={`diag-feedback ${fixResult.ok ? 'ok' : 'error'}`} role="status">
                {fixResult.ok ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                <span>{fixResult.message}</span>
              </div>
            )}

            {report && report.checks.length > 0 && (
              <section className="diag-section">
                <h3>{t('Verificações do sistema')}</h3>
                <div className="diag-list">
                  {report.checks.map((check) => (
                    <div className={`diag-row status-${check.status}`} key={check.id}>
                      <div className="diag-row-icon">
                        {check.status === 'ok' ? (
                          <CheckCircle2 size={16} />
                        ) : check.status === 'warning' ? (
                          <AlertTriangle size={16} />
                        ) : (
                          <XCircle size={16} />
                        )}
                      </div>
                      <div className="diag-row-text">
                        <strong>{t(check.label)}</strong>
                        <p>{check.detail}</p>
                      </div>
                      {check.actionId && check.actionLabel && (
                        <button
                          className="button secondary diag-row-action"
                          disabled={!!runningAction}
                          onClick={() => void executeFix(check.actionId!)}
                        >
                          {runningAction === check.actionId ? <LoaderCircle size={14} className="spin" /> : <Wrench size={14} />}
                          {t(check.actionLabel)}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {report && report.hardware.length > 0 && (
              <section className="diag-section">
                <h3>{t('Dispositivos detectados (USB e Wi-Fi)')}</h3>
                <div className="diag-list">
                  {report.hardware.map((hw, idx) => (
                    <div className="diag-row status-neutral" key={`${hw.name}-${idx}`}>
                      <div className="diag-row-icon">
                        {hw.transport === 'network' ? <Wifi size={16} /> : <Usb size={16} />}
                      </div>
                      <div className="diag-row-text">
                        <div className="diag-hw-title">
                          <strong>{hw.name}</strong>
                          <span className={`diag-pill ${hw.installed ? 'ok' : 'warn'}`}>
                            {hw.installed ? t('Reconhecido') : t('Driver pendente')}
                          </span>
                          <span className="diag-pill neutral">
                            {hw.transport === 'network' ? 'Wi-Fi / Rede' : hw.transport === 'usb' ? 'USB' : t('Local')}
                          </span>
                        </div>
                        {hw.driverHint && <p>{hw.driverHint}</p>}
                      </div>
                      <div className="diag-hw-actions">
                        {hw.installActionId && hw.installActionLabel && (
                          <button
                            className="button secondary diag-row-action"
                            disabled={!!runningAction}
                            onClick={() => void executeFix(hw.installActionId!)}
                          >
                            {runningAction === hw.installActionId ? <LoaderCircle size={14} className="spin" /> : <Download size={14} />}
                            {t(hw.installActionLabel)}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="diag-section">
              <h3>{t('Buscar driver oficial por modelo')}</h3>
              <p className="diag-muted">
                {t('Informe a marca e o modelo (ex.: Brother ADS-1000W, Epson L3250, HP Smart Tank, Canon G3110) para abrir diretamente o driver oficial.')}
              </p>
              <form
                className="diag-search"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (modelQuery.trim()) void executeFix(`open-driver:${modelQuery.trim()}`);
                }}
              >
                <input
                  type="text"
                  value={modelQuery}
                  onChange={(e) => setModelQuery(e.target.value)}
                  placeholder="Ex.: Brother ADS-1000W"
                  aria-label={t('Modelo do equipamento')}
                />
                <button className="button primary" type="submit" disabled={!modelQuery.trim() || !!runningAction}>
                  <Search size={14} /> {t('Buscar driver')}
                </button>
              </form>
            </section>
          </>
        )}
      </div>

      <div className="modal-footer">
        <button className="button secondary" disabled={!!runningAction} onClick={onClose}>
          {t('Fechar')}
        </button>
      </div>
    </Modal>
  );
}
