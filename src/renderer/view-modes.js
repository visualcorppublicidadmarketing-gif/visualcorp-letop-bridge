(() => {
  const VIEW_MODES = {
    admin: {
      label: 'Admin',
      defaultView: 'control',
      views: [
        'control',
        'art-queue',
        'tiff-studio',
        'image-enhancer',
        'work-orders',
        'pos-suite',
        'fleet-tower',
        'admin-suite',
        'daily-print',
        'marketing',
        'macros',
        'telemetry',
        'maintenance',
        'hardware',
        'network',
        'settings',
      ],
    },
    impresor: {
      label: 'Impresor',
      defaultView: 'control',
      views: ['control', 'art-queue', 'tiff-studio', 'image-enhancer', 'work-orders', 'daily-print', 'macros', 'telemetry', 'maintenance', 'settings'],
    },
    taller: {
      label: 'Taller',
      defaultView: 'work-orders',
      views: ['work-orders', 'daily-print', 'art-queue', 'tiff-studio', 'image-enhancer', 'pos-suite', 'control', 'maintenance', 'network', 'hardware', 'settings'],
    },
    inventario: {
      label: 'Inventario',
      defaultView: 'network',
      views: ['network', 'work-orders', 'daily-print', 'hardware', 'settings'],
    },
    disenador: {
      label: 'Diseñador Gráfico',
      defaultView: 'art-queue',
      views: ['art-queue', 'tiff-studio', 'image-enhancer', 'work-orders', 'network', 'marketing', 'daily-print', 'macros', 'settings'],
    },
    marketing: {
      label: 'Marketing y Video',
      defaultView: 'marketing',
      views: ['marketing', 'tiff-studio', 'image-enhancer', 'work-orders', 'network', 'daily-print', 'settings'],
    },
  };

  const NAV_GROUPS = [
    {
      id: 'operacion',
      label: 'Operación e Impresión',
      views: ['control', 'art-queue', 'tiff-studio', 'image-enhancer', 'work-orders', 'pos-suite', 'fleet-tower', 'admin-suite', 'daily-print', 'macros', 'telemetry', 'maintenance'],
    },
    {
      id: 'equipo-red',
      label: 'Equipo y Red',
      views: ['hardware', 'network', 'marketing'],
    },
    {
      id: 'sistema',
      label: 'Sistema',
      views: ['settings'],
    },
  ];

  window.vcViewModes = {
    VIEW_MODES,
    NAV_GROUPS,
  };
})();
