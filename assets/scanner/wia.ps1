param([string]$Action, [string]$DeviceId, [string]$Folder, [string]$Options)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

Add-Type -AssemblyName System.Drawing

$WIA_FORMAT_PNG = '{B96B3CAF-0728-11D3-9D7B-0000F81EF32E}'
$WIA_FORMAT_BMP = '{B96B3CAB-0728-11D3-9D7B-0000F81EF32E}'
$WIA_CATEGORY_FLATBED = '{FB607B1F-43F3-488B-855B-FB703EC342A6}'
$WIA_CATEGORY_FEEDER  = '{FE131934-F84C-42AD-8DA4-6129CDDD7288}'

function Get-WiaProperty($Properties, [int]$Id) {
  foreach ($prop in $Properties) {
    if ($prop.PropertyID -eq $Id) { return $prop }
  }
  return $null
}

function Get-WiaPropertyString($Properties, [string]$Name) {
  try {
    $prop = $Properties.Item($Name)
    if ($prop) { return [string]$prop.Value }
  } catch {}
  return ''
}

function Set-WiaPropertySafe($Properties, [int]$Id, $Value, [switch]$ClampNumeric) {
  $prop = Get-WiaProperty $Properties $Id
  if ($null -eq $prop) { return $false }
  try {
    if ($prop.IsReadOnly) { return $false }
  } catch {}
  $target = $Value
  if ($ClampNumeric) {
    try {
      $subType = [int]$prop.SubType
      if ($subType -eq 1) {
        # RangeSubType
        $minVal = [int]$prop.SubTypeMin
        $maxVal = [int]$prop.SubTypeMax
        $step   = [int]$prop.SubTypeStep
        $num    = [int]$target
        if ($num -lt $minVal) { $num = $minVal }
        if ($num -gt $maxVal) { $num = $maxVal }
        if ($step -gt 1) {
          $num = $minVal + [int]([Math]::Round(($num - $minVal) / $step) * $step)
          if ($num -gt $maxVal) { $num = $maxVal }
        }
        $target = $num
      } elseif ($subType -eq 2) {
        # ListSubType: pick closest supported value
        $best = $null
        $bestDiff = [double]::PositiveInfinity
        foreach ($candidate in $prop.SubTypeValues) {
          $diff = [Math]::Abs([double]$candidate - [double]$target)
          if ($diff -lt $bestDiff) {
            $bestDiff = $diff
            $best = $candidate
          }
        }
        if ($null -ne $best) { $target = $best }
      }
    } catch {}
  }
  try {
    $prop.Value = $target
    return $true
  } catch {
    return $false
  }
}

function Test-WiaPaperEmpty($ErrorRecord) {
  $ex = $ErrorRecord.Exception
  while ($ex) {
    if ($ex.HResult -eq -2145320957 -or $ex.HResult -eq -2145320949) { return $true } # 0x80210003 PAPER_EMPTY, 0x8021000B NO_MORE_ITEMS
    if ($ex.Message -match '0x80210003|0x8021000B|paper\s*empty|sem\s*papel|alimentador\s*vazio|no\s*documents') { return $true }
    $ex = $ex.InnerException
  }
  return $false
}

function Test-WiaCanceled($ErrorRecord) {
  $ex = $ErrorRecord.Exception
  while ($ex) {
    if ($ex.HResult -eq -2145320944 -or $ex.HResult -eq -2147023673) { return $true } # WIA_ERROR_USER_INTERVENTION / ERROR_CANCELLED
    if ($ex.Message -match 'cancel|0x80210010') { return $true }
    $ex = $ex.InnerException
  }
  return $false
}

function Save-WiaImageAsPng($WiaImage, [string]$OutPath, [string]$WorkFolder) {
  # Avoid WIA.ImageProcess Convert filter, which throws System.InvalidCastException in PowerShell 5.1 on many WIA 2.0 drivers (e.g. Brother ADS-1000W).
  try {
    [byte[]]$bytes = $WiaImage.FileData.BinaryData
    if ($bytes -and $bytes.Length -ge 8 -and
        $bytes[0] -eq 137 -and $bytes[1] -eq 80 -and $bytes[2] -eq 78 -and $bytes[3] -eq 71 -and
        $bytes[4] -eq 13 -and $bytes[5] -eq 10 -and $bytes[6] -eq 26 -and $bytes[7] -eq 10) {
      [System.IO.File]::WriteAllBytes($OutPath, $bytes)
      return
    }
    if ($bytes -and $bytes.Length -gt 0) {
      $ms = [System.IO.MemoryStream]::new($bytes)
      $img = $null
      try {
        $img = [System.Drawing.Image]::FromStream($ms)
        $img.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)
        return
      } finally {
        if ($img) { $img.Dispose() }
        $ms.Dispose()
      }
    }
  } catch {}

  # Fallback: let WIA write its native format to a temp file and convert via System.Drawing.
  $tmp = Join-Path $WorkFolder ('raw-' + [guid]::NewGuid().ToString('N') + '.tmp')
  try {
    $WiaImage.SaveFile($tmp)
    $img = [System.Drawing.Image]::FromFile($tmp)
    try {
      $img.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)
    } finally {
      $img.Dispose()
    }
  } finally {
    if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue }
  }
}

function Invoke-WiaTransfer($Item, $Dialog, [bool]$UseNativeUi) {
  if ($UseNativeUi) {
    try { return $Dialog.ShowTransfer($Item, $WIA_FORMAT_PNG, $false) }
    catch {
      if ((Test-WiaPaperEmpty $_) -or (Test-WiaCanceled $_)) { return $null }
      try { return $Dialog.ShowTransfer($Item, $WIA_FORMAT_BMP, $false) }
      catch {
        if ((Test-WiaPaperEmpty $_) -or (Test-WiaCanceled $_)) { return $null }
        return $Dialog.ShowTransfer($Item)
      }
    }
  }
  try { return $Item.Transfer($WIA_FORMAT_PNG) }
  catch {
    if ((Test-WiaPaperEmpty $_) -or (Test-WiaCanceled $_)) { return $null }
    try { return $Item.Transfer($WIA_FORMAT_BMP) }
    catch {
      if ((Test-WiaPaperEmpty $_) -or (Test-WiaCanceled $_)) { return $null }
      try { return $Item.Transfer() }
      catch {
        if ((Test-WiaPaperEmpty $_) -or (Test-WiaCanceled $_)) { return $null }
        throw
      }
    }
  }
}

function Select-WiaItem($Device, [string]$Source) {
  $wantFeeder = ($Source -eq 'Alimentador' -or $Source -eq 'Alimentador duplex')
  $wantFlatbed = ($Source -eq 'Mesa')
  $preferred = $null
  foreach ($candidate in $Device.Items) {
    $catProp = Get-WiaProperty $candidate.Properties 4125 # WIA_IPA_ITEM_CATEGORY
    if ($catProp) {
      $cat = [string]$catProp.Value
      if ($wantFeeder -and $cat -ieq $WIA_CATEGORY_FEEDER) { $preferred = $candidate; break }
      if ($wantFlatbed -and $cat -ieq $WIA_CATEGORY_FLATBED) { $preferred = $candidate; break }
    }
  }
  if ($preferred) { return $preferred }
  return $Device.Items.Item(1)
}

$manager = New-Object -ComObject WIA.DeviceManager
$devices = @($manager.DeviceInfos | Where-Object { $_.Type -eq 1 })

if ($Action -eq 'list') {
  $result = @($devices | ForEach-Object {
    $name = Get-WiaPropertyString $_.Properties 'Name'
    $manufacturer = Get-WiaPropertyString $_.Properties 'Manufacturer'
    $port = Get-WiaPropertyString $_.Properties 'Port'
    $desc = Get-WiaPropertyString $_.Properties 'Description'
    $joined = "$($_.DeviceID) $name $port $desc"
    $transport = if ($joined -match '(?i)wsd|wi-?fi|wireless|network|tcp|ip_|escl|\b\d{1,3}(\.\d{1,3}){3}\b') { 'network' }
                 elseif ($joined -match '(?i)usb|vid_') { 'usb' }
                 else { 'unknown' }
    @{
      id = $_.DeviceID
      name = if ($name) { $name } else { 'Scanner WIA' }
      manufacturer = $manufacturer
      transport = $transport
      address = $port
    }
  })
  ConvertTo-Json -InputObject $result -Compress
  exit
}

$info = $devices | Where-Object { $_.DeviceID -eq $DeviceId } | Select-Object -First 1
if (!$info) { throw 'Scanner desconectado ou não encontrado pelo WIA.' }
$device = $info.Connect()

$capability = Get-WiaProperty $device.Properties 3086 # WIA_DPS_DOCUMENT_HANDLING_CAPABILITIES
$flags = if ($capability) { [int]$capability.Value } else { 0 }

# Also inspect WIA 2.0 item categories in case capability flags omit feeder/flatbed.
$hasFlatbedItem = $false
$hasFeederItem = $false
foreach ($candidate in $device.Items) {
  $catProp = Get-WiaProperty $candidate.Properties 4125
  if ($catProp) {
    $cat = [string]$catProp.Value
    if ($cat -ieq $WIA_CATEGORY_FLATBED) { $hasFlatbedItem = $true }
    if ($cat -ieq $WIA_CATEGORY_FEEDER)  { $hasFeederItem = $true }
  }
}

$sources = @()
if (($flags -band 2) -or $hasFlatbedItem) { $sources += 'Mesa' }
if (($flags -band 1) -or $hasFeederItem)  { $sources += 'Alimentador' }
if ($flags -band 4)                       { $sources += 'Alimentador duplex' }
if ($sources.Count -eq 0)                 { $sources += 'Padrão do driver' }

$supportsDuplex = [bool]($flags -band 4)
$supportsBatch  = [bool](($flags -band 1) -or $hasFeederItem)

if ($Action -eq 'capabilities') {
  @{
    sources = $sources
    nativeUi = $true
    supportsDuplex = $supportsDuplex
    supportsBatch = $supportsBatch
    description = if ($supportsBatch) {
      'Windows WIA • compatível com digitalização contínua (lote) no alimentador e frente e verso quando suportado pelo driver.'
    } else {
      'Windows WIA • digitalização de mesa ou uma folha por vez.'
    }
  } | ConvertTo-Json -Compress
  exit
}

if ($Action -ne 'scan') { throw 'Ação WIA inválida.' }

$o = $Options | ConvertFrom-Json
if ($sources -notcontains $o.source) { throw 'Origem indisponível no driver WIA.' }

$isFeeder = ($o.source -eq 'Alimentador' -or $o.source -eq 'Alimentador duplex')
$isDuplex = ($o.source -eq 'Alimentador duplex')
$batch = if ($null -ne $o.PSObject.Properties['batch']) { [bool]$o.batch } else { $isFeeder }

$dialog = New-Object -ComObject WIA.CommonDialog
$handling = switch ($o.source) {
  'Mesa'               { 2 }
  'Alimentador'        { 1 }
  'Alimentador duplex' { 5 } # FEEDER (1) | DUPLEX (4)
  default              { $null }
}

if ($null -ne $handling) {
  $null = Set-WiaPropertySafe $device.Properties 3088 $handling
}
if ($isFeeder) {
  # WIA_DPS_PAGES (3096): 0 = all pages in feeder, 1 = single sheet (2 sides if duplex).
  $targetPages = if ($batch) { 0 } else { 1 }
  $null = Set-WiaPropertySafe $device.Properties 3096 $targetPages -ClampNumeric
}

$item = Select-WiaItem $device $o.source
$maxPages = if ($isFeeder -and $batch) { 100 } elseif ($isDuplex) { 2 } else { 1 }

if (!$o.nativeUi) {
  $null = Set-WiaPropertySafe $item.Properties 6147 ([int]$o.dpi) -ClampNumeric # Horizontal Resolution
  $null = Set-WiaPropertySafe $item.Properties 6148 ([int]$o.dpi) -ClampNumeric # Vertical Resolution
  $intent = switch ($o.color) { 'color' { 1 } 'gray' { 2 } 'bw' { 4 } default { 1 } }
  if (-not (Set-WiaPropertySafe $item.Properties 6146 $intent)) {
    $dataType = switch ($o.color) { 'color' { 3 } 'gray' { 2 } 'bw' { 0 } default { 3 } }
    $null = Set-WiaPropertySafe $item.Properties 4103 $dataType
  }
  $paper = switch ($o.paper) {
    'A3'     { @(297, 420) }
    'A5'     { @(148, 210) }
    'Carta'  { @(215.9, 279.4) }
    'Ofício' { @(215.9, 355.6) }
    default  { @(210, 297) }
  }
  $actualDpiX = $o.dpi
  $actualDpiY = $o.dpi
  $dpiPropX = Get-WiaProperty $item.Properties 6147
  $dpiPropY = Get-WiaProperty $item.Properties 6148
  if ($dpiPropX) { try { $actualDpiX = [int]$dpiPropX.Value } catch {} }
  if ($dpiPropY) { try { $actualDpiY = [int]$dpiPropY.Value } catch {} }

  $null = Set-WiaPropertySafe $item.Properties 6149 0 -ClampNumeric # Horizontal Start Position
  $null = Set-WiaPropertySafe $item.Properties 6150 0 -ClampNumeric # Vertical Start Position
  $null = Set-WiaPropertySafe $item.Properties 6151 ([int][Math]::Round($paper[0] / 25.4 * $actualDpiX)) -ClampNumeric # Horizontal Extent
  $null = Set-WiaPropertySafe $item.Properties 6152 ([int][Math]::Round($paper[1] / 25.4 * $actualDpiY)) -ClampNumeric # Vertical Extent
} else {
  try { $null = $dialog.ShowItemProperties($item, $false) } catch {}
}

$captured = 0
for ($n = 1; $n -le $maxPages; $n++) {
  if ($n -gt 1 -and $isFeeder) {
    # Check WIA_DPS_DOCUMENT_HANDLING_STATUS (3087) if available; keep going for back side of duplex.
    $statusProp = Get-WiaProperty $device.Properties 3087
    if ($statusProp) {
      try {
        $statusVal = [int]$statusProp.Value
        $feedReady = ($statusVal -band 1) -ne 0
        if (-not $feedReady -and (-not $isDuplex -or ($captured % 2 -eq 0))) { break }
      } catch {}
    }
  }

  $image = Invoke-WiaTransfer $item $dialog ([bool]$o.nativeUi)
  if (!$image) { break }

  $captured++
  $outFile = Join-Path $Folder ('page-{0:D4}.png' -f $captured)
  Save-WiaImageAsPng $image $outFile $Folder

  if (-not $isFeeder) { break }
  if (-not $batch -and (($isDuplex -and $captured -ge 2) -or (-not $isDuplex -and $captured -ge 1))) { break }
}
