param(
  [switch]$IncludeRecycleBin
)

$ErrorActionPreference = "SilentlyContinue"
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)

$warnings = New-Object System.Collections.ArrayList
[int64]$freedBytes = 0
[int]$filesDeleted = 0
[int]$foldersCleaned = 0

function Add-Warning {
  param([string]$Message)
  if (-not [string]::IsNullOrWhiteSpace($Message) -and $warnings.Count -lt 25) {
    [void]$warnings.Add($Message.Trim())
  }
}

function Get-SystemDriveFreeGb {
  try {
    $sysDrive = if ([string]::IsNullOrWhiteSpace($env:SystemDrive)) { "C:" } else { $env:SystemDrive.TrimEnd('\') }
    $di = [System.IO.DriveInfo]::new($sysDrive)
    if ($di.IsReady) {
      return [Math]::Round([double]$di.AvailableFreeSpace / 1GB, 3)
    }
  } catch {}
  return 0.0
}

function Resolve-CleanFullPath {
  param([string]$PathValue)
  if ([string]::IsNullOrWhiteSpace($PathValue)) { return $null }
  try {
    return ([System.IO.Path]::GetFullPath($PathValue)).TrimEnd('\')
  } catch {
    return $null
  }
}

$forbiddenRoots = New-Object System.Collections.ArrayList
foreach ($special in @(
  [Environment]::GetFolderPath("MyDocuments"),
  [Environment]::GetFolderPath("Desktop"),
  [Environment]::GetFolderPath("MyPictures"),
  $(if ($env:USERPROFILE) { Join-Path $env:USERPROFILE "Downloads" } else { $null }),
  $(if ($env:USERPROFILE) { Join-Path $env:USERPROFILE "Descargas" } else { $null }),
  $(if ($env:USERPROFILE) { Join-Path $env:USERPROFILE "Documents" } else { $null }),
  $(if ($env:USERPROFILE) { Join-Path $env:USERPROFILE "Desktop" } else { $null }),
  $(if ($env:USERPROFILE) { Join-Path $env:USERPROFILE "Pictures" } else { $null })
)) {
  $resolved = Resolve-CleanFullPath $special
  if ($resolved -and -not $forbiddenRoots.Contains($resolved)) {
    [void]$forbiddenRoots.Add($resolved)
  }
}

$allowedRoots = New-Object System.Collections.ArrayList
$userTempPath = Resolve-CleanFullPath $env:TEMP
$localTempPath = if ($env:LOCALAPPDATA) { Resolve-CleanFullPath (Join-Path $env:LOCALAPPDATA "Temp") } else { $null }
$winTempPath = Resolve-CleanFullPath (Join-Path $(if ($env:SystemRoot) { $env:SystemRoot } else { "C:\Windows" }) "Temp")

foreach ($cand in @($userTempPath, $localTempPath, $winTempPath)) {
  if ($cand -and -not $allowedRoots.Contains($cand)) {
    $isForbidden = $false
    foreach ($forb in $forbiddenRoots) {
      if ($cand.Equals($forb, [StringComparison]::OrdinalIgnoreCase) -or
          $cand.StartsWith("$forb\", [StringComparison]::OrdinalIgnoreCase)) {
        $isForbidden = $true
        break
      }
    }
    if (-not $isForbidden) {
      [void]$allowedRoots.Add($cand)
    }
  }
}

function Test-SafeTempTarget {
  param([string]$CandidatePath)
  $full = Resolve-CleanFullPath $CandidatePath
  if (-not $full) { return $false }
  foreach ($forb in $forbiddenRoots) {
    if ($full.Equals($forb, [StringComparison]::OrdinalIgnoreCase) -or
        $full.StartsWith("$forb\", [StringComparison]::OrdinalIgnoreCase)) {
      return $false
    }
  }
  foreach ($root in $allowedRoots) {
    if ($full.Equals($root, [StringComparison]::OrdinalIgnoreCase) -or
        $full.StartsWith("$root\", [StringComparison]::OrdinalIgnoreCase)) {
      return $true
    }
  }
  return $false
}

$cutoff = (Get-Date).AddHours(-1)
$diskFreeBeforeGb = Get-SystemDriveFreeGb

function Invoke-CleanTempDirectory {
  param(
    [string]$DirPath,
    [switch]$TmpAndAppCacheOnly,
    [switch]$BestEffortSystemTemp
  )

  if (-not (Test-SafeTempTarget $DirPath) -or -not (Test-Path -LiteralPath $DirPath -PathType Container)) {
    return
  }

  $dirDenied = $false
  try {
    $files = @(Get-ChildItem -LiteralPath $DirPath -File -Recurse -Force -ErrorAction Stop)
  } catch {
    $dirDenied = $true
    $files = @(Get-ChildItem -LiteralPath $DirPath -File -Recurse -Force -ErrorAction SilentlyContinue)
    if ($BestEffortSystemTemp) {
      Add-Warning "Acceso parcial en ${DirPath}: algunos elementos requieren permisos de sistema."
    } else {
      Add-Warning "No se pudo listar completamente ${DirPath}: $($_.Exception.Message)"
    }
  }

  foreach ($f in $files) {
    if ($null -eq $f -or -not (Test-SafeTempTarget $f.FullName)) { continue }
    if ($f.LastWriteTime -gt $cutoff) { continue }

    if ($TmpAndAppCacheOnly) {
      $isTargetPattern =
        ($f.Extension -ieq ".tmp") -or
        ($f.FullName -match '(?i)\\(Photoshop Temp[^\\]*|Corel[^\\]*Temp[^\\]*|RIP[^\\]*Temp[^\\]*)(\\|$)') -or
        ($f.Name -match '(?i)^(Photoshop Temp|Corel.*Temp|vc_temp)')
      if (-not $isTargetPattern) { continue }
    }

    $len = [int64]$f.Length
    try {
      Remove-Item -LiteralPath $f.FullName -Force -ErrorAction Stop
      $script:freedBytes += $len
      $script:filesDeleted += 1
    } catch {
      # Skip files in use or protected by Windows
    }
  }

  # Clean empty temporary subdirectories (and aged Photoshop Temp* folders) older than 1 hour
  try {
    $dirs = @(Get-ChildItem -LiteralPath $DirPath -Directory -Recurse -Force -ErrorAction SilentlyContinue | Sort-Object { $_.FullName.Length } -Descending)
    foreach ($d in $dirs) {
      if ($null -eq $d -or -not (Test-SafeTempTarget $d.FullName)) { continue }
      if ($d.LastWriteTime -gt $cutoff) { continue }
      if ($TmpAndAppCacheOnly) {
        $isCacheDir = $d.Name -match '(?i)^(Photoshop Temp|Corel.*Temp|RIP.*Temp)'
        $hasChildren = $null -ne (Get-ChildItem -LiteralPath $d.FullName -Force -ErrorAction SilentlyContinue | Select-Object -First 1)
        if (-not $isCacheDir -and $hasChildren) { continue }
      }
      $remaining = Get-ChildItem -LiteralPath $d.FullName -Force -ErrorAction SilentlyContinue | Select-Object -First 1
      if ($null -eq $remaining) {
        try {
          Remove-Item -LiteralPath $d.FullName -Force -ErrorAction Stop
          $script:foldersCleaned += 1
        } catch {}
      }
    }
  } catch {}
}

if ($userTempPath) {
  Invoke-CleanTempDirectory -DirPath $userTempPath
}

if ($localTempPath -and (-not $userTempPath -or -not $localTempPath.Equals($userTempPath, [StringComparison]::OrdinalIgnoreCase))) {
  Invoke-CleanTempDirectory -DirPath $localTempPath -TmpAndAppCacheOnly
}

if ($winTempPath) {
  Invoke-CleanTempDirectory -DirPath $winTempPath -BestEffortSystemTemp
}

if ($IncludeRecycleBin) {
  try {
    if (Get-Command Clear-RecycleBin -ErrorAction SilentlyContinue) {
      Clear-RecycleBin -Force -ErrorAction SilentlyContinue | Out-Null
    } else {
      Add-Warning "Clear-RecycleBin no está disponible en este entorno."
    }
  } catch {
    Add-Warning "No se pudo vaciar la Papelera: $($_.Exception.Message)"
  }
}

$diskFreeAfterGb = Get-SystemDriveFreeGb
$freedMb = [Math]::Round([double]$freedBytes / 1MB, 2)

$result = @{
  ok = $true
  freedMb = $freedMb
  filesDeleted = $filesDeleted
  foldersCleaned = $foldersCleaned
  diskFreeBeforeGb = $diskFreeBeforeGb
  diskFreeAfterGb = $diskFreeAfterGb
  warnings = @($warnings.ToArray())
}

$json = $result | ConvertTo-Json -Compress -Depth 4
[Console]::Out.WriteLine($json)
[Console]::Out.Flush()
