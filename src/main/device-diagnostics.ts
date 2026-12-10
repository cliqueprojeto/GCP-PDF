import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { shell } from 'electron';
import type {
  DetectedHardware,
  DeviceDiagnosticCheck,
  DeviceDiagnosticReport,
  DeviceFixResult,
} from '../shared/scanner';
import {
  BRAND_PROFILES,
  diagnoseDeviceError,
  inferScannerTransport,
  matchDeviceDriver,
} from '../shared/device-drivers';

export type DiagnosticRunner = (file: string, args: string[], timeout?: number) => Promise<{ ok: boolean; stdout: string; stderr: string }>;

const defaultRun: DiagnosticRunner = (file, args, timeout = 20_000) =>
  new Promise((resolve) => {
    execFile(file, args, { encoding: 'utf8', windowsHide: true, timeout, maxBuffer: 2 * 1024 * 1024 }, (error, stdout, stderr) => {
      resolve({
        ok: !error,
        stdout: (stdout ?? '').trim(),
        stderr: (stderr ?? error?.message ?? '').trim(),
      });
    });
  });

export type LinuxDistroFamily = 'arch' | 'debian' | 'fedora' | 'suse' | 'unknown';

export function detectLinuxDistro(osReleaseContent?: string): { family: LinuxDistroFamily; label: string } {
  const content = osReleaseContent ?? '';
  if (!content) return { family: 'unknown', label: 'Linux' };
  const id = /^ID=(.*)$/m.exec(content)?.[1]?.replace(/["']/g, '').trim().toLowerCase() ?? '';
  const idLike = /^ID_LIKE=(.*)$/m.exec(content)?.[1]?.replace(/["']/g, '').trim().toLowerCase() ?? '';
  const pretty = /^PRETTY_NAME=(.*)$/m.exec(content)?.[1]?.replace(/["']/g, '').trim() ?? 'Linux';
  const all = `${id} ${idLike}`;
  if (/\b(arch|manjaro|endeavouros|cachyos|garuda|omarchy|biglinux)\b/.test(all)) return { family: 'arch', label: pretty };
  if (/\b(debian|ubuntu|mint|pop|elementary|zorin|kali)\b/.test(all)) return { family: 'debian', label: pretty };
  if (/\b(fedora|rhel|centos|rocky|alma)\b/.test(all)) return { family: 'fedora', label: pretty };
  if (/\b(opensuse|suse|sles)\b/.test(all)) return { family: 'suse', label: pretty };
  return { family: 'unknown', label: pretty };
}

export function parseLsusbOutput(output: string): DetectedHardware[] {
  const found: DetectedHardware[] = [];
  for (const line of output.split(/\r?\n/)) {
    const m = /ID\s+([0-9a-f]{4}):([0-9a-f]{4})\s+(.+)$/i.exec(line.trim());
    if (!m) continue;
    const vendorId = m[1]!.toLowerCase();
    const productId = m[2]!.toLowerCase();
    const rawName = m[3]!.trim();
    const profile = BRAND_PROFILES.find((p) => p.usbVendorIds.includes(vendorId));
    if (!profile) continue;
    // Filter out obvious non-scanner/printer peripherals (keyboards, mice, hubs, phones, webcams, audio, storage).
    if (/\b(mouse|keyboard|hub|camera|webcam|bluetooth|audio|headset|phone|android|storage|flash|ethernet|wifi|wireless adapter|controller)\b/i.test(rawName)) {
      continue;
    }
    const match = matchDeviceDriver(rawName, vendorId);
    found.push({
      name: rawName,
      vendor: profile.brand,
      vendorId,
      productId,
      transport: 'usb',
      installed: false,
      driverHint: match.windowsHint,
      downloadUrl: match.downloadUrl,
    });
  }
  return found;
}

export interface DiagnosticsDeps {
  platform?: NodeJS.Platform;
  execute?: DiagnosticRunner;
  exists?: (path: string) => boolean;
  osRelease?: string;
  openExternal?: (url: string) => Promise<void>;
}

export class DeviceDiagnostics {
  private platform: NodeJS.Platform;
  private execute: DiagnosticRunner;
  private exists: (path: string) => boolean;
  private osRelease?: string;
  private openExternal: (url: string) => Promise<void>;

  constructor(deps: DiagnosticsDeps = {}) {
    this.platform = deps.platform ?? process.platform;
    this.execute = deps.execute ?? defaultRun;
    this.exists = deps.exists ?? existsSync;
    this.osRelease = deps.osRelease;
    this.openExternal = deps.openExternal ?? ((url) => shell.openExternal(url));
  }

  async diagnose(input: {
    kind: 'scanner' | 'printer';
    errorText?: string;
    deviceName?: string;
    knownDevices?: string[];
  }): Promise<DeviceDiagnosticReport> {
    const errorDiagnosis = input.errorText
      ? diagnoseDeviceError(input.errorText, input.kind, this.platform, input.deviceName)
      : undefined;

    if (this.platform === 'win32') return this.diagnoseWindows(input, errorDiagnosis);
    if (this.platform === 'linux') return this.diagnoseLinux(input, errorDiagnosis);
    if (this.platform === 'darwin') return this.diagnoseMac(input, errorDiagnosis);

    return {
      kind: input.kind,
      platform: this.platform,
      summary: 'Diagnóstico avançado disponível para Windows, Linux e macOS.',
      checks: [],
      hardware: [],
      suggestions: [],
      errorDiagnosis,
    };
  }

  private async diagnoseWindows(
    input: { kind: 'scanner' | 'printer'; deviceName?: string; knownDevices?: string[] },
    errorDiagnosis?: DeviceDiagnosticReport['errorDiagnosis'],
  ): Promise<DeviceDiagnosticReport> {
    const checks: DeviceDiagnosticCheck[] = [];
    const hardware: DetectedHardware[] = [];
    const suggestions: string[] = [];

    const serviceName = input.kind === 'scanner' ? 'stisvc' : 'Spooler';
    const serviceLabel = input.kind === 'scanner' ? 'Serviço WIA (Aquisição de Imagens)' : 'Spooler de Impressão do Windows';
    const svc = await this.execute('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-Command',
      `(Get-Service -Name '${serviceName}' -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Status)`,
    ]);
    if (svc.ok && /running/i.test(svc.stdout)) {
      checks.push({ id: serviceName, label: serviceLabel, status: 'ok', detail: 'Em execução normalmente.' });
    } else {
      checks.push({
        id: serviceName,
        label: serviceLabel,
        status: 'error',
        detail: `O serviço ${serviceName} está parado (${svc.stdout || 'indisponível'}).`,
        actionId: input.kind === 'scanner' ? 'start-wia-service' : 'start-print-spooler',
        actionLabel: input.kind === 'scanner' ? 'Iniciar serviço WIA' : 'Iniciar Spooler',
      });
    }

    // Inspect PnP devices (USB and WSD/Wi-Fi) for Image / Printer classes.
    const classes = input.kind === 'scanner' ? "'Image','WSDPrintDevice'" : "'Printer','WSDPrintDevice'";
    const pnp = await this.execute('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-Command',
      `$d = @(Get-PnpDevice -Class ${classes} -PresentOnly -ErrorAction SilentlyContinue | Select-Object FriendlyName,Status,InstanceId,Manufacturer); ConvertTo-Json -InputObject $d -Compress`,
    ]);
    const knownLower = (input.knownDevices ?? []).map((n) => n.toLowerCase());
    if (pnp.ok && pnp.stdout) {
      try {
        const parsed = JSON.parse(pnp.stdout);
        const list = Array.isArray(parsed) ? parsed : parsed ? [parsed] : [];
        for (const item of list) {
          const name = String(item.FriendlyName ?? '').trim();
          if (!name) continue;
          const instanceId = String(item.InstanceId ?? '');
          const vidMatch = /VID_([0-9A-F]{4})/i.exec(instanceId);
          const pidMatch = /PID_([0-9A-F]{4})/i.exec(instanceId);
          const transport = inferScannerTransport(instanceId, name);
          const ok = String(item.Status ?? '').toLowerCase() === 'ok';
          const installed = ok && (knownLower.length === 0 || knownLower.some((k) => k.includes(name.toLowerCase()) || name.toLowerCase().includes(k)));
          const match = matchDeviceDriver(name, vidMatch?.[1]);
          hardware.push({
            name,
            vendor: match.brand,
            vendorId: vidMatch?.[1]?.toLowerCase(),
            productId: pidMatch?.[1]?.toLowerCase(),
            transport,
            installed,
            driverHint: match.windowsHint,
            downloadUrl: match.downloadUrl,
            installActionId: match.profile?.windowsWingetId ? `winget-install:${match.profile.windowsWingetId}` : `open-driver:${match.model}`,
            installActionLabel: match.profile?.windowsWingetId ? `Instalar utilitário ${match.brand}` : `Baixar driver ${match.brand}`,
          });
        }
      } catch {}
    }

    if (input.deviceName && !hardware.some((h) => h.name.toLowerCase().includes(input.deviceName!.toLowerCase()))) {
      const match = matchDeviceDriver(input.deviceName);
      hardware.push({
        name: input.deviceName,
        vendor: match.brand,
        transport: inferScannerTransport('', input.deviceName),
        installed: true,
        driverHint: match.windowsHint,
        downloadUrl: match.downloadUrl,
        installActionId: `open-driver:${match.model}`,
        installActionLabel: `Driver oficial ${match.brand}`,
      });
    }

    checks.push({
      id: 'windows-drivers',
      label: 'Detecção automática de drivers (USB e Wi-Fi)',
      status: hardware.length ? (hardware.some((h) => !h.installed) ? 'warning' : 'ok') : 'warning',
      detail: hardware.length
        ? `${hardware.length} dispositivo(s) encontrado(s) no Windows.`
        : 'Nenhum dispositivo físico detectado. Confira se está ligado (USB ou mesma rede Wi-Fi).',
      actionId: 'windows-update-drivers',
      actionLabel: 'Buscar drivers no Windows',
    });

    suggestions.push('Para scanners Wi-Fi (como Brother ADS-1000W), mantenha o computador e o scanner na mesma rede Wi-Fi e instale o driver WIA oficial.');
    suggestions.push('Para digitalizar várias folhas de uma vez (lote), selecione "Alimentador" ou "Alimentador duplex" e ative o modo Lote contínuo.');

    const hasError = checks.some((c) => c.status === 'error');
    const summary = hasError
      ? 'Encontramos um serviço parado que impede o funcionamento. Use o botão de correção abaixo.'
      : hardware.some((h) => !h.installed)
        ? 'Dispositivo detectado, mas o driver oficial pode estar ausente ou desatualizado.'
        : 'Serviços do Windows ativos e prontos para USB e Wi-Fi.';

    return { kind: input.kind, platform: 'win32', summary, checks, hardware, suggestions, errorDiagnosis };
  }

  private async loadLinuxDistro() {
    if (this.osRelease !== undefined) return detectLinuxDistro(this.osRelease);
    const content = await readFile('/etc/os-release', 'utf8').catch(() => '');
    return detectLinuxDistro(content);
  }

  private async diagnoseLinux(
    input: { kind: 'scanner' | 'printer'; deviceName?: string; knownDevices?: string[] },
    errorDiagnosis?: DeviceDiagnosticReport['errorDiagnosis'],
  ): Promise<DeviceDiagnosticReport> {
    const distro = await this.loadLinuxDistro();
    const checks: DeviceDiagnosticCheck[] = [];
    const hardware: DetectedHardware[] = [];
    const suggestions: string[] = [];

    if (input.kind === 'scanner') {
      const scanimage = await this.execute('which', ['scanimage']);
      checks.push({
        id: 'sane',
        label: 'Motor SANE (scanimage)',
        status: scanimage.ok ? 'ok' : 'error',
        detail: scanimage.ok ? `Instalado em ${scanimage.stdout}.` : 'Pacote SANE não encontrado no sistema.',
        ...(scanimage.ok ? {} : { actionId: 'install-linux-scanner-stack', actionLabel: 'Instalar SANE e drivers universais' }),
      });

      const hasAirscan =
        this.exists('/usr/lib/sane/libsane-airscan.so.1') ||
        this.exists('/usr/lib/x86_64-linux-gnu/sane/libsane-airscan.so.1') ||
        this.exists('/usr/lib64/sane/libsane-airscan.so.1');
      checks.push({
        id: 'sane-airscan',
        label: 'Driver universal Wi-Fi / eSCL / WSD (sane-airscan)',
        status: hasAirscan ? 'ok' : 'warning',
        detail: hasAirscan
          ? 'Ativo — detecta scanners Wi-Fi e USB modernos (Brother, HP, Epson, Canon) sem driver proprietário.'
          : 'Não instalado — recomendado para detectar scanners Wi-Fi (como Brother ADS-1000W) e multifuncionais modernos.',
        ...(hasAirscan ? {} : { actionId: 'install-linux-scanner-stack', actionLabel: 'Instalar sane-airscan e ipp-usb' }),
      });

      const ippUsb = await this.execute('which', ['ipp-usb']);
      checks.push({
        id: 'ipp-usb',
        label: 'Suporte USB moderno sem driver (ipp-usb)',
        status: ippUsb.ok ? 'ok' : 'warning',
        detail: ippUsb.ok ? 'Instalado.' : 'Opcional, melhora compatibilidade com scanners e multifuncionais USB modernos.',
        ...(ippUsb.ok ? {} : { actionId: 'install-linux-scanner-stack', actionLabel: 'Instalar pacote universal' }),
      });

      const avahi = await this.execute('systemctl', ['is-active', 'avahi-daemon']);
      checks.push({
        id: 'avahi',
        label: 'Descoberta de dispositivos Wi-Fi (Avahi / mDNS)',
        status: avahi.ok && avahi.stdout === 'active' ? 'ok' : 'warning',
        detail: avahi.ok && avahi.stdout === 'active' ? 'Ativo na rede local.' : 'Serviço avahi-daemon inativo; pode impedir descoberta automática via Wi-Fi.',
        ...(avahi.ok && avahi.stdout === 'active' ? {} : { actionId: 'start-avahi-service', actionLabel: 'Ativar descoberta Wi-Fi' }),
      });
    } else {
      const cups = await this.execute('systemctl', ['is-active', 'cups']);
      const cupsActive = cups.ok && cups.stdout === 'active';
      checks.push({
        id: 'cups',
        label: 'Serviço de impressão CUPS',
        status: cupsActive ? 'ok' : 'error',
        detail: cupsActive ? 'Ativo e pronto para impressoras USB e Wi-Fi.' : 'O serviço CUPS está parado ou não instalado.',
        ...(cupsActive ? {} : { actionId: 'start-cups-service', actionLabel: 'Ativar CUPS' }),
      });

      const avahi = await this.execute('systemctl', ['is-active', 'avahi-daemon']);
      const avahiActive = avahi.ok && avahi.stdout === 'active';
      checks.push({
        id: 'avahi',
        label: 'Descoberta de impressoras Wi-Fi (AirPrint / IPP)',
        status: avahiActive ? 'ok' : 'warning',
        detail: avahiActive ? 'Ativo.' : 'Ative o Avahi para descobrir impressoras Wi-Fi automaticamente.',
        ...(avahiActive ? {} : { actionId: 'start-cups-service', actionLabel: 'Ativar CUPS + Avahi' }),
      });
    }

    const lsusb = await this.execute('lsusb', []);
    const knownLower = (input.knownDevices ?? []).map((n) => n.toLowerCase());
    if (lsusb.ok && lsusb.stdout) {
      for (const dev of parseLsusbOutput(lsusb.stdout)) {
        const installed = knownLower.some((k) => k.includes((dev.vendor ?? '').toLowerCase()) || k.includes(dev.name.toLowerCase()));
        const match = matchDeviceDriver(dev.name, dev.vendorId);
        const pkgs = distro.family !== 'unknown' ? match.linuxPackages[distro.family] : match.linuxPackages.debian;
        hardware.push({
          ...dev,
          installed,
          driverHint: `Pacotes recomendados (${distro.label}): ${pkgs.join(', ')}`,
          driverPackage: pkgs.join(' '),
          installActionId: `install-linux-brand:${match.brand}`,
          installActionLabel: `Instalar driver ${match.brand}`,
        });
      }
    }

    if (input.deviceName && !hardware.some((h) => h.name.toLowerCase().includes(input.deviceName!.toLowerCase()))) {
      const match = matchDeviceDriver(input.deviceName);
      const pkgs = distro.family !== 'unknown' ? match.linuxPackages[distro.family] : match.linuxPackages.debian;
      hardware.push({
        name: input.deviceName,
        vendor: match.brand,
        transport: inferScannerTransport('', input.deviceName),
        installed: true,
        driverHint: `Pacotes recomendados: ${pkgs.join(', ')}`,
        driverPackage: pkgs.join(' '),
        downloadUrl: match.downloadUrl,
        installActionId: `open-driver:${match.model}`,
        installActionLabel: `Página oficial ${match.brand}`,
      });
    }

    suggestions.push('No Linux (incluindo Arch/Omarchy, Ubuntu e Fedora), sane-airscan + ipp-usb oferecem suporte automático à maioria dos scanners USB e Wi-Fi.');
    suggestions.push('Para digitalização em lote no alimentador (ADF), selecione o alimentador na origem e mantenha o modo Lote contínuo ativado.');

    const hasError = checks.some((c) => c.status === 'error');
    const summary = hasError
      ? `Faltam componentes essenciais em ${distro.label}. Clique abaixo para instalar automaticamente.`
      : checks.some((c) => c.status === 'warning')
        ? `Sistema operacional ${distro.label} funcional, com melhorias opcionais recomendadas para Wi-Fi e USB.`
        : `Tudo pronto em ${distro.label} para dispositivos USB e Wi-Fi.`;

    return { kind: input.kind, platform: 'linux', distro: distro.label, summary, checks, hardware, suggestions, errorDiagnosis };
  }

  private async diagnoseMac(
    input: { kind: 'scanner' | 'printer'; deviceName?: string; knownDevices?: string[] },
    errorDiagnosis?: DeviceDiagnosticReport['errorDiagnosis'],
  ): Promise<DeviceDiagnosticReport> {
    const checks: DeviceDiagnosticCheck[] = [];
    const hardware: DetectedHardware[] = [];
    const suggestions: string[] = [];

    if (input.kind === 'scanner') {
      const hasIca = this.exists('/Library/Image Capture/Devices');
      checks.push({
        id: 'ica',
        label: 'Image Capture / AirScan (USB e Wi-Fi Bonjour)',
        status: hasIca ? 'ok' : 'warning',
        detail: hasIca
          ? 'Suporte nativo do macOS ativo para scanners USB e Wi-Fi (AirScan/Bonjour).'
          : 'Pasta de drivers ICA padrão não encontrada; scanners AirScan continuam funcionando nativamente.',
      });
    } else {
      const lp = await this.execute('lpstat', ['-p']);
      checks.push({
        id: 'cups-mac',
        label: 'Sistema de impressão macOS (AirPrint / USB)',
        status: lp.ok ? 'ok' : 'warning',
        detail: lp.ok && lp.stdout ? 'Impressoras configuradas encontradas.' : 'Nenhuma impressora configurada em Ajustes do Sistema.',
      });
    }

    if (input.deviceName) {
      const match = matchDeviceDriver(input.deviceName);
      hardware.push({
        name: input.deviceName,
        vendor: match.brand,
        transport: inferScannerTransport('', input.deviceName),
        installed: true,
        driverHint: match.macHint,
        downloadUrl: match.downloadUrl,
        installActionId: `open-driver:${match.model}`,
        installActionLabel: `Driver macOS ${match.brand}`,
      });
    }

    suggestions.push('No macOS, scanners e impressoras Wi-Fi compatíveis com AirScan/AirPrint são detectados automaticamente na mesma rede.');
    return {
      kind: input.kind,
      platform: 'darwin',
      summary: 'Image Capture e AirPrint/AirScan verificados para USB e Wi-Fi.',
      checks,
      hardware,
      suggestions,
      errorDiagnosis,
    };
  }

  async runFix(actionId: string): Promise<DeviceFixResult> {
    if (actionId.startsWith('open-driver:')) {
      const model = actionId.slice('open-driver:'.length).trim();
      const match = matchDeviceDriver(model);
      await this.openExternal(match.downloadUrl);
      return {
        ok: true,
        message: `Abrimos a página oficial de drivers da ${match.brand} para "${match.model}". Após instalar, clique em Atualizar.`,
        openedUrl: match.downloadUrl,
        refreshRecommended: true,
      };
    }

    if (this.platform === 'win32') {
      if (actionId === 'start-wia-service' || actionId === 'start-print-spooler') {
        const svc = actionId === 'start-wia-service' ? 'stisvc' : 'Spooler';
        const res = await this.execute('powershell.exe', [
          '-NoProfile', '-NonInteractive', '-Command',
          `Start-Process powershell -Verb RunAs -Wait -ArgumentList '-NoProfile -Command "Set-Service -Name ${svc} -StartupType Automatic; Restart-Service -Name ${svc} -Force"'`,
        ], 60_000);
        return res.ok
          ? { ok: true, message: `Serviço ${svc} iniciado com sucesso. Atualize a lista de dispositivos.`, refreshRecommended: true }
          : { ok: false, message: `Não foi possível iniciar o serviço ${svc}. Confirme a permissão de administrador do Windows.` };
      }
      if (actionId === 'windows-update-drivers') {
        await this.execute('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'pnputil /scan-devices'], 20_000);
        await this.openExternal('ms-settings:windowsupdate-optionalupdates').catch(() => {});
        return {
          ok: true,
          message: 'Verificação de hardware concluída e Atualizações Opcionais de Drivers do Windows abertas.',
          refreshRecommended: true,
        };
      }
      if (actionId.startsWith('winget-install:')) {
        const pkgId = actionId.slice('winget-install:'.length).trim();
        const allowed = BRAND_PROFILES.some((p) => p.windowsWingetId === pkgId);
        if (!allowed) return { ok: false, message: 'Pacote de driver não autorizado.' };
        const res = await this.execute('winget', ['install', '--id', pkgId, '--exact', '--accept-package-agreements', '--accept-source-agreements'], 180_000);
        return res.ok
          ? { ok: true, message: `Pacote ${pkgId} instalado com sucesso. Atualize a lista de dispositivos.`, refreshRecommended: true }
          : { ok: false, message: `O winget não conseguiu instalar ${pkgId}. Use o botão de download oficial do fabricante.` };
      }
    }

    if (this.platform === 'linux') {
      const distro = await this.loadLinuxDistro();
      if (actionId === 'start-cups-service' || actionId === 'start-avahi-service') {
        const units = actionId === 'start-cups-service' ? ['cups', 'avahi-daemon'] : ['avahi-daemon'];
        const res = await this.execute('/usr/bin/pkexec', ['systemctl', 'enable', '--now', ...units], 60_000);
        return res.ok
          ? { ok: true, message: `Serviço(s) ${units.join(', ')} ativado(s) com sucesso.`, refreshRecommended: true }
          : { ok: false, message: 'Não foi possível ativar o serviço (permissão cancelada ou serviço não instalado).' };
      }
      if (actionId === 'install-linux-scanner-stack' || actionId.startsWith('install-linux-brand:')) {
        if (distro.family === 'unknown') {
          return { ok: false, message: 'Distribuição Linux não reconhecida automaticamente. Instale sane, sane-airscan e ipp-usb pelo gerenciador de pacotes.' };
        }
        const brandName = actionId.startsWith('install-linux-brand:') ? actionId.slice('install-linux-brand:'.length) : '';
        const profile = BRAND_PROFILES.find((p) => p.brand.toLowerCase() === brandName.toLowerCase());
        const basePackages: Record<Exclude<LinuxDistroFamily, 'unknown'>, string[]> = {
          arch: ['sane', 'sane-airscan', 'ipp-usb', 'avahi'],
          debian: ['sane-utils', 'sane-airscan', 'ipp-usb', 'avahi-daemon'],
          fedora: ['sane-backends', 'sane-airscan', 'ipp-usb', 'avahi'],
          suse: ['sane-backends', 'sane-airscan', 'ipp-usb', 'avahi'],
        };
        const packages = [...new Set(profile ? profile.linuxPackages[distro.family] : basePackages[distro.family])];
        const cmd =
          distro.family === 'arch' ? ['/usr/bin/pacman', '-S', '--needed', '--noconfirm', ...packages]
            : distro.family === 'debian' ? ['/usr/bin/apt-get', 'install', '-y', ...packages]
              : distro.family === 'fedora' ? ['/usr/bin/dnf', 'install', '-y', ...packages]
                : ['/usr/bin/zypper', '--non-interactive', 'install', ...packages];
        const res = await this.execute('/usr/bin/pkexec', cmd, 180_000);
        return res.ok
          ? { ok: true, message: `Drivers instalados com sucesso (${packages.join(', ')}). Atualize a lista de scanners.`, refreshRecommended: true }
          : { ok: false, message: `Não foi possível concluir a instalação automática (${res.stderr || 'cancelado pelo usuário'}).` };
      }
    }

    return { ok: false, message: 'Ação de diagnóstico não suportada neste sistema operacional.' };
  }
}
