'use strict';

/**
 * Curated catalog of remote diagnostic and self-healing (RMM) playbooks
 * for Visual Corp Windows stations. All scripts are non-interactive and
 * designed to run reliably under PowerShell or User session context.
 */
const REMOTE_PLAYBOOKS = Object.freeze([
  {
    id: 'diag_full',
    category: 'diagnostico',
    shortLabel: 'Diagnóstico 360° PC',
    title: 'Diagnóstico completo 360° (Red, Discos, Tailscale, WebClient, RAM)',
    description: 'Inspecciona IPs, Tailscale, puertos 445 y 17946, discos SMB y WebDAV, servicio WebClient, Spooler, Top CPU/RAM y crash.log.',
    shell: 'powershell',
    executionMode: 'immediate',
    body: [
      "$ErrorActionPreference = 'SilentlyContinue'",
      'function Test-Tcp($h, $p) { $c = New-Object System.Net.Sockets.TcpClient; try { $ar = $c.BeginConnect($h, $p, $null, $null); $ok = $ar.AsyncWaitHandle.WaitOne(1800, $false) -and $c.Connected; if ($ok) { $c.EndConnect($ar) }; return $ok } catch { return $false } finally { $c.Dispose() } }',
      '"=== EQUIPO Y RED ==="',
      'Get-NetIPConfiguration | Where-Object { $_.IPv4Address } | Select-Object InterfaceAlias,@{N="IPv4";E={$_.IPv4Address.IPAddress -join ","}} | Format-Table -AutoSize | Out-String',
      '"=== TAILSCALE Y PUERTOS ==="',
      'tailscale status 2>&1 | Select-Object -First 8',
      '"Gateway Esteban (100.108.44.121:17946)=" + (Test-Tcp "100.108.44.121" 17946) + " | SMB Esteban (445)=" + (Test-Tcp "100.108.44.121" 445) + " | SMB Karla (100.101.73.61:445)=" + (Test-Tcp "100.101.73.61" 445)',
      '"=== WEBDAV / WEBCLIENT ==="',
      '$wc = Get-Service WebClient; $bal = (Get-ItemProperty "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\WebClient\\Parameters" -Name BasicAuthLevel).BasicAuthLevel; "WebClient=" + $wc.Status + " (" + $wc.StartType + ") BasicAuthLevel=" + $bal',
      '"=== DISCOS ACTIVOS (SMB + WEBDAV) ==="',
      'Get-CimInstance Win32_LogicalDisk -Filter "DriveType=4" | Select-Object DeviceID,ProviderName | Format-Table -AutoSize | Out-String',
      'net use 2>&1 | Out-String',
      '"=== SPOOLER Y TOP MEMORIA ==="',
      '"Spooler=" + (Get-Service Spooler).Status + " | C libre GB=" + [math]::Round((Get-PSDrive C).Free/1GB, 2)',
      'Get-Process | Sort-Object WorkingSet64 -Desc | Select-Object -First 6 Name,@{N="MB";E={[math]::Round($_.WorkingSet64/1MB,1)}} | Format-Table -AutoSize | Out-String',
      '$crash = Join-Path $env:APPDATA "visualcorp-letop-bridge\\crash.log"',
      'if (Test-Path $crash) { "=== CRASH.LOG (ULTIMAS 6) ==="; Get-Content $crash -Tail 6 }',
    ].join('\n'),
  },
  {
    id: 'fix_disks_webdav',
    category: 'autocorreccion',
    shortLabel: 'Autocorregir Discos WebDAV',
    title: 'Habilitar WebClient WebDAV (4 GB) y verificar W:/Z:',
    description: 'Activa el servicio WebClient de Windows (BasicAuthLevel=2, límite 4 GB, EnableLinkedConnections=1) para montar discos Anti-SMB sin Rclone.',
    shell: 'powershell',
    executionMode: 'immediate',
    body: [
      "$ErrorActionPreference = 'Stop'",
      '$wcKey = "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\WebClient\\Parameters"',
      'if (-not (Test-Path $wcKey)) { New-Item -Path $wcKey -Force | Out-Null }',
      'Set-ItemProperty -Path $wcKey -Name "BasicAuthLevel" -Value 2 -Type DWord -Force',
      'Set-ItemProperty -Path $wcKey -Name "FileSizeLimitInBytes" -Value 0xffffffff -Type DWord -Force',
      'Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -Name "EnableLinkedConnections" -Value 1 -Type DWord -Force',
      'Set-Service -Name "WebClient" -StartupType Automatic',
      'Restart-Service -Name "WebClient" -Force',
      '$svc = Get-Service -Name "WebClient"',
      '"WebClient=" + $svc.Status + " | W:=" + (Test-Path "W:\\") + " | Z:=" + (Test-Path "Z:\\")',
      'Get-CimInstance Win32_LogicalDisk -Filter "DriveType=4" | Select-Object DeviceID,ProviderName | Format-Table -AutoSize | Out-String',
    ].join('\n'),
  },
  {
    id: 'fix_smb_win11',
    category: 'autocorreccion',
    shortLabel: 'Autocorregir SMB Win11',
    title: 'Habilitar SMB Win11 y remontar W:',
    description: 'Permite sesiones SMB Win11 24H2/26H2 sin bloqueo de firma y remonta W: hacia NEW ARTES FINALES.',
    shell: 'powershell',
    executionMode: 'immediate',
    body: [
      "$ErrorActionPreference = 'Continue'",
      'Set-SmbClientConfiguration -EnableInsecureGuestLogons $true -RequireSecuritySignature $false -Force',
      'New-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\LanmanWorkstation\\Parameters" -Name "AllowInsecureGuestAuth" -PropertyType DWord -Value 1 -Force | Out-Null',
      'Remove-SmbMapping -LocalPath "W:" -Force -UpdateProfile -ErrorAction SilentlyContinue',
      'New-SmbMapping -LocalPath "W:" -RemotePath "\\\\192.168.0.102\\NEW ARTES FINALES" -Persistent $true',
    ].join('\n'),
  },
  {
    id: 'fix_tailscale',
    category: 'autocorreccion',
    shortLabel: 'Autocorregir Tailscale',
    title: 'Reiniciar servicio Tailscale y reconectar red',
    description: 'Reinicia el servicio Tailscale, ejecuta tailscale up --unattended y muestra la IP activa.',
    shell: 'powershell',
    executionMode: 'immediate',
    body: [
      "$ErrorActionPreference = 'Continue'",
      'Restart-Service -Name Tailscale -Force -ErrorAction SilentlyContinue',
      'Start-Sleep -Seconds 2',
      'tailscale up --unattended 2>&1',
      'tailscale status 2>&1 | Select-Object -First 8',
    ].join('\n'),
  },
  {
    id: 'fix_spooler',
    category: 'autocorreccion',
    shortLabel: 'Limpiar Spooler',
    title: 'Vaciar trabajos atascados y reiniciar Cola de Impresión',
    description: 'Detiene Spooler, limpia archivos bloqueados en C:\\Windows\\System32\\spool\\PRINTERS y reinicia el servicio.',
    shell: 'powershell',
    executionMode: 'immediate',
    body: [
      "$ErrorActionPreference = 'Continue'",
      'Stop-Service -Name Spooler -Force',
      'Remove-Item "$env:WINDIR\\System32\\spool\\PRINTERS\\*" -Force -ErrorAction SilentlyContinue',
      'Start-Service -Name Spooler',
      'Get-Service Spooler | Format-Table Name,Status -AutoSize',
    ].join('\n'),
  },
  {
    id: 'fix_ram_cache',
    category: 'autocorreccion',
    shortLabel: 'Liberar RAM + Caché',
    title: 'Limpiar temporales, caché DNS y liberar memoria',
    description: 'Vacía temporales de usuario, refresca caché DNS y reporta disco C: y RAM disponibles.',
    shell: 'powershell',
    executionMode: 'immediate',
    body: [
      "$ErrorActionPreference = 'Continue'",
      'Remove-Item "$env:TEMP\\*" -Recurse -Force -ErrorAction SilentlyContinue',
      'ipconfig /flushdns',
      '[System.GC]::Collect()',
      '$os = Get-CimInstance Win32_OperatingSystem',
      '"C libre GB: " + [math]::Round((Get-PSDrive C).Free/1GB, 2) + " | RAM libre GB: " + [math]::Round($os.FreePhysicalMemory/1MB, 2)',
    ].join('\n'),
  },
  {
    id: 'fix_update_control',
    category: 'autocorreccion',
    shortLabel: 'Desbloquear Update Control',
    title: 'Limpiar caché EBUSY de auto-actualización y reiniciar Control',
    description: 'Elimina instaladores bloqueados en visualcorp-letop-bridge-updater\\pending y reinicia Visual Corp Control limpio.',
    shell: 'powershell_user',
    executionMode: 'immediate',
    body: [
      "$ErrorActionPreference = 'Continue'",
      '$proc = Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "*Visual Corp Control*" } | Select-Object -First 1',
      '$exe = if ($proc -and $proc.Path) { $proc.Path } elseif (Test-Path "$env:LOCALAPPDATA\\Programs\\Visual Corp Control\\Visual Corp Control.exe") { "$env:LOCALAPPDATA\\Programs\\Visual Corp Control\\Visual Corp Control.exe" } else { "$env:LOCALAPPDATA\\Programs\\visualcorp-letop-bridge\\Visual Corp Control.exe" }',
      'Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "*Visual Corp Control*" } | Stop-Process -Force -ErrorAction SilentlyContinue',
      'Start-Sleep -Seconds 2',
      'Remove-Item "$env:LOCALAPPDATA\\visualcorp-letop-bridge-updater\\pending\\temp-*.exe" -Force -ErrorAction SilentlyContinue',
      'if (Test-Path $exe) { Start-Process $exe; Write-Output "Reiniciado limpio: $exe" } else { Write-Output "No se encontró: $exe" }',
    ].join('\n'),
  },
  {
    id: 'fix_network_usb',
    category: 'autocorreccion',
    shortLabel: 'Reparar Mouse / USB',
    title: 'Re-escanear Mouse, HID y dispositivos USB',
    description: 'Reactiva controladores Mouse/HID y ejecuta pnputil /scan-devices sin reiniciar la PC.',
    shell: 'powershell',
    executionMode: 'immediate',
    body: 'Get-PnpDevice -Class Mouse,HIDClass | Where-Object { $_.Status -ne "OK" } | Disable-PnpDevice -Confirm:$false -ErrorAction SilentlyContinue; Get-PnpDevice -Class Mouse,HIDClass | Enable-PnpDevice -Confirm:$false -ErrorAction SilentlyContinue; pnputil /scan-devices',
  },
  {
    id: 'notify_user',
    category: 'utilidad',
    shortLabel: 'Aviso en pantalla',
    title: 'Mostrar mensaje emergente en pantalla del usuario',
    description: 'Abre un aviso visible en Windows para pedirle al usuario que revise Visual Corp Control o reinicie un programa.',
    shell: 'powershell_user',
    executionMode: 'immediate',
    body: 'Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.MessageBox]::Show("Mensaje de Administración Visual Corp: revisa Visual Corp Control.", "Visual Corp", "OK", "Information") | Out-Null',
  },
]);

function listRemotePlaybooks() {
  return REMOTE_PLAYBOOKS.map((p) => ({ ...p }));
}

function resolveRemotePlaybook(playbookId) {
  const cleanId = String(playbookId || '').trim().toLowerCase();
  return REMOTE_PLAYBOOKS.find((p) => p.id.toLowerCase() === cleanId) || null;
}

module.exports = {
  REMOTE_PLAYBOOKS,
  listRemotePlaybooks,
  resolveRemotePlaybook,
};
