import test from 'node:test';
import assert from 'node:assert/strict';
import {
  diagnoseDeviceError,
  inferPrinterConnection,
  inferScannerTransport,
  matchDeviceDriver,
} from '../src/shared/device-drivers';
import {
  DeviceDiagnostics,
  detectLinuxDistro,
  parseLsusbOutput,
} from '../src/main/device-diagnostics';

test('brand driver catalog matches Brother ADS-1000W and major scanner/printer vendors by name or USB VID', () => {
  const brother = matchDeviceDriver('Brother ADS-1000W');
  assert.equal(brother.brand, 'Brother');
  assert.match(brother.downloadUrl, /support\.brother\.com.*ADS-1000W/i);
  assert.ok(brother.linuxPackages.arch.includes('sane-airscan'));

  const byVid = matchDeviceDriver('Unknown USB Device', '04f9');
  assert.equal(byVid.brand, 'Brother');

  const hp = matchDeviceDriver('HP Smart Tank 580', '03f0');
  assert.equal(hp.brand, 'HP');
  assert.ok(hp.linuxPackages.debian.includes('hplip'));

  const epson = matchDeviceDriver('Epson EcoTank L3250');
  assert.equal(epson.brand, 'Epson');
  assert.match(epson.downloadUrl, /epson\.com\.br/i);
});

test('transport and connection inference distinguishes USB, Wi-Fi/Network and virtual devices', () => {
  assert.equal(inferScannerTransport('escl:https://192.168.1.50:443/eSCL/', 'Brother ADS-1000W'), 'network');
  assert.equal(inferScannerTransport('airscan:w0:Brother ADS-1000W', 'Brother ADS-1000W'), 'network');
  assert.equal(inferScannerTransport('brother4:bus2;dev1', 'Brother USB'), 'usb');

  assert.equal(inferPrinterConnection('Microsoft Print to PDF'), 'virtual');
  assert.equal(inferPrinterConnection('Brother HL-L2350DW', '', 'ipp://192.168.0.25/ipp/print'), 'network');
  assert.equal(inferPrinterConnection('Epson L3250', 'USB001'), 'usb');
});

test('error diagnosis identifies WIA InvalidCastException, paper empty, stopped services and SANE issues', () => {
  const wiaCast = diagnoseDeviceError(
    'Conversão especificada não é válida. InvalidCastException FormatID',
    'scanner',
    'win32',
    'Brother ADS-1000W',
  );
  assert.ok(wiaCast);
  assert.match(wiaCast.title, /WIA/i);
  assert.match(wiaCast.actionId ?? '', /^open-driver:/);

  const paperEmpty = diagnoseDeviceError('0x80210003 Document feeder is empty', 'scanner', 'win32');
  assert.ok(paperEmpty);
  assert.match(paperEmpty.title, /sem papel/i);

  const spooler = diagnoseDeviceError('Serviço Spooler de impressão parado', 'printer', 'win32');
  assert.ok(spooler);
  assert.equal(spooler.actionId, 'start-print-spooler');
});

test('Linux distro detection and lsusb hardware parsing work for Arch/Omarchy, Ubuntu and Fedora', () => {
  assert.equal(detectLinuxDistro('ID=omarchy\nID_LIKE=arch\nPRETTY_NAME="Omarchy Linux"').family, 'arch');
  assert.equal(detectLinuxDistro('ID=ubuntu\nID_LIKE=debian\nPRETTY_NAME="Ubuntu 24.04"').family, 'debian');
  assert.equal(detectLinuxDistro('ID=fedora\nPRETTY_NAME="Fedora Linux 42"').family, 'fedora');

  const usb = parseLsusbOutput([
    'Bus 001 Device 004: ID 04f9:02eb Brother Industries, Ltd ADS-1000W',
    'Bus 001 Device 002: ID 046d:c52b Logitech, Inc. Unifying Receiver',
    'Bus 002 Device 003: ID 03f0:1234 HP, Inc. Optical Mouse',
  ].join('\n'));
  assert.equal(usb.length, 1);
  assert.equal(usb[0]!.vendor, 'Brother');
  assert.equal(usb[0]!.vendorId, '04f9');
});

test('DeviceDiagnostics emulates Windows scanner diagnosis and one-click driver URL opening', async () => {
  const opened: string[] = [];
  const diag = new DeviceDiagnostics({
    platform: 'win32',
    openExternal: async (url) => { opened.push(url); },
    execute: async (_file, args) => {
      const cmd = args.join(' ');
      if (cmd.includes('Get-Service')) return { ok: true, stdout: 'Stopped', stderr: '' };
      if (cmd.includes('Get-PnpDevice')) {
        return {
          ok: true,
          stdout: JSON.stringify([{
            FriendlyName: 'Brother ADS-1000W',
            Status: 'Error',
            InstanceId: 'USB\\VID_04F9&PID_02EB\\1234',
            Manufacturer: 'Brother',
          }]),
          stderr: '',
        };
      }
      return { ok: true, stdout: '', stderr: '' };
    },
  });

  const report = await diag.diagnose({
    kind: 'scanner',
    deviceName: 'Brother ADS-1000W',
    errorText: 'stisvc stopped',
  });
  assert.equal(report.checks[0]!.id, 'stisvc');
  assert.equal(report.checks[0]!.status, 'error');
  assert.equal(report.checks[0]!.actionId, 'start-wia-service');
  assert.equal(report.hardware.length, 1);
  assert.equal(report.hardware[0]!.vendor, 'Brother');

  const fix = await diag.runFix('open-driver:Brother ADS-1000W');
  assert.equal(fix.ok, true);
  assert.match(opened[0]!, /support\.brother\.com.*ADS-1000W/i);
});

test('DeviceDiagnostics emulates Linux Arch/Omarchy scanner stack diagnosis and pkexec installation', async () => {
  const commands: string[] = [];
  const diag = new DeviceDiagnostics({
    platform: 'linux',
    osRelease: 'ID=arch\nPRETTY_NAME="Omarchy / Arch Linux"',
    exists: () => false,
    execute: async (file, args) => {
      commands.push(`${file} ${args.join(' ')}`);
      if (file === 'which' && args[0] === 'scanimage') return { ok: false, stdout: '', stderr: '' };
      if (file === 'lsusb') return { ok: true, stdout: 'Bus 001 Device 004: ID 04f9:02eb Brother Industries, Ltd ADS-1000W', stderr: '' };
      if (file === 'systemctl') return { ok: false, stdout: 'inactive', stderr: '' };
      return { ok: true, stdout: '', stderr: '' };
    },
  });

  const report = await diag.diagnose({ kind: 'scanner', knownDevices: [] });
  assert.equal(report.distro, 'Omarchy / Arch Linux');
  assert.ok(report.checks.some((c) => c.id === 'sane' && c.status === 'error'));
  assert.ok(report.checks.some((c) => c.id === 'sane-airscan' && c.status === 'warning'));
  assert.equal(report.hardware[0]!.vendor, 'Brother');

  const fix = await diag.runFix('install-linux-scanner-stack');
  assert.equal(fix.ok, true);
  assert.ok(commands.some((c) => c.includes('/usr/bin/pkexec /usr/bin/pacman -S --needed --noconfirm sane sane-airscan ipp-usb avahi')));
});

test('DeviceDiagnostics emulates macOS scanner and printer checks', async () => {
  const diag = new DeviceDiagnostics({
    platform: 'darwin',
    exists: () => true,
    execute: async () => ({ ok: true, stdout: 'printer Brother_ADS is idle.', stderr: '' }),
  });
  const scanReport = await diag.diagnose({ kind: 'scanner', deviceName: 'Brother ADS-1000W' });
  assert.equal(scanReport.checks[0]!.status, 'ok');
  const printReport = await diag.diagnose({ kind: 'printer' });
  assert.equal(printReport.checks[0]!.status, 'ok');
});
