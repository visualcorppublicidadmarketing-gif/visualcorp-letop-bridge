(() => {
  const VIEW_MODES = {
    admin: {
      label: 'Admin',
      defaultView: 'control',
      views: [
        'control',
        'art-queue',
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
      views: ['control', 'art-queue', 'daily-print', 'macros', 'telemetry', 'maintenance', 'settings'],
    },
    taller: {
      label: 'Taller',
      defaultView: 'daily-print',
      views: ['daily-print', 'art-queue', 'pos-suite', 'control', 'maintenance', 'network', 'hardware', 'settings'],
    },
    inventario: {
      label: 'Inventario',
      defaultView: 'network',
      views: ['network', 'daily-print', 'hardware', 'settings'],
    },
    disenador: {
      label: 'Diseñador Gráfico',
      defaultView: 'art-queue',
      views: ['art-queue', 'network', 'marketing', 'daily-print', 'macros', 'settings'],
    },
    marketing: {
      label: 'Marketing y Video',
      defaultView: 'marketing',
      views: ['marketing', 'network', 'daily-print', 'settings'],
    },
  };

  const NAV_GROUPS = [
    {
      id: 'operacion',
      label: 'Operación e Impresión',
      views: ['control', 'art-queue', 'pos-suite', 'fleet-tower', 'admin-suite', 'daily-print', 'macros', 'telemetry', 'maintenance'],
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
