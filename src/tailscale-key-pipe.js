const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const path = require('node:path');

const SERVE_KEY = String.raw`
$ErrorActionPreference = 'Stop'
$pipe = $null
$bytes = $null
try {
  $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User
  $acl = New-Object IO.Pipes.PipeSecurity
  $acl.SetAccessRuleProtection($true, $false)
  $acl.SetOwner($sid)
  $acl.AddAccessRule([IO.Pipes.PipeAccessRule]::new($sid, 'FullControl', 'Allow'))
  $pipe = [IO.Pipes.NamedPipeServerStream]::new(
    $env:VC_TAILSCALE_KEY_PIPE, 'Out', 1, 'Byte', 'Asynchronous', 0, 512, $acl)
  $key = [Console]::In.ReadLine()
  if ([string]::IsNullOrEmpty($key)) { exit 1 }
  $bytes = [Text.Encoding]::ASCII.GetBytes($key)
  $key = $null
  $waiting = $pipe.BeginWaitForConnection($null, $null)
  [Console]::Out.WriteLine('ready')
  if (!$waiting.AsyncWaitHandle.WaitOne(10000)) { exit 1 }
  $pipe.EndWaitForConnection($waiting)
  $pipe.Write($bytes, 0, $bytes.Length)
  $pipe.WaitForPipeDrain()
} catch {
  exit 1
} finally {
  if ($bytes) { [Array]::Clear($bytes, 0, $bytes.Length) }
  if ($pipe) { $pipe.Dispose() }
}
`;

async function withWindowsAuthKeyPipe(authKey, readKey) {
  if (process.platform !== 'win32') throw new Error('El canal de clave requiere Windows.');
  const name = `VisualCorp-Tailscale-${randomUUID()}`;
  const executable = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const pipeServer = spawn(executable, ['-NoProfile', '-NonInteractive', '-Command', SERVE_KEY], {
    env: { ...process.env, VC_TAILSCALE_KEY_PIPE: name },
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'ignore'],
  });

  let watchdog;
  try {
    await new Promise((resolve, reject) => {
      const fail = () => reject(new Error('No se pudo iniciar el canal protegido de Tailscale.'));
      watchdog = setTimeout(() => {
        pipeServer.kill();
        fail();
      }, 15_000);
      pipeServer.once('error', fail);
      pipeServer.once('close', fail);
      pipeServer.stdin.on('error', fail);
      pipeServer.stdout.setEncoding('utf8');
      let output = '';
      pipeServer.stdout.on('data', (chunk) => {
        output += chunk;
        if (output.trim() === 'ready') resolve();
      });
      pipeServer.stdin.end(`${authKey}\n`);
    });
    return await readKey(`\\\\.\\pipe\\${name}`);
  } finally {
    clearTimeout(watchdog);
    if (pipeServer.exitCode === null) pipeServer.kill();
  }
}

module.exports = { withWindowsAuthKeyPipe };
