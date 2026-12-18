import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);
const pro = require(path.join(ROOT, 'src', 'renderer', 'art-queue-pro.js'));

test('v2.48.0 packArtsOnRoll2D packs jobs across shelves with rotation and calculates roll length', () => {
  const sampleItems = [
    { jobTitle: 'DUSAL', fileName: 'EC DUSAL 100x200.tif', widthCm: 100, heightCm: 200, copies: 1, materialCode: 'EC', advisorName: 'Karla' },
    { jobTitle: 'TIA', fileName: 'VN TIA 70x100.tif', widthCm: 70, heightCm: 100, copies: 2, materialCode: 'VN', advisorName: 'Vicky' },
    { jobTitle: 'ESCUDO', fileName: 'VN ESCUDO 75x100.tif', widthCm: 75, heightCm: 100, copies: 1, materialCode: 'VN', advisorName: 'Vicky' },
  ];
  const plan = pro.packArtsOnRoll2D(sampleItems, 152);
  assert.equal(plan.rollWidthCm, 152);
  assert.equal(plan.placements.length, 4);
  assert.ok(plan.totalLengthM > 1.5 && plan.totalLengthM < 4.5, `Largo esperado razonable, obtenido ${plan.totalLengthM}`);
  assert.ok(plan.efficiencyPct >= 50 && plan.efficiencyPct <= 100, `Eficiencia esperada >= 50%, obtenido ${plan.efficiencyPct}`);
});

test('v2.48.0 formatArtWhatsappCard, formatBatchWhatsappSummary, and resolveArtDiskPath', () => {
  const item = {
    jobTitle: 'CANASTA NAVIDAD',
    fileName: 'EC CANASTA 85x185 (8V).tif',
    materialLabel: 'Lona económica',
    materialCode: 'EC',
    widthCm: 85,
    heightCm: 185,
    copies: 8,
    totalSqm: 12.58,
    advisorName: 'Gonza',
    designerName: 'Jonathan',
    preflightWarnings: ['RGB detectado'],
  };
  const singleText = pro.formatArtWhatsappCard(item);
  assert.ok(singleText.includes('CANASTA NAVIDAD'));
  assert.ok(singleText.includes('85×185 cm'));
  assert.ok(singleText.includes('RGB detectado'));

  const batchText = pro.formatBatchWhatsappSummary([item, { ...item, jobTitle: 'OTRO', copies: 2, totalSqm: 2 }]);
  assert.ok(batchText.includes('2 artes'));
  assert.ok(batchText.includes('10V'));

  assert.equal(pro.resolveArtDiskPath('W:\\', item), 'W:\\EC CANASTA 85x185 (8V).tif');
  assert.equal(
    pro.resolveArtDiskPath('\\\\192.168.0.107\\New Artes Finales', { ...item, printedFolder: '18 VIERNES' }),
    '\\\\192.168.0.107\\New Artes Finales\\18 VIERNES\\EC CANASTA 85x185 (8V).tif'
  );
});

test('v2.48.0 HTML, image-enhancer.js, app.js, and styles.css wire Cola de Artes Pro Studio', () => {
  const html = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'index.html'), 'utf8');
  for (const id of [
    'artWorkerPoolDetails',
    'artQuickChipsBar',
    'artBatchDock',
    'artBatchSelectVisibleBtn',
    'artBatchCopyWhatsappBtn',
    'artBatchNestingBtn',
    'artPreviewZoomBtn',
    'artPreviewGuidesBtn',
    'artPreviewSendTiffBtn',
    'artPreviewSendEnhancerBtn',
    'artPreviewCopyWhatsappBtn',
    'artPreviewGuidesOverlay',
  ]) {
    assert.ok(html.includes(`id="${id}"`), `Falta control Pro Studio #${id} en index.html`);
  }
  assert.ok(html.includes('<script src="art-queue-pro.js"></script>'), 'index.html debe cargar art-queue-pro.js');

  const enhPath = path.join(ROOT, 'src', 'renderer', 'image-enhancer.js');
  execFileSync(process.execPath, ['--check', enhPath], { stdio: 'pipe' });
  assert.ok(fs.readFileSync(enhPath, 'utf8').includes('loadFileFromPath'), 'vcImageEnhancer debe exponer loadFileFromPath');

  const appPath = path.join(ROOT, 'src', 'renderer', 'app.js');
  execFileSync(process.execPath, ['--check', appPath], { stdio: 'pipe' });
  const appSrc = fs.readFileSync(appPath, 'utf8');
  assert.ok(appSrc.includes('handoffArtItemToTool'), 'app.js debe integrar envio directo a Estudio TIFF y Mejorador IA');
  assert.ok(appSrc.includes('buildRollNestingSvgElement'), 'app.js debe renderizar plano SVG 2D de rollos');

  const css = fs.readFileSync(path.join(ROOT, 'src', 'renderer', 'styles.css'), 'utf8');
  assert.ok(css.includes('.art-preview-guides'), 'styles.css debe incluir guia visual de ojales y margen seguro');
  assert.ok(css.includes('.art-batch-dock'), 'styles.css debe estilizar barra de acciones por lote');
});
