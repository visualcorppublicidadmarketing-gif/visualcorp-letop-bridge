const crypto = require('crypto');

const PC_USAGE_ROLES = {
  diseno_grafico: 'Diseño Gráfico y Vectorial',
  diseno_3d_video: 'Diseño 3D / Video / Render',
  impresion_rip: 'Impresión Gran Formato / RIP',
  corte_cnc_laser: 'Corte Láser / CNC / Plotter',
  ventas_atencion: 'Ventas / Atención al Cliente',
  administracion: 'Administración / Contabilidad',
  taller_produccion: 'Producción / Taller',
  general: 'Oficina / Uso General',
};

function sanitizeUsageRole(role) {
  const key = String(role || '').trim();
  return Object.prototype.hasOwnProperty.call(PC_USAGE_ROLES, key) ? key : 'impresion_rip';
}

function normalizeHardwareLabel(val) {
  return String(val || '').trim().replace(/\s+/g, ' ');
}

function extractPhysicalHardwareParts(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const cpu = src.cpu && typeof src.cpu === 'object' ? src.cpu : {};
  const ram = src.ram && typeof src.ram === 'object' ? src.ram : {};
  const mb = src.motherboard && typeof src.motherboard === 'object' ? src.motherboard : {};
  const storage = src.storage && typeof src.storage === 'object' ? src.storage : {};
  const network = src.network && typeof src.network === 'object' ? src.network : {};

  const gpus = (Array.isArray(src.gpus) ? src.gpus : [])
    .map((g) => ({
      name: normalizeHardwareLabel(g?.name || ''),
      vramGb: Math.round(Number(g?.vramGb || 0) * 10) / 10,
    }))
    .filter((g) => g.name.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name) || a.vramGb - b.vramGb);

  const physicalDisks = (Array.isArray(storage.physicalDisks) ? storage.physicalDisks : [])
    .map((d) => ({
      friendlyName: normalizeHardwareLabel(d?.friendlyName || ''),
      mediaType: normalizeHardwareLabel(d?.mediaType || ''),
      sizeGb: Math.round(Number(d?.sizeGb || 0) * 10) / 10,
    }))
    .filter((d) => d.friendlyName.length > 0 || d.sizeGb > 0)
    .sort((a, b) => a.friendlyName.localeCompare(b.friendlyName) || a.mediaType.localeCompare(b.mediaType) || a.sizeGb - b.sizeGb);

  const networkAdapters = (Array.isArray(network.adapters) ? network.adapters : [])
    .map((a) => ({
      name: normalizeHardwareLabel(a?.name || ''),
      linkSpeedMbps: Math.round(Number(a?.linkSpeedMbps || 0)),
    }))
    .filter((a) => a.name.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name) || a.linkSpeedMbps - b.linkSpeedMbps);

  return {
    cpu: {
      name: normalizeHardwareLabel(cpu.name || ''),
      cores: Math.round(Number(cpu.cores || 0)),
      threads: Math.round(Number(cpu.logicalProcessors || cpu.threads || 0)),
    },
    ram: {
      totalGb: Math.round(Number(ram.totalGb || 0) * 2) / 2,
      memoryType: normalizeHardwareLabel(ram.memoryType || ''),
      slotsUsed: Math.round(Number(ram.slotsUsed || 0)),
    },
    gpus,
    motherboard: {
      manufacturer: normalizeHardwareLabel(mb.manufacturer || ''),
      product: normalizeHardwareLabel(mb.product || ''),
    },
    physicalDisks,
    networkAdapters,
  };
}

function computeHardwareFingerprint(raw) {
  const parts = extractPhysicalHardwareParts(raw);
  return crypto.createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

function diffItemMultiset(prevItems, nextItems, keyFn) {
  const prevCounts = new Map();
  const prevSample = new Map();
  for (const item of prevItems) {
    const k = keyFn(item);
    prevCounts.set(k, (prevCounts.get(k) || 0) + 1);
    if (!prevSample.has(k)) prevSample.set(k, item);
  }
  const nextCounts = new Map();
  const nextSample = new Map();
  for (const item of nextItems) {
    const k = keyFn(item);
    nextCounts.set(k, (nextCounts.get(k) || 0) + 1);
    if (!nextSample.has(k)) nextSample.set(k, item);
  }

  const added = [];
  const removed = [];
  for (const [k, count] of nextCounts.entries()) {
    const delta = count - (prevCounts.get(k) || 0);
    for (let i = 0; i < delta; i += 1) added.push(nextSample.get(k));
  }
  for (const [k, count] of prevCounts.entries()) {
    const delta = count - (nextCounts.get(k) || 0);
    for (let i = 0; i < delta; i += 1) removed.push(prevSample.get(k));
  }
  return { added, removed };
}

function computeHardwareDiff(prevRaw, nextRaw) {
  if (!prevRaw || typeof prevRaw !== 'object') {
    return ['Primer registro inicial de hardware'];
  }
  const prev = extractPhysicalHardwareParts(prevRaw);
  const next = extractPhysicalHardwareParts(nextRaw);
  const changes = [];

  if (prev.cpu.name !== next.cpu.name || prev.cpu.cores !== next.cpu.cores || prev.cpu.threads !== next.cpu.threads) {
    changes.push(
      `CPU: ${prev.cpu.name || 'Desconocido'} (${prev.cpu.cores}C/${prev.cpu.threads}H) -> ${next.cpu.name || 'Desconocido'} (${next.cpu.cores}C/${next.cpu.threads}H)`
    );
  }

  if (prev.ram.totalGb !== next.ram.totalGb) {
    changes.push(`RAM: ${prev.ram.totalGb} GB -> ${next.ram.totalGb} GB`);
  } else if (prev.ram.memoryType !== next.ram.memoryType || prev.ram.slotsUsed !== next.ram.slotsUsed) {
    changes.push(
      `RAM: ${prev.ram.totalGb} GB ${prev.ram.memoryType || 'Desconocido'} (${prev.ram.slotsUsed} slots) -> ${next.ram.totalGb} GB ${next.ram.memoryType || 'Desconocido'} (${next.ram.slotsUsed} slots)`
    );
  }

  const prevMb = `${prev.motherboard.manufacturer} ${prev.motherboard.product}`.trim();
  const nextMb = `${next.motherboard.manufacturer} ${next.motherboard.product}`.trim();
  if (prevMb !== nextMb) {
    changes.push(`Placa madre: ${prevMb || 'Desconocida'} -> ${nextMb || 'Desconocida'}`);
  }

  const gpuDiff = diffItemMultiset(prev.gpus, next.gpus, (g) => `${g.name}|${g.vramGb}`);
  for (const g of gpuDiff.removed) {
    changes.push(`GPU retirada: ${g.name}${g.vramGb ? ` (${g.vramGb} GB)` : ''}`);
  }
  for (const g of gpuDiff.added) {
    changes.push(`Nueva GPU: ${g.name}${g.vramGb ? ` (${g.vramGb} GB)` : ''}`);
  }

  const diskDiff = diffItemMultiset(
    prev.physicalDisks,
    next.physicalDisks,
    (d) => `${d.friendlyName}|${d.mediaType}|${d.sizeGb}`
  );
  for (const d of diskDiff.removed) {
    const label = [d.friendlyName || 'Disco', d.mediaType, d.sizeGb ? `${d.sizeGb} GB` : ''].filter(Boolean).join(' ');
    changes.push(`Disco retirado: ${label}`);
  }
  for (const d of diskDiff.added) {
    const label = [d.friendlyName || 'Disco', d.mediaType, d.sizeGb ? `${d.sizeGb} GB` : ''].filter(Boolean).join(' ');
    changes.push(`Nuevo disco: ${label}`);
  }

  const prevNetMap = new Map();
  for (const a of prev.networkAdapters) {
    if (!prevNetMap.has(a.name)) prevNetMap.set(a.name, a);
  }
  const nextNetMap = new Map();
  for (const a of next.networkAdapters) {
    if (!nextNetMap.has(a.name)) nextNetMap.set(a.name, a);
  }
  for (const [name, pNet] of prevNetMap.entries()) {
    const nNet = nextNetMap.get(name);
    if (!nNet) {
      changes.push(`Adaptador de red retirado: ${name}`);
    } else if (pNet.linkSpeedMbps !== nNet.linkSpeedMbps) {
      changes.push(`Red ${name}: ${pNet.linkSpeedMbps} Mbps -> ${nNet.linkSpeedMbps} Mbps`);
    }
  }
  for (const [name, nNet] of nextNetMap.entries()) {
    if (!prevNetMap.has(name)) {
      changes.push(`Nuevo adaptador de red: ${name}${nNet.linkSpeedMbps ? ` (${nNet.linkSpeedMbps} Mbps)` : ''}`);
    }
  }

  return changes;
}

function evaluateHardwareAudit(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const cpu = src.cpu && typeof src.cpu === 'object' ? src.cpu : {};
  const ram = src.ram && typeof src.ram === 'object' ? src.ram : {};
  const gpus = Array.isArray(src.gpus) ? src.gpus : [];
  const mb = src.motherboard && typeof src.motherboard === 'object' ? src.motherboard : {};
  const storage = src.storage && typeof src.storage === 'object' ? src.storage : {};
  const physicalDisks = Array.isArray(storage.physicalDisks) ? storage.physicalDisks : [];
  const volumes = Array.isArray(storage.volumes) ? storage.volumes : [];
  const network = src.network && typeof src.network === 'object' ? src.network : {};
  const adapters = Array.isArray(network.adapters) ? network.adapters : [];
  const osInfo = src.os && typeof src.os === 'object' ? src.os : {};
  const collectedAt = src.collectedAt ? String(src.collectedAt) : new Date().toISOString();

  const recommendations = [];
  const pushRec = (component, severity, title, reason, suggestedPurchase) => {
    recommendations.push({ component, severity, title, reason, suggestedPurchase });
  };

  // 1. CPU (20%)
  const cpuCores = Number(cpu.cores || 0);
  const cpuLogical = Number(cpu.logicalProcessors || 0);
  const cpuClock = Number(cpu.maxClockMhz || 0);
  const cpuName = String(cpu.name || 'Desconocido').trim();
  const isVeryOldCpu = /(Core\(TM\)\s*2|Pentium|Celeron|Sempron|Athlon\s*(?:II|X2|64|XP)|FX-[468]\d{3}|i[357]-[23]\d{3})/i.test(cpuName);
  const isOlderPlatformCpu = /(i[357]-[4567]\d{3}|A[468]-\d|A10-\d)/i.test(cpuName);
  let cpuGrade = 'optimo';
  let cpuScore = 96;
  if (cpuCores <= 0) {
    cpuGrade = 'atencion';
    cpuScore = 50;
  } else if (cpuCores < 4 && (isVeryOldCpu || cpuCores <= 2)) {
    cpuGrade = 'critico';
    cpuScore = 25;
    pushRec(
      'cpu',
      'alta',
      `Procesador limitado (${cpuCores} núcleos)`,
      `${cpuName || 'CPU actual'} tiene pocos núcleos o arquitectura muy antigua para RIP e impresión continua.`,
      'Actualizar plataforma a procesador de al menos 4-6 núcleos modernos (ej. Intel Core i5 12va+ o AMD Ryzen 5 5500+).'
    );
  } else if (isVeryOldCpu) {
    cpuGrade = 'critico';
    cpuScore = 30;
    pushRec(
      'cpu',
      'alta',
      'Plataforma de procesador obsoleta',
      `${cpuName} pertenece a una generación antigua con menor eficiencia para tareas de RIP y diseño.`,
      'Renovar kit placa madre + CPU moderno (Core i5 / Ryzen 5) + RAM DDR4/DDR5.'
    );
  } else if (cpuCores < 4 || isOlderPlatformCpu) {
    cpuGrade = 'atencion';
    cpuScore = 58;
    pushRec(
      'cpu',
      'media',
      cpuCores < 4 ? `CPU de ${cpuCores} núcleos` : 'Procesador de generación anterior',
      `${cpuName} puede presentar cuellos de botella al procesar archivos pesados en paralelo.`,
      'Considerar actualización a CPU de 6+ núcleos en próxima renovación del puesto.'
    );
  } else if (cpuCores < 6) {
    cpuGrade = 'aceptable';
    cpuScore = 80;
  }

  // 2. RAM (25%)
  const ramGb = Number(ram.totalGb || 0);
  const memType = String(ram.memoryType || 'Desconocido').trim();
  const ramSpeed = Number(ram.speedMhz || 0);
  const slotsUsed = Number(ram.slotsUsed || 0);
  const slotsTotal = Number(ram.slotsTotal || 0);
  const isOldDdr = /^(DDR|DDR2|DDR3|LPDDR2|LPDDR3)\b/i.test(memType);
  let ramGrade = 'optimo';
  let ramScore = 100;
  if (ramGb > 0 && ramGb < 7.5) {
    ramGrade = 'critico';
    ramScore = 25;
    pushRec(
      'ram',
      'alta',
      `Memoria RAM insuficiente (${ramGb} GB)`,
      'Menos de 8 GB obliga a usar archivo de paginación en disco y provoca lentitud o cierres del RIP.',
      isOldDdr
        ? `Kit de actualización a 16 GB DDR4/DDR5 (la plataforma actual usa ${memType}).`
        : `Ampliar memoria RAM a mínimo 16 GB ${memType !== 'Desconocido' ? memType : 'DDR4'}.`
    );
  } else if (isOldDdr) {
    ramGrade = 'atencion';
    ramScore = 48;
    pushRec(
      'ram',
      'alta',
      `Memoria ${memType} obsoleta (${ramGb} GB)`,
      `La tecnología ${memType} tiene bajo ancho de banda y limita la vida útil de la placa y procesador.`,
      'Planificar renovación de placa madre, CPU y 16 GB+ de memoria DDR4/DDR5.'
    );
  } else if (ramGb > 0 && ramGb < 15.5) {
    ramGrade = 'atencion';
    ramScore = 62;
    pushRec(
      'ram',
      'media',
      `RAM justa para diseño y RIP (${ramGb} GB)`,
      '8 GB son suficientes solo para tareas básicas; con Corel/Illustrator + RIP abiertos puede saturarse.',
      `Agregar módulo compatible (${memType !== 'Desconocido' ? memType : 'DDR4'}${ramSpeed ? ` ${ramSpeed} MHz` : ''}) para llegar a 16 GB o 32 GB.`
    );
  } else if (ramGb < 31) {
    ramGrade = 'aceptable';
    ramScore = 85;
  }

  // 3. Storage (25%)
  const unhealthyDisk = physicalDisks.find((d) => {
    const h = String(d?.healthStatus || '').trim();
    return h && !/^(healthy|ok)$/i.test(h);
  });
  const sysDisk = physicalDisks.find((d) => d?.isSystemDisk === true);
  const hasAnySsd = physicalDisks.some((d) => /SSD|NVMe/i.test(`${d?.mediaType || ''} ${d?.busType || ''} ${d?.friendlyName || ''}`));
  const systemOnHdd = sysDisk
    ? /HDD/i.test(String(sysDisk.mediaType || ''))
    : (physicalDisks.length > 0 && !hasAnySsd);
  const sysVol = volumes.find((v) => v?.isSystemDrive) || volumes[0] || null;
  const lowSysVol = sysVol && Number.isFinite(Number(sysVol.freePercent)) && Number(sysVol.freePercent) < 15;
  const critSysVol = sysVol && Number.isFinite(Number(sysVol.freePercent)) && Number(sysVol.freePercent) < 10;
  const lowOtherVols = volumes.filter(
    (v) => !v?.isSystemDrive && Number.isFinite(Number(v?.freePercent)) && Number(v.freePercent) < 15
  );

  let storageGrade = 'optimo';
  let storageScore = 96;
  if (unhealthyDisk) {
    storageGrade = 'critico';
    storageScore = 15;
    pushRec(
      'storage',
      'alta',
      `Fallo o alerta SMART en disco (${unhealthyDisk.friendlyName || 'Disco'})`,
      `Estado reportado: ${unhealthyDisk.healthStatus}. Riesgo alto de pérdida de trabajos y configuración.`,
      'Respaldar de inmediato y comprar SSD NVMe/SATA de reemplazo (500 GB o 1 TB).'
    );
  }
  if (systemOnHdd) {
    storageGrade = 'critico';
    storageScore = Math.min(storageScore, 30);
    pushRec(
      'storage',
      'alta',
      'Sistema operativo en disco mecánico (HDD)',
      'Windows y el software RIP tardan mucho más en iniciar, hacer spooling y responder bajo carga.',
      'Comprar SSD NVMe M.2 o SATA de 500 GB / 1 TB para migrar el sistema operativo y programas.'
    );
  }
  if (critSysVol) {
    storageGrade = 'critico';
    storageScore = Math.min(storageScore, 35);
    pushRec(
      'storage',
      'alta',
      `Disco de sistema casi lleno (${sysVol.driveLetter} ${sysVol.freePercent}% libre)`,
      `Solo quedan ${sysVol.freeGb} GB libres en ${sysVol.driveLetter}; el RIP necesita espacio temporal para archivos grandes.`,
      'Liberar archivos antiguos o instalar SSD de mayor capacidad (1 TB).'
    );
  } else if (lowSysVol) {
    if (storageGrade !== 'critico') storageGrade = 'atencion';
    storageScore = Math.min(storageScore, 60);
    pushRec(
      'storage',
      'media',
      `Poco espacio libre en disco del sistema (${sysVol.driveLetter} ${sysVol.freePercent}%)`,
      `Quedan ${sysVol.freeGb} GB libres; por debajo del 15% el rendimiento del SSD y del spooler cae.`,
      'Depurar descargas/temporales o ampliar almacenamiento con SSD de 1 TB.'
    );
  } else if (lowOtherVols.length) {
    if (storageGrade === 'optimo') storageGrade = 'aceptable';
    storageScore = Math.min(storageScore, 78);
    const vNames = lowOtherVols.map((v) => `${v.driveLetter} (${v.freePercent}%)`).join(', ');
    pushRec(
      'storage',
      'media',
      `Poco espacio libre en volumen de datos (${vNames})`,
      'Los archivos de artes e impresión requieren espacio de respaldo continuo.',
      'Archivar diseños antiguos o sumar disco adicional de 1-2 TB.'
    );
  } else if (!hasAnySsd && physicalDisks.length === 0) {
    storageGrade = 'atencion';
    storageScore = 60;
  } else if (!physicalDisks.some((d) => /NVMe/i.test(`${d?.busType || ''} ${d?.friendlyName || ''}`))) {
    if (storageGrade === 'optimo') storageScore = 88;
  }

  // 4. GPU (15%)
  const physicalGpus = gpus.filter((g) => !/(Parsec|Virtual|Remote|Microsoft Basic)/i.test(String(g?.name || '')));
  const effectiveGpus = physicalGpus.length ? physicalGpus : gpus;
  const dedicatedGpu = effectiveGpus.find((g) => Boolean(g?.dedicated));
  const primaryGpu = dedicatedGpu || effectiveGpus[0] || null;
  const threeYearsMs = 3 * 365.25 * 24 * 3600 * 1000;
  const staleDriver = Boolean(
    primaryGpu?.driverDate && Number.isFinite(Date.parse(primaryGpu.driverDate)) &&
    Date.now() - Date.parse(primaryGpu.driverDate) > threeYearsMs
  );

  let gpuGrade = 'optimo';
  let gpuScore = 95;
  if (!dedicatedGpu) {
    gpuGrade = 'atencion';
    gpuScore = 58;
    pushRec(
      'gpu',
      'media',
      'Sin tarjeta gráfica dedicada',
      `${primaryGpu?.name || 'Gráficos integrados'} comparte RAM del sistema y limita previsualizaciones pesadas.`,
      'Tarjeta de video dedicada de gama entrada/media (ej. NVIDIA GTX 1650 / RTX 3050) si el equipo también diseña.'
    );
  } else if (staleDriver) {
    gpuGrade = 'aceptable';
    gpuScore = 76;
    pushRec(
      'gpu',
      'baja',
      `Controlador de GPU antiguo (${primaryGpu.driverDate})`,
      `El driver de ${primaryGpu.name} tiene más de 3 años.`,
      'Actualizar controlador oficial de GPU (sin costo de hardware).'
    );
  }

  // 5. Network (10%)
  const upAdapters = adapters.filter((a) => /^up$/i.test(String(a?.status || '').trim()));
  const sortedAdapters = [...(upAdapters.length ? upAdapters : adapters)].sort(
    (a, b) => Number(b?.linkSpeedMbps || 0) - Number(a?.linkSpeedMbps || 0)
  );
  const primaryNet = sortedAdapters[0] || null;
  const internetOk = network.internetReachable !== false;
  const speedMbps = Number(primaryNet?.linkSpeedMbps || 0);
  const isWifi = Boolean(primaryNet && /(wi-?fi|wireless|802\.11)/i.test(`${primaryNet.mediaType || ''} ${primaryNet.description || ''} ${primaryNet.name || ''}`));

  let networkGrade = 'optimo';
  let networkScore = 98;
  if (!internetOk) {
    networkGrade = 'critico';
    networkScore = 25;
    pushRec(
      'network',
      'alta',
      'Sin conectividad DNS / Internet detectada',
      'El puente requiere salida estable hacia Supabase para recibir órdenes web y móviles.',
      'Revisar cableado, gateway o DNS del equipo antes de operar en producción.'
    );
  } else if (speedMbps > 0 && speedMbps <= 100) {
    networkGrade = 'atencion';
    networkScore = 58;
    pushRec(
      'network',
      'media',
      `Enlace de red limitado a ${speedMbps} Mbps`,
      `El adaptador "${primaryNet?.name || 'Red'}" negocia a ${speedMbps} Mbps; transfiere artes pesados hasta 10× más lento que Gigabit.`,
      'Cambiar a cable Cat6 certificado y verificar puerto/switch Gigabit (1000 Mbps).'
    );
  } else if (isWifi) {
    networkGrade = 'aceptable';
    networkScore = 78;
    pushRec(
      'network',
      'baja',
      'Conexión inalámbrica (Wi-Fi)',
      'Wi-Fi es más susceptible a microcortes en taller cerca de motores e impresoras.',
      'Cable de red Cat6 directo a switch para máxima estabilidad.'
    );
  }

  // 6. Motherboard / BIOS (5%)
  let mbGrade = 'aceptable';
  let mbScore = 85;
  if (isOldDdr) {
    mbGrade = 'atencion';
    mbScore = 50;
  } else if (/DDR5/i.test(memType)) {
    mbGrade = 'optimo';
    mbScore = 98;
  }

  const rawWeighted =
    cpuScore * 0.20 +
    ramScore * 0.25 +
    storageScore * 0.25 +
    gpuScore * 0.15 +
    networkScore * 0.10 +
    mbScore * 0.05;
  const overallScore = Math.max(0, Math.min(100, Math.round(rawWeighted)));

  const componentGrades = {
    cpu: {
      grade: cpuGrade,
      score: cpuScore,
      label: 'Procesador',
      detail: `${cpuName} (${cpuCores}C/${cpuLogical}H · ${cpuClock} MHz)`,
    },
    ram: {
      grade: ramGrade,
      score: ramScore,
      label: 'Memoria RAM',
      detail: `${ramGb} GB ${memType}${ramSpeed ? ` @ ${ramSpeed} MHz` : ''} (${slotsUsed}/${slotsTotal} slots)`,
    },
    storage: {
      grade: storageGrade,
      score: storageScore,
      label: 'Almacenamiento',
      detail: physicalDisks.length
        ? physicalDisks.map((d) => `${d.friendlyName || 'Disco'} (${d.mediaType} ${d.sizeGb} GB)`).join(' · ')
        : `${volumes.length} volumen(es) detectados`,
    },
    gpu: {
      grade: gpuGrade,
      score: gpuScore,
      label: 'Gráficos (GPU)',
      detail: primaryGpu ? `${primaryGpu.name}${primaryGpu.vramGb ? ` (${primaryGpu.vramGb} GB)` : ''}` : 'No detectada',
    },
    network: {
      grade: networkGrade,
      score: networkScore,
      label: 'Red e Internet',
      detail: primaryNet
        ? `${primaryNet.name}: ${speedMbps || '?'} Mbps · DNS ${network.dnsLatencyMs ?? '--'} ms`
        : `DNS ${network.dnsLatencyMs ?? '--'} ms`,
    },
    motherboard: {
      grade: mbGrade,
      score: mbScore,
      label: 'Placa Base / BIOS',
      detail: `${mb.manufacturer || ''} ${mb.product || ''}`.trim() + (mb.biosVersion ? ` (BIOS ${mb.biosVersion})` : ''),
    },
  };

  const criticalCount = Object.values(componentGrades).filter((c) => c.grade === 'critico').length;
  let healthGrade = 'bueno';
  if (criticalCount >= 2 || overallScore < 45) {
    healthGrade = 'obsoleto';
  } else if (criticalCount >= 1 || overallScore < 65) {
    healthGrade = 'requiere_mejora';
  } else if (overallScore >= 80) {
    healthGrade = 'optimo';
  } else {
    healthGrade = 'bueno';
  }

  const severityOrder = { alta: 0, media: 1, baja: 2 };
  recommendations.sort((a, b) => (severityOrder[a.severity] ?? 9) - (severityOrder[b.severity] ?? 9));

  const diskAlerts = [];
  for (const d of physicalDisks) {
    const h = String(d?.healthStatus || '').trim();
    if (h && !/^(healthy|ok)$/i.test(h)) {
      diskAlerts.push(`SMART no saludable en ${d.friendlyName || 'disco'}: ${h}`);
    }
  }
  for (const v of volumes) {
    if (Number.isFinite(Number(v?.freePercent)) && Number(v.freePercent) < 10) {
      diskAlerts.push(`Volumen ${v.driveLetter || 'Sistema'} crítico (${v.freePercent}% libre · ${v.freeGb} GB)`);
    }
  }
  const collectorsUsed = Array.isArray(src.collectorsUsed)
    ? src.collectorsUsed.map((c) => String(c || '').trim()).filter(Boolean)
    : [];

  const needsUpgrade =
    healthGrade === 'requiere_mejora' ||
    healthGrade === 'obsoleto' ||
    recommendations.some((r) => r.severity === 'alta');

  const gradeLabels = {
    optimo: 'Óptimo',
    bueno: 'Bueno',
    requiere_mejora: 'Requiere mejora',
    obsoleto: 'Obsoleto',
  };
  const topRec = recommendations[0]?.title ? ` Prioridad: ${recommendations[0].title}.` : ' Sin cuellos de botella críticos.';
  const summary = `${osInfo.hostname || 'PC'}: estado ${gradeLabels[healthGrade]} (${overallScore}/100).${topRec}`;

  return {
    ok: true,
    collectedAt,
    collectorsUsed,
    overallScore,
    healthGrade,
    needsUpgrade,
    summary,
    componentGrades,
    recommendations,
    recommendationsCount: recommendations.length,
    diskAlerts,
    raw: src,
  };
}

module.exports = {
  PC_USAGE_ROLES,
  sanitizeUsageRole,
  normalizeHardwareLabel,
  extractPhysicalHardwareParts,
  computeHardwareFingerprint,
  diffItemMultiset,
  computeHardwareDiff,
  evaluateHardwareAudit,
};
