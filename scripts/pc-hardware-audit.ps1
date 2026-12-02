$ErrorActionPreference = "SilentlyContinue"
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)

$collectorsList = New-Object System.Collections.ArrayList
function Add-CollectorUsed {
  param([string]$Name)
  if (-not [string]::IsNullOrWhiteSpace($Name) -and -not $collectorsList.Contains($Name)) {
    [void]$collectorsList.Add($Name)
  }
}

$script:HasWmic = $null -ne (Get-Command wmic -ErrorAction SilentlyContinue)

function Invoke-WmicCsv {
  param([string]$ArgsText)
  if (-not $script:HasWmic) { return @() }
  try {
    $rawLines = & wmic.exe ($ArgsText -split '\s+') /format:csv 2>$null
    $csvLines = @($rawLines | Where-Object { -not [string]::IsNullOrWhiteSpace($_) } | ForEach-Object { $_.Trim() })
    if ($csvLines.Count -lt 2) { return @() }
    return @($csvLines | ConvertFrom-Csv)
  } catch {
    return @()
  }
}

function Invoke-WmicValue {
  param([string]$ArgsText)
  $map = @{}
  if (-not $script:HasWmic) { return $map }
  try {
    $rawLines = & wmic.exe ($ArgsText -split '\s+') /value 2>$null
    foreach ($line in $rawLines) {
      if ($line -match '^([^=]+)=(.*)$') {
        $k = $Matches[1].Trim()
        $v = $Matches[2].Trim()
        if ($k -and -not $map.ContainsKey($k)) {
          $map[$k] = $v
        }
      }
    }
  } catch {}
  return $map
}

function Safe-Round {
  param([double]$Value, [int]$Digits = 2)
  return [Math]::Round($Value, $Digits)
}

function Map-Arch {
  param([int]$Code)
  switch ($Code) {
    0 { return "x86" }
    5 { return "ARM" }
    9 { return "x64" }
    12 { return "ARM64" }
    default { return "x64" }
  }
}

function Map-SmbiosMemoryType {
  param([int]$SmbiosCode, [int]$LegacyCode = 0)
  switch ($SmbiosCode) {
    20 { return "DDR" }
    21 { return "DDR2" }
    22 { return "DDR2 FB-DIMM" }
    24 { return "DDR3" }
    26 { return "DDR4" }
    27 { return "LPDDR" }
    28 { return "LPDDR2" }
    29 { return "LPDDR3" }
    30 { return "LPDDR4" }
    34 { return "DDR5" }
    35 { return "LPDDR5" }
    default {
      switch ($LegacyCode) {
        20 { return "DDR" }
        21 { return "DDR2" }
        24 { return "DDR3" }
        26 { return "DDR4" }
        34 { return "DDR5" }
        default { return "Desconocido" }
      }
    }
  }
}

function Format-CimDateIso {
  param($RawDate)
  if ($null -eq $RawDate) { return $null }
  try {
    if ($RawDate -is [DateTime]) {
      return $RawDate.ToString("yyyy-MM-dd")
    }
    $rawStr = ([string]$RawDate).Trim()
    if ([string]::IsNullOrWhiteSpace($rawStr)) { return $null }
    if ($rawStr -match '^(\d{4})(\d{2})(\d{2})') {
      return "$($Matches[1])-$($Matches[2])-$($Matches[3])"
    }
    $parsed = [Management.ManagementDateTimeConverter]::ToDateTime($rawStr)
    return $parsed.ToString("yyyy-MM-dd")
  } catch {
    try {
      return ([DateTime]$RawDate).ToString("yyyy-MM-dd")
    } catch {
      return $null
    }
  }
}

function Parse-LinkSpeedMbps {
  param([string]$LinkSpeed, [UInt64]$SpeedBps = 0)
  if ($SpeedBps -gt 0 -and $SpeedBps -lt 1000000000000) {
    return [int][Math]::Round($SpeedBps / 1000000.0)
  }
  if ([string]::IsNullOrWhiteSpace($LinkSpeed)) { return 0 }
  $s = $LinkSpeed.Trim()
  if ($s -match '([\d.,]+)\s*Gbps') {
    $val = [double]($Matches[1] -replace ',', '.')
    return [int][Math]::Round($val * 1000)
  }
  if ($s -match '([\d.,]+)\s*Mbps') {
    $val = [double]($Matches[1] -replace ',', '.')
    return [int][Math]::Round($val)
  }
  if ($s -match '([\d.,]+)\s*Kbps') {
    $val = [double]($Matches[1] -replace ',', '.')
    return [int][Math]::Round($val / 1000.0)
  }
  return 0
}

function Parse-SystemInfoMb {
  param([string]$Text)
  if ([string]::IsNullOrWhiteSpace($Text)) { return 0.0 }
  if ($Text -match '([\d.,]+)\s*MB') {
    $numStr = $Matches[1] -replace '[.,](?=\d{3}(?:\D|$))', '' -replace ',', '.'
    try { return [double]$numStr * 1MB } catch { return 0.0 }
  }
  if ($Text -match '([\d.,]+)\s*GB') {
    $numStr = $Matches[1] -replace ',', '.'
    try { return [double]$numStr * 1GB } catch { return 0.0 }
  }
  return 0.0
}

$script:SystemInfoCache = $null
function Get-SystemInfoLines {
  if ($null -eq $script:SystemInfoCache) {
    try {
      $script:SystemInfoCache = @(& systeminfo.exe 2>$null)
      if ($script:SystemInfoCache.Count -gt 0) {
        Add-CollectorUsed "CMD"
      }
    } catch {
      $script:SystemInfoCache = @()
    }
  }
  return $script:SystemInfoCache
}

# 1. CPU (CIM -> WMI -> Registry + wmic cpu)
$cpuInfo = @{
  name = "Desconocido"
  cores = 0
  logicalProcessors = 0
  maxClockMhz = 0
  architecture = "x64"
  loadPercent = $null
}
$cpuCollected = $false
try {
  $procs = @(Get-CimInstance -ClassName Win32_Processor -OperationTimeoutSec 6 | Where-Object { $null -ne $_ -and -not [string]::IsNullOrWhiteSpace([string]$_.Name) })
  if ($procs.Count -gt 0) {
    $p0 = $procs[0]
    $totalCores = ($procs | Measure-Object -Property NumberOfCores -Sum).Sum
    $totalLogical = ($procs | Measure-Object -Property NumberOfLogicalProcessors -Sum).Sum
    $avgLoad = ($procs | Where-Object { $null -ne $_.LoadPercentage } | Measure-Object -Property LoadPercentage -Average).Average
    $cpuInfo = @{
      name = ([string]$p0.Name).Trim()
      cores = [int]$totalCores
      logicalProcessors = [int]$totalLogical
      maxClockMhz = [int]$p0.MaxClockSpeed
      architecture = (Map-Arch -Code ([int]$p0.Architecture))
      loadPercent = if ($null -ne $avgLoad) { [int][Math]::Round($avgLoad) } else { $null }
    }
    Add-CollectorUsed "CIM"
    $cpuCollected = $true
  }
} catch {}

if (-not $cpuCollected) {
  try {
    $procs = @(Get-WmiObject -Class Win32_Processor -ErrorAction Stop | Where-Object { $null -ne $_ -and -not [string]::IsNullOrWhiteSpace([string]$_.Name) })
    if ($procs.Count -gt 0) {
      $p0 = $procs[0]
      $totalCores = ($procs | Measure-Object -Property NumberOfCores -Sum).Sum
      $totalLogical = ($procs | Measure-Object -Property NumberOfLogicalProcessors -Sum).Sum
      $avgLoad = ($procs | Where-Object { $null -ne $_.LoadPercentage } | Measure-Object -Property LoadPercentage -Average).Average
      $cpuInfo = @{
        name = ([string]$p0.Name).Trim()
        cores = [int]$totalCores
        logicalProcessors = [int]$totalLogical
        maxClockMhz = [int]$p0.MaxClockSpeed
        architecture = (Map-Arch -Code ([int]$p0.Architecture))
        loadPercent = if ($null -ne $avgLoad) { [int][Math]::Round($avgLoad) } else { $null }
      }
      Add-CollectorUsed "WMI"
      $cpuCollected = $true
    }
  } catch {}
}

if (-not $cpuCollected) {
  try {
    $regCpuRoot = "HKLM:\HARDWARE\DESCRIPTION\System\CentralProcessor"
    if (Test-Path "$regCpuRoot\0") {
      $cpu0 = Get-ItemProperty -Path "$regCpuRoot\0" -ErrorAction SilentlyContinue
      $subKeys = @(Get-ChildItem -Path $regCpuRoot -ErrorAction SilentlyContinue)
      $logicalCount = if ($subKeys.Count -gt 0) { $subKeys.Count } else { [Environment]::ProcessorCount }
      $regName = if ($cpu0.ProcessorNameString) { ([string]$cpu0.ProcessorNameString).Trim() } else { "Desconocido" }
      $regMhz = if ($cpu0.'~MHz') { [int]$cpu0.'~MHz' } else { 0 }
      $archStr = if ([Environment]::Is64BitOperatingSystem) { "x64" } else { "x86" }
      $cpuInfo = @{
        name = $regName
        cores = [int]$logicalCount
        logicalProcessors = [int]$logicalCount
        maxClockMhz = $regMhz
        architecture = $archStr
        loadPercent = $null
      }
      Add-CollectorUsed "Registry"
      $cpuCollected = $true
    }
  } catch {}

  try {
    $wmicCpu = Invoke-WmicCsv "cpu get Name,NumberOfCores,NumberOfLogicalProcessors,MaxClockSpeed,LoadPercentage,Architecture"
    if ($wmicCpu.Count -gt 0) {
      $c0 = $wmicCpu[0]
      $coresSum = ($wmicCpu | ForEach-Object { [int]($_.NumberOfCores -as [int]) } | Measure-Object -Sum).Sum
      $logSum = ($wmicCpu | ForEach-Object { [int]($_.NumberOfLogicalProcessors -as [int]) } | Measure-Object -Sum).Sum
      if (-not [string]::IsNullOrWhiteSpace([string]$c0.Name)) { $cpuInfo.name = ([string]$c0.Name).Trim() }
      if ($coresSum -gt 0) { $cpuInfo.cores = [int]$coresSum }
      if ($logSum -gt 0) { $cpuInfo.logicalProcessors = [int]$logSum }
      if ([int]($c0.MaxClockSpeed -as [int]) -gt 0) { $cpuInfo.maxClockMhz = [int]$c0.MaxClockSpeed }
      if ($null -ne $c0.LoadPercentage -and $c0.LoadPercentage -match '^\d+$') { $cpuInfo.loadPercent = [int]$c0.LoadPercentage }
      if ($c0.Architecture -match '^\d+$') { $cpuInfo.architecture = (Map-Arch -Code ([int]$c0.Architecture)) }
      Add-CollectorUsed "CMD"
    }
  } catch {}
}

# 2. OS & RAM baseline (CIM -> WMI -> Registry / wmic / systeminfo)
$osInfo = @{
  caption = "Windows"
  version = ""
  buildNumber = ""
  hostname = [System.Environment]::MachineName
  uptimeHours = 0
  isAdmin = $false
}
$isAdmin = $false
try {
  $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
  $principal = [Security.Principal.WindowsPrincipal]::new($identity)
  $isAdmin = $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
} catch {}
$osInfo.isAdmin = [bool]$isAdmin

$osObj = $null
$osCollected = $false
try {
  $osObj = Get-CimInstance -ClassName Win32_OperatingSystem -OperationTimeoutSec 6
  if ($null -ne $osObj -and -not [string]::IsNullOrWhiteSpace([string]$osObj.Caption)) {
    $uptimeHrs = 0
    if ($null -ne $osObj.LastBootUpTime) {
      $uptimeHrs = Safe-Round ((Get-Date) - $osObj.LastBootUpTime).TotalHours 1
    }
    $osInfo = @{
      caption = ([string]$osObj.Caption).Trim()
      version = ([string]$osObj.Version).Trim()
      buildNumber = ([string]$osObj.BuildNumber).Trim()
      hostname = [System.Environment]::MachineName
      uptimeHours = [double]$uptimeHrs
      isAdmin = [bool]$isAdmin
    }
    Add-CollectorUsed "CIM"
    $osCollected = $true
  }
} catch {}

if (-not $osCollected) {
  try {
    $osObj = Get-WmiObject -Class Win32_OperatingSystem -ErrorAction Stop
    if ($null -ne $osObj -and -not [string]::IsNullOrWhiteSpace([string]$osObj.Caption)) {
      $uptimeHrs = 0
      if ($null -ne $osObj.LastBootUpTime) {
        $bootDt = [Management.ManagementDateTimeConverter]::ToDateTime([string]$osObj.LastBootUpTime)
        $uptimeHrs = Safe-Round ((Get-Date) - $bootDt).TotalHours 1
      }
      $osInfo = @{
        caption = ([string]$osObj.Caption).Trim()
        version = ([string]$osObj.Version).Trim()
        buildNumber = ([string]$osObj.BuildNumber).Trim()
        hostname = [System.Environment]::MachineName
        uptimeHours = [double]$uptimeHrs
        isAdmin = [bool]$isAdmin
      }
      Add-CollectorUsed "WMI"
      $osCollected = $true
    }
  } catch {}
}

if (-not $osCollected) {
  try {
    $ntReg = Get-ItemProperty -Path "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion" -ErrorAction SilentlyContinue
    if ($null -ne $ntReg -and $ntReg.ProductName) {
      $osInfo.caption = ([string]$ntReg.ProductName).Trim()
      $osInfo.version = if ($ntReg.DisplayVersion) { ([string]$ntReg.DisplayVersion).Trim() } else { [string]$ntReg.ReleaseId }
      $osInfo.buildNumber = if ($ntReg.CurrentBuildNumber) { ([string]$ntReg.CurrentBuildNumber).Trim() } else { "" }
      Add-CollectorUsed "Registry"
      $osCollected = $true
    }
  } catch {}
}

# RAM
$ramInfo = @{
  totalGb = 0
  freeGb = 0
  usedPercent = 0
  speedMhz = 0
  memoryType = "Desconocido"
  slotsUsed = 0
  slotsTotal = 0
}
try {
  $totalBytes = 0.0
  $freeBytes = 0.0
  if ($null -ne $osObj -and [double]$osObj.TotalVisibleMemorySize -gt 0) {
    $totalBytes = [double]$osObj.TotalVisibleMemorySize * 1024.0
    $freeBytes = [double]$osObj.FreePhysicalMemory * 1024.0
  }
  if ($totalBytes -le 0) {
    try {
      $cs = Get-CimInstance -ClassName Win32_ComputerSystem -OperationTimeoutSec 6
      if ($null -ne $cs -and [double]$cs.TotalPhysicalMemory -gt 0) {
        $totalBytes = [double]$cs.TotalPhysicalMemory
        Add-CollectorUsed "CIM"
      }
    } catch {}
  }
  if ($totalBytes -le 0) {
    try {
      $csWmi = Get-WmiObject -Class Win32_ComputerSystem -ErrorAction Stop
      if ($null -ne $csWmi -and [double]$csWmi.TotalPhysicalMemory -gt 0) {
        $totalBytes = [double]$csWmi.TotalPhysicalMemory
        Add-CollectorUsed "WMI"
      }
    } catch {}
  }
  if ($totalBytes -le 0) {
    $wmicOs = Invoke-WmicValue "OS get TotalVisibleMemorySize,FreePhysicalMemory"
    if ($wmicOs.ContainsKey("TotalVisibleMemorySize") -and [double]$wmicOs["TotalVisibleMemorySize"] -gt 0) {
      $totalBytes = [double]$wmicOs["TotalVisibleMemorySize"] * 1024.0
      if ($wmicOs.ContainsKey("FreePhysicalMemory")) {
        $freeBytes = [double]$wmicOs["FreePhysicalMemory"] * 1024.0
      }
      Add-CollectorUsed "CMD"
    }
  }
  if ($totalBytes -le 0) {
    $siLines = Get-SystemInfoLines
    foreach ($ln in $siLines) {
      if ($ln -match '(?i)(Total Physical Memory|Memoria f[ií]sica total)\s*:\s*(.+)$') {
        $parsedTotal = Parse-SystemInfoMb $Matches[2]
        if ($parsedTotal -gt 0) { $totalBytes = $parsedTotal }
      } elseif ($ln -match '(?i)(Available Physical Memory|Memoria f[ií]sica disponible)\s*:\s*(.+)$') {
        $parsedFree = Parse-SystemInfoMb $Matches[2]
        if ($parsedFree -gt 0) { $freeBytes = $parsedFree }
      }
    }
  }

  $dimms = @()
  try {
    $dimms = @(Get-CimInstance -ClassName Win32_PhysicalMemory -OperationTimeoutSec 6)
    if ($dimms.Count -gt 0) { Add-CollectorUsed "CIM" }
  } catch {}
  if ($dimms.Count -eq 0) {
    try {
      $dimms = @(Get-WmiObject -Class Win32_PhysicalMemory -ErrorAction Stop)
      if ($dimms.Count -gt 0) { Add-CollectorUsed "WMI" }
    } catch {}
  }
  if ($dimms.Count -eq 0) {
    $wmicChips = Invoke-WmicCsv "memorychip get Capacity,ConfiguredClockSpeed,Speed,SMBIOSMemoryType,MemoryType"
    if ($wmicChips.Count -gt 0) {
      $dimms = $wmicChips
      Add-CollectorUsed "CMD"
    }
  }

  $slotsUsed = $dimms.Count
  $speedMhz = 0
  $memType = "Desconocido"
  if ($dimms.Count -gt 0) {
    if ($totalBytes -le 0) {
      $capSum = ($dimms | Where-Object { [double]($_.Capacity -as [double]) -gt 0 } | ForEach-Object { [double]$_.Capacity } | Measure-Object -Sum).Sum
      if ($capSum -gt 0) { $totalBytes = [double]$capSum }
    }
    $speeds = @($dimms | Where-Object { [int]($_.ConfiguredClockSpeed -as [int]) -gt 0 } | ForEach-Object { [int]$_.ConfiguredClockSpeed })
    if ($speeds.Count -eq 0) {
      $speeds = @($dimms | Where-Object { [int]($_.Speed -as [int]) -gt 0 } | ForEach-Object { [int]$_.Speed })
    }
    if ($speeds.Count -gt 0) {
      $speedMhz = [int]($speeds | Measure-Object -Maximum).Maximum
    }
    $firstDimm = $dimms[0]
    $smbios = 0
    $legacy = 0
    if ($null -ne $firstDimm.SMBIOSMemoryType -and "$($firstDimm.SMBIOSMemoryType)" -match '^\d+$') { $smbios = [int]$firstDimm.SMBIOSMemoryType }
    if ($null -ne $firstDimm.MemoryType -and "$($firstDimm.MemoryType)" -match '^\d+$') { $legacy = [int]$firstDimm.MemoryType }
    $memType = Map-SmbiosMemoryType -SmbiosCode $smbios -LegacyCode $legacy
  }

  $slotsTotal = 0
  try {
    $memArrays = @(Get-CimInstance -ClassName Win32_PhysicalMemoryArray -OperationTimeoutSec 6)
    $slotsTotal = [int]($memArrays | Measure-Object -Property MemoryDevices -Sum).Sum
  } catch {}
  if ($slotsTotal -le 0) {
    try {
      $memArrays = @(Get-WmiObject -Class Win32_PhysicalMemoryArray -ErrorAction Stop)
      $slotsTotal = [int]($memArrays | Measure-Object -Property MemoryDevices -Sum).Sum
      if ($slotsTotal -gt 0) { Add-CollectorUsed "WMI" }
    } catch {}
  }
  if ($slotsTotal -le 0) {
    $wmicArr = Invoke-WmicValue "memphysical get MemoryDevices"
    if ($wmicArr.ContainsKey("MemoryDevices") -and $wmicArr["MemoryDevices"] -match '^\d+$') {
      $slotsTotal = [int]$wmicArr["MemoryDevices"]
      Add-CollectorUsed "CMD"
    }
  }
  if ($slotsTotal -lt $slotsUsed) { $slotsTotal = $slotsUsed }

  $totalGb = if ($totalBytes -gt 0) { Safe-Round ($totalBytes / 1GB) 2 } else { 0 }
  $freeGb = if ($freeBytes -gt 0) { Safe-Round ($freeBytes / 1GB) 2 } else { 0 }
  $usedPct = if ($totalBytes -gt 0 -and $freeBytes -ge 0) { [int][Math]::Round((($totalBytes - $freeBytes) / $totalBytes) * 100.0) } else { 0 }

  $ramInfo = @{
    totalGb = $totalGb
    freeGb = $freeGb
    usedPercent = $usedPct
    speedMhz = $speedMhz
    memoryType = $memType
    slotsUsed = $slotsUsed
    slotsTotal = $slotsTotal
  }
} catch {}

# 3. GPUs (Registry VRAM + CIM -> WMI -> wmic / Registry fallback)
$gpuList = New-Object System.Collections.ArrayList
try {
  $regVramMap = @{}
  try {
    $gpuClassKey = "HKLM:\SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}"
    if (Test-Path $gpuClassKey) {
      Get-ChildItem -Path $gpuClassKey -ErrorAction SilentlyContinue | ForEach-Object {
        $props = Get-ItemProperty -Path $_.PSPath -ErrorAction SilentlyContinue
        if ($null -ne $props -and $props.DriverDesc -and $props.'HardwareInformation.qwMemorySize') {
          $desc = ([string]$props.DriverDesc).Trim()
          $qw = [double]$props.'HardwareInformation.qwMemorySize'
          if ($qw -gt 0 -and -not $regVramMap.ContainsKey($desc)) {
            $regVramMap[$desc] = $qw
            Add-CollectorUsed "Registry"
          }
        }
      }
    }
  } catch {}

  $vcs = @()
  try {
    $vcs = @(Get-CimInstance -ClassName Win32_VideoController -OperationTimeoutSec 6 | Where-Object { -not [string]::IsNullOrWhiteSpace([string]$_.Name) })
    if ($vcs.Count -gt 0) { Add-CollectorUsed "CIM" }
  } catch {}

  if ($vcs.Count -eq 0) {
    try {
      $vcs = @(Get-WmiObject -Class Win32_VideoController -ErrorAction Stop | Where-Object { -not [string]::IsNullOrWhiteSpace([string]$_.Name) })
      if ($vcs.Count -gt 0) { Add-CollectorUsed "WMI" }
    } catch {}
  }

  if ($vcs.Count -eq 0) {
    $wmicGpu = Invoke-WmicCsv "path Win32_VideoController get Name,AdapterRAM,DriverVersion,DriverDate"
    if ($wmicGpu.Count -gt 0) {
      $vcs = @($wmicGpu | Where-Object { -not [string]::IsNullOrWhiteSpace([string]$_.Name) })
      if ($vcs.Count -gt 0) { Add-CollectorUsed "CMD" }
    }
  }

  foreach ($vc in $vcs) {
    $gName = ([string]$vc.Name).Trim()
    if ([string]::IsNullOrWhiteSpace($gName)) { continue }
    $vramBytes = 0.0
    if ($regVramMap.ContainsKey($gName)) {
      $vramBytes = [double]$regVramMap[$gName]
    } elseif ($null -ne $vc.AdapterRAM -and "$($vc.AdapterRAM)" -match '^\d+' -and [double]$vc.AdapterRAM -gt 0) {
      $vramBytes = [double]$vc.AdapterRAM
    }
    $vramGb = if ($vramBytes -gt 0) { Safe-Round ($vramBytes / 1GB) 2 } else { 0 }
    $isDedicated = $false
    if ($gName -match '(?i)(NVIDIA|GeForce|RTX|GTX|Quadro|Arc\s+A|Radeon\s+(RX|Pro|R9|R7|R5|HD\s+\d{4}|Vega|FirePro))') {
      $isDedicated = $true
    }
    if ($gName -match '(?i)(Microsoft Basic|Remote|Virtual|VMware|Parallels|Intel\(R\)\s+(UHD|HD|Iris))') {
      $isDedicated = $false
    }
    [void]$gpuList.Add(@{
      name = $gName
      vramGb = $vramGb
      driverVersion = if ($vc.DriverVersion) { ([string]$vc.DriverVersion).Trim() } else { "" }
      driverDate = (Format-CimDateIso $vc.DriverDate)
      dedicated = [bool]$isDedicated
    })
  }

  if ($gpuList.Count -eq 0 -and $regVramMap.Count -gt 0) {
    foreach ($kv in $regVramMap.GetEnumerator()) {
      $gName = [string]$kv.Key
      $vramGb = Safe-Round ([double]$kv.Value / 1GB) 2
      $isDedicated = ($gName -match '(?i)(NVIDIA|GeForce|RTX|GTX|Quadro|Arc\s+A|Radeon\s+(RX|Pro|R9|R7|R5|HD\s+\d{4}|Vega|FirePro))') -and -not ($gName -match '(?i)(Microsoft Basic|Remote|Virtual|VMware|Parallels|Intel\(R\)\s+(UHD|HD|Iris))')
      [void]$gpuList.Add(@{
        name = $gName
        vramGb = $vramGb
        driverVersion = ""
        driverDate = $null
        dedicated = [bool]$isDedicated
      })
    }
  }
} catch {}

# 4. Motherboard & BIOS (CIM -> WMI -> Registry / wmic)
$mbInfo = @{
  manufacturer = "Desconocido"
  product = "Desconocido"
  biosVersion = ""
  biosReleaseDate = $null
}
$mbCollected = $false
try {
  $bb = Get-CimInstance -ClassName Win32_BaseBoard -OperationTimeoutSec 6
  $bios = Get-CimInstance -ClassName Win32_BIOS -OperationTimeoutSec 6
  if ($null -ne $bb -and ($bb.Manufacturer -or $bb.Product)) {
    $mbInfo = @{
      manufacturer = if ($bb.Manufacturer) { ([string]$bb.Manufacturer).Trim() } else { "Desconocido" }
      product = if ($bb.Product) { ([string]$bb.Product).Trim() } else { "Desconocido" }
      biosVersion = if ($bios -and $bios.SMBIOSBIOSVersion) { ([string]$bios.SMBIOSBIOSVersion).Trim() } else { "" }
      biosReleaseDate = if ($bios) { Format-CimDateIso $bios.ReleaseDate } else { $null }
    }
    Add-CollectorUsed "CIM"
    $mbCollected = $true
  }
} catch {}

if (-not $mbCollected) {
  try {
    $bb = Get-WmiObject -Class Win32_BaseBoard -ErrorAction Stop
    $bios = Get-WmiObject -Class Win32_BIOS -ErrorAction SilentlyContinue
    if ($null -ne $bb -and ($bb.Manufacturer -or $bb.Product)) {
      $mbInfo = @{
        manufacturer = if ($bb.Manufacturer) { ([string]$bb.Manufacturer).Trim() } else { "Desconocido" }
        product = if ($bb.Product) { ([string]$bb.Product).Trim() } else { "Desconocido" }
        biosVersion = if ($bios -and $bios.SMBIOSBIOSVersion) { ([string]$bios.SMBIOSBIOSVersion).Trim() } else { "" }
        biosReleaseDate = if ($bios) { Format-CimDateIso $bios.ReleaseDate } else { $null }
      }
      Add-CollectorUsed "WMI"
      $mbCollected = $true
    }
  } catch {}
}

if (-not $mbCollected) {
  try {
    $biosReg = Get-ItemProperty -Path "HKLM:\HARDWARE\DESCRIPTION\System\BIOS" -ErrorAction SilentlyContinue
    if ($null -ne $biosReg -and ($biosReg.BaseBoardManufacturer -or $biosReg.BaseBoardProduct)) {
      $mbInfo = @{
        manufacturer = if ($biosReg.BaseBoardManufacturer) { ([string]$biosReg.BaseBoardManufacturer).Trim() } else { "Desconocido" }
        product = if ($biosReg.BaseBoardProduct) { ([string]$biosReg.BaseBoardProduct).Trim() } else { "Desconocido" }
        biosVersion = if ($biosReg.BIOSVersion) { ([string]$biosReg.BIOSVersion).Trim() } else { "" }
        biosReleaseDate = if ($biosReg.BIOSReleaseDate) { Format-CimDateIso $biosReg.BIOSReleaseDate } else { $null }
      }
      Add-CollectorUsed "Registry"
      $mbCollected = $true
    }
  } catch {}

  if (-not $mbCollected) {
    $wmicBb = Invoke-WmicValue "baseboard get Manufacturer,Product"
    $wmicBios = Invoke-WmicValue "bios get SMBIOSBIOSVersion,ReleaseDate"
    if ($wmicBb.ContainsKey("Manufacturer") -or $wmicBb.ContainsKey("Product")) {
      $mbInfo = @{
        manufacturer = if ($wmicBb["Manufacturer"]) { $wmicBb["Manufacturer"] } else { "Desconocido" }
        product = if ($wmicBb["Product"]) { $wmicBb["Product"] } else { "Desconocido" }
        biosVersion = if ($wmicBios["SMBIOSBIOSVersion"]) { $wmicBios["SMBIOSBIOSVersion"] } else { "" }
        biosReleaseDate = if ($wmicBios["ReleaseDate"]) { Format-CimDateIso $wmicBios["ReleaseDate"] } else { $null }
      }
      Add-CollectorUsed "CMD"
    }
  }
}

# 5. Storage (PhysicalDisks + Volumes)
$sysDrive = ([string]$env:SystemDrive).TrimEnd(':').ToUpperInvariant()
$systemDiskNumber = $null
try {
  $sysPart = Get-Partition -DriveLetter $sysDrive -ErrorAction Stop | Select-Object -First 1
  if ($null -ne $sysPart) {
    $systemDiskNumber = [string]$sysPart.DiskNumber
  }
} catch {}

$physList = New-Object System.Collections.ArrayList
try {
  $pDisks = @(Get-PhysicalDisk -ErrorAction Stop)
  if ($pDisks.Count -gt 0) {
    Add-CollectorUsed "CIM"
    foreach ($d in $pDisks) {
      $sizeGb = if ($d.Size -gt 0) { Safe-Round ([double]$d.Size / 1GB) 1 } else { 0 }
      $media = [string]$d.MediaType
      if ([string]::IsNullOrWhiteSpace($media) -or $media -eq "Unspecified") {
        if (([string]$d.BusType) -eq "NVMe" -or ([string]$d.FriendlyName) -match "(?i)SSD|NVMe") {
          $media = "SSD"
        } else {
          $media = "Unspecified"
        }
      }
      [void]$physList.Add(@{
        friendlyName = ([string]$d.FriendlyName).Trim()
        mediaType = $media
        busType = [string]$d.BusType
        sizeGb = $sizeGb
        healthStatus = [string]$d.HealthStatus
        operationalStatus = [string]$d.OperationalStatus
        isSystemDisk = ($null -ne $systemDiskNumber -and ([string]$d.DeviceId) -eq $systemDiskNumber)
      })
    }
  }
} catch {}

if ($physList.Count -eq 0) {
  try {
    $drives = @(Get-CimInstance -ClassName Win32_DiskDrive -OperationTimeoutSec 6)
    if ($drives.Count -gt 0) {
      Add-CollectorUsed "CIM"
      foreach ($d in $drives) {
        $sizeGb = if ($d.Size -gt 0) { Safe-Round ([double]$d.Size / 1GB) 1 } else { 0 }
        $model = ([string]$d.Model).Trim()
        $media = if ($model -match "(?i)NVMe|SSD") { "SSD" } elseif ([string]$d.MediaType -match "Fixed") { "HDD" } else { "Unspecified" }
        [void]$physList.Add(@{
          friendlyName = $model
          mediaType = $media
          busType = [string]$d.InterfaceType
          sizeGb = $sizeGb
          healthStatus = if ($d.Status -eq "OK") { "Healthy" } else { [string]$d.Status }
          operationalStatus = [string]$d.Status
          isSystemDisk = ($null -ne $systemDiskNumber -and ([string]$d.Index) -eq $systemDiskNumber)
        })
      }
    }
  } catch {}
}

if ($physList.Count -eq 0) {
  try {
    $drivesWmi = @(Get-WmiObject -Class Win32_DiskDrive -ErrorAction Stop)
    if ($drivesWmi.Count -gt 0) {
      Add-CollectorUsed "WMI"
      foreach ($d in $drivesWmi) {
        $sizeGb = if ($d.Size -gt 0) { Safe-Round ([double]$d.Size / 1GB) 1 } else { 0 }
        $model = ([string]$d.Model).Trim()
        $media = if ($model -match "(?i)NVMe|SSD") { "SSD" } elseif ([string]$d.MediaType -match "Fixed") { "HDD" } else { "Unspecified" }
        [void]$physList.Add(@{
          friendlyName = $model
          mediaType = $media
          busType = [string]$d.InterfaceType
          sizeGb = $sizeGb
          healthStatus = if ($d.Status -eq "OK") { "Healthy" } else { [string]$d.Status }
          operationalStatus = [string]$d.Status
          isSystemDisk = ($null -ne $systemDiskNumber -and ([string]$d.Index) -eq $systemDiskNumber)
        })
      }
    }
  } catch {}
}

if ($physList.Count -eq 0) {
  $wmicDisks = Invoke-WmicCsv "diskdrive get Model,Size,MediaType,InterfaceType,Status,Index"
  if ($wmicDisks.Count -gt 0) {
    Add-CollectorUsed "CMD"
    foreach ($d in $wmicDisks) {
      $model = ([string]$d.Model).Trim()
      if ([string]::IsNullOrWhiteSpace($model)) { continue }
      $sz = if ("$($d.Size)" -match '^\d+$') { Safe-Round ([double]$d.Size / 1GB) 1 } else { 0 }
      $media = if ($model -match "(?i)NVMe|SSD") { "SSD" } elseif ([string]$d.MediaType -match "Fixed") { "HDD" } else { "Unspecified" }
      [void]$physList.Add(@{
        friendlyName = $model
        mediaType = $media
        busType = [string]$d.InterfaceType
        sizeGb = $sz
        healthStatus = if ($d.Status -eq "OK") { "Healthy" } else { [string]$d.Status }
        operationalStatus = [string]$d.Status
        isSystemDisk = ($null -ne $systemDiskNumber -and ([string]$d.Index) -eq $systemDiskNumber)
      })
    }
  }
}

$volList = New-Object System.Collections.ArrayList
try {
  $vols = @(Get-Volume -ErrorAction Stop | Where-Object { $_.DriveLetter -and $_.DriveType -eq 'Fixed' })
  if ($vols.Count -gt 0) {
    Add-CollectorUsed "CIM"
    foreach ($v in $vols) {
      $letter = ([string]$v.DriveLetter).Trim().ToUpperInvariant()
      $sizeBytes = [double]$v.Size
      $freeBytes = [double]$v.SizeRemaining
      $sizeGb = if ($sizeBytes -gt 0) { Safe-Round ($sizeBytes / 1GB) 1 } else { 0 }
      $freeGb = if ($freeBytes -gt 0) { Safe-Round ($freeBytes / 1GB) 1 } else { 0 }
      $freePct = if ($sizeBytes -gt 0) { Safe-Round (($freeBytes / $sizeBytes) * 100.0) 1 } else { 0 }
      [void]$volList.Add(@{
        driveLetter = "$letter`:"
        label = ([string]$v.FileSystemLabel).Trim()
        sizeGb = $sizeGb
        freeGb = $freeGb
        freePercent = $freePct
        isSystemDrive = ($letter -eq $sysDrive)
      })
    }
  }
} catch {}

if ($volList.Count -eq 0) {
  try {
    $ldisks = @(Get-CimInstance -ClassName Win32_LogicalDisk -Filter "DriveType=3" -OperationTimeoutSec 6)
    if ($ldisks.Count -gt 0) {
      Add-CollectorUsed "CIM"
      foreach ($v in $ldisks) {
        $dl = ([string]$v.DeviceID).Trim().ToUpperInvariant()
        $sizeBytes = [double]$v.Size
        $freeBytes = [double]$v.FreeSpace
        $sizeGb = if ($sizeBytes -gt 0) { Safe-Round ($sizeBytes / 1GB) 1 } else { 0 }
        $freeGb = if ($freeBytes -gt 0) { Safe-Round ($freeBytes / 1GB) 1 } else { 0 }
        $freePct = if ($sizeBytes -gt 0) { Safe-Round (($freeBytes / $sizeBytes) * 100.0) 1 } else { 0 }
        [void]$volList.Add(@{
          driveLetter = $dl
          label = ([string]$v.VolumeName).Trim()
          sizeGb = $sizeGb
          freeGb = $freeGb
          freePercent = $freePct
          isSystemDrive = ($dl.TrimEnd(':') -eq $sysDrive)
        })
      }
    }
  } catch {}
}

if ($volList.Count -eq 0) {
  try {
    $ldisksWmi = @(Get-WmiObject -Class Win32_LogicalDisk -Filter "DriveType=3" -ErrorAction Stop)
    if ($ldisksWmi.Count -gt 0) {
      Add-CollectorUsed "WMI"
      foreach ($v in $ldisksWmi) {
        $dl = ([string]$v.DeviceID).Trim().ToUpperInvariant()
        $sizeBytes = [double]$v.Size
        $freeBytes = [double]$v.FreeSpace
        $sizeGb = if ($sizeBytes -gt 0) { Safe-Round ($sizeBytes / 1GB) 1 } else { 0 }
        $freeGb = if ($freeBytes -gt 0) { Safe-Round ($freeBytes / 1GB) 1 } else { 0 }
        $freePct = if ($sizeBytes -gt 0) { Safe-Round (($freeBytes / $sizeBytes) * 100.0) 1 } else { 0 }
        [void]$volList.Add(@{
          driveLetter = $dl
          label = ([string]$v.VolumeName).Trim()
          sizeGb = $sizeGb
          freeGb = $freeGb
          freePercent = $freePct
          isSystemDrive = ($dl.TrimEnd(':') -eq $sysDrive)
        })
      }
    }
  } catch {}
}

if ($volList.Count -eq 0) {
  try {
    foreach ($d in [System.IO.DriveInfo]::GetDrives()) {
      if ($d.DriveType -eq [System.IO.DriveType]::Fixed -and $d.IsReady) {
        $dl = $d.Name.TrimEnd('\').ToUpperInvariant()
        $sizeBytes = [double]$d.TotalSize
        $freeBytes = [double]$d.AvailableFreeSpace
        [void]$volList.Add(@{
          driveLetter = $dl
          label = ([string]$d.VolumeLabel).Trim()
          sizeGb = if ($sizeBytes -gt 0) { Safe-Round ($sizeBytes / 1GB) 1 } else { 0 }
          freeGb = if ($freeBytes -gt 0) { Safe-Round ($freeBytes / 1GB) 1 } else { 0 }
          freePercent = if ($sizeBytes -gt 0) { Safe-Round (($freeBytes / $sizeBytes) * 100.0) 1 } else { 0 }
          isSystemDrive = ($dl.TrimEnd(':') -eq $sysDrive)
        })
      }
    }
  } catch {}
}

# 6. Network & Internet/DNS check (Get-NetAdapter -> CIM -> WMI -> wmic / netsh / ipconfig)
function Normalize-MacAddress {
  param([string]$RawMac)
  if ([string]::IsNullOrWhiteSpace($RawMac)) { return $null }
  $hex = ($RawMac -replace '[^0-9A-Fa-f]', '').ToUpperInvariant()
  if ($hex.Length -ne 12) { return $null }
  if ($hex -eq '000000000000') { return $null }
  return ($hex -replace '(.{2})(?=.)', '$1:')
}

function Test-UsableIpv4 {
  param([string]$Ip)
  if ([string]::IsNullOrWhiteSpace($Ip)) { return $false }
  $clean = ($Ip -replace '\(.*$', '').Trim()
  if ($clean -notmatch '^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$') {
    return $false
  }
  if ($clean.StartsWith('127.') -or $clean.StartsWith('169.254.') -or $clean -eq '0.0.0.0') {
    return $false
  }
  return $true
}

function Clean-Ipv4String {
  param([string]$Ip)
  if ([string]::IsNullOrWhiteSpace($Ip)) { return $null }
  $clean = ($Ip -replace '\(.*$', '').Trim()
  if (Test-UsableIpv4 $clean) { return $clean }
  return $null
}

$ipByIndex = @{}
$ipByName = @{}
$ipByDesc = @{}
$macByIndex = @{}
$macByName = @{}
$macByDesc = @{}

try {
  $netIps = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction Stop)
  foreach ($entry in $netIps) {
    $ipVal = Clean-Ipv4String ([string]$entry.IPAddress)
    if (-not $ipVal) { continue }
    $ifIdx = [string]$entry.InterfaceIndex
    $ifAlias = ([string]$entry.InterfaceAlias).Trim()
    if ($ifIdx -and -not $ipByIndex.ContainsKey($ifIdx)) { $ipByIndex[$ifIdx] = $ipVal }
    if ($ifAlias -and -not $ipByName.ContainsKey($ifAlias.ToLowerInvariant())) { $ipByName[$ifAlias.ToLowerInvariant()] = $ipVal }
  }
} catch {}

try {
  $nacList = @(Get-CimInstance -ClassName Win32_NetworkAdapterConfiguration -Filter "IPEnabled=True" -OperationTimeoutSec 6)
  if ($nacList.Count -gt 0) { Add-CollectorUsed "CIM" }
  foreach ($nac in $nacList) {
    $ifIdx = [string]$nac.InterfaceIndex
    $desc = ([string]$nac.Description).Trim()
    $macNorm = Normalize-MacAddress ([string]$nac.MACAddress)
    if ($macNorm) {
      if ($ifIdx -and -not $macByIndex.ContainsKey($ifIdx)) { $macByIndex[$ifIdx] = $macNorm }
      if ($desc -and -not $macByDesc.ContainsKey($desc.ToLowerInvariant())) { $macByDesc[$desc.ToLowerInvariant()] = $macNorm }
    }
    $ipCand = $null
    foreach ($addr in @($nac.IPAddress)) {
      $c = Clean-Ipv4String ([string]$addr)
      if ($c) { $ipCand = $c; break }
    }
    if ($ipCand) {
      if ($ifIdx -and -not $ipByIndex.ContainsKey($ifIdx)) { $ipByIndex[$ifIdx] = $ipCand }
      if ($desc -and -not $ipByDesc.ContainsKey($desc.ToLowerInvariant())) { $ipByDesc[$desc.ToLowerInvariant()] = $ipCand }
    }
  }
} catch {}

$ipconfigAdapters = New-Object System.Collections.ArrayList
try {
  $ipAllLines = @(& ipconfig.exe /all 2>$null)
  $curIfName = $null
  $curDesc = $null
  $curMac = $null
  $curIp = $null
  foreach ($ln in $ipAllLines) {
    if ($ln -match '^(?:Adaptador(?: de [^:]+)?|Ethernet adapter|Wireless LAN adapter|Unknown adapter)\s+(.+?):\s*$') {
      if ($curIfName) {
        [void]$ipconfigAdapters.Add(@{ name = $curIfName; description = $curDesc; macAddress = $curMac; ipv4 = $curIp })
      }
      $curIfName = $Matches[1].Trim()
      $curDesc = $null
      $curMac = $null
      $curIp = $null
    } elseif ($curIfName -and $ln -match '^\s*(?:Description|Descripci[oó]n)[\s.]*:\s*(.+)$') {
      $curDesc = $Matches[1].Trim()
    } elseif ($curIfName -and $ln -match '^\s*(?:Physical Address|Direcci[oó]n f[ií]sica)[\s.]*:\s*([0-9A-Fa-f:-]+)\s*$') {
      $curMac = Normalize-MacAddress $Matches[1]
      if ($curMac) {
        if (-not $macByName.ContainsKey($curIfName.ToLowerInvariant())) { $macByName[$curIfName.ToLowerInvariant()] = $curMac }
        if ($curDesc -and -not $macByDesc.ContainsKey($curDesc.ToLowerInvariant())) { $macByDesc[$curDesc.ToLowerInvariant()] = $curMac }
      }
    } elseif ($curIfName -and $ln -match '^\s*(?:IPv4 Address|Direcci[oó]n IPv4)[\s.]*:\s*([^\s]+)') {
      $parsedIp = Clean-Ipv4String $Matches[1]
      if ($parsedIp) {
        $curIp = $parsedIp
        if (-not $ipByName.ContainsKey($curIfName.ToLowerInvariant())) { $ipByName[$curIfName.ToLowerInvariant()] = $parsedIp }
        if ($curDesc -and -not $ipByDesc.ContainsKey($curDesc.ToLowerInvariant())) { $ipByDesc[$curDesc.ToLowerInvariant()] = $parsedIp }
      }
    }
  }
  if ($curIfName) {
    [void]$ipconfigAdapters.Add(@{ name = $curIfName; description = $curDesc; macAddress = $curMac; ipv4 = $curIp })
  }
} catch {}

function Resolve-AdapterMacAndIp {
  param(
    [string]$IfIndex,
    [string]$Name,
    [string]$Description,
    [string]$RawMac
  )
  $mac = Normalize-MacAddress $RawMac
  if (-not $mac -and $IfIndex -and $macByIndex.ContainsKey($IfIndex)) { $mac = $macByIndex[$IfIndex] }
  if (-not $mac -and $Name -and $macByName.ContainsKey($Name.ToLowerInvariant())) { $mac = $macByName[$Name.ToLowerInvariant()] }
  if (-not $mac -and $Description -and $macByDesc.ContainsKey($Description.ToLowerInvariant())) { $mac = $macByDesc[$Description.ToLowerInvariant()] }

  $ip = $null
  if ($IfIndex -and $ipByIndex.ContainsKey($IfIndex)) { $ip = $ipByIndex[$IfIndex] }
  if (-not $ip -and $Name -and $ipByName.ContainsKey($Name.ToLowerInvariant())) { $ip = $ipByName[$Name.ToLowerInvariant()] }
  if (-not $ip -and $Description -and $ipByDesc.ContainsKey($Description.ToLowerInvariant())) { $ip = $ipByDesc[$Description.ToLowerInvariant()] }

  return @{ macAddress = $mac; ipv4 = $ip }
}

$netList = New-Object System.Collections.ArrayList
try {
  $adapters = @(Get-NetAdapter -Physical -ErrorAction Stop)
  if ($adapters.Count -eq 0) {
    $adapters = @(Get-NetAdapter -ErrorAction Stop | Where-Object { $_.Status -eq 'Up' })
  }
  if ($adapters.Count -gt 0) {
    Add-CollectorUsed "CIM"
    foreach ($a in $adapters) {
      $speedMbps = Parse-LinkSpeedMbps -LinkSpeed ([string]$a.LinkSpeed)
      $mediaType = [string]$a.PhysicalMediaType
      if ([string]::IsNullOrWhiteSpace($mediaType)) { $mediaType = [string]$a.MediaType }
      $aName = ([string]$a.Name).Trim()
      $aDesc = ([string]$a.InterfaceDescription).Trim()
      $netMeta = Resolve-AdapterMacAndIp -IfIndex ([string]$a.ifIndex) -Name $aName -Description $aDesc -RawMac ([string]$a.MacAddress)
      [void]$netList.Add(@{
        name = $aName
        description = $aDesc
        linkSpeedMbps = $speedMbps
        mediaType = $mediaType
        status = [string]$a.Status
        macAddress = $netMeta.macAddress
        ipv4 = $netMeta.ipv4
      })
    }
  }
} catch {}

if ($netList.Count -eq 0) {
  try {
    $wmiNets = @(Get-CimInstance -ClassName Win32_NetworkAdapter -Filter "PhysicalAdapter=True" -OperationTimeoutSec 6)
    if ($wmiNets.Count -gt 0) {
      Add-CollectorUsed "CIM"
      foreach ($a in $wmiNets) {
        $speedMbps = if ($a.Speed -gt 0) { Parse-LinkSpeedMbps -SpeedBps ([UInt64]$a.Speed) } else { 0 }
        $aName = ([string]$a.NetConnectionID).Trim()
        $aDesc = ([string]$a.Name).Trim()
        $netMeta = Resolve-AdapterMacAndIp -IfIndex ([string]$a.InterfaceIndex) -Name $aName -Description $aDesc -RawMac ([string]$a.MACAddress)
        [void]$netList.Add(@{
          name = $aName
          description = $aDesc
          linkSpeedMbps = $speedMbps
          mediaType = [string]$a.AdapterType
          status = if ($a.NetConnectionStatus -eq 2) { "Up" } else { "Disconnected" }
          macAddress = $netMeta.macAddress
          ipv4 = $netMeta.ipv4
        })
      }
    }
  } catch {}
}

if ($netList.Count -eq 0) {
  try {
    $wmiNetsLegacy = @(Get-WmiObject -Class Win32_NetworkAdapter -Filter "PhysicalAdapter=True" -ErrorAction Stop)
    if ($wmiNetsLegacy.Count -gt 0) {
      Add-CollectorUsed "WMI"
      foreach ($a in $wmiNetsLegacy) {
        $speedMbps = if ($a.Speed -gt 0) { Parse-LinkSpeedMbps -SpeedBps ([UInt64]$a.Speed) } else { 0 }
        $aName = ([string]$a.NetConnectionID).Trim()
        $aDesc = ([string]$a.Name).Trim()
        $netMeta = Resolve-AdapterMacAndIp -IfIndex ([string]$a.InterfaceIndex) -Name $aName -Description $aDesc -RawMac ([string]$a.MACAddress)
        [void]$netList.Add(@{
          name = $aName
          description = $aDesc
          linkSpeedMbps = $speedMbps
          mediaType = [string]$a.AdapterType
          status = if ($a.NetConnectionStatus -eq 2) { "Up" } else { "Disconnected" }
          macAddress = $netMeta.macAddress
          ipv4 = $netMeta.ipv4
        })
      }
    }
  } catch {}
}

if ($netList.Count -eq 0) {
  $wmicNets = Invoke-WmicCsv "nic where `"PhysicalAdapter=True`" get NetConnectionID,Name,Speed,AdapterType,NetConnectionStatus,MACAddress,InterfaceIndex"
  if ($wmicNets.Count -gt 0) {
    Add-CollectorUsed "CMD"
    foreach ($a in $wmicNets) {
      $nName = ([string]$a.NetConnectionID).Trim()
      if ([string]::IsNullOrWhiteSpace($nName)) { $nName = ([string]$a.Name).Trim() }
      if ([string]::IsNullOrWhiteSpace($nName)) { continue }
      $aDesc = ([string]$a.Name).Trim()
      $speedMbps = if ("$($a.Speed)" -match '^\d+$' -and [UInt64]$a.Speed -gt 0) { Parse-LinkSpeedMbps -SpeedBps ([UInt64]$a.Speed) } else { 0 }
      $netMeta = Resolve-AdapterMacAndIp -IfIndex ([string]$a.InterfaceIndex) -Name $nName -Description $aDesc -RawMac ([string]$a.MACAddress)
      [void]$netList.Add(@{
        name = $nName
        description = $aDesc
        linkSpeedMbps = $speedMbps
        mediaType = [string]$a.AdapterType
        status = if ("$($a.NetConnectionStatus)" -eq "2") { "Up" } else { "Disconnected" }
        macAddress = $netMeta.macAddress
        ipv4 = $netMeta.ipv4
      })
    }
  }
}

if ($netList.Count -eq 0) {
  try {
    $netshOut = @(& netsh.exe interface show interface 2>$null)
    $parsedAny = $false
    foreach ($ln in $netshOut) {
      if ($ln -match '^\s*(Enabled|Habilitado)\s+(Connected|Conectado|Disconnected|Desconectado)\s+\S+\s+(.+?)\s*$') {
        $stateWord = $Matches[2]
        $ifName = $Matches[3].Trim()
        $isUp = $stateWord -match '^(Connected|Conectado)$'
        $netMeta = Resolve-AdapterMacAndIp -IfIndex "" -Name $ifName -Description $ifName -RawMac ""
        [void]$netList.Add(@{
          name = $ifName
          description = $ifName
          linkSpeedMbps = 0
          mediaType = if ($ifName -match '(?i)wi-?fi|wireless|wlan') { "Wireless 802.11" } else { "Ethernet 802.3" }
          status = if ($isUp) { "Up" } else { "Disconnected" }
          macAddress = $netMeta.macAddress
          ipv4 = $netMeta.ipv4
        })
        $parsedAny = $true
      }
    }
    if ($parsedAny) {
      Add-CollectorUsed "CMD"
    } elseif ($ipconfigAdapters.Count -gt 0) {
      foreach ($ic in $ipconfigAdapters) {
        $desc = if ($ic.description) { $ic.description } else { $ic.name }
        [void]$netList.Add(@{
          name = $ic.name
          description = $desc
          linkSpeedMbps = 0
          mediaType = if ("$($ic.name) $desc" -match '(?i)wi-?fi|wireless') { "Wireless 802.11" } else { "Ethernet 802.3" }
          status = if ($ic.ipv4) { "Up" } else { "Disconnected" }
          macAddress = $ic.macAddress
          ipv4 = $ic.ipv4
        })
      }
      Add-CollectorUsed "CMD"
    }
  } catch {}
}

$internetReachable = $false
$dnsLatencyMs = $null
try {
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  $addrs = [System.Net.Dns]::GetHostAddresses("supabase.co")
  $sw.Stop()
  if ($null -ne $addrs -and $addrs.Length -gt 0) {
    $dnsLatencyMs = [int]$sw.ElapsedMilliseconds
    $internetReachable = $true
  }
} catch {
  try {
    $sw2 = [System.Diagnostics.Stopwatch]::StartNew()
    $addrs2 = [System.Net.Dns]::GetHostAddresses("www.google.com")
    $sw2.Stop()
    if ($null -ne $addrs2 -and $addrs2.Length -gt 0) {
      $dnsLatencyMs = [int]$sw2.ElapsedMilliseconds
      $internetReachable = $true
    }
  } catch {}
}

$result = @{
  ok = $true
  collectedAt = (Get-Date).ToUniversalTime().ToString("o")
  collectorsUsed = @($collectorsList.ToArray())
  cpu = $cpuInfo
  ram = $ramInfo
  gpus = @($gpuList)
  motherboard = $mbInfo
  storage = @{
    physicalDisks = @($physList)
    volumes = @($volList)
  }
  network = @{
    adapters = @($netList)
    internetReachable = [bool]$internetReachable
    dnsLatencyMs = $dnsLatencyMs
  }
  os = $osInfo
}

$json = $result | ConvertTo-Json -Compress -Depth 6
[Console]::Out.WriteLine($json)
[Console]::Out.Flush()
