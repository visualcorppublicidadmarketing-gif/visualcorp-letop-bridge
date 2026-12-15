'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFile } = require('child_process');

const MAX_LOG_BYTES = 65536;
const SUPERADMIN_EMAIL = 'estebanico10@gmail.com';
const SUPPORTED_REMOTE_SHELLS = [
  'powershell',
  'powershell_user',
  'cmd',
  'cmd_user',
  'bat',
  'python',
  'node',
];
const SUPPORTED_EXECUTION_MODES = ['immediate', 'scheduled', 'user_prompt'];

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function isSuperadminEmail(email) {
  return normalizeEmail(email) === SUPERADMIN_EMAIL;
}

function normalizeRemoteShell(shell = 'powershell') {
  const clean = String(shell || '').trim().toLowerCase();
  if (SUPPORTED_REMOTE_SHELLS.includes(clean)) return clean;
  return 'powershell';
}

function normalizeExecutionMode(mode = 'immediate') {
  const clean = String(mode || '').trim().toLowerCase();
  if (SUPPORTED_EXECUTION_MODES.includes(clean)) return clean;
  return 'immediate';
}

function canSenderDispatchToTarget({
  senderEmail = '',
  targetOwnerEmail = '',
  targetDeviceId = '',
  superadminDeviceIds = null,
} = {}) {
  const targetIsSuperadmin = isSuperadminEmail(targetOwnerEmail)
    || (superadminDeviceIds instanceof Set && superadminDeviceIds.has(String(targetDeviceId || '').trim()));

  if (!targetIsSuperadmin) {
    return { allowed: true };
  }
  if (isSuperadminEmail(senderEmail)) {
    return { allowed: true };
  }
  return {
    allowed: false,
    message: `Equipo protegido: solo el superadministrador (${SUPERADMIN_EMAIL}) puede enviar scripts o paquetes a sus propios equipos.`,
  };
}

function validateRemoteScriptDispatch({
  shell = 'powershell',
  executionMode = 'immediate',
  scheduledFor = null,
  scriptBody = '',
} = {}) {
  const cleanShell = String(shell || '').trim().toLowerCase();
  if (!SUPPORTED_REMOTE_SHELLS.includes(cleanShell)) {
    return { ok: false, message: `Plataforma no soportada: "${shell}".` };
  }
  const cleanMode = String(executionMode || 'immediate').trim().toLowerCase();
  if (!SUPPORTED_EXECUTION_MODES.includes(cleanMode)) {
    return { ok: false, message: `Modo de ejecución no válido: "${executionMode}".` };
  }
  const body = String(scriptBody || '').trim();
  if (!body || body.length > 16000) {
    return { ok: false, message: 'El script no puede estar vacío ni superar 16,000 caracteres.' };
  }
  let scheduledIso = null;
  if (cleanMode === 'scheduled') {
    const rawDate = String(scheduledFor || '').trim();
    const parsedMs = Date.parse(rawDate);
    if (!rawDate || !Number.isFinite(parsedMs)) {
      return { ok: false, message: 'Selecciona una fecha y hora válida para la ejecución programada.' };
    }
    if (parsedMs < Date.now() - 60000) {
      return { ok: false, message: 'La fecha/hora programada debe ser igual o posterior a la hora actual.' };
    }
    scheduledIso = new Date(parsedMs).toISOString();
  }
  return {
    ok: true,
    shell: cleanShell,
    runAsAdmin: cleanShell !== 'powershell_user' && cleanShell !== 'cmd_user',
    executionMode: cleanMode,
    scheduledFor: scheduledIso,
    scriptBody: body,
  };
}

function truncateLog(raw) {
  const text = String(raw || '').replace(/\r\n/g, '\n');
  if (text.length <= MAX_LOG_BYTES) return text;
  return `${text.slice(0, MAX_LOG_BYTES - 60)}\n...[salida truncada a 64 KB]...`;
}

function escapePsSingleQuoted(value) {
  return String(value || '').replace(/'/g, "''");
}

function readOptionalFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) return '';
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return '';
  }
}

function runChildProcess(command, args, timeoutMs, extraEnv = null) {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let finished = false;
    let timedOut = false;

    const child = spawn(command, args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: extraEnv ? { ...process.env, ...extraEnv } : process.env,
    });

    const killTimer = setTimeout(() => {
      if (finished) return;
      timedOut = true;
      if (process.platform === 'win32' && child.pid) {
        execFile('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, () => {});
      }
      try {
        child.kill('SIGKILL');
      } catch {
        // Ignore kill error
      }
    }, timeoutMs);

    child.stdout?.on('data', (chunk) => {
      if (stdout.length < MAX_LOG_BYTES * 2) {
        stdout += chunk.toString('utf8');
      }
    });
    child.stderr?.on('data', (chunk) => {
      if (stderr.length < MAX_LOG_BYTES * 2) {
        stderr += chunk.toString('utf8');
      }
    });

    child.on('error', (error) => {
      if (finished) return;
      finished = true;
      clearTimeout(killTimer);
      resolve({
        status: 'failed',
        exitCode: -1,
        errorCode: error?.code || '',
        stdout: truncateLog(stdout),
        stderr: truncateLog(stderr ? `${stderr}\n${error.message}` : error.message),
      });
    });

    child.on('close', (code) => {
      if (finished) return;
      finished = true;
      clearTimeout(killTimer);
      const exitCode = typeof code === 'number' ? code : (timedOut ? 124 : 1);
      if (timedOut) {
        resolve({
          status: 'timeout',
          exitCode,
          stdout: truncateLog(stdout),
          stderr: truncateLog(stderr || `Tiempo límite de ${Math.round(timeoutMs / 1000)}s excedido.`),
        });
        return;
      }
      resolve({
        status: exitCode === 0 ? 'completed' : 'failed',
        exitCode,
        stdout: truncateLog(stdout),
        stderr: truncateLog(stderr),
      });
    });
  });
}

function getShellExecutionSpec(cleanShell, payloadPath) {
  if (cleanShell === 'powershell' || cleanShell === 'powershell_user') {
    return {
      ext: '.ps1',
      exe: 'powershell.exe',
      args: ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', payloadPath],
      psArgsLiteral: `@('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', '${escapePsSingleQuoted(payloadPath)}')`,
      extraEnv: null,
    };
  }
  if (cleanShell === 'cmd' || cleanShell === 'cmd_user' || cleanShell === 'bat') {
    return {
      ext: cleanShell === 'bat' ? '.bat' : '.cmd',
      exe: 'cmd.exe',
      args: ['/d', '/c', payloadPath],
      psArgsLiteral: `@('/d', '/c', '${escapePsSingleQuoted(payloadPath)}')`,
      extraEnv: null,
    };
  }
  if (cleanShell === 'python') {
    return {
      ext: '.py',
      exe: 'python',
      args: [payloadPath],
      psArgsLiteral: `@('${escapePsSingleQuoted(payloadPath)}')`,
      extraEnv: null,
    };
  }
  // cleanShell === 'node'
  return {
    ext: '.js',
    exe: process.execPath,
    args: [payloadPath],
    psArgsLiteral: `@('${escapePsSingleQuoted(payloadPath)}')`,
    extraEnv: { ELECTRON_RUN_AS_NODE: '1' },
  };
}

async function executeRemoteScript({
  shell = 'powershell',
  scriptBody = '',
  runAsAdmin = true,
  timeoutSeconds = 120,
  isAlreadyElevated = false,
} = {}) {
  const cleanShell = normalizeRemoteShell(shell);
  const body = String(scriptBody || '');
  if (!body.trim()) {
    return {
      status: 'failed',
      exitCode: 1,
      stdout: '',
      stderr: 'El cuerpo del script está vacío.',
    };
  }

  const effectiveAdmin = Boolean(runAsAdmin) && cleanShell !== 'powershell_user' && cleanShell !== 'cmd_user';
  const clampedSeconds = Math.max(5, Math.min(600, Number(timeoutSeconds) || 120));
  const timeoutMs = clampedSeconds * 1000;
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-remote-script-'));

  try {
    const preSpec = getShellExecutionSpec(cleanShell, '');
    const payloadPath = path.join(workDir, `payload${preSpec.ext}`);
    const spec = getShellExecutionSpec(cleanShell, payloadPath);

    if (cleanShell === 'powershell' || cleanShell === 'powershell_user') {
      const psPrelude = '$ErrorActionPreference = "Continue"; [Console]::OutputEncoding = [System.Text.Encoding]::UTF8; $OutputEncoding = [System.Text.Encoding]::UTF8;\r\n';
      fs.writeFileSync(payloadPath, `\uFEFF${psPrelude}${body}\r\n`, 'utf8');
    } else if (cleanShell === 'cmd' || cleanShell === 'cmd_user' || cleanShell === 'bat') {
      fs.writeFileSync(payloadPath, `@echo off\r\nchcp 65001 >nul\r\n${body}\r\n`, 'utf8');
    } else {
      fs.writeFileSync(payloadPath, `${body}\r\n`, 'utf8');
    }

    if (effectiveAdmin && !isAlreadyElevated && process.platform === 'win32') {
      const stdoutPath = path.join(workDir, 'stdout.txt');
      const stderrPath = path.join(workDir, 'stderr.txt');
      const exitCodePath = path.join(workDir, 'exitcode.txt');
      const runnerPath = path.join(workDir, 'elevated-runner.ps1');

      const envPrep = spec.extraEnv
        ? Object.entries(spec.extraEnv).map(([k, v]) => `$env:${k} = '${escapePsSingleQuoted(v)}'`).join('\r\n') + '\r\n'
        : '';

      const runnerSource = [
        '$ErrorActionPreference = "Stop"',
        `${envPrep}$proc = Start-Process -FilePath '${escapePsSingleQuoted(spec.exe)}' -ArgumentList ${spec.psArgsLiteral} -RedirectStandardOutput '${escapePsSingleQuoted(stdoutPath)}' -RedirectStandardError '${escapePsSingleQuoted(stderrPath)}' -WindowStyle Hidden -PassThru`,
        `$finished = $proc.WaitForExit(${timeoutMs})`,
        'if (-not $finished) {',
        '  try { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue } catch {}',
        `  Set-Content -Path '${escapePsSingleQuoted(exitCodePath)}' -Value '124' -Encoding UTF8`,
        '  exit 124',
        '}',
        `$code = if ($null -ne $proc.ExitCode) { [int]$proc.ExitCode } else { 0 }`,
        `Set-Content -Path '${escapePsSingleQuoted(exitCodePath)}' -Value $code -Encoding UTF8`,
        'exit $code',
      ].join('\r\n');

      fs.writeFileSync(runnerPath, `\uFEFF${runnerSource}\r\n`, 'utf8');

      const launcherSource = [
        '$ErrorActionPreference = "Stop"',
        `$p = Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File','${escapePsSingleQuoted(runnerPath)}') -Verb RunAs -WindowStyle Hidden -Wait -PassThru`,
        'if ($null -ne $p.ExitCode) { exit [int]$p.ExitCode } else { exit 0 }',
      ].join('\r\n');

      const launcherPath = path.join(workDir, 'uac-launcher.ps1');
      fs.writeFileSync(launcherPath, `\uFEFF${launcherSource}\r\n`, 'utf8');

      const launchRes = await runChildProcess(
        'powershell.exe',
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', launcherPath],
        timeoutMs + 15000
      );

      const capturedStdout = truncateLog(readOptionalFile(stdoutPath) || launchRes.stdout);
      const capturedStderr = truncateLog(readOptionalFile(stderrPath) || launchRes.stderr);
      const exitRaw = readOptionalFile(exitCodePath).trim();
      const parsedCode = /^-?\d+$/.test(exitRaw) ? Number.parseInt(exitRaw, 10) : launchRes.exitCode;
      const finalStatus = parsedCode === 124 || launchRes.status === 'timeout'
        ? 'timeout'
        : parsedCode === 0
          ? 'completed'
          : 'failed';

      return {
        status: finalStatus,
        exitCode: parsedCode,
        stdout: capturedStdout,
        stderr: capturedStderr,
      };
    }

    const res = await runChildProcess(spec.exe, spec.args, timeoutMs, spec.extraEnv);
    if (cleanShell === 'python' && res.status === 'failed' && res.errorCode === 'ENOENT') {
      return await runChildProcess('py', ['-3', payloadPath], timeoutMs);
    }
    return res;
  } finally {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  }
}

module.exports = {
  SUPERADMIN_EMAIL,
  SUPPORTED_REMOTE_SHELLS,
  SUPPORTED_EXECUTION_MODES,
  normalizeRemoteShell,
  normalizeExecutionMode,
  isSuperadminEmail,
  canSenderDispatchToTarget,
  validateRemoteScriptDispatch,
  executeRemoteScript,
  truncateLog,
};
