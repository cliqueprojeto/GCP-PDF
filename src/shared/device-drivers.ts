import type { DeviceErrorDiagnosis, PrinterConnection, ScannerTransport } from './scanner';

export interface BrandDriverProfile {
  brand: string;
  usbVendorIds: string[];
  aliases: RegExp;
  supportsAirScan: boolean;
  windowsWingetId?: string;
  windowsDriverHint: string;
  linuxPackages: {
    arch: string[];
    debian: string[];
    fedora: string[];
    suse: string[];
  };
  macHint: string;
  driverSearchUrl: (model: string) => string;
}

const enc = (value: string) => encodeURIComponent(value.trim());

export const BRAND_PROFILES: BrandDriverProfile[] = [
  {
    brand: 'Brother',
    usbVendorIds: ['04f9'],
    aliases: /\b(brother|ads-\d+|dcp-[a-z0-9-]+|mfc-[a-z0-9-]+|hl-[a-z0-9-]+)\b/i,
    supportsAirScan: true,
    windowsWingetId: 'Brother.iPrintAndScan',
    windowsDriverHint: 'Driver WIA/TWAIN oficial da Brother (compatível com USB e Wi-Fi).',
    linuxPackages: {
      arch: ['sane', 'sane-airscan', 'ipp-usb', 'avahi'],
      debian: ['sane-utils', 'sane-airscan', 'ipp-usb', 'avahi-daemon'],
      fedora: ['sane-backends', 'sane-airscan', 'ipp-usb', 'avahi'],
      suse: ['sane-backends', 'sane-airscan', 'ipp-usb', 'avahi'],
    },
    macHint: 'Use o AirScan nativo do macOS (Image Capture) ou o driver ICA oficial da Brother.',
    driverSearchUrl: (model) =>
      `https://support.brother.com/g/b/productsearch.aspx?c=br&lang=pt&content=dl&q=${enc(model || 'ADS-1000W')}`,
  },
  {
    brand: 'HP',
    usbVendorIds: ['03f0'],
    aliases: /\b(hp|hewlett|scanjet|deskjet|officejet|laserjet|smart\s*tank|neverstop|envy)\b/i,
    supportsAirScan: true,
    windowsDriverHint: 'Driver WIA/HP Universal ou HP Smart para scanners e multifuncionais USB/Wi-Fi.',
    linuxPackages: {
      arch: ['sane', 'sane-airscan', 'hplip', 'ipp-usb'],
      debian: ['sane-utils', 'sane-airscan', 'hplip', 'ipp-usb'],
      fedora: ['sane-backends', 'sane-airscan', 'hplip', 'ipp-usb'],
      suse: ['sane-backends', 'sane-airscan', 'hplip', 'ipp-usb'],
    },
    macHint: 'Suportado nativamente via AirScan / AirPrint no macOS ou pelo HP Easy Start.',
    driverSearchUrl: (model) =>
      `https://support.hp.com/br-pt/drivers/results?q=${enc(model || 'HP')}`,
  },
  {
    brand: 'Epson',
    usbVendorIds: ['04b8'],
    aliases: /\b(epson|ecotank|workforce|perfection|expression|stylus|ds-\d+|l\d{4})\b/i,
    supportsAirScan: true,
    windowsDriverHint: 'Epson Scan 2 / Driver WIA oficial da Epson para USB e Wi-Fi.',
    linuxPackages: {
      arch: ['sane', 'sane-airscan', 'ipp-usb', 'epsonscan2'],
      debian: ['sane-utils', 'sane-airscan', 'ipp-usb', 'epsonscan2'],
      fedora: ['sane-backends', 'sane-airscan', 'ipp-usb'],
      suse: ['sane-backends', 'sane-airscan', 'ipp-usb'],
    },
    macHint: 'Compatível via AirScan no macOS ou Epson Scan 2 (driver ICA).',
    driverSearchUrl: (model) =>
      `https://epson.com.br/Suporte/Pesquisa?text=${enc(model || 'Epson')}`,
  },
  {
    brand: 'Canon',
    usbVendorIds: ['04a9'],
    aliases: /\b(canon|pixma|imageformula|imageclass|canoscan|maxify|dr-[a-z0-9-]+)\b/i,
    supportsAirScan: true,
    windowsDriverHint: 'Driver WIA / CaptureOnTouch oficial da Canon.',
    linuxPackages: {
      arch: ['sane', 'sane-airscan', 'ipp-usb'],
      debian: ['sane-utils', 'sane-airscan', 'ipp-usb'],
      fedora: ['sane-backends', 'sane-airscan', 'ipp-usb'],
      suse: ['sane-backends', 'sane-airscan', 'ipp-usb'],
    },
    macHint: 'Compatível via AirScan ou driver ICA oficial da Canon.',
    driverSearchUrl: (model) =>
      `https://www.canon.com.br/suporte?q=${enc(model || 'Canon')}`,
  },
  {
    brand: 'Fujitsu / Ricoh',
    usbVendorIds: ['04c5', '05ca'],
    aliases: /\b(fujitsu|ricoh|scansnap|fi-\d+|sp-\d+)\b/i,
    supportsAirScan: true,
    windowsDriverHint: 'Driver PaperStream IP (WIA/TWAIN) ou ScanSnap Home.',
    linuxPackages: {
      arch: ['sane', 'sane-airscan', 'ipp-usb'],
      debian: ['sane-utils', 'sane-airscan', 'ipp-usb'],
      fedora: ['sane-backends', 'sane-airscan', 'ipp-usb'],
      suse: ['sane-backends', 'sane-airscan', 'ipp-usb'],
    },
    macHint: 'Use o driver ICA / ScanSnap Home oficial para macOS.',
    driverSearchUrl: (model) =>
      `https://www.pfu.ricoh.com/global/scanners/downloads/?q=${enc(model || 'ScanSnap')}`,
  },
  {
    brand: 'Samsung',
    usbVendorIds: ['04e8'],
    aliases: /\b(samsung|scx-\d+|clx-\d+|xpress\s*m\d+)\b/i,
    supportsAirScan: true,
    windowsDriverHint: 'Samsung Universal Scan Driver / HP Support (linha Samsung).',
    linuxPackages: {
      arch: ['sane', 'sane-airscan', 'ipp-usb'],
      debian: ['sane-utils', 'sane-airscan', 'ipp-usb'],
      fedora: ['sane-backends', 'sane-airscan', 'ipp-usb'],
      suse: ['sane-backends', 'sane-airscan', 'ipp-usb'],
    },
    macHint: 'Driver ICA via suporte HP para multifuncionais Samsung.',
    driverSearchUrl: (model) =>
      `https://support.hp.com/br-pt/drivers/results?q=${enc(model || 'Samsung')}`,
  },
  {
    brand: 'Kodak',
    usbVendorIds: ['040a'],
    aliases: /\b(kodak|alaris|scanmate|i\d{4})\b/i,
    supportsAirScan: false,
    windowsDriverHint: 'Driver WIA/TWAIN oficial Kodak Alaris.',
    linuxPackages: {
      arch: ['sane', 'sane-airscan'],
      debian: ['sane-utils', 'sane-airscan'],
      fedora: ['sane-backends', 'sane-airscan'],
      suse: ['sane-backends', 'sane-airscan'],
    },
    macHint: 'Consulte o suporte Kodak Alaris para driver ICA.',
    driverSearchUrl: (model) =>
      `https://www.alarisworld.com/en-us/support?q=${enc(model || 'Kodak')}`,
  },
  {
    brand: 'Xerox',
    usbVendorIds: ['0924'],
    aliases: /\b(xerox|workcentre|versalink|documate|phaser)\b/i,
    supportsAirScan: true,
    windowsDriverHint: 'Driver WIA / Xerox Global Print & Scan Driver.',
    linuxPackages: {
      arch: ['sane', 'sane-airscan', 'ipp-usb'],
      debian: ['sane-utils', 'sane-airscan', 'ipp-usb'],
      fedora: ['sane-backends', 'sane-airscan', 'ipp-usb'],
      suse: ['sane-backends', 'sane-airscan', 'ipp-usb'],
    },
    macHint: 'Compatível via AirScan ou driver oficial Xerox.',
    driverSearchUrl: (model) =>
      `https://www.support.xerox.com/pt-br/search?q=${enc(model || 'Xerox')}`,
  },
  {
    brand: 'Lexmark',
    usbVendorIds: ['043d'],
    aliases: /\b(lexmark|mx\d+|cx\d+|mb\d+)\b/i,
    supportsAirScan: true,
    windowsDriverHint: 'Driver WIA / Lexmark Universal Driver.',
    linuxPackages: {
      arch: ['sane', 'sane-airscan', 'ipp-usb'],
      debian: ['sane-utils', 'sane-airscan', 'ipp-usb'],
      fedora: ['sane-backends', 'sane-airscan', 'ipp-usb'],
      suse: ['sane-backends', 'sane-airscan', 'ipp-usb'],
    },
    macHint: 'Compatível via AirScan ou driver oficial Lexmark.',
    driverSearchUrl: (model) =>
      `https://support.lexmark.com/pt_br/drivers-downloads.html?q=${enc(model || 'Lexmark')}`,
  },
  {
    brand: 'Kyocera',
    usbVendorIds: ['0482'],
    aliases: /\b(kyocera|ecosys|taskalfa)\b/i,
    supportsAirScan: true,
    windowsDriverHint: 'Kyocera Quick Scan / Driver WIA oficial.',
    linuxPackages: {
      arch: ['sane', 'sane-airscan', 'ipp-usb'],
      debian: ['sane-utils', 'sane-airscan', 'ipp-usb'],
      fedora: ['sane-backends', 'sane-airscan', 'ipp-usb'],
      suse: ['sane-backends', 'sane-airscan', 'ipp-usb'],
    },
    macHint: 'Driver oficial Kyocera para macOS.',
    driverSearchUrl: (model) =>
      `https://www.kyoceradocumentsolutions.com.br/pt/support/downloads.html?q=${enc(model || 'Kyocera')}`,
  },
  {
    brand: 'Pantum',
    usbVendorIds: ['232b'],
    aliases: /\b(pantum|m\d{4}[a-z]*|bm\d+)\b/i,
    supportsAirScan: true,
    windowsDriverHint: 'Driver oficial Pantum (USB e Wi-Fi).',
    linuxPackages: {
      arch: ['sane', 'sane-airscan', 'ipp-usb'],
      debian: ['sane-utils', 'sane-airscan', 'ipp-usb'],
      fedora: ['sane-backends', 'sane-airscan', 'ipp-usb'],
      suse: ['sane-backends', 'sane-airscan', 'ipp-usb'],
    },
    macHint: 'Driver oficial Pantum para macOS.',
    driverSearchUrl: (model) =>
      `https://global.pantum.com/support/download/driver/?q=${enc(model || 'Pantum')}`,
  },
  {
    brand: 'Plustek',
    usbVendorIds: ['07b3'],
    aliases: /\b(plustek|opticpro|smartoffice|mobileoffice)\b/i,
    supportsAirScan: false,
    windowsDriverHint: 'Driver WIA/TWAIN oficial Plustek.',
    linuxPackages: {
      arch: ['sane'],
      debian: ['sane-utils'],
      fedora: ['sane-backends'],
      suse: ['sane-backends'],
    },
    macHint: 'Driver oficial Plustek para macOS.',
    driverSearchUrl: (model) =>
      `https://plustek.com/br/support/drivers-and-downloads.php?q=${enc(model || 'Plustek')}`,
  },
];

export interface DriverMatch {
  brand: string;
  model: string;
  profile?: BrandDriverProfile;
  downloadUrl: string;
  windowsHint: string;
  macHint: string;
  linuxPackages: BrandDriverProfile['linuxPackages'];
}

export function cleanModelQuery(raw: string): string {
  return raw
    .replace(/\b(usb|wi-?fi|network|rede|wsd|escl|airscan|scanner|printer|impressora|series|lan|twain|wia)\b/gi, ' ')
    .replace(/[()[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchDeviceDriver(nameOrModel: string, vendorId?: string): DriverMatch {
  const normalizedVid = vendorId?.toLowerCase().replace(/^0x/, '');
  const profile = BRAND_PROFILES.find(
    (p) =>
      (normalizedVid && p.usbVendorIds.includes(normalizedVid)) ||
      p.aliases.test(nameOrModel),
  );
  const model = cleanModelQuery(nameOrModel) || profile?.brand || 'scanner';
  if (profile) {
    return {
      brand: profile.brand,
      model,
      profile,
      downloadUrl: profile.driverSearchUrl(model),
      windowsHint: profile.windowsDriverHint,
      macHint: profile.macHint,
      linuxPackages: profile.linuxPackages,
    };
  }
  return {
    brand: 'Genérico',
    model,
    downloadUrl: `https://www.google.com/search?q=${enc(`${model} driver oficial download`)}`,
    windowsHint: 'Instale o driver WIA oficial do fabricante ou verifique atualizações no Windows Update.',
    macHint: 'Verifique se o dispositivo aparece em Ajustes do Sistema → Impressoras e Scanners (AirScan).',
    linuxPackages: {
      arch: ['sane', 'sane-airscan', 'ipp-usb', 'avahi'],
      debian: ['sane-utils', 'sane-airscan', 'ipp-usb', 'avahi-daemon'],
      fedora: ['sane-backends', 'sane-airscan', 'ipp-usb', 'avahi'],
      suse: ['sane-backends', 'sane-airscan', 'ipp-usb', 'avahi'],
    },
  };
}

export function inferScannerTransport(id: string, name = '', port = ''): ScannerTransport {
  const joined = `${id} ${name} ${port}`.toLowerCase();
  if (/^(escl|airscan|wsd|net|tcp|http|https|hpaio:\/net|brother\d*:net|epson2:net|pixma:[^u])/i.test(id)) {
    return 'network';
  }
  if (/\b(wi-?fi|wireless|wsd|escl|airscan|bonjour|lan|tcp\/ip|ip_|network|rede)\b|\b\d{1,3}(?:\.\d{1,3}){3}\b/.test(joined)) {
    return 'network';
  }
  if (/\b(usb|libusb|vid_[0-9a-f]{4})\b/.test(joined)) {
    return 'usb';
  }
  if (/\b(virtual|test|simulado|dummy)\b/.test(joined)) {
    return 'virtual';
  }
  return 'unknown';
}

export function inferPrinterConnection(name: string, description = '', uri = ''): PrinterConnection {
  const joined = `${name} ${description} ${uri}`.toLowerCase();
  if (/\b(pdf|xps|onenote|fax|print to|microsoft print|save as|cups-pdf|virtual)\b/.test(joined)) {
    return 'virtual';
  }
  if (/\b(ipp|ipps|http|https|socket|lpd|dnssd|mdns|wsd|wi-?fi|wireless|airprint|network|rede|tcp|bonjour)\b|\b\d{1,3}(?:\.\d{1,3}){3}\b/.test(joined)) {
    return 'network';
  }
  if (/\b(usb\d*|lpt\d*|serial|com\d+)\b/.test(joined)) {
    return 'usb';
  }
  return 'unknown';
}

export function diagnoseDeviceError(
  errorText: string,
  kind: 'scanner' | 'printer',
  platform: string,
  deviceName?: string,
): DeviceErrorDiagnosis | undefined {
  const text = (errorText || '').trim();
  if (!text) return undefined;
  const lower = text.toLowerCase();
  const match = deviceName ? matchDeviceDriver(deviceName) : undefined;

  if (kind === 'scanner') {
    if (/invalidcastexception|convers[aã]o especificada n[aã]o [eé] v[aá]lida|formatid/i.test(text)) {
      return {
        title: 'Incompatibilidade na conversão de imagem do driver WIA',
        cause: 'O driver WIA do scanner retornou um formato bruto (BMP/DIB) que o filtro WIA antigo não conseguiu converter.',
        solution: 'Atualize o driver WIA oficial do fabricante ou ative "Usar interface do scanner" para aquisição alternativa.',
        actionId: match ? `open-driver:${match.model}` : 'windows-update-drivers',
        actionLabel: match ? `Baixar driver ${match.brand}` : 'Verificar drivers no sistema',
      };
    }
    if (/0x80210003|paper.?empty|sem papel|alimentador vazio|document feeder is empty|no documents/i.test(text)) {
      return {
        title: 'Alimentador sem papel',
        cause: 'O scanner informou que não há folhas carregadas no alimentador automático (ADF).',
        solution: 'Insira as folhas alinhadas no alimentador até encostar nos roletes e clique em Digitalizar novamente.',
      };
    }
    if (/0x80210002|paper.?jam|atolad|encravad/i.test(text)) {
      return {
        title: 'Papel atolado no scanner',
        cause: 'O sensor do scanner detectou obstrução no trajeto do papel.',
        solution: 'Abra a tampa do scanner, remova a folha com cuidado, feche a tampa e tente novamente.',
      };
    }
    if (/0x80210006|busy|ocupad|in use|em uso/i.test(text)) {
      return {
        title: 'Scanner ocupado por outro programa',
        cause: 'Outro aplicativo ou serviço está mantendo a sessão do scanner aberta.',
        solution: 'Feche outros programas de digitalização (como software do fabricante), aguarde 5 segundos e tente novamente.',
      };
    }
    if (/0x80210015|stisvc|wia.*servi|service.*stopped|n[aã]o.*iniciado|rpc server/i.test(text) && platform === 'win32') {
      return {
        title: 'Serviço de digitalização do Windows (WIA) parado',
        cause: 'O serviço Aquisição de Imagens do Windows (stisvc) não está em execução.',
        solution: 'Inicie o serviço WIA para que o Windows volte a se comunicar com scanners USB e Wi-Fi.',
        actionId: 'start-wia-service',
        actionLabel: 'Iniciar serviço WIA',
      };
    }
    if (/sane|scanimage|enoent/i.test(lower) && platform === 'linux') {
      return {
        title: 'Pacotes SANE ou driver de rede não instalados',
        cause: 'O sistema Linux precisa dos pacotes SANE e AirScan (eSCL/WSD) para detectar scanners USB e Wi-Fi.',
        solution: 'Instale os pacotes universais de scanner (sane, sane-airscan e ipp-usb) automaticamente.',
        actionId: 'install-linux-scanner-stack',
        actionLabel: 'Instalar drivers universais Linux',
      };
    }
    if (/desconectado|n[aã]o encontrado|offline|timeout|tempo.*esgotado|not found|unreachable/i.test(lower)) {
      return {
        title: 'Scanner não encontrado ou inacessível',
        cause: 'O scanner pode estar desligado, em modo de espera, com cabo USB solto ou em outra rede Wi-Fi.',
        solution: 'Confira energia, cabo USB ou conexão na mesma rede Wi-Fi. Se o driver não estiver instalado, use o assistente de drivers abaixo.',
        actionId: match ? `open-driver:${match.model}` : (platform === 'linux' ? 'install-linux-scanner-stack' : 'refresh-devices'),
        actionLabel: match ? `Buscar driver ${match.brand}` : (platform === 'linux' ? 'Instalar suporte universal' : 'Atualizar dispositivos'),
      };
    }
    return {
      title: 'Falha na comunicação com o scanner',
      cause: text,
      solution: 'Verifique a conexão USB/Wi-Fi, teste o diagnóstico abaixo ou instale o driver oficial do modelo.',
      actionId: match ? `open-driver:${match.model}` : undefined,
      actionLabel: match ? `Buscar driver ${match.brand}` : undefined,
    };
  }

  // Printer errors
  if (/spooler|cups|servi[cç]o.*impress/i.test(lower)) {
    return {
      title: 'Serviço de impressão indisponível',
      cause: platform === 'win32'
        ? 'O serviço Spooler de Impressão do Windows está parado ou travado.'
        : 'O serviço CUPS de impressão não está ativo.',
      solution: 'Reinicie o serviço de impressão do sistema para restabelecer impressoras USB e Wi-Fi.',
      actionId: platform === 'win32' ? 'start-print-spooler' : 'start-cups-service',
      actionLabel: platform === 'win32' ? 'Reiniciar Spooler' : 'Ativar CUPS',
    };
  }
  if (/duplex|frente e verso/i.test(lower)) {
    return {
      title: 'Frente e verso não aceito pelo driver',
      cause: 'A impressora selecionada pode não ter unidade duplex automática ou exigir configuração no diálogo do sistema.',
      solution: 'Selecione "Só frente" ou clique em "Diálogo do sistema" para usar as opções nativas do driver.',
    };
  }
  return {
    title: 'Falha ao enviar para a impressora',
    cause: text,
    solution: 'Verifique se a impressora está ligada, com papel e conectada (cabo USB ou mesma rede Wi-Fi), ou tente imprimir pelo diálogo do sistema.',
    actionId: match ? `open-driver:${match.model}` : undefined,
    actionLabel: match ? `Buscar driver ${match.brand}` : undefined,
  };
}
