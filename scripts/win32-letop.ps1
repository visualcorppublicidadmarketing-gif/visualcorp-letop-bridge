param(
  [string]$Mode = "status",
  [string]$WindowMatch = "LETOP",
  [string]$ExePath = "",
  [double]$RelX = 0,
  [double]$RelY = 0,
  [int]$WaitMs = 9000
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)

function Write-JsonResult {
  param([hashtable]$Payload)
  $json = $Payload | ConvertTo-Json -Compress -Depth 4
  [Console]::Out.WriteLine($json)
}

if (-not ("Win32Letop" -as [type])) {
  Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public static class Win32Letop {
  [StructLayout(LayoutKind.Sequential)]
  public struct RECT {
    public int Left;
    public int Top;
    public int Right;
    public int Bottom;
  }

  [StructLayout(LayoutKind.Sequential)]
  public struct POINT {
    public int X;
    public int Y;
  }

  public class WindowInfo {
    public IntPtr Handle;
    public string Title;
    public int Left;
    public int Top;
    public int Width;
    public int Height;
    public bool Minimized;
  }

  private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

  [DllImport("user32.dll")]
  private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  private static extern int GetWindowTextLength(IntPtr hWnd);

  [DllImport("user32.dll")]
  private static extern bool IsWindowVisible(IntPtr hWnd);

  [DllImport("user32.dll")]
  public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

  [DllImport("user32.dll")]
  public static extern bool IsIconic(IntPtr hWnd);

  [DllImport("user32.dll")]
  public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

  [DllImport("user32.dll")]
  public static extern bool SetForegroundWindow(IntPtr hWnd);

  [DllImport("user32.dll")]
  public static extern bool BringWindowToTop(IntPtr hWnd);

  [DllImport("user32.dll")]
  public static extern bool GetCursorPos(out POINT lpPoint);

  [DllImport("user32.dll")]
  public static extern bool SetCursorPos(int X, int Y);

  [DllImport("user32.dll")]
  public static extern void mouse_event(uint dwFlags, int dx, int dy, uint dwData, UIntPtr dwExtraInfo);

  public const int SW_RESTORE = 9;
  public const int SW_SHOW = 5;
  public const uint MOUSEEVENTF_LEFTDOWN = 0x0002;
  public const uint MOUSEEVENTF_LEFTUP = 0x0004;

  public static WindowInfo FindMatchingWindow(string windowMatch, bool includeMinimized) {
    if (string.IsNullOrWhiteSpace(windowMatch)) {
      return null;
    }

    string needle = windowMatch.Trim();
    bool allowBridgeWindow = needle.IndexOf("bridge", StringComparison.OrdinalIgnoreCase) >= 0;
    WindowInfo activeMatch = null;
    WindowInfo minimizedMatch = null;

    EnumWindows(delegate(IntPtr hWnd, IntPtr lParam) {
      if (!IsWindowVisible(hWnd)) {
        return true;
      }

      int textLen = GetWindowTextLength(hWnd);
      if (textLen <= 0) {
        return true;
      }

      StringBuilder sb = new StringBuilder(textLen + 1);
      GetWindowText(hWnd, sb, sb.Capacity);
      string title = sb.ToString();

      if (string.IsNullOrWhiteSpace(title)) {
        return true;
      }

      if (!allowBridgeWindow && title.IndexOf("LETOP Bridge", StringComparison.OrdinalIgnoreCase) >= 0) {
        return true;
      }

      if (title.IndexOf(needle, StringComparison.OrdinalIgnoreCase) < 0) {
        return true;
      }

      bool iconic = IsIconic(hWnd);
      RECT rect;
      if (!GetWindowRect(hWnd, out rect)) {
        return true;
      }

      int width = rect.Right - rect.Left;
      int height = rect.Bottom - rect.Top;

      if (!iconic && width > 100 && height > 100) {
        activeMatch = new WindowInfo {
          Handle = hWnd,
          Title = title,
          Left = rect.Left,
          Top = rect.Top,
          Width = width,
          Height = height,
          Minimized = false
        };
        return false;
      }

      if (includeMinimized && iconic && minimizedMatch == null) {
        minimizedMatch = new WindowInfo {
          Handle = hWnd,
          Title = title,
          Left = rect.Left,
          Top = rect.Top,
          Width = width,
          Height = height,
          Minimized = true
        };
      }

      return true;
    }, IntPtr.Zero);

    return activeMatch != null ? activeMatch : minimizedMatch;
  }
}
"@
}

try {
  $normalizedMode = if ([string]::IsNullOrWhiteSpace($Mode)) { "status" } else { $Mode.Trim().ToLowerInvariant() }
  $matchText = if ([string]::IsNullOrWhiteSpace($WindowMatch)) { "LETOP" } else { $WindowMatch.Trim() }

  switch ($normalizedMode) {
    "status" {
      $win = [Win32Letop]::FindMatchingWindow($matchText, $true)
      if ($null -eq $win) {
        Write-JsonResult @{
          found = $false
          minimized = $false
          title = $null
          left = 0
          top = 0
          width = 0
          height = 0
        }
      } else {
        Write-JsonResult @{
          found = $true
          minimized = [bool]$win.Minimized
          title = $win.Title
          left = $win.Left
          top = $win.Top
          width = $win.Width
          height = $win.Height
        }
      }
      break
    }

    "capture" {
      $win = [Win32Letop]::FindMatchingWindow($matchText, $false)
      if ($null -eq $win) {
        $minimizedWin = [Win32Letop]::FindMatchingWindow($matchText, $true)
        if ($null -ne $minimizedWin -and $minimizedWin.Minimized) {
          Write-JsonResult @{
            ok = $false
            message = "La ventana de LETOP ('$($minimizedWin.Title)') está minimizada. Restáurala antes de capturar."
          }
          break
        }
        Write-JsonResult @{
          ok = $false
          message = "No se encontró la ventana '$matchText'. Abre LETOP y asegúrate de que sea visible."
        }
        break
      }

      if ($win.Width -le 0 -or $win.Height -le 0) {
        Write-JsonResult @{
          ok = $false
          message = "La ventana '$($win.Title)' tiene dimensiones inválidas ($($win.Width)x$($win.Height))."
        }
        break
      }

      $pt = New-Object Win32Letop+POINT
      if (-not [Win32Letop]::GetCursorPos([ref]$pt)) {
        Write-JsonResult @{
          ok = $false
          message = "No se pudo leer la posición actual del cursor en Windows."
        }
        break
      }

      $offsetX = $pt.X - $win.Left
      $offsetY = $pt.Y - $win.Top
      $computedRelX = [Math]::Round($offsetX / [double]$win.Width, 6)
      $computedRelY = [Math]::Round($offsetY / [double]$win.Height, 6)
      $insideWindow = ($offsetX -ge 0 -and $offsetY -ge 0 -and $offsetX -le $win.Width -and $offsetY -le $win.Height)

      Write-JsonResult @{
        ok = $true
        relX = $computedRelX
        relY = $computedRelY
        offsetX = $offsetX
        offsetY = $offsetY
        width = $win.Width
        height = $win.Height
        title = $win.Title
        insideWindow = $insideWindow
      }
      break
    }

    "click" {
      if ([double]::IsNaN($RelX) -or [double]::IsInfinity($RelX) -or [double]::IsNaN($RelY) -or [double]::IsInfinity($RelY)) {
        Write-JsonResult @{
          ok = $false
          message = "Las coordenadas relativas recibidas no son válidas."
        }
        break
      }

      $win = [Win32Letop]::FindMatchingWindow($matchText, $true)

      if ($null -eq $win -and -not [string]::IsNullOrWhiteSpace($ExePath) -and (Test-Path -LiteralPath $ExePath -PathType Leaf)) {
        $exeDir = Split-Path -Parent $ExePath
        if ([string]::IsNullOrWhiteSpace($exeDir)) {
          Start-Process -FilePath $ExePath | Out-Null
        } else {
          Start-Process -FilePath $ExePath -WorkingDirectory $exeDir | Out-Null
        }

        $safeWaitMs = if ($WaitMs -gt 0) { $WaitMs } else { 9000 }
        $deadline = [DateTime]::UtcNow.AddMilliseconds($safeWaitMs)
        while ([DateTime]::UtcNow -lt $deadline) {
          Start-Sleep -Milliseconds 350
          $win = [Win32Letop]::FindMatchingWindow($matchText, $true)
          if ($null -ne $win) {
            break
          }
        }
      }

      if ($null -eq $win) {
        Write-JsonResult @{
          ok = $false
          message = "No se encontró la ventana '$matchText'. Abre LETOP o configura la ruta del archivo .exe."
        }
        break
      }

      if ([Win32Letop]::IsIconic($win.Handle)) {
        $null = [Win32Letop]::ShowWindow($win.Handle, [Win32Letop]::SW_RESTORE)
      } else {
        $null = [Win32Letop]::ShowWindow($win.Handle, [Win32Letop]::SW_SHOW)
      }

      $null = [Win32Letop]::BringWindowToTop($win.Handle)
      $null = [Win32Letop]::SetForegroundWindow($win.Handle)
      Start-Sleep -Milliseconds 180

      $rect = New-Object Win32Letop+RECT
      if (-not [Win32Letop]::GetWindowRect($win.Handle, [ref]$rect)) {
        Write-JsonResult @{
          ok = $false
          message = "No se pudo leer el rectángulo actual de '$($win.Title)'."
        }
        break
      }

      $width = $rect.Right - $rect.Left
      $height = $rect.Bottom - $rect.Top
      if ($width -le 100 -or $height -le 100) {
        Write-JsonResult @{
          ok = $false
          message = "La ventana '$($win.Title)' no está lista o tiene tamaño insuficiente (${width}x${height})."
        }
        break
      }

      $targetX = [int][Math]::Round($rect.Left + $width * $RelX)
      $targetY = [int][Math]::Round($rect.Top + $height * $RelY)

      if (-not [Win32Letop]::SetCursorPos($targetX, $targetY)) {
        Write-JsonResult @{
          ok = $false
          message = "No se pudo mover el cursor a ($targetX, $targetY)."
        }
        break
      }

      Start-Sleep -Milliseconds 60
      [Win32Letop]::mouse_event([Win32Letop]::MOUSEEVENTF_LEFTDOWN, 0, 0, 0, [UIntPtr]::Zero)
      Start-Sleep -Milliseconds 45
      [Win32Letop]::mouse_event([Win32Letop]::MOUSEEVENTF_LEFTUP, 0, 0, 0, [UIntPtr]::Zero)

      Write-JsonResult @{
        ok = $true
        message = "Clic ejecutado en '$($win.Title)' ($targetX, $targetY)."
        title = $win.Title
        targetX = $targetX
        targetY = $targetY
      }
      break
    }

    default {
      Write-JsonResult @{
        ok = $false
        message = "Modo Win32 no soportado: '$Mode'."
      }
      break
    }
  }
} catch {
  Write-JsonResult @{
    ok = $false
    message = $_.Exception.Message
  }
}
