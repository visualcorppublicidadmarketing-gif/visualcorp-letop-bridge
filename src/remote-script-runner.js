'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFile } = require('child_process');

const MAX_LOG_BYTES = 65536;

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

function runChildProcess(command, args, timeoutMs) {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let finished = false;
    let timedOut = false;

    const child = spawn(command, args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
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

async function executeRemoteScript({
  shell = 'powershell',
  scriptBody = '',
  runAsAdmin = true,
  timeoutSeconds = 120,
  isAlreadyElevated = false,
} = {}) {
  const cleanShell = String(shell || '').toLowerCase() === 'cmd' ? 'cmd' : 'powershell';
  const body = String(scriptBody || '');
  if (!body.trim()) {
    return {
      status: 'failed',
      exitCode: 1,
      stdout: '',
      stderr: 'El cuerpo del script está vacío.',
    };
  }

  const clampedSeconds = Math.max(5, Math.min(600, Number(timeoutSeconds) || 120));
  const timeoutMs = clampedSeconds * 1000;
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-remote-script-'));

  try {
    const ext = cleanShell === 'cmd' ? '.cmd' : '.ps1';
    const payloadPath = path.join(workDir, `payload${ext}`);

    if (cleanShell === 'powershell') {
      const psPrelude = '$ErrorActionPreference = "Continue";\r\n';
      fs.writeFileSync(payloadPath, `\uFEFF${psPrelude}${body}\r\n`, 'utf8');
    } else {
      fs.writeFileSync(payloadPath, `@echo off\r\nchcp 65001 >nul\r\n${body}\r\n`, 'utf8');
    }

    if (runAsAdmin && !isAlreadyElevated) {
      const stdoutPath = path.join(workDir, 'stdout.txt');
      const stderrPath = path.join(workDir, 'stderr.txt');
      const exitCodePath = path.join(workDir, 'exitcode.txt');
      const runnerPath = path.join(workDir, 'elevated-runner.ps1');

      const childExe = cleanShell === 'cmd' ? 'cmd.exe' : 'powershell.exe';
      const childArgsLiteral = cleanShell === 'cmd'
        ? `@('/d', '/c', '${escapePsSingleQuoted(payloadPath)}')`
        : `@('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', '${escapePsSingleQuoted(payloadPath)}')`;

      const runnerSource = [
        '$ErrorActionPreference = "Stop"',
        `$proc = Start-Process -FilePath '${escapePsSingleQuoted(childExe)}' -ArgumentList ${childArgsLiteral} -RedirectStandardOutput '${escapePsSingleQuoted(stdoutPath)}' -RedirectStandardError '${escapePsSingleQuoted(stderrPath)}' -WindowStyle Hidden -PassThru`,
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

    if (cleanShell === 'powershell') {
      return await runChildProcess(
        'powershell.exe',
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', payloadPath],
        timeoutMs
      );
    }

    return await runChildProcess('cmd.exe', ['/d', '/c', payloadPath], timeoutMs);
  } finally {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  }
}

module.exports = {
  executeRemoteScript,
  truncateLog,
};
