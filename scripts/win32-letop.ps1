param(
  [string]$Mode = "status",
  [string]$WindowMatch = "LETOP",
  [string]$ProcessName = "",
  [string]$ClassName = "",
  [string]$ExePath = "",
  [double]$RelX = 0,
  [double]$RelY = 0,
  [int]$OffsetX = -1,
  [int]$OffsetY = -1,
  [string]$Anchor = "offset",
  [string]$Hotkey = "",
  [int]$WaitMs = 9000,
  [int]$ExcludePid = 0,
  [bool]$RestoreCursor = $true,
  [string]$InkRegex = "",
  [string]$MetersRegex = "",
  [string]$ProgressRegex = ""
)

$ErrorActionPreference = "Stop"
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)

try {
  Add-Type -AssemblyName System.Drawing -ErrorAction SilentlyContinue
} catch {
  # System.Drawing optional fallback
}

function Write-JsonResult {
  param([hashtable]$Payload)
  $json = $Payload | ConvertTo-Json -Compress -Depth 6
  [Console]::Out.WriteLine($json)
  [Console]::Out.Flush()
}

if (-not ("Win32PrinterEngine" -as [type])) {
  Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Principal;
using System.Text;
using System.Threading;

public static class Win32PrinterEngine {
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

  [StructLayout(LayoutKind.Sequential)]
  public struct INPUT {
    public uint type;
    public INPUTUNION U;
  }

  [StructLayout(LayoutKind.Explicit)]
  public struct INPUTUNION {
    [FieldOffset(0)]
    public MOUSEINPUT mi;
    [FieldOffset(0)]
    public KEYBDINPUT ki;
    [FieldOffset(0)]
    public HARDWAREINPUT hi;
  }

  [StructLayout(LayoutKind.Sequential)]
  public struct MOUSEINPUT {
    public int dx;
    public int dy;
    public uint mouseData;
    public uint dwFlags;
    public uint time;
    public UIntPtr dwExtraInfo;
  }

  [StructLayout(LayoutKind.Sequential)]
  public struct KEYBDINPUT {
    public ushort wVk;
    public ushort wScan;
    public uint dwFlags;
    public uint time;
    public UIntPtr dwExtraInfo;
  }

  [StructLayout(LayoutKind.Sequential)]
  public struct HARDWAREINPUT {
    public uint uMsg;
    public ushort wParamL;
    public ushort wParamH;
  }

  public class WindowRecord {
    public long Hwnd;
    public IntPtr Handle;
    public string Title;
    public string ProcessName;
    public int Pid;
    public string ClassName;
    public string ExePath;
    public bool IsElevated;
    public int Left;
    public int Top;
    public int Width;
    public int Height;
    public int ClientLeft;
    public int ClientTop;
    public int ClientWidth;
    public int ClientHeight;
    public bool Minimized;
  }

  public class ChildControlRecord {
    public long Hwnd;
    public string ClassName;
    public int ControlId;
    public string Text;
    public int RelX;
    public int RelY;
    public int Width;
    public int Height;
    public bool Visible;
  }

  public class CursorCaptureRecord {
    public bool Ok;
    public int CursorX;
    public int CursorY;
    public bool InsideWindow;
    public bool CursorOnTarget;
    public long UnderRootHwnd;
    public string UnderRootTitle;
    public string ChildClassName;
    public string ChildText;
    public int ChildControlId;
    public int OffsetX;
    public int OffsetY;
    public int ClientWidth;
    public int ClientHeight;
    public double RelX;
    public double RelY;
  }

  public class ClickResultRecord {
    public bool Ok;
    public int TargetX;
    public int TargetY;
    public bool ForegroundVerified;
    public bool UipiBlocked;
    public int Win32Error;
    public string Message;
  }

  public class VirtualScreenRecord {
    public int Left;
    public int Top;
    public int Width;
    public int Height;
    public int PrimaryWidth;
    public int PrimaryHeight;
    public bool DpiAware;
  }

  public class PopupWindowRecord {
    public long Hwnd;
    public IntPtr Handle;
    public string Title;
    public string ClassName;
    public string ProcessName;
    public int Pid;
    public string BodyText;
    public bool IsTargetChild;
    public bool IsDialogClass;
  }

  private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

  [DllImport("user32.dll", SetLastError = true)]
  private static extern bool SetProcessDpiAwarenessContext(IntPtr dpiContext);

  [DllImport("user32.dll")]
  private static extern bool SetProcessDPIAware();

  [DllImport("user32.dll")]
  private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

  [DllImport("user32.dll")]
  private static extern bool EnumChildWindows(IntPtr hWndParent, EnumWindowsProc lpEnumFunc, IntPtr lParam);

  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  private static extern int GetWindowTextLength(IntPtr hWnd);

  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  private static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

  [DllImport("user32.dll")]
  private static extern int GetDlgCtrlID(IntPtr hWndCtl);

  [DllImport("user32.dll")]
  private static extern bool IsWindowVisible(IntPtr hWnd);

  [DllImport("user32.dll")]
  private static extern bool IsIconic(IntPtr hWnd);

  [DllImport("user32.dll")]
  private static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

  [DllImport("user32.dll")]
  private static extern bool GetClientRect(IntPtr hWnd, out RECT lpRect);

  [DllImport("user32.dll")]
  private static extern bool ClientToScreen(IntPtr hWnd, ref POINT lpPoint);

  [DllImport("user32.dll")]
  private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

  [DllImport("user32.dll")]
  private static extern bool SetForegroundWindow(IntPtr hWnd);

  [DllImport("user32.dll")]
  private static extern bool BringWindowToTop(IntPtr hWnd);

  [DllImport("user32.dll")]
  private static extern IntPtr GetForegroundWindow();

  [DllImport("user32.dll")]
  private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

  [DllImport("user32.dll")]
  private static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);

  [DllImport("kernel32.dll")]
  private static extern uint GetCurrentThreadId();

  [DllImport("user32.dll")]
  private static extern bool AllowSetForegroundWindow(int dwProcessId);

  [DllImport("user32.dll")]
  private static extern bool GetCursorPos(out POINT lpPoint);

  [DllImport("user32.dll")]
  private static extern bool SetCursorPos(int X, int Y);

  [DllImport("user32.dll")]
  private static extern IntPtr WindowFromPoint(POINT Point);

  [DllImport("user32.dll")]
  private static extern IntPtr GetAncestor(IntPtr hWnd, uint gaFlags);

  [DllImport("user32.dll")]
  private static extern int GetSystemMetrics(int nIndex);

  [DllImport("user32.dll")]
  public static extern bool PrintWindow(IntPtr hwnd, IntPtr hdcBlt, uint nFlags);

  public static int GetPrimaryScreenWidth() {
    InitDpiAwareness();
    return Math.Max(1, GetSystemMetrics(0));
  }

  public static int GetPrimaryScreenHeight() {
    InitDpiAwareness();
    return Math.Max(1, GetSystemMetrics(1));
  }

  public static VirtualScreenRecord GetVirtualScreenInfo() {
    InitDpiAwareness();
    return new VirtualScreenRecord {
      Left = GetSystemMetrics(SM_XVIRTUALSCREEN),
      Top = GetSystemMetrics(SM_YVIRTUALSCREEN),
      Width = Math.Max(1, GetSystemMetrics(SM_CXVIRTUALSCREEN)),
      Height = Math.Max(1, GetSystemMetrics(SM_CYVIRTUALSCREEN)),
      PrimaryWidth = Math.Max(1, GetSystemMetrics(0)),
      PrimaryHeight = Math.Max(1, GetSystemMetrics(1)),
      DpiAware = dpiInitialized
    };
  }

  [DllImport("user32.dll", SetLastError = true)]
  private static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);

  [DllImport("kernel32.dll", SetLastError = true)]
  private static extern IntPtr OpenProcess(uint dwDesiredAccess, bool bInheritHandle, uint dwProcessId);

  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
  private static extern bool QueryFullProcessImageName(IntPtr hProcess, uint dwFlags, StringBuilder lpExeName, ref uint lpdwSize);

  [DllImport("advapi32.dll", SetLastError = true)]
  private static extern bool OpenProcessToken(IntPtr ProcessHandle, uint DesiredAccess, out IntPtr TokenHandle);

  [DllImport("advapi32.dll", SetLastError = true)]
  private static extern bool GetTokenInformation(IntPtr TokenHandle, int TokenInformationClass, IntPtr TokenInformation, int TokenInformationLength, out int ReturnLength);

  [DllImport("kernel32.dll", SetLastError = true)]
  private static extern bool CloseHandle(IntPtr hObject);

  private const int SW_SHOW = 5;
  private const int SW_RESTORE = 9;
  private const uint GA_ROOT = 2;

  private const int SM_XVIRTUALSCREEN = 76;
  private const int SM_YVIRTUALSCREEN = 77;
  private const int SM_CXVIRTUALSCREEN = 78;
  private const int SM_CYVIRTUALSCREEN = 79;

  private const uint INPUT_MOUSE = 0;
  private const uint INPUT_KEYBOARD = 1;

  private const uint MOUSEEVENTF_MOVE = 0x0001;
  private const uint MOUSEEVENTF_LEFTDOWN = 0x0002;
  private const uint MOUSEEVENTF_LEFTUP = 0x0004;
  private const uint MOUSEEVENTF_VIRTUALDESK = 0x4000;
  private const uint MOUSEEVENTF_ABSOLUTE = 0x8000;

  private const uint KEYEVENTF_KEYUP = 0x0002;
  private const ushort VK_MENU = 0x12;

  private const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
  private const uint TOKEN_QUERY = 0x0008;
  private const int TokenElevation = 20;
  private const int ERROR_ACCESS_DENIED = 5;

  private static bool dpiInitialized = false;

  private static readonly HashSet<string> ExcludedClasses = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
    "Progman",
    "WorkerW",
    "Shell_TrayWnd",
    "Shell_SecondaryTrayWnd",
    "DV2ControlHost",
    "NotifyIconOverflowWindow",
    "Windows.UI.Core.CoreWindow",
    "EdgeUiInputTopWndClass",
    "MsgrIMEWindowClass",
    "IME",
    "MSCTFIME UI"
  };

  private static readonly HashSet<string> DistractorProcesses = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
    "explorer",
    "chrome",
    "msedge",
    "firefox",
    "brave",
    "opera",
    "vivaldi",
    "code",
    "powershell",
    "pwsh",
    "cmd",
    "windowsterminal",
    "conhost",
    "electron"
  };

  public static void InitDpiAwareness() {
    if (dpiInitialized) {
      return;
    }
    dpiInitialized = true;
    try {
      // PER_MONITOR_AWARE_V2 = (IntPtr)(-4)
      if (SetProcessDpiAwarenessContext(new IntPtr(-4))) {
        return;
      }
    } catch {
      // Fallback for older Windows builds
    }
    try {
      SetProcessDPIAware();
    } catch {
      // Ignore
    }
  }

  public static bool IsCurrentProcessElevated() {
    try {
      using (WindowsIdentity identity = WindowsIdentity.GetCurrent()) {
        WindowsPrincipal principal = new WindowsPrincipal(identity);
        return principal.IsInRole(WindowsBuiltInRole.Administrator);
      }
    } catch {
      return false;
    }
  }

  private static string ReadWindowTextSafe(IntPtr hWnd, int maxLen) {
    try {
      int len = GetWindowTextLength(hWnd);
      if (len <= 0) {
        return string.Empty;
      }
      int cap = Math.Min(len + 1, maxLen + 1);
      StringBuilder sb = new StringBuilder(cap);
      GetWindowText(hWnd, sb, sb.Capacity);
      return sb.ToString();
    } catch {
      return string.Empty;
    }
  }

  private static string ReadClassNameSafe(IntPtr hWnd) {
    try {
      StringBuilder sb = new StringBuilder(256);
      int len = GetClassName(hWnd, sb, sb.Capacity);
      return len > 0 ? sb.ToString() : string.Empty;
    } catch {
      return string.Empty;
    }
  }

  private static void ReadProcessInfo(uint pid, bool bridgeElevated, out string processName, out string exePath, out bool isElevated) {
    processName = string.Empty;
    exePath = string.Empty;
    isElevated = false;

    try {
      using (Process proc = Process.GetProcessById((int)pid)) {
        processName = proc.ProcessName ?? string.Empty;
      }
    } catch {
      // Process may have exited or restricted
    }

    IntPtr hProc = IntPtr.Zero;
    IntPtr hToken = IntPtr.Zero;
    try {
      hProc = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
      if (hProc == IntPtr.Zero) {
        int err = Marshal.GetLastWin32Error();
        if (!bridgeElevated && err == ERROR_ACCESS_DENIED) {
          isElevated = true;
        }
        return;
      }

      try {
        uint size = 1024;
        StringBuilder pathBuf = new StringBuilder((int)size);
        if (QueryFullProcessImageName(hProc, 0, pathBuf, ref size)) {
          exePath = pathBuf.ToString();
          if (string.IsNullOrEmpty(processName) && !string.IsNullOrEmpty(exePath)) {
            processName = System.IO.Path.GetFileNameWithoutExtension(exePath);
          }
        }
      } catch {
        // Optional exePath
      }

      if (OpenProcessToken(hProc, TOKEN_QUERY, out hToken)) {
        int retLen = 0;
        IntPtr mem = Marshal.AllocHGlobal(sizeof(int));
        try {
          if (GetTokenInformation(hToken, TokenElevation, mem, sizeof(int), out retLen)) {
            int elevatedVal = Marshal.ReadInt32(mem);
            isElevated = elevatedVal != 0;
          }
        } finally {
          Marshal.FreeHGlobal(mem);
        }
      } else {
        int err = Marshal.GetLastWin32Error();
        if (!bridgeElevated && err == ERROR_ACCESS_DENIED) {
          isElevated = true;
        }
      }
    } catch {
      // Ignore
    } finally {
      if (hToken != IntPtr.Zero) {
        CloseHandle(hToken);
      }
      if (hProc != IntPtr.Zero) {
        CloseHandle(hProc);
      }
    }
  }

  private static string NormalizeProcName(string name) {
    if (string.IsNullOrWhiteSpace(name)) {
      return string.Empty;
    }
    string trimmed = name.Trim();
    if (trimmed.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)) {
      trimmed = trimmed.Substring(0, trimmed.Length - 4);
    }
    return trimmed;
  }

  private static bool IsSelfBridgeWindow(string title, string processName, int pid, int excludePid, bool allowBridge) {
    if (allowBridge) {
      return false;
    }
    int currentPid = Process.GetCurrentProcess().Id;
    if (pid == currentPid || (excludePid > 0 && pid == excludePid)) {
      return true;
    }
    if (!string.IsNullOrEmpty(title)) {
      if (title.IndexOf("Visual Corp Control", StringComparison.OrdinalIgnoreCase) >= 0 ||
          title.IndexOf("Visual Corp Impresoras", StringComparison.OrdinalIgnoreCase) >= 0) {
        return true;
      }
      if (title.IndexOf("LETOP Bridge", StringComparison.OrdinalIgnoreCase) >= 0) {
        return true;
      }
    }
    if (!string.IsNullOrEmpty(processName)) {
      if (processName.Equals("visualcorp-letop-bridge", StringComparison.OrdinalIgnoreCase) ||
          processName.Equals("Visual Corp Control", StringComparison.OrdinalIgnoreCase) ||
          processName.Equals("Visual Corp Impresoras", StringComparison.OrdinalIgnoreCase)) {
        return true;
      }
    }
    return false;
  }

  private static bool PopulateClientRect(IntPtr hWnd, WindowRecord rec) {
    RECT cRect;
    if (!GetClientRect(hWnd, out cRect)) {
      return false;
    }
    POINT origin = new POINT { X = cRect.Left, Y = cRect.Top };
    if (!ClientToScreen(hWnd, ref origin)) {
      return false;
    }
    rec.ClientLeft = origin.X;
    rec.ClientTop = origin.Y;
    rec.ClientWidth = Math.Max(0, cRect.Right - cRect.Left);
    rec.ClientHeight = Math.Max(0, cRect.Bottom - cRect.Top);
    return true;
  }

  public static List<WindowRecord> ListVisibleWindows(int excludePid) {
    InitDpiAwareness();
    bool bridgeElevated = IsCurrentProcessElevated();
    List<WindowRecord> results = new List<WindowRecord>();

    EnumWindows(delegate(IntPtr hWnd, IntPtr lParam) {
      if (!IsWindowVisible(hWnd)) {
        return true;
      }

      string title = ReadWindowTextSafe(hWnd, 300).Trim();
      if (string.IsNullOrEmpty(title)) {
        return true;
      }

      string className = ReadClassNameSafe(hWnd);
      if (ExcludedClasses.Contains(className)) {
        return true;
      }

      uint pid = 0;
      GetWindowThreadProcessId(hWnd, out pid);
      string procName;
      string exePath;
      bool isElevated;
      ReadProcessInfo(pid, bridgeElevated, out procName, out exePath, out isElevated);

      if (IsSelfBridgeWindow(title, procName, (int)pid, excludePid, false)) {
        return true;
      }

      bool iconic = IsIconic(hWnd);
      RECT wRect;
      if (!GetWindowRect(hWnd, out wRect)) {
        return true;
      }

      int width = wRect.Right - wRect.Left;
      int height = wRect.Bottom - wRect.Top;

      if (!iconic && (width <= 80 || height <= 60)) {
        return true;
      }

      WindowRecord rec = new WindowRecord {
        Hwnd = hWnd.ToInt64(),
        Handle = hWnd,
        Title = title,
        ProcessName = procName,
        Pid = (int)pid,
        ClassName = className,
        ExePath = exePath,
        IsElevated = isElevated,
        Left = wRect.Left,
        Top = wRect.Top,
        Width = width,
        Height = height,
        Minimized = iconic
      };
      PopulateClientRect(hWnd, rec);
      results.Add(rec);
      return true;
    }, IntPtr.Zero);

    return results;
  }

  public static WindowRecord FindTargetWindow(string processName, string className, string windowMatch, bool includeMinimized, int excludePid) {
    return FindTargetWindow(processName, className, windowMatch, includeMinimized, excludePid, false);
  }

  public static WindowRecord FindTargetWindow(string processName, string className, string windowMatch, bool includeMinimized, int excludePid, bool requireRipProcess) {
    InitDpiAwareness();
    bool bridgeElevated = IsCurrentProcessElevated();
    string targetProc = NormalizeProcName(processName);
    string targetClass = string.IsNullOrWhiteSpace(className) ? string.Empty : className.Trim();
    string targetMatch = string.IsNullOrWhiteSpace(windowMatch) ? string.Empty : windowMatch.Trim();

    if (requireRipProcess && (string.IsNullOrEmpty(targetProc) || DistractorProcesses.Contains(targetProc))) {
      return null;
    }

    if (string.IsNullOrEmpty(targetProc) && string.IsNullOrEmpty(targetClass) && string.IsNullOrEmpty(targetMatch)) {
      return null;
    }

    bool allowBridge = (!string.IsNullOrEmpty(targetMatch) && targetMatch.IndexOf("bridge", StringComparison.OrdinalIgnoreCase) >= 0);
    WindowRecord best = null;
    int bestScore = int.MinValue;

    EnumWindows(delegate(IntPtr hWnd, IntPtr lParam) {
      if (!IsWindowVisible(hWnd)) {
        return true;
      }

      string title = ReadWindowTextSafe(hWnd, 300).Trim();
      if (string.IsNullOrEmpty(title)) {
        return true;
      }

      string winClass = ReadClassNameSafe(hWnd);
      if (ExcludedClasses.Contains(winClass)) {
        return true;
      }

      uint pid = 0;
      GetWindowThreadProcessId(hWnd, out pid);
      string procName;
      string exePath;
      bool isElevated;
      ReadProcessInfo(pid, bridgeElevated, out procName, out exePath, out isElevated);

      if (IsSelfBridgeWindow(title, procName, (int)pid, excludePid, allowBridge)) {
        return true;
      }

      bool iconic = IsIconic(hWnd);
      if (iconic && !includeMinimized) {
        return true;
      }

      RECT wRect;
      if (!GetWindowRect(hWnd, out wRect)) {
        return true;
      }

      int width = wRect.Right - wRect.Left;
      int height = wRect.Bottom - wRect.Top;
      if (!iconic && (width <= 80 || height <= 60)) {
        return true;
      }

      string normProc = NormalizeProcName(procName);
      bool procMatches = !string.IsNullOrEmpty(targetProc) && normProc.Equals(targetProc, StringComparison.OrdinalIgnoreCase);
      bool classMatches = !string.IsNullOrEmpty(targetClass) && winClass.Equals(targetClass, StringComparison.OrdinalIgnoreCase);
      bool titleMatches = !string.IsNullOrEmpty(targetMatch) && title.IndexOf(targetMatch, StringComparison.OrdinalIgnoreCase) >= 0;

      if (requireRipProcess && !procMatches) {
        return true;
      }

      if (!procMatches && !classMatches && !titleMatches) {
        return true;
      }

      bool isDistractor = DistractorProcesses.Contains(normProc) && !procMatches;
      // Never confuse browser/explorer/code windows when searching by title only unless explicitly targeted
      if (isDistractor && string.IsNullOrEmpty(targetProc)) {
        if (string.IsNullOrEmpty(targetMatch) ||
            (targetMatch.IndexOf(normProc, StringComparison.OrdinalIgnoreCase) < 0)) {
          return true;
        }
      }

      int score = 0;
      if (procMatches) {
        score += 120;
      } else if (!string.IsNullOrEmpty(targetProc)) {
        // Process was specified, strongly prefer exact process match
        score -= 50;
      }

      if (classMatches) {
        score += 55;
      }

      if (titleMatches) {
        score += 40;
        if (title.Equals(targetMatch, StringComparison.OrdinalIgnoreCase)) {
          score += 20;
        }
      }

      if (isDistractor) {
        score -= 90;
      }

      if (!iconic) {
        score += 25;
      }

      if (score > bestScore) {
        WindowRecord rec = new WindowRecord {
          Hwnd = hWnd.ToInt64(),
          Handle = hWnd,
          Title = title,
          ProcessName = procName,
          Pid = (int)pid,
          ClassName = winClass,
          ExePath = exePath,
          IsElevated = isElevated,
          Left = wRect.Left,
          Top = wRect.Top,
          Width = width,
          Height = height,
          Minimized = iconic
        };
        PopulateClientRect(hWnd, rec);
        best = rec;
        bestScore = score;
      }

      return true;
    }, IntPtr.Zero);

    return best;
  }

  public static WindowRecord GetForegroundWindowRecord(int excludePid) {
    InitDpiAwareness();
    IntPtr hWnd = GetForegroundWindow();
    if (hWnd == IntPtr.Zero || !IsWindowVisible(hWnd)) {
      return null;
    }

    string title = ReadWindowTextSafe(hWnd, 300).Trim();
    string className = ReadClassNameSafe(hWnd);
    if (ExcludedClasses.Contains(className)) {
      return null;
    }

    uint pid = 0;
    GetWindowThreadProcessId(hWnd, out pid);
    bool bridgeElevated = IsCurrentProcessElevated();
    string procName;
    string exePath;
    bool isElevated;
    ReadProcessInfo(pid, bridgeElevated, out procName, out exePath, out isElevated);

    if (IsSelfBridgeWindow(title, procName, (int)pid, excludePid, false)) {
      return null;
    }

    RECT wRect;
    GetWindowRect(hWnd, out wRect);
    WindowRecord rec = new WindowRecord {
      Hwnd = hWnd.ToInt64(),
      Handle = hWnd,
      Title = title,
      ProcessName = procName,
      Pid = (int)pid,
      ClassName = className,
      ExePath = exePath,
      IsElevated = isElevated,
      Left = wRect.Left,
      Top = wRect.Top,
      Width = wRect.Right - wRect.Left,
      Height = wRect.Bottom - wRect.Top,
      Minimized = IsIconic(hWnd)
    };
    PopulateClientRect(hWnd, rec);
    return rec;
  }

  public static bool ForceForegroundWindow(IntPtr hWnd) {
    InitDpiAwareness();
    if (hWnd == IntPtr.Zero) {
      return false;
    }

    if (IsIconic(hWnd)) {
      ShowWindow(hWnd, SW_RESTORE);
      Thread.Sleep(180);
    } else {
      ShowWindow(hWnd, SW_SHOW);
    }

    if (GetForegroundWindow() == hWnd) {
      return true;
    }

    uint currentThread = GetCurrentThreadId();
    for (int attempt = 0; attempt < 3; attempt++) {
      AllowSetForegroundWindow(-1);

      if (attempt == 0) {
        BringWindowToTop(hWnd);
        SetForegroundWindow(hWnd);
        Thread.Sleep(100);
        if (GetForegroundWindow() == hWnd) {
          return true;
        }
        continue;
      }

      IntPtr currentFg = GetForegroundWindow();
      uint fgPid = 0;
      uint targetPid = 0;
      uint fgThread = currentFg != IntPtr.Zero ? GetWindowThreadProcessId(currentFg, out fgPid) : 0;
      uint targetThread = GetWindowThreadProcessId(hWnd, out targetPid);

      bool attachedFg = false;
      bool attachedTarget = false;

      try {
        if (fgThread != 0 && fgThread != currentThread) {
          attachedFg = AttachThreadInput(currentThread, fgThread, true);
        }
        if (targetThread != 0 && targetThread != currentThread) {
          attachedTarget = AttachThreadInput(currentThread, targetThread, true);
        }

        // Fallback: send synthetic Alt key tap only after a clean SetForegroundWindow attempt fails
        INPUT[] altInputs = new INPUT[2];
        altInputs[0].type = INPUT_KEYBOARD;
        altInputs[0].U.ki.wVk = VK_MENU;
        altInputs[0].U.ki.dwFlags = 0;
        altInputs[1].type = INPUT_KEYBOARD;
        altInputs[1].U.ki.wVk = VK_MENU;
        altInputs[1].U.ki.dwFlags = KEYEVENTF_KEYUP;
        SendInput((uint)altInputs.Length, altInputs, Marshal.SizeOf(typeof(INPUT)));

        BringWindowToTop(hWnd);
        SetForegroundWindow(hWnd);
      } finally {
        if (attachedTarget) {
          AttachThreadInput(currentThread, targetThread, false);
        }
        if (attachedFg) {
          AttachThreadInput(currentThread, fgThread, false);
        }
      }

      Thread.Sleep(130);
      if (GetForegroundWindow() == hWnd) {
        return true;
      }
    }

    return GetForegroundWindow() == hWnd;
  }

  public static CursorCaptureRecord CaptureCursorOnWindow(WindowRecord target) {
    InitDpiAwareness();
    CursorCaptureRecord rec = new CursorCaptureRecord();
    POINT pt;
    if (!GetCursorPos(out pt)) {
      rec.Ok = false;
      return rec;
    }

    rec.CursorX = pt.X;
    rec.CursorY = pt.Y;

    IntPtr underChild = WindowFromPoint(pt);
    if (underChild != IntPtr.Zero) {
      rec.ChildClassName = ReadClassNameSafe(underChild);
      rec.ChildText = ReadWindowTextSafe(underChild, 160).Trim();
      rec.ChildControlId = GetDlgCtrlID(underChild);
      IntPtr root = GetAncestor(underChild, GA_ROOT);
      if (root == IntPtr.Zero) {
        root = underChild;
      }
      rec.UnderRootHwnd = root.ToInt64();
      rec.UnderRootTitle = ReadWindowTextSafe(root, 200).Trim();
      rec.CursorOnTarget = (root == target.Handle);
    } else {
      rec.ChildClassName = string.Empty;
      rec.ChildText = string.Empty;
      rec.ChildControlId = 0;
      rec.UnderRootHwnd = 0;
      rec.UnderRootTitle = string.Empty;
      rec.CursorOnTarget = false;
    }

    PopulateClientRect(target.Handle, target);
    int cw = target.ClientWidth;
    int ch = target.ClientHeight;
    rec.ClientWidth = cw;
    rec.ClientHeight = ch;

    int ox = pt.X - target.ClientLeft;
    int oy = pt.Y - target.ClientTop;
    rec.OffsetX = ox;
    rec.OffsetY = oy;
    rec.RelX = cw > 0 ? Math.Round(ox / (double)cw, 6) : 0;
    rec.RelY = ch > 0 ? Math.Round(oy / (double)ch, 6) : 0;
    rec.InsideWindow = (ox >= 0 && oy >= 0 && ox <= cw && oy <= ch);
    rec.Ok = true;
    return rec;
  }

  public static ClickResultRecord ExecuteClick(WindowRecord target, string anchor, int offsetX, int offsetY, double relX, double relY, bool restoreCursor) {
    InitDpiAwareness();
    ClickResultRecord res = new ClickResultRecord();

    bool fgVerified = ForceForegroundWindow(target.Handle);
    res.ForegroundVerified = fgVerified;

    if (!PopulateClientRect(target.Handle, target) || target.ClientWidth <= 40 || target.ClientHeight <= 40) {
      res.Ok = false;
      res.Message = "No se pudo leer un área cliente válida de '" + target.Title + "'.";
      return res;
    }

    int rawX;
    int rawY;
    bool useOffset = string.Equals(anchor, "offset", StringComparison.OrdinalIgnoreCase) && offsetX >= 0 && offsetY >= 0;

    if (useOffset) {
      rawX = target.ClientLeft + offsetX;
      rawY = target.ClientTop + offsetY;
    } else {
      rawX = target.ClientLeft + (int)Math.Round(target.ClientWidth * relX);
      rawY = target.ClientTop + (int)Math.Round(target.ClientHeight * relY);
    }

    int minX = target.ClientLeft + 1;
    int maxX = target.ClientLeft + Math.Max(1, target.ClientWidth - 2);
    int minY = target.ClientTop + 1;
    int maxY = target.ClientTop + Math.Max(1, target.ClientHeight - 2);

    int targetX = Math.Max(minX, Math.Min(maxX, rawX));
    int targetY = Math.Max(minY, Math.Min(maxY, rawY));
    res.TargetX = targetX;
    res.TargetY = targetY;

    POINT prevPt;
    bool hasPrev = GetCursorPos(out prevPt);

    int vLeft = GetSystemMetrics(SM_XVIRTUALSCREEN);
    int vTop = GetSystemMetrics(SM_YVIRTUALSCREEN);
    int vWidth = Math.Max(1, GetSystemMetrics(SM_CXVIRTUALSCREEN));
    int vHeight = Math.Max(1, GetSystemMetrics(SM_CYVIRTUALSCREEN));

    int normX = (int)Math.Round((targetX - vLeft) * 65535.0 / Math.Max(1, vWidth - 1));
    int normY = (int)Math.Round((targetY - vTop) * 65535.0 / Math.Max(1, vHeight - 1));
    normX = Math.Max(0, Math.Min(65535, normX));
    normY = Math.Max(0, Math.Min(65535, normY));

    SetCursorPos(targetX, targetY);

    int inputSize = Marshal.SizeOf(typeof(INPUT));
    INPUT[] moveInput = new INPUT[1];
    moveInput[0].type = INPUT_MOUSE;
    moveInput[0].U.mi.dx = normX;
    moveInput[0].U.mi.dy = normY;
    moveInput[0].U.mi.dwFlags = MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK;
    uint sentMove = SendInput(1, moveInput, inputSize);
    if (sentMove == 0) {
      int err = Marshal.GetLastWin32Error();
      res.Ok = false;
      res.UipiBlocked = true;
      res.Win32Error = err;
      res.Message = "SendInput (mover cursor) bloqueado por Windows UIPI/Win32 (código " + err + "). Ejecuta Visual Corp Control como Administrador.";
      return res;
    }

    Thread.Sleep(45);

    POINT verifyPt = new POINT { X = targetX, Y = targetY };
    IntPtr underHwnd = WindowFromPoint(verifyPt);
    IntPtr underRoot = underHwnd != IntPtr.Zero ? GetAncestor(underHwnd, GA_ROOT) : IntPtr.Zero;
    if (underRoot == IntPtr.Zero) {
      underRoot = underHwnd;
    }
    IntPtr fgNow = GetForegroundWindow();
    bool pointOnTarget = (underRoot == target.Handle) || (underRoot == IntPtr.Zero && fgNow == target.Handle);
    if (!pointOnTarget) {
      if (restoreCursor && hasPrev) {
        SetCursorPos(prevPt.X, prevPt.Y);
      }
      res.Ok = false;
      res.ForegroundVerified = (fgNow == target.Handle);
      res.Message = "La ventana objetivo quedó cubierta por otra ventana; no se ejecutó el clic por seguridad.";
      return res;
    }

    INPUT[] downInput = new INPUT[1];
    downInput[0].type = INPUT_MOUSE;
    downInput[0].U.mi.dwFlags = MOUSEEVENTF_LEFTDOWN;
    uint sentDown = SendInput(1, downInput, inputSize);
    if (sentDown == 0) {
      int err = Marshal.GetLastWin32Error();
      res.Ok = false;
      res.UipiBlocked = true;
      res.Win32Error = err;
      res.Message = "SendInput (clic izquierdo abajo) bloqueado por Windows UIPI/Win32 (código " + err + "). Ejecuta Visual Corp Control como Administrador.";
      return res;
    }

    Thread.Sleep(50);

    INPUT[] upInput = new INPUT[1];
    upInput[0].type = INPUT_MOUSE;
    upInput[0].U.mi.dwFlags = MOUSEEVENTF_LEFTUP;
    uint sentUp = SendInput(1, upInput, inputSize);
    if (sentUp == 0) {
      int err = Marshal.GetLastWin32Error();
      res.Ok = false;
      res.UipiBlocked = true;
      res.Win32Error = err;
      res.Message = "SendInput (clic izquierdo arriba) bloqueado por Windows UIPI/Win32 (código " + err + "). Ejecuta Visual Corp Control como Administrador.";
      return res;
    }

    if (restoreCursor && hasPrev) {
      Thread.Sleep(40);
      SetCursorPos(prevPt.X, prevPt.Y);
    }

    res.Ok = true;
    res.UipiBlocked = false;
    res.Win32Error = 0;
    res.Message = "Clic ejecutado en '" + target.Title + "' (" + targetX + ", " + targetY + ").";
    return res;
  }

  private static ushort ResolveVirtualKey(string token) {
    if (string.IsNullOrWhiteSpace(token)) {
      return 0;
    }
    string k = token.Trim().ToUpperInvariant();
    if (k.Length == 1) {
      char c = k[0];
      if ((c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9')) {
        return (ushort)c;
      }
      if (c == '+') return 0xBB;
      if (c == '-') return 0xBD;
      if (c == '.') return 0xBE;
      if (c == ',') return 0xBC;
    }
    if (k.StartsWith("F") && k.Length <= 3) {
      int fNum;
      if (int.TryParse(k.Substring(1), out fNum) && fNum >= 1 && fNum <= 24) {
        return (ushort)(0x70 + (fNum - 1));
      }
    }
    switch (k) {
      case "CTRL":
      case "CONTROL": return 0x11;
      case "SHIFT": return 0x10;
      case "ALT": return 0x12;
      case "WIN":
      case "LWIN": return 0x5B;
      case "SPACE":
      case "ESPACIO": return 0x20;
      case "ENTER":
      case "RETURN": return 0x0D;
      case "ESC":
      case "ESCAPE": return 0x1B;
      case "TAB": return 0x09;
      case "BACKSPACE":
      case "BACK": return 0x08;
      case "DEL":
      case "DELETE":
      case "SUPR": return 0x2E;
      case "INS":
      case "INSERT": return 0x2D;
      case "HOME":
      case "INICIO": return 0x24;
      case "END":
      case "FIN": return 0x23;
      case "PGUP":
      case "PAGEUP": return 0x21;
      case "PGDN":
      case "PAGEDOWN": return 0x22;
      case "LEFT": return 0x25;
      case "UP": return 0x26;
      case "RIGHT": return 0x27;
      case "DOWN": return 0x28;
      case "PAUSE": return 0x13;
      default: return 0;
    }
  }

  public static bool SendHotkey(WindowRecord target, string hotkey, out string errorMessage, out bool uipiBlocked) {
    errorMessage = string.Empty;
    uipiBlocked = false;
    if (string.IsNullOrWhiteSpace(hotkey)) {
      errorMessage = "Atajo de teclado vacío.";
      return false;
    }

    string[] parts = hotkey.Split(new char[] { '+' }, StringSplitOptions.RemoveEmptyEntries);
    List<ushort> modifiers = new List<ushort>();
    ushort mainKey = 0;

    for (int i = 0; i < parts.Length; i++) {
      string p = parts[i].Trim();
      ushort vk = ResolveVirtualKey(p);
      if (vk == 0) {
        errorMessage = "Tecla no reconocida en atajo: '" + p + "'.";
        return false;
      }
      if (vk == 0x10 || vk == 0x11 || vk == 0x12 || vk == 0x5B) {
        if (!modifiers.Contains(vk)) {
          modifiers.Add(vk);
        }
      } else {
        mainKey = vk;
      }
    }

    if (mainKey == 0 && modifiers.Count == 0) {
      errorMessage = "Atajo de teclado inválido.";
      return false;
    }

    ForceForegroundWindow(target.Handle);

    int inputSize = Marshal.SizeOf(typeof(INPUT));
    List<INPUT> downSeq = new List<INPUT>();
    for (int i = 0; i < modifiers.Count; i++) {
      INPUT inp = new INPUT();
      inp.type = INPUT_KEYBOARD;
      inp.U.ki.wVk = modifiers[i];
      inp.U.ki.dwFlags = 0;
      downSeq.Add(inp);
    }
    if (mainKey != 0) {
      INPUT inp = new INPUT();
      inp.type = INPUT_KEYBOARD;
      inp.U.ki.wVk = mainKey;
      inp.U.ki.dwFlags = 0;
      downSeq.Add(inp);
    }

    uint sentDown = SendInput((uint)downSeq.Count, downSeq.ToArray(), inputSize);
    if (sentDown == 0) {
      int err = Marshal.GetLastWin32Error();
      uipiBlocked = true;
      errorMessage = "SendInput (atajo de teclado) bloqueado por Windows UIPI/Win32 (código " + err + "). Ejecuta Visual Corp Control como Administrador.";
      return false;
    }

    Thread.Sleep(40);

    List<INPUT> upSeq = new List<INPUT>();
    if (mainKey != 0) {
      INPUT inp = new INPUT();
      inp.type = INPUT_KEYBOARD;
      inp.U.ki.wVk = mainKey;
      inp.U.ki.dwFlags = KEYEVENTF_KEYUP;
      upSeq.Add(inp);
    }
    for (int i = modifiers.Count - 1; i >= 0; i--) {
      INPUT inp = new INPUT();
      inp.type = INPUT_KEYBOARD;
      inp.U.ki.wVk = modifiers[i];
      inp.U.ki.dwFlags = KEYEVENTF_KEYUP;
      upSeq.Add(inp);
    }

    uint sentUp = SendInput((uint)upSeq.Count, upSeq.ToArray(), inputSize);
    if (sentUp == 0) {
      int err = Marshal.GetLastWin32Error();
      uipiBlocked = true;
      errorMessage = "SendInput (soltar atajo) bloqueado por Windows UIPI/Win32 (código " + err + ").";
      return false;
    }

    return true;
  }

  public static List<ChildControlRecord> InspectChildControls(WindowRecord target, int maxControls) {
    InitDpiAwareness();
    PopulateClientRect(target.Handle, target);
    List<ChildControlRecord> list = new List<ChildControlRecord>();
    int limit = maxControls > 0 ? maxControls : 120;

    EnumChildWindows(target.Handle, delegate(IntPtr hChild, IntPtr lParam) {
      if (list.Count >= limit) {
        return false;
      }

      RECT r;
      if (!GetWindowRect(hChild, out r)) {
        return true;
      }

      string cls = ReadClassNameSafe(hChild);
      string txt = ReadWindowTextSafe(hChild, 200).Trim();
      int ctrlId = GetDlgCtrlID(hChild);
      bool vis = IsWindowVisible(hChild);

      list.Add(new ChildControlRecord {
        Hwnd = hChild.ToInt64(),
        ClassName = cls,
        ControlId = ctrlId,
        Text = txt,
        RelX = r.Left - target.ClientLeft,
        RelY = r.Top - target.ClientTop,
        Width = Math.Max(0, r.Right - r.Left),
        Height = Math.Max(0, r.Bottom - r.Top),
        Visible = vis
      });

      return true;
    }, IntPtr.Zero);

    return list;
  }

  public static List<PopupWindowRecord> FindPopupCandidates(int targetPid, long targetMainHwnd, int excludePid) {
    InitDpiAwareness();
    bool bridgeElevated = IsCurrentProcessElevated();
    List<PopupWindowRecord> results = new List<PopupWindowRecord>();

    EnumWindows(delegate(IntPtr hWnd, IntPtr lParam) {
      if (!IsWindowVisible(hWnd) || IsIconic(hWnd)) {
        return true;
      }

      long hwndVal = hWnd.ToInt64();
      if (targetMainHwnd > 0 && hwndVal == targetMainHwnd) {
        return true;
      }

      string cls = ReadClassNameSafe(hWnd);
      if (ExcludedClasses.Contains(cls)) {
        return true;
      }

      uint pid = 0;
      GetWindowThreadProcessId(hWnd, out pid);
      string procName;
      string exePath;
      bool isElevated;
      ReadProcessInfo(pid, bridgeElevated, out procName, out exePath, out isElevated);

      string title = ReadWindowTextSafe(hWnd, 260).Trim();
      if (IsSelfBridgeWindow(title, procName, (int)pid, excludePid, false)) {
        return true;
      }

      bool isDialogClass = cls.Equals("#32770", StringComparison.OrdinalIgnoreCase);
      bool isTargetChild = (targetPid > 0 && (int)pid == targetPid);
      string normProc = NormalizeProcName(procName);
      bool isDistractor = DistractorProcesses.Contains(normProc) && !isTargetChild;

      if (isDistractor && !isDialogClass) {
        return true;
      }

      if (!isDialogClass && !isTargetChild && string.IsNullOrEmpty(title)) {
        return true;
      }

      RECT wRect;
      if (!GetWindowRect(hWnd, out wRect)) {
        return true;
      }
      int w = wRect.Right - wRect.Left;
      int h = wRect.Bottom - wRect.Top;
      if (w < 60 || h < 40) {
        return true;
      }

      StringBuilder bodySb = new StringBuilder();
      if (isDialogClass || isTargetChild) {
        int childCount = 0;
        EnumChildWindows(hWnd, delegate(IntPtr hChild, IntPtr lp) {
          if (childCount >= 24) {
            return false;
          }
          if (!IsWindowVisible(hChild)) {
            return true;
          }
          string cTxt = ReadWindowTextSafe(hChild, 160).Trim();
          if (!string.IsNullOrEmpty(cTxt)) {
            string cCls = ReadClassNameSafe(hChild);
            if (!cCls.Equals("Button", StringComparison.OrdinalIgnoreCase) || cTxt.Length > 18) {
              if (bodySb.Length > 0) {
                bodySb.Append(" · ");
              }
              bodySb.Append(cTxt);
              childCount++;
            }
          }
          return true;
        }, IntPtr.Zero);
      }

      string body = bodySb.ToString();
      if (body.Length > 360) {
        body = body.Substring(0, 360);
      }

      results.Add(new PopupWindowRecord {
        Hwnd = hwndVal,
        Handle = hWnd,
        Title = title,
        ClassName = cls,
        ProcessName = procName,
        Pid = (int)pid,
        BodyText = body,
        IsTargetChild = isTargetChild,
        IsDialogClass = isDialogClass
      });

      return true;
    }, IntPtr.Zero);

    return results;
  }
}
"@
}

[Win32PrinterEngine]::InitDpiAwareness()
$script:BridgeElevated = [Win32PrinterEngine]::IsCurrentProcessElevated()

function Get-PropValue {
  param($Obj, [string]$Name, $Default = $null)
  if ($null -eq $Obj) { return $Default }
  if ($Obj -is [hashtable]) {
    if ($Obj.ContainsKey($Name) -and $null -ne $Obj[$Name]) { return $Obj[$Name] }
    return $Default
  }
  $prop = $Obj.PSObject.Properties[$Name]
  if ($null -ne $prop -and $null -ne $prop.Value) { return $prop.Value }
  return $Default
}

function Convert-WindowToHashtable {
  param($Win)
  if ($null -eq $Win) { return $null }
  $appElevated = [bool]$Win.IsElevated
  $uipiBlocked = ($appElevated -and (-not $script:BridgeElevated))
  return @{
    hwnd = [string]$Win.Hwnd
    title = [string]$Win.Title
    processName = [string]$Win.ProcessName
    pid = [int]$Win.Pid
    className = [string]$Win.ClassName
    exePath = [string]$Win.ExePath
    isElevated = $appElevated
    bridgeElevated = [bool]$script:BridgeElevated
    uipiBlocked = [bool]$uipiBlocked
    left = [int]$Win.Left
    top = [int]$Win.Top
    width = [int]$Win.Width
    height = [int]$Win.Height
    clientLeft = [int]$Win.ClientLeft
    clientTop = [int]$Win.ClientTop
    clientWidth = [int]$Win.ClientWidth
    clientHeight = [int]$Win.ClientHeight
    minimized = [bool]$Win.Minimized
  }
}

function Find-ExpectedWindowRecord {
  param(
    [string]$ExpectedProcessName,
    [string]$ExpectedWindowMatch,
    [int]$ExcludePid = 0
  )

  $procExpected = [string]$ExpectedProcessName
  if ($procExpected.EndsWith(".exe", [StringComparison]::OrdinalIgnoreCase)) {
    $procExpected = $procExpected.Substring(0, $procExpected.Length - 4)
  }
  $titleExpected = [string]$ExpectedWindowMatch
  if ([string]::IsNullOrWhiteSpace($procExpected) -or [string]::IsNullOrWhiteSpace($titleExpected)) {
    return $null
  }

  $windows = [Win32PrinterEngine]::ListVisibleWindows($ExcludePid)
  foreach ($candidate in $windows) {
    if (-not [string]::Equals([string]$candidate.ProcessName, $procExpected, [StringComparison]::OrdinalIgnoreCase)) {
      continue
    }
    $candidateTitle = [string]$candidate.Title
    if ($candidateTitle.IndexOf($titleExpected, [StringComparison]::OrdinalIgnoreCase) -lt 0) {
      continue
    }
    return $candidate
  }
  return $null
}

function Compile-SafeRegex {
  param([string]$Pattern, [string]$FallbackPattern, [string]$Label, [System.Collections.Generic.List[string]]$Warnings)
  $opts = [System.Text.RegularExpressions.RegexOptions]::IgnoreCase
  $timeout = [TimeSpan]::FromMilliseconds(150)
  if (-not [string]::IsNullOrWhiteSpace($Pattern)) {
    try {
      return [regex]::new($Pattern.Trim(), $opts, $timeout)
    } catch {
      if ($null -ne $Warnings) {
        $Warnings.Add("Regex '$Label' inválido, usando patrón por defecto: $($_.Exception.Message)")
      }
    }
  }
  if (-not [string]::IsNullOrWhiteSpace($FallbackPattern)) {
    return [regex]::new($FallbackPattern, $opts, $timeout)
  }
  return $null
}

function Extract-TelemetryMetrics {
  param($Win, $TelemetryRules = $null)
  $controls = [Win32PrinterEngine]::InspectChildControls($Win, 140)
  $regexWarnings = New-Object System.Collections.Generic.List[string]

  $customInkPattern = [string](Get-PropValue $TelemetryRules "inkRegex" "")
  $customMetersPattern = [string](Get-PropValue $TelemetryRules "metersRegex" "")
  $customProgressPattern = [string](Get-PropValue $TelemetryRules "progressRegex" "")

  $defaultGeneralPattern = '(\d+\s*%|\b\d+([.,]\d+)?\s*(ml|m²|m2|sqm|mm|cm|°c|c)\b|\b(ink|tinta|cyan|magenta|yellow|black|white|print|printing|pause|paused|ready|pass|job|rip|speed|temp|copi|metro|area)\b)'
  $defaultInkPattern = '(\b(ink|tinta|cyan|magenta|yellow|black|white|cian|amarillo|negro|blanco)\b|\b[CMYKW]\s*[:=]?\s*\d{1,3}\s*%|\b\d+([.,]\d+)?\s*ml\b)'
  $defaultMetersPattern = '(\b\d+([.,]\d+)?\s*(m²|m2|sqm|metros?|m\b)|\b(area|length|longitud|metros)\b)'
  $jobPattern = '([^\\/:*?"<>|\r\n]{2,90}\.(tif|tiff|pdf|prn|prt|jpg|jpeg|png|eps|ai|psd|plt))'

  $generalRx = Compile-SafeRegex $null $defaultGeneralPattern "general" $regexWarnings
  $inkRx = Compile-SafeRegex $customInkPattern $defaultInkPattern "inkRegex" $regexWarnings
  $metersRx = Compile-SafeRegex $customMetersPattern $defaultMetersPattern "metersRegex" $regexWarnings
  $progressRx = if (-not [string]::IsNullOrWhiteSpace($customProgressPattern)) {
    Compile-SafeRegex $customProgressPattern $null "progressRegex" $regexWarnings
  } else { $null }
  $jobRx = Compile-SafeRegex $null $jobPattern "job" $regexWarnings

  $metrics = New-Object System.Collections.Generic.List[string]
  $inkReadings = New-Object System.Collections.Generic.List[string]
  $metersReadings = New-Object System.Collections.Generic.List[string]
  $seen = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
  $seenInk = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
  $seenMeters = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)

  $progressPercent = $null
  $progressIsExplicit = $false
  $statusHint = "idle"
  $detectedStatusText = $null
  $activeJobTitle = $null
  $inkBreakdown = @{
    C = $null
    M = $null
    Y = $null
    K = $null
    W = $null
  }

  $allTexts = New-Object System.Collections.Generic.List[string]
  if (-not [string]::IsNullOrWhiteSpace($Win.Title)) {
    $allTexts.Add($Win.Title.Trim())
  }
  foreach ($ctrl in $controls) {
    if (-not [string]::IsNullOrWhiteSpace($ctrl.Text)) {
      $allTexts.Add($ctrl.Text.Trim())
    }
  }

  foreach ($rawT in $allTexts) {
    $t = if ($rawT.Length -gt 140) { $rawT.Substring(0, 140) } else { $rawT }

    if ($t -match '(?i)\b(printing|imprimiendo)\b') {
      $statusHint = "printing"
      if ($null -eq $detectedStatusText) { $detectedStatusText = $t }
    } elseif ($statusHint -eq "idle" -and $t -match '(?i)\b(paused|pausado|pause)\b') {
      $statusHint = "paused"
      if ($null -eq $detectedStatusText) { $detectedStatusText = $t }
    } elseif ($statusHint -eq "idle" -and $t -match '(?i)\b(ready|listo|standby)\b') {
      $statusHint = "ready"
      if ($null -eq $detectedStatusText) { $detectedStatusText = $t }
    }

    if ($null -eq $activeJobTitle -and $null -ne $jobRx) {
      try {
        $jm = $jobRx.Match($t)
        if ($jm.Success) { $activeJobTitle = $jm.Groups[1].Value.Trim() }
      } catch { }
    }

    # Ink breakdown detection (C, M, Y, K, W)
    if ($null -eq $inkBreakdown["C"] -and $t -match '(?i)(?:\bcyan\b|\bcian\b|\bC\b)\s*[:=\-]?\s*(\d{1,3})\s*%?') {
      $v = [int]$Matches[1]; if ($v -ge 0 -and $v -le 100) { $inkBreakdown["C"] = $v }
    }
    if ($null -eq $inkBreakdown["M"] -and $t -match '(?i)(?:\bmagenta\b|\bM\b)\s*[:=\-]?\s*(\d{1,3})\s*%?') {
      $v = [int]$Matches[1]; if ($v -ge 0 -and $v -le 100) { $inkBreakdown["M"] = $v }
    }
    if ($null -eq $inkBreakdown["Y"] -and $t -match '(?i)(?:\byellow\b|\bamarillo\b|\bY\b)\s*[:=\-]?\s*(\d{1,3})\s*%?') {
      $v = [int]$Matches[1]; if ($v -ge 0 -and $v -le 100) { $inkBreakdown["Y"] = $v }
    }
    if ($null -eq $inkBreakdown["K"] -and $t -match '(?i)(?:\bblack\b|\bnegro\b|\bK\b)\s*[:=\-]?\s*(\d{1,3})\s*%?') {
      $v = [int]$Matches[1]; if ($v -ge 0 -and $v -le 100) { $inkBreakdown["K"] = $v }
    }
    if ($null -eq $inkBreakdown["W"] -and $t -match '(?i)(?:\bwhite\b|\bblanco\b|\bW\b)\s*[:=\-]?\s*(\d{1,3})\s*%?') {
      $v = [int]$Matches[1]; if ($v -ge 0 -and $v -le 100) { $inkBreakdown["W"] = $v }
    }

    # Progress percent (custom progressRegex or explicit progress label takes precedence over generic %)
    if ($null -ne $progressRx) {
      if ($null -eq $progressPercent) {
        try {
          $pm = $progressRx.Match($t)
          if ($pm.Success) {
            $rawNum = if ($pm.Groups.Count -gt 1 -and -not [string]::IsNullOrWhiteSpace($pm.Groups[1].Value)) { $pm.Groups[1].Value } else { $pm.Value }
            $rawNum = ($rawNum -replace '[^0-9.,]', '') -replace ',', '.'
            $parsed = 0.0
            if ([double]::TryParse($rawNum, [System.Globalization.NumberStyles]::Float, [System.Globalization.CultureInfo]::InvariantCulture, [ref]$parsed)) {
              $rv = [Math]::Round($parsed, 1)
              if ($rv -ge 0 -and $rv -le 100) {
                $progressPercent = $rv
                $progressIsExplicit = $true
              }
            }
          }
        } catch { }
      }
    } elseif (-not $progressIsExplicit) {
      if ($t -match '(?i)(?:Print\s*Progress|Progreso|Progress|Imprimiendo|Printing|Completed|Completado)\s*[:=\-]?\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*%') {
        $rawNum = ($Matches[1] -replace ',', '.')
        $parsed = 0.0
        if ([double]::TryParse($rawNum, [System.Globalization.NumberStyles]::Float, [System.Globalization.CultureInfo]::InvariantCulture, [ref]$parsed)) {
          $rv = [Math]::Round($parsed, 1)
          if ($rv -ge 0 -and $rv -le 100) {
            $progressPercent = $rv
            $progressIsExplicit = $true
          }
        }
      } elseif ($null -eq $progressPercent -and $t -match '(\d{1,3}(?:[.,]\d{1,2})?)\s*%' -and -not ($t -match '(?i)\b(cyan|magenta|yellow|black|white|ink|tinta|zoom|scale|escala|cpu|ram|mem|memory|memoria|disk|disco|opacity|opacidad)\b')) {
        $rawNum = ($Matches[1] -replace ',', '.')
        $parsed = 0.0
        if ([double]::TryParse($rawNum, [System.Globalization.NumberStyles]::Float, [System.Globalization.CultureInfo]::InvariantCulture, [ref]$parsed)) {
          $rv = [Math]::Round($parsed, 1)
          if ($rv -ge 0 -and $rv -le 100) { $progressPercent = $rv }
        }
      }
    }

    if ($null -ne $inkRx) {
      try {
        if ($inkRx.IsMatch($t) -and $seenInk.Add($t) -and $inkReadings.Count -lt 10) {
          $inkReadings.Add($t)
        }
      } catch { }
    }

    if ($null -ne $metersRx) {
      try {
        if ($metersRx.IsMatch($t) -and $seenMeters.Add($t) -and $metersReadings.Count -lt 10) {
          $metersReadings.Add($t)
        }
      } catch { }
    }

    if ($null -ne $generalRx) {
      try {
        if ($generalRx.IsMatch($t) -and $seen.Add($t) -and $metrics.Count -lt 20) {
          $metrics.Add($t)
        }
      } catch { }
    }
  }

  if ($null -eq $activeJobTitle -and -not [string]::IsNullOrWhiteSpace($Win.Title)) {
    $activeJobTitle = [string]$Win.Title.Trim()
  }
  if ($null -eq $detectedStatusText) {
    $detectedStatusText = switch ($statusHint) {
      "printing" { "Imprimiendo" }
      "paused" { "Pausado" }
      "ready" { "Listo" }
      default { "En espera" }
    }
  }

  return @{
    ok = $true
    found = $true
    windowTitle = [string]$Win.Title
    processName = [string]$Win.ProcessName
    activeJobTitle = $activeJobTitle
    detectedStatusText = $detectedStatusText
    progressPercent = $progressPercent
    statusHint = $statusHint
    inkBreakdown = $inkBreakdown
    inkReadings = @($inkReadings.ToArray())
    metersReadings = @($metersReadings.ToArray())
    metrics = @($metrics.ToArray())
    visibleControlTexts = @($controls | Where-Object { $_.Visible -and -not [string]::IsNullOrWhiteSpace($_.Text) } | ForEach-Object { $_.Text.Trim() })
    regexWarnings = @($regexWarnings.ToArray())
    capturedAt = [DateTime]::UtcNow.ToString("o")
  }
}

function Capture-WindowScreenshot {
  param($Win, [int]$MaxWidth = 720, [int]$JpegQuality = 58, [switch]$WindowOnly)

  $srcBmp = $null
  $resizedBmp = $null
  $gSrc = $null
  $gRes = $null
  $ms = $null

  try {
    $sourceLabel = "screen"
    $capLeft = 0
    $capTop = 0
    $capWidth = [Win32PrinterEngine]::GetPrimaryScreenWidth()
    $capHeight = [Win32PrinterEngine]::GetPrimaryScreenHeight()
    $usedPrintWindow = $false

    if ($null -ne $Win -and (-not $Win.Minimized) -and $Win.Width -gt 40 -and $Win.Height -gt 40) {
      $capLeft = [int]$Win.Left
      $capTop = [int]$Win.Top
      $capWidth = [int]$Win.Width
      $capHeight = [int]$Win.Height
      $sourceLabel = "window"

      $srcBmp = New-Object System.Drawing.Bitmap($capWidth, $capHeight, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
      $gSrc = [System.Drawing.Graphics]::FromImage($srcBmp)
      $hdc = [IntPtr]::Zero
      $pwOk = $false
      try {
        $hdc = $gSrc.GetHdc()
        if ($hdc -ne [IntPtr]::Zero) {
          $pwOk = [Win32PrinterEngine]::PrintWindow($Win.Handle, $hdc, 2)
          if (-not $pwOk) {
            $pwOk = [Win32PrinterEngine]::PrintWindow($Win.Handle, $hdc, 0)
          }
        }
      } finally {
        if ($hdc -ne [IntPtr]::Zero) {
          $gSrc.ReleaseHdc($hdc)
        }
      }

      if ($pwOk) {
        # Verify bitmap is not completely black
        $nonBlack = $false
        $stepX = [Math]::Max(1, [int]($capWidth / 5))
        $stepY = [Math]::Max(1, [int]($capHeight / 5))
        for ($ix = 1; $ix -le 4 -and (-not $nonBlack); $ix++) {
          for ($iy = 1; $iy -le 4 -and (-not $nonBlack); $iy++) {
            $px = [Math]::Min($capWidth - 1, $ix * $stepX)
            $py = [Math]::Min($capHeight - 1, $iy * $stepY)
            $col = $srcBmp.GetPixel($px, $py)
            if ($col.R -gt 3 -or $col.G -gt 3 -or $col.B -gt 3) {
              $nonBlack = $true
            }
          }
        }
        $usedPrintWindow = $nonBlack
      }

      if (-not $usedPrintWindow) {
        if ($WindowOnly) {
          return @{ ok = $false; message = "Windows no pudo obtener una captura aislada de la ventana RIP." }
        }
        $gSrc.CopyFromScreen($capLeft, $capTop, 0, 0, (New-Object System.Drawing.Size($capWidth, $capHeight)), [System.Drawing.CopyPixelOperation]::SourceCopy)
        $sourceLabel = "window_screen"
      }
    } else {
      if ($WindowOnly) {
        return @{ ok = $false; code = "rip_unavailable"; message = "La ventana del RIP configurado no está abierta o está minimizada." }
      }
      $srcBmp = New-Object System.Drawing.Bitmap($capWidth, $capHeight, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
      $gSrc = [System.Drawing.Graphics]::FromImage($srcBmp)
      $gSrc.CopyFromScreen(0, 0, 0, 0, (New-Object System.Drawing.Size($capWidth, $capHeight)), [System.Drawing.CopyPixelOperation]::SourceCopy)
      $sourceLabel = "primary_screen"
    }

    $outW = $capWidth
    $outH = $capHeight
    $encodeBmp = $srcBmp
    if ($capWidth -gt $MaxWidth) {
      $outW = $MaxWidth
      $outH = [Math]::Max(1, [int][Math]::Round($capHeight * ($MaxWidth / [double]$capWidth)))
      $resizedBmp = New-Object System.Drawing.Bitmap($outW, $outH, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
      $gRes = [System.Drawing.Graphics]::FromImage($resizedBmp)
      $gRes.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $gRes.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
      $gRes.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
      $gRes.DrawImage($srcBmp, 0, 0, $outW, $outH)
      $encodeBmp = $resizedBmp
    }

    $jpegCodec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' } | Select-Object -First 1
    if ($null -eq $jpegCodec) {
      return @{ ok = $false; message = "Codificador JPEG no disponible en Windows." }
    }

    $bytes = $null
    foreach ($q in @($JpegQuality, 44, 32)) {
      $ep = $null
      $epParam = $null
      try {
        $ep = New-Object System.Drawing.Imaging.EncoderParameters(1)
        $epParam = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]$q)
        $ep.Param[0] = $epParam
        $ms = New-Object System.IO.MemoryStream
        $encodeBmp.Save($ms, $jpegCodec, $ep)
        $bytes = $ms.ToArray()
      } finally {
        if ($null -ne $ms) { $ms.Dispose(); $ms = $null }
        if ($null -ne $epParam) { $epParam.Dispose(); $epParam = $null }
        if ($null -ne $ep) { $ep.Dispose(); $ep = $null }
      }
      if ($null -ne $bytes -and $bytes.Length -le 88000) {
        break
      }
    }

    $b64 = [Convert]::ToBase64String($bytes)
    return @{
      ok = $true
      screenshotDataUrl = "data:image/jpeg;base64,$b64"
      width = [int]$outW
      height = [int]$outH
      bytes = [int]$bytes.Length
      source = $sourceLabel
      capturedAt = [DateTime]::UtcNow.ToString("o")
    }
  } catch {
    return @{
      ok = $false
      message = "No se pudo capturar la pantalla: $($_.Exception.Message)"
    }
  } finally {
    if ($null -ne $ms) { $ms.Dispose() }
    if ($null -ne $gRes) { $gRes.Dispose() }
    if ($null -ne $resizedBmp) { $resizedBmp.Dispose() }
    if ($null -ne $gSrc) { $gSrc.Dispose() }
    if ($null -ne $srcBmp) { $srcBmp.Dispose() }
  }
}

function Invoke-CheckPopups {
  param($Win, $KeywordsRaw, [int]$ExcludePid)

  $defaultKeywords = @("error", "jam", "atasco", "ink low", "falta tinta", "communication", "head temp", "warning", "failed", "timeout", "offline", "paper out", "sin papel", "cabezal")
  $keywords = @()
  if ($KeywordsRaw -is [string] -and -not [string]::IsNullOrWhiteSpace($KeywordsRaw)) {
    $keywords = @($KeywordsRaw -split '[,;\r\n]+' | ForEach-Object { $_.Trim() } | Where-Object { $_.Length -gt 0 })
  } elseif ($KeywordsRaw -is [System.Collections.IEnumerable]) {
    foreach ($k in $KeywordsRaw) {
      $ks = [string]$k
      if (-not [string]::IsNullOrWhiteSpace($ks)) { $keywords += $ks.Trim() }
    }
  }
  if ($keywords.Count -eq 0) {
    $keywords = $defaultKeywords
  }

  $targetPid = if ($null -ne $Win) { [int]$Win.Pid } else { 0 }
  $targetHwnd = if ($null -ne $Win) { [long]$Win.Hwnd } else { 0 }

  $candidates = [Win32PrinterEngine]::FindPopupCandidates($targetPid, $targetHwnd, $ExcludePid)
  $criticalRegex = '(?i)(error|jam|atasco|communication|head temp|failed|timeout|cabezal|critical|fatal|disconnect)'
  $alerts = New-Object System.Collections.Generic.List[hashtable]

  foreach ($cand in $candidates) {
    $combined = "$($cand.Title) $($cand.BodyText)".Trim()
    $matchedKeyword = $null
    foreach ($kw in $keywords) {
      if ($combined.IndexOf($kw, [System.StringComparison]::OrdinalIgnoreCase) -ge 0) {
        $matchedKeyword = $kw
        break
      }
    }

    $isTargetDialog = ($cand.IsTargetChild -and $cand.IsDialogClass)
    if ($null -eq $matchedKeyword -and (-not $isTargetDialog)) {
      continue
    }

    $severity = if ($combined -match $criticalRegex) { "critical" } else { "warning" }
    $titleSafe = if (-not [string]::IsNullOrWhiteSpace($cand.Title)) { [string]$cand.Title } else { "Aviso del programa ($($cand.ProcessName))" }
    $msgSafe = if (-not [string]::IsNullOrWhiteSpace($cand.BodyText)) { [string]$cand.BodyText } else { $titleSafe }
    $alertId = "popup-$($cand.Pid)-$($cand.Hwnd)"

    $alerts.Add(@{
      id = $alertId
      severity = $severity
      title = $titleSafe
      message = $msgSafe
      pid = [int]$cand.Pid
      processName = [string]$cand.ProcessName
      matchedKeyword = $matchedKeyword
      detectedAt = [DateTime]::UtcNow.ToString("o")
    })
  }

  $fgRec = [Win32PrinterEngine]::GetForegroundWindowRecord($ExcludePid)
  $fgObj = if ($null -ne $fgRec) {
    @{
      title = [string]$fgRec.Title
      processName = [string]$fgRec.ProcessName
      className = [string]$fgRec.ClassName
      pid = [int]$fgRec.Pid
    }
  } else {
    $null
  }

  return @{
    ok = $true
    count = $alerts.Count
    alerts = @($alerts.ToArray())
    foregroundWindow = $fgObj
  }
}

function Invoke-EngineAction {
  param($Req)

  $rawMode = [string](Get-PropValue $Req "mode" "status")
  $normalizedMode = if ([string]::IsNullOrWhiteSpace($rawMode)) { "status" } else { $rawMode.Trim().ToLowerInvariant() }
  $matchText = [string](Get-PropValue $Req "windowMatch" "")
  $procName = [string](Get-PropValue $Req "processName" "")
  $clsName = [string](Get-PropValue $Req "className" "")
  $exPid = [int](Get-PropValue $Req "excludePid" 0)

  if ([string]::IsNullOrWhiteSpace($matchText) -and [string]::IsNullOrWhiteSpace($procName) -and [string]::IsNullOrWhiteSpace($clsName)) {
    $matchText = "LETOP"
  }

  switch ($normalizedMode) {
    "list_windows" {
      $list = [Win32PrinterEngine]::ListVisibleWindows($exPid)
      $items = @()
      foreach ($w in $list) {
        $items += (Convert-WindowToHashtable $w)
      }
      return @{
        ok = $true
        bridgeElevated = [bool]$script:BridgeElevated
        count = $items.Count
        windows = $items
      }
    }

    "launch_app" {
      $launchExe = [string](Get-PropValue $Req "exePath" "")
      $expectedProc = [string](Get-PropValue $Req "expectedProcessName" "")
      $expectedTitle = [string](Get-PropValue $Req "expectedWindowMatch" "")
      $waitMs = [int](Get-PropValue $Req "waitMs" 15000)
      if ($waitMs -lt 1000) { $waitMs = 1000 }
      if ($waitMs -gt 60000) { $waitMs = 60000 }

      if ([string]::IsNullOrWhiteSpace($launchExe) -or -not [System.IO.Path]::IsPathRooted($launchExe) -or
          $launchExe -match '[\r\n"%]' -or [System.IO.Path]::GetExtension($launchExe) -ine ".exe") {
        return @{
          ok = $false
          message = "La ruta de inicio debe ser absoluta a un archivo .exe y no puede contener argumentos."
        }
      }
      if ([string]::IsNullOrWhiteSpace($expectedProc) -or [string]::IsNullOrWhiteSpace($expectedTitle)) {
        return @{
          ok = $false
          message = "Falta el nombre del proceso o el texto de ventana esperado para verificar el inicio."
        }
      }
      if (-not (Test-Path -LiteralPath $launchExe -PathType Leaf)) {
        return @{
          ok = $false
          message = "No existe el ejecutable configurado para este perfil."
        }
      }

      $expectedWindow = Find-ExpectedWindowRecord $expectedProc $expectedTitle $exPid
      if ($null -ne $expectedWindow) {
        return @{
          ok = $true
          found = $true
          alreadyRunning = $true
          pid = [int]$expectedWindow.Pid
          title = [string]$expectedWindow.Title
          processName = [string]$expectedWindow.ProcessName
          exePath = [string]$expectedWindow.ExePath
          expectedProcessName = $expectedProc
          expectedWindowMatch = $expectedTitle
          message = "La ventana esperada ya está abierta: '$($expectedWindow.Title)'."
        }
      }

      try {
        $workingDir = Split-Path -Parent $launchExe
        $started = if ([string]::IsNullOrWhiteSpace($workingDir)) {
          Start-Process -FilePath $launchExe -PassThru
        } else {
          Start-Process -FilePath $launchExe -WorkingDirectory $workingDir -PassThru
        }
      } catch {
        return @{
          ok = $false
          found = $false
          launchStarted = $false
          expectedProcessName = $expectedProc
          expectedWindowMatch = $expectedTitle
          message = "Windows no pudo iniciar el ejecutable configurado: $($_.Exception.Message)"
        }
      }

      $deadline = [DateTime]::UtcNow.AddMilliseconds($waitMs)
      while ([DateTime]::UtcNow -lt $deadline) {
        Start-Sleep -Milliseconds 350
        $expectedWindow = Find-ExpectedWindowRecord $expectedProc $expectedTitle $exPid
        if ($null -ne $expectedWindow) {
          return @{
            ok = $true
            found = $true
            alreadyRunning = $false
            launchStarted = $true
            pid = [int]$expectedWindow.Pid
            title = [string]$expectedWindow.Title
            processName = [string]$expectedWindow.ProcessName
            exePath = [string]$expectedWindow.ExePath
            expectedProcessName = $expectedProc
            expectedWindowMatch = $expectedTitle
            message = "Programa iniciado y ventana esperada verificada: '$($expectedWindow.Title)'."
          }
        }
      }

      return @{
        ok = $false
        found = $false
        launchStarted = $true
        launchedPid = if ($null -ne $started) { [int]$started.Id } else { 0 }
        expectedProcessName = $expectedProc
        expectedWindowMatch = $expectedTitle
        waitMs = $waitMs
        message = "El proceso se inició, pero no apareció una ventana que coincida con '$expectedProc' y '$expectedTitle' dentro del tiempo de espera. No se enviaron clics."
      }
    }

    { $_ -in @("status", "status_rip") } {
      $win = [Win32PrinterEngine]::FindTargetWindow($procName, $clsName, $matchText, $true, $exPid, ($normalizedMode -eq "status_rip"))
      if ($null -eq $win) {
        return @{
          ok = $true
          found = $false
          minimized = $false
          title = $null
          processName = $null
          className = $null
          exePath = $null
          pid = 0
          isElevated = $false
          bridgeElevated = [bool]$script:BridgeElevated
          uipiBlocked = $false
          left = 0
          top = 0
          width = 0
          height = 0
          clientWidth = 0
          clientHeight = 0
        }
      }
      $h = Convert-WindowToHashtable $win
      $h["ok"] = $true
      $h["found"] = $true
      return $h
    }

    "focus" {
      $win = [Win32PrinterEngine]::FindTargetWindow($procName, $clsName, $matchText, $true, $exPid)
      if ($null -eq $win) {
        return @{
          ok = $false
          found = $false
          message = "No se encontró la ventana objetivo para enfocar."
        }
      }
      $fg = [Win32PrinterEngine]::ForceForegroundWindow($win.Handle)
      return @{
        ok = $true
        found = $true
        foregroundVerified = [bool]$fg
        title = [string]$win.Title
        processName = [string]$win.ProcessName
        message = "Ventana '$($win.Title)' traída al frente."
      }
    }

    "capture" {
      $win = [Win32PrinterEngine]::FindTargetWindow($procName, $clsName, $matchText, $false, $exPid)
      if ($null -eq $win) {
        $minWin = [Win32PrinterEngine]::FindTargetWindow($procName, $clsName, $matchText, $true, $exPid)
        if ($null -ne $minWin -and $minWin.Minimized) {
          return @{
            ok = $false
            message = "La ventana '$($minWin.Title)' está minimizada. Restáurala antes de calibrar."
          }
        }
        return @{
          ok = $false
          message = "No se encontró la ventana objetivo. Abre el programa de impresión y asegúrate de que esté visible."
        }
      }

      $cap = [Win32PrinterEngine]::CaptureCursorOnWindow($win)
      if (-not $cap.Ok) {
        return @{
          ok = $false
          message = "No se pudo leer la posición actual del cursor en Windows."
        }
      }

      $appElevated = [bool]$win.IsElevated
      $uipiBlocked = ($appElevated -and (-not $script:BridgeElevated))

      return @{
        ok = $true
        relX = $cap.RelX
        relY = $cap.RelY
        offsetX = $cap.OffsetX
        offsetY = $cap.OffsetY
        clientWidth = $cap.ClientWidth
        clientHeight = $cap.ClientHeight
        width = $cap.ClientWidth
        height = $cap.ClientHeight
        anchor = "offset"
        title = [string]$win.Title
        processName = [string]$win.ProcessName
        className = [string]$win.ClassName
        exePath = [string]$win.ExePath
        isElevated = $appElevated
        bridgeElevated = [bool]$script:BridgeElevated
        uipiBlocked = [bool]$uipiBlocked
        insideWindow = [bool]$cap.InsideWindow
        cursorOnTarget = [bool]$cap.CursorOnTarget
        underRootTitle = [string]$cap.UnderRootTitle
        childClassName = [string]$cap.ChildClassName
        childText = [string]$cap.ChildText
        childControlId = [int]$cap.ChildControlId
      }
    }

    "click" {
      $rX = [double](Get-PropValue $Req "relX" 0)
      $rY = [double](Get-PropValue $Req "relY" 0)
      $oX = [int](Get-PropValue $Req "offsetX" -1)
      $oY = [int](Get-PropValue $Req "offsetY" -1)
      $anc = [string](Get-PropValue $Req "anchor" "offset")
      $restCur = [bool](Get-PropValue $Req "restoreCursor" $true)

      if ([double]::IsNaN($rX) -or [double]::IsInfinity($rX) -or [double]::IsNaN($rY) -or [double]::IsInfinity($rY)) {
        return @{
          ok = $false
          message = "Las coordenadas recibidas no son válidas."
        }
      }

      $win = [Win32PrinterEngine]::FindTargetWindow($procName, $clsName, $matchText, $true, $exPid)

      if ($null -eq $win) {
        return @{
          ok = $false
          found = $false
          message = "No se encontró el programa de impresión objetivo. Ábrelo o selecciona su ventana en Visual Corp Control."
        }
      }

      $appElevated = [bool]$win.IsElevated
      if ($appElevated -and (-not $script:BridgeElevated)) {
        return @{
          ok = $false
          found = $true
          uipiBlocked = $true
          appElevated = $true
          bridgeElevated = $false
          title = [string]$win.Title
          message = "Bloqueado por Windows (UIPI): '$($win.Title)' corre como Administrador. Reinicia Visual Corp Control como Administrador."
        }
      }

      $clickRes = [Win32PrinterEngine]::ExecuteClick($win, $anc, $oX, $oY, $rX, $rY, $restCur)
      return @{
        ok = [bool]$clickRes.Ok
        found = $true
        uipiBlocked = [bool]$clickRes.UipiBlocked
        win32Error = [int]$clickRes.Win32Error
        title = [string]$win.Title
        processName = [string]$win.ProcessName
        targetX = [int]$clickRes.TargetX
        targetY = [int]$clickRes.TargetY
        foregroundVerified = [bool]$clickRes.ForegroundVerified
        anchorUsed = if ($anc -eq "offset" -and $oX -ge 0 -and $oY -ge 0) { "offset" } else { "relative" }
        message = [string]$clickRes.Message
      }
    }

    "hotkey" {
      $hk = [string](Get-PropValue $Req "hotkey" "")
      $win = [Win32PrinterEngine]::FindTargetWindow($procName, $clsName, $matchText, $true, $exPid)
      if ($null -eq $win) {
        return @{
          ok = $false
          found = $false
          message = "No se encontró la ventana objetivo para enviar el atajo '$hk'."
        }
      }

      $appElevated = [bool]$win.IsElevated
      if ($appElevated -and (-not $script:BridgeElevated)) {
        return @{
          ok = $false
          found = $true
          uipiBlocked = $true
          appElevated = $true
          bridgeElevated = $false
          title = [string]$win.Title
          message = "Bloqueado por Windows (UIPI): '$($win.Title)' corre como Administrador. Reinicia Visual Corp Control como Administrador."
        }
      }

      $errMsg = ""
      $hkUipi = $false
      $sent = [Win32PrinterEngine]::SendHotkey($win, $hk, [ref]$errMsg, [ref]$hkUipi)
      if (-not $sent) {
        return @{
          ok = $false
          found = $true
          uipiBlocked = [bool]$hkUipi
          title = [string]$win.Title
          message = if ($errMsg) { $errMsg } else { "No se pudo enviar el atajo '$hk'." }
        }
      }

      return @{
        ok = $true
        found = $true
        uipiBlocked = $false
        title = [string]$win.Title
        processName = [string]$win.ProcessName
        hotkey = $hk
        message = "Atajo '$hk' enviado a '$($win.Title)'."
      }
    }

    { $_ -in @("inspect_app", "inspect_rip") } {
      $win = [Win32PrinterEngine]::FindTargetWindow($procName, $clsName, $matchText, $true, $exPid, ($normalizedMode -eq "inspect_rip"))
      if ($null -eq $win) {
        return @{
          ok = $false
          found = $false
          bridgeElevated = [bool]$script:BridgeElevated
          message = "No se encontró la ventana objetivo para inspeccionar."
        }
      }

      $controls = [Win32PrinterEngine]::InspectChildControls($win, 120)
      $ctrlItems = @()
      foreach ($c in $controls) {
        $ctrlItems += @{
          hwnd = [string]$c.Hwnd
          className = [string]$c.ClassName
          controlId = [int]$c.ControlId
          text = [string]$c.Text
          relX = [int]$c.RelX
          relY = [int]$c.RelY
          width = [int]$c.Width
          height = [int]$c.Height
          visible = [bool]$c.Visible
        }
      }

      return @{
        ok = $true
        found = $true
        capturedAt = [DateTime]::UtcNow.ToString("o")
        bridgeElevated = [bool]$script:BridgeElevated
        window = (Convert-WindowToHashtable $win)
        controlsCount = $ctrlItems.Count
        controls = $ctrlItems
      }
    }

    "telemetry" {
      $win = [Win32PrinterEngine]::FindTargetWindow($procName, $clsName, $matchText, $true, $exPid)
      $teleRules = Get-PropValue $Req "telemetryRules" $null
      if ($null -eq $teleRules) {
        $teleRules = @{
          inkRegex = [string](Get-PropValue $Req "inkRegex" "")
          metersRegex = [string](Get-PropValue $Req "metersRegex" "")
          progressRegex = [string](Get-PropValue $Req "progressRegex" "")
        }
      }
      if ($null -eq $win) {
        return @{
          ok = $true
          found = $false
          windowTitle = $null
          processName = $null
          activeJobTitle = $null
          detectedStatusText = "Sin señal"
          progressPercent = $null
          statusHint = "offline"
          inkBreakdown = @{ C = $null; M = $null; Y = $null; K = $null; W = $null }
          inkReadings = @()
          metersReadings = @()
          metrics = @()
          regexWarnings = @()
          capturedAt = [DateTime]::UtcNow.ToString("o")
        }
      }
      return (Extract-TelemetryMetrics $win $teleRules)
    }

    "diagnostics" {
      $vs = [Win32PrinterEngine]::GetVirtualScreenInfo()
      return @{
        ok = $true
        pid = $PID
        bridgeElevated = [bool]$script:BridgeElevated
        dpiAware = [bool]$vs.DpiAware
        virtualScreen = @{
          left = [int]$vs.Left
          top = [int]$vs.Top
          width = [int]$vs.Width
          height = [int]$vs.Height
        }
        primaryScreen = @{
          width = [int]$vs.PrimaryWidth
          height = [int]$vs.PrimaryHeight
        }
        multiMonitorNegativeOrigin = ([bool]($vs.Left -lt 0 -or $vs.Top -lt 0))
        timestamp = [DateTime]::UtcNow.ToString("o")
      }
    }

    "screenshot_window" {
      $win = [Win32PrinterEngine]::FindTargetWindow($procName, $clsName, $matchText, $false, $exPid, $true)
      return (Capture-WindowScreenshot -Win $win -WindowOnly)
    }

    "screenshot" {
      $win = [Win32PrinterEngine]::FindTargetWindow($procName, $clsName, $matchText, $true, $exPid)
      $maxW = [int](Get-PropValue $Req "maxWidth" 720)
      $qual = [int](Get-PropValue $Req "quality" 58)
      if ($maxW -lt 240 -or $maxW -gt 1280) { $maxW = 720 }
      if ($qual -lt 25 -or $qual -gt 90) { $qual = 58 }
      return (Capture-WindowScreenshot $win $maxW $qual)
    }

    "check_popups" {
      $win = [Win32PrinterEngine]::FindTargetWindow($procName, $clsName, $matchText, $true, $exPid)
      $kws = Get-PropValue $Req "keywords" $null
      return (Invoke-CheckPopups $win $kws $exPid)
    }

    default {
      return @{
        ok = $false
        message = "Modo Win32 no soportado: '$normalizedMode'."
      }
    }
  }
}

try {
  $entryMode = if ([string]::IsNullOrWhiteSpace($Mode)) { "status" } else { $Mode.Trim().ToLowerInvariant() }

  if ($entryMode -eq "worker") {
    Write-JsonResult @{
      ready = $true
      bridgeElevated = [bool]$script:BridgeElevated
      pid = $PID
    }

    while ($true) {
      $line = [Console]::In.ReadLine()
      if ($null -eq $line) {
        break
      }
      $trimmed = $line.Trim().TrimStart([char]0xFEFF)
      if ([string]::IsNullOrEmpty($trimmed)) {
        continue
      }

      $reqId = $null
      try {
        $reqObj = $trimmed | ConvertFrom-Json
        $reqId = Get-PropValue $reqObj "id" $null
        $reqMode = [string](Get-PropValue $reqObj "mode" "")
        if ($reqMode -eq "exit") {
          Write-JsonResult @{ id = $reqId; ok = $true; exiting = $true }
          break
        }
        $res = Invoke-EngineAction $reqObj
        if ($null -ne $reqId) {
          $res["id"] = $reqId
        }
        Write-JsonResult $res
      } catch {
        $errRes = @{
          ok = $false
          message = $_.Exception.Message
        }
        if ($null -ne $reqId) {
          $errRes["id"] = $reqId
        }
        Write-JsonResult $errRes
      }
    }
  } else {
    $directReq = @{
      mode = $entryMode
      windowMatch = $WindowMatch
      processName = $ProcessName
      className = $ClassName
      exePath = $ExePath
      relX = $RelX
      relY = $RelY
      offsetX = $OffsetX
      offsetY = $OffsetY
      anchor = $Anchor
      hotkey = $Hotkey
      waitMs = $WaitMs
      excludePid = $ExcludePid
      restoreCursor = $RestoreCursor
      telemetryRules = @{
        inkRegex = $InkRegex
        metersRegex = $MetersRegex
        progressRegex = $ProgressRegex
      }
    }
    $result = Invoke-EngineAction $directReq
    Write-JsonResult $result
  }
} catch {
  Write-JsonResult @{
    ok = $false
    message = $_.Exception.Message
  }
}
