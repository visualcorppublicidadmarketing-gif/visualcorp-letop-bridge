const MAX_DATA_URL_LENGTH = 480000;
const JPEG_DATA_URL_RE = /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/;

function isValidRemoteScreenshot(shot, maxLength = MAX_DATA_URL_LENGTH) {
  if (!shot || !shot.ok) return false;
  const url = typeof shot.screenshotDataUrl === 'string' ? shot.screenshotDataUrl : '';
  if (url.length < 28 || url.length > maxLength) return false;
  if (!JPEG_DATA_URL_RE.test(url)) return false;
  if (url.slice(23).length % 4 !== 0) return false;
  const width = Number(shot.width);
  const height = Number(shot.height);
  if (!Number.isInteger(width) || width < 1 || width > 4096) return false;
  if (!Number.isInteger(height) || height < 1 || height > 4096) return false;
  return true;
}

async function captureDesktopViaElectron(desktopCapturer, maxLength = MAX_DATA_URL_LENGTH) {
  if (!desktopCapturer || typeof desktopCapturer.getSources !== 'function') {
    return { ok: false, message: 'Captura de escritorio Electron no disponible.' };
  }
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: { width: 1280, height: 720 },
  });
  const first = Array.isArray(sources) ? sources[0] : null;
  if (!first || !first.thumbnail || first.thumbnail.isEmpty()) {
    return { ok: false, message: 'No se encontró pantalla activa para capturar.' };
  }

  let img = first.thumbnail;
  const attempts = [
    { resizeWidth: null, quality: 72 },
    { resizeWidth: 1024, quality: 65 },
    { resizeWidth: 800, quality: 55 },
  ];

  for (const step of attempts) {
    const candidateImg = step.resizeWidth && img.getSize().width > step.resizeWidth
      ? img.resize({ width: step.resizeWidth })
      : img;
    const jpegBuf = candidateImg.toJPEG(step.quality);
    const dataUrl = `data:image/jpeg;base64,${jpegBuf.toString('base64')}`;
    const size = candidateImg.getSize();
    const shot = {
      ok: true,
      source: 'desktop',
      screenshotDataUrl: dataUrl,
      width: size.width,
      height: size.height,
      capturedAt: new Date().toISOString(),
    };
    if (isValidRemoteScreenshot(shot, maxLength)) {
      return shot;
    }
  }

  return { ok: false, message: 'La captura de escritorio excede el límite de transferencia.' };
}

async function captureWithDesktopFallback({
  remoteTarget = null,
  captureWindow,
  captureDesktopWin32,
  desktopCapturer = null,
  maxLength = MAX_DATA_URL_LENGTH,
}) {
  if (remoteTarget && remoteTarget.processName && typeof captureWindow === 'function') {
    try {
      const winShot = await captureWindow(remoteTarget);
      if (winShot && winShot.source === 'window' && isValidRemoteScreenshot(winShot, maxLength)) {
        return { ...winShot, source: 'window' };
      }
    } catch {
      // Fall back to full desktop screenshot
    }
  }

  if (typeof captureDesktopWin32 === 'function') {
    try {
      const win32Desktop = await captureDesktopWin32();
      if (isValidRemoteScreenshot(win32Desktop, maxLength)) {
        return { ...win32Desktop, source: 'desktop' };
      }
    } catch {
      // Fall back to Electron desktopCapturer
    }
  }

  try {
    return await captureDesktopViaElectron(desktopCapturer, maxLength);
  } catch (err) {
    return {
      ok: false,
      message: String(err?.message || 'No se pudo obtener una captura de pantalla de esta PC.'),
    };
  }
}

module.exports = {
  MAX_DATA_URL_LENGTH,
  isValidRemoteScreenshot,
  captureDesktopViaElectron,
  captureWithDesktopFallback,
};
