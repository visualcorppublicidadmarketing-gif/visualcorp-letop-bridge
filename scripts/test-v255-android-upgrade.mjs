import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

test('v2.55.0 Android launcher & notification icons use official tricolor Visual Corp symbol', () => {
  const bg = fs.readFileSync(path.join(ROOT, 'android', 'app', 'src', 'main', 'res', 'drawable', 'ic_launcher_background.xml'), 'utf8');
  const fg = fs.readFileSync(path.join(ROOT, 'android', 'app', 'src', 'main', 'res', 'drawable', 'ic_launcher_foreground.xml'), 'utf8');
  const notif = fs.readFileSync(path.join(ROOT, 'android', 'app', 'src', 'main', 'res', 'drawable', 'ic_notification_letop.xml'), 'utf8');

  assert.ok(bg.includes('#070B14'), 'Fondo obsidian studio requerido');
  assert.ok(fg.includes('xmlns:aapt="http://schemas.android.com/aapt"'), 'Gradiente tricolor aapt requerido');
  assert.ok(fg.includes('#FF009EE2') && fg.includes('#FFE5007E') && fg.includes('#FFFFEC00'), 'Debe usar gradiente CMYK oficial');
  assert.ok(fg.includes('M8,14.5h9.6c1.5,0'), 'Debe usar path oficial del símbolo Visual Corp');
  assert.ok(notif.includes('M8,14.5h9.6c1.5,0'), 'Icono de notificación debe usar símbolo oficial');
});

test('v2.55.0 Android ArtQueueClient supports 60d retention, offline vault, disk WebP cache, SLA, and review sync', () => {
  const src = fs.readFileSync(
    path.join(ROOT, 'android', 'app', 'src', 'main', 'java', 'com', 'visualcorp', 'letopremote', 'ArtQueueClient.kt'),
    'utf8'
  );
  assert.ok(src.includes('60L * 86400_000L'), 'Retención cloud Android debe ser 60 días');
  assert.ok(src.includes('art_vault_v1.json'), 'Debe persistir bóveda offline en filesDir');
  assert.ok(src.includes('art_thumbs'), 'Debe cachear miniaturas WebP en cacheDir');
  assert.ok(src.includes('fun deliverySla('), 'Debe calcular SLA de entrega en Android');
  assert.ok(src.includes('fun updateArtReview('), 'Debe sincronizar aprobar/devolver/notas en Supabase');
  assert.ok(src.includes('getDiskThumbBase64'), 'Debe exponer base64 local para exportar HTML+WebP');
});

test('v2.55.0 Android MainActivity, layout, FileProvider, and Gradle version wiring', () => {
  const mainKt = fs.readFileSync(
    path.join(ROOT, 'android', 'app', 'src', 'main', 'java', 'com', 'visualcorp', 'letopremote', 'MainActivity.kt'),
    'utf8'
  );
  const layout = fs.readFileSync(
    path.join(ROOT, 'android', 'app', 'src', 'main', 'res', 'layout', 'activity_main.xml'),
    'utf8'
  );
  const filePaths = fs.readFileSync(
    path.join(ROOT, 'android', 'app', 'src', 'main', 'res', 'xml', 'file_paths.xml'),
    'utf8'
  );
  const gradle = fs.readFileSync(path.join(ROOT, 'android', 'app', 'build.gradle.kts'), 'utf8');

  assert.ok(mainKt.includes('ArtQueueClient.initDiskCache(applicationContext)'));
  assert.ok(mainKt.includes('showArtReviewRejectDialog'));
  assert.ok(mainKt.includes('showArtAddNoteDialog'));
  assert.ok(mainKt.includes('exportArtRegistryAndroid'));
  assert.ok(mainKt.includes('Impresos 60d'));
  assert.ok(layout.includes('id="@+id/btnArtExportRegistry"'));
  assert.ok(layout.includes('60d'));
  assert.ok(filePaths.includes('path="exports/"'));
  assert.ok(gradle.includes('"2.55.0"'));
});
