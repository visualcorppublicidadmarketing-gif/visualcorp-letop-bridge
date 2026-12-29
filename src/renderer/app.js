(() => {
  const { VIEW_MODES } = window.vcViewModes;
  const {
    BUTTON_LABELS,
    TILE_ICON_OPTIONS,
    TILE_ICON_MAP,
    TILE_COLOR_OPTIONS,
    TILE_COLOR_MAP,
    SYSTEM_ACTION_LABELS,
    createTileIconSvg,
    formatTime,
    formatDateTime,
    formatUptimeShort,
    observedFile,
    observedProgress,
    observedDate,
    formatHardwareReportForPurchases,
  } = window.vcRendererUtils;

  const els = {
    // Sidebar & navigation
    versionPill: document.getElementById('versionPill'),
    sidebarPrinterName: document.getElementById('sidebarPrinterName'),
    sidebarAssignedPersonBadge: document.getElementById('sidebarAssignedPersonBadge'),
    editPcIdentityBtn: document.getElementById('editPcIdentityBtn'),
    togglePrinterToolsBtn: document.getElementById('togglePrinterToolsBtn'),
    togglePrinterToolsChevron: document.getElementById('togglePrinterToolsChevron'),
    sidebarPrinterSwitchWrap: document.getElementById('sidebarPrinterSwitchWrap'),
    sidebarPrinterSelect: document.getElementById('sidebarPrinterSelect'),
    sidebarModulesSummary: document.getElementById('sidebarModulesSummary'),
    navGroups: Array.from(document.querySelectorAll('.nav-group')),
    navItems: Array.from(document.querySelectorAll('.nav-item')),
    navArtQueueBadge: document.getElementById('navArtQueueBadge'),
    navWorkOrdersBadge: document.getElementById('navWorkOrdersBadge'),
    workOrdersRefreshBtn: document.getElementById('workOrdersRefreshBtn'),
    workOrdersAreaBtns: Array.from(document.querySelectorAll('.wo-area-btn')),
    workOrdersSearchInput: document.getElementById('workOrdersSearchInput'),
    workOrdersStatusText: document.getElementById('workOrdersStatusText'),
    workOrdersGrid: document.getElementById('workOrdersGrid'),
    controlMoreMenu: document.getElementById('controlMoreMenu'),
    // Art Queue & Fleet Tower
    artCacheCleanBtn: document.getElementById('artCacheCleanBtn'),
    artQueueRefreshBtn: document.getElementById('artQueueRefreshBtn'),
    artQueueExportThumbs: document.getElementById('artQueueExportThumbs'),
    artQueueExportPdfBtn: document.getElementById('artQueueExportPdfBtn'),
    artQueueExportPngBtn: document.getElementById('artQueueExportPngBtn'),
    artQueueExportJpgBtn: document.getElementById('artQueueExportJpgBtn'),
    artQueueExportHtmlWebpBtn: document.getElementById('artQueueExportHtmlWebpBtn'),
    artQueueExportJsonWebpBtn: document.getElementById('artQueueExportJsonWebpBtn'),
    artQueueExportCsvBtn: document.getElementById('artQueueExportCsvBtn'),
    artQueueSourceModePill: document.getElementById('artQueueSourceModePill'),
    artQueueSummaryStrip: document.getElementById('artQueueSummaryStrip'),
    artSummaryCountVal: document.getElementById('artSummaryCountVal'),
    artSummaryCopiesVal: document.getElementById('artSummaryCopiesVal'),
    artSummarySqmVal: document.getElementById('artSummarySqmVal'),
    artSummarySqmSub: document.getElementById('artSummarySqmSub'),
    artSummaryMaterialsBar: document.getElementById('artSummaryMaterialsBar'),
    artProductionOpsCard: document.getElementById('artProductionOpsCard'),
    artOpsStatusPill: document.getElementById('artOpsStatusPill'),
    artOpsToggleBtn: document.getElementById('artOpsToggleBtn'),
    artOpsBody: document.getElementById('artOpsBody'),
    artOpsNestingBody: document.getElementById('artOpsNestingBody'),
    artOpsStockBody: document.getElementById('artOpsStockBody'),
    artOpsDuplicatesBody: document.getElementById('artOpsDuplicatesBody'),
    artOpsMachineRateInput: document.getElementById('artOpsMachineRateInput'),
    artOpsSaveMachineRateBtn: document.getElementById('artOpsSaveMachineRateBtn'),
    artQueueWorkerSummary: document.getElementById('artQueueWorkerSummary'),
    artQueueCountPill: document.getElementById('artQueueCountPill'),
    artQueueUrgentPill: document.getElementById('artQueueUrgentPill'),
    artQueueWorkerToggle: document.getElementById('artQueueWorkerToggle'),
    artQueueWorkerProfileSelect: document.getElementById('artQueueWorkerProfileSelect'),
    artQueueWorkersBar: document.getElementById('artQueueWorkersBar'),
    artQueueAlertsBar: document.getElementById('artQueueAlertsBar'),
    artScopePendingCount: document.getElementById('artScopePendingCount'),
    artScopePrintedCount: document.getElementById('artScopePrintedCount'),
    artScopeAllCount: document.getElementById('artScopeAllCount'),
    artScopeBtns: Array.from(document.querySelectorAll('.art-scope-btn')),
    artQueueViewSwitcher: document.getElementById('artQueueViewSwitcher'),
    artViewBtns: Array.from(document.querySelectorAll('.art-view-btn')),
    artQueueToolbar: document.getElementById('artQueueToolbar'),
    artQueueSearchInput: document.getElementById('artQueueSearchInput'),
    artQueueSortSelect: document.getElementById('artQueueSortSelect'),
    artQueueGroupSelect: document.getElementById('artQueueGroupSelect'),
    artQueueUrgencyFilter: document.getElementById('artQueueUrgencyFilter'),
    artQueueMaterialFilter: document.getElementById('artQueueMaterialFilter'),
    artQueueAdvisorFilter: document.getElementById('artQueueAdvisorFilter'),
    artQueueDesignerFilter: document.getElementById('artQueueDesignerFilter'),
    artQueuePreflightSummary: document.getElementById('artQueuePreflightSummary'),
    artQueueGrid: document.getElementById('artQueueGrid'),
    artExplorerPane: document.getElementById('artExplorerPane'),
    artExplorerUpBtn: document.getElementById('artExplorerUpBtn'),
    artExplorerBreadcrumbs: document.getElementById('artExplorerBreadcrumbs'),
    artExplorerRefreshBtn: document.getElementById('artExplorerRefreshBtn'),
    artExplorerModeBadge: document.getElementById('artExplorerModeBadge'),
    artExplorerSourceSelect: document.getElementById('artExplorerSourceSelect'),
    artExplorerRemotePcBtn: document.getElementById('artExplorerRemotePcBtn'),
    artExplorerUploadBtn: document.getElementById('artExplorerUploadBtn'),
    artExplorerNewFolderBtn: document.getElementById('artExplorerNewFolderBtn'),
    artExplorerSearchInput: document.getElementById('artExplorerSearchInput'),
    artExplorerSortSelect: document.getElementById('artExplorerSortSelect'),
    artExplorerViewBtns: Array.from(document.querySelectorAll('.art-explorer-view-btn')),
    artExplorerSelectionSummary: document.getElementById('artExplorerSelectionSummary'),
    artExplorerCopyBtn: document.getElementById('artExplorerCopyBtn'),
    artExplorerCutBtn: document.getElementById('artExplorerCutBtn'),
    artExplorerPasteBtn: document.getElementById('artExplorerPasteBtn'),
    artExplorerClearClipBtn: document.getElementById('artExplorerClearClipBtn'),
    artExplorerMoveBtn: document.getElementById('artExplorerMoveBtn'),
    artExplorerRenameBtn: document.getElementById('artExplorerRenameBtn'),
    artExplorerDownloadBtn: document.getElementById('artExplorerDownloadBtn'),
    artExplorerSendBlipBtn: document.getElementById('artExplorerSendBlipBtn'),
    artExplorerOpenBtn: document.getElementById('artExplorerOpenBtn'),
    artExplorerDeleteBtn: document.getElementById('artExplorerDeleteBtn'),
    artExplorerBlipBar: document.getElementById('artExplorerBlipBar'),
    artExplorerBlipTargetSelect: document.getElementById('artExplorerBlipTargetSelect'),
    artExplorerBlipConfirmBtn: document.getElementById('artExplorerBlipConfirmBtn'),
    artExplorerBlipCancelBtn: document.getElementById('artExplorerBlipCancelBtn'),
    artExplorerProgressBar: document.getElementById('artExplorerProgressBar'),
    artExplorerProgressLabel: document.getElementById('artExplorerProgressLabel'),
    artExplorerProgressPct: document.getElementById('artExplorerProgressPct'),
    artExplorerProgressFill: document.getElementById('artExplorerProgressFill'),
    artExplorerCancelOpBtn: document.getElementById('artExplorerCancelOpBtn'),
    artExplorerBody: document.getElementById('artExplorerBody'),
    artExplorerPreviewPanel: document.getElementById('artExplorerPreviewPanel'),
    artExplorerPreviewName: document.getElementById('artExplorerPreviewName'),
    artExplorerPreviewCloseBtn: document.getElementById('artExplorerPreviewCloseBtn'),
    artExplorerPreviewBox: document.getElementById('artExplorerPreviewBox'),
    artExplorerPreviewMeta: document.getElementById('artExplorerPreviewMeta'),
    artExplorerNewFolderModalOverlay: document.getElementById('artExplorerNewFolderModalOverlay'),
    artExplorerNewFolderForm: document.getElementById('artExplorerNewFolderForm'),
    artExplorerNewFolderParent: document.getElementById('artExplorerNewFolderParent'),
    artExplorerNewFolderInput: document.getElementById('artExplorerNewFolderInput'),
    artExplorerNewFolderError: document.getElementById('artExplorerNewFolderError'),
    closeArtExplorerNewFolderModalBtn: document.getElementById('closeArtExplorerNewFolderModalBtn'),
    cancelArtExplorerNewFolderBtn: document.getElementById('cancelArtExplorerNewFolderBtn'),
    submitArtExplorerNewFolderBtn: document.getElementById('submitArtExplorerNewFolderBtn'),
    artExplorerMoveModalOverlay: document.getElementById('artExplorerMoveModalOverlay'),
    artExplorerMoveSummary: document.getElementById('artExplorerMoveSummary'),
    artExplorerMoveUpBtn: document.getElementById('artExplorerMoveUpBtn'),
    artExplorerMoveCurrentPath: document.getElementById('artExplorerMoveCurrentPath'),
    artExplorerMoveFolderList: document.getElementById('artExplorerMoveFolderList'),
    artExplorerMoveError: document.getElementById('artExplorerMoveError'),
    closeArtExplorerMoveModalBtn: document.getElementById('closeArtExplorerMoveModalBtn'),
    cancelArtExplorerMoveBtn: document.getElementById('cancelArtExplorerMoveBtn'),
    confirmArtExplorerMoveBtn: document.getElementById('confirmArtExplorerMoveBtn'),
    artCacheModalOverlay: document.getElementById('artCacheModalOverlay'),
    artCacheTotalVal: document.getElementById('artCacheTotalVal'),
    artCacheOrphanVal: document.getElementById('artCacheOrphanVal'),
    artCacheActiveVal: document.getElementById('artCacheActiveVal'),
    closeArtCacheModalBtn: document.getElementById('closeArtCacheModalBtn'),
    closeArtCacheFooterBtn: document.getElementById('closeArtCacheFooterBtn'),
    cleanArtCacheOrphanBtn: document.getElementById('cleanArtCacheOrphanBtn'),
    cleanArtCacheAllBtn: document.getElementById('cleanArtCacheAllBtn'),
    artQueueConfigForm: document.getElementById('artQueueConfigForm'),
    artQueueDirInput: document.getElementById('artQueueDirInput'),
    artQueueAutoDetectBtn: document.getElementById('artQueueAutoDetectBtn'),
    artQueuePickDirBtn: document.getElementById('artQueuePickDirBtn'),
    artQueueDesignerInput: document.getElementById('artQueueDesignerInput'),
    artQueueAdvisorInput: document.getElementById('artQueueAdvisorInput'),
    artAddPcMapBtn: document.getElementById('artAddPcMapBtn'),
    artPcMapRows: document.getElementById('artPcMapRows'),
    artPreviewModalOverlay: document.getElementById('artPreviewModalOverlay'),
    artPreviewModalTitle: document.getElementById('artPreviewModalTitle'),
    artPreviewModalMeta: document.getElementById('artPreviewModalMeta'),
    artPreviewModalImg: document.getElementById('artPreviewModalImg'),
    artPreviewOpenBtn: document.getElementById('artPreviewOpenBtn'),
    artPreviewRenameBtn: document.getElementById('artPreviewRenameBtn'),
    artPreviewDeleteBtn: document.getElementById('artPreviewDeleteBtn'),
    closeArtPreviewModalBtn: document.getElementById('closeArtPreviewModalBtn'),
    artRenameModalOverlay: document.getElementById('artRenameModalOverlay'),
    artRenameForm: document.getElementById('artRenameForm'),
    artRenameCurrentName: document.getElementById('artRenameCurrentName'),
    artRenameInput: document.getElementById('artRenameInput'),
    artRenameExtBadge: document.getElementById('artRenameExtBadge'),
    artRenameError: document.getElementById('artRenameError'),
    closeArtRenameModalBtn: document.getElementById('closeArtRenameModalBtn'),
    cancelArtRenameBtn: document.getElementById('cancelArtRenameBtn'),
    submitArtRenameBtn: document.getElementById('submitArtRenameBtn'),
    artDeleteModalOverlay: document.getElementById('artDeleteModalOverlay'),
    artDeleteFileName: document.getElementById('artDeleteFileName'),
    artDeleteFileMeta: document.getElementById('artDeleteFileMeta'),
    closeArtDeleteModalBtn: document.getElementById('closeArtDeleteModalBtn'),
    cancelArtDeleteBtn: document.getElementById('cancelArtDeleteBtn'),
    confirmArtDeleteBtn: document.getElementById('confirmArtDeleteBtn'),
    fleetTowerRefreshBtn: document.getElementById('fleetTowerRefreshBtn'),
    fleetMassUpdateBtn: document.getElementById('fleetMassUpdateBtn'),
    fleetTowerSubtitle: document.getElementById('fleetTowerSubtitle'),
    fleetTowerOnlinePill: document.getElementById('fleetTowerOnlinePill'),
    fleetTowerPrintersPill: document.getElementById('fleetTowerPrintersPill'),
    fleetPingSelectedBtn: document.getElementById('fleetPingSelectedBtn'),
    fleetAuditSelectedBtn: document.getElementById('fleetAuditSelectedBtn'),
    fleetPrintersGrid: document.getElementById('fleetPrintersGrid'),
    fleetVideoWallCard: document.getElementById('fleetVideoWallCard'),
    fleetVideoWallStatusPill: document.getElementById('fleetVideoWallStatusPill'),
    fleetVideoWallRefreshBtn: document.getElementById('fleetVideoWallRefreshBtn'),
    fleetVideoWallToggleBtn: document.getElementById('fleetVideoWallToggleBtn'),
    fleetVideoWallGrid: document.getElementById('fleetVideoWallGrid'),
    liveFieldLocationsCountPill: document.getElementById('liveFieldLocationsCountPill'),
    liveFieldLocationsList: document.getElementById('liveFieldLocationsList'),
    fleetWarningsPanel: document.getElementById('fleetWarningsPanel'),
    fleetWarningsTitle: document.getElementById('fleetWarningsTitle'),
    fleetWarningsList: document.getElementById('fleetWarningsList'),
    fleetSelectedUipiBanner: document.getElementById('fleetSelectedUipiBanner'),
    fleetSelectedUipiTitle: document.getElementById('fleetSelectedUipiTitle'),
    fleetActiveControlCard: document.getElementById('fleetActiveControlCard'),
    fleetActiveJobKicker: document.getElementById('fleetActiveJobKicker'),
    fleetActiveJobName: document.getElementById('fleetActiveJobName'),
    fleetFocusSelectedBtn: document.getElementById('fleetFocusSelectedBtn'),
    fleetHeroPauseBtn: document.getElementById('fleetHeroPauseBtn'),
    fleetHeroPauseKicker: document.getElementById('fleetHeroPauseKicker'),
    fleetPlaySelectedBtn: document.getElementById('fleetPlaySelectedBtn'),
    fleetCancelSelectedBtn: document.getElementById('fleetCancelSelectedBtn'),
    fleetTowerGrid: document.getElementById('fleetTowerGrid'),
    adminExecSummaryGrid: document.getElementById('adminExecSummaryGrid'),
    adminExecRefreshBtn: document.getElementById('adminExecRefreshBtn'),
    remoteScriptTargetSelect: document.getElementById('remoteScriptTargetSelect'),
    remoteScriptShellSelect: document.getElementById('remoteScriptShellSelect'),
    remoteScriptExecModeSelect: document.getElementById('remoteScriptExecModeSelect'),
    remoteScriptScheduleWrap: document.getElementById('remoteScriptScheduleWrap'),
    remoteScriptScheduleInput: document.getElementById('remoteScriptScheduleInput'),
    remoteScriptTitleInput: document.getElementById('remoteScriptTitleInput'),
    remoteScriptCopyBtn: document.getElementById('remoteScriptCopyBtn'),
    remoteScriptPasteBtn: document.getElementById('remoteScriptPasteBtn'),
    remoteScriptBodyInput: document.getElementById('remoteScriptBodyInput'),
    remoteScriptRunBtn: document.getElementById('remoteScriptRunBtn'),
    remoteScriptStatusText: document.getElementById('remoteScriptStatusText'),
    remoteScriptRefreshBtn: document.getElementById('remoteScriptRefreshBtn'),
    remotePresetBar: document.getElementById('remotePresetBar'),
    remoteHistoryFilterSelected: document.getElementById('remoteHistoryFilterSelected'),
    remoteScriptHistoryList: document.getElementById('remoteScriptHistoryList'),
    remoteScriptApprovalModalOverlay: document.getElementById('remoteScriptApprovalModalOverlay'),
    remoteScriptApprovalTitle: document.getElementById('remoteScriptApprovalTitle'),
    remoteScriptApprovalMeta: document.getElementById('remoteScriptApprovalMeta'),
    remoteScriptApprovalCode: document.getElementById('remoteScriptApprovalCode'),
    closeRemoteScriptApprovalBtn: document.getElementById('closeRemoteScriptApprovalBtn'),
    declineRemoteScriptBtn: document.getElementById('declineRemoteScriptBtn'),
    acceptRemoteScriptBtn: document.getElementById('acceptRemoteScriptBtn'),
    pkgDispatchTargetSelect: document.getElementById('pkgDispatchTargetSelect'),
    pkgDispatchSelect: document.getElementById('pkgDispatchSelect'),
    pkgDispatchRunBtn: document.getElementById('pkgDispatchRunBtn'),
    posSuiteEmbedHost: document.getElementById('posSuiteEmbedHost'),
    posRecentOrdersStrip: document.getElementById('posRecentOrdersStrip'),
    posSuiteOrdersRefreshBtn: document.getElementById('posSuiteOrdersRefreshBtn'),
    posSuiteReloadBtn: document.getElementById('posSuiteReloadBtn'),
    adminSuiteEmbedHost: document.getElementById('adminSuiteEmbedHost'),
    adminSuiteReloadBtn: document.getElementById('adminSuiteReloadBtn'),
    zeroTouchVaultForm: document.getElementById('zeroTouchVaultForm'),
    vaultSmbUserInput: document.getElementById('vaultSmbUserInput'),
    vaultSmbPassInput: document.getElementById('vaultSmbPassInput'),
    vaultRustdeskPassInput: document.getElementById('vaultRustdeskPassInput'),
    saveVaultSecretsBtn: document.getElementById('saveVaultSecretsBtn'),
    vaultStatusPill: document.getElementById('vaultStatusPill'),
    vaultFeedbackText: document.getElementById('vaultFeedbackText'),
    oneClickSetupPcBtn: document.getElementById('oneClickSetupPcBtn'),
    migrateTailnetBtn: document.getElementById('migrateTailnetBtn'),
    oneClickIncludeRustdeskCheckbox: document.getElementById('oneClickIncludeRustdeskCheckbox'),
    oneClickSetupSteps: document.getElementById('oneClickSetupSteps'),
    viewPanes: Array.from(document.querySelectorAll('.view-pane')),
    navAlertDot: document.getElementById('navAlertDot'),
    navMaintDot: document.getElementById('navMaintDot'),
    supabaseBadge: document.getElementById('supabaseBadge'),
    supabaseBadgeText: document.getElementById('supabaseBadgeText'),
    letopBadge: document.getElementById('letopBadge'),
    letopBadgeText: document.getElementById('letopBadgeText'),
    privilegePill: document.getElementById('privilegePill'),
    machineSubtitle: document.getElementById('machineSubtitle'),
    sidebarRestartUpdateBtn: document.getElementById('sidebarRestartUpdateBtn'),
    sidebarSupportBtn: document.getElementById('sidebarSupportBtn'),
    sidebarWebsiteLink: document.getElementById('sidebarWebsiteLink'),
    sidebarCreditLink: document.getElementById('sidebarCreditLink'),
    openCommandPaletteBtn: document.getElementById('openCommandPaletteBtn'),
    commandPaletteModal: document.getElementById('commandPaletteModal'),
    commandPaletteInput: document.getElementById('commandPaletteInput'),
    commandPaletteList: document.getElementById('commandPaletteList'),
    closeCommandPaletteBtn: document.getElementById('closeCommandPaletteBtn'),
    toastBanner: document.getElementById('toastBanner'),
    remoteSessionBanner: document.getElementById('remoteSessionBanner'),
    remoteSessionText: document.getElementById('remoteSessionText'),
    disconnectRemoteSessionBtn: document.getElementById('disconnectRemoteSessionBtn'),

    // Daily observations
    dailyPrintRefresh: document.getElementById('dailyPrintRefresh'),
    dailyReportIncludeThumbs: document.getElementById('dailyReportIncludeThumbs'),
    dailyExportPdfBtn: document.getElementById('dailyExportPdfBtn'),
    dailyExportPngBtn: document.getElementById('dailyExportPngBtn'),
    dailyExportJpgBtn: document.getElementById('dailyExportJpgBtn'),
    ripDiskLogsCard: document.getElementById('ripDiskLogsCard'),
    ripDiskLogsMeta: document.getElementById('ripDiskLogsMeta'),
    ripDiskPrnBar: document.getElementById('ripDiskPrnBar'),
    ripDiskLogsList: document.getElementById('ripDiskLogsList'),
    ripCriticalAlertsBanner: document.getElementById('ripCriticalAlertsBanner'),
    ripCriticalAlertsText: document.getElementById('ripCriticalAlertsText'),
    ripWasteAuditCard: document.getElementById('ripWasteAuditCard'),
    ripWasteSummaryText: document.getElementById('ripWasteSummaryText'),
    ripWasteLevelPill: document.getElementById('ripWasteLevelPill'),
    ripWasteMaterialsBar: document.getElementById('ripWasteMaterialsBar'),
    ripWasteRepeatsList: document.getElementById('ripWasteRepeatsList'),
    dailyPrintCurrentFile: document.getElementById('dailyPrintCurrentFile'),
    dailyPrintCurrentStatus: document.getElementById('dailyPrintCurrentStatus'),
    dailyPrintCurrentProgress: document.getElementById('dailyPrintCurrentProgress'),
    dailyPrintElapsedTime: document.getElementById('dailyPrintElapsedTime'),
    dailyPrintEtaRemaining: document.getElementById('dailyPrintEtaRemaining'),
    dailyPrintSpeedRate: document.getElementById('dailyPrintSpeedRate'),
    dailyPrintLearnedBadge: document.getElementById('dailyPrintLearnedBadge'),
    ripOrderSyncRefreshBtn: document.getElementById('ripOrderSyncRefreshBtn'),
    ripOrderSyncList: document.getElementById('ripOrderSyncList'),
    dailyPrintCurrentTime: document.getElementById('dailyPrintCurrentTime'),
    dailyPrintSize: document.getElementById('dailyPrintSize'),
    dailyPrintDuration: document.getElementById('dailyPrintDuration'),
    dailyPrintLength: document.getElementById('dailyPrintLength'),
    dailyPrintSpeed: document.getElementById('dailyPrintSpeed'),
    dailyPrintDirection: document.getElementById('dailyPrintDirection'),
    dailyPrintMargin: document.getElementById('dailyPrintMargin'),
    dailyPrintMessage: document.getElementById('dailyPrintMessage'),
    dailyPrintDateSelect: document.getElementById('dailyPrintDateSelect'),
    dailyPeriodBtns: Array.from(document.querySelectorAll('.daily-period-btn')),
    dailyPrintMonthSelect: document.getElementById('dailyPrintMonthSelect'),
    dailyPrintOnlyPrinted: document.getElementById('dailyPrintOnlyPrinted'),
    dailyPrintMaterialSummary: document.getElementById('dailyPrintMaterialSummary'),
    dailyPrintWeeklyPanel: document.getElementById('dailyPrintWeeklyPanel'),
    dailyPrintMonthlyPanel: document.getElementById('dailyPrintMonthlyPanel'),
    dailyPrintTableWrap: document.getElementById('dailyPrintTableWrap'),
    dailyPrintRows: document.getElementById('dailyPrintRows'),
    dailyPrintTotalsFoot: document.getElementById('dailyPrintTotalsFoot'),

    // View 1: Control
    controlTitle: document.getElementById('controlTitle'),
    controlSubtitle: document.getElementById('controlSubtitle'),
    controlTargetPill: document.getElementById('controlTargetPill'),
    quickNewTileBtn: document.getElementById('quickNewTileBtn'),
    quickQrModalBtn: document.getElementById('quickQrModalBtn'),
    quickTtsToggleBtn: document.getElementById('quickTtsToggleBtn'),
    quickCleanupBtn: document.getElementById('quickCleanupBtn'),
    quickCleanupResultBanner: document.getElementById('quickCleanupResultBanner'),
    quickCleanupResultText: document.getElementById('quickCleanupResultText'),
    closeQuickCleanupBannerBtn: document.getElementById('closeQuickCleanupBannerBtn'),
    operatorLockBtn: document.getElementById('operatorLockBtn'),
    operatorLockLabel: document.getElementById('operatorLockLabel'),
    quickE2eBtn: document.getElementById('quickE2eBtn'),
    e2eQuickResult: document.getElementById('e2eQuickResult'),
    refreshStatusBtn: document.getElementById('refreshStatusBtn'),
    focusAppBtn: document.getElementById('focusAppBtn'),
    launchRipBtn: document.getElementById('launchRipBtn'),
    connectionBanner: document.getElementById('connectionBanner'),
    connectionBannerTitle: document.getElementById('connectionBannerTitle'),
    connectionBannerMessage: document.getElementById('connectionBannerMessage'),
    forceReconnectBtn: document.getElementById('forceReconnectBtn'),
    goSettingsPairBtn: document.getElementById('goSettingsPairBtn'),
    unpairedConnectCard: document.getElementById('unpairedConnectCard'),
    ctrlQrConnectBtn: document.getElementById('ctrlQrConnectBtn'),
    ctrlGoogleConnectBtn: document.getElementById('ctrlGoogleConnectBtn'),
    uipiAlertBanner: document.getElementById('uipiAlertBanner'),
    restartAdminBtn: document.getElementById('restartAdminBtn'),
    watchdogAlertBanner: document.getElementById('watchdogAlertBanner'),
    watchdogAlertTitle: document.getElementById('watchdogAlertTitle'),
    watchdogAlertMessage: document.getElementById('watchdogAlertMessage'),
    dismissAlertBtn: document.getElementById('dismissAlertBtn'),
    ctrlPlayBtn: document.getElementById('ctrlPlayBtn'),
    ctrlPauseBtn: document.getElementById('ctrlPauseBtn'),
    ctrlCancelBtn: document.getElementById('ctrlCancelBtn'),
    ctrlFocusBtn: document.getElementById('ctrlFocusBtn'),
    controlDeckCountPill: document.getElementById('controlDeckCountPill'),
    deckNewTileBtn: document.getElementById('deckNewTileBtn'),
    controlQuickDeckGrid: document.getElementById('controlQuickDeckGrid'),
    routineTemplateChips: Array.from(document.querySelectorAll('[data-routine-template]')),
    cancelWastePrompt: document.getElementById('cancelWastePrompt'),
    quickWasteSkipBtn: document.getElementById('quickWasteSkipBtn'),
    quickWasteMetersInput: document.getElementById('quickWasteMetersInput'),
    quickWasteNotesInput: document.getElementById('quickWasteNotesInput'),
    quickWasteSaveBtn: document.getElementById('quickWasteSaveBtn'),
    wasteReasonButtons: Array.from(document.querySelectorAll('[data-waste-reason]')),
    autoCaptureToggle: document.getElementById('autoCaptureToggle'),
    captureScreenshotBtn: document.getElementById('captureScreenshotBtn'),
    screenshotImg: document.getElementById('screenshotImg'),
    screenshotEmpty: document.getElementById('screenshotEmpty'),
    screenshotMeta: document.getElementById('screenshotMeta'),
    ctrlJobTitle: document.getElementById('ctrlJobTitle'),
    ctrlLastAction: document.getElementById('ctrlLastAction'),
    healthHeartbeatText: document.getElementById('healthHeartbeatText'),
    healthUptimeText: document.getElementById('healthUptimeText'),

    // View 2: Macros & Sequences
    clickAnchorSelect: document.getElementById('clickAnchorSelect'),
    calibCards: Array.from(document.querySelectorAll('.calib-card')),
    addMacroForm: document.getElementById('addMacroForm'),
    macroLabelInput: document.getElementById('macroLabelInput'),
    macroTypeSelect: document.getElementById('macroTypeSelect'),
    macroIconSelect: document.getElementById('macroIconSelect'),
    macroColorSelect: document.getElementById('macroColorSelect'),
    macroPinnedCheckbox: document.getElementById('macroPinnedCheckbox'),
    macroHotkeyGroup: document.getElementById('macroHotkeyGroup'),
    macroHotkeyInput: document.getElementById('macroHotkeyInput'),
    macroFolderGroup: document.getElementById('macroFolderGroup'),
    macroFolderInput: document.getElementById('macroFolderInput'),
    pickMacroFolderBtn: document.getElementById('pickMacroFolderBtn'),
    macroSystemActionGroup: document.getElementById('macroSystemActionGroup'),
    macroSystemActionSelect: document.getElementById('macroSystemActionSelect'),
    macrosList: document.getElementById('macrosList'),
    seqLabelInput: document.getElementById('seqLabelInput'),
    seqIconSelect: document.getElementById('seqIconSelect'),
    seqColorSelect: document.getElementById('seqColorSelect'),
    seqPinnedCheckbox: document.getElementById('seqPinnedCheckbox'),
    seqStepTypeSelect: document.getElementById('seqStepTypeSelect'),
    seqStepDelayLabel: document.getElementById('seqStepDelayLabel'),
    seqLaunchHint: document.getElementById('seqLaunchHint'),
    seqStepTargetWrap: document.getElementById('seqStepTargetWrap'),
    seqStepTargetSelect: document.getElementById('seqStepTargetSelect'),
    seqStepTargetInput: document.getElementById('seqStepTargetInput'),
    seqStepDelayInput: document.getElementById('seqStepDelayInput'),
    addSeqStepBtn: document.getElementById('addSeqStepBtn'),
    seqDraftSteps: document.getElementById('seqDraftSteps'),
    clearSeqDraftBtn: document.getElementById('clearSeqDraftBtn'),
    saveSequenceBtn: document.getElementById('saveSequenceBtn'),
    sequencesList: document.getElementById('sequencesList'),

    // View 3: Telemetry & Watchdog
    refreshTelemetryBtn: document.getElementById('refreshTelemetryBtn'),
    exportReaBtn: document.getElementById('exportReaBtn'),
    teleJobLabel: document.getElementById('teleJobLabel'),
    teleStatusPill: document.getElementById('teleStatusPill'),
    teleProgressText: document.getElementById('teleProgressText'),
    teleProgressBar: document.getElementById('teleProgressBar'),
    inkBreakdownGrid: document.getElementById('inkBreakdownGrid'),
    telemetrySummary: document.getElementById('telemetrySummary'),
    teleRipPresetSelect: document.getElementById('teleRipPresetSelect'),
    detectRipWindowsBtn: document.getElementById('detectRipWindowsBtn'),
    detectRipResultsBox: document.getElementById('detectRipResultsBox'),
    telemetryEnabledCheckbox: document.getElementById('telemetryEnabledCheckbox'),
    logFolderInput: document.getElementById('logFolderInput'),
    pickLogFolderBtn: document.getElementById('pickLogFolderBtn'),
    clearLogFolderBtn: document.getElementById('clearLogFolderBtn'),
    telemetryRulesForm: document.getElementById('telemetryRulesForm'),
    inkRegexInput: document.getElementById('inkRegexInput'),
    metersRegexInput: document.getElementById('metersRegexInput'),
    progressRegexInput: document.getElementById('progressRegexInput'),
    resetTelemetryRulesBtn: document.getElementById('resetTelemetryRulesBtn'),
    watchdogEnabledCheckbox: document.getElementById('watchdogEnabledCheckbox'),
    watchdogForm: document.getElementById('watchdogForm'),
    watchdogKeywordsInput: document.getElementById('watchdogKeywordsInput'),
    checkPopupsBtn: document.getElementById('checkPopupsBtn'),
    webcamForm: document.getElementById('webcamForm'),
    webcamUrlInput: document.getElementById('webcamUrlInput'),

    // View 4: Maintenance & Audit
    maintLastCleanText: document.getElementById('maintLastCleanText'),
    maintStatusPill: document.getElementById('maintStatusPill'),
    kpiMetersToday: document.getElementById('kpiMetersToday'),
    kpiMetersTotal: document.getElementById('kpiMetersTotal'),
    kpiHoursToday: document.getElementById('kpiHoursToday'),
    kpiIdleMins: document.getElementById('kpiIdleMins'),
    runCleaningBtn: document.getElementById('runCleaningBtn'),
    registerCleaningBtn: document.getElementById('registerCleaningBtn'),
    maintenanceConfigForm: document.getElementById('maintenanceConfigForm'),
    maintMacroSelect: document.getElementById('maintMacroSelect'),
    maintIntervalInput: document.getElementById('maintIntervalInput'),
    logMetersForm: document.getElementById('logMetersForm'),
    addMetersInput: document.getElementById('addMetersInput'),
    loadedRollMeta: document.getElementById('loadedRollMeta'),
    loadedRollStatusPill: document.getElementById('loadedRollStatusPill'),
    loadedRollProgressBar: document.getElementById('loadedRollProgressBar'),
    loadedRollForm: document.getElementById('loadedRollForm'),
    rollMediaInput: document.getElementById('rollMediaInput'),
    rollWidthInput: document.getElementById('rollWidthInput'),
    rollTotalInput: document.getElementById('rollTotalInput'),
    rollRemainingInput: document.getElementById('rollRemainingInput'),
    rollLowAlertInput: document.getElementById('rollLowAlertInput'),
    rollSub1Btn: document.getElementById('rollSub1Btn'),
    rollSub5Btn: document.getElementById('rollSub5Btn'),
    rollResetFullBtn: document.getElementById('rollResetFullBtn'),
    shiftChecklistForm: document.getElementById('shiftChecklistForm'),
    shiftTypeSelect: document.getElementById('shiftTypeSelect'),
    shiftOperatorInput: document.getElementById('shiftOperatorInput'),
    chkNozzle: document.getElementById('chkNozzle'),
    chkCapping: document.getElementById('chkCapping'),
    chkInk: document.getElementById('chkInk'),
    chkMedia: document.getElementById('chkMedia'),
    shiftNotesInput: document.getElementById('shiftNotesInput'),
    shiftOpeningPill: document.getElementById('shiftOpeningPill'),
    shiftClosingPill: document.getElementById('shiftClosingPill'),
    shiftChecklistMeta: document.getElementById('shiftChecklistMeta'),
    shiftHistoryList: document.getElementById('shiftHistoryList'),
    kpiWasteToday: document.getElementById('kpiWasteToday'),
    kpiWasteCountToday: document.getElementById('kpiWasteCountToday'),
    kpiWasteMonth: document.getElementById('kpiWasteMonth'),
    kpiWasteTopReason: document.getElementById('kpiWasteTopReason'),
    wasteForm: document.getElementById('wasteForm'),
    wasteReasonSelect: document.getElementById('wasteReasonSelect'),
    wasteMetersInput: document.getElementById('wasteMetersInput'),
    wasteNotesInput: document.getElementById('wasteNotesInput'),
    wasteList: document.getElementById('wasteList'),
    clearWasteBtn: document.getElementById('clearWasteBtn'),
    voiceTtsCheckbox: document.getElementById('voiceTtsCheckbox'),
    testTtsBtn: document.getElementById('testTtsBtn'),
    auditCountPill: document.getElementById('auditCountPill'),
    clearAuditBtn: document.getElementById('clearAuditBtn'),
    auditTableBody: document.getElementById('auditTableBody'),
    logsCountPill: document.getElementById('logsCountPill'),
    clearLogsBtn: document.getElementById('clearLogsBtn'),
    logsContainer: document.getElementById('logsContainer'),

    // View 5: Hardware Audit
    hardwareUsageForm: document.getElementById('hardwareUsageForm'),
    pcUsageRoleSelect: document.getElementById('pcUsageRoleSelect'),
    pcUsageNotesInput: document.getElementById('pcUsageNotesInput'),
    saveHardwareUsageBtn: document.getElementById('saveHardwareUsageBtn'),
    modArtQueueCheckbox: document.getElementById('modArtQueueCheckbox'),
    modRipControlCheckbox: document.getElementById('modRipControlCheckbox'),
    modLanServerCheckbox: document.getElementById('modLanServerCheckbox'),
    saveModulesBtn: document.getElementById('saveModulesBtn'),
    settingsSubTabs: document.getElementById('settingsSubTabs'),
    settingsWorkerProfileSelect: document.getElementById('settingsWorkerProfileSelect'),
    allowRemotePcExplorerCheckbox: document.getElementById('allowRemotePcExplorerCheckbox'),
    settingsResourceSummary: document.getElementById('settingsResourceSummary'),
    savePerformancePermsBtn: document.getElementById('savePerformancePermsBtn'),
    remotePcExplorerCard: document.getElementById('remotePcExplorerCard'),
    remotePcFsTargetSelect: document.getElementById('remotePcFsTargetSelect'),
    remotePcFsConnectBtn: document.getElementById('remotePcFsConnectBtn'),
    remotePcFsStatusPill: document.getElementById('remotePcFsStatusPill'),
    remotePcFsDrivesBar: document.getElementById('remotePcFsDrivesBar'),
    remotePcFsUpBtn: document.getElementById('remotePcFsUpBtn'),
    remotePcFsBreadcrumbs: document.getElementById('remotePcFsBreadcrumbs'),
    remotePcFsPathText: document.getElementById('remotePcFsPathText'),
    remotePcFsRefreshBtn: document.getElementById('remotePcFsRefreshBtn'),
    remotePcFsDropZone: document.getElementById('remotePcFsDropZone'),
    remotePcFsSendQuickBtn: document.getElementById('remotePcFsSendQuickBtn'),
    remotePcFsTransferBar: document.getElementById('remotePcFsTransferBar'),
    remotePcFsTransferLabel: document.getElementById('remotePcFsTransferLabel'),
    remotePcFsTransferMeta: document.getElementById('remotePcFsTransferMeta'),
    remotePcFsTransferPct: document.getElementById('remotePcFsTransferPct'),
    remotePcFsTransferFill: document.getElementById('remotePcFsTransferFill'),
    remotePcFsTransferCancelBtn: document.getElementById('remotePcFsTransferCancelBtn'),
    remotePcFsSearchInput: document.getElementById('remotePcFsSearchInput'),
    remotePcFsTypeFilter: document.getElementById('remotePcFsTypeFilter'),
    remotePcFsSortSelect: document.getElementById('remotePcFsSortSelect'),
    remotePcFsGroupSelect: document.getElementById('remotePcFsGroupSelect'),
    remotePcFsCopyBtn: document.getElementById('remotePcFsCopyBtn'),
    remotePcFsCutBtn: document.getElementById('remotePcFsCutBtn'),
    remotePcFsPasteBtn: document.getElementById('remotePcFsPasteBtn'),
    remotePcFsNameInput: document.getElementById('remotePcFsNameInput'),
    remotePcFsMkdirBtn: document.getElementById('remotePcFsMkdirBtn'),
    remotePcFsRenameBtn: document.getElementById('remotePcFsRenameBtn'),
    remotePcFsUploadBtn: document.getElementById('remotePcFsUploadBtn'),
    remotePcFsDownloadBtn: document.getElementById('remotePcFsDownloadBtn'),
    remotePcFsOpenBtn: document.getElementById('remotePcFsOpenBtn'),
    remotePcFsDeleteBtn: document.getElementById('remotePcFsDeleteBtn'),
    remotePcFsList: document.getElementById('remotePcFsList'),
    remotePcFsPreviewPane: document.getElementById('remotePcFsPreviewPane'),
    ripOnlyEls: Array.from(document.querySelectorAll('.rip-only-ui')),
    hwChangeBanner: document.getElementById('hwChangeBanner'),
    hwChangeSummaryText: document.getElementById('hwChangeSummaryText'),
    hwChangeList: document.getElementById('hwChangeList'),
    hwAiReviewBanner: document.getElementById('hwAiReviewBanner'),
    hwCollectorsRow: document.getElementById('hwCollectorsRow'),
    scanHardwareBtn: document.getElementById('scanHardwareBtn'),
    runSafeCleanupBtn: document.getElementById('runSafeCleanupBtn'),
    hwCleanupResultBanner: document.getElementById('hwCleanupResultBanner'),
    hwCleanupResultText: document.getElementById('hwCleanupResultText'),
    uploadHardwareBtn: document.getElementById('uploadHardwareBtn'),
    copyHardwareReportBtn: document.getElementById('copyHardwareReportBtn'),
    hwScoreRing: document.getElementById('hwScoreRing'),
    hwScoreValue: document.getElementById('hwScoreValue'),
    hwGradeBadge: document.getElementById('hwGradeBadge'),
    hwSummaryText: document.getElementById('hwSummaryText'),
    hwMetaText: document.getElementById('hwMetaText'),
    hwComponentsGrid: document.getElementById('hwComponentsGrid'),
    hwRecsCountPill: document.getElementById('hwRecsCountPill'),
    hwRecommendationsList: document.getElementById('hwRecommendationsList'),
    hwHistoryCountPill: document.getElementById('hwHistoryCountPill'),
    hwHistoryList: document.getElementById('hwHistoryList'),

    // View 5.5: Network, SMB Drives & Approved Packages
    viewModeSelect: document.getElementById('viewModeSelect'),
    sidebarGoogleRoleHint: document.getElementById('sidebarGoogleRoleHint'),
    refreshNetworkBtn: document.getElementById('refreshNetworkBtn'),
    freeLettersPill: document.getElementById('freeLettersPill'),
    openShortcutFolderBtn: document.getElementById('openShortcutFolderBtn'),
    smbQuickMountBar: document.getElementById('smbQuickMountBar'),
    smbLettersHint: document.getElementById('smbLettersHint'),
    smbQuickPeersRow: document.getElementById('smbQuickPeersRow'),
    netTailscalePill: document.getElementById('netTailscalePill'),
    netTailscaleIp: document.getElementById('netTailscaleIp'),
    netTailscaleMeta: document.getElementById('netTailscaleMeta'),
    netLanIp: document.getElementById('netLanIp'),
    netHostnameLabel: document.getElementById('netHostnameLabel'),
    netCpuValue: document.getElementById('netCpuValue'),
    netCpuMeta: document.getElementById('netCpuMeta'),
    netRamValue: document.getElementById('netRamValue'),
    netRamMeta: document.getElementById('netRamMeta'),
    netDiskValue: document.getElementById('netDiskValue'),
    netDiskMeta: document.getElementById('netDiskMeta'),
    smbCountPill: document.getElementById('smbCountPill'),
    smbMountForm: document.getElementById('smbMountForm'),
    smbLetterSelect: document.getElementById('smbLetterSelect'),
    smbUncInput: document.getElementById('smbUncInput'),
    smbLabelInput: document.getElementById('smbLabelInput'),
    smbUserInput: document.getElementById('smbUserInput'),
    smbPassInput: document.getElementById('smbPassInput'),
    smbAutoMountCheckbox: document.getElementById('smbAutoMountCheckbox'),
    saveSmbMountBtn: document.getElementById('saveSmbMountBtn'),
    smbMountsList: document.getElementById('smbMountsList'),
    cloudSharesCountPill: document.getElementById('cloudSharesCountPill'),
    shareLocalFolderBtn: document.getElementById('shareLocalFolderBtn'),
    shareLocalFolderPanel: document.getElementById('shareLocalFolderPanel'),
    shareLocalFolderInput: document.getElementById('shareLocalFolderInput'),
    pickShareLocalFolderBtn: document.getElementById('pickShareLocalFolderBtn'),
    shareLocalNameInput: document.getElementById('shareLocalNameInput'),
    shareLocalLetterSelect: document.getElementById('shareLocalLetterSelect'),
    cancelShareLocalFolderBtn: document.getElementById('cancelShareLocalFolderBtn'),
    submitShareLocalFolderBtn: document.getElementById('submitShareLocalFolderBtn'),
    mountAllCloudSharesBtn: document.getElementById('mountAllCloudSharesBtn'),
    cloudSharesList: document.getElementById('cloudSharesList'),
    gatewayStatusText: document.getElementById('gatewayStatusText'),
    rcloneStatusPill: document.getElementById('rcloneStatusPill'),
    toggleGatewayBtn: document.getElementById('toggleGatewayBtn'),
    mountRcloneDriveBtn: document.getElementById('mountRcloneDriveBtn'),
    unmountRcloneDriveBtn: document.getElementById('unmountRcloneDriveBtn'),
    openRemoteConsoleBtn: document.getElementById('openRemoteConsoleBtn'),
    gatewayOpenConsoleBtn: document.getElementById('gatewayOpenConsoleBtn'),
    remoteConsoleCard: document.getElementById('remoteConsoleCard'),
    pcIdentityModalOverlay: document.getElementById('pcIdentityModalOverlay'),
    closePcIdentityModalBtn: document.getElementById('closePcIdentityModalBtn'),
    cancelPcIdentityBtn: document.getElementById('cancelPcIdentityBtn'),
    pcIdentityForm: document.getElementById('pcIdentityForm'),
    idTeamMemberSelect: document.getElementById('idTeamMemberSelect'),
    idOperatorNameInput: document.getElementById('idOperatorNameInput'),
    idDeviceNameInput: document.getElementById('idDeviceNameInput'),
    idUsageRoleSelect: document.getElementById('idUsageRoleSelect'),
    savePcIdentityBtn: document.getElementById('savePcIdentityBtn'),
    fleetEvidenceModalOverlay: document.getElementById('fleetEvidenceModalOverlay'),
    fleetEvidenceModalTitle: document.getElementById('fleetEvidenceModalTitle'),
    fleetEvidenceModalMeta: document.getElementById('fleetEvidenceModalMeta'),
    fleetEvidenceStatusPill: document.getElementById('fleetEvidenceStatusPill'),
    fleetEvidenceModeSelect: document.getElementById('fleetEvidenceModeSelect'),
    fleetEvidenceLiveToggle: document.getElementById('fleetEvidenceLiveToggle'),
    fleetEvidenceDownloadBtn: document.getElementById('fleetEvidenceDownloadBtn'),
    fleetEvidenceRetryBtn: document.getElementById('fleetEvidenceRetryBtn'),
    closeFleetEvidenceModalBtn: document.getElementById('closeFleetEvidenceModalBtn'),
    fleetEvidenceEmpty: document.getElementById('fleetEvidenceEmpty'),
    fleetEvidenceImg: document.getElementById('fleetEvidenceImg'),
    fleetEvidenceDiagBox: document.getElementById('fleetEvidenceDiagBox'),
    runDiskPreflightBtn: document.getElementById('runDiskPreflightBtn'),
    repairDisksBtn: document.getElementById('repairDisksBtn'),
    diskPreflightGrid: document.getElementById('diskPreflightGrid'),
    fleetMessagesCountPill: document.getElementById('fleetMessagesCountPill'),
    fleetMsgForm: document.getElementById('fleetMsgForm'),
    fleetMsgPrioritySelect: document.getElementById('fleetMsgPrioritySelect'),
    fleetMsgInput: document.getElementById('fleetMsgInput'),
    sendFleetMsgBtn: document.getElementById('sendFleetMsgBtn'),
    fleetMessagesList: document.getElementById('fleetMessagesList'),
    quickItHelpBtn: document.getElementById('quickItHelpBtn'),
    addHotFolderBtn: document.getElementById('addHotFolderBtn'),
    hotFoldersList: document.getElementById('hotFoldersList'),
    ripCleanStatusPill: document.getElementById('ripCleanStatusPill'),
    ripDirInput: document.getElementById('ripDirInput'),
    ripMaxDaysInput: document.getElementById('ripMaxDaysInput'),
    pickRipDirBtn: document.getElementById('pickRipDirBtn'),
    scanStaleRipsBtn: document.getElementById('scanStaleRipsBtn'),
    cleanStaleRipsBtn: document.getElementById('cleanStaleRipsBtn'),
    backupSrcInput: document.getElementById('backupSrcInput'),
    backupDstInput: document.getElementById('backupDstInput'),
    pickBackupSrcBtn: document.getElementById('pickBackupSrcBtn'),
    pickBackupDstBtn: document.getElementById('pickBackupDstBtn'),
    runDesignBackupBtn: document.getElementById('runDesignBackupBtn'),
    ripBackupResultOutput: document.getElementById('ripBackupResultOutput'),
    remotePkgQueuePill: document.getElementById('remotePkgQueuePill'),
    wingetStatusPill: document.getElementById('wingetStatusPill'),
    approvedPackagesGrid: document.getElementById('approvedPackagesGrid'),
    pkgInstallOutput: document.getElementById('pkgInstallOutput'),
    remoteOfficeForm: document.getElementById('remoteOfficeForm'),
    autoConnectTailscaleBtn: document.getElementById('autoConnectTailscaleBtn'),
    remoteOfficePinForm: document.getElementById('remoteOfficePinForm'),
    remoteOfficePinInput: document.getElementById('remoteOfficePinInput'),
    connectRemoteOfficePinBtn: document.getElementById('connectRemoteOfficePinBtn'),
    remoteOfficeStatusPill: document.getElementById('remoteOfficeStatusPill'),
    remoteCorpEmailInput: document.getElementById('remoteCorpEmailInput'),
    remoteAuthKeyInput: document.getElementById('remoteAuthKeyInput'),
    copyCorpEmailBtn: document.getElementById('copyCorpEmailBtn'),
    connectRemoteOfficeBtn: document.getElementById('connectRemoteOfficeBtn'),
    remoteOfficeFeedback: document.getElementById('remoteOfficeFeedback'),

    // View 6: Settings
    settingsVersionLabel: document.getElementById('settingsVersionLabel'),
    aboutVersionLabel: document.getElementById('aboutVersionLabel'),
    aboutWebsiteLink: document.getElementById('aboutWebsiteLink'),
    aboutCreditLink: document.getElementById('aboutCreditLink'),
    aboutGithubLink: document.getElementById('aboutGithubLink'),
    autoSwitchProfileCheckbox: document.getElementById('autoSwitchProfileCheckbox'),
    printerIdPill: document.getElementById('printerIdPill'),
    identityForm: document.getElementById('identityForm'),
    deviceNameInput: document.getElementById('deviceNameInput'),
    printerNameInput: document.getElementById('printerNameInput'),
    quickSetupForm: document.getElementById('quickSetupForm'),
    quickSetupInput: document.getElementById('quickSetupInput'),
    applySetupBtn: document.getElementById('applySetupBtn'),
    startQrConnectBtn: document.getElementById('startQrConnectBtn'),
    connectGoogleBtn: document.getElementById('connectGoogleBtn'),
    unlinkLocalBtn: document.getElementById('unlinkLocalBtn'),
    qrConnectPanel: document.getElementById('qrConnectPanel'),
    qrSvgContainer: document.getElementById('qrSvgContainer'),
    qrShortCodeText: document.getElementById('qrShortCodeText'),
    qrConnectStatusText: document.getElementById('qrConnectStatusText'),
    copyQrLinkBtn: document.getElementById('copyQrLinkBtn'),
    cancelQrConnectBtn: document.getElementById('cancelQrConnectBtn'),
    customSupabaseForm: document.getElementById('customSupabaseForm'),
    supabaseUrlInput: document.getElementById('supabaseUrlInput'),
    supabaseKeyInput: document.getElementById('supabaseKeyInput'),
    saveCustomSupabaseBtn: document.getElementById('saveCustomSupabaseBtn'),
    printerTargetSelect: document.getElementById('printerTargetSelect'),
    programProfileSelect: document.getElementById('programProfileSelect'),
    programProfileNameInput: document.getElementById('programProfileNameInput'),
    createProgramProfileBtn: document.getElementById('createProgramProfileBtn'),
    deleteProgramProfileBtn: document.getElementById('deleteProgramProfileBtn'),
    programProfileHint: document.getElementById('programProfileHint'),
    detectWindowsBtn: document.getElementById('detectWindowsBtn'),
    ripPresetForm: document.getElementById('ripPresetForm'),
    ripPresetSelect: document.getElementById('ripPresetSelect'),
    applyRipPresetBtn: document.getElementById('applyRipPresetBtn'),
    targetProfileSummary: document.getElementById('targetProfileSummary'),
    windowsPickerPanel: document.getElementById('windowsPickerPanel'),
    closeWindowsPickerBtn: document.getElementById('closeWindowsPickerBtn'),
    windowsList: document.getElementById('windowsList'),
    letopSettingsForm: document.getElementById('letopSettingsForm'),
    processNameInput: document.getElementById('processNameInput'),
    windowMatchInput: document.getElementById('windowMatchInput'),
    classNameInput: document.getElementById('classNameInput'),
    exePathInput: document.getElementById('exePathInput'),
    browseExeBtn: document.getElementById('browseExeBtn'),
    autoLaunchCheckbox: document.getElementById('autoLaunchCheckbox'),
    soundOnCommandCheckbox: document.getElementById('soundOnCommandCheckbox'),
    handsFreeForm: document.getElementById('handsFreeForm'),
    handsFreeEnabledCheckbox: document.getElementById('handsFreeEnabledCheckbox'),
    hfPauseInput: document.getElementById('hfPauseInput'),
    hfPlayInput: document.getElementById('hfPlayInput'),
    hfCaptureInput: document.getElementById('hfCaptureInput'),
    hfFocusInput: document.getElementById('hfFocusInput'),
    hfCooldownInput: document.getElementById('hfCooldownInput'),
    handsFreeStatusPill: document.getElementById('handsFreeStatusPill'),
    handsFreeStatusText: document.getElementById('handsFreeStatusText'),
    hfCaptureButtons: Array.from(document.querySelectorAll('[data-hf-capture]')),
    checkUpdatesBtn: document.getElementById('checkUpdatesBtn'),
    forceRestartUpdateBtn: document.getElementById('forceRestartUpdateBtn'),
    installUpdateBtn: document.getElementById('installUpdateBtn'),
    updateBanner: document.getElementById('updateBanner'),
    updateBannerText: document.getElementById('updateBannerText'),
    updateProgressTrack: document.getElementById('updateProgressTrack'),
    updateProgressBar: document.getElementById('updateProgressBar'),
    exportProfileBtn: document.getElementById('exportProfileBtn'),
    importProfileBtn: document.getElementById('importProfileBtn'),
    exportFullBackupBtn: document.getElementById('exportFullBackupBtn'),
    importFullBackupBtn: document.getElementById('importFullBackupBtn'),
    testE2eBtn: document.getElementById('testE2eBtn'),
    runDiagnosticsBtn: document.getElementById('runDiagnosticsBtn'),
    diagnosticsOutput: document.getElementById('diagnosticsOutput'),

    // LAN Backup
    lanServerStatusPill: document.getElementById('lanServerStatusPill'),
    lanServerEnabledCheckbox: document.getElementById('lanServerEnabledCheckbox'),
    lanIpsInput: document.getElementById('lanIpsInput'),
    lanPortInput: document.getElementById('lanPortInput'),
    lanTokenInput: document.getElementById('lanTokenInput'),
    toggleLanTokenBtn: document.getElementById('toggleLanTokenBtn'),
    copyLanTokenBtn: document.getElementById('copyLanTokenBtn'),
    regenerateLanTokenBtn: document.getElementById('regenerateLanTokenBtn'),
    lanSyncHint: document.getElementById('lanSyncHint'),
    lanQrPanel: document.getElementById('lanQrPanel'),
    lanQrSvgContainer: document.getElementById('lanQrSvgContainer'),
    lanQrUriText: document.getElementById('lanQrUriText'),

    // Support Modal
    supportModalOverlay: document.getElementById('supportModalOverlay'),
    supportTicketForm: document.getElementById('supportTicketForm'),
    supportCategorySelect: document.getElementById('supportCategorySelect'),
    supportSeveritySelect: document.getElementById('supportSeveritySelect'),
    supportTitleInput: document.getElementById('supportTitleInput'),
    supportDescInput: document.getElementById('supportDescInput'),
    supportReporterInput: document.getElementById('supportReporterInput'),
    supportIncludeShotCheckbox: document.getElementById('supportIncludeShotCheckbox'),
    submitSupportTicketBtn: document.getElementById('submitSupportTicketBtn'),
    closeSupportModalBtn: document.getElementById('closeSupportModalBtn'),
    cancelSupportModalBtn: document.getElementById('cancelSupportModalBtn'),

    // Quick Tile Modal (+ Botón)
    quickTileModalOverlay: document.getElementById('quickTileModalOverlay'),
    closeQuickTileModalBtn: document.getElementById('closeQuickTileModalBtn'),
    cancelQuickTileModalBtn: document.getElementById('cancelQuickTileModalBtn'),
    quickTileForm: document.getElementById('quickTileForm'),
    qtLabelInput: document.getElementById('qtLabelInput'),
    qtTypeSelect: document.getElementById('qtTypeSelect'),
    qtIconPicker: document.getElementById('qtIconPicker'),
    qtColorPicker: document.getElementById('qtColorPicker'),
    qtHotkeyGroup: document.getElementById('qtHotkeyGroup'),
    qtHotkeyInput: document.getElementById('qtHotkeyInput'),
    qtFolderGroup: document.getElementById('qtFolderGroup'),
    qtFolderInput: document.getElementById('qtFolderInput'),
    qtPickFolderBtn: document.getElementById('qtPickFolderBtn'),
    qtSystemActionGroup: document.getElementById('qtSystemActionGroup'),
    qtSystemActionSelect: document.getElementById('qtSystemActionSelect'),
    qtClickHint: document.getElementById('qtClickHint'),
    qtPinnedCheckbox: document.getElementById('qtPinnedCheckbox'),
    qtSaveAndCalibBtn: document.getElementById('qtSaveAndCalibBtn'),
    qtSaveBtn: document.getElementById('qtSaveBtn'),

    // Quick QR Modal
    quickQrModalOverlay: document.getElementById('quickQrModalOverlay'),
    closeQuickQrModalBtn: document.getElementById('closeQuickQrModalBtn'),
    quickQrGenBtn: document.getElementById('quickQrGenBtn'),
    quickQrTallerFrame: document.getElementById('quickQrTallerFrame'),
    quickQrShortCode: document.getElementById('quickQrShortCode'),
    quickQrTallerStatus: document.getElementById('quickQrTallerStatus'),
    quickQrCopyBtn: document.getElementById('quickQrCopyBtn'),
    quickQrLanPill: document.getElementById('quickQrLanPill'),
    quickQrLanFrame: document.getElementById('quickQrLanFrame'),
    quickQrLanUri: document.getElementById('quickQrLanUri'),
  };

  const ctrlKeyEls = Object.fromEntries(
    ['play', 'pause_resume', 'cancel'].map((key) => [
      key,
      {
        btn: document.querySelector(`[data-ctrl-key="${key}"]`),
        meta: document.querySelector(`[data-ctrl-status="${key}"]`),
      },
    ])
  );
  const inkChannelEls = Object.fromEntries(
    ['C', 'M', 'Y', 'K', 'W'].map((ch) => [
      ch,
      els.inkBreakdownGrid ? els.inkBreakdownGrid.querySelector(`[data-ink="${ch}"]`) : null,
    ])
  );

  let appState = null;
  let activeView = 'control';
  let printerToolsExpanded = false;
  let initialPrinterRoleChecked = false;
  const PRINTER_ONLY_VIEWS = new Set(['control', 'daily-print', 'macros', 'telemetry', 'maintenance']);
  function isPrinterStationUsageRole(role) {
    return role === 'impresion_rip' || role === 'corte_cnc_laser';
  }
  function isRipModuleActive() {
    if (appState?.activeModules && typeof appState.activeModules.rip_control === 'boolean') {
      return appState.activeModules.rip_control;
    }
    return Boolean(appState?.config?.ripModuleEnabled) || isPrinterStationUsageRole(appState?.config?.pcUsageRole);
  }
  function isArtQueueModuleActive() {
    if (appState?.activeModules && typeof appState.activeModules.art_queue === 'boolean') {
      return appState.activeModules.art_queue;
    }
    return appState?.config?.artQueueEnabled !== false;
  }
  let activeViewMode = (() => {
    try {
      const saved = String(localStorage.getItem('vc_view_mode') || '').trim().toLowerCase();
      return VIEW_MODES[saved] ? saved : 'admin';
    } catch {
      return 'admin';
    }
  })();
  let lastRenderedScreenshotAt = null;
  const renderMemo = {};
  let activeCalibrationTarget = null;
  let countdownTimerId = null;
  let toastTimeoutId = null;
  let formDirty = false;
  let draftSequenceSteps = [];
  let selectedQuickWasteReason = 'cabezal_tapado';
  let activeHfCaptureCleanup = null;
  let autoCaptureIntervalId = null;
  let autoCaptureInFlight = false;
  let qtSelectedIcon = 'zap';
  let qtSelectedColor = 'cyan';
  let activePosSuiteRoute = '/operaciones/pos';
  let activeAdminSuiteRoute = '/operaciones/finanzas';
  let suiteEmbedResizeObserver = null;
  let suiteEmbedSyncRaf = null;
  let operatorLocked = (() => {
    try {
      return localStorage.getItem('vc_operator_locked') === '1';
    } catch {
      return false;
    }
  })();

  function hasRenderChanged(key, sig) {
    if (renderMemo[key] === sig) return false;
    renderMemo[key] = sig;
    return true;
  }

  function showToast(message, kind = 'info') {
    if (!message) return;
    if (toastTimeoutId) clearTimeout(toastTimeoutId);
    els.toastBanner.textContent = message;
    els.toastBanner.className = `toast-banner toast-${kind}`;
    toastTimeoutId = setTimeout(() => {
      els.toastBanner.classList.add('hidden');
    }, 5000);
  }

  function speakText(text) {
    if (!text || typeof window.speechSynthesis === 'undefined') return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(String(text));
      utter.lang = 'es-ES';
      utter.rate = 1.05;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore TTS runtime errors
    }
  }

  function isAutoCaptureActive() {
    return Boolean(els.autoCaptureToggle?.checked) && activeView === 'control' && !document.hidden;
  }

  function syncAutoCaptureTimer() {
    if (autoCaptureIntervalId) {
      clearInterval(autoCaptureIntervalId);
      autoCaptureIntervalId = null;
    }
    if (!isAutoCaptureActive()) return;
    autoCaptureIntervalId = setInterval(async () => {
      if (!isAutoCaptureActive() || autoCaptureInFlight) return;
      autoCaptureInFlight = true;
      try {
        const res = await window.letopBridge.captureScreenshot();
        if (res?.state) renderState(res.state);
      } catch {
        // Ignore transient auto-capture failures
      } finally {
        autoCaptureInFlight = false;
      }
    }, 6000);
  }

  function getAllowedViewModesFromState(state = appState) {
    const allowed = state?.config?.googleProfile?.allowedViewModes;
    return Array.isArray(allowed) && allowed.length ? allowed : null;
  }

  function applyViewMode(modeKey, { switchToDefault = false } = {}) {
    const allowedModes = getAllowedViewModesFromState();
    let candidate = VIEW_MODES[modeKey] ? modeKey : 'admin';
    if (allowedModes && !allowedModes.includes(candidate)) {
      candidate = VIEW_MODES[appState?.config?.googleProfile?.defaultViewMode]
        ? appState.config.googleProfile.defaultViewMode
        : (VIEW_MODES[allowedModes[0]] ? allowedModes[0] : 'taller');
    }
    const clean = candidate;
    activeViewMode = clean;
    try {
      localStorage.setItem('vc_view_mode', clean);
    } catch {
      // Ignore storage failures
    }
    const modeCfg = VIEW_MODES[clean];
    const allowed = new Set(modeCfg.views);
    const ripActive = isRipModuleActive();
    const artQueueActive = isArtQueueModuleActive();
    if (els.viewModeSelect && els.viewModeSelect.value !== clean) {
      els.viewModeSelect.value = clean;
    }
    if (els.togglePrinterToolsBtn) {
      els.togglePrinterToolsBtn.classList.add('hidden');
      els.togglePrinterToolsBtn.setAttribute('aria-expanded', String(ripActive));
    }
    for (const el of els.ripOnlyEls || []) {
      el.classList.toggle('hidden', !ripActive);
    }
    if (els.sidebarModulesSummary) {
      const activeParts = ['Núcleo'];
      if (artQueueActive) activeParts.push('Artes WebP');
      if (ripActive) activeParts.push('RIP');
      if (appState?.activeModules?.lan_server || appState?.config?.lanServerEnabled) activeParts.push('LAN');
      els.sidebarModulesSummary.textContent = `Módulos: ${activeParts.join(' · ')}`;
    }
    for (const btn of els.navItems) {
      const v = btn.dataset.view;
      const blockedByModule = (!ripActive && PRINTER_ONLY_VIEWS.has(v)) || (!artQueueActive && v === 'art-queue');
      const visible = allowed.has(v) && !blockedByModule;
      btn.classList.toggle('hidden', !visible);
      btn.setAttribute('aria-hidden', String(!visible));
    }
    for (const groupEl of els.navGroups) {
      const hasVisible = Array.from(groupEl.querySelectorAll('.nav-item')).some(
        (btn) => !btn.classList.contains('hidden')
      );
      groupEl.classList.toggle('hidden', !hasVisible);
    }
    const currentViewBlocked = (!ripActive && PRINTER_ONLY_VIEWS.has(activeView)) || (!artQueueActive && activeView === 'art-queue');
    if (switchToDefault || !allowed.has(activeView) || currentViewBlocked) {
      let fallbackView = modeCfg.defaultView;
      if ((!ripActive && PRINTER_ONLY_VIEWS.has(fallbackView)) || (!artQueueActive && fallbackView === 'art-queue')) {
        fallbackView = artQueueActive && allowed.has('art-queue')
          ? 'art-queue'
          : (allowed.has('work-orders') ? 'work-orders' : 'network');
      }
      setActiveView(fallbackView);
    }
  }

  function setActiveView(viewId) {
    activeView = viewId;
    for (const btn of els.navItems) {
      const isMatch = btn.dataset.view === viewId;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-selected', String(isMatch));
    }
    for (const pane of els.viewPanes) {
      pane.classList.toggle('active', pane.id === `view-${viewId}`);
    }
    syncAutoCaptureTimer();
    if (viewId !== 'fleet-tower' && typeof stopVideoWall === 'function' && videoWallActive) {
      stopVideoWall({ silent: true });
    }
    if ((viewId === 'art-queue' || viewId === 'daily-print') && typeof loadConsumablesStock === 'function') {
      void loadConsumablesStock({ forceRender: false });
    }
    if (viewId === 'tiff-studio' && window.vcTiffStudio && typeof window.vcTiffStudio.onViewActivated === 'function') {
      window.vcTiffStudio.onViewActivated();
    }
    if (viewId === 'image-enhancer' && window.vcImageEnhancer && typeof window.vcImageEnhancer.onViewActivated === 'function') {
      window.vcImageEnhancer.onViewActivated();
    }
    window.vcSwitchView = setActiveView;
    if (viewId === 'daily-print') { dailyPrintContext = null; }
    if (appState) {
      renderActiveView(appState, { forceForms: false });
      applyOperatorLockUI();
    }
    requestAnimationFrame(() => void syncDockedSuiteEmbed());
  }

  function setStatusChip(el, textEl, tone, text) {
    el.className = `status-chip status-${tone}`;
    textEl.textContent = text;
  }

  function applyOperatorLockUI() {
    if (els.operatorLockBtn) {
      els.operatorLockBtn.classList.toggle('locked', operatorLocked);
      els.operatorLockBtn.setAttribute('aria-pressed', String(operatorLocked));
      const iconPath = els.operatorLockBtn.querySelector('path');
      if (iconPath) {
        iconPath.setAttribute('d', operatorLocked ? 'M7 11V7a5 5 0 0 1 10 0v4' : 'M7 11V7a5 5 0 0 1 9.9-1');
      }
    }
    if (els.operatorLockLabel) {
      els.operatorLockLabel.textContent = operatorLocked ? 'Candado activo' : 'Modo Operador';
    }
    if (els.clearAuditBtn) els.clearAuditBtn.disabled = operatorLocked;
    if (els.clearLogsBtn) els.clearLogsBtn.disabled = operatorLocked;
    if (els.applySetupBtn) els.applySetupBtn.disabled = operatorLocked;
    if (els.quickSetupInput) els.quickSetupInput.disabled = operatorLocked;
    if (els.saveSequenceBtn) els.saveSequenceBtn.disabled = operatorLocked;
  }

  function renderSidebarAndControl(state) {
    const verText = `v${state.appVersion || '2.3.2'}`;
    els.versionPill.textContent = verText;
    if (els.settingsVersionLabel) {
      els.settingsVersionLabel.textContent = verText;
    }
    if (els.aboutVersionLabel) {
      els.aboutVersionLabel.textContent = verText;
    }
    const printerName = state.config?.deviceName || state.config?.printerName || state.machineName || 'Impresora local';
    els.sidebarPrinterName.textContent = printerName;
    els.sidebarPrinterName.title = printerName;
    els.machineSubtitle.textContent = state.config?.operatorName
      ? `${state.config.operatorName} · ${state.machineName || 'PC local'}`
      : (state.config?.deviceName || state.machineName || 'PC local');
    if (els.sidebarAssignedPersonBadge) {
      const person = String(state.config?.operatorName || '').trim();
      const roleKey = String(state.config?.pcUsageRole || '').trim();
      const teamMatch = Array.isArray(state.teamDirectory)
        ? state.teamDirectory.find((m) => m.name.toLowerCase() === person.toLowerCase())
        : null;
      const roleText = teamMatch?.roleTitle || state.pcUsageRoles?.[roleKey] || '';
      if (person) {
        els.sidebarAssignedPersonBadge.textContent = roleText ? `${person} · ${roleText}` : `Usuario: ${person}`;
        els.sidebarAssignedPersonBadge.classList.remove('hidden');
      } else {
        els.sidebarAssignedPersonBadge.textContent = 'Sin persona asignada · Pulsa ✎ para asignar';
        els.sidebarAssignedPersonBadge.classList.remove('hidden');
      }
    }
    if (!initialPrinterRoleChecked && state.config?.pcUsageRole) {
      initialPrinterRoleChecked = true;
      if (!isRipModuleActive() && PRINTER_ONLY_VIEWS.has(activeView)) {
        applyViewMode(activeViewMode, { switchToDefault: true });
      } else {
        applyViewMode(activeViewMode, { switchToDefault: false });
      }
    } else {
      applyViewMode(activeViewMode, { switchToDefault: false });
    }
    maybeAutoPromptPcIdentity(state);
    els.printerIdPill.textContent = `ID: ${state.config?.printerId || '--'}`;

    if (els.viewModeSelect) {
      const gp = state.config?.googleProfile || null;
      const allowedModes = Array.isArray(gp?.allowedViewModes) && gp.allowedViewModes.length
        ? new Set(gp.allowedViewModes)
        : null;
      for (const opt of Array.from(els.viewModeSelect.options || [])) {
        const permit = !allowedModes || allowedModes.has(opt.value);
        opt.hidden = !permit;
        opt.disabled = !permit;
      }
      const lockedSingle = Boolean(allowedModes && allowedModes.size <= 1);
      els.viewModeSelect.disabled = lockedSingle;
      els.viewModeSelect.title = gp
        ? `Rol Google (${gp.roleSummary || 'Asignado'}): ${lockedSingle ? 'vista fija por permisos.' : 'puedes alternar entre tus vistas permitidas.'}`
        : 'Cambiar modo de vista';
      if (els.sidebarGoogleRoleHint) {
        if (gp && gp.roleSummary) {
          els.sidebarGoogleRoleHint.textContent = gp.userEmail
            ? `Google: ${gp.roleSummary} (${gp.userEmail})`
            : `Google: ${gp.roleSummary}`;
          els.sidebarGoogleRoleHint.classList.remove('hidden');
        } else {
          els.sidebarGoogleRoleHint.textContent = '';
          els.sidebarGoogleRoleHint.classList.add('hidden');
        }
      }
    }

    const st = state.appStatus || state.letop || {};
    if (st.bridgeElevated) {
      els.privilegePill.textContent = 'Admin';
      els.privilegePill.className = 'pill pill-success';
    } else {
      els.privilegePill.textContent = 'Estándar';
      els.privilegePill.className = 'pill pill-neutral';
    }

    const sb = state.supabase || {};
    if (sb.state === 'connected') {
      setStatusChip(els.supabaseBadge, els.supabaseBadgeText, 'ok', 'En línea · sesión del puente');
    } else if (sb.state === 'connecting') {
      setStatusChip(els.supabaseBadge, els.supabaseBadgeText, 'warn', 'Conectando...');
    } else if (sb.state === 'error') {
      setStatusChip(els.supabaseBadge, els.supabaseBadgeText, 'error', sb.message || 'Error');
    } else if (sb.state === 'disconnected') {
      setStatusChip(els.supabaseBadge, els.supabaseBadgeText, 'warn', 'Desconectado');
    } else {
      setStatusChip(els.supabaseBadge, els.supabaseBadgeText, 'neutral', 'Sin emparejar');
    }

    if (st.uipiBlocked) {
      setStatusChip(els.letopBadge, els.letopBadgeText, 'error', 'Bloqueado UIPI');
    } else if (st.found && st.minimized) {
      setStatusChip(els.letopBadge, els.letopBadgeText, 'warn', 'Minimizado');
    } else if (st.found) {
      setStatusChip(els.letopBadge, els.letopBadgeText, 'ok', st.processName || st.title || 'Activo');
    } else {
      setStatusChip(els.letopBadge, els.letopBadgeText, 'neutral', 'Sin programa');
    }

    const alert = state.activeAlert || null;
    els.navAlertDot.classList.toggle('hidden', !(st.uipiBlocked || alert));
    if (els.navMaintDot) {
      els.navMaintDot.classList.toggle('hidden', !Boolean(state.maintenance?.needsMaintenance));
    }

    if (activeView !== 'control') return;

    els.controlTitle.textContent = printerName;
    if (st.uipiBlocked) {
      els.controlTargetPill.textContent = 'Bloqueado por UIPI';
      els.controlTargetPill.className = 'pill pill-danger';
    } else if (st.found && st.minimized) {
      els.controlTargetPill.textContent = `${st.title || st.processName} (Minimizado)`;
      els.controlTargetPill.className = 'pill pill-amber';
    } else if (st.found) {
      els.controlTargetPill.textContent = st.title || st.processName || 'Programa activo';
      els.controlTargetPill.className = 'pill pill-success';
    } else {
      els.controlTargetPill.textContent = 'Programa no detectado';
      els.controlTargetPill.className = 'pill pill-neutral';
    }

    // Connection Banner & Launch RIP Button
    if (els.launchRipBtn) {
      const canLaunchRip = !st.found && Boolean(state.config?.targetProfile?.exePath);
      els.launchRipBtn.classList.toggle('hidden', !canLaunchRip);
    }
    if (els.connectionBanner) {
      const isConnected = sb.state === 'connected';
      els.connectionBanner.classList.toggle('hidden', isConnected);
      if (!isConnected) {
        const hasPairing = Boolean(state.config?.organizationId && state.config?.branchId);
        if (sb.state === 'unconfigured') {
          els.connectionBanner.className = 'alert-banner alert-danger';
          els.connectionBannerTitle.textContent = state.connectionHealth?.lastAuthDecryptFailed
            ? 'Sesión cifrada ilegible — requiere re-emparejar'
            : 'Puente sin emparejar';
        } else if (sb.state === 'error') {
          els.connectionBanner.className = 'alert-banner alert-danger';
          els.connectionBannerTitle.textContent = 'Sin conexión con Visual Corp Suite';
        } else {
          els.connectionBanner.className = 'alert-banner alert-amber';
          els.connectionBannerTitle.textContent = sb.state === 'connecting' ? 'Conectando con la sucursal...' : 'Canal Realtime cerrado';
        }
        els.connectionBannerMessage.textContent = sb.message || 'Verifica la red o reconecta manualmente.';
        if (els.forceReconnectBtn) {
          els.forceReconnectBtn.classList.toggle('hidden', !hasPairing);
        }
      }
    }
    if (els.unpairedConnectCard) {
      els.unpairedConnectCard.classList.toggle('hidden', sb.state !== 'unconfigured');
    }
    if (els.unlinkLocalBtn) {
      const isPaired = Boolean(state.config?.organizationId && state.config?.branchId);
      els.unlinkLocalBtn.classList.toggle('hidden', !isPaired);
    }

    // Live Bridge Health Strip
    if (els.healthHeartbeatText && els.healthUptimeText) {
      const ch = state.connectionHealth || {};
      const hbAgeSec = ch.lastSuccessfulHeartbeatAt ? Math.max(0, Math.round((Date.now() - ch.lastSuccessfulHeartbeatAt) / 1000)) : null;
      els.healthHeartbeatText.textContent =
        hbAgeSec === null
          ? 'Sin heartbeat confirmado aún'
          : `Último heartbeat hace ${hbAgeSec < 60 ? `${hbAgeSec}s` : `${Math.round(hbAgeSec / 60)}m`} · ${ch.consecutiveHeartbeatFailures || 0} fallos`;
      const uptimeMins = ch.sessionStartedAt ? Math.max(1, Math.round((Date.now() - ch.sessionStartedAt) / 60000)) : 1;
      const uptimeText = uptimeMins >= 60 ? `${(uptimeMins / 60).toFixed(1)} h` : `${uptimeMins} min`;
      els.healthUptimeText.textContent = `Sesión ${uptimeText} · ${ch.reconnectCountToday || 0} reconexiones hoy`;
    }

    // Alerts
    els.uipiAlertBanner.classList.toggle('hidden', !st.uipiBlocked);
    els.watchdogAlertBanner.classList.toggle('hidden', !alert);
    if (alert) {
      els.watchdogAlertTitle.textContent = `Watchdog (${alert.severity === 'critical' ? 'Crítico' : 'Aviso'}): ${alert.title}`;
      els.watchdogAlertMessage.textContent = alert.message || '';
    }

    // Control deck calibration indicators (cached nodes)
    const points = state.config?.points || {};
    for (const key of ['play', 'pause_resume', 'cancel']) {
      const pair = ctrlKeyEls[key];
      if (!pair) continue;
      const calibrated = Boolean(points[key]);
      const lockedOut = operatorLocked && key === 'cancel';
      if (pair.btn) pair.btn.disabled = !calibrated || lockedOut;
      if (pair.meta) {
        pair.meta.textContent = lockedOut ? 'Bloqueado (Candado)' : calibrated ? 'Listo para clic' : 'Sin calibrar';
      }
    }

    if (els.quickTtsToggleBtn) {
      const ttsOn = Boolean(state.config?.voiceTtsEnabled);
      els.quickTtsToggleBtn.textContent = ttsOn ? 'Voz: ON' : 'Voz: OFF';
      els.quickTtsToggleBtn.setAttribute('aria-pressed', String(ttsOn));
      els.quickTtsToggleBtn.classList.toggle('btn-tts-active', ttsOn);
    }

    renderControlQuickDeck(state.config);

    // Screenshot preview (skip re-decoding identical base64 payload)
    const shot = state.lastScreenshot;
    if (shot && shot.screenshotDataUrl) {
      const shotKey = `${shot.capturedAt || ''}|${shot.bytes || ''}|${shot.width || ''}x${shot.height || ''}`;
      if (shotKey !== lastRenderedScreenshotAt) {
        els.screenshotImg.src = shot.screenshotDataUrl;
        lastRenderedScreenshotAt = shotKey;
      }
      els.screenshotImg.classList.remove('hidden');
      els.screenshotEmpty.classList.add('hidden');
      const kb = shot.bytes ? `${Math.round(shot.bytes / 1024)} KB` : '';
      els.screenshotMeta.textContent = `Capturado a las ${formatTime(shot.capturedAt)} · ${shot.width}×${shot.height}px ${kb}`;
    } else {
      lastRenderedScreenshotAt = null;
      els.screenshotImg.classList.add('hidden');
      els.screenshotEmpty.classList.remove('hidden');
    }

    // Compact summary
    const tele = state.telemetry || {};
    const jobText = tele.activeJobTitle || tele.windowTitle || 'Sin actividad detectada';
    const pctText = typeof tele.progressPercent === 'number' ? ` · ${tele.progressPercent}%` : '';
    els.ctrlJobTitle.textContent = `${jobText}${pctText}`;
    if (state.lastAction) {
      els.ctrlLastAction.textContent = `${state.lastAction.action} · ${state.lastAction.message}`;
    }
  }

  function renderCalibrationCards(config) {
    const points = config?.points || {};
    const anyCalibrating = Boolean(activeCalibrationTarget);

    for (const card of els.calibCards) {
      const key = card.dataset.buttonKey;
      const point = points[key] || null;
      const statusPill = card.querySelector('[data-role="status"]');
      const coordsEl = card.querySelector('[data-role="coords"]');
      const calibrateBtn = card.querySelector('[data-action="calibrate"]');
      const testBtn = card.querySelector('[data-action="test"]');
      const clearBtn = card.querySelector('[data-action="clear"]');
      const isCalibThis = activeCalibrationTarget?.kind === 'button' && activeCalibrationTarget?.key === key;

      if (point) {
        statusPill.textContent = 'Calibrado';
        statusPill.className = 'pill pill-success';
        const pxText = point.offsetX !== null && point.offsetY !== null ? `${point.offsetX},${point.offsetY}px` : '--';
        coordsEl.textContent = `${pxText} · ${(point.relX * 100).toFixed(1)}%, ${(point.relY * 100).toFixed(1)}%`;
        clearBtn.classList.remove('hidden');
      } else {
        statusPill.textContent = 'Pendiente';
        statusPill.className = 'pill pill-neutral';
        coordsEl.textContent = 'Sin calibrar';
        clearBtn.classList.add('hidden');
      }

      calibrateBtn.textContent = isCalibThis ? 'Cancelar' : 'Calibrar en 3s';
      calibrateBtn.disabled = operatorLocked || (anyCalibrating && !isCalibThis);
      testBtn.disabled = anyCalibrating || !point;
      clearBtn.disabled = operatorLocked || anyCalibrating || !point;
    }
  }

  function isMacroReady(m) {
    if (!m) return false;
    if (m.type === 'hotkey') return Boolean(m.hotkey);
    if (m.type === 'open_folder') return Boolean(m.folderPath);
    if (m.type === 'system_action') return Boolean(m.systemAction);
    return Boolean(m.point);
  }

  function describeMacroMeta(m) {
    if (!m) return '';
    if (m.type === 'hotkey') return m.hotkey ? `Atajo: ${m.hotkey}` : 'Atajo sin definir';
    if (m.type === 'open_folder') return m.folderPath ? `Carpeta: ${m.folderPath}` : 'Sin carpeta';
    if (m.type === 'system_action') return SYSTEM_ACTION_LABELS[m.systemAction] || 'Acción sistema';
    if (m.point) return `Clic · ${m.point.offsetX},${m.point.offsetY}px`;
    return 'Pendiente de calibrar';
  }

  function renderControlQuickDeck(config) {
    if (!els.controlQuickDeckGrid) return;
    const macros = (Array.isArray(config?.customMacros) ? config.customMacros : []).filter((m) => m.pinned !== false);
    const seqs = (Array.isArray(config?.macroSequences) ? config.macroSequences : []).filter((s) => s.pinned !== false);
    const total = macros.length + seqs.length;

    if (els.controlDeckCountPill) {
      els.controlDeckCountPill.textContent = `${total} ${total === 1 ? 'botón' : 'botones'}`;
    }

    const sig = JSON.stringify({
      operatorLocked,
      macros: macros.map((m) => [m.id, m.label, m.type, m.icon, m.color, isMacroReady(m), m.hotkey, m.folderPath, m.systemAction]),
      seqs: seqs.map((s) => [s.id, s.label, s.icon, s.color, s.steps?.length || 0]),
    });
    if (!hasRenderChanged('controlQuickDeck', sig)) return;

    if (!total) {
      els.controlQuickDeckGrid.innerHTML =
        '<div class="empty-box">Crea un botón personalizado con <strong>+ Nuevo botón</strong> o agrega una rutina sugerida abajo.</div>';
      return;
    }

    const frag = document.createDocumentFragment();

    for (const m of macros) {
      const ready = isMacroReady(m);
      const colorKey = TILE_COLOR_MAP[m.color] ? m.color : 'cyan';
      const iconKey = TILE_ICON_MAP[m.icon] ? m.icon : 'zap';

      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = `deck-tile tile-accent-${colorKey}`;
      tile.title = `${m.label} — ${describeMacroMeta(m)}`;

      const top = document.createElement('div');
      top.className = 'deck-tile-top';

      const iconWrap = document.createElement('span');
      iconWrap.className = 'deck-tile-icon';
      iconWrap.appendChild(createTileIconSvg(iconKey, 18));

      const badge = document.createElement('span');
      badge.className = `deck-tile-badge ${ready ? 'ready' : 'pending'}`;
      badge.textContent = ready ? 'Listo' : 'Calibrar';

      top.append(iconWrap, badge);

      const labelEl = document.createElement('span');
      labelEl.className = 'deck-tile-label';
      labelEl.textContent = m.label;

      const metaEl = document.createElement('span');
      metaEl.className = 'deck-tile-meta';
      metaEl.textContent = describeMacroMeta(m);

      tile.append(top, labelEl, metaEl);
      tile.addEventListener('click', async () => {
        if (!ready) {
          if (m.type === 'click' && !operatorLocked) {
            setActiveView('macros');
            startCalibrationCountdown('macro', m.id, m.label);
            return;
          }
          showToast(`Completa la configuración de "${m.label}" en Macros y Secuencias.`, 'error');
          return;
        }
        tile.disabled = true;
        try {
          const res = await window.letopBridge.testCustomMacro(m.id);
          if (res?.state) renderState(res.state);
          showToast(res?.message || `"${m.label}" ejecutado.`, res?.ok ? 'success' : 'error');
        } finally {
          tile.disabled = false;
        }
      });
      frag.appendChild(tile);
    }

    for (const seq of seqs) {
      const colorKey = TILE_COLOR_MAP[seq.color] ? seq.color : 'violet';
      const iconKey = TILE_ICON_MAP[seq.icon] ? seq.icon : 'sparkles';
      const stepsLen = Array.isArray(seq.steps) ? seq.steps.length : 0;

      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = `deck-tile tile-accent-${colorKey}`;
      tile.title = `Rutina: ${seq.label} (${stepsLen} pasos)`;

      const top = document.createElement('div');
      top.className = 'deck-tile-top';

      const iconWrap = document.createElement('span');
      iconWrap.className = 'deck-tile-icon';
      iconWrap.appendChild(createTileIconSvg(iconKey, 18));

      const badge = document.createElement('span');
      badge.className = 'deck-tile-badge ready';
      badge.textContent = `${stepsLen} pasos`;

      top.append(iconWrap, badge);

      const labelEl = document.createElement('span');
      labelEl.className = 'deck-tile-label';
      labelEl.textContent = seq.label;

      const metaEl = document.createElement('span');
      metaEl.className = 'deck-tile-meta';
      metaEl.textContent = 'Rutina multi-paso';

      tile.append(top, labelEl, metaEl);
      tile.addEventListener('click', async () => {
        tile.disabled = true;
        try {
          const res = await window.letopBridge.runSequence(seq.id);
          if (res?.state) renderState(res.state);
          showToast(res?.message || `Rutina "${seq.label}" ejecutada.`, res?.ok ? 'success' : 'error');
        } finally {
          tile.disabled = false;
        }
      });
      frag.appendChild(tile);
    }

    els.controlQuickDeckGrid.replaceChildren(frag);
  }

  function renderMacros(config) {
    const macros = Array.isArray(config?.customMacros) ? config.customMacros : [];
    const anyCalibrating = Boolean(activeCalibrationTarget);

    if (!macros.length) {
      els.macrosList.innerHTML = '<div class="empty-box">Aún no hay macros personalizadas.</div>';
    } else {
      const frag = document.createDocumentFragment();
      for (const m of macros) {
        const row = document.createElement('div');
        row.className = 'list-row';
        row.dataset.macroId = m.id;

        const info = document.createElement('div');
        info.className = 'list-row-info';

        const title = document.createElement('div');
        title.className = 'list-row-title';
        const dot = document.createElement('span');
        dot.className = 'macro-badge-dot';
        dot.style.backgroundColor = (TILE_COLOR_MAP[m.color] || TILE_COLOR_MAP.cyan).hex;
        title.append(dot, document.createTextNode(m.label));
        if (m.pinned !== false) {
          const pinSpan = document.createElement('span');
          pinSpan.className = 'pill pill-cyan';
          pinSpan.style.marginLeft = '8px';
          pinSpan.textContent = 'Fijado en Control';
          title.appendChild(pinSpan);
        }

        const meta = document.createElement('div');
        meta.className = 'list-row-meta';
        meta.textContent = `${(TILE_ICON_MAP[m.icon]?.label || 'Rayo')} · ${describeMacroMeta(m)}`;

        const countdown = document.createElement('div');
        countdown.className = 'calib-countdown hidden';
        countdown.dataset.role = 'macro-countdown';

        info.append(title, meta, countdown);

        const actions = document.createElement('div');
        actions.className = 'list-row-actions';
        const isCalibThis = activeCalibrationTarget?.kind === 'macro' && activeCalibrationTarget?.key === m.id;

        if (m.type === 'click') {
          const calibBtn = document.createElement('button');
          calibBtn.type = 'button';
          calibBtn.className = 'btn btn-blue btn-sm';
          calibBtn.textContent = isCalibThis ? 'Cancelar' : 'Calibrar 3s';
          calibBtn.disabled = operatorLocked || (anyCalibrating && !isCalibThis);
          calibBtn.addEventListener('click', () => startCalibrationCountdown('macro', m.id, m.label));
          actions.appendChild(calibBtn);
        }

        const testBtn = document.createElement('button');
        testBtn.type = 'button';
        testBtn.className = 'btn btn-ghost btn-sm';
        testBtn.textContent = 'Probar';
        testBtn.disabled = anyCalibrating || !isMacroReady(m);
        testBtn.addEventListener('click', async () => {
          testBtn.disabled = true;
          try {
            const res = await window.letopBridge.testCustomMacro(m.id);
            if (res?.state) renderState(res.state);
            showToast(res?.message || 'Macro probada.', res?.ok ? 'success' : 'error');
          } finally {
            if (appState) renderMacros(appState.config);
          }
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-ghost btn-sm';
        delBtn.textContent = 'Eliminar';
        delBtn.disabled = operatorLocked || anyCalibrating;
        delBtn.addEventListener('click', async () => {
          const res = await window.letopBridge.deleteCustomMacro(m.id);
          if (res?.state) renderState(res.state);
          showToast(`Macro "${m.label}" eliminada.`, 'info');
        });

        actions.append(testBtn, delBtn);
        row.append(info, actions);
        frag.appendChild(row);
      }
      els.macrosList.replaceChildren(frag);
    }

    // Update maintenance macro select & sequence target select
    renderMaintenanceMacroSelect(config);
    syncSequenceTargetInput();
  }

  function renderMaintenanceMacroSelect(config) {
    if (!els.maintMacroSelect) return;
    const macros = Array.isArray(config?.customMacros) ? config.customMacros : [];
    const currentMaint = config?.maintenanceMacroId || '';
    const sig = `${currentMaint}|${macros.map((m) => `${m.id}:${m.label}`).join(',')}`;
    if (!hasRenderChanged('maintMacroSelect', sig)) return;
    const maintFrag = document.createDocumentFragment();
    const emptyOpt = document.createElement('option');
    emptyOpt.value = '';
    emptyOpt.textContent = 'Solo registro manual (sin macro)';
    maintFrag.appendChild(emptyOpt);
    for (const m of macros) {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = m.label;
      maintFrag.appendChild(opt);
    }
    els.maintMacroSelect.replaceChildren(maintFrag);
    els.maintMacroSelect.value = currentMaint;
  }

  const TARGETLESS_STEP_TYPES = new Set([
    'wait', 'launch_app', 'focus_app', 'capture_screenshot', 'register_cleaning', 'safe_cleanup',
  ]);
  const STEP_TYPE_DISPLAY = {
    focus_app: 'Enfocar ventana RIP',
    capture_screenshot: 'Capturar vista previa',
    register_cleaning: 'Registrar limpieza de cabezal',
    safe_cleanup: 'Limpieza segura PC',
  };

  function syncMacroFormInputs() {
    const type = els.macroTypeSelect?.value || 'click';
    if (els.macroHotkeyGroup) els.macroHotkeyGroup.classList.toggle('hidden', type !== 'hotkey');
    if (els.macroFolderGroup) els.macroFolderGroup.classList.toggle('hidden', type !== 'open_folder');
    if (els.macroSystemActionGroup) els.macroSystemActionGroup.classList.toggle('hidden', type !== 'system_action');
  }

  function syncSequenceTargetInput() {
    const type = els.seqStepTypeSelect.value;
    if (TARGETLESS_STEP_TYPES.has(type)) {
      els.seqStepTargetWrap.classList.add('hidden');
      els.seqLaunchHint.classList.toggle('hidden', type !== 'launch_app');
      els.seqStepDelayLabel.textContent = type === 'launch_app'
        ? 'Espera máxima de inicio (ms)'
        : type === 'wait'
          ? 'Duración de espera (ms)'
          : 'Espera tras el paso (ms)';
      if (type === 'launch_app' && Number(els.seqStepDelayInput.value) === 800) {
        els.seqStepDelayInput.value = '15000';
      }
      return;
    }
    els.seqLaunchHint.classList.add('hidden');
    els.seqStepDelayLabel.textContent = 'Espera entre pasos (ms)';
    els.seqStepTargetWrap.classList.remove('hidden');

    if (type === 'hotkey') {
      els.seqStepTargetSelect.classList.add('hidden');
      els.seqStepTargetInput.classList.remove('hidden');
      return;
    }

    els.seqStepTargetSelect.classList.remove('hidden');
    els.seqStepTargetInput.classList.add('hidden');

    const frag = document.createDocumentFragment();
    if (type === 'action' || type === 'main') {
      const opts = [
        { value: 'play', label: 'Play / Print' },
        { value: 'pause_resume', label: 'Pausa / Continuar' },
        { value: 'cancel', label: 'Cancelar' },
        { value: 'focus_app', label: 'Enfocar ventana' },
      ];
      for (const o of opts) {
        const opt = document.createElement('option');
        opt.value = o.value;
        opt.textContent = o.label;
        frag.appendChild(opt);
      }
    } else if (type === 'macro') {
      const macros = Array.isArray(appState?.config?.customMacros) ? appState.config.customMacros : [];
      if (!macros.length) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = '(Crea una macro primero)';
        frag.appendChild(opt);
      } else {
        for (const m of macros) {
          const opt = document.createElement('option');
          opt.value = m.id;
          opt.textContent = m.label;
          frag.appendChild(opt);
        }
      }
    }
    els.seqStepTargetSelect.replaceChildren(frag);
  }

  function renderDraftSequenceSteps() {
    if (!draftSequenceSteps.length) {
      els.seqDraftSteps.innerHTML = '<div class="empty-box">Agrega uno o más pasos para armar la secuencia.</div>';
      return;
    }
    const frag = document.createDocumentFragment();
    draftSequenceSteps.forEach((step, idx) => {
      const row = document.createElement('div');
      row.className = 'list-row';
      const info = document.createElement('div');
      info.className = 'list-row-info';
      const label =
        step.type === 'wait'
          ? `Paso ${idx + 1}: Esperar ${step.delayMs} ms`
          : step.type === 'launch_app'
            ? `Paso ${idx + 1}: Abrir y verificar programa (hasta ${step.waitMs} ms)`
            : STEP_TYPE_DISPLAY[step.type]
              ? `Paso ${idx + 1}: ${STEP_TYPE_DISPLAY[step.type]} (pausa ${step.delayMs} ms)`
              : `Paso ${idx + 1}: [${step.type.toUpperCase()}] ${step.displayLabel || step.target} (pausa ${step.delayMs} ms)`;
      info.textContent = label;
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'btn btn-ghost btn-sm';
      rmBtn.textContent = 'Quitar';
      rmBtn.addEventListener('click', () => {
        draftSequenceSteps.splice(idx, 1);
        renderDraftSequenceSteps();
      });
      row.append(info, rmBtn);
      frag.appendChild(row);
    });
    els.seqDraftSteps.replaceChildren(frag);
  }

  function renderSequences(config) {
    const seqs = Array.isArray(config?.macroSequences) ? config.macroSequences : [];
    if (!seqs.length) {
      els.sequencesList.innerHTML = '<div class="empty-box">Aún no hay secuencias multi-paso guardadas.</div>';
      return;
    }
    const frag = document.createDocumentFragment();
    for (const seq of seqs) {
      const row = document.createElement('div');
      row.className = 'list-row';

      const info = document.createElement('div');
      info.className = 'list-row-info';
      const title = document.createElement('div');
      title.className = 'list-row-title';
      const dot = document.createElement('span');
      dot.className = 'macro-badge-dot';
      dot.style.backgroundColor = (TILE_COLOR_MAP[seq.color] || TILE_COLOR_MAP.violet).hex;
      title.append(dot, document.createTextNode(seq.label));
      if (seq.pinned !== false) {
        const pinSpan = document.createElement('span');
        pinSpan.className = 'pill pill-cyan';
        pinSpan.style.marginLeft = '8px';
        pinSpan.textContent = 'Fijado en Control';
        title.appendChild(pinSpan);
      }
      const meta = document.createElement('div');
      meta.className = 'list-row-meta';
      meta.textContent = `${seq.steps.length} pasos · ${seq.steps.map((s) => (s.type === 'wait' ? `espera ${s.delayMs}ms` : s.type === 'launch_app' ? `inicio verificado ≤${s.waitMs || 15000}ms` : STEP_TYPE_DISPLAY[s.type] || s.target)).join(' → ')}`;
      info.append(title, meta);

      const actions = document.createElement('div');
      actions.className = 'list-row-actions';

      const runBtn = document.createElement('button');
      runBtn.type = 'button';
      runBtn.className = 'btn btn-primary btn-sm';
      runBtn.textContent = 'Ejecutar';
      runBtn.addEventListener('click', async () => {
        runBtn.disabled = true;
        try {
          const res = await window.letopBridge.runSequence(seq.id);
          if (res?.state) renderState(res.state);
          showToast(res?.message || 'Secuencia ejecutada.', res?.ok ? 'success' : 'error');
        } finally {
          runBtn.disabled = false;
        }
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-ghost btn-sm';
      delBtn.textContent = 'Eliminar';
      delBtn.disabled = operatorLocked;
      delBtn.addEventListener('click', async () => {
        const res = await window.letopBridge.deleteSequence(seq.id);
        if (res?.state) renderState(res.state);
        showToast(`Secuencia "${seq.label}" eliminada.`, 'info');
      });

      actions.append(runBtn, delBtn);
      row.append(info, actions);
      frag.appendChild(row);
    }
    els.sequencesList.replaceChildren(frag);
  }

  function renderDailyPrintCurrent(state) {
    const tele = state?.telemetry || {};
    els.dailyPrintCurrentFile.textContent = state?.config?.ripPresetId === 'printexp_hoson' ? 'Sin correlación verificada' : observedFile(tele.jobFile || (tele.activeJobTitle !== tele.windowTitle ? tele.activeJobTitle : null));
    els.dailyPrintCurrentStatus.textContent = state?.config?.ripPresetId === 'printexp_hoson' ? 'Sin correlación verificada' : (tele.detectedStatusText || 'No disponible');
    const details = tele.printExpDetails || {};
    const isPrintExp = state?.config?.ripPresetId === 'printexp_hoson';
    els.dailyPrintCurrentProgress.textContent = observedProgress(isPrintExp ? details.printProgress?.value : tele.progressPercent);
    const size = details.jobSize;
    els.dailyPrintSize.textContent = size ? `${size.widthCm} × ${size.heightCm} cm (${size.widthM} × ${size.heightM} m)` : 'No disponible';
    els.dailyPrintDuration.textContent = details.printTime?.value || 'No disponible';
    els.dailyPrintLength.textContent = details.printLength ? `${details.printLength.value} ${details.printLength.unit}` : 'No disponible';
    els.dailyPrintSpeed.textContent = details.printSpeed?.value || 'No disponible';
    els.dailyPrintDirection.textContent = details.printDirect?.value || 'No disponible';
    els.dailyPrintMargin.textContent = details.xMargin ? `${details.xMargin.value} ${details.xMargin.unit}` : 'No disponible';
    els.dailyPrintCurrentTime.textContent = observedDate(tele.capturedAt);

    const pte = tele.printTimeEstimate || {};
    if (els.dailyPrintElapsedTime) {
      els.dailyPrintElapsedTime.textContent = pte.elapsedText || '--';
    }
    if (els.dailyPrintEtaRemaining) {
      els.dailyPrintEtaRemaining.textContent = pte.etaText
        ? (pte.paused ? `${pte.etaText} (Pausado)` : pte.etaText)
        : (tele.etaMinutes ? `~${tele.etaMinutes} min` : '--');
    }
    if (els.dailyPrintSpeedRate) {
      els.dailyPrintSpeedRate.textContent = pte.sqmPerHour
        ? `${Number(pte.sqmPerHour).toFixed(1)} m²/h (${pte.materialCode || 'OTRO'} · ${pte.speedMode || 'normal'}/${pte.directionMode || 'bidirect'})`
        : '--';
    }
    if (els.dailyPrintLearnedBadge) {
      const totalTrained = Number(state?.printTimeLearnerStats?.totalSessions || 0);
      const samplesHere = Number(pte.learnedSamples || 0);
      els.dailyPrintLearnedBadge.textContent = samplesHere > 0
        ? `Modelo IA: ${totalTrained} sesiones (${samplesHere} en este combo)`
        : `Modelo IA: ${totalTrained} sesiones`;
      els.dailyPrintLearnedBadge.className = totalTrained > 0 ? 'pill pill-cyan' : 'pill pill-neutral';
    }
  }

  let dailyPrintContext = null;
  let dailyPrintRequest = 0;
  let latestDailyPrintReportItems = [];
  let activeDailyPeriod = 'day';
  let latestDailyPrintReportMeta = { reportMode: 'daily', weeklySummary: null, monthlySummary: null, selectedLabel: '' };

  function cleanDesignerText(raw) {
    const s = String(raw || '').trim();
    if (!s || /^(?:[A-Z]:)?S-1-\d+(?:-\d+)+$/i.test(s)) return '';
    return s;
  }

  function syncDailyPeriodUi(nextMode) {
    const cleanMode = nextMode === 'month' ? 'month' : (nextMode === 'week' ? 'week' : 'day');
    activeDailyPeriod = cleanMode;
    for (const btn of els.dailyPeriodBtns || []) {
      btn.classList.toggle('is-active', btn.dataset.dailyPeriod === cleanMode);
    }
    els.dailyPrintDateSelect?.classList.toggle('hidden', cleanMode === 'month');
    els.dailyPrintMonthSelect?.classList.toggle('hidden', cleanMode !== 'month');
    if (cleanMode === 'week' && els.dailyPrintDateSelect) {
      els.dailyPrintDateSelect.value = 'week';
    } else if (cleanMode === 'day' && els.dailyPrintDateSelect && els.dailyPrintDateSelect.value === 'week') {
      const firstDayOpt = Array.from(els.dailyPrintDateSelect.options || []).find((o) => o.value && o.value !== 'week');
      if (firstDayOpt) els.dailyPrintDateSelect.value = firstDayOpt.value;
    }
  }
  let latestFilteredArtItems = [];

  function renderRipCriticalAlerts(alerts = []) {
    if (!els.ripCriticalAlertsBanner || !els.ripCriticalAlertsText) return;
    const list = Array.isArray(alerts) ? alerts : [];
    if (!list.length) {
      els.ripCriticalAlertsBanner.classList.add('hidden');
      return;
    }
    const top = list[0];
    els.ripCriticalAlertsText.textContent = `${list.length} alerta(s) detectada(s) · Principal [${top.category} · ${top.source}]: ${top.message}`;
    els.ripCriticalAlertsBanner.classList.remove('hidden');
  }

  function renderRipWasteAudit(report) {
    if (!els.ripWasteAuditCard) return;
    if (!report) {
      if (els.ripWasteSummaryText) els.ripWasteSummaryText.textContent = 'Sin datos de consumo o POS disponibles aún.';
      if (els.ripWasteLevelPill) {
        els.ripWasteLevelPill.className = 'pill pill-neutral';
        els.ripWasteLevelPill.textContent = 'Sin datos';
      }
      els.ripWasteMaterialsBar?.replaceChildren();
      els.ripWasteRepeatsList?.replaceChildren();
      return;
    }
    if (els.ripWasteSummaryText) els.ripWasteSummaryText.textContent = report.summaryText || '';
    if (els.ripWasteLevelPill) {
      const lvl = report.wasteAlertLevel || 'ok';
      els.ripWasteLevelPill.className = lvl === 'high' ? 'pill pill-danger' : (lvl === 'warn' ? 'pill pill-amber' : 'pill pill-success');
      els.ripWasteLevelPill.textContent = lvl === 'high' ? 'Merma / Repetición alta' : (lvl === 'warn' ? 'Revisar repeticiones' : 'Consumo normal');
    }
    if (els.ripWasteMaterialsBar) {
      const frag = document.createDocumentFragment();
      for (const m of report.byMaterial || []) {
        const pill = document.createElement('span');
        pill.className = 'pill pill-cyan';
        pill.textContent = `${m.code}: ${m.count} trabajos · ${m.copies}V · ${Number(m.sqm || 0).toFixed(2)} m²`;
        frag.appendChild(pill);
      }
      els.ripWasteMaterialsBar.replaceChildren(frag);
    }
    if (els.ripWasteRepeatsList) {
      const repeats = Array.isArray(report.suspectedRepeats) ? report.suspectedRepeats : [];
      if (!repeats.length) {
        els.ripWasteRepeatsList.replaceChildren();
      } else {
        const fragRep = document.createDocumentFragment();
        for (const r of repeats) {
          const row = document.createElement('div');
          row.className = 'rip-waste-repeat-row';
          const left = document.createElement('strong');
          left.textContent = `Posible repetición (${r.count}×): ${r.label}`;
          const right = document.createElement('span');
          right.className = 'pill pill-amber';
          right.textContent = `${r.materialCode} · ${Number(r.sqmTotal || 0).toFixed(2)} m²`;
          row.append(left, right);
          fragRep.appendChild(row);
        }
        els.ripWasteRepeatsList.replaceChildren(fragRep);
      }
    }
  }

  function renderRipDiskLogs(ripDiskLogs) {
    if (!els.ripDiskLogsList || !els.ripDiskLogsMeta) return;
    const data = ripDiskLogs || {};
    const entries = Array.isArray(data.entries) ? data.entries : [];
    const prnFiles = Array.isArray(data.prnFiles) ? data.prnFiles : [];
    const scannedDirs = Array.isArray(data.scannedDirs) ? data.scannedDirs : [];
    const sources = Array.isArray(data.sourcesFound) ? data.sourcesFound : [];

    if (!scannedDirs.length && !entries.length && !prnFiles.length) {
      els.ripDiskLogsMeta.textContent = 'No se encontraron carpetas locales de PrintExp / BYHX / Maintop en esta PC.';
      els.ripDiskPrnBar?.classList.add('hidden');
      els.ripDiskLogsList.replaceChildren();
      return;
    }

    const sourceSummary = sources.length ? sources.join(', ') : `${scannedDirs.length} carpeta(s) analizada(s)`;
    els.ripDiskLogsMeta.textContent = `${sourceSummary} · ${entries.length} línea(s) de log · ${prnFiles.length} archivo(s) .prn recientes (48h).`;

    if (els.ripDiskPrnBar) {
      if (prnFiles.length) {
        const fragPrn = document.createDocumentFragment();
        for (const prn of prnFiles.slice(0, 12)) {
          const pill = document.createElement('span');
          pill.className = 'pill pill-cyan';
          const mb = (Number(prn.sizeBytes || 0) / (1024 * 1024)).toFixed(1);
          pill.textContent = `${prn.name} (${mb} MB)`;
          pill.title = `${prn.fullPath || prn.name} · Modificado: ${observedDate(prn.modifiedAt)}`;
          fragPrn.appendChild(pill);
        }
        els.ripDiskPrnBar.replaceChildren(fragPrn);
        els.ripDiskPrnBar.classList.remove('hidden');
      } else {
        els.ripDiskPrnBar.replaceChildren();
        els.ripDiskPrnBar.classList.add('hidden');
      }
    }

    if (!entries.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = 'Carpetas detectadas en disco, sin líneas recientes de log (.log/.txt/.csv) en los últimos 7 días.';
      els.ripDiskLogsList.replaceChildren(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const item of entries.slice(0, 25)) {
      const row = document.createElement('div');
      row.className = `rip-disk-log-item${item.level === 'error' ? ' is-error' : (item.level === 'warn' ? ' is-warn' : '')}`;

      const head = document.createElement('div');
      head.className = 'rip-disk-log-head';
      const left = document.createElement('strong');
      left.textContent = `${item.source || 'RIP'} · ${item.logFile || 'log'}`;
      const right = document.createElement('span');
      const extras = [item.timestampText, item.dimensionsText, item.areaText].filter((v) => v && v !== '—').join(' · ');
      right.textContent = extras || 'Registro local';
      head.append(left, right);

      const raw = document.createElement('div');
      raw.className = 'rip-disk-log-raw';
      raw.textContent = item.fileName ? `${item.fileName} — ${item.raw}` : item.raw;

      row.append(head, raw);
      frag.appendChild(row);
    }
    els.ripDiskLogsList.replaceChildren(frag);
  }

  async function handleExportDailyOrArtReport(format, source) {
    if (!window.letopBridge?.exportDailyReport) {
      showToast('Exportación de reportes no disponible en este contexto.', 'error');
      return;
    }
    const isArtSource = source === 'art_queue';
    const includeThumbs = isArtSource
      ? Boolean(els.artQueueExportThumbs ? els.artQueueExportThumbs.checked : true)
      : Boolean(els.dailyReportIncludeThumbs ? els.dailyReportIncludeThumbs.checked : true);

    const reportMode = !isArtSource
      ? (latestDailyPrintReportMeta?.reportMode === 'monthly'
        ? 'monthly'
        : (latestDailyPrintReportMeta?.reportMode === 'weekly' ? 'weekly' : 'daily'))
      : 'daily';
    const rawItems = isArtSource ? latestFilteredArtItems : latestDailyPrintReportItems;
    if (reportMode === 'daily' && (!Array.isArray(rawItems) || !rawItems.length)) {
      showToast('No hay trabajos visibles en la lista para exportar.', 'warn');
      return;
    }
    if (reportMode === 'weekly' && !latestDailyPrintReportMeta?.weeklySummary) {
      showToast('Aún no hay resumen semanal disponible para exportar.', 'warn');
      return;
    }
    if (reportMode === 'monthly' && !latestDailyPrintReportMeta?.monthlySummary) {
      showToast('Aún no hay resumen mensual disponible para exportar.', 'warn');
      return;
    }

    const items = (rawItems || []).map((it) => {
      if (isArtSource) {
        const cleanDesigner = cleanDesignerText(it.designerName);
        const tagArr = [
          it.advisorName ? `Asesor: ${it.advisorName}` : '',
          cleanDesigner ? `Diseño: ${cleanDesigner}` : '',
          ...(Array.isArray(it.finishTags) ? it.finishTags : []),
          ...(Array.isArray(it.tags) ? it.tags : []),
          it.orderCode ? `#${it.orderCode}` : '',
        ].filter(Boolean);
        return {
          timeText: observedDate(it.printedAt || it.detectedAt),
          sourceText: cleanDesigner
            ? `Diseño: ${cleanDesigner}${it.advisorName ? ` · Asesor: ${it.advisorName}` : ''}`
            : (it.advisorName || it.sourceHostname || 'New Artes Finales'),
          jobText: it.jobTitle || it.fileName || 'Arte',
          sizeText: it.widthCm && it.heightCm ? `${it.widthCm}×${it.heightCm} cm` : '—',
          widthCm: it.widthCm,
          heightCm: it.heightCm,
          copies: it.copies || 1,
          totalSqm: it.totalSqm,
          materialCode: it.materialCode || '',
          materialText: (it.materialCode || 'OTRO').toUpperCase().replace(/_/g, ' '),
          statusText: it.status === 'printed' ? 'Impreso' : (it.status === 'ready' ? 'Listo WebP' : 'Pendiente'),
          tags: tagArr,
          isUrgent: Boolean(it.isUrgent),
          thumbPath: it.thumbPath || '',
          thumbDataUrl: it.thumbDataUrl || '',
          thumbUrl: it.thumbUrl || '',
        };
      }
      return it;
    });

    const todayStr = new Date().toISOString().slice(0, 10);
    const title = isArtSource
      ? 'Reporte de Cola de Artes Finales'
      : (reportMode === 'monthly'
        ? `Resumen Ejecutivo Mensual · ${latestDailyPrintReportMeta?.monthlySummary?.monthLabel || ''}`
        : (reportMode === 'weekly'
          ? 'Resumen General Semanal de Impresión'
          : `Informe de Impresión Diaria${latestDailyPrintReportMeta?.selectedLabel ? ` · ${latestDailyPrintReportMeta.selectedLabel}` : ''}`));
    const subtitle = isArtSource
      ? `Alcance: ${activeArtScope} · Total filtrado: ${items.length} trabajo(s)`
      : (reportMode === 'monthly'
        ? `Vista ejecutiva mensual (${latestDailyPrintReportMeta?.monthlySummary?.rangeLabel || ''})`
        : (reportMode === 'weekly'
          ? `Solo datos generales · ${latestDailyPrintReportMeta?.weeklySummary?.rangeLabel || 'Últimos 7 días'}`
          : 'Impresos por orden de impresión, material, medidas, m² y totales'));
    const defaultFileName = isArtSource
      ? `VisualCorp-Cola-Artes-${todayStr}`
      : (reportMode === 'monthly'
        ? `VisualCorp-Resumen-Mensual-${latestDailyPrintReportMeta?.monthlySummary?.monthKey || todayStr.slice(0, 7)}`
        : (reportMode === 'weekly'
          ? `VisualCorp-Resumen-Semanal-${todayStr}`
          : `VisualCorp-Impresion-${latestDailyPrintReportMeta?.selectedDateKey || todayStr}`));

    try {
      const res = await window.letopBridge.exportDailyReport({
        format,
        reportMode,
        weeklySummary: reportMode === 'weekly' ? latestDailyPrintReportMeta.weeklySummary : null,
        monthlySummary: reportMode === 'monthly' ? latestDailyPrintReportMeta.monthlySummary : null,
        includeThumbs,
        title,
        subtitle,
        dateLabel: new Date().toLocaleString('es-EC'),
        defaultFileName,
        items,
      });
      if (res?.canceled) return;
      showToast(res?.message || (res?.ok ? 'Reporte exportado.' : 'No se pudo exportar.'), res?.ok ? 'success' : 'error');
    } catch (err) {
      showToast(err?.message || 'Error exportando reporte.', 'error');
    }
  }

  function renderDailyMaterialSummaryBar(summary) {
    if (!els.dailyPrintMaterialSummary) return;
    const mats = Array.isArray(summary?.materials) ? summary.materials : [];
    if (!mats.length) {
      els.dailyPrintMaterialSummary.replaceChildren();
      return;
    }
    const frag = document.createDocumentFragment();
    for (const m of mats) {
      const pill = document.createElement('span');
      pill.className = 'pill pill-cyan';
      const inkNote = Number(m.inkMl) > 0 ? ` · 💧~${m.inkMl}ml` : '';
      pill.textContent = `${m.code}: ${m.count} (${m.copies}V) · ${Number(m.sqm || 0).toFixed(2)} m²${inkNote}`;
      frag.appendChild(pill);
    }
    els.dailyPrintMaterialSummary.replaceChildren(frag);
  }

  function renderDailyWeeklySummaryPanel(weekly) {
    if (!els.dailyPrintWeeklyPanel || !weekly) return;
    const days = Array.isArray(weekly.days) ? weekly.days : [];
    const mats = Array.isArray(weekly.materials) ? weekly.materials : [];
    const advisors = Array.isArray(weekly.advisors) ? weekly.advisors : [];
    const designers = Array.isArray(weekly.designers) ? weekly.designers : [];

    const grid = document.createElement('div');
    grid.className = 'daily-weekly-grid';

    const buildCardTable = (heading, headers, bodyRows, footRow) => {
      const card = document.createElement('div');
      card.className = 'glass-card';
      const h = document.createElement('h3');
      h.textContent = heading;
      h.style.margin = '0 0 8px 0';
      h.style.fontSize = '14px';
      const wrap = document.createElement('div');
      wrap.className = 'table-wrap';
      const tbl = document.createElement('table');
      tbl.className = 'audit-table';
      const thead = document.createElement('thead');
      const htr = document.createElement('tr');
      for (const col of headers) {
        const th = document.createElement('th');
        th.textContent = col;
        htr.appendChild(th);
      }
      thead.appendChild(htr);
      const tbody = document.createElement('tbody');
      for (const r of bodyRows) {
        const tr = document.createElement('tr');
        for (const v of r) {
          const td = document.createElement('td');
          td.textContent = String(v);
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
      tbl.append(thead, tbody);
      if (footRow) {
        const tfoot = document.createElement('tfoot');
        const ftr = document.createElement('tr');
        ftr.className = 'daily-print-totals-row';
        for (const v of footRow) {
          const td = document.createElement('td');
          td.textContent = String(v);
          ftr.appendChild(td);
        }
        tfoot.appendChild(ftr);
        tbl.appendChild(tfoot);
      }
      wrap.appendChild(tbl);
      card.append(h, wrap);
      return card;
    };

    grid.appendChild(buildCardTable(
      `Resumen por día (${weekly.rangeLabel || '7 días'})`,
      ['Día', 'Trabajos', 'Impresos', 'Copias', 'm²'],
      days.map((d) => [d.label, d.totalJobs, d.printedCount, `${d.totalCopies}V`, `${Number(d.totalSqm || 0).toFixed(2)} m²`]),
      ['TOTAL SEMANA', weekly.totalJobs, weekly.printedCount, `${weekly.totalCopies}V`, `${Number(weekly.totalSqm || 0).toFixed(2)} m²`]
    ));

    grid.appendChild(buildCardTable(
      'Material impreso en la semana',
      ['Material', 'Trabajos', 'Copias', 'm²', '%'],
      mats.map((m) => [m.code, m.count, `${m.copies}V`, `${Number(m.sqm || 0).toFixed(2)} m²`, `${m.pct}%`]),
      ['TOTAL', weekly.totalJobs, `${weekly.totalCopies}V`, `${Number(weekly.totalSqm || 0).toFixed(2)} m²`, '100%']
    ));

    if (advisors.length) {
      grid.appendChild(buildCardTable(
        'Resumen por Asesor',
        ['Asesor', 'Artes', 'm²'],
        advisors.map((a) => [a.name, a.count, `${Number(a.sqm || 0).toFixed(2)} m²`]),
        null
      ));
    }
    if (designers.length) {
      grid.appendChild(buildCardTable(
        'Resumen por Diseño',
        ['Diseñador', 'Artes', 'm²'],
        designers.map((d) => [d.name, d.count, `${Number(d.sqm || 0).toFixed(2)} m²`]),
        null
      ));
    }

    els.dailyPrintWeeklyPanel.replaceChildren(grid);
  }

  function prefersReducedMotion() {
    return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  let spotlightInitialized = false;
  function initInteractiveCardSpotlight() {
    if (spotlightInitialized || typeof document === 'undefined') return;
    spotlightInitialized = true;
    let rafId = 0;
    let pendingTarget = null;
    let cachedCard = null;
    let cachedRect = null;
    let pendingX = 0;
    let pendingY = 0;

    const invalidateSpotlightCache = () => {
      cachedCard = null;
      cachedRect = null;
    };
    window.addEventListener('scroll', invalidateSpotlightCache, { passive: true, capture: true });
    window.addEventListener('resize', invalidateSpotlightCache, { passive: true });

    document.addEventListener('pointermove', (ev) => {
      if (
        prefersReducedMotion() ||
        document.body?.dataset?.motion === 'reduced' ||
        document.body?.dataset?.lighting === 'stealth-minimal'
      ) {
        return;
      }
      const card = ev.target?.closest?.('.glass-card, .art-card, .fleet-printer-card, .art-summary-card, .monthly-kpi-card, .kpi-card, .stage-topbar');
      if (!card) return;
      pendingTarget = card;
      pendingX = ev.clientX;
      pendingY = ev.clientY;
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        if (!pendingTarget || !pendingTarget.isConnected) return;
        if (pendingTarget !== cachedCard || !cachedRect) {
          cachedCard = pendingTarget;
          cachedRect = pendingTarget.getBoundingClientRect();
        }
        if (!cachedRect || !cachedRect.width || !cachedRect.height) return;
        pendingTarget.style.setProperty('--mx', `${Math.round(pendingX - cachedRect.left)}px`);
        pendingTarget.style.setProperty('--my', `${Math.round(pendingY - cachedRect.top)}px`);
      });
    }, { passive: true });
  }

  const activeCounterAnimations = new WeakMap();
  function animateCounterText(el, targetValue, formatter) {
    if (!el || typeof formatter !== 'function') return;
    const prevRaf = activeCounterAnimations.get(el);
    if (prevRaf) window.cancelAnimationFrame(prevRaf);

    const endVal = Number(targetValue);
    if (!Number.isFinite(endVal) || prefersReducedMotion()) {
      el.dataset.animVal = String(Number.isFinite(endVal) ? endVal : 0);
      el.textContent = formatter(Number.isFinite(endVal) ? endVal : 0);
      return;
    }

    const startVal = Number(el.dataset.animVal);
    if (!Number.isFinite(startVal) || Math.abs(startVal - endVal) < 0.005) {
      el.dataset.animVal = String(endVal);
      el.textContent = formatter(endVal);
      return;
    }

    const durationMs = 360;
    const startTs = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - startTs) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const cur = startVal + (endVal - startVal) * eased;
      el.textContent = formatter(t >= 1 ? endVal : cur);
      if (t < 1 && el.isConnected) {
        activeCounterAnimations.set(el, window.requestAnimationFrame(step));
      } else {
        activeCounterAnimations.delete(el);
        el.dataset.animVal = String(endVal);
        el.textContent = formatter(endVal);
      }
    };
    activeCounterAnimations.set(el, window.requestAnimationFrame(step));
  }

  function renderDailyMonthlySummaryPanel(monthly) {
    if (!els.dailyPrintMonthlyPanel || !monthly) return;
    const weeks = Array.isArray(monthly.weeks) ? monthly.weeks : [];
    const days = Array.isArray(monthly.days) ? monthly.days : [];
    const mats = Array.isArray(monthly.materials) ? monthly.materials : [];
    const advisors = Array.isArray(monthly.advisors) ? monthly.advisors : [];
    const designers = Array.isArray(monthly.designers) ? monthly.designers : [];
    const cmyk = monthly.cmykMl || {};

    const root = document.createElement('div');
    root.className = 'monthly-dashboard';

    // 1. 6 Executive KPI Cards
    const kpiGrid = document.createElement('div');
    kpiGrid.className = 'monthly-kpi-grid';
    const kpis = [
      {
        label: 'Trabajos en el mes',
        val: String(monthly.totalJobs || 0),
        animTarget: Number(monthly.totalJobs || 0),
        fmt: (v) => String(Math.round(v)),
        sub: `${monthly.printedCount || 0} impresos · ${monthly.pendingCount || 0} pend.`,
      },
      {
        label: 'Producción total',
        val: `${Number(monthly.totalSqm || 0).toFixed(2)} m²`,
        animTarget: Number(monthly.totalSqm || 0),
        fmt: (v) => `${v.toFixed(2)} m²`,
        sub: `${monthly.activeDays || 0} días activos de ${monthly.daysInMonth || 30}`,
      },
      {
        label: 'Promedio diario activo',
        val: `${Number(monthly.dailyAvgSqm || 0).toFixed(2)} m²`,
        animTarget: Number(monthly.dailyAvgSqm || 0),
        fmt: (v) => `${v.toFixed(2)} m²`,
        sub: 'Por día con producción',
      },
      {
        label: 'Tinta estimada',
        val: Number(monthly.totalInkMl || 0) >= 1000
          ? `${Number(monthly.totalInkLiters || 0).toFixed(2)} L`
          : `${Number(monthly.totalInkMl || 0).toFixed(0)} ml`,
        animTarget: Number(monthly.totalInkMl || 0) >= 1000 ? Number(monthly.totalInkLiters || 0) : Number(monthly.totalInkMl || 0),
        fmt: Number(monthly.totalInkMl || 0) >= 1000
          ? (v) => `${v.toFixed(2)} L`
          : (v) => `${Math.round(v)} ml`,
        sub: `~${Number(monthly.totalInkMl || 0).toFixed(0)} ml totales`,
      },
      {
        label: 'Copias totales',
        val: `${monthly.totalCopies || 0}V`,
        animTarget: Number(monthly.totalCopies || 0),
        fmt: (v) => `${Math.round(v)}V`,
        sub: `${mats.length} material(es) distinto(s)`,
      },
      {
        label: 'Velocidad / Tiempo RIP',
        val: monthly.avgSpeedSqmPerHour > 0 ? `${Number(monthly.avgSpeedSqmPerHour).toFixed(1)} m²/h` : '--',
        animTarget: monthly.avgSpeedSqmPerHour > 0 ? Number(monthly.avgSpeedSqmPerHour) : null,
        fmt: (v) => `${v.toFixed(1)} m²/h`,
        sub: monthly.totalPrintMinutes > 0
          ? `${monthly.totalPrintMinutes} min medidos (${monthly.sessionCount || 0} ses.)`
          : 'Sin sesiones RIP en el mes',
      },
    ];
    kpis.forEach((k, kIdx) => {
      const box = document.createElement('div');
      box.className = 'monthly-kpi-card';
      box.style.setProperty('--stagger-i', String(kIdx));
      const lbl = document.createElement('span');
      lbl.className = 'art-summary-label';
      lbl.textContent = k.label;
      const val = document.createElement('strong');
      val.className = 'monthly-kpi-val';
      if (k.animTarget !== null && Number.isFinite(k.animTarget) && k.animTarget > 0) {
        val.dataset.animVal = '0';
        animateCounterText(val, k.animTarget, k.fmt);
      } else {
        val.textContent = k.val;
      }
      const sub = document.createElement('small');
      sub.className = 'meta-muted';
      sub.textContent = k.sub;
      box.append(lbl, val, sub);
      kpiGrid.appendChild(box);
    });
    root.appendChild(kpiGrid);

    // 2. CMYK ink distribution bar (if > 0)
    const totalCmyk = Number(cmyk.c || 0) + Number(cmyk.m || 0) + Number(cmyk.y || 0) + Number(cmyk.k || 0);
    if (totalCmyk > 0) {
      const cmykCard = document.createElement('div');
      cmykCard.className = 'glass-card monthly-subcard';
      const cmykTitle = document.createElement('h3');
      cmykTitle.textContent = `Consumo estimado de tinta CMYK (${Number(monthly.totalInkMl || 0).toFixed(0)} ml)`;
      const cmykBar = document.createElement('div');
      cmykBar.className = 'monthly-cmyk-bar';
      const channels = [
        { key: 'C', val: Number(cmyk.c || 0), cls: 'is-c' },
        { key: 'M', val: Number(cmyk.m || 0), cls: 'is-m' },
        { key: 'Y', val: Number(cmyk.y || 0), cls: 'is-y' },
        { key: 'K', val: Number(cmyk.k || 0), cls: 'is-k' },
      ];
      for (const ch of channels) {
        const seg = document.createElement('div');
        seg.className = `monthly-cmyk-seg ${ch.cls}`;
        seg.style.width = `${Math.max(4, (ch.val / totalCmyk) * 100).toFixed(1)}%`;
        seg.title = `${ch.key}: ${ch.val.toFixed(1)} ml`;
        cmykBar.appendChild(seg);
      }
      const cmykLegend = document.createElement('div');
      cmykLegend.className = 'art-summary-mats';
      for (const ch of channels) {
        const pill = document.createElement('span');
        pill.className = 'pill pill-neutral';
        pill.textContent = `${ch.key}: ${ch.val.toFixed(0)} ml (${((ch.val / totalCmyk) * 100).toFixed(0)}%)`;
        cmykLegend.appendChild(pill);
      }
      cmykCard.append(cmykTitle, cmykBar, cmykLegend);
      root.appendChild(cmykCard);
    }

    // 3. Daily trend CSS bar chart across the month
    if (days.length) {
      const chartCard = document.createElement('div');
      chartCard.className = 'glass-card monthly-subcard';
      const chHead = document.createElement('div');
      chHead.className = 'monthly-chart-head';
      const chTitle = document.createElement('h3');
      chTitle.textContent = `Producción diaria · ${monthly.monthLabel || monthly.monthKey}`;
      const chMax = Math.max(0.1, ...days.map((d) => Number(d.totalSqm || 0)));
      const chPeak = document.createElement('small');
      chPeak.className = 'meta-muted';
      chPeak.textContent = `Pico diario: ${chMax > 0.1 ? chMax.toFixed(2) : '0.00'} m²`;
      chHead.append(chTitle, chPeak);

      const chart = document.createElement('div');
      chart.className = 'monthly-daily-chart';
      for (const d of days) {
        const sqm = Number(d.totalSqm || 0);
        const hPct = sqm > 0 ? Math.max(8, Math.round((sqm / chMax) * 100)) : 2;
        const col = document.createElement('div');
        col.className = `monthly-day-col${sqm > 0 ? ' has-data' : ''}`;
        col.title = `Día ${d.dayNum}: ${d.totalJobs} trabajos · ${sqm.toFixed(2)} m² · ~${Number(d.totalInkMl || 0).toFixed(0)} ml`;
        const bar = document.createElement('div');
        bar.className = 'monthly-day-bar';
        bar.style.height = `${hPct}%`;
        const lbl = document.createElement('span');
        lbl.className = 'monthly-day-num';
        lbl.textContent = d.dayNum === 1 || d.dayNum % 5 === 0 || d.dayNum === days.length ? String(d.dayNum) : '';
        col.append(bar, lbl);
        chart.appendChild(col);
      }
      chartCard.append(chHead, chart);
      root.appendChild(chartCard);
    }

    // 4. Material breakdown visual bars + Weeks & People tables
    const grid = document.createElement('div');
    grid.className = 'daily-weekly-grid';

    const matCard = document.createElement('div');
    matCard.className = 'glass-card';
    const matH = document.createElement('h3');
    matH.textContent = 'm² y Tinta por material';
    matH.style.margin = '0 0 10px 0';
    matH.style.fontSize = '14px';
    matCard.appendChild(matH);
    if (!mats.length) {
      const em = document.createElement('div');
      em.className = 'empty-box';
      em.textContent = 'Sin materiales registrados este mes.';
      matCard.appendChild(em);
    } else {
      const barsWrap = document.createElement('div');
      barsWrap.className = 'monthly-mat-bars';
      for (const m of mats) {
        const row = document.createElement('div');
        row.className = 'monthly-mat-row';
        const top = document.createElement('div');
        top.className = 'monthly-mat-top';
        const left = document.createElement('strong');
        left.textContent = m.code;
        const right = document.createElement('span');
        right.className = 'meta-muted';
        const inkBit = m.inkMl > 0 ? ` · 💧${Number(m.inkMl).toFixed(0)}ml` : '';
        right.textContent = `${m.count} trab. (${m.copies}V) · ${Number(m.sqm || 0).toFixed(2)} m² (${m.pct}%)${inkBit}`;
        top.append(left, right);
        const track = document.createElement('div');
        track.className = 'monthly-mat-track';
        const fill = document.createElement('div');
        fill.className = 'monthly-mat-fill';
        fill.style.width = `${Math.max(3, Math.min(100, Number(m.pct || 0)))}%`;
        track.appendChild(fill);
        row.append(top, track);
        barsWrap.appendChild(row);
      }
      matCard.appendChild(barsWrap);
    }
    grid.appendChild(matCard);

    const buildTableCard = (heading, headers, bodyRows, footRow) => {
      const card = document.createElement('div');
      card.className = 'glass-card';
      const h = document.createElement('h3');
      h.textContent = heading;
      h.style.margin = '0 0 8px 0';
      h.style.fontSize = '14px';
      const wrap = document.createElement('div');
      wrap.className = 'table-wrap';
      const tbl = document.createElement('table');
      tbl.className = 'audit-table';
      const thead = document.createElement('thead');
      const htr = document.createElement('tr');
      for (const col of headers) {
        const th = document.createElement('th');
        th.textContent = col;
        htr.appendChild(th);
      }
      thead.appendChild(htr);
      const tbody = document.createElement('tbody');
      for (const r of bodyRows) {
        const tr = document.createElement('tr');
        for (const v of r) {
          const td = document.createElement('td');
          td.textContent = String(v);
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
      tbl.append(thead, tbody);
      if (footRow) {
        const tfoot = document.createElement('tfoot');
        const ftr = document.createElement('tr');
        ftr.className = 'daily-print-totals-row';
        for (const v of footRow) {
          const td = document.createElement('td');
          td.textContent = String(v);
          ftr.appendChild(td);
        }
        tfoot.appendChild(ftr);
        tbl.appendChild(tfoot);
      }
      wrap.appendChild(tbl);
      card.append(h, wrap);
      return card;
    };

    grid.appendChild(buildTableCard(
      `Semanas de ${monthly.monthLabel || monthly.monthKey}`,
      ['Semana', 'Trabajos', 'Impresos', 'm²', 'Tinta'],
      weeks.map((w) => [w.label, w.totalJobs, w.printedCount, `${Number(w.totalSqm || 0).toFixed(2)} m²`, `${Number(w.totalInkMl || 0).toFixed(0)} ml`]),
      ['TOTAL MES', monthly.totalJobs, monthly.printedCount, `${Number(monthly.totalSqm || 0).toFixed(2)} m²`, `${Number(monthly.totalInkMl || 0).toFixed(0)} ml`]
    ));

    if (advisors.length) {
      grid.appendChild(buildTableCard(
        'Top Asesores del Mes',
        ['Asesor', 'Artes', 'm²'],
        advisors.map((a) => [a.name, a.count, `${Number(a.sqm || 0).toFixed(2)} m²`]),
        null
      ));
    }
    if (designers.length) {
      grid.appendChild(buildTableCard(
        'Top Diseñadores del Mes',
        ['Diseñador', 'Artes', 'm²'],
        designers.map((d) => [d.name, d.count, `${Number(d.sqm || 0).toFixed(2)} m²`]),
        null
      ));
    }

    // Optional configured monthly production cost summary (remains hidden unless user configured unit costs > 0)
    const hasUnitCosts = Object.values(consumablesStockMap || {}).some((c) => Number(c?.unitCost || 0) > 0);
    if (hasUnitCosts) {
      let monthMatCost = 0;
      for (const m of mats) {
        const key = window.vcProdIntel?.normalizeMaterialItemKey?.(m.code) || String(m.code || '').toUpperCase();
        const price = Number(consumablesStockMap[key]?.unitCost || 0);
        if (price > 0) monthMatCost += Number(m.sqm || 0) * price;
      }
      const monthInkCost = (Number(cmyk.c || 0) * Number(consumablesStockMap.INK_C?.unitCost || 0))
        + (Number(cmyk.m || 0) * Number(consumablesStockMap.INK_M?.unitCost || 0))
        + (Number(cmyk.y || 0) * Number(consumablesStockMap.INK_Y?.unitCost || 0))
        + (Number(cmyk.k || 0) * Number(consumablesStockMap.INK_K?.unitCost || 0));
      const monthMachCost = machineHourlyCost > 0 && Number(monthly.totalPrintMinutes || 0) > 0
        ? (Number(monthly.totalPrintMinutes) / 60) * machineHourlyCost
        : 0;
      const monthTotalCost = monthMatCost + monthInkCost + monthMachCost;
      if (monthTotalCost > 0) {
        const costBanner = document.createElement('div');
        costBanner.className = 'glass-card monthly-subcard';
        const h = document.createElement('h3');
        h.textContent = `Costo estimado de producción del mes: $${monthTotalCost.toFixed(2)}`;
        const p = document.createElement('p');
        p.className = 'meta-muted';
        p.textContent = `Materiales: $${monthMatCost.toFixed(2)} · Tinta CMYK: $${monthInkCost.toFixed(2)}${monthMachCost > 0 ? ` · Máquina: $${monthMachCost.toFixed(2)}` : ''}`;
        costBanner.append(h, p);
        root.appendChild(costBanner);
      }
    }

    root.appendChild(grid);
    els.dailyPrintMonthlyPanel.replaceChildren(root);
  }

  function getLocalDateKeyFromIso(rawIso) {
    if (!rawIso) return '';
    const d = new Date(rawIso);
    if (Number.isNaN(d.getTime())) return String(rawIso).slice(0, 10);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  async function refreshRipOrderSyncProposals() {
    if (!els.ripOrderSyncList || typeof window.letopBridge?.getRipOrderSyncProposals !== 'function') return;
    if (els.ripOrderSyncRefreshBtn) els.ripOrderSyncRefreshBtn.disabled = true;
    try {
      const res = await window.letopBridge.getRipOrderSyncProposals();
      const proposals = Array.isArray(res?.proposals) ? res.proposals : [];
      if (!proposals.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-box';
        empty.textContent = 'Sin cruces automáticos pendientes entre .prn del RIP y órdenes abiertas.';
        els.ripOrderSyncList.replaceChildren(empty);
        return;
      }
      const frag = document.createDocumentFragment();
      for (const p of proposals) {
        const row = document.createElement('div');
        row.className = 'rip-waste-repeat-row';
        const info = document.createElement('div');
        const title = document.createElement('strong');
        title.textContent = `${p.orderCode || p.customerName || 'Orden'} · ${p.artFileName || p.prnFileName}`;
        const meta = document.createElement('div');
        meta.className = 'meta-muted';
        meta.textContent = `PRN: ${p.prnFileName} · ${p.materialCode || 'OTRO'} · ${Number(p.estimatedM2 || 0).toFixed(2)} m² · Confianza ${Math.round((p.confidence || 0) * 100)}%`;
        info.append(title, meta);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = p.stepId ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm';
        btn.textContent = p.stepId ? 'Marcar Impreso' : 'Sin sub-orden abierta';
        btn.disabled = !p.stepId;
        if (p.stepId) {
          btn.addEventListener('click', async () => {
            btn.disabled = true;
            btn.textContent = 'Actualizando…';
            try {
              const applyRes = await window.letopBridge.applyRipOrderSync({
                stepId: p.stepId,
                orderCode: p.orderCode,
                prnFileName: p.prnFileName,
                estimatedM2: p.estimatedM2,
              });
              if (applyRes?.ok) {
                showToast(applyRes.message || 'Orden marcada como Impreso.', 'success');
                await refreshRipOrderSyncProposals();
              } else {
                btn.disabled = false;
                btn.textContent = 'Marcar Impreso';
                showToast(applyRes?.message || 'No se pudo actualizar la orden.', 'error');
              }
            } catch (err) {
              btn.disabled = false;
              btn.textContent = 'Marcar Impreso';
              showToast(err?.message || 'Error aplicando cruce.', 'error');
            }
          });
        }
        row.append(info, btn);
        frag.appendChild(row);
      }
      els.ripOrderSyncList.replaceChildren(frag);
    } finally {
      if (els.ripOrderSyncRefreshBtn) els.ripOrderSyncRefreshBtn.disabled = false;
    }
  }

  async function refreshDailyPrintLog() {
    const request = ++dailyPrintRequest;
    els.dailyPrintRefresh.disabled = true;
    els.dailyPrintMessage.textContent = 'Cargando historial…';
    try {
      if (typeof window.letopBridge.getDailyPrintLog !== 'function') throw new Error('unavailable');
      const selVal = String(els.dailyPrintDateSelect?.value || '');
      const mode = activeDailyPeriod === 'month'
        ? 'month'
        : ((activeDailyPeriod === 'week' || selVal === 'week') ? 'week' : 'day');
      const dateKey = mode === 'day' && /^\d{4}-\d{2}-\d{2}$/.test(selVal) ? selVal : '';
      const monthKey = String(els.dailyPrintMonthSelect?.value || '');
      const onlyPrinted = els.dailyPrintOnlyPrinted ? Boolean(els.dailyPrintOnlyPrinted.checked) : true;
      syncDailyPeriodUi(mode);

      const result = await window.letopBridge.getDailyPrintLog({ mode, dateKey, monthKey, onlyPrinted });
      if (request !== dailyPrintRequest) return;
      if (!result || result.error || !Array.isArray(result.entries)) throw new Error(result?.error || 'invalid response');

      if (els.dailyPrintDateSelect && Array.isArray(result.weekDays)) {
        const currentChoice = selVal || result.selectedDateKey || result.todayKey;
        const fragOpt = document.createDocumentFragment();
        for (const wd of result.weekDays) {
          const opt = document.createElement('option');
          opt.value = wd.dateKey;
          opt.textContent = wd.label;
          fragOpt.appendChild(opt);
        }
        const weekOpt = document.createElement('option');
        weekOpt.value = 'week';
        weekOpt.textContent = 'Resumen Semanal (Solo datos generales)';
        fragOpt.appendChild(weekOpt);
        els.dailyPrintDateSelect.replaceChildren(fragOpt);
        const validChoice = mode === 'week'
          ? 'week'
          : (result.weekDays.some((w) => w.dateKey === currentChoice) ? currentChoice : (result.selectedDateKey || result.todayKey));
        els.dailyPrintDateSelect.value = validChoice;
      }

      if (els.dailyPrintMonthSelect && Array.isArray(result.availableMonths)) {
        const fragM = document.createDocumentFragment();
        for (const m of result.availableMonths) {
          const opt = document.createElement('option');
          opt.value = m.monthKey;
          opt.textContent = m.label;
          fragM.appendChild(opt);
        }
        els.dailyPrintMonthSelect.replaceChildren(fragM);
        els.dailyPrintMonthSelect.value = result.selectedMonthKey || result.availableMonths[0]?.monthKey || '';
      }

      const activeDayLabel = result.weekDays?.find((w) => w.dateKey === result.selectedDateKey)?.label || result.selectedDateKey || 'Hoy';

      if (mode === 'month' && result.monthlySummary) {
        els.dailyPrintTableWrap?.classList.add('hidden');
        els.dailyPrintWeeklyPanel?.classList.add('hidden');
        els.dailyPrintMonthlyPanel?.classList.remove('hidden');
        renderDailyMaterialSummaryBar(result.monthlySummary);
        renderDailyMonthlySummaryPanel(result.monthlySummary);
        latestDailyPrintReportItems = [];
        latestDailyPrintReportMeta = {
          reportMode: 'monthly',
          weeklySummary: result.weeklySummary,
          monthlySummary: result.monthlySummary,
          selectedDateKey: result.monthlySummary.monthKey,
          selectedLabel: result.monthlySummary.monthLabel,
        };
        const inkNote = result.monthlySummary.totalInkMl > 0
          ? ` · 💧 ~${Number(result.monthlySummary.totalInkMl).toFixed(0)} ml (${Number(result.monthlySummary.totalInkLiters || 0).toFixed(2)} L)`
          : '';
        els.dailyPrintMessage.textContent = `Vista del Mes (${result.monthlySummary.monthLabel}): ${result.monthlySummary.totalJobs} trabajos · ${result.monthlySummary.totalCopies}V · ${Number(result.monthlySummary.totalSqm || 0).toFixed(2)} m²${inkNote}.`;
      } else if (mode === 'week' && result.weeklySummary) {
        els.dailyPrintTableWrap?.classList.add('hidden');
        els.dailyPrintMonthlyPanel?.classList.add('hidden');
        els.dailyPrintWeeklyPanel?.classList.remove('hidden');
        renderDailyMaterialSummaryBar(result.weeklySummary);
        renderDailyWeeklySummaryPanel(result.weeklySummary);
        latestDailyPrintReportItems = [];
        latestDailyPrintReportMeta = {
          reportMode: 'weekly',
          weeklySummary: result.weeklySummary,
          monthlySummary: null,
          selectedDateKey: 'week',
          selectedLabel: result.weeklySummary.rangeLabel,
        };
        els.dailyPrintMessage.textContent = `Resumen Semanal (${result.weeklySummary.rangeLabel}): ${result.weeklySummary.totalJobs} trabajos · ${result.weeklySummary.totalCopies}V · ${Number(result.weeklySummary.totalSqm || 0).toFixed(2)} m².`;
      } else {
        els.dailyPrintWeeklyPanel?.classList.add('hidden');
        els.dailyPrintMonthlyPanel?.classList.add('hidden');
        els.dailyPrintTableWrap?.classList.remove('hidden');
        const reportItems = [];
        const fragment = document.createDocumentFragment();
        const qEntries = Array.isArray(result.queueEntries) ? result.queueEntries : [];
        let totalCopies = 0;
        let totalSqm = 0;

        qEntries.forEach((q, idx) => {
          const row = document.createElement('tr');
          const numCell = document.createElement('td');
          numCell.textContent = String(idx + 1);

          const thumbCell = document.createElement('td');
          const thumbSrc = q.thumbDataUrl || q.thumbUrl || '';
          if (thumbSrc) {
            const img = document.createElement('img');
            img.className = 'daily-print-thumb';
            img.src = thumbSrc;
            img.alt = '';
            img.loading = 'lazy';
            thumbCell.appendChild(img);
          } else {
            thumbCell.textContent = '—';
          }

          const timeCell = document.createElement('td');
          const timeText = observedDate(q.printed_at || q.detected_at);
          timeCell.textContent = timeText;

          const label = q.job_title || q.file_name || 'Arte en cola';
          const jobCell = document.createElement('td');
          const strong = document.createElement('strong');
          strong.textContent = label;
          jobCell.appendChild(strong);
          const tagList = (Array.isArray(q.allTags) ? q.allTags : []).filter((tg) => !/^Diseñ[oa]:\s*(?:[A-Z]:)?S-1-\d+/i.test(String(tg || '')));
          if (tagList.length) {
            const tagsDiv = document.createElement('div');
            tagsDiv.className = 'daily-print-tags';
            for (const tg of tagList.slice(0, 6)) {
              const sp = document.createElement('span');
              sp.className = 'pill pill-neutral';
              sp.textContent = tg;
              tagsDiv.appendChild(sp);
            }
            jobCell.appendChild(tagsDiv);
          }

          const matCode = (q.material_code || 'OTRO').toUpperCase().replace(/_/g, ' ');
          const matCell = document.createElement('td');
          matCell.textContent = matCode;

          const copiesVal = Math.max(1, Number(q.copies) || 1);
          const sizeStr = q.width_cm && q.height_cm ? `${q.width_cm}×${q.height_cm} cm · ${copiesVal}V` : `${copiesVal}V`;
          const sizeCell = document.createElement('td');
          sizeCell.textContent = sizeStr;

          const sqmVal = Number(q.totalSqm) || 0;
          totalCopies += copiesVal;
          totalSqm += sqmVal;
          const sqmCell = document.createElement('td');
          sqmCell.textContent = sqmVal > 0 ? `${sqmVal.toFixed(2)} m²` : '—';

          const statusText = q.status === 'printed'
            ? (q.printed_folder ? `Impreso (${q.printed_folder})` : 'Impreso')
            : (q.sentToRip ? 'Enviado a RIP' : (q.status === 'ready' ? 'Miniatura lista' : 'Pendiente'));
          const statusCell = document.createElement('td');
          statusCell.textContent = statusText;

          row.append(numCell, thumbCell, timeCell, jobCell, matCell, sizeCell, sqmCell, statusCell);
          fragment.appendChild(row);

          reportItems.push({
            timeText,
            sourceText: q.designer_name ? `Diseño: ${q.designer_name}` : 'New Artes Finales',
            jobText: label,
            sizeText: q.width_cm && q.height_cm ? `${q.width_cm}×${q.height_cm} cm` : '—',
            widthCm: q.width_cm,
            heightCm: q.height_cm,
            copies: copiesVal,
            totalSqm: sqmVal,
            materialCode: q.material_code || '',
            materialText: matCode,
            tags: tagList,
            statusText,
            isUrgent: Boolean(q.isUrgent),
            thumbPath: q.thumbPath || '',
            thumbDataUrl: q.thumbDataUrl || '',
            thumbUrl: q.thumbUrl || '',
          });
        });

        for (const entry of result.entries) {
          const matchedAlready = qEntries.some((q) => {
            const qBase = String(q?.file_name || '').replace(/\.[^.]+$/, '').toLowerCase();
            const eBase = String(entry?.jobFile || '').replace(/\.[^.]+$/, '').toLowerCase();
            return qBase && eBase && (qBase === eBase || qBase.includes(eBase) || eBase.includes(qBase));
          });
          if (matchedAlready) continue;
          const idx = reportItems.length + 1;
          const row = document.createElement('tr');
          const timeText = observedDate(entry.observedAt);
          for (const value of [idx, '—', timeText, observedFile(entry.jobFile), observedProgress(entry.progressPercent), '1V', '—', `Lectura RIP · ${entry.printerName || 'Local'}`]) {
            const cell = document.createElement('td');
            cell.textContent = String(value);
            row.appendChild(cell);
          }
          fragment.appendChild(row);
          totalCopies += 1;
          reportItems.push({
            timeText,
            sourceText: entry.printerName || 'RIP Local',
            jobText: observedFile(entry.jobFile),
            sizeText: '—',
            copies: 1,
            materialText: observedProgress(entry.progressPercent),
            tags: [entry.printerName || 'RIP'],
            statusText: 'Lectura RIP',
          });
        }

        if (els.dailyPrintTotalsFoot) {
          if (reportItems.length) {
            const trFoot = document.createElement('tr');
            trFoot.className = 'daily-print-totals-row';
            const cells = [
              'TOTALES',
              `${reportItems.length} imp.`,
              activeDayLabel,
              `${result.dailySummary?.materials?.length || 0} material(es)`,
              '—',
              `${totalCopies} copias`,
              `${totalSqm.toFixed(2)} m²`,
              result.dailySummary?.totalInkMl > 0 ? `💧~${result.dailySummary.totalInkMl} ml` : '—',
            ];
            for (const txt of cells) {
              const td = document.createElement('td');
              td.textContent = String(txt);
              trFoot.appendChild(td);
            }
            els.dailyPrintTotalsFoot.replaceChildren(trFoot);
          } else {
            els.dailyPrintTotalsFoot.replaceChildren();
          }
        }

        latestDailyPrintReportItems = reportItems;
        latestDailyPrintReportMeta = {
          reportMode: 'daily',
          weeklySummary: result.weeklySummary,
          selectedDateKey: result.selectedDateKey,
          selectedLabel: activeDayLabel,
        };
        els.dailyPrintRows.replaceChildren(fragment);
        renderDailyMaterialSummaryBar(result.dailySummary);
        els.dailyPrintMessage.textContent = reportItems.length
          ? `${activeDayLabel}: ${reportItems.length} registro(s) · ${totalCopies} copias · ${totalSqm.toFixed(2)} m²${onlyPrinted ? ' (solo impresos)' : ''}.`
          : `Sin registros para ${activeDayLabel}${onlyPrinted ? ' (prueba desmarcar «Solo impresos»)' : ''}.`;
      }

      renderRipDiskLogs(result.ripDiskLogs);
      renderRipCriticalAlerts(result.ripAlerts);
      renderRipWasteAudit(result.wasteReport);
      void refreshRipOrderSyncProposals().catch(() => {});
    } catch (err) {
      if (request !== dailyPrintRequest) return;
      console.warn('refreshDailyPrintLog error:', err);
      latestDailyPrintReportItems = [];
      els.dailyPrintRows.replaceChildren();
      els.dailyPrintTotalsFoot?.replaceChildren();
      renderDailyMaterialSummaryBar(null);
      renderRipDiskLogs(null);
      renderRipCriticalAlerts([]);
      renderRipWasteAudit(null);
      els.dailyPrintMessage.textContent = 'No se pudo consultar el historial local. Intenta actualizar.';
    } finally {
      if (request === dailyPrintRequest) els.dailyPrintRefresh.disabled = false;
    }
  }

  function renderTelemetry(telemetry) {
    const tele = telemetry || {};
    els.teleJobLabel.textContent = tele.activeJobTitle || tele.windowTitle || 'Sin trabajo detectado';
    els.teleStatusPill.textContent = tele.detectedStatusText || tele.statusHint || 'Sin señal';
    els.teleStatusPill.className =
      tele.statusHint === 'printing'
        ? 'pill pill-success'
        : tele.statusHint === 'paused'
          ? 'pill pill-amber'
          : 'pill pill-neutral';

    if (typeof tele.progressPercent === 'number') {
      const eta = tele.etaMinutes ? ` · ETA ~${tele.etaMinutes} min` : '';
      els.teleProgressText.textContent = `${tele.progressPercent}%${eta}`;
      els.teleProgressBar.style.width = `${Math.max(0, Math.min(100, tele.progressPercent))}%`;
    } else {
      els.teleProgressText.textContent = '--';
      els.teleProgressBar.style.width = '0%';
    }

    const ink = tele.inkBreakdown || {};
    for (const ch of ['C', 'M', 'Y', 'K', 'W']) {
      const el = inkChannelEls[ch];
      if (el) el.textContent = typeof ink[ch] === 'number' ? `${ink[ch]}%` : '--';
    }

    const lines = [];
    if (tele.windowTitle) lines.push(`Ventana: ${tele.windowTitle}`);
    if (Array.isArray(tele.inkReadings) && tele.inkReadings.length) {
      lines.push(`Tinta: ${tele.inkReadings.slice(0, 4).join(' | ')}`);
    }
    if (Array.isArray(tele.metersReadings) && tele.metersReadings.length) {
      lines.push(`Metros: ${tele.metersReadings.slice(0, 4).join(' | ')}`);
    }
    if (tele.logFile) {
      lines.push(`Log RIP: ${tele.logFile}${tele.lastLogLine ? ` — ${tele.lastLogLine}` : ''}`);
    }
    els.telemetrySummary.textContent = lines.length ? lines.join('\n') : 'Sin lecturas detectadas todavía.';
  }

  function renderMaintenanceAndAudit(state) {
    const m = state.maintenance || {};
    els.maintLastCleanText.textContent = `Última limpieza: ${formatDateTime(m.lastCleaningAt)}`;
    if (m.needsMaintenance) {
      els.maintStatusPill.textContent = 'Limpieza recomendada';
      els.maintStatusPill.className = 'pill pill-amber';
      els.navMaintDot.classList.remove('hidden');
    } else {
      els.maintStatusPill.textContent = 'Al día';
      els.maintStatusPill.className = 'pill pill-success';
      els.navMaintDot.classList.add('hidden');
    }

    els.kpiMetersToday.textContent = `${Number(m.metersToday || 0).toFixed(1)} m²`;
    els.kpiMetersTotal.textContent = `${Number(m.metersTotal || 0).toFixed(1)} m²`;
    els.kpiHoursToday.textContent = `${Number(m.hoursActiveToday || 0).toFixed(1)} h`;
    els.kpiIdleMins.textContent =
      m.idleMinutesSincePrint !== null && m.idleMinutesSincePrint !== undefined ? `${m.idleMinutesSincePrint} min` : '--';

    // Loaded roll tracker
    if (els.loadedRollStatusPill && els.loadedRollMeta && els.loadedRollProgressBar) {
      const roll = state.config?.loadedRoll || {};
      const hasRoll = Boolean(roll.mediaName || Number(roll.totalMeters) > 0 || Number(roll.remainingMeters) > 0);
      const total = Number(roll.totalMeters || 0);
      const rem = Number(roll.remainingMeters || 0);
      const lowLimit = Number(roll.lowAlertMeters ?? 5);
      const pct = total > 0 ? Math.max(0, Math.min(100, Math.round((rem / total) * 100))) : 0;
      els.loadedRollProgressBar.style.width = `${pct}%`;
      if (!hasRoll) {
        els.loadedRollStatusPill.textContent = 'Sin configurar';
        els.loadedRollStatusPill.className = 'pill pill-neutral';
        els.loadedRollMeta.textContent = 'Registra el rollo cargado para descontar metros y recibir alertas antes de quedarte sin material.';
      } else if (rem <= 0) {
        els.loadedRollStatusPill.textContent = 'Agotado (0 m)';
        els.loadedRollStatusPill.className = 'pill pill-danger';
        els.loadedRollMeta.textContent = `${roll.mediaName || 'Rollo'}${roll.widthMeters ? ` · ${roll.widthMeters}m ancho` : ''} — 0 / ${total} m`;
      } else if (lowLimit > 0 && rem <= lowLimit) {
        els.loadedRollStatusPill.textContent = `Rollo bajo (${rem} m)`;
        els.loadedRollStatusPill.className = 'pill pill-amber';
        els.loadedRollMeta.textContent = `${roll.mediaName || 'Rollo'}${roll.widthMeters ? ` · ${roll.widthMeters}m ancho` : ''} — quedan ${rem} de ${total} m (${pct}%)`;
      } else {
        els.loadedRollStatusPill.textContent = `${rem} m restantes`;
        els.loadedRollStatusPill.className = 'pill pill-success';
        els.loadedRollMeta.textContent = `${roll.mediaName || 'Rollo'}${roll.widthMeters ? ` · ${roll.widthMeters}m ancho` : ''} — ${rem} / ${total} m (${pct}%)`;
      }
    }

    // Shift Checklist Status & History
    if (els.shiftOpeningPill && els.shiftClosingPill) {
      const sh = state.shiftStatus || {};
      els.shiftOpeningPill.textContent = sh.openingDone ? 'Apertura: OK' : 'Apertura: Pend.';
      els.shiftOpeningPill.className = sh.openingDone ? 'pill pill-success' : 'pill pill-amber';
      els.shiftClosingPill.textContent = sh.closingDone ? 'Cierre: OK' : 'Cierre: Pend.';
      els.shiftClosingPill.className = sh.closingDone ? 'pill pill-success' : 'pill pill-neutral';
      if (els.shiftChecklistMeta && sh.lastAt) {
        els.shiftChecklistMeta.textContent = `Última firma hoy: ${sh.lastType === 'cierre' ? 'Cierre' : 'Apertura'} por ${sh.lastOperator || 'Operador'} a las ${formatTime(sh.lastAt)}`;
      }
    }
    if (els.shiftHistoryList) {
      const shiftItems = Array.isArray(state.config?.shiftChecklists) ? state.config.shiftChecklists.slice(0, 5) : [];
      const shiftSig = `${shiftItems.length}|${shiftItems[0]?.timestamp || ''}|${shiftItems[0]?.shiftType || ''}`;
      if (hasRenderChanged('shiftHistory', shiftSig)) {
        if (!shiftItems.length) {
          els.shiftHistoryList.textContent = 'Sin checklists firmados todavía.';
        } else {
          const frag = document.createDocumentFragment();
          for (const item of shiftItems) {
            const line = document.createElement('div');
            const word = item.shiftType === 'cierre' ? 'Cierre' : 'Apertura';
            line.textContent = `${item.dateKey || ''} ${formatTime(item.timestamp)} · ${word} · ${item.operatorName} · ${item.allPassed ? '4/4 OK' : 'Con pendientes'}${item.notes ? ` — ${item.notes}` : ''}`;
            frag.appendChild(line);
          }
          els.shiftHistoryList.replaceChildren(frag);
        }
      }
    }

    // Waste Radar KPIs & List
    if (els.kpiWasteToday && els.kpiWasteMonth) {
      const ws = state.wasteStats || {};
      els.kpiWasteToday.textContent = `${Number(ws.wasteMetersToday || 0).toFixed(1)} m²`;
      els.kpiWasteCountToday.textContent = String(ws.wasteCountToday || 0);
      els.kpiWasteMonth.textContent = `${Number(ws.wasteMetersMonth || 0).toFixed(1)} m²`;
      els.kpiWasteTopReason.textContent = ws.topReasonLabel || '--';
    }
    if (els.wasteList) {
      const wasteItems = Array.isArray(state.config?.wasteLog) ? state.config.wasteLog.slice(0, 6) : [];
      const wasteSig = `${wasteItems.length}|${wasteItems[0]?.timestamp || ''}|${wasteItems[0]?.lostMeters || ''}`;
      if (hasRenderChanged('wasteList', wasteSig)) {
        if (!wasteItems.length) {
          els.wasteList.textContent = 'Sin mermas registradas.';
        } else {
          const frag = document.createDocumentFragment();
          for (const item of wasteItems) {
            const line = document.createElement('div');
            line.textContent = `${item.dateKey || ''} ${formatTime(item.timestamp)} · ${item.reasonLabel} · ${Number(item.lostMeters || 0).toFixed(1)} m²${item.notes ? ` — ${item.notes}` : ''}`;
            frag.appendChild(line);
          }
          els.wasteList.replaceChildren(frag);
        }
      }
    }

    // Hands-Free Status Pill
    if (els.handsFreeStatusPill && els.handsFreeStatusText) {
      const hfCfg = state.config?.handsFree || {};
      const hfSt = state.handsFreeStatus || { active: false, registered: [], failed: [] };
      if (!hfCfg.enabled) {
        els.handsFreeStatusPill.textContent = 'Inactivo';
        els.handsFreeStatusPill.className = 'pill pill-neutral';
        els.handsFreeStatusText.textContent = 'Activa el interruptor y guarda para registrar atajos globales en Windows.';
      } else if (hfSt.failed?.length) {
        els.handsFreeStatusPill.textContent = 'Con avisos';
        els.handsFreeStatusPill.className = 'pill pill-amber';
        els.handsFreeStatusText.textContent = `No registrados: ${hfSt.failed.map((f) => `${f.accelerator} (${f.reason})`).join(' · ')}`;
      } else {
        els.handsFreeStatusPill.textContent = `Activo (${hfSt.registered?.length || 0})`;
        els.handsFreeStatusPill.className = 'pill pill-success';
        els.handsFreeStatusText.textContent = (hfSt.registered || []).map((r) => `${r.action}: ${r.accelerator}`).join(' · ') || 'Sin teclas asignadas.';
      }
    }

    // Audit table (memoized)
    const entries = Array.isArray(state.auditLog) ? state.auditLog : [];
    els.auditCountPill.textContent = `${entries.length} ${entries.length === 1 ? 'registro' : 'registros'}`;
    const auditSig = `${entries.length}|${entries[0]?.timestamp || ''}|${entries[entries.length - 1]?.timestamp || ''}`;
    if (hasRenderChanged('auditLog', auditSig)) {
      if (!entries.length) {
        els.auditTableBody.innerHTML =
          '<tr><td colspan="6" class="empty-cell">Aún no hay comandos registrados en la bitácora.</td></tr>';
      } else {
        const frag = document.createDocumentFragment();
        for (const item of entries) {
          const tr = document.createElement('tr');
          const tdTime = document.createElement('td');
          tdTime.textContent = formatTime(item.timestamp);
          const tdOp = document.createElement('td');
          tdOp.textContent = item.operatorName || 'Operador';
          const tdSrc = document.createElement('td');
          tdSrc.textContent = item.source || 'pc';
          const tdAct = document.createElement('td');
          tdAct.textContent = item.label || item.action || '';
          const tdOk = document.createElement('td');
          const pill = document.createElement('span');
          pill.className = item.ok ? 'pill pill-success' : 'pill pill-danger';
          pill.textContent = item.ok ? 'OK' : 'Error';
          tdOk.appendChild(pill);
          const tdMsg = document.createElement('td');
          tdMsg.textContent = item.message || '';
          tr.append(tdTime, tdOp, tdSrc, tdAct, tdOk, tdMsg);
          frag.appendChild(tr);
        }
        els.auditTableBody.replaceChildren(frag);
      }
    }
  }

  function createLogRowElement(item) {
    const row = document.createElement('div');
    row.className = 'log-item';
    const timeSpan = document.createElement('span');
    timeSpan.className = 'log-time';
    timeSpan.textContent = formatTime(item.timestamp);
    const level = ['success', 'info', 'warn', 'error'].includes(item.level) ? item.level : 'info';
    const tagSpan = document.createElement('span');
    tagSpan.className = `log-tag tag-${level}`;
    tagSpan.textContent = level === 'success' ? 'OK' : level === 'warn' ? 'AVISO' : level === 'error' ? 'ERROR' : 'INFO';
    const msgSpan = document.createElement('span');
    msgSpan.className = 'log-msg';
    msgSpan.textContent = item.message || '';
    row.append(timeSpan, tagSpan, msgSpan);
    return row;
  }

  function renderLogs(logs) {
    const entries = Array.isArray(logs) ? logs : [];
    els.logsCountPill.textContent = `${entries.length} ${entries.length === 1 ? 'evento' : 'eventos'}`;
    const logsSig = `${entries.length}|${entries[0]?.timestamp || ''}|${entries[0]?.message || ''}`;
    if (!hasRenderChanged('logs', logsSig)) return;
    if (!entries.length) {
      els.logsContainer.innerHTML = '<div class="empty-box">Esperando actividad del puente...</div>';
      return;
    }
    const frag = document.createDocumentFragment();
    for (const item of entries) {
      frag.appendChild(createLogRowElement(item));
    }
    els.logsContainer.replaceChildren(frag);
  }

  function renderTargetSummary(state) {
    const prof = state.config?.targetProfile || {};
    if (els.viewModeSelect) {
      const gp = state.config?.googleProfile || null;
      const allowedModes = Array.isArray(gp?.allowedViewModes) && gp.allowedViewModes.length
        ? new Set(gp.allowedViewModes)
        : null;
      for (const opt of Array.from(els.viewModeSelect.options || [])) {
        const permit = !allowedModes || allowedModes.has(opt.value);
        opt.hidden = !permit;
        opt.disabled = !permit;
      }
      const lockedSingle = Boolean(allowedModes && allowedModes.size <= 1);
      els.viewModeSelect.disabled = lockedSingle;
      els.viewModeSelect.title = gp
        ? `Rol Google (${gp.roleSummary || 'Asignado'}): ${lockedSingle ? 'vista fija por permisos.' : 'puedes alternar entre tus vistas permitidas.'}`
        : 'Cambiar modo de vista';
      if (els.sidebarGoogleRoleHint) {
        if (gp && gp.roleSummary) {
          els.sidebarGoogleRoleHint.textContent = gp.userEmail
            ? `Google: ${gp.roleSummary} (${gp.userEmail})`
            : `Google: ${gp.roleSummary}`;
          els.sidebarGoogleRoleHint.classList.remove('hidden');
        } else {
          els.sidebarGoogleRoleHint.textContent = '';
          els.sidebarGoogleRoleHint.classList.add('hidden');
        }
      }
    }

    const st = state.appStatus || state.letop || {};
    const parts = [];
    if (prof.processName) parts.push(`Proceso: ${prof.processName}`);
    if (prof.windowMatch) parts.push(`Título: "${prof.windowMatch}"`);
    if (prof.className) parts.push(`Clase: ${prof.className}`);
    if (st.found && st.clientWidth > 0) parts.push(`Área: ${st.clientWidth}×${st.clientHeight}px`);
    if (st.isElevated) parts.push('Administrador');
    els.targetProfileSummary.textContent = parts.length
      ? parts.join(' · ')
      : 'Sin programa vinculado todavía. Pulsa «Detectar ventanas abiertas».';
  }

  function renderUpdateStatus(update) {
    if (!update || update.state === 'idle') {
      els.updateBanner.classList.add('hidden');
      els.installUpdateBtn.classList.add('hidden');
      els.checkUpdatesBtn.disabled = false;
      return;
    }
    const isBusy = update.state === 'checking' || update.state === 'progress' || update.state === 'available';
    els.checkUpdatesBtn.disabled = isBusy;
    els.installUpdateBtn.classList.toggle('hidden', update.state !== 'downloaded');
    els.updateBanner.classList.remove('hidden');
    els.updateBannerText.textContent = update.message || '';
    if (update.state === 'progress') {
      els.updateProgressTrack.classList.remove('hidden');
      els.updateProgressBar.style.width = `${Math.max(0, Math.min(100, Number(update.percent || 0)))}%`;
    } else {
      els.updateProgressTrack.classList.add('hidden');
      els.updateProgressBar.style.width = '0%';
    }
  }

  function populateForms(config, force = false) {
    if (!config) return;
    if (formDirty && !force) return;
    const active = document.activeElement;
    const editableInputs = [
      els.deviceNameInput,
      els.printerNameInput,
      els.processNameInput,
      els.windowMatchInput,
      els.classNameInput,
      els.exePathInput,
      els.watchdogKeywordsInput,
      els.webcamUrlInput,
      els.maintIntervalInput,
      els.inkRegexInput,
      els.metersRegexInput,
      els.progressRegexInput,
      els.pcUsageNotesInput,
      els.rollMediaInput,
      els.rollWidthInput,
      els.rollTotalInput,
      els.rollRemainingInput,
      els.rollLowAlertInput,
      els.shiftOperatorInput,
      els.shiftNotesInput,
      els.wasteMetersInput,
      els.wasteNotesInput,
      els.hfPauseInput,
      els.hfPlayInput,
      els.hfCaptureInput,
      els.hfFocusInput,
      els.hfCooldownInput,
      els.supabaseUrlInput,
      els.supabaseKeyInput,
    ];
    if (active && editableInputs.includes(active) && !force) return;

    const prof = config.targetProfile || {};
    const rules = config.telemetryRules || {};
    const formsSig = JSON.stringify({
      d: config.deviceName || '',
      p: config.printerName || '',
      su: config.supabaseUrl || '',
      sk: config.supabaseKey || '',
      r: config.ripPresetId || 'custom',
      prof,
      rules,
      al: Boolean(config.autoLaunch),
      sc: Boolean(config.soundOnCommand),
      vt: Boolean(config.voiceTtsEnabled),
      ca: config.clickAnchor,
      te: Boolean(config.telemetryEnabled),
      lf: config.logFolderPath || '',
      we: Boolean(config.watchdogEnabled),
      wk: config.watchdogKeywords,
      wu: config.webcamUrl || '',
      mi: config.maintenanceIntervalHours,
      ur: config.pcUsageRole,
      un: config.pcUsageNotes || '',
      as: Boolean(config.autoSwitchProfile),
      lr: config.loadedRoll,
      hf: config.handsFree,
      rm: Boolean(config.ripModuleEnabled),
      aq: config.artQueueEnabled !== false,
      ls: Boolean(config.lanServerEnabled),
    });
    if (!force && !hasRenderChanged('formsConfig', formsSig)) return;
    if (force) renderMemo.formsConfig = formsSig;
    if (els.pcUsageRoleSelect) {
      els.pcUsageRoleSelect.value = config.pcUsageRole || 'general';
    }
    if (els.modArtQueueCheckbox) {
      els.modArtQueueCheckbox.checked = config.artQueueEnabled !== false;
    }
    if (els.modRipControlCheckbox) {
      els.modRipControlCheckbox.checked = isRipModuleActive();
    }
    if (els.modLanServerCheckbox) {
      els.modLanServerCheckbox.checked = Boolean(config.lanServerEnabled);
    }
    if (els.artQueueWorkerProfileSelect) {
      els.artQueueWorkerProfileSelect.value = config.artQueueWorkerProfile || 'balanced';
    }
    if (els.settingsWorkerProfileSelect) {
      els.settingsWorkerProfileSelect.value = config.artQueueWorkerProfile || 'balanced';
    }
    if (els.allowRemotePcExplorerCheckbox) {
      els.allowRemotePcExplorerCheckbox.checked = config.allowRemotePcExplorer !== false;
    }
    if (els.settingsResourceSummary) {
      const m = appState?.metrics || {};
      const cpu = Number.isFinite(Number(m.cpuPercent)) ? `${Math.round(Number(m.cpuPercent))}%` : '--';
      const ram = Number.isFinite(Number(m.ramPercent)) ? `${Math.round(Number(m.ramPercent))}%` : '--';
      els.settingsResourceSummary.textContent = `CPU ${cpu} · RAM ${ram} · Gateway ${config.allowRemotePcExplorer !== false ? 'Habilitado' : 'Restringido'}`;
    }
    if (els.pcUsageNotesInput) {
      els.pcUsageNotesInput.value = config.pcUsageNotes || '';
    }
    if (els.autoSwitchProfileCheckbox) {
      els.autoSwitchProfileCheckbox.checked = Boolean(config.autoSwitchProfile);
    }
    if (els.rollMediaInput && config.loadedRoll) {
      els.rollMediaInput.value = config.loadedRoll.mediaName || '';
      els.rollWidthInput.value = config.loadedRoll.widthMeters ? String(config.loadedRoll.widthMeters) : '';
      els.rollTotalInput.value = config.loadedRoll.totalMeters ? String(config.loadedRoll.totalMeters) : '';
      els.rollRemainingInput.value =
        config.loadedRoll.remainingMeters !== undefined && config.loadedRoll.remainingMeters !== null
          ? String(config.loadedRoll.remainingMeters)
          : '';
      els.rollLowAlertInput.value =
        config.loadedRoll.lowAlertMeters !== undefined ? String(config.loadedRoll.lowAlertMeters) : '5';
    }
    if (els.deviceNameInput) {
      els.deviceNameInput.value = config.deviceName || '';
      if (els.remoteCorpEmailInput && !els.remoteCorpEmailInput.value) {
        els.remoteCorpEmailInput.value = config.corporateEmail || '';
      }
    }
    els.printerNameInput.value = config.printerName || '';
    els.ripPresetSelect.value = config.ripPresetId || 'custom';
    els.processNameInput.value = prof.processName || '';
    els.windowMatchInput.value = prof.windowMatch || config.letopWindowMatch || '';
    els.classNameInput.value = prof.className || '';
    els.exePathInput.value = prof.exePath || config.letopExePath || '';
    els.autoLaunchCheckbox.checked = Boolean(config.autoLaunch);
    els.soundOnCommandCheckbox.checked = Boolean(config.soundOnCommand);
    els.voiceTtsCheckbox.checked = Boolean(config.voiceTtsEnabled);
    els.clickAnchorSelect.value = config.clickAnchor === 'relative' ? 'relative' : 'offset';
    els.telemetryEnabledCheckbox.checked = Boolean(config.telemetryEnabled);
    els.inkRegexInput.value = rules.inkRegex || '';
    els.metersRegexInput.value = rules.metersRegex || '';
    els.progressRegexInput.value = rules.progressRegex || '';
    els.logFolderInput.value = config.logFolderPath || '';
    els.watchdogEnabledCheckbox.checked = Boolean(config.watchdogEnabled);
    els.watchdogKeywordsInput.value = Array.isArray(config.watchdogKeywords) ? config.watchdogKeywords.join(', ') : '';
    els.webcamUrlInput.value = config.webcamUrl || '';
    els.maintIntervalInput.value = String(config.maintenanceIntervalHours || 6);
    if (els.handsFreeEnabledCheckbox && config.handsFree) {
      els.handsFreeEnabledCheckbox.checked = Boolean(config.handsFree.enabled);
      els.hfPauseInput.value = config.handsFree.pauseShortcut || '';
      els.hfPlayInput.value = config.handsFree.playShortcut || '';
      els.hfCaptureInput.value = config.handsFree.captureShortcut || '';
      els.hfFocusInput.value = config.handsFree.focusShortcut || '';
      els.hfCooldownInput.value = String(config.handsFree.cooldownMs || 1200);
    }
    if (els.supabaseUrlInput) {
      els.supabaseUrlInput.value = config.supabaseUrl || '';
    }
    if (els.supabaseKeyInput) {
      els.supabaseKeyInput.value = config.supabaseKey || '';
    }
    if (els.artQueueDirInput) {
      els.artQueueDirInput.value = config.artQueueDirPath || '';
    }
    if (els.artQueueWorkerToggle) {
      els.artQueueWorkerToggle.checked = config.artQueueWorkerEnabled !== false;
    }
    if (els.artQueueDesignerInput) {
      els.artQueueDesignerInput.value = config.artQueueDesignerName || '';
    }
    if (els.artQueueAdvisorInput) {
      els.artQueueAdvisorInput.value = config.artQueueDefaultAdvisor || '';
    }
    if (els.artPcMapRows && (!els.artPcMapRows.children.length || force)) {
      renderArtPcMappings(config.artQueuePcMappings || []);
    }
    formDirty = false;
  }

  function renderActiveView(state, { forceForms = false } = {}) {
    if (!state) return;
    if (activeView === 'art-queue') {
      void refreshArtQueue({ scanNow: false });
    } else if (activeView === 'work-orders') {
      void refreshWorkOrders();
    } else if (activeView === 'pos-suite') {
      void refreshPosRecentOrders();
      void syncDockedSuiteEmbed();
    } else if (activeView === 'admin-suite') {
      void syncDockedSuiteEmbed();
    } else if (activeView === 'fleet-tower') {
      void refreshFleetTower();
    } else if (activeView === 'macros') {
      renderCalibrationCards(state.config);
      renderMacros(state.config);
      renderSequences(state.config);
    } else if (activeView === 'daily-print') {
      renderDailyPrintCurrent(state);
      const context = `${state.config?.activePrinterTargetId || state.config?.printerId || ''}|${state.config?.activeProgramProfileId || ''}`;
      if (context !== dailyPrintContext) {
        dailyPrintContext = context;
        els.dailyPrintRows.replaceChildren();
        void refreshDailyPrintLog();
      }
    } else if (activeView === 'telemetry') {
      renderTelemetry(state.telemetry);
    } else if (activeView === 'maintenance') {
      renderMaintenanceMacroSelect(state.config);
      renderMaintenanceAndAudit(state);
      renderLogs(state.logs);
    } else if (activeView === 'hardware') {
      renderHardwareAudit(state.lastHardwareAudit);
      renderHardwareHistory(state.hardwareAuditHistory);
    } else if (activeView === 'network') {
      void refreshNetworkOverview();
    } else if (activeView === 'settings') {
      renderTargetSummary(state);
      renderProgramProfiles(state.config);
      renderLanInfo(state);
    }
  }

  const RIP_CATEGORY_LABELS = {
    gran_formato: 'Gran Formato',
    corte_laser: 'Láser',
    plotter_corte: 'Plotter Corte',
    dtf_sublimacion: 'DTF / Sublimación',
    pantalla_local: 'Pantalla Local',
    personalizado: 'Personalizado',
  };

  function renderRipPresets(state) {
    if (!els.ripPresetSelect) return;
    const presets = Array.isArray(state?.ripPresets) ? state.ripPresets : [];
    if (!presets.length) return;
    const activeId = String(state?.config?.ripPresetId || 'custom');
    const sig = presets.map((p) => `${p.id}:${p.category || ''}:${p.name}`).join('|');
    if (hasRenderChanged('ripPresets', sig)) {
      const frag = document.createDocumentFragment();
      for (const preset of presets) {
        const opt = document.createElement('option');
        opt.value = preset.id;
        const catLabel = RIP_CATEGORY_LABELS[preset.category] || preset.category || 'Taller';
        opt.textContent = `[${catLabel}] ${preset.name}`;
        frag.appendChild(opt);
      }
      els.ripPresetSelect.replaceChildren(frag);
      if (els.teleRipPresetSelect) {
        els.teleRipPresetSelect.replaceChildren(frag.cloneNode(true));
      }
    }
    els.ripPresetSelect.value = activeId;
    if (els.teleRipPresetSelect) {
      els.teleRipPresetSelect.value = activeId;
    }
  }

  function renderSvgIntoContainer(container, svgText) {
    if (!container) return;
    const raw = String(svgText || '').trim();
    if (!raw) {
      container.replaceChildren();
      return;
    }
    try {
      const doc = new DOMParser().parseFromString(raw, 'image/svg+xml');
      const svgEl = doc?.documentElement;
      if (svgEl && svgEl.nodeName.toLowerCase() === 'svg') {
        container.replaceChildren(document.importNode(svgEl, true));
        return;
      }
    } catch {
      // Fallback to data URL img below
    }
    const img = document.createElement('img');
    img.alt = 'Código QR';
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(raw)}`;
    container.replaceChildren(img);
  }

  function renderQrConnectState(state) {
    if (!els.qrConnectPanel) return;
    const qr = state?.qrConnect || {};
    const sig = JSON.stringify({
      active: Boolean(qr.active),
      status: qr.status || 'idle',
      sessionId: qr.sessionId || '',
      shortCode: qr.shortCode || '',
      approveUrl: qr.approveUrl || '',
      message: qr.message || '',
      hasSvg: Boolean(qr.qrSvg),
    });
    if (!hasRenderChanged('qrConnect', sig)) return;

    const showPanel = Boolean(qr.active && qr.qrSvg);
    els.qrConnectPanel.classList.toggle('hidden', !showPanel);
    if (showPanel) {
      renderSvgIntoContainer(els.qrSvgContainer, qr.qrSvg);
      if (els.qrShortCodeText) {
        els.qrShortCodeText.textContent = qr.shortCode || 'VC-XXXX';
      }
      if (els.qrConnectStatusText) {
        els.qrConnectStatusText.textContent = qr.message || 'Esperando aprobación desde celular o web...';
      }
      if (els.copyQrLinkBtn) {
        els.copyQrLinkBtn.dataset.approveUrl = qr.approveUrl || '';
      }
    } else {
      renderSvgIntoContainer(els.qrSvgContainer, '');
    }
  }

  function renderLanInfo(state) {
    const lan = state?.lanInfo;
    if (!lan) return;
    const sig = JSON.stringify({
      enabled: Boolean(lan.enabled),
      listening: Boolean(lan.listening),
      port: lan.port,
      ips: lan.ips || [],
      token: lan.token || '',
      qrUri: lan.qrUri || '',
      hasQrSvg: Boolean(lan.qrSvg),
      pending: lan.pendingSyncCount || 0,
    });
    if (!hasRenderChanged('lanInfo', sig)) return;

    if (els.lanServerEnabledCheckbox) {
      els.lanServerEnabledCheckbox.checked = Boolean(lan.enabled);
    }
    if (els.lanServerStatusPill) {
      if (!lan.enabled) {
        els.lanServerStatusPill.textContent = 'Deshabilitado';
        els.lanServerStatusPill.className = 'pill pill-neutral';
      } else if (lan.listening) {
        els.lanServerStatusPill.textContent = `Activo :${lan.port}`;
        els.lanServerStatusPill.className = 'pill pill-success';
      } else {
        els.lanServerStatusPill.textContent = 'Puerto ocupado';
        els.lanServerStatusPill.className = 'pill pill-amber';
      }
    }
    if (els.lanIpsInput) {
      const ips = Array.isArray(lan.ips) && lan.ips.length ? lan.ips : [];
      els.lanIpsInput.value = ips.length
        ? ips.map((ip) => `${ip}:${lan.port}`).join('  |  ')
        : 'Sin IP LAN detectada';
    }
    if (els.lanPortInput) {
      els.lanPortInput.value = String(lan.port || 47821);
    }
    if (els.lanTokenInput) {
      els.lanTokenInput.value = String(lan.token || '');
    }
    if (els.lanSyncHint) {
      const primaryHost = Array.isArray(lan.ips) && lan.ips.length ? `${lan.ips[0]}:${lan.port}` : `192.168.x.x:${lan.port}`;
      const pendingTxt = lan.pendingSyncCount > 0 ? ` · ${lan.pendingSyncCount} acción(es) offline por sincronizar.` : '';
      els.lanSyncHint.textContent = `En Android → Ajustes, ingresa IP:Puerto (ej. ${primaryHost}) y este token, o usa «Buscar PCs en Wi-Fi».${pendingTxt}`;
    }
    if (els.lanQrPanel) {
      const showLanQr = Boolean(lan.enabled && lan.qrSvg && lan.qrUri);
      els.lanQrPanel.classList.toggle('hidden', !showLanQr);
      if (showLanQr) {
        renderSvgIntoContainer(els.lanQrSvgContainer, lan.qrSvg);
        if (els.lanQrUriText) {
          const maskedUri = String(lan.qrUri).replace(/token=[^&]+/i, 'token=••••');
          els.lanQrUriText.textContent = `${maskedUri} (escanea para configurar IP y token en 1 toque)`;
        }
      } else {
        renderSvgIntoContainer(els.lanQrSvgContainer, '');
      }
    }
  }

  function renderQuickQrModal(state) {
    if (!els.quickQrModalOverlay || els.quickQrModalOverlay.classList.contains('hidden')) return;
    const qr = state?.qrConnect || {};
    const showTallerQr = Boolean(qr.active && qr.qrSvg);
    if (els.quickQrTallerFrame) {
      els.quickQrTallerFrame.classList.toggle('hidden', !showTallerQr);
      renderSvgIntoContainer(els.quickQrTallerFrame, showTallerQr ? qr.qrSvg : '');
    }
    if (els.quickQrShortCode) {
      els.quickQrShortCode.classList.toggle('hidden', !showTallerQr);
      els.quickQrShortCode.textContent = qr.shortCode || 'VC-XXXX';
    }
    if (els.quickQrTallerStatus) {
      els.quickQrTallerStatus.textContent = showTallerQr
        ? (qr.message || 'Escanea con tu celular para aprobar esta PC al instante.')
        : (qr.message || 'Pulsa Generar QR para enlazar esta PC en 1 toque.');
    }
    if (els.quickQrCopyBtn) {
      els.quickQrCopyBtn.classList.toggle('hidden', !Boolean(qr.approveUrl));
      els.quickQrCopyBtn.dataset.approveUrl = qr.approveUrl || '';
    }

    const lan = state?.lanInfo || {};
    const showLanQr = Boolean(lan.enabled && lan.qrSvg && lan.qrUri);
    if (els.quickQrLanPill) {
      els.quickQrLanPill.textContent = lan.listening ? `Activo :${lan.port}` : (lan.enabled ? 'Sin señal' : 'Inactivo');
      els.quickQrLanPill.className = lan.listening ? 'pill pill-success' : 'pill pill-neutral';
    }
    if (els.quickQrLanFrame) {
      els.quickQrLanFrame.classList.toggle('hidden', !showLanQr);
      renderSvgIntoContainer(els.quickQrLanFrame, showLanQr ? lan.qrSvg : '');
    }
    if (els.quickQrLanUri) {
      els.quickQrLanUri.textContent = showLanQr
        ? String(lan.qrUri).replace(/token=[^&]+/i, 'token=••••')
        : 'Habilita el servidor LAN en Ajustes para generar QR local.';
    }
  }

  function renderState(nextState, { forceForms = false } = {}) {
    if (!nextState) return;
    appState = nextState;
    if (forceForms) {
      const serverMode = nextState.config?.viewMode;
      applyViewMode(VIEW_MODES[serverMode] ? serverMode : activeViewMode, { switchToDefault: true });
    } else if (nextState.config?.viewMode && VIEW_MODES[nextState.config.viewMode] && nextState.config.viewMode !== activeViewMode) {
      applyViewMode(nextState.config.viewMode, { switchToDefault: false });
    }
    renderSidebarAndControl(nextState);
    renderPrinterTargets(nextState.config);
    renderRipPresets(nextState);
    renderQrConnectState(nextState);
    renderLanInfo(nextState);
    renderQuickQrModal(nextState);
    renderUpdateStatus(nextState.updateStatus);
    populateForms(nextState.config, forceForms);
    renderActiveView(nextState, { forceForms });
    applyOperatorLockUI();
  }

  function renderPrinterTargets(config) {
    const targets = Array.isArray(config?.printerTargets) ? config.printerTargets : [];
    const activeKey = String(config?.activePrinterTargetId || config?.targetId || config?.printerId || '');
    const targetSig = `${activeKey}|${targets.map((t) => `${t.targetId || t.printerId}:${t.printerName}:${t.assetCode || ''}:${Boolean(t.assigned)}`).join(',')}`;
    if (!hasRenderChanged('printerTargets', targetSig)) return;
    const buildOptions = () => {
      const frag = document.createDocumentFragment();
      for (const target of targets) {
        const targetKey = String(target.targetId || target.printerId || '');
        if (!targetKey) continue;
        const option = document.createElement('option');
        option.value = targetKey;
        const name = String(target.printerName || 'Impresora').trim();
        const assetCode = String(target.assetCode || '').trim();
        const suffix = target.assigned ? (assetCode ? ` · ${assetCode}` : '') : ' · local, sin asignar';
        option.textContent = `${name}${suffix}`;
        option.selected = targetKey === activeKey;
        frag.appendChild(option);
      }
      if (!frag.childNodes.length) {
        const option = document.createElement('option');
        option.value = '';
        option.textContent = 'Sin impresoras asignadas';
        option.disabled = true;
        option.selected = true;
        frag.appendChild(option);
      }
      return frag;
    };
    els.printerTargetSelect.replaceChildren(buildOptions());
    els.printerTargetSelect.disabled = targets.length <= 1;
    if (els.sidebarPrinterSelect) {
      els.sidebarPrinterSelect.replaceChildren(buildOptions());
      els.sidebarPrinterSelect.disabled = targets.length <= 1;
    }
    if (els.sidebarPrinterSwitchWrap) {
      els.sidebarPrinterSwitchWrap.classList.toggle('hidden', targets.length === 0 || !isRipModuleActive());
    }
  }

  function renderProgramProfiles(config) {
    const profiles = Array.isArray(config?.programProfiles) ? config.programProfiles : [];
    const activeId = String(config?.activeProgramProfileId || '');
    const frag = document.createDocumentFragment();
    for (const profile of profiles) {
      const option = document.createElement('option');
      option.value = profile.id;
      option.textContent = `${profile.label || 'Programa'}${profile.remoteManaged ? ' · sucursal' : ' · local'}`;
      frag.appendChild(option);
    }
    els.programProfileSelect.replaceChildren(frag);
    els.programProfileSelect.value = activeId;
    const active = profiles.find((profile) => profile.id === activeId);
    els.deleteProgramProfileBtn.disabled = operatorLocked || !active || active.remoteManaged || profiles.length <= 1;
    els.programProfileHint.textContent = active?.remoteManaged
      ? 'Este perfil se sincroniza desde la sucursal. Sus puntos calibrados quedan en este puente y se aplican solo cuando el perfil está activo.'
      : 'Este perfil y sus calibraciones se guardan en este puente. Los perfiles de sucursal se sincronizan desde la consola web.';
  }

  function renderHardwareAudit(audit) {
    if (!els.hwScoreRing || !els.hwComponentsGrid || !els.hwRecommendationsList) return;
    const hwSig = audit && audit.ok
      ? `${audit.collectedAt || ''}|${audit.overallScore}|${audit.uploadedAt || ''}|${Boolean(audit.aiReviewPending)}|${Boolean(audit.hardwareChanged)}|${appState?.config?.pcUsageRole || ''}`
      : 'empty';
    if (!hasRenderChanged('hardwareAudit', hwSig)) return;
    const circumference = 263.89;
    const gradeMeta = {
      optimo: { label: 'Óptimo', pill: 'pill-success', stroke: '#22c55e' },
      bueno: { label: 'Bueno', pill: 'pill-mono', stroke: '#069cdb' },
      requiere_mejora: { label: 'Requiere mejora', pill: 'pill-amber', stroke: '#f59e0b' },
      obsoleto: { label: 'Obsoleto', pill: 'pill-danger', stroke: '#ef4444' },
    };
    const compGradeMeta = {
      optimo: { label: 'Óptimo', pill: 'pill-success' },
      aceptable: { label: 'Aceptable', pill: 'pill-mono' },
      atencion: { label: 'Atención', pill: 'pill-amber' },
      critico: { label: 'Crítico', pill: 'pill-danger' },
    };

    if (!audit || !audit.ok) {
      els.hwScoreValue.textContent = '--';
      els.hwScoreRing.style.strokeDashoffset = String(circumference);
      els.hwScoreRing.style.stroke = '#069cdb';
      els.hwGradeBadge.textContent = 'Sin escanear';
      els.hwGradeBadge.className = 'pill pill-neutral';
      els.uploadHardwareBtn.disabled = true;
      els.copyHardwareReportBtn.disabled = true;
      if (els.hwChangeBanner) els.hwChangeBanner.classList.add('hidden');
      if (els.hwAiReviewBanner) els.hwAiReviewBanner.classList.add('hidden');
      if (els.hwCollectorsRow) els.hwCollectorsRow.classList.add('hidden');
      return;
    }

    const score = Math.max(0, Math.min(100, Number(audit.overallScore || 0)));
    const gMeta = gradeMeta[audit.healthGrade] || gradeMeta.bueno;
    els.hwScoreValue.textContent = String(score);
    els.hwScoreRing.style.strokeDashoffset = String(circumference * (1 - score / 100));
    els.hwScoreRing.style.stroke = gMeta.stroke;
    els.hwGradeBadge.textContent = gMeta.label;
    els.hwGradeBadge.className = `pill ${gMeta.pill}`;
    els.hwSummaryText.textContent = audit.summary || '';
    const roleLabel =
      (appState?.pcUsageRoles && audit.usageRole && appState.pcUsageRoles[audit.usageRole]) ||
      (appState?.pcUsageRoles && appState?.config?.pcUsageRole && appState.pcUsageRoles[appState.config.pcUsageRole]) ||
      '';
    const uploadNote = audit.uploadedAt
      ? ` · Subido a Suite (${formatTime(audit.uploadedAt)})`
      : ' · Pendiente de subir a Suite';
    els.hwMetaText.textContent = `Escaneado ${formatDateTime(audit.collectedAt)}${roleLabel ? ` · Uso: ${roleLabel}` : ''}${uploadNote}`;
    els.uploadHardwareBtn.disabled = false;
    els.copyHardwareReportBtn.disabled = false;

    if (els.hwCollectorsRow) {
      const collectors = Array.isArray(audit.collectorsUsed) ? audit.collectorsUsed : [];
      if (collectors.length) {
        const cFrag = document.createDocumentFragment();
        const label = document.createElement('span');
        label.className = 'meta-muted';
        label.textContent = 'Motores:';
        cFrag.appendChild(label);
        for (const col of collectors) {
          const chip = document.createElement('span');
          chip.className = 'pill pill-mono';
          chip.textContent = col;
          cFrag.appendChild(chip);
        }
        els.hwCollectorsRow.replaceChildren(cFrag);
        els.hwCollectorsRow.classList.remove('hidden');
      } else {
        els.hwCollectorsRow.classList.add('hidden');
      }
    }

    if (els.hwChangeBanner && els.hwChangeList) {
      const changes = Array.isArray(audit.changeSummary) ? audit.changeSummary : [];
      const showChange = Boolean(audit.hardwareChanged && changes.length);
      els.hwChangeBanner.classList.toggle('hidden', !showChange);
      if (showChange) {
        if (els.hwChangeSummaryText) {
          els.hwChangeSummaryText.textContent = 'Se detectaron cambios físicos respecto al escaneo anterior guardado:';
        }
        const chFrag = document.createDocumentFragment();
        for (const item of changes) {
          const li = document.createElement('li');
          li.textContent = item;
          chFrag.appendChild(li);
        }
        els.hwChangeList.replaceChildren(chFrag);
      }
    }

    if (els.hwAiReviewBanner) {
      els.hwAiReviewBanner.classList.toggle('hidden', !audit.aiReviewPending);
    }

    const grades = audit.componentGrades || {};
    const raw = audit.raw || {};
    const volsText = Array.isArray(raw.storage?.volumes)
      ? raw.storage.volumes.map((v) => `${v.driveLetter} ${v.freeGb}/${v.sizeGb} GB (${v.freePercent}% libre)`).join(' · ')
      : '';
    const osCaption = raw.os?.caption ? `${raw.os.caption} (Build ${raw.os.buildNumber || '--'})` : '';
    const cards = [
      { key: 'cpu', sub: raw.cpu?.loadPercent !== null && raw.cpu?.loadPercent !== undefined ? `Carga actual: ${raw.cpu.loadPercent}% · ${raw.cpu.architecture || 'x64'}` : osCaption },
      { key: 'ram', sub: raw.ram ? `Uso actual: ${raw.ram.usedPercent ?? '--'}% · Libre: ${raw.ram.freeGb ?? '--'} GB` : '' },
      { key: 'gpu', sub: Array.isArray(raw.gpus) && raw.gpus[0]?.driverDate ? `Driver: ${raw.gpus[0].driverVersion || '--'} (${raw.gpus[0].driverDate})` : '' },
      { key: 'motherboard', sub: raw.motherboard?.biosReleaseDate ? `BIOS fecha: ${raw.motherboard.biosReleaseDate}` : osCaption },
      { key: 'storage', sub: volsText },
      { key: 'network', sub: raw.network?.internetReachable ? `Internet OK · DNS ${raw.network.dnsLatencyMs ?? '--'} ms` : 'Sin salida a Internet / DNS' },
    ];

    const compFrag = document.createDocumentFragment();
    for (const item of cards) {
      const comp = grades[item.key];
      if (!comp) continue;
      const cm = compGradeMeta[comp.grade] || compGradeMeta.aceptable;
      const card = document.createElement('article');
      card.className = 'hw-comp-card';
      const head = document.createElement('div');
      head.className = 'hw-comp-head';
      const title = document.createElement('strong');
      title.textContent = comp.label || item.key.toUpperCase();
      const pill = document.createElement('span');
      pill.className = `pill ${cm.pill}`;
      pill.textContent = cm.label;
      head.append(title, pill);

      const detail = document.createElement('div');
      detail.className = 'hw-comp-detail';
      detail.textContent = comp.detail || '--';

      const sub = document.createElement('div');
      sub.className = 'hw-comp-sub';
      sub.textContent = item.sub || '';

      card.append(head, detail, sub);
      compFrag.appendChild(card);
    }
    els.hwComponentsGrid.replaceChildren(compFrag);

    const recs = Array.isArray(audit.recommendations) ? audit.recommendations : [];
    els.hwRecsCountPill.textContent = `${recs.length} ${recs.length === 1 ? 'sugerencia' : 'sugerencias'}`;
    if (!recs.length) {
      els.hwRecommendationsList.innerHTML =
        '<div class="empty-box">Equipo equilibrado para taller/RIP. No requiere compras urgentes.</div>';
      return;
    }

    const sevClass = { alta: 'pill-danger', media: 'pill-amber', baja: 'pill-neutral' };
    const sevLabel = { alta: 'Prioridad Alta', media: 'Prioridad Media', baja: 'Prioridad Baja' };
    const recFrag = document.createDocumentFragment();
    for (const r of recs) {
      const box = document.createElement('div');
      box.className = 'hw-rec-item';

      const head = document.createElement('div');
      head.className = 'hw-rec-head';
      const title = document.createElement('div');
      title.className = 'hw-rec-title';
      title.textContent = r.title || '';
      const badges = document.createElement('div');
      badges.className = 'title-inline';
      const compPill = document.createElement('span');
      compPill.className = 'pill pill-mono';
      compPill.textContent = String(r.component || '').toUpperCase();
      const sevPill = document.createElement('span');
      sevPill.className = `pill ${sevClass[r.severity] || 'pill-neutral'}`;
      sevPill.textContent = sevLabel[r.severity] || r.severity;
      badges.append(compPill, sevPill);
      head.append(title, badges);

      const reason = document.createElement('div');
      reason.className = 'hw-rec-reason';
      reason.textContent = r.reason || '';

      const buy = document.createElement('div');
      buy.className = 'hw-rec-buy';
      buy.textContent = `Sugerencia de compra / acción: ${r.suggestedPurchase || ''}`;

      box.append(head, reason, buy);
      recFrag.appendChild(box);
    }
    els.hwRecommendationsList.replaceChildren(recFrag);
  }

  function renderHardwareHistory(historyList) {
    if (!els.hwHistoryList) return;
    const list = Array.isArray(historyList) ? historyList : [];
    const selectedAt = appState?.lastHardwareAudit?.collectedAt || '';
    const sig = `${selectedAt}::${list.map((h) => `${h.collectedAt || ''}|${h.overallScore}|${h.uploadedAt || ''}`).join('|') || 'empty'}`;
    if (!hasRenderChanged('hardwareHistory', sig)) return;
    if (els.hwHistoryCountPill) {
      els.hwHistoryCountPill.textContent = `${list.length} guardado${list.length === 1 ? '' : 's'}`;
    }
    if (!list.length) {
      els.hwHistoryList.innerHTML = '<div class="empty-box">Aún no hay escaneos guardados. Pulsa «Escanear esta PC» arriba para guardar el primero.</div>';
      return;
    }
    const frag = document.createDocumentFragment();
    for (const item of list) {
      const row = document.createElement('div');
      row.className = 'item-row';
      const info = document.createElement('div');
      info.className = 'item-info';
      const title = document.createElement('strong');
      const roleText = (appState?.pcUsageRoles && item.usageRole && appState.pcUsageRoles[item.usageRole]) || item.usageRole || '';
      title.textContent = `${item.overallScore ?? '--'}/100 (${item.healthGrade || 'bueno'}) · ${formatDateTime(item.collectedAt)}`;
      const meta = document.createElement('div');
      meta.className = 'meta-muted';
      const changes = Array.isArray(item.changeSummary) && item.changeSummary.length
        ? item.changeSummary.slice(0, 2).join(' · ')
        : (item.summary || '');
      meta.textContent = `${roleText ? `${roleText} · ` : ''}${item.uploadedAt ? 'Subido a Suite · ' : 'Local · '}${changes}`.slice(0, 180);
      info.append(title, meta);

      const viewBtn = document.createElement('button');
      viewBtn.type = 'button';
      viewBtn.className = 'btn btn-ghost btn-sm';
      viewBtn.textContent = appState?.lastHardwareAudit?.collectedAt === item.collectedAt ? 'Viendo' : 'Ver';
      viewBtn.disabled = appState?.lastHardwareAudit?.collectedAt === item.collectedAt;
      viewBtn.addEventListener('click', async () => {
        if (!window.letopBridge?.selectHardwareAudit) return;
        const res = await window.letopBridge.selectHardwareAudit(item.collectedAt);
        if (res?.state) renderState(res.state);
      });

      row.append(info, viewBtn);
      frag.appendChild(row);
    }
    els.hwHistoryList.replaceChildren(frag);
  }

  async function runE2eConnectionTest(targetOutputEl, triggerBtn) {
    if (triggerBtn) triggerBtn.disabled = true;
    if (targetOutputEl) {
      targetOutputEl.classList.remove('hidden');
      targetOutputEl.textContent = 'Probando conexión E2E (Sesión, Realtime, Heartbeat, Win32 y Ventana)...';
    }
    try {
      const res = await window.letopBridge.testE2eConnection();
      if (res?.state) renderState(res.state);
      const c = res?.checks || {};
      const fmt = (label, item) =>
        `${item?.ok ? '[OK]' : '[AVISO]'} ${label} (${item?.durationMs ?? 0} ms): ${item?.detail || '--'}`;
      const text = [
        `Prueba E2E (${res?.totalDurationMs ?? 0} ms total):`,
        fmt('Sesión Supabase', c.session),
        fmt('Canal Realtime', c.realtime),
        fmt('Heartbeat RPC', c.heartbeat),
        fmt('Worker Win32', c.win32),
        fmt('Ventana objetivo', c.target),
      ].join('\n');
      if (targetOutputEl) {
        targetOutputEl.classList.remove('hidden');
        targetOutputEl.textContent = text;
      }
      if (els.diagnosticsOutput && targetOutputEl !== els.diagnosticsOutput) {
        els.diagnosticsOutput.classList.remove('hidden');
        els.diagnosticsOutput.textContent = text;
      }
      showToast(res?.message || 'Prueba E2E finalizada.', res?.ok ? 'success' : 'error');
    } finally {
      if (triggerBtn) triggerBtn.disabled = false;
    }
  }

  function stopCalibrationCountdown() {
    if (countdownTimerId) {
      clearInterval(countdownTimerId);
      countdownTimerId = null;
    }
    for (const card of els.calibCards) {
      const el = card.querySelector('[data-role="countdown"]');
      if (el) {
        el.classList.add('hidden');
        el.textContent = '';
      }
    }
    activeCalibrationTarget = null;
    if (appState) {
      renderCalibrationCards(appState.config);
      renderMacros(appState.config);
    }
  }

  function startCalibrationCountdown(kind, key, labelOverride = '') {
    if (activeCalibrationTarget && activeCalibrationTarget.kind === kind && activeCalibrationTarget.key === key) {
      stopCalibrationCountdown();
      showToast('Calibración cancelada.', 'info');
      return;
    }
    if (activeCalibrationTarget) return;

    activeCalibrationTarget = { kind, key };
    const displayLabel = labelOverride || BUTTON_LABELS[key] || key;

    renderCalibrationCards(appState?.config);
    renderMacros(appState?.config);

    let countdownEl = null;
    if (kind === 'button') {
      const card = els.calibCards.find((el) => el.dataset.buttonKey === key);
      countdownEl = card ? card.querySelector('[data-role="countdown"]') : null;
    } else {
      const row = els.macrosList.querySelector(`[data-macro-id="${key}"]`);
      countdownEl = row ? row.querySelector('[data-role="macro-countdown"]') : null;
    }

    let remaining = 3;
    const updateText = () => {
      if (countdownEl) {
        countdownEl.classList.remove('hidden');
        countdownEl.textContent = `Coloca el mouse sobre "${displayLabel}" · Captura en ${remaining}...`;
      }
    };
    updateText();

    countdownTimerId = setInterval(async () => {
      remaining -= 1;
      if (remaining > 0) {
        updateText();
        return;
      }
      clearInterval(countdownTimerId);
      countdownTimerId = null;
      if (countdownEl) countdownEl.textContent = 'Capturando posición...';

      const result =
        kind === 'button'
          ? await window.letopBridge.captureButtonPoint(key)
          : await window.letopBridge.captureMacroPoint(key);

      stopCalibrationCountdown();
      if (result?.state) renderState(result.state);
      showToast(
        result?.ok ? `"${displayLabel}" calibrado.` : result?.message || 'No se pudo calibrar.',
        result?.ok ? 'success' : 'error'
      );
    }, 1000);
  }

  function renderWindowsPicker(windows) {
    if (!Array.isArray(windows) || !windows.length) {
      els.windowsList.innerHTML = '<div class="empty-box">No se detectaron ventanas abiertas.</div>';
      return;
    }
    const frag = document.createDocumentFragment();
    for (const w of windows) {
      const row = document.createElement('div');
      row.className = 'list-row';
      const info = document.createElement('div');
      info.className = 'list-row-info';
      const title = document.createElement('div');
      title.className = 'list-row-title';
      title.textContent = w.title || '(Sin título)';
      const meta = document.createElement('div');
      meta.className = 'list-row-meta';
      meta.textContent = `${w.processName || '?'} · ${w.width}×${w.height}px${w.isElevated ? ' · ADMIN' : ''}`;
      info.append(title, meta);

      const selectBtn = document.createElement('button');
      selectBtn.type = 'button';
      selectBtn.className = 'btn btn-blue btn-sm';
      selectBtn.textContent = 'Seleccionar';
      selectBtn.addEventListener('click', async () => {
        const res = await window.letopBridge.selectTargetWindow(w);
        if (res?.state) renderState(res.state, { forceForms: true });
        els.windowsPickerPanel.classList.add('hidden');
        showToast(res?.message || 'Ventana seleccionada.', res?.ok ? 'success' : 'error');
      });

      row.append(info, selectBtn);
      frag.appendChild(row);
    }
    els.windowsList.replaceChildren(frag);
  }

  function bindEvents() {
    const marketingRoom = document.getElementById('marketingRoom');
    const marketingStream = document.getElementById('marketingStream');
    const marketingFeedback = document.getElementById('marketingFeedback');
    const marketingId = (input) => {
      const value = input.value.trim();
      if (!/^[A-Za-z0-9_-]{3,64}$/.test(value)) {
        marketingFeedback.textContent = 'Usa de 3 a 64 letras, números, guiones o guiones bajos, sin espacios.';
        input.focus();
        return null;
      }
      return value;
    };
    const openMarketing = async (key, input) => {
      const value = marketingId(input);
      if (!value) return;
      const url = new URL('https://vdo.ninja/');
      url.searchParams.set(key, value);
      const result = await window.letopBridge.openExternal(url.href);
      marketingFeedback.textContent = result?.ok ? 'Abierto en tu navegador.' : (result?.message || 'No se pudo abrir VDO.Ninja.');
    };
    document.getElementById('marketingGenerate').addEventListener('click', () => {
      const bytes = new Uint8Array(12);
      crypto.getRandomValues(bytes);
      marketingRoom.value = `vc-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
      marketingFeedback.textContent = 'Identificador generado. Abre la dirección de sala para continuar.';
    });
    document.getElementById('marketingDirector').addEventListener('click', () => openMarketing('director', marketingRoom));
    document.getElementById('marketingGuest').addEventListener('click', () => openMarketing('room', marketingRoom));
    document.getElementById('marketingPush').addEventListener('click', () => openMarketing('push', marketingStream));
    document.getElementById('marketingView').addEventListener('click', () => openMarketing('view', marketingStream));
    document.getElementById('marketingCopy').addEventListener('click', async () => {
      const value = marketingId(marketingStream);
      if (!value) return;
      const url = new URL('https://vdo.ninja/');
      url.searchParams.set('view', value);
      try { await navigator.clipboard.writeText(url.href); marketingFeedback.textContent = 'Enlace de visualización copiado para pegarlo como fuente de navegador en OBS.'; }
      catch { marketingFeedback.textContent = `No se pudo copiar. Abre la transmisión y copia la dirección del navegador.`; }
    });
    document.getElementById('marketingHome').addEventListener('click', async () => {
      const result = await window.letopBridge.openExternal('https://vdo.ninja/');
      marketingFeedback.textContent = result?.ok ? 'Abierto en tu navegador.' : (result?.message || 'No se pudo abrir VDO.Ninja.');
    });

    const marketingQrWrap = document.getElementById('marketingQrWrap');
    const marketingQrSvg = document.getElementById('marketingQrSvg');
    const marketingQrTitle = document.getElementById('marketingQrTitle');
    const marketingQrObsUrl = document.getElementById('marketingQrObsUrl');
    const activateMarketingPreset = async (prefix, label) => {
      const bytes = new Uint8Array(6);
      crypto.getRandomValues(bytes);
      const streamId = `${prefix}-${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
      if (marketingStream) marketingStream.value = streamId;
      if (marketingRoom) marketingRoom.value = streamId;
      const pushUrl = `https://vdo.ninja/?push=${encodeURIComponent(streamId)}`;
      const viewUrl = `https://vdo.ninja/?view=${encodeURIComponent(streamId)}`;
      try {
        await navigator.clipboard.writeText(viewUrl);
      } catch {
        // Ignore clipboard denial
      }
      if (window.letopBridge?.generateQrSvg && marketingQrWrap && marketingQrSvg) {
        const qrRes = await window.letopBridge.generateQrSvg(pushUrl).catch(() => null);
        if (qrRes?.ok && qrRes.svg) {
          marketingQrSvg.innerHTML = qrRes.svg;
          marketingQrWrap.classList.remove('hidden');
        }
      }
      if (marketingQrTitle) marketingQrTitle.textContent = `${label} · Escanea con el celular para transmitir`;
      if (marketingQrObsUrl) marketingQrObsUrl.textContent = `OBS / Receptor (?view): ${viewUrl}`;
      marketingFeedback.textContent = `${label} listo (${streamId}). Enlace OBS copiado y QR generado.`;
    };
    document.getElementById('marketingPresetTaller')?.addEventListener('click', () => void activateMarketingPreset('vc-taller', 'Cámara Taller → OBS'));
    document.getElementById('marketingPresetSoporte')?.addEventListener('click', () => void activateMarketingPreset('vc-soporte', 'Soporte Cabezal / Error'));
    document.getElementById('marketingPresetReel')?.addEventListener('click', () => void activateMarketingPreset('vc-reel', 'Reel de Producción'));
    els.dailyPrintRefresh.addEventListener('click', async () => {
      try {
        const result = await window.letopBridge.refreshTelemetry();
        if (result?.state) renderState(result.state);
      } catch { /* Keep the last observed telemetry visible. */ }
      await refreshDailyPrintLog();
    });
    els.dailyPrintDateSelect?.addEventListener('change', () => {
      syncDailyPeriodUi(els.dailyPrintDateSelect.value === 'week' ? 'week' : 'day');
      void refreshDailyPrintLog();
    });
    for (const btn of els.dailyPeriodBtns || []) {
      btn.addEventListener('click', () => {
        syncDailyPeriodUi(btn.dataset.dailyPeriod || 'day');
        void refreshDailyPrintLog();
      });
    }
    els.dailyPrintMonthSelect?.addEventListener('change', () => {
      syncDailyPeriodUi('month');
      void refreshDailyPrintLog();
    });
    els.dailyPrintOnlyPrinted?.addEventListener('change', () => {
      void refreshDailyPrintLog();
    });
    els.ripOrderSyncRefreshBtn?.addEventListener('click', () => {
      void refreshRipOrderSyncProposals();
    });
    els.dailyExportPdfBtn?.addEventListener('click', () => { void handleExportDailyOrArtReport('pdf', 'daily_print'); });
    els.dailyExportPngBtn?.addEventListener('click', () => { void handleExportDailyOrArtReport('png', 'daily_print'); });
    els.dailyExportJpgBtn?.addEventListener('click', () => { void handleExportDailyOrArtReport('jpg', 'daily_print'); });
    els.artQueueExportPdfBtn?.addEventListener('click', () => { void handleExportDailyOrArtReport('pdf', 'art_queue'); });
    els.artQueueExportPngBtn?.addEventListener('click', () => { void handleExportDailyOrArtReport('png', 'art_queue'); });
    els.artQueueExportJpgBtn?.addEventListener('click', () => { void handleExportDailyOrArtReport('jpg', 'art_queue'); });
    els.artQueueExportHtmlWebpBtn?.addEventListener('click', () => { void handleExportArtRegistry('html'); });
    els.artQueueExportJsonWebpBtn?.addEventListener('click', () => { void handleExportArtRegistry('json'); });
    els.artQueueExportCsvBtn?.addEventListener('click', () => { void handleExportArtRegistry('csv'); });
    // Sidebar view switching & View Mode selector
    for (const btn of els.navItems) {
      btn.addEventListener('click', () => setActiveView(btn.dataset.view));
    }
    if (els.controlMoreMenu) {
      els.controlMoreMenu.addEventListener('click', (event) => {
        if (event.target.closest('button')) {
          els.controlMoreMenu.open = false;
        }
      });
      document.addEventListener('click', (event) => {
        if (els.controlMoreMenu.open && !els.controlMoreMenu.contains(event.target)) {
          els.controlMoreMenu.open = false;
        }
      });
    }
    if (els.viewModeSelect) {
      els.viewModeSelect.value = activeViewMode;
      els.viewModeSelect.addEventListener('change', async () => {
        const nextMode = els.viewModeSelect.value;
        applyViewMode(nextMode, { switchToDefault: true });
        if (window.letopBridge?.setViewMode) {
          const res = await window.letopBridge.setViewMode(activeViewMode).catch(() => null);
          if (res?.restricted && res.viewMode) {
            applyViewMode(res.viewMode, { switchToDefault: true });
            showToast(`Tu rol de Google fija el acceso en: ${VIEW_MODES[res.viewMode]?.label || res.viewMode}`, 'warn');
            return;
          }
        }
        showToast(`Vista cambiada a: ${VIEW_MODES[activeViewMode]?.label || activeViewMode}`, 'info');
      });
    }

    for (const input of [
      els.deviceNameInput,
      els.printerNameInput,
      els.processNameInput,
      els.windowMatchInput,
      els.classNameInput,
      els.exePathInput,
      els.watchdogKeywordsInput,
      els.webcamUrlInput,
      els.maintIntervalInput,
      els.inkRegexInput,
      els.metersRegexInput,
      els.progressRegexInput,
      els.pcUsageNotesInput,
      els.rollMediaInput,
      els.rollWidthInput,
      els.rollTotalInput,
      els.rollRemainingInput,
      els.rollLowAlertInput,
      els.shiftOperatorInput,
      els.shiftNotesInput,
      els.wasteMetersInput,
      els.wasteNotesInput,
      els.hfPauseInput,
      els.hfPlayInput,
      els.hfCaptureInput,
      els.hfFocusInput,
      els.hfCooldownInput,
    ]) {
      if (!input) continue;
      input.addEventListener('input', () => {
        formDirty = true;
      });
    }

    const openSafeExternal = async (url) => {
      try {
        const api = window.vcBridge?.openExternal ? window.vcBridge : window.letopBridge;
        const res = await api.openExternal(url);
        if (res && !res.ok) {
          showToast(res.message || 'No se pudo abrir el enlace externo.', 'error');
        }
      } catch (err) {
        showToast(err?.message || 'No se pudo abrir el enlace externo.', 'error');
      }
    };
    if (els.sidebarWebsiteLink) {
      els.sidebarWebsiteLink.addEventListener('click', () => openSafeExternal('https://visualcorp-suite.vercel.app'));
    }
    if (els.sidebarCreditLink) {
      els.sidebarCreditLink.addEventListener('click', () => openSafeExternal('https://estebanico.com'));
    }
    if (els.aboutWebsiteLink) {
      els.aboutWebsiteLink.addEventListener('click', () => openSafeExternal('https://visualcorp-suite.vercel.app'));
    }
    if (els.aboutCreditLink) {
      els.aboutCreditLink.addEventListener('click', () => openSafeExternal('https://estebanico.com'));
    }
    if (els.aboutGithubLink) {
      els.aboutGithubLink.addEventListener('click', () =>
        openSafeExternal('https://github.com/visualcorppublicidadmarketing-gif/visualcorp-letop-bridge/releases')
      );
    }

    // View 1: Control
    if (els.operatorLockBtn) {
      els.operatorLockBtn.addEventListener('click', () => {
        operatorLocked = !operatorLocked;
        try {
          localStorage.setItem('vc_operator_locked', operatorLocked ? '1' : '0');
        } catch {
          // Ignore storage error
        }
        if (appState) renderState(appState);
        else applyOperatorLockUI();
        showToast(
          operatorLocked
            ? 'Modo Operador activado: botones destructivos y calibración bloqueados.'
            : 'Candado desactivado: edición y calibración habilitadas.',
          'info'
        );
      });
    }

    if (els.quickE2eBtn) {
      els.quickE2eBtn.addEventListener('click', () => {
        runE2eConnectionTest(els.e2eQuickResult, els.quickE2eBtn);
      });
    }

    if (els.sidebarPrinterSelect) {
      els.sidebarPrinterSelect.addEventListener('change', async () => {
        const res = await window.letopBridge.selectPrinterTarget(els.sidebarPrinterSelect.value);
        if (res?.state) renderState(res.state, { forceForms: true });
        if (!res?.ok) showToast(res?.message || 'No se pudo cambiar la impresora.', 'error');
        else showToast(`Impresora activa: ${res.state?.config?.printerName || ''}`, 'success');
      });
    }

    els.refreshStatusBtn.addEventListener('click', async () => {
      const res = await window.letopBridge.refreshLetopStatus();
      if (res?.state) renderState(res.state);
      showToast(res?.appStatus?.found ? `Detectado: ${res.appStatus.title}` : 'Programa no detectado.', 'info');
    });

    if (els.launchRipBtn) {
      els.launchRipBtn.addEventListener('click', async () => {
        els.launchRipBtn.disabled = true;
        try {
          const res = await window.letopBridge.launchRipApp();
          if (res?.state) renderState(res.state);
          showToast(res?.message || 'Lanzando programa RIP...', res?.ok ? 'success' : 'error');
        } finally {
          els.launchRipBtn.disabled = false;
        }
      });
    }

    if (els.forceReconnectBtn) {
      els.forceReconnectBtn.addEventListener('click', async () => {
        els.forceReconnectBtn.disabled = true;
        try {
          const res = await window.letopBridge.forceReconnect();
          if (res?.state) renderState(res.state);
          showToast(res?.message || 'Reconexión iniciada.', res?.ok ? 'success' : 'info');
        } finally {
          els.forceReconnectBtn.disabled = false;
        }
      });
    }

    if (els.goSettingsPairBtn) {
      els.goSettingsPairBtn.addEventListener('click', () => {
        setActiveView('settings');
      });
    }

    window.addEventListener('online', () => {
      window.letopBridge.notifyNetworkOnline().then((res) => {
        if (res?.state) renderState(res.state);
      }).catch(() => {});
    });

    const handleFocus = async () => {
      const res = await window.letopBridge.focusTargetApp();
      showToast(res?.message || (res?.ok ? 'Ventana enfocada.' : 'No se pudo enfocar.'), res?.ok ? 'success' : 'error');
    };
    els.focusAppBtn.addEventListener('click', handleFocus);
    els.ctrlFocusBtn.addEventListener('click', handleFocus);

    for (const btn of [els.ctrlPlayBtn, els.ctrlPauseBtn, els.ctrlCancelBtn]) {
      btn.addEventListener('click', async () => {
        const key = btn.dataset.ctrlKey;
        btn.disabled = true;
        try {
          const res = await window.letopBridge.testButtonPoint(key);
          if (res?.state) renderState(res.state);
          showToast(res?.message || 'Acción ejecutada.', res?.ok ? 'success' : 'error');
          if (key === 'cancel' && res?.ok && els.cancelWastePrompt) {
            els.cancelWastePrompt.classList.remove('hidden');
          }
        } finally {
          if (appState) renderSidebarAndControl(appState);
        }
      });
    }

    const syncWasteChipSelection = () => {
      for (const chip of els.wasteReasonButtons) {
        const active = chip.dataset.wasteReason === selectedQuickWasteReason;
        chip.className = active ? 'btn btn-amber btn-sm' : 'btn btn-ghost btn-sm';
      }
    };
    syncWasteChipSelection();
    for (const chip of els.wasteReasonButtons) {
      chip.addEventListener('click', () => {
        selectedQuickWasteReason = chip.dataset.wasteReason || 'otro';
        syncWasteChipSelection();
      });
    }
    if (els.quickWasteSkipBtn && els.cancelWastePrompt) {
      els.quickWasteSkipBtn.addEventListener('click', () => {
        els.cancelWastePrompt.classList.add('hidden');
      });
    }
    if (els.quickWasteSaveBtn && els.cancelWastePrompt) {
      els.quickWasteSaveBtn.addEventListener('click', async () => {
        const res = await window.letopBridge.logWaste({
          reasonKey: selectedQuickWasteReason,
          lostMeters: Number(els.quickWasteMetersInput?.value || 0),
          notes: els.quickWasteNotesInput?.value?.trim() || '',
          source: 'pc-cancel',
        });
        if (res?.state) renderState(res.state, { forceForms: true });
        if (res?.ok) {
          els.cancelWastePrompt.classList.add('hidden');
          if (els.quickWasteNotesInput) els.quickWasteNotesInput.value = '';
        }
        showToast(res?.message || 'Merma guardada.', res?.ok ? 'success' : 'error');
      });
    }

    els.captureScreenshotBtn.addEventListener('click', async () => {
      els.captureScreenshotBtn.disabled = true;
      try {
        const res = await window.letopBridge.captureScreenshot();
        if (res?.state) renderState(res.state);
        showToast(res?.ok ? 'Vista previa actualizada.' : res?.message || 'No se pudo capturar.', res?.ok ? 'success' : 'error');
      } finally {
        els.captureScreenshotBtn.disabled = false;
      }
    });

    if (els.autoCaptureToggle) {
      els.autoCaptureToggle.addEventListener('change', () => {
        syncAutoCaptureTimer();
        if (els.autoCaptureToggle.checked) {
          showToast('Auto-captura cada 6s activada en Control.', 'info');
        }
      });
      document.addEventListener('visibilitychange', syncAutoCaptureTimer);
    }

    if (els.quickTtsToggleBtn) {
      els.quickTtsToggleBtn.addEventListener('click', async () => {
        const api = window.vcBridge?.toggleTts ? window.vcBridge : window.letopBridge;
        const res = await api.toggleTts();
        if (res?.state) renderState(res.state, { forceForms: true });
        if (res?.ttsEnabled) speakText('Confirmación por voz activada.');
        showToast(res?.message || 'Estado de voz actualizado.', res?.ok ? 'success' : 'error');
      });
    }

    if (els.quickCleanupBtn) {
      els.quickCleanupBtn.addEventListener('click', async () => {
        els.quickCleanupBtn.disabled = true;
        const prevText = els.quickCleanupBtn.textContent;
        els.quickCleanupBtn.textContent = 'Limpiando...';
        try {
          const api = window.vcBridge?.runSafeCleanup ? window.vcBridge : window.letopBridge;
          const res = await api.runSafeCleanup({ includeRecycleBin: false });
          if (res?.state) renderState(res.state);
          if (res?.ok && els.quickCleanupResultBanner && els.quickCleanupResultText) {
            els.quickCleanupResultText.textContent = `${Number(res.freedMb || 0).toFixed(2)} MB liberados (${res.filesDeleted || 0} archivos, ${res.foldersCleaned || 0} carpetas). Disco libre: ${Number(res.diskFreeAfterGb || 0).toFixed(2)} GB.`;
            els.quickCleanupResultBanner.classList.remove('hidden');
          }
          showToast(
            res?.ok
              ? `Limpieza lista: ${Number(res.freedMb || 0).toFixed(2)} MB liberados.`
              : (res?.message || 'No se pudo completar la limpieza.'),
            res?.ok ? 'success' : 'error'
          );
        } finally {
          els.quickCleanupBtn.disabled = false;
          els.quickCleanupBtn.textContent = prevText;
        }
      });
    }

    if (els.closeQuickCleanupBannerBtn && els.quickCleanupResultBanner) {
      els.closeQuickCleanupBannerBtn.addEventListener('click', () => {
        els.quickCleanupResultBanner.classList.add('hidden');
      });
    }

    for (const chip of els.routineTemplateChips) {
      chip.addEventListener('click', async () => {
        const tplKey = chip.dataset.routineTemplate;
        if (!tplKey) return;
        chip.disabled = true;
        try {
          const api = window.vcBridge?.addRoutineTemplate ? window.vcBridge : window.letopBridge;
          const res = await api.addRoutineTemplate(tplKey);
          if (res?.state) renderState(res.state);
          showToast(res?.message || 'Rutina procesada.', res?.ok ? 'success' : (res?.duplicate ? 'info' : 'error'));
        } finally {
          chip.disabled = false;
        }
      });
    }

    els.restartAdminBtn.addEventListener('click', async () => {
      const res = await window.letopBridge.restartAsAdmin();
      showToast(res?.message || 'Reiniciando como Administrador...', res?.ok ? 'info' : 'error');
    });

    els.dismissAlertBtn.addEventListener('click', async () => {
      const res = await window.letopBridge.dismissAlert();
      if (res?.state) renderState(res.state);
      showToast('Alerta descartada.', 'info');
    });

    // View 2: Calibration, Macros & Sequences
    els.clickAnchorSelect.addEventListener('change', async () => {
      const res = await window.letopBridge.saveConfig({ clickAnchor: els.clickAnchorSelect.value });
      if (res?.state) renderState(res.state);
    });

    for (const card of els.calibCards) {
      const buttonKey = card.dataset.buttonKey;
      card.querySelector('[data-action="calibrate"]').addEventListener('click', () => startCalibrationCountdown('button', buttonKey));
      card.querySelector('[data-action="test"]').addEventListener('click', async () => {
        const res = await window.letopBridge.testButtonPoint(buttonKey);
        if (res?.state) renderState(res.state);
        showToast(res?.message || 'Prueba ejecutada.', res?.ok ? 'success' : 'error');
      });
      card.querySelector('[data-action="clear"]').addEventListener('click', async () => {
        const res = await window.letopBridge.clearButtonPoint(buttonKey);
        if (res?.state) renderState(res.state);
        showToast(`Calibración de "${BUTTON_LABELS[buttonKey]}" borrada.`, 'info');
      });
    }

    els.macroTypeSelect.addEventListener('change', syncMacroFormInputs);
    syncMacroFormInputs();

    if (els.pickMacroFolderBtn) {
      els.pickMacroFolderBtn.addEventListener('click', async () => {
        const api = window.vcBridge?.pickFolder ? window.vcBridge : window.letopBridge;
        const res = await api.pickFolder();
        if (!res?.canceled && res?.folderPath && els.macroFolderInput) {
          els.macroFolderInput.value = res.folderPath;
        } else if (res && !res.canceled && res.ok === false) {
          showToast(res.message || 'Ruta de carpeta inválida.', 'error');
        }
      });
    }

    els.addMacroForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const label = els.macroLabelInput.value.trim();
      const type = els.macroTypeSelect.value;
      const icon = els.macroIconSelect?.value || 'zap';
      const color = els.macroColorSelect?.value || 'cyan';
      const pinned = els.macroPinnedCheckbox ? Boolean(els.macroPinnedCheckbox.checked) : true;
      const hotkey = els.macroHotkeyInput.value.trim();
      const folderPath = els.macroFolderInput?.value?.trim() || '';
      const systemAction = els.macroSystemActionSelect?.value || '';
      const res = await window.letopBridge.saveCustomMacro({
        label,
        type,
        icon,
        color,
        pinned,
        hotkey,
        folderPath,
        systemAction,
      });
      if (res?.state) renderState(res.state);
      if (res?.ok) {
        els.macroLabelInput.value = '';
        els.macroHotkeyInput.value = '';
        if (els.macroFolderInput) els.macroFolderInput.value = '';
        showToast(`Macro "${label}" agregada.`, 'success');
      } else {
        showToast(res?.message || 'No se pudo agregar la macro.', 'error');
      }
    });

    els.seqStepTypeSelect.addEventListener('change', syncSequenceTargetInput);

    els.addSeqStepBtn.addEventListener('click', () => {
      const type = els.seqStepTypeSelect.value;
      const delayMs = Math.max(0, Math.min(60000, Number(els.seqStepDelayInput.value) || 0));
      let target = '';
      let displayLabel = '';
      let waitMs = 15000;

      if (type === 'wait') {
        target = 'wait';
        displayLabel = `Esperar ${delayMs}ms`;
      } else if (type === 'launch_app') {
        target = '';
        waitMs = Math.max(1000, delayMs || 15000);
        displayLabel = 'Iniciar aplicación del perfil y verificar ventana';
      } else if (TARGETLESS_STEP_TYPES.has(type)) {
        target = '';
        displayLabel = STEP_TYPE_DISPLAY[type] || type;
      } else if (type === 'hotkey') {
        target = els.seqStepTargetInput.value.trim();
        displayLabel = target;
      } else {
        target = els.seqStepTargetSelect.value;
        const opt = els.seqStepTargetSelect.selectedOptions[0];
        displayLabel = opt ? opt.textContent : target;
      }

      if (!TARGETLESS_STEP_TYPES.has(type) && !target) {
        showToast('Selecciona o escribe un objetivo válido para el paso.', 'error');
        return;
      }

      draftSequenceSteps.push({ type, target, delayMs: type === 'launch_app' ? 0 : delayMs, waitMs, displayLabel });
      if (type === 'hotkey') els.seqStepTargetInput.value = '';
      renderDraftSequenceSteps();
    });

    els.clearSeqDraftBtn.addEventListener('click', () => {
      draftSequenceSteps = [];
      els.seqLabelInput.value = '';
      renderDraftSequenceSteps();
    });

    els.saveSequenceBtn.addEventListener('click', async () => {
      const label = els.seqLabelInput.value.trim();
      if (!label || !draftSequenceSteps.length) {
        showToast('Ingresa un nombre y agrega al menos un paso.', 'error');
        return;
      }
      const steps = draftSequenceSteps.map(({ type, target, delayMs, waitMs }) => ({
        type,
        target,
        delayMs,
        ...(type === 'launch_app' ? { waitMs } : {}),
      }));
      const res = await window.letopBridge.saveSequence({
        label,
        icon: els.seqIconSelect?.value || 'sparkles',
        color: els.seqColorSelect?.value || 'violet',
        pinned: els.seqPinnedCheckbox ? Boolean(els.seqPinnedCheckbox.checked) : true,
        steps,
      });
      if (res?.state) renderState(res.state);
      if (res?.ok) {
        draftSequenceSteps = [];
        els.seqLabelInput.value = '';
        renderDraftSequenceSteps();
        showToast(`Secuencia "${label}" guardada.`, 'success');
      } else {
        showToast(res?.message || 'No se pudo guardar la secuencia.', 'error');
      }
    });

    // View 3: Telemetry & Watchdog
    els.refreshTelemetryBtn.addEventListener('click', async () => {
      const res = await window.letopBridge.refreshTelemetry();
      if (res?.state) renderState(res.state);
      showToast('Telemetría actualizada.', 'info');
    });

    els.exportReaBtn.addEventListener('click', async () => {
      const res = await window.letopBridge.exportReaDiagnostics();
      if (!res?.canceled) showToast(res?.message || 'Diagnóstico exportado.', res?.ok ? 'success' : 'error');
    });

    els.telemetryEnabledCheckbox.addEventListener('change', async () => {
      const res = await window.letopBridge.saveConfig({ telemetryEnabled: els.telemetryEnabledCheckbox.checked });
      if (res?.state) renderState(res.state);
    });

    els.pickLogFolderBtn.addEventListener('click', async () => {
      const res = await window.letopBridge.pickLogFolder();
      if (!res?.canceled && res?.state) {
        renderState(res.state, { forceForms: true });
        showToast('Carpeta de logs vinculada.', 'success');
      }
    });

    els.clearLogFolderBtn.addEventListener('click', async () => {
      const res = await window.letopBridge.saveConfig({ logFolderPath: '' });
      if (res?.state) renderState(res.state, { forceForms: true });
    });

    els.telemetryRulesForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await window.letopBridge.saveConfig({
        telemetryRules: {
          inkRegex: els.inkRegexInput.value.trim(),
          metersRegex: els.metersRegexInput.value.trim(),
          progressRegex: els.progressRegexInput.value.trim(),
        },
      });
      if (res?.state) renderState(res.state, { forceForms: Boolean(res.ok) });
      showToast(
        res?.ok ? 'Reglas regex de telemetría guardadas.' : res?.message || 'Error en reglas regex.',
        res?.ok ? 'success' : 'error'
      );
    });

    els.resetTelemetryRulesBtn.addEventListener('click', async () => {
      const res = await window.letopBridge.saveConfig({
        telemetryRules: { inkRegex: '', metersRegex: '', progressRegex: '' },
      });
      if (res?.state) renderState(res.state, { forceForms: true });
      showToast('Reglas regex restauradas a valores por defecto.', 'info');
    });

    els.watchdogEnabledCheckbox.addEventListener('change', async () => {
      const res = await window.letopBridge.saveConfig({ watchdogEnabled: els.watchdogEnabledCheckbox.checked });
      if (res?.state) renderState(res.state);
    });

    els.watchdogForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await window.letopBridge.saveConfig({ watchdogKeywords: els.watchdogKeywordsInput.value });
      if (res?.state) renderState(res.state, { forceForms: true });
      showToast('Palabras clave del Watchdog guardadas.', 'success');
    });

    els.checkPopupsBtn.addEventListener('click', async () => {
      const res = await window.letopBridge.checkPopupsNow();
      if (res?.state) renderState(res.state);
      const count = Array.isArray(res?.alerts) ? res.alerts.length : 0;
      showToast(count ? `Watchdog detectó ${count} alerta(s).` : 'Sin popups de error detectados.', count ? 'error' : 'success');
    });

    els.webcamForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await window.letopBridge.saveConfig({ webcamUrl: els.webcamUrlInput.value.trim() });
      if (res?.state) renderState(res.state, { forceForms: true });
      showToast('URL de cámara guardada.', 'success');
    });

    // View 4: Maintenance & Audit
    els.runCleaningBtn.addEventListener('click', async () => {
      els.runCleaningBtn.disabled = true;
      try {
        const res = await window.letopBridge.registerCleaning({ runMacro: true });
        if (res?.state) renderState(res.state);
        showToast(res?.message || 'Limpieza ejecutada.', res?.ok ? 'success' : 'error');
      } finally {
        els.runCleaningBtn.disabled = false;
      }
    });

    els.registerCleaningBtn.addEventListener('click', async () => {
      const res = await window.letopBridge.registerCleaning({ runMacro: false });
      if (res?.state) renderState(res.state);
      showToast(res?.message || 'Limpieza registrada.', 'success');
    });

    els.maintenanceConfigForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await window.letopBridge.saveConfig({
        maintenanceMacroId: els.maintMacroSelect.value,
        maintenanceIntervalHours: Number(els.maintIntervalInput.value) || 6,
      });
      if (res?.state) renderState(res.state, { forceForms: true });
      showToast('Configuración de mantenimiento guardada.', 'success');
    });

    els.logMetersForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const val = Number(els.addMetersInput.value);
      const res = await window.letopBridge.logMeters(val);
      if (res?.state) renderState(res.state);
      if (res?.ok) {
        els.addMetersInput.value = '';
        showToast(res.message, 'success');
      } else {
        showToast(res?.message || 'Cantidad inválida.', 'error');
      }
    });

    els.voiceTtsCheckbox.addEventListener('change', async () => {
      const res = await window.letopBridge.saveConfig({ voiceTtsEnabled: els.voiceTtsCheckbox.checked });
      if (res?.state) renderState(res.state);
      if (els.voiceTtsCheckbox.checked) speakText('Confirmación por voz activada.');
    });

    els.testTtsBtn.addEventListener('click', () => {
      speakText(`Visual Corp Control conectado en ${appState?.config?.printerName || 'este equipo'}.`);
    });

    els.clearAuditBtn.addEventListener('click', async () => {
      const res = await window.letopBridge.clearAuditLog();
      if (res?.state) renderState(res.state);
    });

    els.clearLogsBtn.addEventListener('click', async () => {
      const res = await window.letopBridge.clearLogs();
      if (res?.state) renderState(res.state);
    });

    // View 5: Settings
    els.printerTargetSelect.addEventListener('change', async () => {
      const res = await window.letopBridge.selectPrinterTarget(els.printerTargetSelect.value);
      if (res?.state) renderState(res.state, { forceForms: true });
      if (!res?.ok) showToast(res?.message || 'No se pudo cambiar la impresora.', 'error');
    });

    els.programProfileSelect.addEventListener('change', async () => {
      const res = await window.letopBridge.selectProgramProfile(els.programProfileSelect.value);
      if (res?.state) renderState(res.state, { forceForms: true });
      if (!res?.ok) showToast(res?.message || 'No se pudo cambiar el perfil.', 'error');
    });

    els.createProgramProfileBtn.addEventListener('click', async () => {
      const label = els.programProfileNameInput.value.trim();
      if (!label) return showToast('Escribe el nombre del nuevo programa.', 'error');
      const res = await window.letopBridge.createProgramProfile(label);
      if (res?.state) renderState(res.state, { forceForms: true });
      if (res?.ok) {
        els.programProfileNameInput.value = '';
        showToast(`Perfil local "${label}" creado. Configura su ventana y calibra sus botones.`, 'success');
      } else {
        showToast(res?.message || 'No se pudo crear el perfil.', 'error');
      }
    });

    els.deleteProgramProfileBtn.addEventListener('click', async () => {
      const active = appState?.config?.programProfiles?.find((profile) => profile.id === appState.config.activeProgramProfileId);
      if (!active || active.remoteManaged || appState.config.programProfiles.length <= 1) return;
      if (!window.confirm(`¿Eliminar el perfil local "${active.label}" y sus calibraciones?`)) return;
      const res = await window.letopBridge.deleteProgramProfile(active.id);
      if (res?.state) renderState(res.state, { forceForms: true });
      showToast(res?.message || (res?.ok ? 'Perfil eliminado.' : 'No se pudo eliminar el perfil.'), res?.ok ? 'success' : 'error');
    });

    els.identityForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const deviceName = els.deviceNameInput ? els.deviceNameInput.value.trim() : '';
      const printerName = els.printerNameInput.value.trim();
      if (!deviceName && !printerName) {
        return showToast('Escribe un nombre personalizado para la PC o la impresora.', 'error');
      }
      const payload = { deviceName };
      if (printerName) payload.printerName = printerName;
      const res = await window.letopBridge.saveConfig(payload);
      if (res?.state) renderState(res.state, { forceForms: true });
      if (!res?.ok) {
        return showToast(res?.message || 'No se pudo guardar el nombre.', 'error');
      }
      if (res.deviceNameSyncWarning) {
        return showToast(res.message, 'info');
      }
      const label = deviceName || printerName;
      showToast(`Nombre guardado: "${label}".`, 'success');
    });

    els.quickSetupForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      els.applySetupBtn.disabled = true;
      try {
        const res = await window.letopBridge.applySetupString(els.quickSetupInput.value.trim());
        if (res?.state) renderState(res.state, { forceForms: Boolean(res.ok) });
        if (res?.ok) {
          els.quickSetupInput.value = '';
          const isOnline = res?.state?.supabase?.state === 'connected';
          showToast(res.message || 'Dispositivo emparejado.', isOnline ? 'success' : 'info');
        } else {
          showToast(res?.message || 'Clave rápida inválida.', 'error');
        }
      } finally {
        els.applySetupBtn.disabled = false;
      }
    });

    const handleStartQr = async ({ switchToSettings = false } = {}) => {
      if (switchToSettings) setActiveView('settings');
      if (els.startQrConnectBtn) els.startQrConnectBtn.disabled = true;
      if (els.ctrlQrConnectBtn) els.ctrlQrConnectBtn.disabled = true;
      try {
        const res = await window.letopBridge.startQrConnect();
        if (res?.state) renderState(res.state);
        if (res?.ok) {
          showToast(`QR listo (${res.shortCode || 'escanea para aprobar'}).`, 'info');
        } else {
          showToast(res?.message || 'No se pudo generar el código QR.', 'error');
        }
      } finally {
        if (els.startQrConnectBtn) els.startQrConnectBtn.disabled = false;
        if (els.ctrlQrConnectBtn) els.ctrlQrConnectBtn.disabled = false;
      }
    };

    const handleGoogleConnect = async () => {
      const buttons = [els.connectGoogleBtn, els.ctrlGoogleConnectBtn].filter(Boolean);
      buttons.forEach((btn) => {
        btn.disabled = true;
        btn.dataset.prevText = btn.textContent;
        btn.textContent = 'Esperando navegador...';
      });
      try {
        showToast('Abriendo navegador para iniciar sesión con Google...', 'info');
        const res = await window.letopBridge.connectWithGoogle();
        if (res?.state) renderState(res.state, { forceForms: Boolean(res.ok) });
        showToast(res?.message || (res?.ok ? 'PC conectada con Google.' : 'No se pudo conectar con Google.'), res?.ok ? 'success' : 'error');
      } finally {
        buttons.forEach((btn) => {
          btn.disabled = false;
          if (btn.dataset.prevText) btn.textContent = btn.dataset.prevText;
        });
      }
    };

    if (els.startQrConnectBtn) {
      els.startQrConnectBtn.addEventListener('click', () => handleStartQr());
    }
    if (els.ctrlQrConnectBtn) {
      els.ctrlQrConnectBtn.addEventListener('click', () => handleStartQr({ switchToSettings: true }));
    }
    if (els.connectGoogleBtn) {
      els.connectGoogleBtn.addEventListener('click', handleGoogleConnect);
    }
    if (els.ctrlGoogleConnectBtn) {
      els.ctrlGoogleConnectBtn.addEventListener('click', handleGoogleConnect);
    }
    if (els.unlinkLocalBtn) {
      els.unlinkLocalBtn.addEventListener('click', async () => {
        const okConfirm = window.confirm('¿Desvincular esta PC localmente? Podrás volver a conectarla a cualquier sucursal con Google o QR.');
        if (!okConfirm) return;
        els.unlinkLocalBtn.disabled = true;
        try {
          const res = await window.letopBridge.unlinkLocalDevice();
          if (res?.state) renderState(res.state, { forceForms: true });
          showToast(res?.message || (res?.ok ? 'PC desvinculada.' : 'No se pudo desvincular.'), res?.ok ? 'info' : 'error');
        } finally {
          els.unlinkLocalBtn.disabled = false;
        }
      });
    }
    if (els.cancelQrConnectBtn) {
      els.cancelQrConnectBtn.addEventListener('click', async () => {
        const res = await window.letopBridge.cancelQrConnect();
        if (res?.state) renderState(res.state);
        showToast('Conexión QR cancelada.', 'info');
      });
    }
    if (els.copyQrLinkBtn) {
      els.copyQrLinkBtn.addEventListener('click', async () => {
        const url = els.copyQrLinkBtn.dataset.approveUrl || appState?.qrConnect?.approveUrl || '';
        if (!url) return showToast('No hay enlace de aprobación activo.', 'error');
        try {
          await navigator.clipboard.writeText(url);
          showToast('Enlace de aprobación copiado.', 'success');
        } catch {
          showToast('No se pudo copiar el enlace.', 'error');
        }
      });
    }
    if (els.customSupabaseForm) {
      els.customSupabaseForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (els.saveCustomSupabaseBtn) els.saveCustomSupabaseBtn.disabled = true;
        try {
          const res = await window.letopBridge.saveConfig({
            supabaseUrl: els.supabaseUrlInput ? els.supabaseUrlInput.value.trim() : '',
            supabaseKey: els.supabaseKeyInput ? els.supabaseKeyInput.value.trim() : '',
          });
          if (res?.state) renderState(res.state, { forceForms: true });
          showToast(res?.message || 'Servidor Supabase actualizado.', res?.ok ? 'success' : 'error');
        } finally {
          if (els.saveCustomSupabaseBtn) els.saveCustomSupabaseBtn.disabled = false;
        }
      });
    }

    els.detectWindowsBtn.addEventListener('click', async () => {
      els.detectWindowsBtn.disabled = true;
      try {
        const res = await window.letopBridge.listOpenWindows();
        els.windowsPickerPanel.classList.remove('hidden');
        renderWindowsPicker(res?.windows || []);
      } finally {
        els.detectWindowsBtn.disabled = false;
      }
    });

    els.ripPresetForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      els.applyRipPresetBtn.disabled = true;
      try {
        const presetId = els.ripPresetSelect.value;
        const res = await window.letopBridge.applyRipPreset(presetId);
        if (res?.state) renderState(res.state, { forceForms: true });
        showToast(res?.message || 'Preset RIP aplicado.', res?.ok ? 'success' : 'error');
      } finally {
        els.applyRipPresetBtn.disabled = false;
      }
    });

    els.closeWindowsPickerBtn.addEventListener('click', () => {
      els.windowsPickerPanel.classList.add('hidden');
    });

    els.letopSettingsForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await window.letopBridge.saveConfig({
        targetProfile: {
          processName: els.processNameInput.value.trim(),
          windowMatch: els.windowMatchInput.value.trim(),
          className: els.classNameInput.value.trim(),
          exePath: els.exePathInput.value.trim(),
        },
      });
      if (res?.state) renderState(res.state, { forceForms: Boolean(res.ok) });
      showToast(res?.message || 'Perfil guardado.', res?.ok ? 'success' : 'error');
    });

    els.browseExeBtn.addEventListener('click', async () => {
      const pick = await window.letopBridge.pickLetopExe();
      if (!pick?.canceled && pick?.filePath) {
        els.exePathInput.value = pick.filePath;
        formDirty = true;
      }
    });

    els.autoLaunchCheckbox.addEventListener('change', async () => {
      const res = await window.letopBridge.saveConfig({ autoLaunch: els.autoLaunchCheckbox.checked });
      if (res?.state) renderState(res.state);
    });

    els.soundOnCommandCheckbox.addEventListener('change', async () => {
      const res = await window.letopBridge.saveConfig({ soundOnCommand: els.soundOnCommandCheckbox.checked });
      if (res?.state) renderState(res.state);
    });

    els.checkUpdatesBtn.addEventListener('click', async () => {
      const res = await window.letopBridge.checkForUpdates();
      if (res?.message) showToast(res.message, res.ok ? 'info' : 'error');
    });

    const handleForceRestartAndUpdate = async () => {
      if (!window.letopBridge?.forceRestartAndUpdate) return;
      if (els.forceRestartUpdateBtn) els.forceRestartUpdateBtn.disabled = true;
      if (els.sidebarRestartUpdateBtn) els.sidebarRestartUpdateBtn.disabled = true;
      try {
        const res = await window.letopBridge.forceRestartAndUpdate({ allowPlainRestart: true });
        if (res?.message) showToast(res.message, res.ok ? 'info' : 'warn');
      } finally {
        setTimeout(() => {
          if (els.forceRestartUpdateBtn) els.forceRestartUpdateBtn.disabled = false;
          if (els.sidebarRestartUpdateBtn) els.sidebarRestartUpdateBtn.disabled = false;
        }, 2500);
      }
    };
    els.forceRestartUpdateBtn?.addEventListener('click', handleForceRestartAndUpdate);
    els.sidebarRestartUpdateBtn?.addEventListener('click', handleForceRestartAndUpdate);

    els.installUpdateBtn.addEventListener('click', async () => {
      const res = await window.letopBridge.installUpdate();
      if (!res?.ok) showToast(res?.message || 'No hay actualización lista.', 'error');
    });

    if (els.loadedRollForm) {
      els.loadedRollForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const res = await window.letopBridge.saveLoadedRoll({
          mediaName: els.rollMediaInput.value.trim(),
          widthMeters: Number(els.rollWidthInput.value || 0),
          totalMeters: Number(els.rollTotalInput.value || 0),
          remainingMeters: Number(els.rollRemainingInput.value || 0),
          lowAlertMeters: Number(els.rollLowAlertInput.value || 5),
        });
        if (res?.state) renderState(res.state, { forceForms: true });
        showToast(res?.message || 'Rollo guardado.', res?.ok ? 'success' : 'error');
      });
    }

    if (els.rollSub1Btn) {
      els.rollSub1Btn.addEventListener('click', async () => {
        const res = await window.letopBridge.saveLoadedRoll({ deltaMeters: -1 });
        if (res?.state) renderState(res.state, { forceForms: true });
        showToast(res?.ok ? 'Descontado 1 m del rollo.' : res?.message, res?.ok ? 'info' : 'error');
      });
    }

    if (els.rollSub5Btn) {
      els.rollSub5Btn.addEventListener('click', async () => {
        const res = await window.letopBridge.saveLoadedRoll({ deltaMeters: -5 });
        if (res?.state) renderState(res.state, { forceForms: true });
        showToast(res?.ok ? 'Descontados 5 m del rollo.' : res?.message, res?.ok ? 'info' : 'error');
      });
    }

    if (els.rollResetFullBtn) {
      els.rollResetFullBtn.addEventListener('click', async () => {
        const total = Number(els.rollTotalInput?.value || appState?.config?.loadedRoll?.totalMeters || 50);
        const res = await window.letopBridge.saveLoadedRoll({
          totalMeters: total,
          remainingMeters: total,
        });
        if (res?.state) renderState(res.state, { forceForms: true });
        showToast(res?.ok ? `Rollo recargado a ${total} m.` : res?.message, res?.ok ? 'success' : 'error');
      });
    }

    if (els.shiftChecklistForm) {
      els.shiftChecklistForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const res = await window.letopBridge.saveShiftChecklist({
          shiftType: els.shiftTypeSelect.value,
          operatorName: els.shiftOperatorInput.value.trim() || 'Operador',
          items: {
            nozzleCheckOk: els.chkNozzle.checked,
            cappingCleanOk: els.chkCapping.checked,
            inkLevelOk: els.chkInk.checked,
            mediaSecuredOk: els.chkMedia.checked,
          },
          notes: els.shiftNotesInput.value.trim(),
        });
        if (res?.state) renderState(res.state, { forceForms: true });
        if (res?.ok && els.shiftNotesInput) els.shiftNotesInput.value = '';
        showToast(res?.message || 'Checklist guardado.', res?.ok ? 'success' : 'error');
      });
    }

    if (els.wasteForm) {
      els.wasteForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const res = await window.letopBridge.logWaste({
          reasonKey: els.wasteReasonSelect.value,
          lostMeters: Number(els.wasteMetersInput.value || 0),
          notes: els.wasteNotesInput.value.trim(),
          source: 'pc',
        });
        if (res?.state) renderState(res.state, { forceForms: true });
        if (res?.ok && els.wasteNotesInput) els.wasteNotesInput.value = '';
        showToast(res?.message || 'Merma registrada.', res?.ok ? 'success' : 'error');
      });
    }

    if (els.clearWasteBtn) {
      els.clearWasteBtn.addEventListener('click', async () => {
        const res = await window.letopBridge.clearWasteLog();
        if (res?.state) renderState(res.state);
        showToast(res?.message || 'Historial de mermas limpiado.', 'info');
      });
    }

    const keyboardEventToAccelerator = (event) => {
      const ignoreKeys = new Set(['Control', 'Shift', 'Alt', 'Meta', 'OS', 'Dead', 'Process']);
      if (ignoreKeys.has(event.key)) return '';
      const mods = [];
      if (event.ctrlKey || event.metaKey) mods.push('CommandOrControl');
      if (event.altKey) mods.push('Alt');
      if (event.shiftKey) mods.push('Shift');

      let keyName = '';
      if (/^F([1-9]|1[0-9]|2[0-4])$/i.test(event.key)) {
        keyName = event.key.toUpperCase();
      } else if (event.key === ' ') {
        keyName = 'Space';
      } else if (event.key === 'MediaPlayPause' || event.key === 'MediaStop' || event.key === 'MediaNextTrack' || event.key === 'MediaPreviousTrack') {
        keyName = event.key;
      } else if (event.key.length === 1) {
        keyName = event.key.toUpperCase();
      } else {
        const map = {
          ArrowUp: 'Up',
          ArrowDown: 'Down',
          ArrowLeft: 'Left',
          ArrowRight: 'Right',
          Enter: 'Return',
          Escape: 'Escape',
          Insert: 'Insert',
          Delete: 'Delete',
          Home: 'Home',
          End: 'End',
          PageUp: 'PageUp',
          PageDown: 'PageDown',
        };
        keyName = map[event.key] || event.key;
      }
      if (!keyName) return '';
      return [...mods, keyName].join('+');
    };

    for (const capBtn of els.hfCaptureButtons) {
      capBtn.addEventListener('click', () => {
        const targetId = capBtn.dataset.hfCapture;
        const targetInput = targetId ? document.getElementById(targetId) : null;
        if (!targetInput) return;
        if (activeHfCaptureCleanup) {
          activeHfCaptureCleanup();
        }
        const prevText = capBtn.textContent;
        capBtn.textContent = 'Pulsa tecla...';
        capBtn.classList.add('btn-amber');

        const cleanup = () => {
          window.removeEventListener('keydown', onKeyDown, true);
          capBtn.textContent = prevText;
          capBtn.classList.remove('btn-amber');
          activeHfCaptureCleanup = null;
        };
        const onKeyDown = (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (ev.key === 'Escape' && !ev.ctrlKey && !ev.altKey && !ev.shiftKey) {
            cleanup();
            return;
          }
          const accel = keyboardEventToAccelerator(ev);
          if (!accel) return;
          targetInput.value = accel;
          formDirty = true;
          cleanup();
          showToast(`Atajo capturado: ${accel}`, 'info');
        };
        activeHfCaptureCleanup = cleanup;
        window.addEventListener('keydown', onKeyDown, true);
      });
    }

    if (els.handsFreeForm) {
      els.handsFreeForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const res = await window.letopBridge.saveHandsFree({
          enabled: Boolean(els.handsFreeEnabledCheckbox?.checked),
          pauseShortcut: els.hfPauseInput?.value?.trim() || '',
          playShortcut: els.hfPlayInput?.value?.trim() || '',
          captureShortcut: els.hfCaptureInput?.value?.trim() || '',
          focusShortcut: els.hfFocusInput?.value?.trim() || '',
          cooldownMs: Number(els.hfCooldownInput?.value || 1200),
        });
        if (res?.state) renderState(res.state, { forceForms: true });
        showToast(res?.message || 'Atajos guardados.', res?.ok ? 'success' : 'info');
      });
    }

    els.exportProfileBtn.addEventListener('click', async () => {
      const res = await window.letopBridge.exportPrinterProfile();
      if (!res?.canceled) {
        showToast(res?.message || 'Perfil exportado.', res?.ok ? 'success' : 'error');
      }
    });

    els.importProfileBtn.addEventListener('click', async () => {
      const res = await window.letopBridge.importPrinterProfile();
      if (res?.state) renderState(res.state, { forceForms: Boolean(res.ok) });
      if (!res?.canceled) {
        showToast(res?.message || 'Perfil importado.', res?.ok ? 'success' : 'error');
      }
    });

    if (els.exportFullBackupBtn) {
      els.exportFullBackupBtn.addEventListener('click', async () => {
        const res = await window.letopBridge.exportFullBackup();
        if (!res?.canceled) {
          showToast(res?.message || 'Respaldo completo exportado.', res?.ok ? 'success' : 'error');
        }
      });
    }

    if (els.importFullBackupBtn) {
      els.importFullBackupBtn.addEventListener('click', async () => {
        const res = await window.letopBridge.importFullBackup();
        if (res?.state) renderState(res.state, { forceForms: Boolean(res.ok) });
        if (!res?.canceled) {
          showToast(res?.message || 'Respaldo completo restaurado.', res?.ok ? 'success' : 'error');
        }
      });
    }

    if (els.autoSwitchProfileCheckbox) {
      els.autoSwitchProfileCheckbox.addEventListener('change', async () => {
        const res = await window.letopBridge.saveConfig({
          autoSwitchProfile: els.autoSwitchProfileCheckbox.checked,
        });
        if (res?.state) renderState(res.state);
        showToast(
          els.autoSwitchProfileCheckbox.checked
            ? 'Cambio automático de perfil activado.'
            : 'Cambio automático de perfil desactivado.',
          'info'
        );
      });
    }

    // View 5: Hardware Audit
    if (els.hardwareUsageForm) {
      els.hardwareUsageForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (els.saveHardwareUsageBtn) els.saveHardwareUsageBtn.disabled = true;
        try {
          const payload = {
            pcUsageRole: els.pcUsageRoleSelect ? els.pcUsageRoleSelect.value : 'general',
            pcUsageNotes: els.pcUsageNotesInput ? els.pcUsageNotesInput.value.trim() : '',
          };
          const api = window.vcBridge?.saveHardwareUsage ? window.vcBridge : window.letopBridge;
          const saveRes = await api.saveHardwareUsage(payload);
          if (!saveRes?.ok) {
            showToast(saveRes?.message || 'No se pudo guardar el uso de PC.', 'error');
            return;
          }
          formDirty = false;
          const scanRes = await window.letopBridge.runHardwareAudit();
          if (scanRes?.state) renderState(scanRes.state, { forceForms: true });
          else if (saveRes?.state) renderState(saveRes.state, { forceForms: true });
          showToast(
            scanRes?.ok
              ? `Uso guardado y re-evaluado (${scanRes.audit?.overallScore ?? '--'}/100).`
              : 'Uso de PC guardado.',
            'success'
          );
        } finally {
          if (els.saveHardwareUsageBtn) els.saveHardwareUsageBtn.disabled = false;
        }
      });
    }

    if (els.scanHardwareBtn) {
      els.scanHardwareBtn.addEventListener('click', async () => {
        els.scanHardwareBtn.disabled = true;
        els.scanHardwareBtn.textContent = 'Escaneando PC...';
        try {
          const res = await window.letopBridge.runHardwareAudit();
          if (res?.state) renderState(res.state);
          else if (res?.audit) renderHardwareAudit(res.audit);
          showToast(
            res?.ok ? `Escaneo listo: ${res.audit?.overallScore ?? '--'}/100` : res?.message || 'Error escaneando hardware.',
            res?.ok ? 'success' : 'error'
          );
        } finally {
          els.scanHardwareBtn.disabled = false;
          els.scanHardwareBtn.textContent = 'Escanear esta PC';
        }
      });
    }

    if (els.uploadHardwareBtn) {
      els.uploadHardwareBtn.addEventListener('click', async () => {
        els.uploadHardwareBtn.disabled = true;
        try {
          const res = await window.letopBridge.uploadHardwareAudit();
          if (res?.state) renderState(res.state);
          showToast(res?.message || 'Subida finalizada.', res?.ok ? 'success' : 'error');
        } finally {
          els.uploadHardwareBtn.disabled = !appState?.lastHardwareAudit?.ok;
        }
      });
    }

    if (els.copyHardwareReportBtn) {
      els.copyHardwareReportBtn.addEventListener('click', async () => {
        const text = formatHardwareReportForPurchases(appState?.lastHardwareAudit, appState?.config?.printerName);
        if (!text) return showToast('Primero ejecuta un escaneo de esta PC.', 'error');
        try {
          await navigator.clipboard.writeText(text);
          showToast('Informe para compras copiado al portapapeles.', 'success');
        } catch {
          showToast('No se pudo copiar al portapapeles.', 'error');
        }
      });
    }

    if (els.testE2eBtn) {
      els.testE2eBtn.addEventListener('click', () => {
        runE2eConnectionTest(els.diagnosticsOutput, els.testE2eBtn);
      });
    }

    els.runDiagnosticsBtn.addEventListener('click', async () => {
      els.runDiagnosticsBtn.disabled = true;
      els.diagnosticsOutput.classList.remove('hidden');
      els.diagnosticsOutput.textContent = 'Ejecutando auto-diagnóstico y midiendo latencia Win32...';
      try {
        const res = await window.letopBridge.runDiagnostics();
        if (res?.state) renderState(res.state);
        const r = res?.report;
        if (!r) {
          els.diagnosticsOutput.textContent = 'No se pudo completar el diagnóstico.';
          showToast('Error ejecutando diagnóstico.', 'error');
          return;
        }
        const vs = r.display?.virtualScreen;
        const vsText = vs
          ? `${vs.width}×${vs.height}px (origen ${vs.left},${vs.top}${r.display.multiMonitorNegativeOrigin ? ' · multi-monitor negativo OK' : ''})`
          : 'No disponible';
        const lines = [
          `Motor Win32: ${r.worker.active ? `ACTIVO (PID ${r.worker.pid})` : 'INACTIVO'} · Latencia: ${
            r.worker.avgLatencyMs !== null ? `${r.worker.avgLatencyMs} ms promedio (${r.worker.minLatencyMs}-${r.worker.maxLatencyMs} ms)` : '--'
          }`,
          `Permisos: Puente=${r.permissions.bridgeElevated ? 'Administrador' : 'Estándar'} · Programa=${
            r.permissions.targetElevated ? 'Administrador' : 'Estándar'
          } · UIPI=${r.permissions.uipiBlocked ? 'BLOQUEADO' : 'OK'}`,
          `Pantalla / DPI: DPI V2=${r.display.dpiAware ? 'Activo' : 'No'} · Escritorio virtual=${vsText}`,
          `Objetivo: ${r.target.found ? `${r.target.title} (${r.target.processName || '?'})` : 'No detectado'} · Botones calibrados: ${r.target.calibratedCount}/3`,
          `Conexión Supabase: ${r.supabase.state} · Sucursal=${r.supabase.branchId || 'sin emparejar'} · Regex telemetría: ${r.telemetryRulesValid ? 'Válidas' : 'Inválidas'}`,
        ];
        els.diagnosticsOutput.textContent = lines.join('\n');
        showToast(r.ok ? `Diagnóstico OK (${r.worker.avgLatencyMs} ms)` : 'Diagnóstico con advertencias.', r.ok ? 'success' : 'error');
      } finally {
        els.runDiagnosticsBtn.disabled = false;
      }
    });

    // Safe Cleanup in Hardware View
    if (els.runSafeCleanupBtn) {
      els.runSafeCleanupBtn.addEventListener('click', async () => {
        els.runSafeCleanupBtn.disabled = true;
        const prevText = els.runSafeCleanupBtn.textContent;
        els.runSafeCleanupBtn.textContent = 'Limpiando...';
        try {
          const api = window.vcBridge?.runSafeCleanup ? window.vcBridge : window.letopBridge;
          const res = await api.runSafeCleanup({ includeRecycleBin: false });
          if (res?.state) renderState(res.state);
          if (els.hwCleanupResultBanner && els.hwCleanupResultText) {
            if (res?.ok) {
              els.hwCleanupResultText.textContent = `${Number(res.freedMb || 0).toFixed(2)} MB liberados (${res.filesDeleted || 0} archivos, ${res.foldersCleaned || 0} carpetas). Libre en disco: ${Number(res.diskFreeAfterGb || 0).toFixed(2)} GB.`;
              els.hwCleanupResultBanner.classList.remove('hidden');
            } else {
              els.hwCleanupResultBanner.classList.add('hidden');
            }
          }
          showToast(
            res?.ok
              ? `Limpieza lista: ${Number(res.freedMb || 0).toFixed(2)} MB liberados.`
              : res?.message || 'No se pudo completar la limpieza segura.',
            res?.ok ? 'success' : 'error'
          );
        } finally {
          els.runSafeCleanupBtn.disabled = false;
          els.runSafeCleanupBtn.textContent = prevText;
        }
      });
    }

    // LAN Direct Backup Controls
    if (els.lanServerEnabledCheckbox) {
      els.lanServerEnabledCheckbox.addEventListener('change', async () => {
        const res = await window.letopBridge.toggleLanServer(els.lanServerEnabledCheckbox.checked);
        if (res?.state) renderState(res.state);
        showToast(res?.message || 'Estado LAN actualizado.', res?.ok ? 'success' : 'error');
      });
    }

    if (els.toggleLanTokenBtn && els.lanTokenInput) {
      els.toggleLanTokenBtn.addEventListener('click', () => {
        const isHidden = els.lanTokenInput.type === 'password';
        els.lanTokenInput.type = isHidden ? 'text' : 'password';
        els.toggleLanTokenBtn.textContent = isHidden ? 'Ocultar' : 'Mostrar';
      });
    }

    if (els.copyLanTokenBtn && els.lanTokenInput) {
      els.copyLanTokenBtn.addEventListener('click', async () => {
        const token = els.lanTokenInput.value.trim();
        if (!token) return showToast('No hay token LAN disponible.', 'error');
        try {
          await navigator.clipboard.writeText(token);
          showToast('Token LAN copiado al portapapeles.', 'success');
        } catch {
          showToast('No se pudo copiar el token LAN.', 'error');
        }
      });
    }

    if (els.regenerateLanTokenBtn) {
      els.regenerateLanTokenBtn.addEventListener('click', async () => {
        els.regenerateLanTokenBtn.disabled = true;
        try {
          const res = await window.letopBridge.regenerateLanToken();
          if (res?.state) renderState(res.state);
          showToast(res?.message || 'Token LAN regenerado.', res?.ok ? 'success' : 'error');
        } finally {
          els.regenerateLanTokenBtn.disabled = false;
        }
      });
    }

    // Support Ticket Modal
    const openSupportModal = () => {
      if (!els.supportModalOverlay) return;
      els.supportModalOverlay.classList.remove('hidden');
      if (els.supportTitleInput) {
        els.supportTitleInput.focus();
      }
    };
    const closeSupportModal = () => {
      if (!els.supportModalOverlay) return;
      els.supportModalOverlay.classList.add('hidden');
    };

    if (els.sidebarSupportBtn) {
      els.sidebarSupportBtn.addEventListener('click', openSupportModal);
    }
    if (els.closeSupportModalBtn) {
      els.closeSupportModalBtn.addEventListener('click', closeSupportModal);
    }
    if (els.cancelSupportModalBtn) {
      els.cancelSupportModalBtn.addEventListener('click', closeSupportModal);
    }
    if (els.supportModalOverlay) {
      els.supportModalOverlay.addEventListener('click', (ev) => {
        if (ev.target === els.supportModalOverlay) closeSupportModal();
      });
    }

    // Quick Tile Modal (+ Botón)
    const renderQuickTilePickers = () => {
      if (els.qtIconPicker) {
        const frag = document.createDocumentFragment();
        for (const item of TILE_ICON_OPTIONS) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `picker-chip ${qtSelectedIcon === item.key ? 'active' : ''}`;
          btn.setAttribute('role', 'radio');
          btn.setAttribute('aria-checked', String(qtSelectedIcon === item.key));
          btn.append(createTileIconSvg(item.key, 14), document.createTextNode(item.label));
          btn.addEventListener('click', () => {
            qtSelectedIcon = item.key;
            renderQuickTilePickers();
          });
          frag.appendChild(btn);
        }
        els.qtIconPicker.replaceChildren(frag);
      }
      if (els.qtColorPicker) {
        const frag = document.createDocumentFragment();
        for (const item of TILE_COLOR_OPTIONS) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `picker-chip ${qtSelectedColor === item.key ? 'active' : ''}`;
          btn.setAttribute('role', 'radio');
          btn.setAttribute('aria-checked', String(qtSelectedColor === item.key));
          const swatch = document.createElement('span');
          swatch.className = 'color-swatch';
          swatch.style.backgroundColor = item.hex;
          btn.append(swatch, document.createTextNode(item.label));
          btn.addEventListener('click', () => {
            qtSelectedColor = item.key;
            renderQuickTilePickers();
          });
          frag.appendChild(btn);
        }
        els.qtColorPicker.replaceChildren(frag);
      }
    };

    const syncQuickTileTypeFields = () => {
      const type = els.qtTypeSelect?.value || 'click';
      if (els.qtHotkeyGroup) els.qtHotkeyGroup.classList.toggle('hidden', type !== 'hotkey');
      if (els.qtFolderGroup) els.qtFolderGroup.classList.toggle('hidden', type !== 'open_folder');
      if (els.qtSystemActionGroup) els.qtSystemActionGroup.classList.toggle('hidden', type !== 'system_action');
      if (els.qtClickHint) els.qtClickHint.classList.toggle('hidden', type !== 'click');
      if (els.qtSaveAndCalibBtn) els.qtSaveAndCalibBtn.classList.toggle('hidden', type !== 'click');
    };

    const openQuickTileModal = () => {
      if (!els.quickTileModalOverlay) return;
      qtSelectedIcon = 'zap';
      qtSelectedColor = 'cyan';
      if (els.qtLabelInput) els.qtLabelInput.value = '';
      if (els.qtTypeSelect) els.qtTypeSelect.value = 'click';
      if (els.qtHotkeyInput) els.qtHotkeyInput.value = '';
      if (els.qtFolderInput) els.qtFolderInput.value = '';
      if (els.qtPinnedCheckbox) els.qtPinnedCheckbox.checked = true;
      renderQuickTilePickers();
      syncQuickTileTypeFields();
      els.quickTileModalOverlay.classList.remove('hidden');
      if (els.qtLabelInput) els.qtLabelInput.focus();
    };

    const closeQuickTileModal = () => {
      if (els.quickTileModalOverlay) els.quickTileModalOverlay.classList.add('hidden');
    };

    const submitQuickTile = async ({ calibrateAfter = false } = {}) => {
      const label = els.qtLabelInput?.value?.trim() || '';
      const type = els.qtTypeSelect?.value || 'click';
      const hotkey = els.qtHotkeyInput?.value?.trim() || '';
      const folderPath = els.qtFolderInput?.value?.trim() || '';
      const systemAction = els.qtSystemActionSelect?.value || '';
      const pinned = els.qtPinnedCheckbox ? Boolean(els.qtPinnedCheckbox.checked) : true;
      const res = await window.letopBridge.saveCustomMacro({
        label,
        type,
        icon: qtSelectedIcon,
        color: qtSelectedColor,
        pinned,
        hotkey,
        folderPath,
        systemAction,
      });
      if (res?.state) renderState(res.state);
      if (!res?.ok) {
        showToast(res?.message || 'No se pudo crear el botón.', 'error');
        return;
      }
      closeQuickTileModal();
      showToast(`Botón "${label}" guardado.`, 'success');
      if (calibrateAfter && type === 'click' && res.macro?.id) {
        setActiveView('macros');
        startCalibrationCountdown('macro', res.macro.id, res.macro.label);
      }
    };

    if (els.quickNewTileBtn) els.quickNewTileBtn.addEventListener('click', openQuickTileModal);
    if (els.deckNewTileBtn) els.deckNewTileBtn.addEventListener('click', openQuickTileModal);
    if (els.closeQuickTileModalBtn) els.closeQuickTileModalBtn.addEventListener('click', closeQuickTileModal);
    if (els.cancelQuickTileModalBtn) els.cancelQuickTileModalBtn.addEventListener('click', closeQuickTileModal);
    if (els.qtTypeSelect) els.qtTypeSelect.addEventListener('change', syncQuickTileTypeFields);
    if (els.qtPickFolderBtn) {
      els.qtPickFolderBtn.addEventListener('click', async () => {
        const api = window.vcBridge?.pickFolder ? window.vcBridge : window.letopBridge;
        const res = await api.pickFolder();
        if (!res?.canceled && res?.folderPath && els.qtFolderInput) {
          els.qtFolderInput.value = res.folderPath;
        } else if (res && !res.canceled && res.ok === false) {
          showToast(res.message || 'Ruta de carpeta inválida.', 'error');
        }
      });
    }
    if (els.qtSaveAndCalibBtn) {
      els.qtSaveAndCalibBtn.addEventListener('click', () => submitQuickTile({ calibrateAfter: true }));
    }
    if (els.quickTileForm) {
      els.quickTileForm.addEventListener('submit', (e) => {
        e.preventDefault();
        submitQuickTile({ calibrateAfter: false });
      });
    }
    if (els.quickTileModalOverlay) {
      els.quickTileModalOverlay.addEventListener('click', (ev) => {
        if (ev.target === els.quickTileModalOverlay) closeQuickTileModal();
      });
    }

    // Quick QR Modal (QR Rápido)
    const closeQuickQrModal = () => {
      if (els.quickQrModalOverlay) els.quickQrModalOverlay.classList.add('hidden');
    };
    const openQuickQrModal = async () => {
      if (!els.quickQrModalOverlay) return;
      els.quickQrModalOverlay.classList.remove('hidden');
      if (appState) renderQuickQrModal(appState);
      if (!appState?.qrConnect?.active) {
        const api = window.vcBridge?.startQrConnect ? window.vcBridge : window.letopBridge;
        try {
          const res = await api.startQrConnect();
          if (res?.state) renderState(res.state);
        } catch {
          // LAN QR still displays even if offline
        }
      }
    };
    if (els.quickQrModalBtn) els.quickQrModalBtn.addEventListener('click', openQuickQrModal);
    if (els.closeQuickQrModalBtn) els.closeQuickQrModalBtn.addEventListener('click', closeQuickQrModal);
    if (els.quickQrModalOverlay) {
      els.quickQrModalOverlay.addEventListener('click', (ev) => {
        if (ev.target === els.quickQrModalOverlay) closeQuickQrModal();
      });
    }
    if (els.quickQrGenBtn) {
      els.quickQrGenBtn.addEventListener('click', async () => {
        els.quickQrGenBtn.disabled = true;
        try {
          const api = window.vcBridge?.startQrConnect ? window.vcBridge : window.letopBridge;
          const res = await api.startQrConnect();
          if (res?.state) renderState(res.state);
          if (!res?.ok) showToast(res?.message || 'No se pudo generar el QR Taller.', 'error');
        } finally {
          els.quickQrGenBtn.disabled = false;
        }
      });
    }
    if (els.quickQrCopyBtn) {
      els.quickQrCopyBtn.addEventListener('click', async () => {
        const url = els.quickQrCopyBtn.dataset.approveUrl || appState?.qrConnect?.approveUrl || '';
        if (!url) return;
        try {
          await navigator.clipboard.writeText(url);
          showToast('Enlace de aprobación copiado.', 'success');
        } catch {
          showToast('No se pudo copiar el enlace.', 'error');
        }
      });
    }

    window.addEventListener('keydown', (ev) => {
      if ((ev.ctrlKey || ev.metaKey) && String(ev.key || '').toLowerCase() === 'k') {
        ev.preventDefault();
        if (els.commandPaletteModal && !els.commandPaletteModal.classList.contains('hidden')) {
          closeCommandPalette();
        } else {
          openCommandPalette();
        }
        return;
      }
      if (ev.key === 'Escape') {
        if (els.commandPaletteModal && !els.commandPaletteModal.classList.contains('hidden')) {
          closeCommandPalette();
          return;
        }
        if (els.artCacheModalOverlay && !els.artCacheModalOverlay.classList.contains('hidden')) {
          closeArtCacheModal();
          return;
        }
        if (els.artExplorerMoveModalOverlay && !els.artExplorerMoveModalOverlay.classList.contains('hidden')) {
          closeArtExplorerMoveModal();
          return;
        }
        if (els.artExplorerNewFolderModalOverlay && !els.artExplorerNewFolderModalOverlay.classList.contains('hidden')) {
          closeArtExplorerNewFolderModal();
          return;
        }
        if (els.artDeleteModalOverlay && !els.artDeleteModalOverlay.classList.contains('hidden')) {
          closeArtDeleteModal();
          return;
        }
        if (els.artRenameModalOverlay && !els.artRenameModalOverlay.classList.contains('hidden')) {
          closeArtRenameModal();
          return;
        }
        if (els.supportModalOverlay && !els.supportModalOverlay.classList.contains('hidden')) {
          closeSupportModal();
        }
        if (els.quickTileModalOverlay && !els.quickTileModalOverlay.classList.contains('hidden')) {
          closeQuickTileModal();
        }
        if (els.quickQrModalOverlay && !els.quickQrModalOverlay.classList.contains('hidden')) {
          closeQuickQrModal();
        }
        if (els.artPreviewModalOverlay && !els.artPreviewModalOverlay.classList.contains('hidden')) {
          closeArtPreviewModal();
        }
      }
      handleArtExplorerKeydown(ev);
    });

    if (els.supportTicketForm) {
      els.supportTicketForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const title = els.supportTitleInput?.value?.trim() || '';
        if (!title) {
          showToast('Escribe un título breve para enviar el ticket.', 'error');
          els.supportTitleInput?.focus();
          return;
        }
        if (els.submitSupportTicketBtn) {
          els.submitSupportTicketBtn.disabled = true;
          els.submitSupportTicketBtn.textContent = 'Enviando...';
        }
        try {
          const api = window.vcBridge?.submitSupportTicket ? window.vcBridge : window.letopBridge;
          const res = await api.submitSupportTicket({
            category: els.supportCategorySelect?.value || 'general',
            severity: els.supportSeveritySelect?.value || 'media',
            title,
            description: els.supportDescInput?.value?.trim() || '',
            reportedByName: els.supportReporterInput?.value?.trim() || '',
            includeScreenshot: Boolean(els.supportIncludeShotCheckbox?.checked),
          });
          if (res?.state) renderState(res.state);
          if (res?.ok) {
            if (els.supportTitleInput) els.supportTitleInput.value = '';
            if (els.supportDescInput) els.supportDescInput.value = '';
            closeSupportModal();
            showToast(res.message || 'Ticket enviado a soporte.', 'success');
          } else {
            showToast(res?.message || 'No se pudo enviar el ticket.', 'error');
          }
        } finally {
          if (els.submitSupportTicketBtn) {
            els.submitSupportTicketBtn.disabled = false;
            els.submitSupportTicketBtn.textContent = 'Enviar ticket';
          }
        }
      });
    }

    // View 5.5: Network, SMB Drives & Approved Packages
    if (els.refreshNetworkBtn) {
      els.refreshNetworkBtn.addEventListener('click', async () => {
        els.refreshNetworkBtn.disabled = true;
        els.refreshNetworkBtn.textContent = 'Actualizando...';
        try {
          await refreshNetworkOverview();
          showToast('Estado de red, discos y paquetes actualizado.', 'info');
        } finally {
          els.refreshNetworkBtn.disabled = false;
          els.refreshNetworkBtn.textContent = 'Actualizar estado';
        }
      });
    }

    if (els.mountAllCloudSharesBtn) {
      els.mountAllCloudSharesBtn.addEventListener('click', async () => {
        if (!window.letopBridge?.mountAllCloudShares) return;
        els.mountAllCloudSharesBtn.disabled = true;
        els.mountAllCloudSharesBtn.textContent = 'Montando...';
        try {
          const res = await window.letopBridge.mountAllCloudShares();
          showToast(res?.message || 'Montaje múltiple completado.', res?.ok ? 'success' : 'info');
          await refreshNetworkOverview();
        } finally {
          els.mountAllCloudSharesBtn.disabled = false;
          els.mountAllCloudSharesBtn.textContent = 'Montar todos (Inteligente)';
        }
      });
    }

    async function runAndRenderDiskPreflight() {
      if (!window.letopBridge?.runDiskPreflight || !els.diskPreflightGrid) return;
      els.diskPreflightGrid.innerHTML = '<div class="empty-box">Evaluando red, Tailscale, puerto SMB 445 y discos...</div>';
      try {
        const res = await window.letopBridge.runDiskPreflight();
        const steps = Array.isArray(res?.report?.steps) ? res.report.steps : [];
        if (!steps.length) {
          els.diskPreflightGrid.innerHTML = `<div class="empty-box">${escapeHtml(res?.message || 'Sin resultado de diagnóstico.')}</div>`;
          return;
        }
        const frag = document.createDocumentFragment();
        for (const step of steps) {
          const card = document.createElement('div');
          card.className = `preflight-step-card is-${step.status || 'warn'}`;
          const head = document.createElement('div');
          head.className = 'preflight-step-head';
          const title = document.createElement('strong');
          title.textContent = step.label || step.id;
          const badge = document.createElement('span');
          badge.className = `pill ${step.status === 'ok' ? 'pill-green' : step.status === 'error' ? 'pill-danger' : 'pill-amber'}`;
          badge.textContent = step.status === 'ok' ? 'OK' : step.status === 'error' ? 'Error' : 'Atención';
          head.append(title, badge);
          const detail = document.createElement('small');
          detail.className = 'meta-muted';
          detail.textContent = step.detail || '';
          card.append(head, detail);
          if (Array.isArray(step.shares) && step.shares.length) {
            const subList = document.createElement('div');
            subList.className = 'preflight-shares-list';
            for (const sh of step.shares) {
              const sLine = document.createElement('div');
              sLine.className = 'preflight-share-line';
              sLine.textContent = `${sh.reachable ? '●' : '○'} ${sh.letter} ${sh.label}: ${sh.detail}`;
              subList.appendChild(sLine);
            }
            card.appendChild(subList);
          }
          if (step.id === 'smb_ports' && step.status === 'error') {
            const ctaRow = document.createElement('div');
            ctaRow.className = 'preflight-cta-row';
            const pinCta = document.createElement('button');
            pinCta.type = 'button';
            pinCta.className = 'btn btn-small btn-cyan';
            pinCta.textContent = 'Conectar con PIN (Tailscale)';
            pinCta.addEventListener('click', () => {
              els.remoteOfficePinInput?.focus();
              els.remoteOfficePinInput?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            });
            ctaRow.appendChild(pinCta);
            card.appendChild(ctaRow);
          }
          frag.appendChild(card);
        }
        els.diskPreflightGrid.replaceChildren(frag);
      } catch (err) {
        els.diskPreflightGrid.innerHTML = `<div class="empty-box">${escapeHtml(err?.message || 'Error en diagnóstico')}</div>`;
      }
    }

    if (els.runDiskPreflightBtn) {
      els.runDiskPreflightBtn.addEventListener('click', async () => {
        els.runDiskPreflightBtn.disabled = true;
        try {
          await runAndRenderDiskPreflight();
        } finally {
          els.runDiskPreflightBtn.disabled = false;
        }
      });
    }

    if (els.repairDisksBtn) {
      els.repairDisksBtn.addEventListener('click', async () => {
        els.repairDisksBtn.disabled = true;
        els.repairDisksBtn.textContent = 'Reparando...';
        try {
          if (window.letopBridge?.mountAllCloudShares) {
            const res = await window.letopBridge.mountAllCloudShares();
            showToast(res?.message || 'Verificación de discos completada.', res?.ok ? 'success' : 'warn');
          }
          await refreshNetworkOverview();
          await runAndRenderDiskPreflight();
        } finally {
          els.repairDisksBtn.disabled = false;
          els.repairDisksBtn.textContent = 'Reparar y montar';
        }
      });
    }

    if (els.shareLocalFolderBtn && els.shareLocalFolderPanel) {
      els.shareLocalFolderBtn.addEventListener('click', () => {
        els.shareLocalFolderPanel.classList.toggle('hidden');
      });
    }
    if (els.cancelShareLocalFolderBtn && els.shareLocalFolderPanel) {
      els.cancelShareLocalFolderBtn.addEventListener('click', () => {
        els.shareLocalFolderPanel.classList.add('hidden');
      });
    }
    if (els.pickShareLocalFolderBtn) {
      els.pickShareLocalFolderBtn.addEventListener('click', async () => {
        const picked = await window.letopBridge?.pickFolder?.();
        if (picked?.ok && picked.folderPath && els.shareLocalFolderInput) {
          els.shareLocalFolderInput.value = picked.folderPath;
          if (els.shareLocalNameInput && !els.shareLocalNameInput.value.trim()) {
            const cleanPicked = picked.folderPath.trim().replace(/[\\/]+$/, '');
            if (/^[A-Za-z]:$/.test(cleanPicked)) {
              els.shareLocalNameInput.value = `Disco_${cleanPicked[0].toUpperCase()}`;
            } else {
              const parts = cleanPicked.split(/[\\/]/);
              els.shareLocalNameInput.value = parts[parts.length - 1] || 'Compartido';
            }
          }
        }
      });
    }
    if (els.shareLocalFolderPanel) {
      els.shareLocalFolderPanel.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (!window.letopBridge?.shareLocalFolder) return;
        const folderPath = els.shareLocalFolderInput?.value?.trim() || '';
        const shareName = els.shareLocalNameInput?.value?.trim() || '';
        const defaultLetter = els.shareLocalLetterSelect?.value || 'W:';
        if (els.submitShareLocalFolderBtn) {
          els.submitShareLocalFolderBtn.disabled = true;
          els.submitShareLocalFolderBtn.textContent = 'Compartiendo...';
        }
        try {
          const res = await window.letopBridge.shareLocalFolder({
            folderPath,
            shareName,
            defaultLetter,
          });
          if (!res?.canceled) {
            showToast(res?.message || 'Operación completada.', res?.ok ? 'success' : 'error');
          }
          if (res?.ok) {
            els.shareLocalFolderPanel.classList.add('hidden');
            await refreshNetworkOverview().catch(() => {});
          }
        } finally {
          if (els.submitShareLocalFolderBtn) {
            els.submitShareLocalFolderBtn.disabled = false;
            els.submitShareLocalFolderBtn.textContent = 'Compartir y publicar en Suite';
          }
        }
      });
    }

    if (els.copyCorpEmailBtn) {
      els.copyCorpEmailBtn.addEventListener('click', async () => {
        const email = els.remoteCorpEmailInput ? els.remoteCorpEmailInput.value.trim() : '';
        if (!email) {
          showToast('Escribe primero el correo Visual Corp de referencia.', 'info');
          return;
        }
        try {
          await navigator.clipboard.writeText(email);
          showToast(`Correo copiado: ${email}`, 'success');
        } catch {
          showToast('No se pudo copiar al portapapeles.', 'error');
        }
      });
    }

    let remoteOfficeBusy = false;
    async function runRemoteOfficeConnection(connect) {
      if (remoteOfficeBusy) return;
      remoteOfficeBusy = true;
      if (els.autoConnectTailscaleBtn) els.autoConnectTailscaleBtn.disabled = true;
      if (els.oneClickSetupPcBtn) els.oneClickSetupPcBtn.disabled = true;
      if (els.migrateTailnetBtn) els.migrateTailnetBtn.disabled = true;
      if (els.connectRemoteOfficeBtn) els.connectRemoteOfficeBtn.disabled = true;
      if (els.connectRemoteOfficePinBtn) els.connectRemoteOfficePinBtn.disabled = true;
      els.remoteOfficeStatusPill.className = 'pill pill-amber';
      els.remoteOfficeStatusPill.textContent = 'Conectando…';
      els.remoteOfficeFeedback.textContent = 'Verificando Tailscale, credenciales Vault y discos de red…';
      if (els.oneClickSetupSteps) {
        els.oneClickSetupSteps.classList.add('hidden');
        els.oneClickSetupSteps.replaceChildren();
      }
      try {
        const res = await connect();
        if (res?.state) renderState(res.state);
        const disksPending = res?.mountResult?.ok === false || res?.mountResult?.failed > 0;
        els.remoteOfficeStatusPill.className = `pill ${res?.ok && !disksPending ? 'pill-green' : 'pill-amber'}`;
        els.remoteOfficeStatusPill.textContent = !res?.ok ? 'Pendiente' : disksPending ? 'Discos pendientes' : 'Conectado';
        els.remoteOfficeFeedback.textContent = res?.message || 'No se recibió el estado de la conexión.';
        if (els.oneClickSetupSteps && Array.isArray(res?.steps) && res.steps.length) {
          const frag = document.createDocumentFragment();
          for (const st of res.steps) {
            const li = document.createElement('li');
            li.className = st.ok ? 'is-ok' : 'is-warn';
            li.textContent = `${st.ok ? '✓' : '⚠'} ${st.message}`;
            frag.appendChild(li);
          }
          els.oneClickSetupSteps.replaceChildren(frag);
          els.oneClickSetupSteps.classList.remove('hidden');
        }
        await refreshNetworkOverview().catch(() => {});
      } catch {
        els.remoteOfficeStatusPill.textContent = 'Pendiente';
        els.remoteOfficeFeedback.textContent = 'No se pudo completar la conexión. Inténtalo de nuevo.';
      } finally {
        remoteOfficeBusy = false;
        if (els.autoConnectTailscaleBtn) els.autoConnectTailscaleBtn.disabled = false;
        if (els.oneClickSetupPcBtn) els.oneClickSetupPcBtn.disabled = false;
        if (els.migrateTailnetBtn) els.migrateTailnetBtn.disabled = false;
        if (els.connectRemoteOfficeBtn) els.connectRemoteOfficeBtn.disabled = false;
        if (els.connectRemoteOfficePinBtn) els.connectRemoteOfficePinBtn.disabled = false;
      }
    }

    els.oneClickSetupPcBtn?.addEventListener('click', () => {
      if (remoteOfficeBusy || !window.letopBridge?.oneClickSetup) return;
      const includeRustDesk = Boolean(els.oneClickIncludeRustdeskCheckbox?.checked);
      void runRemoteOfficeConnection(() => window.letopBridge.oneClickSetup({ forceMigrate: false, includeRustDesk }));
    });

    els.migrateTailnetBtn?.addEventListener('click', () => {
      if (remoteOfficeBusy || !window.letopBridge?.oneClickSetup) return;
      void runRemoteOfficeConnection(() => window.letopBridge.oneClickSetup({ forceMigrate: true, includeRustDesk: false }));
    });

    els.autoConnectTailscaleBtn?.addEventListener('click', () => {
      if (remoteOfficeBusy || !window.letopBridge?.autoConnectTailscale) return;
      void runRemoteOfficeConnection(() => window.letopBridge.autoConnectTailscale());
    });

    els.remoteOfficePinInput?.addEventListener('input', () => els.remoteOfficePinInput.removeAttribute('aria-invalid'));
    els.remoteOfficePinForm?.addEventListener('submit', (event) => {
      event.preventDefault();
      if (remoteOfficeBusy || !window.letopBridge?.connectRemoteOfficeWithPin) return;
      const pin = els.remoteOfficePinInput.value.trim();
      els.remoteOfficePinInput.value = '';
      if (!/^\d{6}$/.test(pin)) {
        els.remoteOfficePinInput.setAttribute('aria-invalid', 'true');
        els.remoteOfficeFeedback.textContent = 'Escribe el PIN de 6 dígitos.';
        els.remoteOfficePinInput.focus();
        return;
      }
      void runRemoteOfficeConnection(() => window.letopBridge.connectRemoteOfficeWithPin(pin));
    });

    els.remoteOfficeForm?.addEventListener('submit', (event) => {
      event.preventDefault();
      if (remoteOfficeBusy || !window.letopBridge?.connectRemoteOffice) return;
      const corporateEmail = els.remoteCorpEmailInput.value.trim();
      const authKey = els.remoteAuthKeyInput.value.trim();
      els.remoteAuthKeyInput.value = '';
      void runRemoteOfficeConnection(async () => {
        if (corporateEmail && !authKey) await navigator.clipboard.writeText(corporateEmail).catch(() => {});
        return window.letopBridge.connectRemoteOffice({ corporateEmail, authKey });
      });
    });

    if (els.openShortcutFolderBtn) {
      els.openShortcutFolderBtn.addEventListener('click', async () => {
        if (!window.letopBridge?.openShortcutFolder) return;
        const res = await window.letopBridge.openShortcutFolder();
        if (!res?.ok) {
          showToast(res?.message || 'No se pudo abrir la carpeta de accesos.', 'error');
        }
      });
    }

    if (els.fleetMsgForm) {
      els.fleetMsgForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!window.letopBridge?.sendFleetMessage) return;
        const body = els.fleetMsgInput ? els.fleetMsgInput.value.trim() : '';
        if (!body) {
          showToast('Escribe un mensaje antes de enviar.', 'info');
          return;
        }
        if (els.sendFleetMsgBtn) els.sendFleetMsgBtn.disabled = true;
        try {
          const res = await window.letopBridge.sendFleetMessage({
            body,
            priority: els.fleetMsgPrioritySelect ? els.fleetMsgPrioritySelect.value : 'normal',
          });
          if (res?.ok && els.fleetMsgInput) els.fleetMsgInput.value = '';
          showToast(res?.message || 'Mensaje enviado.', res?.ok ? 'success' : 'error');
          await refreshNetworkOverview();
        } finally {
          if (els.sendFleetMsgBtn) els.sendFleetMsgBtn.disabled = false;
        }
      });
    }

    document.querySelectorAll('.portal-link-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const url = btn.getAttribute('data-portal-url');
        if (!url || !window.letopBridge?.openExternal) return;
        const res = await window.letopBridge.openExternal(url);
        if (res && res.ok === false) {
          showToast(res.message || 'No se pudo abrir el enlace.', 'error');
        }
      });
    });

    document.querySelectorAll('.preset-launch-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const preset = btn.getAttribute('data-preset');
        if (!preset || !window.letopBridge?.launchWorkspacePreset) return;
        btn.disabled = true;
        try {
          const res = await window.letopBridge.launchWorkspacePreset(preset);
          showToast(res?.message || 'Entorno iniciado.', res?.ok ? 'success' : 'error');
          await refreshNetworkOverview();
        } finally {
          btn.disabled = false;
        }
      });
    });

    if (els.quickItHelpBtn) {
      els.quickItHelpBtn.addEventListener('click', async () => {
        if (!window.letopBridge?.quickItHelp) return;
        els.quickItHelpBtn.disabled = true;
        els.quickItHelpBtn.textContent = 'Enviando...';
        try {
          const res = await window.letopBridge.quickItHelp('');
          if (res?.state) renderState(res.state);
          showToast(res?.message || 'Ticket TI enviado.', res?.ok ? 'success' : 'error');
        } finally {
          els.quickItHelpBtn.disabled = false;
          els.quickItHelpBtn.textContent = 'Pedir ayuda TI';
        }
      });
    }

    if (els.addHotFolderBtn) {
      els.addHotFolderBtn.addEventListener('click', async () => {
        if (!window.letopBridge?.pickFolder || !window.letopBridge?.saveHotFolders) return;
        const picked = await window.letopBridge.pickFolder();
        if (!picked?.ok || !picked.folderPath) return;
        const current = Array.isArray(latestNetworkOverview?.hotFolders) ? latestNetworkOverview.hotFolders : [];
        const parts = String(picked.folderPath).split(/[\\/]/).filter(Boolean);
        const nextList = [
          ...current,
          {
            label: parts[parts.length - 1] || 'Hot Folder',
            dirPath: picked.folderPath,
            enabled: true,
          },
        ];
        const res = await window.letopBridge.saveHotFolders(nextList);
        showToast(res?.message || 'Carpeta vigilada agregada.', res?.ok ? 'success' : 'error');
        await refreshNetworkOverview();
      });
    }

    if (els.pickRipDirBtn) {
      els.pickRipDirBtn.addEventListener('click', async () => {
        const picked = await window.letopBridge.pickFolder();
        if (picked?.ok && picked.folderPath && els.ripDirInput) els.ripDirInput.value = picked.folderPath;
      });
    }
    if (els.pickBackupSrcBtn) {
      els.pickBackupSrcBtn.addEventListener('click', async () => {
        const picked = await window.letopBridge.pickFolder();
        if (picked?.ok && picked.folderPath && els.backupSrcInput) els.backupSrcInput.value = picked.folderPath;
      });
    }
    if (els.pickBackupDstBtn) {
      els.pickBackupDstBtn.addEventListener('click', async () => {
        const picked = await window.letopBridge.pickFolder();
        if (picked?.ok && picked.folderPath && els.backupDstInput) els.backupDstInput.value = picked.folderPath;
      });
    }
    if (els.scanStaleRipsBtn) {
      els.scanStaleRipsBtn.addEventListener('click', async () => {
        const dirPath = els.ripDirInput ? els.ripDirInput.value.trim() : '';
        const maxAgeDays = els.ripMaxDaysInput ? Number(els.ripMaxDaysInput.value || 15) : 15;
        const res = await window.letopBridge.scanStaleRips({ dirPath, maxAgeDays });
        if (els.ripCleanStatusPill) {
          els.ripCleanStatusPill.className = res?.ok ? 'pill pill-amber' : 'pill pill-danger';
          els.ripCleanStatusPill.textContent = res?.ok ? `${res.count} archivos (${res.totalMb} MB)` : 'Error';
        }
        if (els.ripBackupResultOutput) {
          els.ripBackupResultOutput.textContent = res?.ok
            ? `${res.count} archivos RIP antiguos (${res.totalMb} MB):\n${(res.files || []).slice(0, 10).map((f) => `- ${f.name} (${f.ageDays}d)`).join('\n')}`
            : res?.message || 'Error analizando carpeta.';
          els.ripBackupResultOutput.classList.remove('hidden');
        }
      });
    }
    if (els.cleanStaleRipsBtn) {
      els.cleanStaleRipsBtn.addEventListener('click', async () => {
        const dirPath = els.ripDirInput ? els.ripDirInput.value.trim() : '';
        const maxAgeDays = els.ripMaxDaysInput ? Number(els.ripMaxDaysInput.value || 15) : 15;
        els.cleanStaleRipsBtn.disabled = true;
        try {
          const res = await window.letopBridge.cleanStaleRips({ dirPath, maxAgeDays });
          if (res?.state) renderState(res.state);
          if (els.ripBackupResultOutput) {
            els.ripBackupResultOutput.textContent = res?.message || '';
            els.ripBackupResultOutput.classList.toggle('hidden', !els.ripBackupResultOutput.textContent);
          }
          showToast(res?.message || 'Limpieza finalizada.', res?.ok ? 'success' : 'error');
        } finally {
          els.cleanStaleRipsBtn.disabled = false;
        }
      });
    }
    if (els.runDesignBackupBtn) {
      els.runDesignBackupBtn.addEventListener('click', async () => {
        const sourceDir = els.backupSrcInput ? els.backupSrcInput.value.trim() : '';
        const destDir = els.backupDstInput ? els.backupDstInput.value.trim() : '';
        els.runDesignBackupBtn.disabled = true;
        try {
          const res = await window.letopBridge.backupDesignFolder({ sourceDir, destDir });
          if (res?.state) renderState(res.state);
          if (els.ripBackupResultOutput) {
            els.ripBackupResultOutput.textContent = res?.message || '';
            els.ripBackupResultOutput.classList.toggle('hidden', !els.ripBackupResultOutput.textContent);
          }
          showToast(res?.message || 'Respaldo completado.', res?.ok ? 'success' : 'error');
        } finally {
          els.runDesignBackupBtn.disabled = false;
        }
      });
    }

    if (els.smbMountForm) {
      els.smbMountForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (els.saveSmbMountBtn) els.saveSmbMountBtn.disabled = true;
        try {
          const payload = {
            letter: els.smbLetterSelect ? els.smbLetterSelect.value : 'Z:',
            uncPath: els.smbUncInput ? els.smbUncInput.value.trim() : '',
            label: els.smbLabelInput ? els.smbLabelInput.value.trim() : '',
            username: els.smbUserInput ? els.smbUserInput.value.trim() : '',
            password: els.smbPassInput ? els.smbPassInput.value : '',
            autoMount: els.smbAutoMountCheckbox ? els.smbAutoMountCheckbox.checked : true,
            mountNow: true,
          };
          const res = await window.letopBridge.saveSmbMount(payload);
          if (res?.state) renderState(res.state);
          if (els.smbPassInput) els.smbPassInput.value = '';
          if (res?.ok) {
            if (els.smbUncInput) els.smbUncInput.value = '';
            if (els.smbLabelInput) els.smbLabelInput.value = '';
          }
          showToast(res?.message || 'Configuración SMB aplicada.', res?.ok ? 'success' : 'error');
          await refreshNetworkOverview();
        } finally {
          if (els.saveSmbMountBtn) els.saveSmbMountBtn.disabled = false;
        }
      });
    }
  }

  let networkOverviewBusy = false;
  let latestNetworkOverview = null;

  function renderNetworkOverview(overview) {
    if (!overview || !overview.ok) return;
    latestNetworkOverview = overview;
    const {
      network,
      tailscale,
      metrics,
      systemDrive,
      mounts = [],
      cloudShares = [],
      fleetMessages = [],
      discoveredPeers = [],
      freeDriveLetters = [],
      hotFolders = [],
      remotePackagePolling = false,
      winget,
      packages = [],
    } = overview;

    if (els.netTailscalePill) {
      if (tailscale?.online) {
        els.netTailscalePill.className = 'pill pill-green';
        els.netTailscalePill.textContent = 'Tailscale conectado';
      } else if (tailscale?.installed) {
        els.netTailscalePill.className = 'pill pill-amber';
        els.netTailscalePill.textContent = 'Tailscale desconectado';
      } else {
        els.netTailscalePill.className = 'pill pill-neutral';
        els.netTailscalePill.textContent = 'Tailscale no detectado';
      }
    }

    if (els.netTailscaleIp) {
      els.netTailscaleIp.textContent = tailscale?.ip || network?.tailscaleIp || 'Sin IP Tailscale';
    }
    if (els.netTailscaleMeta) {
      els.netTailscaleMeta.textContent = tailscale?.tailnetName
        ? `${tailscale.tailnetName} · ${tailscale.peerCount || 0} equipos`
        : tailscale?.backendState || 'Red local sin túnel';
    }
    if (els.netLanIp) {
      const firstLan = Array.isArray(network?.lanIps) && network.lanIps[0] ? network.lanIps[0].address : 'Sin red LAN';
      els.netLanIp.textContent = firstLan;
    }
    if (els.netHostnameLabel) {
      els.netHostnameLabel.textContent = network?.hostname || '--';
    }
    if (els.netCpuValue) {
      els.netCpuValue.textContent = `${metrics?.cpuPercent ?? '--'}%`;
    }
    if (els.netCpuMeta) {
      els.netCpuMeta.textContent = `${metrics?.cpuCores ?? '--'} núcleos · ${metrics?.arch || ''}`;
    }
    if (els.netRamValue) {
      els.netRamValue.textContent = `${metrics?.ramPercent ?? '--'}%`;
    }
    if (els.netRamMeta) {
      els.netRamMeta.textContent = `${metrics?.ramUsedMb ?? '--'} / ${metrics?.ramTotalMb ?? '--'} MB · Uptime ${formatUptimeShort(metrics?.uptimeSeconds)}`;
    }
    if (els.netDiskValue) {
      els.netDiskValue.textContent = systemDrive ? `${systemDrive.freeGb} GB libres` : '-- GB libres';
    }
    if (els.netDiskMeta) {
      els.netDiskMeta.textContent = systemDrive
        ? `${systemDrive.freePercent}% libre de ${systemDrive.totalGb} GB${systemDrive.freePercent < 15 ? ' · Espacio bajo' : ''}`
        : 'Solo Windows';
    }

    if (els.hotFoldersList) {
      if (!hotFolders.length) {
        els.hotFoldersList.innerHTML = '<div class="empty-box">No hay Hot Folders configuradas en esta PC.</div>';
      } else {
        els.hotFoldersList.innerHTML = '';
        for (const hf of hotFolders) {
          const row = document.createElement('div');
          row.className = 'smb-mount-row';

          const info = document.createElement('div');
          info.className = 'smb-mount-info';
          const title = document.createElement('strong');
          title.textContent = hf.label || 'Hot Folder';
          const pathLine = document.createElement('small');
          pathLine.textContent = hf.dirPath;
          info.appendChild(title);
          info.appendChild(pathLine);

          const actions = document.createElement('div');
          actions.className = 'smb-mount-actions';
          const statusPill = document.createElement('span');
          statusPill.className = `pill ${hf.enabled ? 'pill-success' : 'pill-neutral'}`;
          statusPill.textContent = hf.enabled ? 'Vigilando' : 'Pausada';
          actions.appendChild(statusPill);

          const removeBtn = document.createElement('button');
          removeBtn.type = 'button';
          removeBtn.className = 'btn btn-small btn-danger';
          removeBtn.textContent = 'Quitar';
          removeBtn.addEventListener('click', async () => {
            const nextList = hotFolders.filter((item) => item.id !== hf.id);
            const res = await window.letopBridge.saveHotFolders(nextList);
            showToast(res?.message || 'Hot Folder quitada.', res?.ok ? 'info' : 'error');
            await refreshNetworkOverview();
          });
          actions.appendChild(removeBtn);

          row.appendChild(info);
          row.appendChild(actions);
          els.hotFoldersList.appendChild(row);
        }
      }
    }

    if (els.freeLettersPill) {
      const freeCount = Array.isArray(freeDriveLetters) ? freeDriveLetters.length : 0;
      els.freeLettersPill.className = `pill ${freeCount > 3 ? 'pill-green' : freeCount > 0 ? 'pill-amber' : 'pill-danger'}`;
      els.freeLettersPill.textContent = `${freeCount}/22 letras libres`;
    }

    if (els.smbLettersHint) {
      const freeCount = Array.isArray(freeDriveLetters) ? freeDriveLetters.length : 0;
      els.smbLettersHint.textContent =
        freeCount === 0
          ? 'Todas las letras E:–Z: están ocupadas: los discos nuevos se conectarán automáticamente sin letra en VisualCorp-Discos.'
          : freeCount <= 3
            ? `Quedan pocas letras (${freeCount} libres). Puedes usar "Sin letra (Acceso directo)" para discos ilimitados.`
            : 'Verifica duplicados antes de montar; si una letra está ocupada reasigna otra libre o usa "Sin letra".';
    }

    if (els.smbLetterSelect && Array.isArray(freeDriveLetters)) {
      const freeSet = new Set(freeDriveLetters);
      const currentVal = els.smbLetterSelect.value;
      for (const opt of els.smbLetterSelect.options) {
        if (opt.value === 'UNC') {
          opt.textContent = 'Sin letra (Acceso directo · Ilimitado)';
          opt.disabled = false;
        } else {
          const isFree = freeSet.has(opt.value);
          opt.textContent = isFree ? opt.value : `${opt.value} (Ocupada · auto-reasigna)`;
        }
      }
      if (!currentVal || (currentVal !== 'UNC' && !freeSet.has(currentVal))) {
        els.smbLetterSelect.value = freeDriveLetters[0] || 'UNC';
      }
    }

    if (els.smbQuickPeersRow) {
      els.smbQuickPeersRow.innerHTML = '';
      const hasLan = Array.isArray(network?.lanIps) && network.lanIps.length > 0;
      const preferTailscale = !hasLan && Boolean(tailscale?.online);

      for (const share of cloudShares.filter((s) => !s.mounted)) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'btn btn-small btn-cyan smb-quick-chip';
        chip.textContent = `+ Montar ${share.resolvedLetter || share.default_letter} · ${share.name || share.share_name}`;
        chip.addEventListener('click', async () => {
          chip.disabled = true;
          try {
            const res = await window.letopBridge.mountCloudShare({ share, preferTailscale });
            showToast(res?.message || 'Operación completada.', res?.ok ? 'success' : 'error');
            await refreshNetworkOverview();
          } finally {
            chip.disabled = false;
          }
        });
        els.smbQuickPeersRow.appendChild(chip);
      }

      const selfHost = String(network?.hostname || '').trim().toLowerCase();
      for (const peer of discoveredPeers) {
        const peerHost = String(peer.hostname || '').trim();
        if (peerHost && peerHost.toLowerCase() === selfHost) continue;
        const lanIp = Array.isArray(peer.lan_ips) && peer.lan_ips[0] ? String(peer.lan_ips[0]) : '';
        const hostTarget = preferTailscale ? (peer.tailscale_ip || lanIp || peerHost) : (lanIp || peer.tailscale_ip || peerHost);
        if (!hostTarget) continue;
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'btn btn-small smb-quick-chip';
        const peerLabel = peer.device_name || peerHost || hostTarget;
        chip.textContent = `${peer.online ? '● ' : ''}${peerLabel} (\\\\${hostTarget}\\...)`;
        chip.addEventListener('click', () => {
          if (els.smbUncInput) {
            els.smbUncInput.value = `\\\\${hostTarget}\\`;
            els.smbUncInput.focus();
          }
          if (els.smbLabelInput && !els.smbLabelInput.value.trim()) {
            els.smbLabelInput.value = peerLabel;
          }
          showToast(`Ruta prellenada para ${peerLabel}. Escribe el nombre de la carpeta compartida.`, 'info');
        });
        els.smbQuickPeersRow.appendChild(chip);
      }

      if (!els.smbQuickPeersRow.childElementCount) {
        const emptyHint = document.createElement('span');
        emptyHint.className = 'meta-muted';
        emptyHint.textContent = 'Todos los discos nube ya están montados. Usa el formulario inferior para agregar más carpetas.';
        els.smbQuickPeersRow.appendChild(emptyHint);
      }
    }

    if (els.smbCountPill) {
      const mountedCount = mounts.filter((m) => m.mounted).length;
      els.smbCountPill.className = mountedCount > 0 ? 'pill pill-green' : 'pill pill-neutral';
      els.smbCountPill.textContent = `${mountedCount}/${mounts.length} montadas`;
    }

    if (els.cloudSharesCountPill) {
      const mountedCloud = cloudShares.filter((s) => s.mounted).length;
      els.cloudSharesCountPill.className = cloudShares.length > 0 ? 'pill pill-success' : 'pill pill-neutral';
      els.cloudSharesCountPill.textContent = cloudShares.length
        ? `${mountedCloud}/${cloudShares.length} en nube`
        : '0 en nube';
    }

    if (els.cloudSharesList) {
      if (!cloudShares.length) {
        els.cloudSharesList.innerHTML =
          '<div class="empty-box">No hay recursos compartidos sincronizados desde Supabase para esta sucursal.</div>';
      } else {
        els.cloudSharesList.innerHTML = '';
        const hasLan = Array.isArray(network?.lanIps) && network.lanIps.length > 0;
        const preferTailscale = !hasLan && Boolean(tailscale?.online);
        for (const share of cloudShares) {
          const row = document.createElement('div');
          row.className = 'smb-mount-row';

          const info = document.createElement('div');
          info.className = 'smb-mount-info';
          const title = document.createElement('strong');
          const letter = share.activeLetter || share.resolvedLetter || share.default_letter || 'Z:';
          title.textContent = `${letter} · ${share.name || 'Recurso compartido'}`;
          const pathLine = document.createElement('small');
          const parts = [];
          if (share.lanUnc) parts.push(`LAN: ${share.lanUnc}`);
          if (share.tailscaleUnc) parts.push(`Tailscale: ${share.tailscaleUnc}`);
          if (share.gateway_enabled && share.gateway_host) {
            parts.push(`Anti-SMB activo (${share.gateway_host}:${share.gateway_port || 17946})`);
          }
          parts.push(share.access_mode === 'rw' ? 'Lectura/Escritura (RW)' : 'Solo lectura (RO)');
          pathLine.textContent = parts.join(' · ');
          info.appendChild(title);
          info.appendChild(pathLine);

          const actions = document.createElement('div');
          actions.className = 'smb-mount-actions';

          const modePill = document.createElement('span');
          modePill.className = share.access_mode === 'rw' ? 'pill pill-amber' : 'pill pill-neutral';
          modePill.textContent = share.access_mode === 'rw' ? 'RW' : 'RO';
          actions.appendChild(modePill);

          const statusPill = document.createElement('span');
          statusPill.className = `pill ${share.mounted ? 'pill-success' : 'pill-neutral'}`;
          statusPill.textContent = share.mounted ? (share.activeStatus || 'Montada') : 'Sin montar';
          actions.appendChild(statusPill);

          const mountBtn = document.createElement('button');
          mountBtn.type = 'button';
          mountBtn.className = 'btn btn-small btn-cyan';
          mountBtn.textContent = share.mounted ? 'Remontar (Auto)' : 'Montar (Auto LAN/Tailscale)';
          mountBtn.addEventListener('click', async () => {
            mountBtn.disabled = true;
            try {
              const res = await window.letopBridge.mountCloudShare({
                share,
                preferTailscale,
              });
              showToast(res?.message || 'Operación completada.', res?.ok ? 'success' : 'error');
              await refreshNetworkOverview();
            } finally {
              mountBtn.disabled = false;
            }
          });
          actions.appendChild(mountBtn);

          if (share.mounted) {
            if (Array.isArray(item.preflightWarnings) && item.preflightWarnings.length > 0) {
        const fixTiffBtn = document.createElement('button');
        fixTiffBtn.type = 'button';
        fixTiffBtn.className = 'btn btn-cyan btn-sm';
        fixTiffBtn.textContent = '⚡ Estudio TIFF';
        fixTiffBtn.title = 'Corregir CMYK / DPI / Tamaño en Estudio TIFF';
        fixTiffBtn.addEventListener('click', () => { void handoffArtItemToTool(item, 'tiff-studio'); });
        btnGroup.appendChild(fixTiffBtn);
      }

      const copyWaBtn = document.createElement('button');
      copyWaBtn.type = 'button';
      copyWaBtn.className = 'btn btn-ghost btn-sm';
      copyWaBtn.textContent = '📋 WhatsApp';
      copyWaBtn.title = 'Copiar ficha lista para WhatsApp';
      copyWaBtn.addEventListener('click', () => {
        const txt = window.vcArtQueuePro?.formatArtWhatsappCard
          ? window.vcArtQueuePro.formatArtWhatsappCard(item)
          : `${item.jobTitle || item.fileName}`;
        void copyArtSummaryText(txt, 'Ficha copiada para WhatsApp.');
      });
      btnGroup.appendChild(copyWaBtn);

      const openBtn = document.createElement('button');
            openBtn.type = 'button';
            openBtn.className = 'btn btn-small';
            openBtn.textContent = 'Abrir';
            openBtn.addEventListener('click', async () => {
              const res = await window.letopBridge.openDriveFolder(letter);
              if (!res?.ok) showToast(res?.message || 'No se pudo abrir la unidad.', 'error');
            });
            actions.appendChild(openBtn);

            const unmountBtn = document.createElement('button');
            unmountBtn.type = 'button';
            unmountBtn.className = 'btn btn-small';
            unmountBtn.textContent = 'Desmontar';
            unmountBtn.addEventListener('click', async () => {
              unmountBtn.disabled = true;
              try {
                const res = await window.letopBridge.unmountSmbDrive(letter);
                showToast(res?.message || 'Unidad desmontada.', res?.ok ? 'info' : 'error');
                await refreshNetworkOverview();
              } finally {
                unmountBtn.disabled = false;
              }
            });
            actions.appendChild(unmountBtn);
          }

          let editForm = null;
          if (share.id && window.letopBridge?.updateCloudShare) {
            editForm = document.createElement('form');
            editForm.className = 'cloud-share-edit-form hidden';

            const nameEditInput = document.createElement('input');
            nameEditInput.type = 'text';
            nameEditInput.className = 'input input-compact';
            nameEditInput.maxLength = 64;
            nameEditInput.placeholder = 'Nuevo nombre del disco';
            nameEditInput.value = share.name || '';

            const letterEditSelect = document.createElement('select');
            letterEditSelect.className = 'input select-input input-compact';
            for (const ch of 'ZYXWVUTSRQPONMLKJIHGFED'.split('')) {
              const val = `${ch}:`;
              const opt = document.createElement('option');
              opt.value = val;
              opt.textContent = val;
              if (val === String(share.default_letter || 'W:').toUpperCase()) opt.selected = true;
              letterEditSelect.appendChild(opt);
            }

            const saveEditBtn = document.createElement('button');
            saveEditBtn.type = 'submit';
            saveEditBtn.className = 'btn btn-small btn-cyan';
            saveEditBtn.textContent = 'Guardar';

            const cancelEditBtn = document.createElement('button');
            cancelEditBtn.type = 'button';
            cancelEditBtn.className = 'btn btn-small btn-ghost';
            cancelEditBtn.textContent = 'Cancelar';
            cancelEditBtn.addEventListener('click', () => editForm.classList.add('hidden'));

            editForm.append(nameEditInput, letterEditSelect, saveEditBtn, cancelEditBtn);
            editForm.addEventListener('submit', async (ev) => {
              ev.preventDefault();
              saveEditBtn.disabled = true;
              try {
                const res = await window.letopBridge.updateCloudShare({
                  shareId: share.id,
                  name: nameEditInput.value.trim(),
                  defaultLetter: letterEditSelect.value,
                });
                showToast(res?.message || (res?.ok ? 'Disco actualizado.' : 'No se pudo renombrar.'), res?.ok ? 'success' : 'error');
                if (res?.ok) {
                  editForm.classList.add('hidden');
                  await refreshNetworkOverview();
                }
              } finally {
                saveEditBtn.disabled = false;
              }
            });

            const editToggleBtn = document.createElement('button');
            editToggleBtn.type = 'button';
            editToggleBtn.className = 'btn btn-small btn-ghost';
            editToggleBtn.textContent = 'Renombrar / Letra';
            editToggleBtn.addEventListener('click', () => {
              editForm.classList.toggle('hidden');
              if (!editForm.classList.contains('hidden')) nameEditInput.focus();
            });
            actions.appendChild(editToggleBtn);
          }

          const copyPath = share.mounted ? `${letter}\\` : (share.tailscaleUnc || share.lanUnc || '');
          if (copyPath && window.letopBridge?.copyText) {
            const copyBtn = document.createElement('button');
            copyBtn.type = 'button';
            copyBtn.className = 'btn btn-small btn-ghost';
            copyBtn.textContent = 'Copiar ruta';
            copyBtn.addEventListener('click', async () => {
              await window.letopBridge.copyText(copyPath);
              showToast(`Ruta copiada: ${copyPath}`, 'success');
            });
            actions.appendChild(copyBtn);
          }

          row.appendChild(info);
          row.appendChild(actions);
          if (editForm) row.appendChild(editForm);
          els.cloudSharesList.appendChild(row);
        }
      }
    }

    if (els.remotePkgQueuePill) {
      els.remotePkgQueuePill.className = remotePackagePolling ? 'pill pill-success' : 'pill pill-neutral';
      els.remotePkgQueuePill.textContent = remotePackagePolling ? 'Cola remota: Activa' : 'Cola remota: Sin vincular';
    }

    if (els.smbMountsList) {
      if (!mounts.length) {
        els.smbMountsList.innerHTML = '<div class="empty-box">No hay discos SMB configurados todavía.</div>';
      } else {
        els.smbMountsList.innerHTML = '';
        for (const mount of mounts) {
          const row = document.createElement('div');
          row.className = 'smb-mount-row';

          const info = document.createElement('div');
          info.className = 'smb-mount-info';
          const title = document.createElement('strong');
          const displayLetter = mount.activeLetter || mount.letter;
          const badgePrefix = displayLetter === 'UNC' ? 'Sin letra' : displayLetter;
          title.textContent = `${badgePrefix} · ${mount.label || 'Unidad compartida'}`;
          const pathLine = document.createElement('small');
          pathLine.textContent = `${mount.uncPath}${mount.username ? ` · usuario ${mount.username}` : ''}${mount.autoMount ? ' · Auto-montar' : ''}`;
          info.appendChild(title);
          info.appendChild(pathLine);

          const actions = document.createElement('div');
          actions.className = 'smb-mount-actions';

          const statusPill = document.createElement('span');
          statusPill.className = `pill ${mount.mounted ? 'pill-green' : 'pill-neutral'}`;
          statusPill.textContent = mount.mounted ? (mount.activeStatus || 'Montada') : 'Desconectada';
          actions.appendChild(statusPill);

          const mountTarget = mount.letter === 'UNC' ? mount.uncPath : mount.letter;
          const openTarget = mount.letter === 'UNC' ? mount.uncPath : (mount.activeLetter || mount.letter);

          const mountBtn = document.createElement('button');
          mountBtn.type = 'button';
          mountBtn.className = 'btn btn-small btn-cyan';
          mountBtn.textContent = mount.mounted ? 'Verificar / Remontar' : 'Montar';
          mountBtn.addEventListener('click', async () => {
            mountBtn.disabled = true;
            try {
              const res = await window.letopBridge.mountSmbDrive(mountTarget);
              showToast(res?.message || 'Operación completada.', res?.ok ? 'success' : 'error');
              await refreshNetworkOverview();
            } finally {
              mountBtn.disabled = false;
            }
          });
          actions.appendChild(mountBtn);

          if (mount.mounted) {
            if (Array.isArray(item.preflightWarnings) && item.preflightWarnings.length > 0) {
        const fixTiffBtn = document.createElement('button');
        fixTiffBtn.type = 'button';
        fixTiffBtn.className = 'btn btn-cyan btn-sm';
        fixTiffBtn.textContent = '⚡ Estudio TIFF';
        fixTiffBtn.title = 'Corregir CMYK / DPI / Tamaño en Estudio TIFF';
        fixTiffBtn.addEventListener('click', () => { void handoffArtItemToTool(item, 'tiff-studio'); });
        btnGroup.appendChild(fixTiffBtn);
      }

      const copyWaBtn = document.createElement('button');
      copyWaBtn.type = 'button';
      copyWaBtn.className = 'btn btn-ghost btn-sm';
      copyWaBtn.textContent = '📋 WhatsApp';
      copyWaBtn.title = 'Copiar ficha lista para WhatsApp';
      copyWaBtn.addEventListener('click', () => {
        const txt = window.vcArtQueuePro?.formatArtWhatsappCard
          ? window.vcArtQueuePro.formatArtWhatsappCard(item)
          : `${item.jobTitle || item.fileName}`;
        void copyArtSummaryText(txt, 'Ficha copiada para WhatsApp.');
      });
      btnGroup.appendChild(copyWaBtn);

      const openBtn = document.createElement('button');
            openBtn.type = 'button';
            openBtn.className = 'btn btn-small';
            openBtn.textContent = 'Abrir';
            openBtn.addEventListener('click', async () => {
              const res = await window.letopBridge.openDriveFolder(openTarget);
              if (!res?.ok) showToast(res?.message || 'No se pudo abrir la unidad.', 'error');
            });
            actions.appendChild(openBtn);

            if (openTarget !== 'UNC') {
              const unmountBtn = document.createElement('button');
              unmountBtn.type = 'button';
              unmountBtn.className = 'btn btn-small';
              unmountBtn.textContent = 'Desmontar';
              unmountBtn.addEventListener('click', async () => {
                unmountBtn.disabled = true;
                try {
                  const res = await window.letopBridge.unmountSmbDrive(openTarget);
                  showToast(res?.message || 'Unidad desmontada.', res?.ok ? 'info' : 'error');
                  await refreshNetworkOverview();
                } finally {
                  unmountBtn.disabled = false;
                }
              });
              actions.appendChild(unmountBtn);
            }
          }

          const deleteBtn = document.createElement('button');
          deleteBtn.type = 'button';
          deleteBtn.className = 'btn btn-small btn-danger';
          deleteBtn.textContent = 'Quitar';
          deleteBtn.addEventListener('click', async () => {
            deleteBtn.disabled = true;
            try {
              const res = await window.letopBridge.deleteSmbMount(mountTarget);
              if (res?.state) renderState(res.state);
              showToast(res?.message || 'Disco quitado.', res?.ok ? 'info' : 'error');
              await refreshNetworkOverview();
            } finally {
              deleteBtn.disabled = false;
            }
          });
          actions.appendChild(deleteBtn);

          row.appendChild(info);
          row.appendChild(actions);
          els.smbMountsList.appendChild(row);
        }
      }
    }

    if (els.wingetStatusPill) {
      els.wingetStatusPill.className = winget?.available ? 'pill pill-green' : 'pill pill-amber';
      els.wingetStatusPill.textContent = winget?.available ? `WinGet ${winget.version || 'listo'}` : 'WinGet no disponible';
    }

    if (els.fleetMessagesCountPill) {
      els.fleetMessagesCountPill.className = fleetMessages.length ? 'pill pill-success' : 'pill pill-neutral';
      els.fleetMessagesCountPill.textContent = `${fleetMessages.length} mensajes`;
    }

    if (els.fleetMessagesList) {
      if (!fleetMessages.length) {
        els.fleetMessagesList.innerHTML = '<div class="empty-box">No hay mensajes recientes en esta sucursal.</div>';
      } else {
        els.fleetMessagesList.innerHTML = '';
        for (const msg of fleetMessages) {
          const item = document.createElement('div');
          item.className = `fleet-msg-row${msg.priority === 'urgent' ? ' fleet-msg-urgent' : ''}`;

          const head = document.createElement('div');
          head.className = 'fleet-msg-head';

          const left = document.createElement('div');
          left.className = 'fleet-msg-badges';
          const senderEl = document.createElement('strong');
          senderEl.textContent = msg.sender_name || 'Visual Corp';
          const typePill = document.createElement('span');
          typePill.className = `pill ${msg.sender_type === 'staff' ? 'pill-success' : 'pill-neutral'}`;
          typePill.textContent = msg.sender_type === 'staff' ? 'Web' : 'Bridge PC';
          left.appendChild(senderEl);
          left.appendChild(typePill);

          if (msg.priority === 'urgent') {
            const urgentPill = document.createElement('span');
            urgentPill.className = 'pill pill-danger';
            urgentPill.textContent = 'URGENTE';
            left.appendChild(urgentPill);
          }

          const timeEl = document.createElement('small');
          try {
            timeEl.textContent = msg.created_at
              ? new Date(msg.created_at).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' })
              : '';
          } catch {
            timeEl.textContent = '';
          }

          head.appendChild(left);
          head.appendChild(timeEl);

          const bodyEl = document.createElement('p');
          bodyEl.className = 'fleet-msg-body';
          bodyEl.textContent = msg.body || '';

          item.appendChild(head);
          item.appendChild(bodyEl);
          els.fleetMessagesList.appendChild(item);
        }
      }
    }

    if (els.approvedPackagesGrid) {
      if (!packages.length) {
        els.approvedPackagesGrid.innerHTML = '<div class="empty-box">No hay paquetes configurados.</div>';
      } else {
        els.approvedPackagesGrid.innerHTML = '';
        for (const pkg of packages) {
          const card = document.createElement('div');
          card.className = 'pkg-card';

          const head = document.createElement('div');
          head.className = 'pkg-card-head';
          const title = document.createElement('strong');
          title.textContent = pkg.name;
          const cat = document.createElement('span');
          cat.className = 'pill pill-neutral';
          cat.textContent = pkg.category;
          head.appendChild(title);
          head.appendChild(cat);

          const desc = document.createElement('p');
          desc.className = 'pkg-card-desc';
          desc.textContent = pkg.description;

          const foot = document.createElement('div');
          foot.className = 'pkg-card-foot';
          const codeEl = document.createElement('code');
          codeEl.textContent = pkg.wingetId;
          const installBtn = document.createElement('button');
          installBtn.type = 'button';
          installBtn.className = 'btn btn-small btn-blue';
          installBtn.textContent = 'Instalar';
          installBtn.disabled = !winget?.available;
          installBtn.addEventListener('click', async () => {
            installBtn.disabled = true;
            installBtn.textContent = 'Instalando...';
            try {
              const res = await window.letopBridge.installApprovedPackage(pkg.id);
              if (res?.state) renderState(res.state);
              if (els.pkgInstallOutput) {
                els.pkgInstallOutput.textContent = res?.outputTail || res?.message || '';
                els.pkgInstallOutput.classList.toggle('hidden', !els.pkgInstallOutput.textContent);
              }
              showToast(res?.message || 'Instalación finalizada.', res?.ok ? 'success' : 'error');
              await refreshNetworkOverview();
            } finally {
              installBtn.disabled = !winget?.available;
              installBtn.textContent = 'Instalar';
            }
          });
          foot.appendChild(codeEl);
          foot.appendChild(installBtn);

          card.appendChild(head);
          card.appendChild(desc);
          card.appendChild(foot);
          els.approvedPackagesGrid.appendChild(card);
        }
      }
    }
  }

  async function refreshAntiSmbGatewayCard() {
    if (!window.letopBridge?.getGatewayStatus || !els.gatewayStatusText) return;
    try {
      const res = await window.letopBridge.getGatewayStatus();
      if (!res?.ok) return;
      const localGw = res.localGateway || {};
      const remote = res.remoteTarget || null;
      const rc = res.rclone || {};
      const mountedCount = Array.isArray(rc.mounts) ? rc.mounts.length : 0;

      if (els.toggleGatewayBtn) {
        els.toggleGatewayBtn.textContent = localGw.enabled
          ? 'Desactivar Gateway en esta PC'
          : 'Activar Gateway en esta PC';
        els.toggleGatewayBtn.classList.toggle('btn-danger', Boolean(localGw.enabled));
        els.toggleGatewayBtn.classList.toggle('btn-blue', !localGw.enabled);
      }

      if (els.rcloneStatusPill) {
        if (mountedCount > 0) {
          els.rcloneStatusPill.className = 'pill pill-success';
          els.rcloneStatusPill.textContent = `Virtual ${rc.mounts.map((m) => m.driveLetter).join(', ')} activo`;
        } else if (remote) {
          els.rcloneStatusPill.className = 'pill pill-cyan';
          els.rcloneStatusPill.textContent = `Gateway listo (${remote.host}:${remote.port})`;
        } else {
          els.rcloneStatusPill.className = 'pill pill-neutral';
          els.rcloneStatusPill.textContent = 'Sin Gateway remoto';
        }
      }

      const parts = [];
      parts.push(
        localGw.running
          ? `Esta PC sirve archivos por puerto ${localGw.port}`
          : (localGw.hasBaseDir ? 'Esta PC puede activar el Gateway para compartir sin SMB' : 'Gateway remoto del taller')
      );
      parts.push(
        remote
          ? `Servidor activo: ${remote.host}:${remote.port} (${remote.shareName})`
          : 'Aún no hay un servidor Gateway publicado en Supabase'
      );
      parts.push(
        `Rclone: ${rc.rcloneInstalled ? 'OK' : 'se instala al montar'} · WinFsp: ${rc.winfspInstalled ? 'OK' : 'se instala al montar'}`
      );
      els.gatewayStatusText.textContent = parts.join(' · ');
    } catch {
      // Ignore silent status fetch error
    }
  }

  async function refreshNetworkOverview() {
    if (networkOverviewBusy || !window.letopBridge?.getNetworkOverview) return;
    networkOverviewBusy = true;
    try {
      const overview = await window.letopBridge.getNetworkOverview();
      renderNetworkOverview(overview);
      void refreshAntiSmbGatewayCard();
    } catch {
      // Ignore silent background refresh errors
    } finally {
      networkOverviewBusy = false;
    }
  }

  let pendingRafState = null;
  let rafStateScheduled = false;
  function scheduleRenderState(state) {
    pendingRafState = state;
    if (rafStateScheduled) return;
    rafStateScheduled = true;
    requestAnimationFrame(() => {
      rafStateScheduled = false;
      const next = pendingRafState;
      pendingRafState = null;
      if (next) renderState(next);
    });
  }

  async function init() {
    bindEvents();
    syncSequenceTargetInput();
    if (typeof loadConsumablesStock === 'function') {
      void loadConsumablesStock({ forceRender: false });
    }

    window.letopBridge.onStateChange((state) => scheduleRenderState(state));
    window.addEventListener('blur', () => document.body.classList.add('vc-window-inactive'));
    window.addEventListener('focus', () => document.body.classList.remove('vc-window-inactive'));
    window.letopBridge.onUpdateStatus((status) => renderUpdateStatus(status));
    window.letopBridge.onLog((entry) => {
      if (!appState || !entry) return;
      appState.logs = [entry, ...(appState.logs || [])].slice(0, 80);
      if (activeView !== 'maintenance') return;
      els.logsCountPill.textContent = `${appState.logs.length} ${appState.logs.length === 1 ? 'evento' : 'eventos'}`;
      if (appState.logs.length === 1 || els.logsContainer.querySelector('.empty-box')) {
        renderLogs(appState.logs);
        return;
      }
      els.logsContainer.prepend(createLogRowElement(entry));
      while (els.logsContainer.children.length > 80) {
        els.logsContainer.removeChild(els.logsContainer.lastElementChild);
      }
      renderMemo.logs = `${appState.logs.length}|${appState.logs[0]?.timestamp || ''}|${appState.logs[0]?.message || ''}`;
    });
    window.letopBridge.onTtsAnnounce((payload) => {
      if (payload?.text) speakText(payload.text);
    });
    if (typeof window.letopBridge.onFleetMessage === 'function') {
      window.letopBridge.onFleetMessage((msg) => {
        if (!msg?.body) return;
        showToast(
          `${msg.priority === 'urgent' ? 'URGENTE · ' : ''}${msg.sender_name || 'Taller'}: ${String(msg.body).slice(0, 90)}`,
          msg.priority === 'urgent' ? 'error' : 'info',
        );
        if (activeView === 'network') {
          void refreshNetworkOverview();
        }
      });
    }
    if (typeof window.letopBridge.onHotFolderEvent === 'function') {
      window.letopBridge.onHotFolderEvent((evt) => {
        if (!evt?.fileName) return;
        showToast(`Hot Folder "${evt.folderLabel}": llegó ${evt.fileName}`, 'info');
      });
    }
    if (typeof window.letopBridge.onArtQueueUpdate === 'function') {
      window.letopBridge.onArtQueueUpdate((snap) => {
        if (!snap || snap.ok === false) return;
        latestArtQueueSnap = snap;
        updateArtQueueBadge(snap);
        if (activeView === 'art-queue') {
          renderArtQueueView(snap);
        }
      });
    }
    if (typeof window.letopBridge.onArtNotifications === 'function') {
      window.letopBridge.onArtNotifications((list) => {
        if (!Array.isArray(list) || !list.length) return;
        const first = list[0];
        if (first?.title) {
          showToast(`${first.title} — ${first.message || ''}`, first.notification_type === 'art_urgent' ? 'warn' : 'info');
        }
      });
    }
    if (typeof window.letopBridge.onArtExplorerProgress === 'function') {
      window.letopBridge.onArtExplorerProgress((progress) => {
        updateArtExplorerProgress(progress);
      });
    }
    if (typeof window.letopBridge.onPcTransferProgress === 'function') {
      window.letopBridge.onPcTransferProgress((progress) => {
        updateRemotePcTransferBar(progress);
      });
    }
    if (typeof window.letopBridge.onFleetPresenceUpdate === 'function') {
      let lastArtPresenceRefreshAt = 0;
      window.letopBridge.onFleetPresenceUpdate(() => {
        if (activeView === 'fleet-tower') {
          void refreshFleetTower();
        } else if (activeView === 'art-queue' && activeArtScope !== 'explorer' && typeof window.letopBridge?.getArtQueue === 'function') {
          const now = Date.now();
          if (now - lastArtPresenceRefreshAt >= 4500) {
            lastArtPresenceRefreshAt = now;
            void window.letopBridge.getArtQueue().then((snap) => {
              if (snap && snap.items) renderArtQueueView(snap);
            }).catch(() => {});
          }
        }
      });
    }
    if (typeof window.letopBridge.onRemoteSessionChanged === 'function') {
      window.letopBridge.onRemoteSessionChanged((session) => {
        if (!els.remoteSessionBanner) return;
        if (!session || !session.peerIp) {
          els.remoteSessionBanner.classList.add('hidden');
          return;
        }
        els.remoteSessionBanner.classList.remove('hidden');
        if (els.remoteSessionText) {
          const ops = Number(session.operationCount || 1);
          els.remoteSessionText.textContent = `Sesión remota activa desde ${session.peerIp} (${ops} operación(es) · expira tras inactividad).`;
        }
      });
    }
    if (els.disconnectRemoteSessionBtn && typeof window.letopBridge.disconnectRemoteSession === 'function') {
      els.disconnectRemoteSessionBtn.addEventListener('click', async () => {
        els.disconnectRemoteSessionBtn.disabled = true;
        try {
          const res = await window.letopBridge.disconnectRemoteSession();
          if (res?.state) renderState(res.state);
          if (els.remoteSessionBanner) els.remoteSessionBanner.classList.add('hidden');
          showToast('Explorador remoto desconectado y desactivado en esta PC.', 'warn');
        } finally {
          els.disconnectRemoteSessionBtn.disabled = false;
        }
      });
    }
    bindArtQueueAndFleetTowerEvents();

    try {
      const initialState = await window.letopBridge.getState();
      renderState(initialState, { forceForms: true });
      if (typeof window.letopBridge.getArtQueue === 'function') {
        window.letopBridge.getArtQueue({ includePreviousDays: true }).then((snap) => {
          if (snap) {
            latestArtQueueSnap = snap;
            updateArtQueueBadge(snap);
          }
        }).catch(() => {});
      }
    } catch (error) {
      showToast(`Error iniciando interfaz: ${error.message}`, 'error');
    }
  }

  let latestArtQueueSnap = null;
  let lastArtQueueRenderSig = '';
  const artThumbMemCache = new Map();
  let activeArtPreviewItem = null;

  function rememberArtThumb(item) {
    const key = String(item?.fileKey || '').trim();
    if (!key) return '';
    const best = item?.thumbDataUrl || artThumbMemCache.get(key) || item?.thumbUrl || '';
    if (best) {
      if (item?.thumbDataUrl || !artThumbMemCache.has(key)) {
        artThumbMemCache.set(key, item?.thumbDataUrl || best);
        if (artThumbMemCache.size > 400) {
          const oldest = artThumbMemCache.keys().next().value;
          if (oldest) artThumbMemCache.delete(oldest);
        }
      }
    }
    return best;
  }

  async function handleExportArtRegistry(format = 'html') {
    if (!window.letopBridge?.exportArtRegistry) {
      showToast('Actualiza Visual Corp Control para exportar registros WebP.', 'error');
      return;
    }
    const items = Array.isArray(latestFilteredArtItems) && latestFilteredArtItems.length
      ? latestFilteredArtItems
      : (Array.isArray(latestArtQueueSnap?.items) ? latestArtQueueSnap.items : []);
    if (!items.length) {
      showToast('No hay artes cargados para exportar.', 'info');
      return;
    }
    const includeThumbs = Boolean(els.artQueueExportThumbs?.checked ?? true);
    const enrichedItems = items.map((it) => ({
      ...it,
      thumbDataUrl: it.thumbDataUrl || (artThumbMemCache.get(it.fileKey)?.startsWith('data:') ? artThumbMemCache.get(it.fileKey) : ''),
    }));
    const res = await window.letopBridge.exportArtRegistry({
      format,
      includeThumbs,
      items: enrichedItems,
      title: `Registro de Artes Finales (${items.length})`,
      vaultSummaries: latestArtQueueSnap?.vaultSummaries || {},
    });
    if (res?.canceled) return;
    if (res?.ok) {
      showToast(res.message || `Registro ${format.toUpperCase()} exportado.`, 'success');
    } else {
      showToast(res?.message || 'No se pudo exportar el registro.', 'error');
    }
  }
  let activeArtRenameItem = null;
  let activeArtDeleteItem = null;
  let latestWorkOrders = [];
  let activeWorkOrderArea = '';

  const WO_STATUS_LABELS = {
    waiting: { label: 'Esperando paso previo', cls: 'pill-neutral' },
    ready: { label: 'Listo para iniciar', cls: 'pill-cyan' },
    in_progress: { label: 'En proceso', cls: 'pill-amber' },
    completed: { label: 'Completado', cls: 'pill-success' },
    blocked: { label: 'Bloqueado', cls: 'pill-danger' },
  };

  function renderWorkOrdersView(jobs = latestWorkOrders) {
    if (!els.workOrdersGrid) return;
    const allJobs = Array.isArray(jobs) ? jobs : [];
    const openCount = allJobs.filter((j) => j.status !== 'completed').length;
    if (els.navWorkOrdersBadge) {
      els.navWorkOrdersBadge.textContent = String(openCount);
      els.navWorkOrdersBadge.classList.toggle('hidden', openCount === 0);
    }

    for (const btn of els.workOrdersAreaBtns || []) {
      btn.classList.toggle('is-active', (btn.dataset.woArea || '') === activeWorkOrderArea);
    }

    const q = String(els.workOrdersSearchInput?.value || '').trim().toLowerCase();
    const filtered = allJobs.filter((job) => {
      if (activeWorkOrderArea) {
        const hasStep = Array.isArray(job.steps) && job.steps.some((s) => String(s.area_code || '').toUpperCase() === activeWorkOrderArea);
        if (!hasStep) return false;
      }
      if (!q) return true;
      const hay = [
        job.sale_code,
        job.short_title,
        job.title,
        job.customer_name,
        job.artwork_reference,
        job.installation_address,
        ...(Array.isArray(job.steps) ? job.steps.map((s) => `${s.title} ${s.notes || ''} ${s.area_name || ''}`) : []),
      ].join(' ').toLowerCase();
      return hay.includes(q);
    });

    if (els.workOrdersStatusText) {
      els.workOrdersStatusText.textContent = `${filtered.length} orden(es) mostradas (${openCount} abiertas en total)`;
    }

    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = 'No hay órdenes de trabajo que coincidan con el filtro seleccionado.';
      els.workOrdersGrid.replaceChildren(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const job of filtered) {
      const card = document.createElement('article');
      card.className = `work-order-card${job.status === 'completed' ? ' is-completed' : ''}`;

      const head = document.createElement('div');
      head.className = 'work-order-card-head';

      const left = document.createElement('div');
      left.className = 'work-order-title-wrap';
      const idRow = document.createElement('div');
      idRow.className = 'work-order-id-row';
      const codePill = document.createElement('span');
      codePill.className = 'pill pill-cyan';
      codePill.textContent = job.sale_code || 'SIN ID';
      idRow.appendChild(codePill);

      const jobStatePill = document.createElement('span');
      jobStatePill.className = job.status === 'completed' ? 'pill pill-success' : 'pill pill-amber';
      jobStatePill.textContent = job.status === 'completed' ? 'Completada' : 'Activa';
      idRow.appendChild(jobStatePill);

      if (job.artwork_reference) {
        const tiffPill = document.createElement('span');
        tiffPill.className = 'pill pill-success';
        tiffPill.textContent = `TIFF listo: ${job.artwork_reference}`;
        idRow.appendChild(tiffPill);
      }

      const rawTitleText = String(job.short_title || job.title || 'Orden de trabajo').trim();
      const titleParts = rawTitleText.split('·').map((part) => part.trim()).filter(Boolean);
      const cleanMainTitle = (titleParts[0] || rawTitleText).slice(0, 64) + ((titleParts[0] || rawTitleText).length > 64 ? '…' : '');
      const usefulSpecs = titleParts.slice(1).filter((part) => (
        !part.includes('$') &&
        !/^(?:corporativo|normal|con instalaci[oó]n|sin costo|m[²2]\s*[\d.,]+|[\d.,]+\s*m[²2]\s*c\/u|[\d.,]+\s*m[²2]\s*facturados?)/i.test(part)
      ));

      const h3 = document.createElement('h3');
      h3.className = 'work-order-short-title';
      h3.textContent = cleanMainTitle;
      h3.title = rawTitleText;
      left.appendChild(idRow);
      left.appendChild(h3);

      if (usefulSpecs.length > 0) {
        const specsRow = document.createElement('div');
        specsRow.className = 'work-order-id-row';
        specsRow.style.marginTop = '4px';
        specsRow.style.marginBottom = '4px';
        usefulSpecs.slice(0, 5).forEach((specText) => {
          const pill = document.createElement('span');
          pill.className = 'pill';
          pill.textContent = specText;
          specsRow.appendChild(pill);
        });
        left.appendChild(specsRow);
      }

      const meta = document.createElement('div');
      meta.className = 'work-order-meta';
      const dueStr = job.due_at ? formatArtDateShort(job.due_at) : 'Sin fecha límite';
      meta.textContent = `${job.customer_name || 'Cliente mostrador'}${job.customer_phone ? ` · ${job.customer_phone}` : ''} · Entrega: ${dueStr}`;
      left.appendChild(meta);
      head.appendChild(left);
      card.appendChild(head);

      const specs = job.specifications && typeof job.specifications === 'object' ? job.specifications : {};
      const stSpecs = specs.structure_specs && typeof specs.structure_specs === 'object' ? specs.structure_specs : null;
      if (stSpecs && (stSpecs.dimensions || stSpecs.structure_type || stSpecs.materials || stSpecs.notes)) {
        const stBox = document.createElement('div');
        stBox.className = 'work-order-spec-box';
        const b = document.createElement('strong');
        b.textContent = 'Estructura (Taller): ';
        stBox.appendChild(b);
        const span = document.createElement('span');
        span.textContent = [
          stSpecs.structure_type && `Tipo: ${stSpecs.structure_type}`,
          stSpecs.dimensions && `Medidas: ${stSpecs.dimensions}`,
          stSpecs.materials && `Materiales: ${stSpecs.materials}`,
          stSpecs.notes,
        ].filter(Boolean).join(' · ');
        stBox.appendChild(span);
        card.appendChild(stBox);
      }

      if (job.installation_required || job.installation_address) {
        const inBox = document.createElement('div');
        inBox.className = 'work-order-spec-box';
        const b = document.createElement('strong');
        b.textContent = 'Instalación: ';
        inBox.appendChild(b);
        const span = document.createElement('span');
        const instNotes = specs.installation_specs?.notes ? ` · ${specs.installation_specs.notes}` : '';
        span.textContent = `${job.installation_address || 'Dirección por confirmar'}${instNotes}`;
        inBox.appendChild(span);
        if (job.installation_maps_url) {
          const mapBtn = document.createElement('button');
          mapBtn.type = 'button';
          mapBtn.className = 'btn btn-ghost btn-sm';
          mapBtn.textContent = 'Abrir Maps';
          mapBtn.addEventListener('click', () => {
            void window.letopBridge?.openExternal?.(job.installation_maps_url);
          });
          inBox.appendChild(mapBtn);
        }
        card.appendChild(inBox);
      }

      const stepsWrap = document.createElement('div');
      stepsWrap.className = 'work-order-steps';
      const steps = Array.isArray(job.steps) ? job.steps : [];
      for (const step of steps) {
        const row = document.createElement('div');
        row.className = `work-order-step-row status-${step.status || 'waiting'}`;

        const info = document.createElement('div');
        info.className = 'work-order-step-info';

        const top = document.createElement('div');
        top.className = 'work-order-step-top';
        const areaBadge = document.createElement('span');
        areaBadge.className = 'pill pill-mono';
        areaBadge.textContent = step.area_code || 'AREA';
        const stepTitle = document.createElement('strong');
        stepTitle.textContent = step.title || step.step_key;
        const stInfo = WO_STATUS_LABELS[step.status] || { label: step.status || '—', cls: 'pill-neutral' };
        const statusPill = document.createElement('span');
        statusPill.className = `pill ${stInfo.cls}`;
        statusPill.textContent = stInfo.label;

        top.appendChild(areaBadge);
        top.appendChild(stepTitle);
        top.appendChild(statusPill);
        info.appendChild(top);

        if (step.notes) {
          const noteEl = document.createElement('div');
          noteEl.className = 'work-order-step-note';
          noteEl.textContent = step.notes;
          info.appendChild(noteEl);
        }
        row.appendChild(info);

        if (step.status !== 'completed') {
          const acts = document.createElement('div');
          acts.className = 'work-order-step-actions';
          if (step.status !== 'in_progress') {
            const startBtn = document.createElement('button');
            startBtn.type = 'button';
            startBtn.className = 'btn btn-cyan btn-sm';
            startBtn.textContent = 'Iniciar';
            startBtn.addEventListener('click', async () => {
              startBtn.disabled = true;
              const res = await window.letopBridge.updateWorkOrderStep({ stepId: step.id, status: 'in_progress' });
              if (res?.ok) {
                await refreshWorkOrders();
              } else {
                startBtn.disabled = false;
                showToast(res?.message || 'No se pudo iniciar la sub-orden.', 'error');
              }
            });
            acts.appendChild(startBtn);
          }
          const doneBtn = document.createElement('button');
          doneBtn.type = 'button';
          doneBtn.className = 'btn btn-primary btn-sm';
          doneBtn.textContent = 'Completar';
          doneBtn.addEventListener('click', async () => {
            doneBtn.disabled = true;
            const res = await window.letopBridge.updateWorkOrderStep({ stepId: step.id, status: 'completed' });
            if (res?.ok) {
              showToast(`Sub-orden "${step.title}" completada.`, 'success');
              await refreshWorkOrders();
            } else {
              doneBtn.disabled = false;
              showToast(res?.message || 'No se pudo completar la sub-orden.', 'error');
            }
          });
          acts.appendChild(doneBtn);
          row.appendChild(acts);
        }
        stepsWrap.appendChild(row);
      }
      card.appendChild(stepsWrap);
      frag.appendChild(card);
    }

    els.workOrdersGrid.replaceChildren(frag);
  }

  async function refreshWorkOrders() {
    if (!window.letopBridge?.listWorkOrders) return;
    if (els.workOrdersStatusText) {
      els.workOrdersStatusText.textContent = 'Actualizando órdenes de trabajo…';
    }
    const res = await window.letopBridge.listWorkOrders({ areaCode: activeWorkOrderArea || null, limit: 60 });
    if (!res?.ok) {
      if (els.workOrdersStatusText) {
        els.workOrdersStatusText.textContent = res?.message || 'No se pudieron consultar las órdenes.';
      }
      return;
    }
    latestWorkOrders = Array.isArray(res.jobs) ? res.jobs : [];
    renderWorkOrdersView(latestWorkOrders);
  }
  let artQueueDraftMappings = [];
  let activeArtScope = 'pending';
  let activeArtViewMode = (() => {
    try {
      const saved = window.localStorage.getItem('vc_art_view_mode');
      return ['cards', 'table', 'icons', 'calendar', 'kanban'].includes(saved) ? saved : 'cards';
    } catch {
      return 'cards';
    }
  })();

  const artCalendarState = (() => {
    let mode = 'week';
    let timeAxis = 'smart';
    try {
      const m = window.localStorage.getItem('vc_art_cal_mode');
      if (m === 'day' || m === 'week' || m === 'month') mode = m;
      const ax = window.localStorage.getItem('vc_art_cal_axis');
      if (['smart', 'arrival', 'printed'].includes(ax)) timeAxis = ax;
    } catch {}
    return { mode, anchorDate: '', timeAxis };
  })();

  const artKanbanState = (() => {
    let groupBy = 'status';
    let overrides = {};
    try {
      const gb = window.localStorage.getItem('vc_art_kanban_group');
      if (['status', 'material', 'advisor', 'designer'].includes(gb)) groupBy = gb;
      const raw = JSON.parse(window.localStorage.getItem('vc_kanban_overrides_v1') || '{}');
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) overrides = raw;
    } catch {}
    return { groupBy, overrides };
  })();

  function persistKanbanOverrides() {
    try {
      window.localStorage.setItem('vc_kanban_overrides_v1', JSON.stringify(artKanbanState.overrides));
    } catch {}
  }

  let consumablesStockItems = [];
  let consumablesStockMap = {};
  let machineHourlyCost = 0;
  let artOpsOpen = false;
  let artOpsActiveTab = 'nesting';
  let latestDuplicateMap = {};
  let rollWidthsOverrides = (() => {
    try {
      const raw = JSON.parse(window.localStorage.getItem('vc_roll_widths_v1') || '{}');
      return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    } catch {
      return {};
    }
  })();
  let videoWallActive = false;
  let videoWallTimer = null;
  let videoWallBusy = false;
  const videoWallFrames = new Map();

  function rebuildConsumablesStockMap(items = []) {
    const next = {};
    for (const c of (Array.isArray(items) ? items : [])) {
      if (c?.itemKey) next[c.itemKey] = c;
    }
    consumablesStockMap = next;
  }

  async function loadConsumablesStock({ forceRender = true } = {}) {
    if (!window.letopBridge?.getConsumablesStock) return null;
    try {
      const res = await window.letopBridge.getConsumablesStock();
      if (res && Array.isArray(res.items)) {
        consumablesStockItems = res.items;
        machineHourlyCost = Number(res.machineHourlyCost || 0);
        rebuildConsumablesStockMap(consumablesStockItems);
        if (els.artOpsMachineRateInput) {
          els.artOpsMachineRateInput.value = String(machineHourlyCost);
        }
        if (forceRender && latestArtQueueSnap) {
          renderArtQueueView(latestArtQueueSnap, { force: true });
        } else if (els.artProductionOpsCard) {
          renderArtProductionOps(latestArtQueueSnap?.items || []);
        }
      }
      return res;
    } catch {
      return null;
    }
  }

  async function notifyArtReady(item) {
    if (!item) return;
    const intel = window.vcProdIntel;
    const res = intel?.buildWhatsAppReadyUrl
      ? intel.buildWhatsAppReadyUrl(item)
      : { message: `Trabajo "${item.jobTitle || item.fileName}" listo en taller.`, hasPhone: false, waUrl: '' };
    if (res.message && window.letopBridge?.copyText) {
      await window.letopBridge.copyText(res.message).catch(() => {});
    }
    if (res.hasPhone && res.waUrl && window.letopBridge?.openExternal) {
      await window.letopBridge.openExternal(res.waUrl);
      showToast('WhatsApp abierto y mensaje copiado al portapapeles.', 'success');
    } else {
      showToast('Mensaje de entrega copiado al portapapeles (sin teléfono en orden).', 'info');
    }
  }

  function renderArtProductionOps(allItems = []) {
    if (!els.artProductionOpsCard) return;
    const intel = window.vcProdIntel;
    const items = Array.isArray(allItems) ? allItems : [];
    const effectiveRollWidths = { ...rollWidthsOverrides };
    for (const c of consumablesStockItems) {
      if (c.kind === 'roll' && Number(c.rollWidthCm) >= 30 && !effectiveRollWidths[c.itemKey]) {
        effectiveRollWidths[c.itemKey] = Number(c.rollWidthCm);
      }
    }

    const plans = intel?.computeRollNestingPlan
      ? intel.computeRollNestingPlan(items, { rollWidthsByMaterial: effectiveRollWidths })
      : [];
    const dupRes = intel?.detectPotentialDuplicates
      ? intel.detectPotentialDuplicates(items, { windowHours: 48 })
      : { alerts: [], byItemKey: {} };
    latestDuplicateMap = dupRes.byItemKey || {};

    const lowStockItems = consumablesStockItems.filter((c) => Number(c.minThreshold || 0) > 0 && Number(c.currentQty || 0) <= Number(c.minThreshold || 0) && c.isPersisted);
    const oversizedCount = plans.reduce((acc, p) => acc + (p.oversizedItems?.length || 0), 0);
    const dupCount = dupRes.alerts?.length || 0;
    const totalAlerts = lowStockItems.length + oversizedCount + dupCount;

    if (els.artOpsStatusPill) {
      if (totalAlerts > 0) {
        const parts = [];
        if (lowStockItems.length) parts.push(`${lowStockItems.length} stock bajo`);
        if (dupCount) parts.push(`${dupCount} dup. 48h`);
        if (oversizedCount) parts.push(`${oversizedCount} excede rollo`);
        els.artOpsStatusPill.className = 'pill pill-amber';
        els.artOpsStatusPill.textContent = parts.join(' · ');
      } else {
        els.artOpsStatusPill.className = 'pill pill-success';
        els.artOpsStatusPill.textContent = `${plans.length} rollo(s) calc. · Sin alertas`;
      }
    }

    if (!artOpsOpen) return;

    // 1. Nesting & Roll Assistant
    if (els.artOpsNestingBody) {
      if (!plans.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-box';
        empty.textContent = 'No hay artes pendientes con medidas válidas para calcular rollos.';
        els.artOpsNestingBody.replaceChildren(empty);
      } else {
        const grid = document.createElement('div');
        grid.className = 'art-nesting-grid';
        for (const p of plans) {
          const card = document.createElement('div');
          card.className = 'art-nesting-card';

          const top = document.createElement('div');
          top.className = 'art-nesting-head';
          const title = document.createElement('strong');
          title.textContent = `${p.code} (${p.count} trab. · ${p.copies}V)`;
          const sel = document.createElement('select');
          sel.className = 'input select-input input-compact';
          sel.setAttribute('aria-label', `Ancho rollo ${p.code}`);
          for (const wCm of [152, 160, 180, 220, 320]) {
            const opt = document.createElement('option');
            opt.value = String(wCm);
            opt.textContent = `Rollo ${(wCm / 100).toFixed(2)} m`;
            if (Math.round(p.rollWidthCm) === wCm) opt.selected = true;
            sel.appendChild(opt);
          }
          sel.addEventListener('change', () => {
            rollWidthsOverrides[p.itemKey] = Number(sel.value);
            try { window.localStorage.setItem('vc_roll_widths_v1', JSON.stringify(rollWidthsOverrides)); } catch {}
            renderArtProductionOps(latestArtQueueSnap?.items || []);
          });
          top.append(title, sel);

          const stats = document.createElement('div');
          stats.className = 'art-nesting-stats';
          stats.innerHTML = `<span>Consumo lineal: <strong>${p.linearMeters.toFixed(2)} m</strong></span><span>Área útil: <strong>${p.artSqm.toFixed(2)} m²</strong></span><span>Aprovechamiento: <strong>${p.efficiencyPct}%</strong> (${p.wastePct}% merma)</span>`;

          const bar = document.createElement('div');
          bar.className = 'art-cal-live-bar';
          const fill = document.createElement('div');
          fill.className = 'art-cal-live-fill';
          fill.style.width = `${Math.max(4, Math.min(100, p.efficiencyPct))}%`;
          bar.appendChild(fill);

          card.append(top, stats, bar);

          if (window.vcArtQueuePro?.packArtsOnRoll2D && window.vcArtQueuePro?.buildRollNestingSvgElement) {
            const matItems = items.filter((it) => {
              if (!it || it.status === 'printed' || it.status === 'archived') return false;
              const code = String(it.materialCode || 'SIN_MATERIAL').trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_');
              return code === p.itemKey;
            });
            const plan2d = window.vcArtQueuePro.packArtsOnRoll2D(matItems, p.rollWidthCm);
            const svgEl = window.vcArtQueuePro.buildRollNestingSvgElement(plan2d, getArtMaterialColor);
            if (svgEl) {
              const svgWrap = document.createElement('div');
              svgWrap.className = 'art-nesting-svg-wrap';
              svgWrap.appendChild(svgEl);
              card.appendChild(svgWrap);
            }
          }

          if (p.oversizedItems?.length) {
            const warn = document.createElement('small');
            warn.className = 'art-ops-oversized';
            warn.textContent = `⚠ ${p.oversizedItems.length} archivo(s) exceden ${(p.rollWidthCm / 100).toFixed(2)} m (${p.oversizedItems.map((o) => `${o.jobTitle || o.fileName} ${o.widthCm}×${o.heightCm}`).slice(0, 2).join(', ')})`;
            card.appendChild(warn);
          }
          grid.appendChild(card);
        }
        els.artOpsNestingBody.replaceChildren(grid);
      }
    }

    // 2. Stock CMYK / Rolls & Unit Costs Table
    if (els.artOpsStockBody) {
      const wrap = document.createElement('div');
      wrap.className = 'table-wrap';
      const tbl = document.createElement('table');
      tbl.className = 'audit-table art-stock-table';
      tbl.innerHTML = '<thead><tr><th>Insumo</th><th>Disponible</th><th>Mín. alerta</th><th>Ancho (cm)</th><th>Costo unit. ($)</th><th>Acciones</th></tr></thead>';
      const tbody = document.createElement('tbody');
      for (const row of consumablesStockItems) {
        const isLow = row.isPersisted && Number(row.minThreshold || 0) > 0 && Number(row.currentQty || 0) <= Number(row.minThreshold || 0);
        const tr = document.createElement('tr');
        if (isLow) tr.className = 'art-stock-low';

        const tdLbl = document.createElement('td');
        tdLbl.textContent = `${row.label} (${row.unit})${isLow ? ' · ⚠ Bajo' : ''}`;

        const mkNumInput = (val, step = '1') => {
          const inp = document.createElement('input');
          inp.type = 'number';
          inp.min = '0';
          inp.step = step;
          inp.className = 'input input-compact';
          inp.style.maxWidth = '92px';
          inp.value = String(Number(val ?? 0));
          return inp;
        };

        const qtyInp = mkNumInput(row.currentQty, '0.1');
        const minInp = mkNumInput(row.minThreshold, '1');
        const widthInp = row.kind === 'roll' ? mkNumInput(row.rollWidthCm || 160, '1') : null;
        const costInp = mkNumInput(row.unitCost, '0.01');

        const tdQty = document.createElement('td');
        tdQty.appendChild(qtyInp);
        const tdMin = document.createElement('td');
        tdMin.appendChild(minInp);
        const tdWidth = document.createElement('td');
        if (widthInp) tdWidth.appendChild(widthInp);
        else tdWidth.textContent = '--';
        const tdCost = document.createElement('td');
        tdCost.appendChild(costInp);

        const tdAct = document.createElement('td');
        tdAct.className = 'art-stock-actions';
        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'btn btn-primary btn-xs';
        saveBtn.textContent = 'Guardar';
        saveBtn.addEventListener('click', async () => {
          saveBtn.disabled = true;
          try {
            const res = await window.letopBridge.upsertConsumableStock({
              itemKey: row.itemKey,
              kind: row.kind,
              label: row.label,
              unit: row.unit,
              currentQty: Number(qtyInp.value || 0),
              minThreshold: Number(minInp.value || 0),
              rollWidthCm: widthInp ? Number(widthInp.value || 160) : null,
              unitCost: Number(costInp.value || 0),
            });
            showToast(res?.ok ? `Stock de ${row.itemKey} guardado.` : (res?.message || 'Error guardando stock.'), res?.ok ? 'success' : 'error');
            if (res?.ok) await loadConsumablesStock({ forceRender: true });
          } finally {
            saveBtn.disabled = false;
          }
        });

        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'btn btn-ghost btn-xs';
        const incAmt = row.kind === 'ink' ? 500 : 50;
        addBtn.textContent = `+${incAmt}${row.unit}`;
        addBtn.addEventListener('click', async () => {
          qtyInp.value = String(Number((Number(qtyInp.value || 0) + incAmt).toFixed(2)));
          saveBtn.click();
        });

        tdAct.append(addBtn, saveBtn);
        tr.append(tdLbl, tdQty, tdMin, tdWidth, tdCost, tdAct);
        tbody.appendChild(tr);
      }
      tbl.appendChild(tbody);
      wrap.appendChild(tbl);
      els.artOpsStockBody.replaceChildren(wrap);
    }

    // 3. 48h Duplicate Alerts
    if (els.artOpsDuplicatesBody) {
      const alerts = dupRes.alerts || [];
      if (!alerts.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-box';
        empty.textContent = 'No se detectaron artes potencialmente duplicados en las últimas 48h.';
        els.artOpsDuplicatesBody.replaceChildren(empty);
      } else {
        const list = document.createElement('div');
        list.className = 'art-dup-list';
        for (const al of alerts) {
          const row = document.createElement('div');
          row.className = 'art-dup-row';
          const info = document.createElement('div');
          info.innerHTML = `<strong>${escapeHtml(al.pendingItem.jobTitle || al.pendingItem.fileName)}</strong> <span class="meta-muted">(${escapeHtml(al.pendingItem.materialCode || '')} ${al.pendingItem.widthCm || ''}×${al.pendingItem.heightCm || ''} cm) · ${escapeHtml(al.reason)}</span>`;
          if (Array.isArray(item.preflightWarnings) && item.preflightWarnings.length > 0) {
        const fixTiffBtn = document.createElement('button');
        fixTiffBtn.type = 'button';
        fixTiffBtn.className = 'btn btn-cyan btn-sm';
        fixTiffBtn.textContent = '⚡ Estudio TIFF';
        fixTiffBtn.title = 'Corregir CMYK / DPI / Tamaño en Estudio TIFF';
        fixTiffBtn.addEventListener('click', () => { void handoffArtItemToTool(item, 'tiff-studio'); });
        btnGroup.appendChild(fixTiffBtn);
      }

      const copyWaBtn = document.createElement('button');
      copyWaBtn.type = 'button';
      copyWaBtn.className = 'btn btn-ghost btn-sm';
      copyWaBtn.textContent = '📋 WhatsApp';
      copyWaBtn.title = 'Copiar ficha lista para WhatsApp';
      copyWaBtn.addEventListener('click', () => {
        const txt = window.vcArtQueuePro?.formatArtWhatsappCard
          ? window.vcArtQueuePro.formatArtWhatsappCard(item)
          : `${item.jobTitle || item.fileName}`;
        void copyArtSummaryText(txt, 'Ficha copiada para WhatsApp.');
      });
      btnGroup.appendChild(copyWaBtn);

      const openBtn = document.createElement('button');
          openBtn.type = 'button';
          openBtn.className = 'btn btn-ghost btn-xs';
          openBtn.textContent = 'Ver ubicación';
          openBtn.addEventListener('click', async () => {
            await window.letopBridge.openArtFile({
              fileName: al.pendingItem.fileName,
              printedFolder: al.pendingItem.printedFolder || '',
            });
          });
          row.append(info, openBtn);
          list.appendChild(row);
        }
        els.artOpsDuplicatesBody.replaceChildren(list);
      }
    }
  }

  function renderVideoWallGrid() {
    if (!els.fleetVideoWallGrid) return;
    const nodes = (latestFleetOverview?.nodes || []).filter((n) => n.online);
    if (!nodes.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = 'No hay estaciones PC en línea en este momento.';
      els.fleetVideoWallGrid.replaceChildren(empty);
      return;
    }
    const frag = document.createDocumentFragment();
    for (const node of nodes) {
      const frame = videoWallFrames.get(node.deviceId);
      const tile = document.createElement('article');
      tile.className = 'fleet-videowall-tile';

      const stage = document.createElement('div');
      stage.className = 'fleet-videowall-stage';
      if (frame?.dataUrl) {
        const img = document.createElement('img');
        img.className = 'fleet-videowall-img';
        img.src = frame.dataUrl;
        img.alt = `Pantalla ${node.displayName}`;
        stage.appendChild(img);
      } else {
        const ph = document.createElement('div');
        ph.className = 'empty-box';
        ph.textContent = frame?.error || 'Sin captura aún';
        stage.appendChild(ph);
      }
      stage.addEventListener('click', () => {
        const target = Array.isArray(node.printers) ? node.printers[0] : null;
        void openRemotePcScreen({
          deviceId: node.deviceId,
          targetId: target?.targetId || '',
          printerAssetId: target?.printerAssetId || '',
          label: node.displayName,
          machineName: node.hostname || node.displayName,
        });
      });

      const foot = document.createElement('div');
      foot.className = 'fleet-videowall-foot';
      const meta = document.createElement('div');
      meta.innerHTML = `<strong>${escapeHtml(node.displayName)}</strong><small class="meta-muted">${escapeHtml(node.assignedPerson || node.assignedArea || node.stationRole || '')}${frame?.capturedAt ? ` · ${formatTime(frame.capturedAt)}` : ''}</small>`;
      foot.appendChild(meta);

      tile.append(stage, foot);
      frag.appendChild(tile);
    }
    els.fleetVideoWallGrid.replaceChildren(frag);
  }

  async function captureVideoWallBatch() {
    if (videoWallBusy || !window.letopBridge?.captureRemotePcScreen) return;
    const nodes = (latestFleetOverview?.nodes || []).filter((n) => n.online && n.deviceId);
    if (!nodes.length) {
      renderVideoWallGrid();
      return;
    }
    videoWallBusy = true;
    if (els.fleetVideoWallStatusPill) {
      els.fleetVideoWallStatusPill.className = 'pill pill-cyan';
      els.fleetVideoWallStatusPill.textContent = `Capturando (${nodes.length} PCs)…`;
    }
    try {
      const BATCH_SIZE = 4;
      for (let i = 0; i < nodes.length; i += BATCH_SIZE) {
        if (activeView !== 'fleet-tower') break;
        const slice = nodes.slice(i, i + BATCH_SIZE);
        await Promise.all(slice.map(async (node) => {
          const target = Array.isArray(node.printers) ? node.printers[0] : null;
          try {
            const res = await window.letopBridge.captureRemotePcScreen({
              deviceId: node.deviceId,
              targetId: target?.targetId || '',
              printerAssetId: target?.printerAssetId || '',
              mode: 'desktop',
              maxWidth: 640,
              quality: 55,
            });
            if (res?.ok && res.screenshot?.dataUrl) {
              videoWallFrames.set(node.deviceId, {
                dataUrl: res.screenshot.dataUrl,
                capturedAt: res.screenshot.capturedAt || new Date().toISOString(),
                error: '',
              });
            } else {
              const prev = videoWallFrames.get(node.deviceId);
              videoWallFrames.set(node.deviceId, {
                dataUrl: prev?.dataUrl || '',
                capturedAt: prev?.capturedAt || '',
                error: res?.message || 'Pendiente / Sin Gateway',
              });
            }
          } catch (err) {
            const prev = videoWallFrames.get(node.deviceId);
            videoWallFrames.set(node.deviceId, {
              dataUrl: prev?.dataUrl || '',
              capturedAt: prev?.capturedAt || '',
              error: err?.message || 'Error captura',
            });
          }
        }));
        renderVideoWallGrid();
      }
      if (els.fleetVideoWallStatusPill) {
        els.fleetVideoWallStatusPill.className = videoWallActive ? 'pill pill-green' : 'pill pill-neutral';
        els.fleetVideoWallStatusPill.textContent = videoWallActive
          ? `En vivo · ${formatTime(new Date().toISOString())}`
          : `Capturado · ${formatTime(new Date().toISOString())}`;
      }
    } finally {
      videoWallBusy = false;
    }
  }

  function stopVideoWall({ silent = false } = {}) {
    videoWallActive = false;
    if (videoWallTimer) {
      clearInterval(videoWallTimer);
      videoWallTimer = null;
    }
    if (els.fleetVideoWallToggleBtn) {
      els.fleetVideoWallToggleBtn.textContent = 'Iniciar Mosaico';
      els.fleetVideoWallToggleBtn.className = 'btn btn-primary btn-sm';
    }
    if (!silent && els.fleetVideoWallStatusPill) {
      els.fleetVideoWallStatusPill.className = 'pill pill-neutral';
      els.fleetVideoWallStatusPill.textContent = 'En pausa';
    }
  }

  function startVideoWall() {
    videoWallActive = true;
    if (videoWallTimer) {
      clearInterval(videoWallTimer);
      videoWallTimer = null;
    }
    if (els.fleetVideoWallToggleBtn) {
      els.fleetVideoWallToggleBtn.textContent = 'Detener Mosaico';
      els.fleetVideoWallToggleBtn.className = 'btn btn-danger-outline btn-sm';
    }
    void captureVideoWallBatch();
    videoWallTimer = setInterval(() => {
      if (!videoWallActive || activeView !== 'fleet-tower') {
        stopVideoWall({ silent: true });
        return;
      }
      void captureVideoWallBatch();
    }, 8000);
  }

  function formatBytesCompact(bytes) {
    const n = Number(bytes || 0);
    if (n <= 0) return '0 B';
    if (n >= 1024 * 1024 * 1024) return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    if (n >= 1024) return `${Math.round(n / 1024)} KB`;
    return `${n} B`;
  }

  function formatArtDateShort(isoOrDate) {
    const ms = Date.parse(String(isoOrDate || ''));
    if (!Number.isFinite(ms)) return String(isoOrDate || '').slice(0, 10) || '—';
    try {
      return new Intl.DateTimeFormat('es-EC', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'America/Guayaquil',
      }).format(new Date(ms));
    } catch {
      return new Date(ms).toISOString().slice(5, 16).replace('T', ' ');
    }
  }

  function updateArtQueueBadge(snap) {
    const items = Array.isArray(snap?.items) ? snap.items : [];
    const pendingCount = items.filter((i) => i.status !== 'printed' && i.status !== 'archived').length;
    if (!els.navArtQueueBadge) return;
    els.navArtQueueBadge.textContent = String(pendingCount);
    els.navArtQueueBadge.classList.toggle('hidden', pendingCount === 0);
  }

  function splitArtFileNameParts(fileName) {
    const raw = String(fileName || '').trim();
    const dotIdx = raw.lastIndexOf('.');
    if (dotIdx > 0 && dotIdx < raw.length - 1) {
      return { stem: raw.slice(0, dotIdx), ext: raw.slice(dotIdx) };
    }
    return { stem: raw, ext: '' };
  }

  function formatArtItemSummaryMeta(item) {
    if (!item) return '--';
    return [
      item.materialLabel || item.materialCode?.toUpperCase(),
      item.widthCm && item.heightCm ? `${item.widthCm}×${item.heightCm} cm` : null,
      item.copies > 1 ? `${item.copies}V` : null,
      item.totalSqm ? `${item.totalSqm} m²` : null,
      item.orderCode ? `Orden ${item.orderCode}` : null,
      item.customerName ? `Cliente: ${item.customerName}` : null,
      item.paymentStatus === 'paid'
        ? 'POS Pagado'
        : (item.paymentStatus === 'partial'
          ? `Abono (Debe $${Number(item.saleBalance || 0).toFixed(2)})`
          : (item.paymentStatus === 'unpaid' ? `Sin abono ($${Number(item.saleBalance || 0).toFixed(2)})` : null)),
      item.advisorName ? `Asesor: ${item.advisorName}` : null,
      cleanDesignerText(item.designerName) ? `Diseño: ${cleanDesignerText(item.designerName)}` : null,
      formatBytesCompact(item.sizeBytes),
    ].filter(Boolean).join(' · ');
  }

  const selectedArtKeys = new Set();
  let artQuickChipTodayOnly = false;
  let artQuickChipPreflightOnly = false;
  let artQuickChipLargeOnly = false;
  let artQuickChipFinishOnly = false;
  let artQuickChipSlaOnly = false;
  let artQuickChipApprovedOnly = false;
  let artQuickChipRejectedOnly = false;
  let activeArtReviewItem = null;
  let artPreviewZoomLevel = 1;
  let artPreviewGuidesActive = false;

  function getArtSelectionKey(item) {
    return String(item?.id || item?.fileKey || item?.fileName || '').trim();
  }

  function getSelectedArtItems() {
    const source = Array.isArray(latestArtQueueSnap?.items) ? latestArtQueueSnap.items : [];
    return source.filter((it) => {
      const k = getArtSelectionKey(it);
      return k && selectedArtKeys.has(k);
    });
  }

  function updateArtBatchDock() {
    const dock = document.getElementById('artBatchDock');
    const summaryEl = document.getElementById('artBatchSummaryText');
    if (!dock) return;
    const selected = getSelectedArtItems();
    if (!selected.length) {
      dock.classList.add('hidden');
      return;
    }
    const copies = selected.reduce((sum, i) => sum + Math.max(1, Number(i.copies || 1)), 0);
    const sqm = selected.reduce((sum, i) => sum + Number(i.totalSqm || 0), 0);
    if (summaryEl) {
      summaryEl.textContent = `${selected.length} seleccionado(s) · ${copies}V · ${sqm.toFixed(2)} m²`;
    }
    dock.classList.remove('hidden');
  }

  async function copyArtSummaryText(text, successMsg) {
    if (!text) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        showToast(successMsg || 'Copiado al portapapeles.', 'success');
        return;
      }
      showToast('No se pudo acceder al portapapeles.', 'error');
    } catch {
      showToast('No se pudo copiar al portapapeles.', 'error');
    }
  }

  async function handoffArtItemToTool(item, targetView) {
    if (!item) return;
    const dirPath = latestArtQueueSnap?.dirPath || appState?.config?.artQueueDirPath || '';
    const fullPath = window.vcArtQueuePro?.resolveArtDiskPath
      ? window.vcArtQueuePro.resolveArtDiskPath(dirPath, item)
      : '';
    if (!fullPath) {
      showToast('Configura primero la carpeta New Artes Finales para abrir este archivo.', 'warn');
      return;
    }
    if (targetView === 'tiff-studio' && typeof window.vcTiffStudio?.loadFileFromPath === 'function') {
      closeArtPreviewModal();
      setActiveView('tiff-studio');
      await window.vcTiffStudio.loadFileFromPath(fullPath);
      showToast(`Cargado en Estudio TIFF: ${item.fileName}`, 'success');
      return;
    }
    if (targetView === 'image-enhancer' && typeof window.vcImageEnhancer?.loadFileFromPath === 'function') {
      closeArtPreviewModal();
      setActiveView('image-enhancer');
      await window.vcImageEnhancer.loadFileFromPath(fullPath);
      showToast(`Cargado en Mejorador IA: ${item.fileName}`, 'success');
      return;
    }
    showToast('La herramienta solicitada aún está cargando.', 'info');
  }

  function applyArtPreviewModalStageState() {
    const stage = document.getElementById('artPreviewStage');
    const guidesEl = document.getElementById('artPreviewGuidesOverlay');
    const zoomBtn = document.getElementById('artPreviewZoomBtn');
    const guidesBtn = document.getElementById('artPreviewGuidesBtn');
    if (stage) stage.dataset.zoom = String(artPreviewZoomLevel);
    if (zoomBtn) zoomBtn.textContent = `Zoom ${artPreviewZoomLevel}×`;
    if (guidesEl) guidesEl.classList.toggle('hidden', !artPreviewGuidesActive);
    if (guidesBtn) guidesBtn.classList.toggle('is-active', artPreviewGuidesActive);
  }

  function openArtPreviewModal(item) {
    const src = rememberArtThumb(item) || item?.thumbDataUrl || item?.thumbUrl || '';
    if (!src || !els.artPreviewModalOverlay) return;
    activeArtPreviewItem = item;
    artPreviewZoomLevel = 1;
    artPreviewGuidesActive = false;
    applyArtPreviewModalStageState();
    if (els.artPreviewModalTitle) els.artPreviewModalTitle.textContent = item.jobTitle || item.fileName || 'Vista previa';
    if (els.artPreviewModalMeta) {
      els.artPreviewModalMeta.textContent = formatArtItemSummaryMeta(item) || '--';
    }
    if (els.artPreviewModalImg) {
      const img = els.artPreviewModalImg;
      img.classList.remove('hidden');
      img.onerror = () => {
        if (item?.thumbDataUrl && img.src !== item.thumbDataUrl) {
          img.removeAttribute('crossorigin');
          img.src = item.thumbDataUrl;
        } else if (item?.thumbUrl && img.src !== item.thumbUrl) {
          img.crossOrigin = 'anonymous';
          img.src = item.thumbUrl;
        }
      };
      if (!src.startsWith('data:')) {
        img.crossOrigin = 'anonymous';
      } else {
        img.removeAttribute('crossorigin');
      }
      img.src = src;
    }
    els.artPreviewModalOverlay.classList.remove('hidden');
  }

  function closeArtPreviewModal() {
    if (!els.artPreviewModalOverlay) return;
    els.artPreviewModalOverlay.classList.add('hidden');
    activeArtPreviewItem = null;
    artPreviewZoomLevel = 1;
    artPreviewGuidesActive = false;
    applyArtPreviewModalStageState();
    if (els.artPreviewModalImg) els.artPreviewModalImg.removeAttribute('src');
  }

  function openArtRenameModal(item) {
    if (!item || !els.artRenameModalOverlay) return;
    activeArtRenameItem = item;
    const isDir = Boolean(item._isExplorerEntry && item._isDir);
    const { stem, ext } = isDir ? { stem: item.fileName, ext: '' } : splitArtFileNameParts(item.fileName);
    if (els.artRenameCurrentName) {
      els.artRenameCurrentName.textContent = item._isExplorerEntry
        ? `Actual: ${item.relPath}`
        : (item.printedFolder
          ? `Actual: ${item.fileName} (carpeta ${item.printedFolder})`
          : `Actual: ${item.fileName}`);
    }
    if (els.artRenameInput) {
      els.artRenameInput.value = stem;
    }
    if (els.artRenameExtBadge) {
      els.artRenameExtBadge.textContent = isDir ? 'carpeta' : (ext || 'sin ext.');
      els.artRenameExtBadge.classList.toggle('hidden', !isDir && !ext);
    }
    if (els.artRenameError) {
      els.artRenameError.textContent = '';
      els.artRenameError.classList.add('hidden');
    }
    if (els.submitArtRenameBtn) {
      els.submitArtRenameBtn.disabled = false;
      els.submitArtRenameBtn.textContent = 'Guardar nombre';
    }
    els.artRenameModalOverlay.classList.remove('hidden');
    setTimeout(() => {
      els.artRenameInput?.focus();
      els.artRenameInput?.select();
    }, 20);
  }

  function closeArtRenameModal() {
    if (!els.artRenameModalOverlay) return;
    els.artRenameModalOverlay.classList.add('hidden');
    activeArtRenameItem = null;
    if (els.artRenameError) {
      els.artRenameError.textContent = '';
      els.artRenameError.classList.add('hidden');
    }
  }

  function openArtDeleteModal(item) {
    if (!item || !els.artDeleteModalOverlay) return;
    activeArtDeleteItem = item;
    if (els.artDeleteFileName) {
      els.artDeleteFileName.textContent = item._isExplorerDelete
        ? item._displayTitle
        : (item.fileName || item.jobTitle || 'Archivo sin nombre');
    }
    if (els.artDeleteFileMeta) {
      if (item._isExplorerDelete) {
        els.artDeleteFileMeta.textContent = item._displayMeta || 'Explorador de New Artes Finales';
      } else {
        const locationLabel = item.printedFolder ? `Subcarpeta "${item.printedFolder}"` : 'Raíz (pendiente por imprimir)';
        els.artDeleteFileMeta.textContent = [
          locationLabel,
          formatBytesCompact(item.sizeBytes),
          item.advisorName ? `Asesor: ${item.advisorName}` : null,
        ].filter(Boolean).join(' · ');
      }
    }
    if (els.confirmArtDeleteBtn) {
      els.confirmArtDeleteBtn.disabled = false;
      els.confirmArtDeleteBtn.textContent = 'Confirmar eliminación';
    }
    els.artDeleteModalOverlay.classList.remove('hidden');
  }

  function closeArtDeleteModal() {
    if (!els.artDeleteModalOverlay) return;
    els.artDeleteModalOverlay.classList.add('hidden');
    activeArtDeleteItem = null;
  }

  function renderArtPcMappings(mappings) {
    artQueueDraftMappings = Array.isArray(mappings)
      ? mappings.map((m) => ({
          hostnamePattern: String(m.hostnamePattern || m.hostname_pattern || ''),
          designerName: String(m.designerName || m.designer_name || ''),
          defaultAdvisorName: String(m.defaultAdvisorName || m.default_advisor_name || ''),
          assignmentMode: (m.assignmentMode || m.assignment_mode) === 'dynamic_pool' ? 'dynamic_pool' : 'paired',
          active: m.active !== false,
        }))
      : [];

    if (!els.artPcMapRows) return;
    const frag = document.createDocumentFragment();
    artQueueDraftMappings.forEach((row, idx) => {
      const tr = document.createElement('tr');

      const makeInputCell = (val, placeholder, onInput) => {
        const td = document.createElement('td');
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'input input-compact';
        input.value = val;
        input.placeholder = placeholder;
        input.addEventListener('input', () => onInput(input.value));
        td.appendChild(input);
        return td;
      };

      tr.appendChild(makeInputCell(row.hostnamePattern, 'Ej. DISENO-PC1', (v) => { row.hostnamePattern = v; }));
      tr.appendChild(makeInputCell(row.designerName, 'Ej. Carlos', (v) => { row.designerName = v; }));
      tr.appendChild(makeInputCell(row.defaultAdvisorName, 'Ej. Jessy', (v) => { row.defaultAdvisorName = v; }));

      const modeTd = document.createElement('td');
      const sel = document.createElement('select');
      sel.className = 'input select-input input-compact';
      for (const [val, label] of [['paired', 'Fijo (PC → Asesor)'], ['dynamic_pool', 'Pool dinámico (futuro)']]) {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = label;
        if (row.assignmentMode === val) opt.selected = true;
        sel.appendChild(opt);
      }
      sel.addEventListener('change', () => { row.assignmentMode = sel.value; });
      modeTd.appendChild(sel);
      tr.appendChild(modeTd);

      const delTd = document.createElement('td');
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-ghost btn-sm';
      delBtn.textContent = 'Quitar';
      delBtn.addEventListener('click', () => {
        artQueueDraftMappings.splice(idx, 1);
        renderArtPcMappings(artQueueDraftMappings);
      });
      delTd.appendChild(delBtn);
      tr.appendChild(delTd);

      frag.appendChild(tr);
    });
    els.artPcMapRows.replaceChildren(frag);
  }

  function populateDynamicArtFilter(selectEl, defaultLabel, values) {
    if (!selectEl) return;
    const prev = selectEl.value;
    const frag = document.createDocumentFragment();
    const first = document.createElement('option');
    first.value = '';
    first.textContent = defaultLabel;
    frag.appendChild(first);
    for (const v of values) {
      const opt = document.createElement('option');
      opt.value = v;
      opt.textContent = v;
      frag.appendChild(opt);
    }
    selectEl.replaceChildren(frag);
    if (values.includes(prev)) selectEl.value = prev;
  }

  const INK_BASE_RATE_ML_SQM = Object.freeze({
    EC: 9.0,
    LC: 10.5,
    LT: 12.5,
    BL: 14.5,
    VN: 11.5,
    VM: 10.5,
    TL: 11.0,
    DTF: 15.0,
    SUB: 9.5,
    OTRO: 10.5,
  });
  const artInkCanvasCache = new Map();
  let sharedInkCanvas = null;
  let sharedInkCtx = null;

  function resolveArtInkMaterialCode(raw) {
    const s = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9]+/g, '');
    for (const key of ['VN', 'VM', 'EC', 'LC', 'LT', 'BL', 'TL', 'DTF', 'SUB']) {
      if (s.startsWith(key)) return key;
    }
    return 'OTRO';
  }

  function resolveArtInkEstimate(item) {
    if (item?.tiffMeta?.inkEstimate && Number.isFinite(Number(item.tiffMeta.inkEstimate.mlPerSqm))) {
      return item.tiffMeta.inkEstimate;
    }
    const key = String(item?.fileKey || item?.id || item?.fileName || '').trim();
    return key ? (artInkCanvasCache.get(key) || null) : null;
  }

  function srgbToLinear(v) {
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }

  function estimateInkFromLoadedImg(imgEl, item) {
    const existing = resolveArtInkEstimate(item);
    if (existing) return existing;
    const key = String(item?.fileKey || item?.id || item?.fileName || '').trim();
    const INK_SIZE = 64;
    try {
      if (!sharedInkCanvas) {
        sharedInkCanvas = document.createElement('canvas');
        sharedInkCanvas.width = INK_SIZE;
        sharedInkCanvas.height = INK_SIZE;
        sharedInkCtx = sharedInkCanvas.getContext('2d', { willReadFrequently: true });
      }
      if (!sharedInkCtx) return null;
      sharedInkCtx.clearRect(0, 0, INK_SIZE, INK_SIZE);
      sharedInkCtx.drawImage(imgEl, 0, 0, INK_SIZE, INK_SIZE);
      const imgData = sharedInkCtx.getImageData(0, 0, INK_SIZE, INK_SIZE).data;
      let sumC = 0;
      let sumM = 0;
      let sumY = 0;
      let sumK = 0;
      let weightedPixels = 0;
      const gcr = 0.72;
      for (let i = 0; i < imgData.length; i += 4) {
        const a = imgData[i + 3] / 255;
        // Skip transparent pixels so PNG/WebP backgrounds are never counted as black ink
        if (a < 0.06) continue;
        const nr = srgbToLinear(imgData[i] / 255);
        const ng = srgbToLinear(imgData[i + 1] / 255);
        const nb = srgbToLinear(imgData[i + 2] / 255);
        weightedPixels += a;
        const kRaw = 1 - Math.max(nr, ng, nb);
        if (kRaw >= 0.999) {
          sumK += a;
          continue;
        }
        const c0 = 1 - nr;
        const m0 = 1 - ng;
        const y0 = 1 - nb;
        const minCmy = Math.min(c0, m0, y0);
        const adaptiveGcr = minCmy > 0.65 ? Math.min(0.88, gcr + 0.12) : gcr;
        const k = Math.max(0, Math.min(1, minCmy * adaptiveGcr));
        sumC += Math.max(0, c0 - k) * a;
        sumM += Math.max(0, m0 - k) * a;
        sumY += Math.max(0, y0 - k) * a;
        sumK += k * a;
      }
      const denom = Math.max(1, weightedPixels);
      const totalGrid = INK_SIZE * INK_SIZE;
      const opacityRatio = Math.min(1, weightedPixels / totalGrid);
      const matCode = resolveArtInkMaterialCode(item?.materialCode);
      const tacCap = matCode === 'EC' ? 240 : (matCode === 'BL' ? 320 : 280);

      let cPct = Number(((sumC / denom) * 100 * opacityRatio).toFixed(1));
      let mPct = Number(((sumM / denom) * 100 * opacityRatio).toFixed(1));
      let yPct = Number(((sumY / denom) * 100 * opacityRatio).toFixed(1));
      let kPct = Number(((sumK / denom) * 100 * opacityRatio).toFixed(1));
      let totalCoveragePct = cPct + mPct + yPct + kPct;
      if (totalCoveragePct > tacCap) {
        const scale = tacCap / totalCoveragePct;
        cPct = Number((cPct * scale).toFixed(1));
        mPct = Number((mPct * scale).toFixed(1));
        yPct = Number((yPct * scale).toFixed(1));
        kPct = Number((kPct * scale).toFixed(1));
        totalCoveragePct = tacCap;
      }
      totalCoveragePct = Number(totalCoveragePct.toFixed(1));

      const baseRate = INK_BASE_RATE_ML_SQM[matCode] || INK_BASE_RATE_ML_SQM.OTRO;
      const doubleInkMult = (item?.isDoubleInk || matCode === 'BL') ? 1.65 : 1.0;
      const mlPerSqm = Number((((totalCoveragePct / 100) * baseRate) * doubleInkMult).toFixed(2));
      const sqm = Math.max(0, Number(item?.totalSqm) || 0);
      const totalMl = Number((mlPerSqm * sqm).toFixed(1));
      const covSum = Math.max(0.1, cPct + mPct + yPct + kPct);
      const cMl = Number(((totalMl * cPct) / covSum).toFixed(1));
      const mMl = Number(((totalMl * mPct) / covSum).toFixed(1));
      const yMl = Number(((totalMl * yPct) / covSum).toFixed(1));
      const kMl = Number(((totalMl * kPct) / covSum).toFixed(1));
      const wMl = matCode === 'DTF' ? Number((sqm * opacityRatio * 8.5).toFixed(1)) : 0;
      const totalWithWhiteMl = Number((totalMl + wMl).toFixed(1));
      const estimatedCostUsd = Number(((totalWithWhiteMl / 1000) * 32.0).toFixed(2));

      const chanEntries = [
        ['C', cPct, cMl],
        ['M', mPct, mMl],
        ['Y', yPct, yMl],
        ['K', kPct, kMl],
      ].sort((a, b) => b[1] - a[1]);
      const dominantChannel = chanEntries[0][1] >= 60 || chanEntries[0][2] >= 80 ? chanEntries[0][0] : '';

      const result = {
        materialCode: matCode,
        cPct,
        mPct,
        yPct,
        kPct,
        cMl,
        mMl,
        yMl,
        kMl,
        wMl,
        totalCoveragePct,
        mlPerSqm,
        totalSqm: Number(sqm.toFixed(4)),
        totalMl: totalWithWhiteMl,
        estimatedCostUsd,
        dominantChannel,
        source: 'canvas_srgb_gcr_v2',
      };
      if (key) {
        if (artInkCanvasCache.size >= 400) {
          const oldest = artInkCanvasCache.keys().next().value;
          if (oldest) artInkCanvasCache.delete(oldest);
        }
        artInkCanvasCache.set(key, result);
      }
      return result;
    } catch {
      return null;
    }
  }

  function renderInkEstimateContent(box, ink) {
    if (!box || !ink) return;
    const sum = Math.max(0.1, Number(ink.cPct || 0) + Number(ink.mPct || 0) + Number(ink.yPct || 0) + Number(ink.kPct || 0));
    const bar = document.createElement('div');
    bar.className = 'art-ink-bar';
    for (const [cls, val] of [
      ['is-c', ink.cPct],
      ['is-m', ink.mPct],
      ['is-y', ink.yPct],
      ['is-k', ink.kPct],
    ]) {
      if (!(val > 0)) continue;
      const seg = document.createElement('span');
      seg.className = `art-ink-seg ${cls}`;
      seg.style.width = `${((val / sum) * 100).toFixed(1)}%`;
      bar.appendChild(seg);
    }
    const label = document.createElement('div');
    label.className = 'art-ink-meta';
    const volText = Number(ink.totalSqm) > 0 && Number(ink.totalMl) > 0
      ? `💧 ~${ink.totalMl} ml (${ink.mlPerSqm} ml/m²)`
      : `💧 ${ink.mlPerSqm} ml/m²`;
    const costText = Number(ink.estimatedCostUsd) > 0 ? ` · ~$${ink.estimatedCostUsd.toFixed(2)}` : '';
    const whiteText = Number(ink.wMl) > 0 ? ` W${ink.wMl}ml` : '';
    const domText = ink.dominantChannel ? ` ⚠Alto ${ink.dominantChannel}` : '';
    label.textContent = `${volText}${costText} · C${ink.cPct}% M${ink.mPct}% Y${ink.yPct}% K${ink.kPct}%${whiteText}${domText}`;
    const mlDetail = Number(ink.totalMl) > 0
      ? `\nDesglose exacto: C ${ink.cMl ?? 0}ml · M ${ink.mMl ?? 0}ml · Y ${ink.yMl ?? 0}ml · K ${ink.kMl ?? 0}ml${Number(ink.wMl) > 0 ? ` · W ${ink.wMl}ml` : ''}`
      : '';
    box.title = `Consumo estimado sRGB lineal (${ink.materialCode || 'OTRO'} · cobertura total ${ink.totalCoveragePct}%).${mlDetail}`;
    box.replaceChildren(bar, label);
    box.classList.remove('hidden');
  }

  function buildArtInkBox(item) {
    const box = document.createElement('div');
    box.className = 'art-ink-estimate hidden';
    const cached = resolveArtInkEstimate(item);
    if (cached) {
      renderInkEstimateContent(box, cached);
    }
    return box;
  }

  function buildArtLivePrintBox(item) {
    const lp = item?.livePrint;
    if (!lp || item?.status === 'printed') return null;
    const box = document.createElement('div');
    box.className = 'art-live-print-box';

    const head = document.createElement('div');
    head.className = 'art-live-print-head';
    const badge = document.createElement('span');
    badge.className = 'art-live-print-badge';
    badge.textContent = `🖨 Imprimiendo en ${lp.printerName || 'Impresora'}`;
    const pct = document.createElement('strong');
    pct.className = 'art-live-print-pct';
    pct.textContent = `${Number(lp.progressPercent || 0).toFixed(1)}%`;
    head.append(badge, pct);

    const track = document.createElement('div');
    track.className = 'art-live-print-bar';
    const fill = document.createElement('div');
    fill.className = 'art-live-print-fill';
    const clampedPct = Math.max(0, Math.min(100, Number(lp.progressPercent || 0)));
    fill.style.width = `${clampedPct}%`;
    track.appendChild(fill);

    const meta = document.createElement('div');
    meta.className = 'art-live-print-meta';
    const bits = [
      lp.etaText && lp.etaText !== '--' ? `Faltan ${lp.etaText}` : 'Calculando tiempo restante…',
      lp.elapsedText && lp.elapsedText !== '--' ? `Transcurrido ${lp.elapsedText}` : null,
      lp.speedMode ? `Velocidad ${lp.speedMode}` : null,
    ].filter(Boolean);
    meta.textContent = bits.join(' · ');

    box.append(head, track, meta);
    return box;
  }

  function buildArtThumbButton(item, compact = false, inkTargetBox = null) {
    const thumbBtn = document.createElement('button');
    thumbBtn.type = 'button';
    thumbBtn.className = compact ? 'art-table-thumb' : 'art-thumb-btn';
    const primarySrc = rememberArtThumb(item) || item.thumbDataUrl || item.thumbUrl || '';
    if (primarySrc) {
      const img = document.createElement('img');
      if (!compact) img.className = 'art-thumb-img';
      if (!primarySrc.startsWith('data:')) img.crossOrigin = 'anonymous';
      img.src = primarySrc;
      img.alt = item.jobTitle || item.fileName;
      img.loading = 'lazy';
      img.decoding = 'async';
      img.addEventListener('load', () => {
        if (inkTargetBox && !resolveArtInkEstimate(item)) {
          const runInkEst = () => {
            if (!inkTargetBox.isConnected) return;
            const est = estimateInkFromLoadedImg(img, item);
            if (est) renderInkEstimateContent(inkTargetBox, est);
          };
          if (typeof window.requestIdleCallback === 'function') {
            window.requestIdleCallback(runInkEst, { timeout: 600 });
          } else {
            setTimeout(runInkEst, 24);
          }
        }
      });
      img.addEventListener('error', () => {
        const altSrc = img.src === item.thumbDataUrl ? item.thumbUrl : item.thumbDataUrl;
        if (altSrc && img.src !== altSrc) {
          if (altSrc.startsWith('data:')) img.removeAttribute('crossorigin');
          else img.crossOrigin = 'anonymous';
          img.src = altSrc;
          return;
        }
        img.remove();
        thumbBtn.classList.add('is-failed');
        thumbBtn.textContent = item.ext?.toUpperCase() || 'Sin vista';
      });
      thumbBtn.appendChild(img);
      thumbBtn.addEventListener('click', () => openArtPreviewModal(item));
    } else {
      thumbBtn.classList.toggle('is-failed', item.status === 'failed');
      thumbBtn.textContent = item.status === 'processing'
        ? (compact ? 'WebP…' : `Generando WebP en ${item.workerHostname || 'equipo'}…`)
        : item.status === 'failed'
          ? (compact ? 'Error' : `Error lectura (${item.ext?.toUpperCase() || 'ARCHIVO'})`)
          : item.ext?.toUpperCase() || 'Sin vista';
      if (item.lastError) thumbBtn.title = item.lastError;
    }
    return thumbBtn;
  }

  function buildArtWhatsAppUrl(phone, item) {
    const digits = String(phone || '').replace(/[^\d]/g, '');
    if (!digits) return '';
    const e164 = digits.startsWith('0') && digits.length === 10
      ? `593${digits.slice(1)}`
      : (digits.length === 9 ? `593${digits}` : digits);
    const msg = encodeURIComponent(
      `Hola ${item.customerName || ''}, te saludamos de Visual Corp sobre tu orden ${item.orderCode || item.jobTitle || ''}.`
    );
    return `https://wa.me/${e164}?text=${msg}`;
  }

  function buildArtTagsRow(item) {
    const tagsRow = document.createElement('div');
    tagsRow.className = 'art-tags-row';
    const addPill = (text, cls = '') => {
      if (!text) return null;
      const t = document.createElement('span');
      t.className = cls ? `art-tag-pill ${cls}` : 'art-tag-pill';
      t.textContent = text;
      tagsRow.appendChild(t);
      return t;
    };

    if (item.status === 'printed') {
      addPill(item.printedFolder ? `Impreso · ${item.printedFolder}` : 'Impreso', 'is-printed');
      if (item.actualPrintDuration?.elapsedText) {
        const durPill = addPill(`⏱ Impr. en ${item.actualPrintDuration.elapsedText}`, 'pill-cyan');
        if (durPill && item.actualPrintDuration.printerName) {
          durPill.title = `Impreso en ${item.actualPrintDuration.printerName}${item.actualPrintDuration.effectiveSqmPerHour ? ` (${item.actualPrintDuration.effectiveSqmPerHour} m²/h)` : ''}`;
        }
      }
    } else if (item.livePrint) {
      addPill(`🖨 ${item.livePrint.printerName || 'Imprimiendo'} · ${Number(item.livePrint.progressPercent || 0).toFixed(1)}%`, 'is-printing');
    } else if (item.isUrgent) {
      addPill('URGENTE', 'is-urgent');
    } else if (item.agingLevel === 'overdue') {
      addPill(`Rezagado · ${item.waitingLabel || '+24h'}`, 'is-urgent');
    } else if (item.agingLevel === 'critical' || item.agingLevel === 'attention') {
      addPill(`Esperando · ${item.waitingLabel}`, 'is-overdue');
    }

    if (item.status !== 'printed' && !item.livePrint && item.printTimeForecast?.estimatedText) {
      const fc = item.printTimeForecast;
      const estPill = addPill(`⏱ Est. ${fc.estimatedText}`, 'is-forecast');
      if (estPill) {
        estPill.title = `Estimación inicial (${fc.sqmPerHour} m²/h · ${fc.learnedSamples > 0 ? `entrenado con ${fc.learnedSamples} sesiones` : 'prior por material'})`;
      }
    }

    if (item.sentToRip) {
      const ripPill = addPill(`Enviado a RIP${item.ripPrnName ? ` · ${item.ripPrnName}` : ''}`, 'pill-rip-sent');
      if (ripPill && item.ripPrnModifiedAt) {
        ripPill.title = `Archivo .prn detectado: ${item.ripPrnName || ''} (${observedDate(item.ripPrnModifiedAt)})`;
      }
    }

    if (item.orderCode) {
      const codePill = addPill(`#${item.orderCode}`, 'is-pos-order');
      if (codePill) {
        codePill.title = 'Clic para copiar código de orden POS';
        codePill.addEventListener('click', async () => {
          await window.letopBridge?.copyText?.(item.orderCode);
          showToast(`Código ${item.orderCode} copiado.`, 'success');
        });
      }
    }
    if (item.customerName) {
      addPill(`Cliente: ${item.customerName}`);
    }
    if (item.paymentStatus === 'paid') {
      addPill('POS Pagado', 'is-pos-paid');
    } else if (item.paymentStatus === 'partial') {
      addPill(`Abono · Debe $${Number(item.saleBalance || 0).toFixed(2)}`, 'is-pos-partial');
    } else if (item.paymentStatus === 'unpaid') {
      addPill(`Sin abono · $${Number(item.saleBalance || 0).toFixed(2)}`, 'is-pos-unpaid');
    }

    if (item.materialLabel || item.materialCode) {
      const code = String(item.materialCode || '').toUpperCase().replace(/_/g, ' ');
      addPill(code && item.materialLabel ? `${code} · ${item.materialLabel}` : (item.materialLabel || code), 'is-material');
    }
    if (item.advisorName) addPill(`Asesor: ${item.advisorName}`, 'is-advisor');
    const safeDesigner = cleanDesignerText(item.designerName);
    if (safeDesigner) addPill(`Diseño: ${safeDesigner}`);
    if (item.deliveryTimeText) addPill(`Entrega: ${item.deliveryTimeText}`, 'is-time');
    const slaInfo = window.vcArtQueuePro?.evaluateArtDeliverySla ? window.vcArtQueuePro.evaluateArtDeliverySla(item) : null;
    if (slaInfo) {
      addPill(slaInfo.label, `is-sla-${slaInfo.level}`);
    }
    const reviewInfo = window.vcArtQueuePro?.getArtReviewState ? window.vcArtQueuePro.getArtReviewState(item) : { status: 'none', reason: '', notes: [] };
    if (reviewInfo.status === 'approved') {
      addPill('✓ Aprobado', 'is-review-approved');
    } else if (reviewInfo.status === 'rejected') {
      addPill(reviewInfo.reason ? `↩ Devuelto: ${reviewInfo.reason}` : '↩ Devuelto a Diseño', 'is-review-rejected');
    }
    for (const ft of Array.isArray(item.finishTags) ? item.finishTags.slice(0, 3) : []) {
      addPill(ft, 'is-finish');
    }
    if (item.tiffMeta?.colorSpace || item.tiffMeta?.dpiX) {
      addPill([item.tiffMeta.colorSpace, item.tiffMeta.dpiX ? `${item.tiffMeta.dpiX} DPI` : null].filter(Boolean).join(' · '));
    }
    for (const warn of Array.isArray(item.preflightWarnings) ? item.preflightWarnings.slice(0, 3) : []) {
      addPill(`⚠ ${warn}`, 'is-preflight-warn');
    }
    return tagsRow;
  }

  function renderArtAlertsBar(items, notifications) {
    if (!els.artQueueAlertsBar) return;
    const pendingItems = items.filter((i) => i.status !== 'printed' && i.status !== 'archived');
    const urgentOrOverdue = pendingItems.filter(
      (i) => i.isUrgent || i.agingLevel === 'overdue' || i.agingLevel === 'critical'
    );
    const unreadNotifs = (Array.isArray(notifications) ? notifications : []).filter((n) => !n.read_at);

    if (!urgentOrOverdue.length && !unreadNotifs.length) {
      els.artQueueAlertsBar.classList.add('hidden');
      els.artQueueAlertsBar.replaceChildren();
      return;
    }

    const head = document.createElement('div');
    head.className = 'art-alerts-head';
    const title = document.createElement('strong');
    title.textContent = `Alertas de cola e impresiones (${urgentOrOverdue.length} urgentes/esperando · ${unreadNotifs.length} avisos nuevos)`;
    head.appendChild(title);

    const headActions = document.createElement('div');
    headActions.className = 'art-alerts-head-actions';

    if (unreadNotifs.length && window.letopBridge?.markArtNotificationsRead) {
      const markBtn = document.createElement('button');
      markBtn.type = 'button';
      markBtn.className = 'btn btn-ghost btn-sm';
      markBtn.textContent = 'Marcar avisos leídos';
      markBtn.addEventListener('click', async () => {
        await window.letopBridge.markArtNotificationsRead(unreadNotifs.map((n) => n.id));
        void refreshArtQueue({ scanNow: false });
      });
      headActions.appendChild(markBtn);
    }

    let isCollapsed = false;
    try {
      isCollapsed = localStorage.getItem('vc_art_alerts_collapsed') === '1';
    } catch {
      isCollapsed = false;
    }

    const collapseBtn = document.createElement('button');
    collapseBtn.type = 'button';
    collapseBtn.className = 'btn btn-ghost btn-sm';
    collapseBtn.setAttribute('aria-expanded', String(!isCollapsed));
    collapseBtn.textContent = isCollapsed ? 'Expandir ▸' : 'Minimizar ▾';
    headActions.appendChild(collapseBtn);
    head.appendChild(headActions);

    const list = document.createElement('div');
    list.className = isCollapsed ? 'art-alerts-list hidden' : 'art-alerts-list';
    for (const u of urgentOrOverdue.slice(0, 5)) {
      const chip = document.createElement('span');
      chip.className = 'art-alert-chip';
      const prefix = u.isUrgent ? 'URGENTE' : `Esperando ${u.waitingLabel || '+4h'}`;
      chip.textContent = `${prefix}: ${u.jobTitle || u.fileName}${u.advisorName ? ` (${u.advisorName})` : ''}`;
      list.appendChild(chip);
    }
    for (const n of unreadNotifs.slice(0, 4)) {
      const chip = document.createElement('span');
      chip.className = 'art-alert-chip';
      chip.textContent = `${n.title}: ${n.message}`;
      list.appendChild(chip);
    }

    collapseBtn.addEventListener('click', () => {
      isCollapsed = !isCollapsed;
      try {
        localStorage.setItem('vc_art_alerts_collapsed', isCollapsed ? '1' : '0');
      } catch {
        // Ignore storage restrictions
      }
      list.classList.toggle('hidden', isCollapsed);
      collapseBtn.setAttribute('aria-expanded', String(!isCollapsed));
      collapseBtn.textContent = isCollapsed ? 'Expandir ▸' : 'Minimizar ▾';
    });

    els.artQueueAlertsBar.replaceChildren(head, list);
    els.artQueueAlertsBar.classList.remove('hidden');
  }

  function groupArtItems(items, groupBy) {
    if (!groupBy || groupBy === 'none') {
      return [{ label: '', items }];
    }
    const groups = new Map();
    const resolveKey = (item) => {
      if (groupBy === 'material') {
        return item.materialLabel || item.materialCode?.toUpperCase() || 'Material sin especificar';
      }
      if (groupBy === 'advisor') {
        return item.advisorName ? `Asesor: ${item.advisorName}` : 'Sin asesor asignado';
      }
      if (groupBy === 'designer') {
        const safeDes = cleanDesignerText(item.designerName);
        return safeDes ? `Diseño: ${safeDes}` : 'Sin diseñador';
      }
      if (groupBy === 'urgency') {
        if (item.status === 'printed') return 'Ya impresos (últimos 7 días)';
        if (item.isUrgent) return 'URGENTES';
        if (item.agingLevel === 'overdue') return 'Rezagados (+24 horas esperando)';
        if (item.agingLevel === 'critical' || item.agingLevel === 'attention') return 'Con demora (+2 horas)';
        return 'Cola normal';
      }
      if (groupBy === 'date') {
        return item.status === 'printed'
          ? `Impreso: ${String(item.printedAt || item.queueDate || '').slice(0, 10) || 'Reciente'}`
          : `Fecha: ${item.queueDate || String(item.detectedAt || '').slice(0, 10) || 'Hoy'}`;
      }
      return 'Todos';
    };

    for (const item of items) {
      const key = resolveKey(item);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    }
    return Array.from(groups.entries()).map(([label, list]) => ({ label, items: list }));
  }

  function renderArtCards(container, list) {
    const grid = document.createElement('div');
    grid.className = 'art-queue-grid';
    list.forEach((item, cardIdx) => {
      const card = document.createElement('article');
      card.className = 'art-card';
      const selKey = getArtSelectionKey(item);
      if (selKey && selectedArtKeys.has(selKey)) card.classList.add('is-selected');
      if (cardIdx < 10) card.style.setProperty('--stagger-i', String(cardIdx));
      if (item.isUrgent && item.status !== 'printed') card.classList.add('is-urgent');
      if (item.livePrint && item.status !== 'printed') card.classList.add('is-printing');
      if (item.status === 'printed') card.classList.add('is-printed');
      const cardReview = window.vcArtQueuePro?.getArtReviewState ? window.vcArtQueuePro.getArtReviewState(item) : { status: 'none', reason: '', notes: [] };
      if (cardReview.status === 'approved') card.classList.add('is-art-approved');
      else if (cardReview.status === 'rejected') card.classList.add('is-art-rejected');

      if (selKey) {
        const selLabel = document.createElement('label');
        selLabel.className = 'art-card-select-wrap';
        selLabel.title = 'Seleccionar para lote / WhatsApp / Rollo 2D';
        const selChk = document.createElement('input');
        selChk.type = 'checkbox';
        selChk.className = 'art-card-select-check';
        selChk.checked = selectedArtKeys.has(selKey);
        selChk.addEventListener('change', () => {
          if (selChk.checked) selectedArtKeys.add(selKey);
          else selectedArtKeys.delete(selKey);
          card.classList.toggle('is-selected', selChk.checked);
          updateArtBatchDock();
        });
        selLabel.appendChild(selChk);
        card.appendChild(selLabel);
      }

      const inkBox = buildArtInkBox(item);
      card.appendChild(buildArtThumbButton(item, false, inkBox));

      const title = document.createElement('h3');
      title.className = 'art-card-title';
      title.textContent = item.jobTitle || item.fileName;
      title.title = item.fileName;
      card.appendChild(title);

      const livePrintEl = buildArtLivePrintBox(item);
      if (livePrintEl) card.appendChild(livePrintEl);

      const sub = document.createElement('div');
      sub.className = 'art-card-sub';
      const timeRef = item.status === 'printed'
        ? `Impr. ${formatArtDateShort(item.printedAt || item.detectedAt)}`
        : `Llegó ${formatArtDateShort(item.detectedAt)}`;
      const metaBits = [
        timeRef,
        formatBytesCompact(item.sizeBytes),
        item.widthCm && item.heightCm ? `${item.widthCm}×${item.heightCm} cm` : null,
        item.copies > 1 ? `${item.copies}V` : null,
        item.totalSqm ? `${item.totalSqm} m²` : null,
      ].filter(Boolean);
      sub.textContent = metaBits.join(' · ');
      card.appendChild(sub);

      card.appendChild(inkBox);
      card.appendChild(buildArtTagsRow(item));

      if (cardReview.notes.length > 0) {
        const lastNote = cardReview.notes[cardReview.notes.length - 1];
        const notePrev = document.createElement('div');
        notePrev.className = 'art-card-note-preview';
        notePrev.textContent = `💬 ${lastNote.text}`;
        notePrev.title = `${lastNote.author || 'Equipo'}: ${lastNote.text}`;
        card.appendChild(notePrev);
      }

      const dupKey = String(item.id || item.fileKey || item.fileName || '');
      const dupInfo = item.status !== 'printed' && dupKey ? latestDuplicateMap[dupKey] : null;
      const costInfo = window.vcProdIntel?.computeJobProductionCost
        ? window.vcProdIntel.computeJobProductionCost(item, { stockMap: consumablesStockMap, machineHourlyCost })
        : null;
      if (dupInfo || (costInfo?.hasConfiguredCosts && costInfo.totalCost > 0)) {
        const extraRow = document.createElement('div');
        extraRow.className = 'art-tags-row';
        if (dupInfo) {
          const dupBadge = document.createElement('span');
          dupBadge.className = 'art-tag art-dup-badge';
          dupBadge.textContent = `⚠ Posible duplicado 48h · ${dupInfo.reason}`;
          extraRow.appendChild(dupBadge);
        }
        if (costInfo?.hasConfiguredCosts && costInfo.totalCost > 0) {
          const costBadge = document.createElement('span');
          costBadge.className = 'art-tag art-cost-pill';
          const marginBit = costInfo.marginUsd !== null
            ? ` · Margen ${costInfo.marginUsd >= 0 ? `+$${costInfo.marginUsd.toFixed(2)}` : `-$${Math.abs(costInfo.marginUsd).toFixed(2)}`} (${costInfo.marginPct}%)`
            : '';
          costBadge.textContent = `Costo ~$${costInfo.totalCost.toFixed(2)}${marginBit}`;
          extraRow.appendChild(costBadge);
        }
        card.appendChild(extraRow);
      }

      if (item.status === 'failed' && item.lastError) {
        const errHint = document.createElement('small');
        errHint.className = 'art-card-error';
        errHint.textContent = item.lastError;
        card.appendChild(errHint);
      }

      const actions = document.createElement('div');
      actions.className = 'art-card-actions';
      const originLabel = document.createElement('span');
      originLabel.className = 'meta-muted';
      originLabel.textContent = item.workerHostname
        ? `WebP: ${item.workerHostname}`
        : (item.sourceHostname ? `Origen: ${item.sourceHostname}` : '');
      actions.appendChild(originLabel);

      if ((!item.thumbUrl && !item.thumbDataUrl || item.status === 'failed') && item.id && window.letopBridge?.retryArtQueueJob) {
        const retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'btn btn-cyan btn-sm';
        retryBtn.textContent = 'Regenerar';
        retryBtn.addEventListener('click', async () => {
          retryBtn.disabled = true;
          retryBtn.textContent = 'Reencolando…';
          const res = await window.letopBridge.retryArtQueueJob(item.id).catch(() => null);
          if (res?.items) renderArtQueueView(res);
          else showToast(res?.message || 'No se pudo reintentar el archivo.', 'error');
        });
        actions.appendChild(retryBtn);
      }

      if (item.customerPhone && window.letopBridge?.openExternal) {
        const waBtn = document.createElement('button');
        waBtn.type = 'button';
        waBtn.className = 'btn btn-ghost btn-sm';
        waBtn.textContent = 'WhatsApp';
        waBtn.addEventListener('click', () => {
          const waUrl = buildArtWhatsAppUrl(item.customerPhone, item);
          if (waUrl) void window.letopBridge.openExternal(waUrl);
        });
        actions.appendChild(waBtn);
      }

      const btnGroup = document.createElement('div');
      btnGroup.className = 'art-card-action-btns';

      if (item.status === 'printed') {
        const notifyBtn = document.createElement('button');
        notifyBtn.type = 'button';
        notifyBtn.className = 'btn btn-ghost btn-sm';
        notifyBtn.textContent = '📲 Avisar listo';
        notifyBtn.title = 'Copiar mensaje de entrega y abrir WhatsApp si hay teléfono';
        notifyBtn.addEventListener('click', () => void notifyArtReady(item));
        btnGroup.appendChild(notifyBtn);
      }

      if (Array.isArray(item.preflightWarnings) && item.preflightWarnings.length > 0) {
        const fixTiffBtn = document.createElement('button');
        fixTiffBtn.type = 'button';
        fixTiffBtn.className = 'btn btn-cyan btn-sm';
        fixTiffBtn.textContent = '⚡ Estudio TIFF';
        fixTiffBtn.title = 'Corregir CMYK / DPI / Tamaño en Estudio TIFF';
        fixTiffBtn.addEventListener('click', () => { void handoffArtItemToTool(item, 'tiff-studio'); });
        btnGroup.appendChild(fixTiffBtn);
      }

      if (item.status !== 'printed') {
        const approveBtn = document.createElement('button');
        approveBtn.type = 'button';
        approveBtn.className = cardReview.status === 'approved' ? 'btn btn-success btn-sm' : 'btn btn-ghost btn-sm';
        approveBtn.textContent = cardReview.status === 'approved' ? '✓ Aprobado' : '✓ Aprobar';
        approveBtn.title = cardReview.status === 'approved' ? 'Quitar aprobación' : 'Marcar como listo para imprimir';
        approveBtn.addEventListener('click', async () => {
          const nextStatus = cardReview.status === 'approved' ? 'none' : 'approved';
          const res = await window.letopBridge?.updateArtReview?.({
            id: item.id || '',
            fileKey: item.fileKey || '',
            action: 'status',
            status: nextStatus,
          });
          if (res?.ok) {
            showToast(nextStatus === 'approved' ? 'Arte aprobado para impresión.' : 'Aprobación removida.', 'success');
          } else {
            showToast(res?.message || 'No se pudo actualizar el estado.', 'error');
          }
        });
        btnGroup.appendChild(approveBtn);
      }

      const reviewNotesBtn = document.createElement('button');
      reviewNotesBtn.type = 'button';
      reviewNotesBtn.className = cardReview.status === 'rejected' ? 'btn btn-danger-outline btn-sm' : 'btn btn-ghost btn-sm';
      reviewNotesBtn.textContent = cardReview.notes.length > 0 ? `💬 Notas (${cardReview.notes.length})` : '↩ Revisar / Notas';
      reviewNotesBtn.title = 'Devolver a Diseño con motivo o agregar notas rápidas';
      reviewNotesBtn.addEventListener('click', () => openArtReviewModal(item));
      btnGroup.appendChild(reviewNotesBtn);

      const copyWaBtn = document.createElement('button');
      copyWaBtn.type = 'button';
      copyWaBtn.className = 'btn btn-ghost btn-sm';
      copyWaBtn.textContent = '📋 WhatsApp';
      copyWaBtn.title = 'Copiar ficha lista para WhatsApp';
      copyWaBtn.addEventListener('click', () => {
        const txt = window.vcArtQueuePro?.formatArtWhatsappCard
          ? window.vcArtQueuePro.formatArtWhatsappCard(item)
          : `${item.jobTitle || item.fileName}`;
        void copyArtSummaryText(txt, 'Ficha copiada para WhatsApp.');
      });
      btnGroup.appendChild(copyWaBtn);

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'btn btn-ghost btn-sm';
      openBtn.textContent = 'Abrir ubicación';
      openBtn.addEventListener('click', async () => {
        const res = await window.letopBridge.openArtFile({
          fileName: item.fileName,
          printedFolder: item.printedFolder || '',
        });
        if (!res?.ok) showToast(res?.message || 'No se pudo abrir el archivo.', 'error');
      });
      btnGroup.appendChild(openBtn);

      const renameBtn = document.createElement('button');
      renameBtn.type = 'button';
      renameBtn.className = 'btn btn-ghost btn-sm';
      renameBtn.textContent = 'Renombrar';
      renameBtn.addEventListener('click', () => openArtRenameModal(item));
      btnGroup.appendChild(renameBtn);

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'btn btn-danger-outline btn-sm';
      deleteBtn.textContent = 'Eliminar';
      deleteBtn.addEventListener('click', () => openArtDeleteModal(item));
      btnGroup.appendChild(deleteBtn);

      actions.appendChild(btnGroup);
      card.appendChild(actions);

      grid.appendChild(card);
    });
    container.appendChild(grid);
  }

  function renderArtIcons(container, list) {
    const grid = document.createElement('div');
    grid.className = 'art-queue-icons';
    for (const item of list) {
      const tile = document.createElement('article');
      tile.className = 'art-icon-tile';
      if (item.isUrgent && item.status !== 'printed') tile.classList.add('is-urgent');
      if (item.livePrint && item.status !== 'printed') tile.classList.add('is-printing');
      tile.appendChild(buildArtThumbButton(item, false));

      const name = document.createElement('strong');
      name.className = 'art-card-title';
      name.style.fontSize = '11.5px';
      name.textContent = item.jobTitle || item.fileName;
      name.title = item.fileName;
      tile.appendChild(name);

      const inkEstIcon = resolveArtInkEstimate(item);
      const meta = document.createElement('small');
      meta.className = 'art-card-sub';
      meta.textContent = [
        item.materialCode ? item.materialCode.toUpperCase().replace(/_/g, ' ') : null,
        item.widthCm && item.heightCm ? `${item.widthCm}×${item.heightCm}` : null,
        item.advisorName || null,
        item.livePrint
          ? `🖨 ${Number(item.livePrint.progressPercent || 0).toFixed(0)}%${item.livePrint.etaText && item.livePrint.etaText !== '--' ? ` (${item.livePrint.etaText})` : ''}`
          : (item.status === 'printed'
            ? (item.actualPrintDuration?.elapsedText ? `Impr. ${item.actualPrintDuration.elapsedText}` : 'Impreso')
            : (item.printTimeForecast?.estimatedText ? `Est. ${item.printTimeForecast.estimatedText}` : (item.isUrgent ? 'URGENTE' : item.waitingLabel || null))),
        inkEstIcon?.totalMl > 0 ? `💧~${inkEstIcon.totalMl}ml` : null,
      ].filter(Boolean).join(' · ');
      tile.appendChild(meta);

      const tileActions = document.createElement('div');
      tileActions.className = 'art-icon-actions';
      const tileRenameBtn = document.createElement('button');
      tileRenameBtn.type = 'button';
      tileRenameBtn.className = 'btn btn-ghost btn-sm';
      tileRenameBtn.textContent = 'Renombrar';
      tileRenameBtn.addEventListener('click', () => openArtRenameModal(item));
      tileActions.appendChild(tileRenameBtn);

      const tileDeleteBtn = document.createElement('button');
      tileDeleteBtn.type = 'button';
      tileDeleteBtn.className = 'btn btn-danger-outline btn-sm';
      tileDeleteBtn.textContent = 'Eliminar';
      tileDeleteBtn.addEventListener('click', () => openArtDeleteModal(item));
      tileActions.appendChild(tileDeleteBtn);
      tile.appendChild(tileActions);

      grid.appendChild(tile);
    }
    container.appendChild(grid);
  }

  function renderArtTable(container, list) {
    const wrap = document.createElement('div');
    wrap.className = 'table-wrap';
    const tbl = document.createElement('table');
    tbl.className = 'audit-table art-queue-table';
    tbl.innerHTML = '<thead><tr><th>Miniatura</th><th>Trabajo / Archivo</th><th>Material y Medidas</th><th>Asesor / Diseño</th><th>Estado / Espera</th><th>Acciones</th></tr></thead>';
    const tbody = document.createElement('tbody');

    for (const item of list) {
      const tr = document.createElement('tr');

      const tdThumb = document.createElement('td');
      tdThumb.appendChild(buildArtThumbButton(item, true));
      tr.appendChild(tdThumb);

      const tdJob = document.createElement('td');
      const strong = document.createElement('strong');
      strong.textContent = item.jobTitle || item.fileName;
      tdJob.appendChild(strong);
      const fname = document.createElement('div');
      fname.className = 'art-card-sub';
      fname.textContent = [
        item.orderCode ? `#${item.orderCode}` : null,
        item.customerName || null,
        item.fileName,
        formatBytesCompact(item.sizeBytes),
      ].filter(Boolean).join(' · ');
      tdJob.appendChild(fname);
      tr.appendChild(tdJob);

      const tdMat = document.createElement('td');
      tdMat.textContent = [
        item.materialLabel || item.materialCode?.toUpperCase() || 'Sin especificar',
        item.widthCm && item.heightCm ? `${item.widthCm}×${item.heightCm} cm (${item.copies || 1}V)` : null,
        item.totalSqm ? `${item.totalSqm} m²` : null,
        ...(Array.isArray(item.finishTags) ? item.finishTags : []),
      ].filter(Boolean).join(' · ');
      tr.appendChild(tdMat);

      const tdPeople = document.createElement('td');
      const safeTableDesigner = cleanDesignerText(item.designerName);
      tdPeople.textContent = [
        item.advisorName ? `Asesor: ${item.advisorName}` : 'Asesor: —',
        safeTableDesigner ? `Diseño: ${safeTableDesigner}` : null,
      ].filter(Boolean).join(' · ');
      tr.appendChild(tdPeople);

      const tdState = document.createElement('td');
      const tableInk = resolveArtInkEstimate(item);
      const inkNote = tableInk?.totalMl > 0 ? ` · 💧 ~${tableInk.totalMl} ml` : '';
      const tableSla = window.vcArtQueuePro?.evaluateArtDeliverySla ? window.vcArtQueuePro.evaluateArtDeliverySla(item) : null;
      const tableReview = window.vcArtQueuePro?.getArtReviewState ? window.vcArtQueuePro.getArtReviewState(item) : { status: 'none', notes: [] };
      const revNote = tableReview.status === 'approved' ? ' · ✅ Aprobado' : (tableReview.status === 'rejected' ? ' · ↩ Devuelto' : '');
      const slaNote = tableSla ? ` · ${tableSla.label}` : '';
      tdState.textContent = item.livePrint && item.status !== 'printed'
        ? `🖨 Imprimiendo en ${item.livePrint.printerName} (${Number(item.livePrint.progressPercent || 0).toFixed(1)}% · Faltan ${item.livePrint.etaText || '--'})${slaNote}${revNote}${inkNote}`
        : (item.status === 'printed'
          ? `Impreso ${formatArtDateShort(item.printedAt || item.detectedAt)}${item.actualPrintDuration?.elapsedText ? ` · ${item.actualPrintDuration.elapsedText}` : ''}${item.printedFolder ? ` (${item.printedFolder})` : ''}${inkNote}`
          : `${item.isUrgent ? 'URGENTE · ' : ''}Esperando ${item.waitingLabel || 'ahora'}${item.printTimeForecast?.estimatedText ? ` · Est. ${item.printTimeForecast.estimatedText}` : ''}${slaNote}${revNote}${inkNote}`);
      tr.appendChild(tdState);

      const tdAct = document.createElement('td');
      const actWrap = document.createElement('div');
      actWrap.className = 'art-table-actions';

      if (Array.isArray(item.preflightWarnings) && item.preflightWarnings.length > 0) {
        const fixTiffBtn = document.createElement('button');
        fixTiffBtn.type = 'button';
        fixTiffBtn.className = 'btn btn-cyan btn-sm';
        fixTiffBtn.textContent = '⚡ Estudio TIFF';
        fixTiffBtn.title = 'Corregir CMYK / DPI / Tamaño en Estudio TIFF';
        fixTiffBtn.addEventListener('click', () => { void handoffArtItemToTool(item, 'tiff-studio'); });
        actWrap.appendChild(fixTiffBtn);
      }

      const copyWaBtn = document.createElement('button');
      copyWaBtn.type = 'button';
      copyWaBtn.className = 'btn btn-ghost btn-sm';
      copyWaBtn.textContent = '📋 WhatsApp';
      copyWaBtn.title = 'Copiar ficha lista para WhatsApp';
      copyWaBtn.addEventListener('click', () => {
        const txt = window.vcArtQueuePro?.formatArtWhatsappCard
          ? window.vcArtQueuePro.formatArtWhatsappCard(item)
          : `${item.jobTitle || item.fileName}`;
        void copyArtSummaryText(txt, 'Ficha copiada para WhatsApp.');
      });
      btnGroup.appendChild(copyWaBtn);

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'btn btn-ghost btn-sm';
      openBtn.textContent = 'Abrir';
      openBtn.addEventListener('click', async () => {
        const res = await window.letopBridge.openArtFile({
          fileName: item.fileName,
          printedFolder: item.printedFolder || '',
        });
        if (!res?.ok) showToast(res?.message || 'No se pudo abrir.', 'error');
      });
      actWrap.appendChild(openBtn);

      const renameBtn = document.createElement('button');
      renameBtn.type = 'button';
      renameBtn.className = 'btn btn-ghost btn-sm';
      renameBtn.textContent = 'Renombrar';
      renameBtn.addEventListener('click', () => openArtRenameModal(item));
      actWrap.appendChild(renameBtn);

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'btn btn-danger-outline btn-sm';
      deleteBtn.textContent = 'Eliminar';
      deleteBtn.addEventListener('click', () => openArtDeleteModal(item));
      actWrap.appendChild(deleteBtn);

      tdAct.appendChild(actWrap);
      tr.appendChild(tdAct);

      tbody.appendChild(tr);
    }

    tbl.appendChild(tbody);
    wrap.appendChild(tbl);
    container.appendChild(wrap);
  }

  const artExplorerState = {
    relPath: '',
    parentRelPath: '',
    breadcrumbs: [{ label: 'New Artes Finales', relPath: '' }],
    entries: [],
    selected: new Set(),
    lastSelectedRel: '',
    clipboard: null,
    viewMode: 'list',
    search: '',
    sortBy: 'name',
    sortDir: 'asc',
    loading: false,
    loadedOnce: false,
    visibleLimit: 120,
    activeOpId: null,
    thumbCache: new Map(),
    thumbGenToken: 0,
    thumbObserver: null,
    previewRelPath: '',
    moveBrowseRelPath: '',
    sourceMode: 'auto',
    activeMode: 'local',
    gatewayHost: '',
  };

  function getExplorerEntryIcon(entry) {
    if (!entry) return '📄';
    if (entry.isDir) return '📁';
    const ext = String(entry.ext || '').toLowerCase();
    if (ext === '.tif' || ext === '.tiff' || ext === '.psd') return '🖼️';
    if (ext === '.png' || ext === '.jpg' || ext === '.jpeg' || ext === '.webp') return '🎨';
    if (ext === '.pdf' || ext === '.ai' || ext === '.cdr' || ext === '.eps') return '📐';
    if (ext === '.zip' || ext === '.rar' || ext === '.7z') return '🗜️';
    return '📄';
  }

  function syncArtQueueExplorerVisibility() {
    const isExplorer = activeArtScope === 'explorer';
    els.artQueueToolbar?.classList.toggle('hidden', isExplorer);
    els.artQueueViewSwitcher?.classList.toggle('hidden', isExplorer);
    els.artQueueSummaryStrip?.classList.toggle('hidden', isExplorer);
    els.artQueueGrid?.classList.toggle('hidden', isExplorer);
    els.artExplorerPane?.classList.toggle('hidden', !isExplorer);
  }

  function getSelectedExplorerEntries() {
    return artExplorerState.entries.filter((e) => artExplorerState.selected.has(e.relPath));
  }

  function isAnyModalOpen() {
    const overlays = [
      els.artPreviewModalOverlay,
      els.artRenameModalOverlay,
      els.artDeleteModalOverlay,
      els.artExplorerNewFolderModalOverlay,
      els.artExplorerMoveModalOverlay,
      els.artCacheModalOverlay,
      els.pcIdentityModalOverlay,
      els.supportModalOverlay,
      els.quickTileModalOverlay,
      els.quickQrModalOverlay,
      els.fleetEvidenceModalOverlay,
    ];
    return overlays.some((ov) => ov && !ov.classList.contains('hidden'));
  }

  function updateArtExplorerProgress(progress) {
    if (!els.artExplorerProgressBar) return;
    if (!progress || !artExplorerState.activeOpId || (progress.opId && progress.opId !== artExplorerState.activeOpId)) {
      return;
    }
    els.artExplorerProgressBar.classList.remove('hidden');
    const pct = Math.max(0, Math.min(100, Number(progress.percent || 0)));
    if (els.artExplorerProgressPct) els.artExplorerProgressPct.textContent = `${pct}%`;
    if (els.artExplorerProgressFill) els.artExplorerProgressFill.style.width = `${pct}%`;
    if (els.artExplorerProgressLabel) {
      const filePart = progress.currentFile ? `: ${progress.currentFile}` : '';
      const bytesPart = progress.totalBytes > 0
        ? ` (${formatBytesCompact(progress.bytesCopied)} / ${formatBytesCompact(progress.totalBytes)})`
        : '';
      els.artExplorerProgressLabel.textContent = `Copiando${filePart}${bytesPart}`;
    }
  }

  function hideArtExplorerProgress() {
    artExplorerState.activeOpId = null;
    els.artExplorerProgressBar?.classList.add('hidden');
    if (els.artExplorerProgressFill) els.artExplorerProgressFill.style.width = '0%';
    if (els.artExplorerProgressPct) els.artExplorerProgressPct.textContent = '0%';
  }

  function updateArtExplorerActionBar() {
    const selectedEntries = getSelectedExplorerEntries();
    const selCount = selectedEntries.length;
    const clip = artExplorerState.clipboard;
    const clipCount = Array.isArray(clip?.relPaths) ? clip.relPaths.length : 0;

    if (els.artExplorerSelectionSummary) {
      els.artExplorerSelectionSummary.textContent = selCount === 1
        ? `1 seleccionado: ${selectedEntries[0].name}`
        : `${selCount} seleccionados`;
    }
    if (els.artExplorerUpBtn) {
      els.artExplorerUpBtn.disabled = !artExplorerState.relPath || artExplorerState.loading;
    }
    if (els.artExplorerCopyBtn) els.artExplorerCopyBtn.disabled = selCount === 0;
    if (els.artExplorerCutBtn) els.artExplorerCutBtn.disabled = selCount === 0;
    if (els.artExplorerMoveBtn) els.artExplorerMoveBtn.disabled = selCount === 0;
    if (els.artExplorerRenameBtn) els.artExplorerRenameBtn.disabled = selCount !== 1;
    if (els.artExplorerDownloadBtn) {
      els.artExplorerDownloadBtn.disabled = selCount !== 1 || Boolean(selectedEntries[0]?.isDir);
    }
    if (els.artExplorerSendBlipBtn) {
      els.artExplorerSendBlipBtn.disabled = selectedEntries.filter((e) => !e.isDir).length === 0;
    }
    if (els.artExplorerOpenBtn) els.artExplorerOpenBtn.disabled = selCount !== 1;
    if (els.artExplorerDeleteBtn) els.artExplorerDeleteBtn.disabled = selCount === 0;

    if (els.artExplorerPasteBtn) {
      els.artExplorerPasteBtn.disabled = clipCount === 0 || Boolean(artExplorerState.activeOpId);
      if (clipCount > 0) {
        els.artExplorerPasteBtn.textContent = clip.mode === 'cut'
          ? `Mover aquí (${clipCount})`
          : `Pegar (${clipCount})`;
      } else {
        els.artExplorerPasteBtn.textContent = 'Pegar';
      }
    }
    if (els.artExplorerClearClipBtn) {
      els.artExplorerClearClipBtn.classList.toggle('hidden', clipCount === 0);
    }
  }

  function setExplorerThumbFromCache(imgEl, thumbKey, fallbackIcon) {
    const cached = artExplorerState.thumbCache.get(thumbKey);
    if (cached && imgEl) {
      imgEl.src = cached;
      imgEl.classList.remove('hidden');
      return true;
    }
    return false;
  }

  function cacheExplorerThumb(thumbKey, dataUrl) {
    if (!thumbKey || !dataUrl) return;
    if (artExplorerState.thumbCache.size >= 180) {
      const oldest = artExplorerState.thumbCache.keys().next().value;
      if (oldest) artExplorerState.thumbCache.delete(oldest);
    }
    artExplorerState.thumbCache.set(thumbKey, dataUrl);
  }

  async function showExplorerPreview(entry) {
    if (!els.artExplorerPreviewPanel) return;
    if (!entry || entry.isDir) {
      artExplorerState.previewRelPath = '';
      els.artExplorerPreviewPanel.classList.add('hidden');
      return;
    }
    artExplorerState.previewRelPath = entry.relPath;
    els.artExplorerPreviewPanel.classList.remove('hidden');
    if (els.artExplorerPreviewName) els.artExplorerPreviewName.textContent = entry.name;
    if (els.artExplorerPreviewMeta) {
      els.artExplorerPreviewMeta.textContent = [
        formatBytesCompact(entry.sizeBytes),
        formatArtDateShort(new Date(entry.mtimeMs).toISOString()),
      ].join(' · ');
    }
    if (!els.artExplorerPreviewBox) return;

    if (!entry.isPreviewable) {
      els.artExplorerPreviewBox.innerHTML = `<span style="font-size:40px;">${getExplorerEntryIcon(entry)}</span>`;
      return;
    }

    const thumbKey = `${entry.relPath}:${entry.sizeBytes}:${entry.mtimeMs}`;
    const cached = artExplorerState.thumbCache.get(thumbKey);
    if (cached) {
      const img = document.createElement('img');
      img.src = cached;
      img.alt = entry.name;
      els.artExplorerPreviewBox.replaceChildren(img);
      return;
    }

    els.artExplorerPreviewBox.innerHTML = '<span class="meta-muted">Cargando vista previa…</span>';
    if (!window.letopBridge?.getArtExplorerThumb) return;
    const reqToken = artExplorerState.thumbGenToken;
    const res = await window.letopBridge.getArtExplorerThumb({
      relPath: entry.relPath,
      maxWidth: 420,
      sourceMode: artExplorerState.sourceMode,
    }).catch(() => null);
    if (reqToken !== artExplorerState.thumbGenToken || artExplorerState.previewRelPath !== entry.relPath) return;
    if (res?.ok && res.dataUrl) {
      cacheExplorerThumb(thumbKey, res.dataUrl);
      const img = document.createElement('img');
      img.src = res.dataUrl;
      img.alt = entry.name;
      els.artExplorerPreviewBox.replaceChildren(img);
    } else {
      els.artExplorerPreviewBox.innerHTML = `<span class="meta-muted">${escapeHtml(res?.message || 'Sin vista previa disponible.')}</span>`;
    }
  }

  function handleExplorerRowClick(ev, entry) {
    const rel = entry.relPath;
    if (ev.shiftKey && artExplorerState.lastSelectedRel) {
      const idxA = artExplorerState.entries.findIndex((e) => e.relPath === artExplorerState.lastSelectedRel);
      const idxB = artExplorerState.entries.findIndex((e) => e.relPath === rel);
      if (idxA >= 0 && idxB >= 0) {
        const [start, end] = idxA <= idxB ? [idxA, idxB] : [idxB, idxA];
        if (!ev.ctrlKey && !ev.metaKey) artExplorerState.selected.clear();
        for (let i = start; i <= end; i += 1) {
          artExplorerState.selected.add(artExplorerState.entries[i].relPath);
        }
        renderArtExplorer();
        return;
      }
    }
    if (ev.ctrlKey || ev.metaKey) {
      if (artExplorerState.selected.has(rel)) {
        artExplorerState.selected.delete(rel);
      } else {
        artExplorerState.selected.add(rel);
      }
    } else {
      artExplorerState.selected.clear();
      artExplorerState.selected.add(rel);
    }
    artExplorerState.lastSelectedRel = rel;
    renderArtExplorer();
    if (artExplorerState.selected.size === 1) {
      void showExplorerPreview(entry);
    }
  }

  async function handleExplorerOpenEntry(entry) {
    if (!entry) return;
    if (entry.isDir) {
      await loadArtExplorerDir(entry.relPath);
      return;
    }
    if (entry.isPreviewable) {
      await showExplorerPreview(entry);
      return;
    }
    if (window.letopBridge?.openArtExplorerEntry) {
      const res = await window.letopBridge.openArtExplorerEntry({
        relPath: entry.relPath,
        mode: artExplorerState.activeMode === 'remote' ? 'open' : 'folder',
        sourceMode: artExplorerState.sourceMode,
      });
      if (!res?.ok) showToast(res?.message || 'No se pudo abrir en Windows.', 'error');
    }
  }

  function renderArtExplorerBreadcrumbs() {
    if (!els.artExplorerBreadcrumbs) return;
    const frag = document.createDocumentFragment();
    const crumbs = Array.isArray(artExplorerState.breadcrumbs) ? artExplorerState.breadcrumbs : [];
    crumbs.forEach((crumb, idx) => {
      if (idx > 0) {
        const sep = document.createElement('span');
        sep.className = 'art-explorer-crumb-sep';
        sep.textContent = '›';
        frag.appendChild(sep);
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `art-explorer-crumb${idx === crumbs.length - 1 ? ' is-current' : ''}`;
      btn.textContent = crumb.label;
      btn.title = crumb.relPath || 'New Artes Finales';
      btn.addEventListener('click', () => {
        if (crumb.relPath !== artExplorerState.relPath) {
          void loadArtExplorerDir(crumb.relPath);
        }
      });
      frag.appendChild(btn);
    });
    els.artExplorerBreadcrumbs.replaceChildren(frag);
  }

  function renderArtExplorer() {
    if (!els.artExplorerBody) return;
    renderArtExplorerBreadcrumbs();
    updateArtExplorerActionBar();

    for (const btn of els.artExplorerViewBtns || []) {
      btn.classList.toggle('is-active', btn.dataset.explorerView === artExplorerState.viewMode);
    }

    if (artExplorerState.thumbObserver) {
      artExplorerState.thumbObserver.disconnect();
      artExplorerState.thumbObserver = null;
    }

    if (artExplorerState.loading && !artExplorerState.entries.length) {
      els.artExplorerBody.innerHTML = '<div class="empty-box">Cargando carpeta…</div>';
      return;
    }

    const entries = artExplorerState.entries;
    if (!entries.length) {
      els.artExplorerBody.innerHTML = '<div class="empty-box">Esta carpeta está vacía o ningún archivo coincide con el filtro.</div>';
      return;
    }

    const cutSet = new Set(
      artExplorerState.clipboard?.mode === 'cut' ? (artExplorerState.clipboard.relPaths || []) : []
    );
    const visibleEntries = entries.slice(0, artExplorerState.visibleLimit);
    const frag = document.createDocumentFragment();

    if (artExplorerState.viewMode === 'icons') {
      const grid = document.createElement('div');
      grid.className = 'art-explorer-icons-grid';
      const token = artExplorerState.thumbGenToken;
      const toObserve = [];

      for (const entry of visibleEntries) {
        const tile = document.createElement('div');
        tile.className = 'art-explorer-tile';
        if (artExplorerState.selected.has(entry.relPath)) tile.classList.add('is-selected');
        if (cutSet.has(entry.relPath)) tile.classList.add('is-cut');

        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'art-explorer-tile-thumb';
        const iconSpan = document.createElement('span');
        iconSpan.textContent = getExplorerEntryIcon(entry);
        thumbWrap.appendChild(iconSpan);

        if (entry.isPreviewable) {
          const thumbKey = `${entry.relPath}:${entry.sizeBytes}:${entry.mtimeMs}`;
          const img = document.createElement('img');
          img.alt = entry.name;
          img.className = 'hidden';
          if (setExplorerThumbFromCache(img, thumbKey)) {
            iconSpan.classList.add('hidden');
          } else {
            img.dataset.relPath = entry.relPath;
            img.dataset.thumbKey = thumbKey;
            toObserve.push({ img, iconSpan });
          }
          thumbWrap.appendChild(img);
        }

        const nameEl = document.createElement('div');
        nameEl.className = 'art-explorer-tile-name';
        nameEl.textContent = entry.name;
        nameEl.title = entry.name;

        const metaEl = document.createElement('small');
        metaEl.className = 'meta-muted';
        metaEl.textContent = entry.isDir ? 'Carpeta' : formatBytesCompact(entry.sizeBytes);

        tile.append(thumbWrap, nameEl, metaEl);
        tile.addEventListener('click', (ev) => handleExplorerRowClick(ev, entry));
        tile.addEventListener('dblclick', () => { void handleExplorerOpenEntry(entry); });
        grid.appendChild(tile);
      }

      frag.appendChild(grid);

      if (toObserve.length && typeof IntersectionObserver === 'function' && window.letopBridge?.getArtExplorerThumb) {
        const itemByImg = new Map(toObserve.map((o) => [o.img, o]));
        const observer = new IntersectionObserver((obsEntries) => {
          for (const obs of obsEntries) {
            if (!obs.isIntersecting) continue;
            const img = obs.target;
            observer.unobserve(img);
            const info = itemByImg.get(img);
            if (!info || token !== artExplorerState.thumbGenToken) continue;
            const relPath = img.dataset.relPath;
            const thumbKey = img.dataset.thumbKey;
            window.letopBridge.getArtExplorerThumb({
              relPath,
              maxWidth: 260,
              sourceMode: artExplorerState.sourceMode,
            }).then((res) => {
              if (token !== artExplorerState.thumbGenToken || !res?.ok || !res.dataUrl) return;
              cacheExplorerThumb(thumbKey, res.dataUrl);
              img.src = res.dataUrl;
              img.classList.remove('hidden');
              info.iconSpan.classList.add('hidden');
            }).catch(() => {});
          }
        }, { rootMargin: '120px' });
        toObserve.forEach((o) => observer.observe(o.img));
        artExplorerState.thumbObserver = observer;
      }
    } else {
      const wrap = document.createElement('div');
      wrap.className = 'table-wrap';
      const tbl = document.createElement('table');
      tbl.className = 'art-explorer-table';

      const thead = document.createElement('thead');
      const headRow = document.createElement('tr');
      const thChk = document.createElement('th');
      thChk.style.width = '34px';
      const allChk = document.createElement('input');
      allChk.type = 'checkbox';
      allChk.ariaLabel = 'Seleccionar todos visibles';
      allChk.checked = visibleEntries.length > 0 && visibleEntries.every((e) => artExplorerState.selected.has(e.relPath));
      allChk.addEventListener('change', () => {
        if (allChk.checked) {
          visibleEntries.forEach((e) => artExplorerState.selected.add(e.relPath));
        } else {
          visibleEntries.forEach((e) => artExplorerState.selected.delete(e.relPath));
        }
        renderArtExplorer();
      });
      thChk.appendChild(allChk);

      const thName = document.createElement('th');
      thName.textContent = 'Nombre';
      const thType = document.createElement('th');
      thType.textContent = 'Tipo';
      const thSize = document.createElement('th');
      thSize.textContent = 'Peso';
      const thDate = document.createElement('th');
      thDate.textContent = 'Modificado';
      headRow.append(thChk, thName, thType, thSize, thDate);
      thead.appendChild(headRow);
      tbl.appendChild(thead);

      const tbody = document.createElement('tbody');
      for (const entry of visibleEntries) {
        const tr = document.createElement('tr');
        tr.className = 'art-explorer-row';
        if (artExplorerState.selected.has(entry.relPath)) tr.classList.add('is-selected');
        if (cutSet.has(entry.relPath)) tr.classList.add('is-cut');

        const tdChk = document.createElement('td');
        const chk = document.createElement('input');
        chk.type = 'checkbox';
        chk.checked = artExplorerState.selected.has(entry.relPath);
        chk.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (chk.checked) {
            artExplorerState.selected.add(entry.relPath);
          } else {
            artExplorerState.selected.delete(entry.relPath);
          }
          artExplorerState.lastSelectedRel = entry.relPath;
          renderArtExplorer();
        });
        tdChk.appendChild(chk);

        const tdName = document.createElement('td');
        const nameWrap = document.createElement('div');
        nameWrap.className = 'art-explorer-name-cell';
        const ico = document.createElement('span');
        ico.textContent = getExplorerEntryIcon(entry);
        const label = document.createElement('span');
        label.textContent = entry.name;
        nameWrap.append(ico, label);
        tdName.appendChild(nameWrap);

        const tdType = document.createElement('td');
        tdType.textContent = entry.isDir ? 'Carpeta' : (entry.ext ? entry.ext.slice(1).toUpperCase() : 'Archivo');

        const tdSize = document.createElement('td');
        tdSize.textContent = entry.isDir ? '—' : formatBytesCompact(entry.sizeBytes);

        const tdDate = document.createElement('td');
        tdDate.textContent = entry.mtimeMs ? formatArtDateShort(new Date(entry.mtimeMs).toISOString()) : '—';

        tr.append(tdChk, tdName, tdType, tdSize, tdDate);
        tr.addEventListener('click', (ev) => handleExplorerRowClick(ev, entry));
        tr.addEventListener('dblclick', () => { void handleExplorerOpenEntry(entry); });
        tbody.appendChild(tr);
      }

      tbl.appendChild(tbody);
      wrap.appendChild(tbl);
      frag.appendChild(wrap);
    }

    if (entries.length > artExplorerState.visibleLimit) {
      const moreWrap = document.createElement('div');
      moreWrap.className = 'art-explorer-loadmore';
      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'btn btn-ghost btn-sm';
      const remaining = entries.length - artExplorerState.visibleLimit;
      moreBtn.textContent = `Mostrar más (${remaining} restantes de ${entries.length})`;
      moreBtn.addEventListener('click', () => {
        artExplorerState.visibleLimit += 120;
        renderArtExplorer();
      });
      moreWrap.appendChild(moreBtn);
      frag.appendChild(moreWrap);
    }

    els.artExplorerBody.replaceChildren(frag);
  }

  async function loadArtExplorerDir(relPath = artExplorerState.relPath, { keepSelection = false } = {}) {
    if (!window.letopBridge?.listArtExplorer) return;
    artExplorerState.loading = true;
    artExplorerState.thumbGenToken += 1;
    updateArtExplorerActionBar();
    if (!artExplorerState.loadedOnce && els.artExplorerBody) {
      els.artExplorerBody.innerHTML = '<div class="empty-box">Leyendo carpeta…</div>';
    }
    try {
      const res = await window.letopBridge.listArtExplorer({
        relPath,
        search: artExplorerState.search,
        sortBy: artExplorerState.sortBy,
        sortDir: artExplorerState.sortDir,
        sourceMode: artExplorerState.sourceMode,
      });
      if (!res?.ok) {
        if (els.artExplorerBody) {
          els.artExplorerBody.innerHTML = `<div class="empty-box">${escapeHtml(res?.message || 'No se pudo abrir la carpeta.')}</div>`;
        }
        return;
      }
      artExplorerState.activeMode = res.mode === 'remote' ? 'remote' : 'local';
      artExplorerState.gatewayHost = res.gatewayHost || '';
      if (els.artExplorerModeBadge) {
        if (artExplorerState.activeMode === 'remote') {
          els.artExplorerModeBadge.className = 'pill pill-cyan';
          els.artExplorerModeBadge.textContent = `Remoto · ${res.gatewayHost || 'Tailscale HTTP'}`;
        } else {
          els.artExplorerModeBadge.className = 'pill pill-success';
          els.artExplorerModeBadge.textContent = 'Local';
        }
      }
      artExplorerState.relPath = res.relPath || '';
      artExplorerState.parentRelPath = res.parentRelPath || '';
      artExplorerState.breadcrumbs = Array.isArray(res.breadcrumbs) ? res.breadcrumbs : [{ label: 'New Artes Finales', relPath: '' }];
      artExplorerState.entries = Array.isArray(res.entries) ? res.entries : [];
      artExplorerState.loadedOnce = true;
      artExplorerState.visibleLimit = 120;

      if (!keepSelection) {
        artExplorerState.selected.clear();
        artExplorerState.lastSelectedRel = '';
        if (els.artExplorerPreviewPanel) els.artExplorerPreviewPanel.classList.add('hidden');
        artExplorerState.previewRelPath = '';
      } else {
        const present = new Set(artExplorerState.entries.map((e) => e.relPath));
        for (const s of Array.from(artExplorerState.selected)) {
          if (!present.has(s)) artExplorerState.selected.delete(s);
        }
      }
      renderArtExplorer();
    } catch (err) {
      if (els.artExplorerBody) {
        els.artExplorerBody.innerHTML = `<div class="empty-box">${escapeHtml(err?.message || 'Error leyendo carpeta.')}</div>`;
      }
    } finally {
      artExplorerState.loading = false;
      updateArtExplorerActionBar();
    }
  }

  function setExplorerClipboard(mode) {
    const selected = getSelectedExplorerEntries();
    if (!selected.length) return;
    artExplorerState.clipboard = {
      mode: mode === 'cut' ? 'cut' : 'copy',
      relPaths: selected.map((e) => e.relPath),
    };
    renderArtExplorer();
    showToast(
      `${selected.length} ${selected.length === 1 ? 'elemento listo' : 'elementos listos'} para ${mode === 'cut' ? 'mover' : 'pegar'}.`,
      'info'
    );
  }

  async function executeExplorerPaste() {
    const clip = artExplorerState.clipboard;
    if (!clip || !Array.isArray(clip.relPaths) || !clip.relPaths.length) return;
    if (artExplorerState.activeOpId) return;

    if (clip.mode === 'cut') {
      if (!window.letopBridge?.moveArtExplorerEntries) return;
      const res = await window.letopBridge.moveArtExplorerEntries({
        sourceRelPaths: clip.relPaths,
        destDirRelPath: artExplorerState.relPath,
        conflictPolicy: 'rename',
        sourceMode: artExplorerState.sourceMode,
      });
      if (res?.moved?.length) {
        artExplorerState.clipboard = null;
        showToast(`Movidos ${res.moved.length} elementos.`, 'success');
      } else {
        showToast(res?.message || 'No se pudieron mover los elementos.', 'error');
      }
      if (res?.failed?.length && res?.moved?.length) {
        showToast(`${res.failed.length} elemento(s) fallaron: ${res.failed[0].message}`, 'warn');
      }
      await loadArtExplorerDir(artExplorerState.relPath);
      return;
    }

    if (!window.letopBridge?.copyArtExplorerEntries) return;
    const opId = `copy-${Date.now()}`;
    artExplorerState.activeOpId = opId;
    updateArtExplorerActionBar();
    updateArtExplorerProgress({ opId, percent: 0, currentFile: 'Preparando…', bytesCopied: 0, totalBytes: 0 });
    try {
      const res = await window.letopBridge.copyArtExplorerEntries({
        opId,
        sourceRelPaths: clip.relPaths,
        destDirRelPath: artExplorerState.relPath,
        conflictPolicy: 'rename',
        sourceMode: artExplorerState.sourceMode,
      });
      if (res?.cancelled) {
        showToast('Copia cancelada.', 'warn');
      } else if (res?.copied?.length) {
        showToast(`Copiados ${res.copied.length} elementos.`, 'success');
        if (res?.failed?.length) {
          showToast(`${res.failed.length} elemento(s) fallaron: ${res.failed[0].message}`, 'warn');
        }
      } else {
        showToast(res?.message || 'No se pudieron copiar los elementos.', 'error');
      }
      await loadArtExplorerDir(artExplorerState.relPath);
    } finally {
      hideArtExplorerProgress();
      updateArtExplorerActionBar();
    }
  }

  function openArtExplorerNewFolderModal() {
    if (!els.artExplorerNewFolderModalOverlay) return;
    if (els.artExplorerNewFolderParent) {
      els.artExplorerNewFolderParent.textContent = artExplorerState.relPath
        ? `Destino: New Artes Finales/${artExplorerState.relPath}`
        : 'Destino: New Artes Finales (raíz)';
    }
    if (els.artExplorerNewFolderInput) els.artExplorerNewFolderInput.value = '';
    if (els.artExplorerNewFolderError) {
      els.artExplorerNewFolderError.textContent = '';
      els.artExplorerNewFolderError.classList.add('hidden');
    }
    els.artExplorerNewFolderModalOverlay.classList.remove('hidden');
    setTimeout(() => els.artExplorerNewFolderInput?.focus(), 20);
  }

  function closeArtExplorerNewFolderModal() {
    els.artExplorerNewFolderModalOverlay?.classList.add('hidden');
  }

  async function loadMoveModalFolders(browseRel = '') {
    if (!els.artExplorerMoveFolderList || !window.letopBridge?.listArtExplorer) return;
    artExplorerState.moveBrowseRelPath = browseRel;
    if (els.artExplorerMoveCurrentPath) {
      els.artExplorerMoveCurrentPath.textContent = browseRel ? `New Artes Finales/${browseRel}` : 'New Artes Finales';
    }
    if (els.artExplorerMoveUpBtn) {
      els.artExplorerMoveUpBtn.disabled = !browseRel;
    }
    els.artExplorerMoveFolderList.innerHTML = '<div class="empty-box">Cargando carpetas…</div>';
    const res = await window.letopBridge.listArtExplorer({
      relPath: browseRel,
      sortBy: 'name',
      sortDir: 'asc',
      sourceMode: artExplorerState.sourceMode,
    });
    if (!res?.ok) {
      els.artExplorerMoveFolderList.innerHTML = `<div class="empty-box">${escapeHtml(res?.message || 'Error leyendo carpetas.')}</div>`;
      return;
    }
    const dirs = (res.entries || []).filter((e) => e.isDir);
    if (!dirs.length) {
      els.artExplorerMoveFolderList.innerHTML = '<div class="empty-box">No hay subcarpetas aquí. Pulsa "Mover aquí" para usar esta ubicación.</div>';
      return;
    }
    const frag = document.createDocumentFragment();
    for (const d of dirs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'art-explorer-move-item';
      const left = document.createElement('span');
      left.textContent = `📁 ${d.name}`;
      const right = document.createElement('small');
      right.className = 'meta-muted';
      right.textContent = 'Abrir ›';
      btn.append(left, right);
      btn.addEventListener('click', () => {
        void loadMoveModalFolders(d.relPath);
      });
      frag.appendChild(btn);
    }
    els.artExplorerMoveFolderList.replaceChildren(frag);
  }

  function openArtExplorerMoveModal() {
    const selected = getSelectedExplorerEntries();
    if (!selected.length || !els.artExplorerMoveModalOverlay) return;
    if (els.artExplorerMoveSummary) {
      els.artExplorerMoveSummary.textContent = selected.length === 1
        ? `Mover "${selected[0].name}" a:`
        : `Mover ${selected.length} elementos seleccionados a:`;
    }
    if (els.artExplorerMoveError) {
      els.artExplorerMoveError.textContent = '';
      els.artExplorerMoveError.classList.add('hidden');
    }
    els.artExplorerMoveModalOverlay.classList.remove('hidden');
    void loadMoveModalFolders(artExplorerState.relPath);
  }

  function closeArtExplorerMoveModal() {
    els.artExplorerMoveModalOverlay?.classList.add('hidden');
  }

  async function refreshArtCacheStats() {
    if (!window.letopBridge?.inspectArtThumbCache) return;
    const stats = await window.letopBridge.inspectArtThumbCache().catch(() => null);
    if (!stats?.ok) {
      if (els.artCacheTotalVal) els.artCacheTotalVal.textContent = 'Error';
      return;
    }
    if (els.artCacheTotalVal) {
      els.artCacheTotalVal.textContent = `${stats.totalFiles} (${formatBytesCompact(stats.totalBytes)})`;
    }
    if (els.artCacheOrphanVal) {
      els.artCacheOrphanVal.textContent = `${stats.orphanedFiles} (${formatBytesCompact(stats.orphanedBytes)})`;
    }
    if (els.artCacheActiveVal) {
      els.artCacheActiveVal.textContent = `${stats.activeFiles} (${formatBytesCompact(stats.activeBytes)})`;
    }
  }

  function openArtCacheModal() {
    if (!els.artCacheModalOverlay) return;
    els.artCacheModalOverlay.classList.remove('hidden');
    void refreshArtCacheStats();
  }

  function closeArtCacheModal() {
    els.artCacheModalOverlay?.classList.add('hidden');
  }

  function openExplorerRenameAction() {
    const selected = getSelectedExplorerEntries();
    if (selected.length !== 1) return;
    const entry = selected[0];
    openArtRenameModal({
      _isExplorerEntry: true,
      _isDir: entry.isDir,
      relPath: entry.relPath,
      fileName: entry.name,
    });
  }

  function openExplorerDeleteAction() {
    const selected = getSelectedExplorerEntries();
    if (!selected.length) return;
    openArtDeleteModal({
      _isExplorerDelete: true,
      relPaths: selected.map((e) => e.relPath),
      _displayTitle: selected.length === 1
        ? selected[0].name
        : `${selected.length} elementos seleccionados`,
      _displayMeta: selected.length === 1
        ? `Ubicación: ${selected[0].relPath}${selected[0].isDir ? ' (Carpeta y contenido)' : ` · ${formatBytesCompact(selected[0].sizeBytes)}`}`
        : `Carpeta actual: ${artExplorerState.relPath || 'Raíz de New Artes Finales'}`,
    });
  }

  function handleArtExplorerKeydown(ev) {
    if (activeView !== 'art-queue' || activeArtScope !== 'explorer') return;
    if (isAnyModalOpen()) return;
    const tag = String(document.activeElement?.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const mod = ev.ctrlKey || ev.metaKey;
    if (mod && ev.key.toLowerCase() === 'c') {
      ev.preventDefault();
      setExplorerClipboard('copy');
      return;
    }
    if (mod && ev.key.toLowerCase() === 'x') {
      ev.preventDefault();
      setExplorerClipboard('cut');
      return;
    }
    if (mod && ev.key.toLowerCase() === 'v') {
      ev.preventDefault();
      void executeExplorerPaste();
      return;
    }
    if (ev.key === 'F2') {
      ev.preventDefault();
      openExplorerRenameAction();
      return;
    }
    if (ev.key === 'Delete') {
      ev.preventDefault();
      openExplorerDeleteAction();
      return;
    }
    if (ev.key === 'F5') {
      ev.preventDefault();
      void loadArtExplorerDir(artExplorerState.relPath, { keepSelection: true });
      return;
    }
    if (ev.key === 'Enter') {
      const selected = getSelectedExplorerEntries();
      if (selected.length === 1) {
        ev.preventDefault();
        void handleExplorerOpenEntry(selected[0]);
        return;
      }
    }
    if (ev.key === 'Backspace' && artExplorerState.relPath) {
      ev.preventDefault();
      void loadArtExplorerDir(artExplorerState.parentRelPath);
      return;
    }
    if (ev.key === 'Escape' && artExplorerState.selected.size > 0) {
      artExplorerState.selected.clear();
      renderArtExplorer();
    }
  }

  const ART_MATERIAL_COLORS = {
    EC: '#06b6d4',
    VN: '#f59e0b',
    'VN LAM': '#a855f7',
    LC: '#10b981',
    BL: '#38bdf8',
    TL: '#f43f5e',
    MR: '#ec4899',
    OTRO: '#64748b',
  };

  function getArtMaterialColor(code) {
    const k = String(code || 'OTRO').trim().toUpperCase().replace(/_/g, ' ');
    return ART_MATERIAL_COLORS[k] || '#22d3ee';
  }

  function renderArtQueueSummary(items = []) {
    const list = Array.isArray(items) ? items : [];
    let totalCopies = 0;
    let totalSqm = 0;
    let totalForecastSec = 0;
    let totalInkMl = 0;
    let printingCount = 0;
    const byMaterial = new Map();

    for (const item of list) {
      const copies = Math.max(1, Number(item?.copies) || 1);
      totalCopies += copies;
      let sqm = Number(item?.totalSqm);
      if (!Number.isFinite(sqm) || sqm <= 0) {
        const w = Number(item?.widthCm);
        const h = Number(item?.heightCm);
        sqm = Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0 ? (w * h * copies) / 10000 : 0;
      }
      totalSqm += sqm;
      if (item?.livePrint && item?.status !== 'printed') {
        printingCount += 1;
        totalForecastSec += Number(item.livePrint.etaSeconds || 0);
      } else if (item?.status !== 'printed' && item?.printTimeForecast?.estimatedSeconds) {
        totalForecastSec += Number(item.printTimeForecast.estimatedSeconds || 0);
      }
      const ink = resolveArtInkEstimate(item);
      const itemInkMl = ink?.totalMl > 0 ? Number(ink.totalMl) : 0;
      totalInkMl += itemInkMl;

      const matKey = String(item?.materialCode || 'OTRO').trim().toUpperCase().replace(/_/g, ' ');
      const prev = byMaterial.get(matKey) || {
        rawCode: String(item?.materialCode || '').trim(),
        code: matKey,
        count: 0,
        copies: 0,
        sqm: 0,
        inkMl: 0,
      };
      prev.count += 1;
      prev.copies += copies;
      prev.sqm += sqm;
      prev.inkMl += itemInkMl;
      byMaterial.set(matKey, prev);
    }

    if (els.artSummaryCountVal) {
      animateCounterText(els.artSummaryCountVal, list.length, (v) => {
        const n = Math.round(v);
        return printingCount > 0 ? `${n} (${printingCount} en impr.)` : String(n);
      });
    }
    if (els.artSummaryCopiesVal) {
      animateCounterText(els.artSummaryCopiesVal, totalCopies, (v) => `${Math.round(v)}V`);
    }
    if (els.artSummarySqmVal) {
      animateCounterText(els.artSummarySqmVal, totalSqm, (v) => `${v.toFixed(2)} m²`);
    }
    if (els.artSummarySqmSub) {
      const extraBits = [];
      if (totalForecastSec >= 60) {
        const mins = Math.round(totalForecastSec / 60);
        extraBits.push(mins >= 60 ? `~${Math.floor(mins / 60)}h ${mins % 60}m` : `~${mins}m`);
      }
      if (totalInkMl > 0) extraBits.push(`💧~${totalInkMl.toFixed(0)}ml`);
      els.artSummarySqmSub.textContent = extraBits.join(' · ');
      els.artSummarySqmSub.classList.toggle('hidden', extraBits.length === 0);
    }

    if (els.artSummaryMaterialsBar) {
      const entries = Array.from(byMaterial.values()).sort((a, b) => (b.sqm - a.sqm) || (b.count - a.count));
      if (!entries.length) {
        const span = document.createElement('span');
        span.className = 'meta-muted';
        span.textContent = 'Sin materiales filtrados aún';
        els.artSummaryMaterialsBar.replaceChildren(span);
        return;
      }
      const activeMatFilter = String(els.artQueueMaterialFilter?.value || '').trim().toLowerCase();
      const wrap = document.createElement('div');
      wrap.className = 'art-mat-breakdown-wrap';

      const safeTotal = totalSqm > 0 ? totalSqm : entries.reduce((acc, e) => acc + e.count, 0) || 1;
      const bar = document.createElement('div');
      bar.className = 'art-mat-stacked-bar';
      for (const m of entries.slice(0, 8)) {
        const share = totalSqm > 0 ? (m.sqm / safeTotal) : (m.count / safeTotal);
        if (share <= 0) continue;
        const seg = document.createElement('div');
        seg.className = 'art-mat-stacked-seg';
        seg.style.width = `${Math.max(4, share * 100).toFixed(1)}%`;
        seg.style.background = getArtMaterialColor(m.code);
        seg.title = `${m.code}: ${m.count} art · ${m.sqm.toFixed(2)} m² (${(share * 100).toFixed(0)}%)`;
        bar.appendChild(seg);
      }
      wrap.appendChild(bar);

      const chips = document.createElement('div');
      chips.className = 'art-summary-mats';
      for (const m of entries.slice(0, 8)) {
        const sharePct = totalSqm > 0 ? Math.round((m.sqm / safeTotal) * 100) : Math.round((m.count / safeTotal) * 100);
        const btn = document.createElement('button');
        btn.type = 'button';
        const isCurrentFilter = activeMatFilter && m.rawCode && m.rawCode.toLowerCase() === activeMatFilter;
        btn.className = `art-mat-chip${isCurrentFilter ? ' is-selected' : ''}`;
        const dot = document.createElement('span');
        dot.className = 'art-mat-dot';
        dot.style.background = getArtMaterialColor(m.code);
        const txt = document.createElement('span');
        const areaNote = m.sqm > 0 ? ` · ${m.sqm.toFixed(2)} m² (${sharePct}%)` : ` (${sharePct}%)`;
        const inkNote = m.inkMl > 0 ? ` · 💧${m.inkMl.toFixed(0)}ml` : '';
        txt.textContent = `${m.code}: ${m.count}${areaNote}${inkNote}`;
        btn.append(dot, txt);
        if (m.rawCode && els.artQueueMaterialFilter) {
          btn.title = isCurrentFilter ? 'Clic para quitar filtro de material' : `Clic para filtrar por ${m.code}`;
          btn.addEventListener('click', () => {
            const targetVal = isCurrentFilter ? '' : m.rawCode;
            els.artQueueMaterialFilter.value = targetVal;
            if (latestArtQueueSnap) renderArtQueueView(latestArtQueueSnap, { force: true });
          });
        }
        chips.appendChild(btn);
      }
      wrap.appendChild(chips);
      els.artSummaryMaterialsBar.replaceChildren(wrap);
    }
  }

  const ART_QUEUE_BATCH_SIZE = 48;
  let artQueueVisibleLimit = ART_QUEUE_BATCH_SIZE;
  let artQueueFilterSig = '';
  let artQueueScrollObserver = null;
  let artQueueSearchDebounceTimer = null;

  function renderArtQueueView(snap, { force = false } = {}) {
    if (!snap || !els.artQueueGrid) return;
    // Anti-flicker guard: never replace populated list with a transient empty non-live snapshot
    const incomingItems = Array.isArray(snap.items) ? snap.items : [];
    const prevItems = Array.isArray(latestArtQueueSnap?.items) ? latestArtQueueSnap.items : [];
    const safeItems = (incomingItems.length === 0 && prevItems.length > 0 && (snap.sourceMode !== 'live' || snap.lastSyncError))
      ? prevItems
      : incomingItems;
    const effectiveSnap = safeItems === incomingItems ? snap : { ...snap, items: safeItems };
    latestArtQueueSnap = effectiveSnap;
    for (const it of safeItems) rememberArtThumb(it);
    updateArtQueueBadge(effectiveSnap);
    syncArtQueueExplorerVisibility();

    if (els.artQueueSourceModePill) {
      const mode = effectiveSnap.sourceMode || (effectiveSnap.dirPath ? 'live' : 'offline-vault');
      els.artQueueSourceModePill.classList.remove('hidden', 'is-live', 'is-cloud', 'is-offline');
      if (mode === 'live') {
        els.artQueueSourceModePill.textContent = 'En vivo · Carpeta local';
        els.artQueueSourceModePill.classList.add('is-live');
      } else if (mode === 'cloud-cache') {
        els.artQueueSourceModePill.textContent = 'Nube activa (sin PC local)';
        els.artQueueSourceModePill.classList.add('is-cloud');
      } else {
        const syncLbl = effectiveSnap.lastSyncedAt
          ? new Date(effectiveSnap.lastSyncedAt).toLocaleString('es-EC', { dateStyle: 'short', timeStyle: 'short' })
          : '';
        els.artQueueSourceModePill.textContent = syncLbl
          ? `Bóveda Offline · ${syncLbl}`
          : 'Bóveda Offline';
        els.artQueueSourceModePill.classList.add('is-offline');
      }
    }

    const allItems = safeItems;
    const qVal = String(els.artQueueSearchInput?.value || '').trim().toLowerCase();
    const matVal = String(els.artQueueMaterialFilter?.value || '').trim().toLowerCase();
    const advVal = String(els.artQueueAdvisorFilter?.value || '').trim();
    const desVal = String(els.artQueueDesignerFilter?.value || '').trim();
    const urgVal = String(els.artQueueUrgencyFilter?.value || 'all');
    const todayVal = artQuickChipTodayOnly ? '1' : '0';
    const preflightOnlyVal = artQuickChipPreflightOnly ? '1' : '0';
    const sortVal = String(els.artQueueSortSelect?.value || 'priority');
    const groupVal = String(els.artQueueGroupSelect?.value || 'none');
    const nextFilterSig = [
      activeArtScope,
      activeArtViewMode,
      qVal,
      matVal,
      advVal,
      desVal,
      urgVal,
      todayVal,
      preflightOnlyVal,
      artQuickChipLargeOnly ? '1' : '0',
      artQuickChipFinishOnly ? '1' : '0',
      artQuickChipSlaOnly ? '1' : '0',
      artQuickChipApprovedOnly ? '1' : '0',
      artQuickChipRejectedOnly ? '1' : '0',
      sortVal,
      groupVal,
    ].join('::');
    if (nextFilterSig !== artQueueFilterSig) {
      artQueueFilterSig = nextFilterSig;
      artQueueVisibleLimit = ART_QUEUE_BATCH_SIZE;
    }
    const viewSig = [
      activeArtScope,
      activeArtViewMode,
      qVal,
      matVal,
      advVal,
      desVal,
      urgVal,
      todayVal,
      preflightOnlyVal,
      artQuickChipLargeOnly ? '1' : '0',
      artQuickChipFinishOnly ? '1' : '0',
      artQuickChipSlaOnly ? '1' : '0',
      artQuickChipApprovedOnly ? '1' : '0',
      artQuickChipRejectedOnly ? '1' : '0',
      sortVal,
      groupVal,
      activeArtViewMode === 'calendar' ? `${artCalendarState.mode}:${artCalendarState.anchorDate}:${artCalendarState.timeAxis}` : '',
      activeArtViewMode === 'kanban' ? `${artKanbanState.groupBy}:${JSON.stringify(artKanbanState.overrides)}` : '',
      snap.dirPath || '',
      allItems.length,
      (snap.notifications || []).slice(0, 12).map((n) => `${n.id}:${n.read_at ? 1 : 0}`).join(','),
      allItems.slice(0, 150).map((i) => `${i.id || i.fileKey}:${i.status}:${i.kanbanColumn || ''}:${i.scheduledStartAt || ''}:${i.thumbPath || ''}:${i.thumbDataUrl ? 1 : 0}:${i.orderCode || ''}:${i.tiffMeta?.review?.status || ''}:${Array.isArray(i.tiffMeta?.review?.notes) ? i.tiffMeta.review.notes.length : 0}:${i.livePrint ? `${i.livePrint.printerName}@${i.livePrint.progressPercent}` : ''}:${i.tiffMeta?.inkEstimate?.totalMl ?? ''}`).join('|'),
    ].join('::');
    if (!force && viewSig === lastArtQueueRenderSig) {
      return;
    }
    lastArtQueueRenderSig = viewSig;
    const pendingItems = allItems.filter((i) => i.status !== 'printed' && i.status !== 'archived');
    const printedItems = allItems.filter((i) => i.status === 'printed');
    const urgentCount = pendingItems.filter((i) => i.isUrgent || i.agingLevel === 'overdue').length;
    const workers = Array.isArray(snap.activeWorkers) ? snap.activeWorkers : [];

    if (els.artScopePendingCount) els.artScopePendingCount.textContent = String(pendingItems.length);
    if (els.artScopePrintedCount) els.artScopePrintedCount.textContent = String(printedItems.length);
    if (els.artScopeAllCount) els.artScopeAllCount.textContent = String(allItems.length);

    for (const btn of els.artScopeBtns || []) {
      btn.classList.toggle('is-active', btn.dataset.artScope === activeArtScope);
    }
    for (const btn of els.artViewBtns || []) {
      btn.classList.toggle('is-active', btn.dataset.artView === activeArtViewMode);
    }

    if (els.artQueueCountPill) {
      els.artQueueCountPill.textContent = `${pendingItems.length} pendientes · ${printedItems.length} impresos`;
    }
    if (els.artQueueUrgentPill) {
      els.artQueueUrgentPill.textContent = `${urgentCount} urgentes / rezagados`;
      els.artQueueUrgentPill.classList.toggle('hidden', urgentCount === 0);
    }
    if (els.artQueueWorkerSummary) {
      els.artQueueWorkerSummary.textContent = snap.dirPath
        ? `Escaneando ${snap.dirPath} · Historial semanal activo (${snap.todayKey || ''})`
        : 'Configura abajo la carpeta raíz de New Artes Finales para comenzar.';
    }

    if (activeArtScope === 'explorer') {
      return;
    }

    renderArtAlertsBar(allItems, snap.notifications);

    if (els.artQueueWorkerProfileSelect && snap.workerProfile) {
      els.artQueueWorkerProfileSelect.value = snap.workerProfile;
    }

    if (els.artQueueWorkersBar) {
      const wFrag = document.createDocumentFragment();
      if (Number.isFinite(Number(snap.localCpuPercent))) {
        const resPill = document.createElement('span');
        resPill.className = snap.workerThrottleReason ? 'pill pill-amber' : 'pill pill-neutral';
        resPill.textContent = snap.workerThrottleReason
          ? `${snap.workerThrottleReason} · RAM ${snap.localRamPercent ?? '--'}%`
          : `${snap.workerProfileLabel || 'Balanceado'} · CPU ${snap.localCpuPercent}% · RAM ${snap.localRamPercent ?? '--'}%`;
        wFrag.appendChild(resPill);
      }
      if (!workers.length) {
        const p = document.createElement('span');
        p.className = 'pill pill-neutral';
        p.textContent = snap.workerEnabled
          ? 'Worker listo para compartir miniaturas WebP'
          : 'Worker local pausado en esta PC';
        wFrag.appendChild(p);
      } else {
        for (const w of workers) {
          const p = document.createElement('span');
          p.className = w.busy ? 'pill pill-cyan' : 'pill pill-success';
          p.textContent = `${w.hostname}: ${w.processedCount} listos${w.busy ? ' · procesando…' : ''}`;
          wFrag.appendChild(p);
        }
      }
      els.artQueueWorkersBar.replaceChildren(wFrag);
    }

    const materialLabelsMap = new Map();
    for (const i of allItems) {
      if (i.materialCode) {
        materialLabelsMap.set(i.materialCode, `${i.materialCode.toUpperCase().replace(/_/g, ' ')} · ${i.materialLabel || i.materialCode}`);
      }
    }
    if (els.artQueueMaterialFilter) {
      const prevMat = els.artQueueMaterialFilter.value;
      const fragMat = document.createDocumentFragment();
      const defOpt = document.createElement('option');
      defOpt.value = '';
      defOpt.textContent = 'Todos los materiales';
      fragMat.appendChild(defOpt);
      for (const [code, label] of Array.from(materialLabelsMap.entries()).sort((a, b) => a[1].localeCompare(b[1], 'es'))) {
        const opt = document.createElement('option');
        opt.value = code;
        opt.textContent = label;
        fragMat.appendChild(opt);
      }
      els.artQueueMaterialFilter.replaceChildren(fragMat);
      if (materialLabelsMap.has(prevMat)) els.artQueueMaterialFilter.value = prevMat;
    }

    const advisors = [...new Set(allItems.map((i) => i.advisorName).filter(Boolean))].sort();
    const designers = [...new Set(allItems.map((i) => cleanDesignerText(i.designerName)).filter(Boolean))].sort();
    populateDynamicArtFilter(els.artQueueAdvisorFilter, 'Todos los asesores', advisors);
    populateDynamicArtFilter(els.artQueueDesignerFilter, 'Todos los diseñadores', designers);

    const q = String(els.artQueueSearchInput?.value || '').trim().toLowerCase();
    const matFilter = String(els.artQueueMaterialFilter?.value || '').trim().toLowerCase();
    const advFilter = String(els.artQueueAdvisorFilter?.value || '').trim();
    const desFilter = String(els.artQueueDesignerFilter?.value || '').trim();
    const urgFilter = String(els.artQueueUrgencyFilter?.value || 'all');
    const onlyToday = artQuickChipTodayOnly;
    const preflightOnly = artQuickChipPreflightOnly;
    const sortBy = String(els.artQueueSortSelect?.value || 'priority');
    const groupBy = String(els.artQueueGroupSelect?.value || 'none');

    const scoped = activeArtScope === 'pending'
      ? pendingItems
      : (activeArtScope === 'printed' ? printedItems : allItems);

    const preflightWarnCount = scoped.filter((i) => Array.isArray(i.preflightWarnings) && i.preflightWarnings.length > 0).length;
    const preflightOkCount = Math.max(0, scoped.length - preflightWarnCount);
    if (els.artQueuePreflightSummary) {
      els.artQueuePreflightSummary.textContent = `Preflight: ${preflightOkCount} OK · ${preflightWarnCount} alertas`;
      els.artQueuePreflightSummary.className = preflightWarnCount > 0 ? 'pill pill-amber' : 'pill pill-success';
    }

    const filtered = scoped.filter((item) => {
      if (onlyToday && snap.todayKey) {
        const effectiveDate = item.status === 'printed' && item.printedAt
          ? (getLocalDateKeyFromIso(item.printedAt) || item.queueDate)
          : (item.queueDate || getLocalDateKeyFromIso(item.detectedAt));
        if (effectiveDate && effectiveDate !== snap.todayKey) return false;
      }
      if (preflightOnly && !(Array.isArray(item.preflightWarnings) && item.preflightWarnings.length > 0)) return false;
      if (matFilter && String(item.materialCode || '').toLowerCase() !== matFilter) return false;
      if (advFilter && item.advisorName !== advFilter) return false;
      if (desFilter && cleanDesignerText(item.designerName) !== desFilter) return false;
      if (urgFilter === 'urgent' && !item.isUrgent) return false;
      if (urgFilter === 'wait_2h' && Number(item.waitingMinutes || 0) < 120) return false;
      if (urgFilter === 'wait_24h' && Number(item.waitingMinutes || 0) < 1440) return false;
      if (artQuickChipLargeOnly && Number(item.totalSqm || 0) < 3) return false;
      if (artQuickChipFinishOnly && !(item.finishLabel || (Array.isArray(item.finishTags) && item.finishTags.length > 0))) return false;
      const revState = window.vcArtQueuePro?.getArtReviewState ? window.vcArtQueuePro.getArtReviewState(item) : { status: 'none', reason: '', notes: [] };
      if (artQuickChipApprovedOnly && revState.status !== 'approved') return false;
      if (artQuickChipRejectedOnly && revState.status !== 'rejected') return false;
      if (artQuickChipSlaOnly) {
        const sla = window.vcArtQueuePro?.evaluateArtDeliverySla ? window.vcArtQueuePro.evaluateArtDeliverySla(item) : null;
        if (!sla || (sla.level !== 'overdue' && sla.level !== 'critical')) return false;
      }
      if (q) {
        const hay = [
          item.fileName,
          item.jobTitle,
          item.orderCode,
          item.customerName,
          item.paymentStatus,
          item.advisorName,
          item.designerName,
          item.sourceHostname,
          item.materialLabel,
          item.printedFolder,
          item.deliveryTimeText,
          revState.reason,
          ...revState.notes.map((n) => n.text),
          ...(item.preflightWarnings || []),
          ...(item.finishTags || []),
          ...(item.tags || []),
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (sortBy === 'priority') {
        const slaRank = (it) => {
          const s = window.vcArtQueuePro?.evaluateArtDeliverySla ? window.vcArtQueuePro.evaluateArtDeliverySla(it) : null;
          if (!s) return 0;
          if (s.level === 'overdue') return 3;
          if (s.level === 'critical') return 2;
          if (s.level === 'soon') return 1;
          return 0;
        };
        const slaDiff = slaRank(b) - slaRank(a);
        if (slaDiff !== 0) return slaDiff;
        const urgDiff = Number(Boolean(b.isUrgent)) - Number(Boolean(a.isUrgent));
        if (urgDiff !== 0) return urgDiff;
        if (activeArtScope === 'printed') {
          return String(b.printedAt || b.detectedAt || '').localeCompare(String(a.printedAt || a.detectedAt || ''));
        }
        return String(a.detectedAt || '').localeCompare(String(b.detectedAt || ''));
      }
      if (sortBy === 'oldest') return String(a.detectedAt || '').localeCompare(String(b.detectedAt || ''));
      if (sortBy === 'size_desc') return Number(b.sizeBytes || 0) - Number(a.sizeBytes || 0);
      if (sortBy === 'sqm_desc') return Number(b.totalSqm || 0) - Number(a.totalSqm || 0);
      if (sortBy === 'material') return String(a.materialLabel || 'zzz').localeCompare(String(b.materialLabel || 'zzz'), 'es');
      if (sortBy === 'advisor') return String(a.advisorName || 'zzz').localeCompare(String(b.advisorName || 'zzz'), 'es');
      if (sortBy === 'designer') return String(a.designerName || 'zzz').localeCompare(String(b.designerName || 'zzz'), 'es');
      return String(b.printedAt || b.detectedAt || '').localeCompare(String(a.printedAt || a.detectedAt || ''));
    });

    latestFilteredArtItems = filtered;
    renderArtQueueSummary(filtered);
    renderArtProductionOps(allItems);
    updateArtBatchDock();
    const quickBar = document.getElementById('artQuickChipsBar');
    if (quickBar) {
      quickBar.querySelector('[data-quick-chip="urgent"]')?.classList.toggle('is-active', urgFilter === 'urgent');
      quickBar.querySelector('[data-quick-chip="preflight"]')?.classList.toggle('is-active', preflightOnly);
      quickBar.querySelector('[data-quick-chip="today"]')?.classList.toggle('is-active', onlyToday);
      quickBar.querySelector('[data-quick-chip="large"]')?.classList.toggle('is-active', artQuickChipLargeOnly);
      quickBar.querySelector('[data-quick-chip="finish"]')?.classList.toggle('is-active', artQuickChipFinishOnly);
      quickBar.querySelector('[data-quick-chip="sla"]')?.classList.toggle('is-active', artQuickChipSlaOnly);
      quickBar.querySelector('[data-quick-chip="approved"]')?.classList.toggle('is-active', artQuickChipApprovedOnly);
      quickBar.querySelector('[data-quick-chip="rejected"]')?.classList.toggle('is-active', artQuickChipRejectedOnly);
    }

    if (activeArtViewMode === 'calendar' && typeof window.vcArtViews?.renderArtCalendarView === 'function') {
      window.vcArtViews.renderArtCalendarView(els.artQueueGrid, filtered, {
        todayKey: snap.todayKey || '',
        calendarState: artCalendarState,
        getMaterialColor: getArtMaterialColor,
        getInkEstimate: resolveArtInkEstimate,
        cleanDesigner: cleanDesignerText,
        onUpdateCalendarState: (patch) => {
          if (!patch || typeof patch !== 'object') return;
          if (patch.mode) {
            artCalendarState.mode = ['day', 'week', 'month'].includes(patch.mode) ? patch.mode : 'week';
            try { window.localStorage.setItem('vc_art_cal_mode', artCalendarState.mode); } catch {}
          }
          if (patch.anchorDate !== undefined) artCalendarState.anchorDate = patch.anchorDate;
          if (patch.timeAxis) {
            artCalendarState.timeAxis = patch.timeAxis;
            try { window.localStorage.setItem('vc_art_cal_axis', artCalendarState.timeAxis); } catch {}
          }
          if (latestArtQueueSnap) renderArtQueueView(latestArtQueueSnap);
        },
        onRescheduleArt: async (item, isoStart) => {
          if (!item?.id || !window.letopBridge?.updateArtQueueSchedule) {
            showToast('Este arte aún no está sincronizado en Supabase para reprogramar.', 'info');
            return;
          }
          const prevIso = item.scheduledStartAt || null;
          item.scheduledStartAt = isoStart;
          if (latestArtQueueSnap) renderArtQueueView(latestArtQueueSnap, { force: true });
          const res = await window.letopBridge.updateArtQueueSchedule({ id: item.id, scheduledStartAt: isoStart }).catch((e) => ({ ok: false, message: e?.message }));
          if (!res?.ok) {
            item.scheduledStartAt = prevIso;
            if (latestArtQueueSnap) renderArtQueueView(latestArtQueueSnap, { force: true });
            showToast(res?.message || 'No se pudo guardar el nuevo horario.', 'error');
          } else {
            showToast(`Reprogramado "${item.jobTitle || item.fileName}" en el calendario.`, 'success');
          }
        },
        onNotifyReady: (item) => void notifyArtReady(item),
        onPreview: (item) => {
          if (item?.thumbUrl || item?.thumbDataUrl) openArtPreviewModal(item);
          else showToast('Sin miniatura disponible aún para este arte.', 'info');
        },
        onOpen: async (item) => {
          const res = await window.letopBridge.openArtFile({
            fileName: item.fileName,
            printedFolder: item.printedFolder || '',
          });
          if (!res?.ok) showToast(res?.message || 'No se pudo abrir el archivo.', 'error');
        },
        onRename: (item) => openArtRenameModal(item),
        onDelete: (item) => openArtDeleteModal(item),
      });
      return;
    }

    if (activeArtViewMode === 'kanban' && typeof window.vcArtViews?.renderArtKanbanView === 'function') {
      window.vcArtViews.renderArtKanbanView(els.artQueueGrid, filtered, {
        kanbanState: artKanbanState,
        getMaterialColor: getArtMaterialColor,
        getInkEstimate: resolveArtInkEstimate,
        cleanDesigner: cleanDesignerText,
        onUpdateKanbanState: (patch) => {
          if (patch?.groupBy) {
            artKanbanState.groupBy = patch.groupBy;
            try { window.localStorage.setItem('vc_art_kanban_group', artKanbanState.groupBy); } catch {}
          }
          if (latestArtQueueSnap) renderArtQueueView(latestArtQueueSnap);
        },
        onDropKanbanCard: async (itemKey, targetColKey) => {
          if (!itemKey || !targetColKey) return;
          artKanbanState.overrides[itemKey] = targetColKey;
          persistKanbanOverrides();
          const matched = (latestArtQueueSnap?.items || []).find((it) => String(it?.id || it?.fileKey || it?.fileName || '').trim() === itemKey);
          if (matched) matched.kanbanColumn = targetColKey;
          if (latestArtQueueSnap) renderArtQueueView(latestArtQueueSnap, { force: true });
          if (matched?.id && window.letopBridge?.updateArtQueueSchedule) {
            const res = await window.letopBridge.updateArtQueueSchedule({ id: matched.id, kanbanColumn: targetColKey }).catch(() => null);
            if (res?.ok) {
              showToast(`Kanban sincronizado en nube (${targetColKey}).`, 'success');
            }
          }
        },
        onResetKanbanOverrides: async () => {
          const prevKeys = Object.keys(artKanbanState.overrides || {});
          artKanbanState.overrides = {};
          persistKanbanOverrides();
          for (const it of (latestArtQueueSnap?.items || [])) {
            const k = String(it?.id || it?.fileKey || it?.fileName || '').trim();
            if (it?.kanbanColumn || prevKeys.includes(k)) {
              it.kanbanColumn = '';
              if (it?.id && window.letopBridge?.updateArtQueueSchedule) {
                void window.letopBridge.updateArtQueueSchedule({ id: it.id, kanbanColumn: '' }).catch(() => {});
              }
            }
          }
          showToast('Orden manual del Kanban restablecido en la nube.', 'info');
          if (latestArtQueueSnap) renderArtQueueView(latestArtQueueSnap, { force: true });
        },
        onNotifyReady: (item) => void notifyArtReady(item),
        onPreview: (item) => {
          if (item?.thumbUrl || item?.thumbDataUrl) openArtPreviewModal(item);
          else showToast('Sin miniatura disponible aún para este arte.', 'info');
        },
        onOpen: async (item) => {
          const res = await window.letopBridge.openArtFile({
            fileName: item.fileName,
            printedFolder: item.printedFolder || '',
          });
          if (!res?.ok) showToast(res?.message || 'No se pudo abrir el archivo.', 'error');
        },
        onRename: (item) => openArtRenameModal(item),
        onDelete: (item) => openArtDeleteModal(item),
      });
      return;
    }

    if (artQueueScrollObserver) {
      artQueueScrollObserver.disconnect();
      artQueueScrollObserver = null;
    }

    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = snap.dirPath
        ? (activeArtScope === 'printed'
          ? 'No hay trabajos impresos en los últimos 7 días con los filtros actuales.'
          : 'No hay artes pendientes que coincidan con los filtros actuales.')
        : 'Configura la carpeta New Artes Finales abajo para ver la cola e historial.';
      els.artQueueGrid.replaceChildren(empty);
      return;
    }

    const visibleLimit = Math.max(ART_QUEUE_BATCH_SIZE, artQueueVisibleLimit);
    const visibleItems = filtered.length > visibleLimit ? filtered.slice(0, visibleLimit) : filtered;
    const grouped = groupArtItems(visibleItems, groupBy);
    const frag = document.createDocumentFragment();
    for (const group of grouped) {
      const section = document.createElement('section');
      section.className = 'art-group-section';
      if (group.label) {
        const h = document.createElement('h4');
        h.className = 'art-group-title';
        h.textContent = `${group.label} (${group.items.length})`;
        section.appendChild(h);
      }
      if (activeArtViewMode === 'table') {
        renderArtTable(section, group.items);
      } else if (activeArtViewMode === 'icons') {
        renderArtIcons(section, group.items);
      } else {
        renderArtCards(section, group.items);
      }
      frag.appendChild(section);
    }

    if (filtered.length > visibleItems.length) {
      const remaining = filtered.length - visibleItems.length;
      const bar = document.createElement('div');
      bar.className = 'art-load-more-bar';
      const meta = document.createElement('span');
      meta.className = 'art-load-more-meta';
      meta.textContent = `Mostrando ${visibleItems.length} de ${filtered.length} artes (carga progresiva para fluidez)`;
      const actions = document.createElement('div');
      actions.className = 'art-load-more-actions';

      const nextBatchBtn = document.createElement('button');
      nextBatchBtn.type = 'button';
      nextBatchBtn.className = 'btn btn-cyan btn-sm art-load-more-btn';
      nextBatchBtn.textContent = `Cargar +${Math.min(ART_QUEUE_BATCH_SIZE, remaining)} artes`;
      nextBatchBtn.addEventListener('click', () => {
        artQueueVisibleLimit += ART_QUEUE_BATCH_SIZE;
        renderArtQueueView(latestArtQueueSnap, { force: true });
      });

      const showAllBtn = document.createElement('button');
      showAllBtn.type = 'button';
      showAllBtn.className = 'btn btn-ghost btn-sm';
      showAllBtn.textContent = `Mostrar todos (${filtered.length})`;
      showAllBtn.addEventListener('click', () => {
        artQueueVisibleLimit = filtered.length;
        renderArtQueueView(latestArtQueueSnap, { force: true });
      });

      actions.append(nextBatchBtn, showAllBtn);
      bar.append(meta, actions);
      frag.appendChild(bar);

      if (typeof IntersectionObserver === 'function') {
        artQueueScrollObserver = new IntersectionObserver(
          (entries) => {
            if (!entries.some((e) => e.isIntersecting)) return;
            artQueueScrollObserver?.disconnect();
            artQueueScrollObserver = null;
            artQueueVisibleLimit += ART_QUEUE_BATCH_SIZE;
            if (latestArtQueueSnap) renderArtQueueView(latestArtQueueSnap, { force: true });
          },
          { rootMargin: '320px' }
        );
        artQueueScrollObserver.observe(bar);
      }
    }

    els.artQueueGrid.replaceChildren(frag);
  }

  async function refreshArtQueue({ scanNow = false, includePreviousDays = true } = {}) {
    if (!window.letopBridge?.getArtQueue) return;
    if (latestArtQueueSnap && !scanNow) {
      renderArtQueueView(latestArtQueueSnap);
    } else if (els.artQueueWorkerSummary && (!latestArtQueueSnap || /Esperando configuración/i.test(els.artQueueWorkerSummary.textContent || ''))) {
      els.artQueueWorkerSummary.textContent = scanNow ? 'Escaneando New Artes Finales…' : 'Cargando Cola de Artes…';
    }
    const opts = { includePreviousDays: Boolean(includePreviousDays) };
    const snap = scanNow
      ? await window.letopBridge.scanArtQueueNow(opts)
      : await window.letopBridge.getArtQueue(opts);
    if (!snap) return;
    if (snap.ok === false) {
      showToast(snap.message || 'No se pudo actualizar Cola de Artes.', 'error');
      return;
    }
    renderArtQueueView(snap);
  }

  let pcIdentityPromptedThisSession = false;

  function openPcIdentityModal(state = appState) {
    if (!els.pcIdentityModalOverlay) return;
    const cfg = state?.config || {};
    const team = Array.isArray(state?.teamDirectory) ? state.teamDirectory : [];
    if (els.idTeamMemberSelect) {
      const frag = document.createDocumentFragment();
      const emptyOpt = document.createElement('option');
      emptyOpt.value = '';
      emptyOpt.textContent = '-- Elegir persona del equipo --';
      frag.appendChild(emptyOpt);
      for (const m of team) {
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = `${m.name} · ${m.roleTitle}`;
        frag.appendChild(opt);
      }
      els.idTeamMemberSelect.replaceChildren(frag);
      const currentPerson = String(cfg.operatorName || '').trim().toLowerCase();
      const hit = team.find((m) => m.name.toLowerCase() === currentPerson);
      els.idTeamMemberSelect.value = hit ? hit.id : '';
    }
    if (els.idOperatorNameInput) {
      els.idOperatorNameInput.value = cfg.operatorName || '';
    }
    if (els.idDeviceNameInput) {
      els.idDeviceNameInput.value = cfg.deviceName || state?.machineName || '';
    }
    if (els.idUsageRoleSelect && cfg.pcUsageRole) {
      els.idUsageRoleSelect.value = cfg.pcUsageRole;
    }
    els.pcIdentityModalOverlay.classList.remove('hidden');
    els.idOperatorNameInput?.focus();
  }

  function closePcIdentityModal() {
    els.pcIdentityModalOverlay?.classList.add('hidden');
  }

  function maybeAutoPromptPcIdentity(state) {
    if (pcIdentityPromptedThisSession) return;
    if (state?.supabase?.state !== 'connected') return;
    const cfg = state?.config || {};
    const curName = String(cfg.deviceName || state?.machineName || '').trim();
    const looksGeneric = !curName || /^(DESKTOP|LAPTOP|WIN|PC)-/i.test(curName);
    if (!cfg.identityConfirmed && (!cfg.operatorName || looksGeneric)) {
      pcIdentityPromptedThisSession = true;
      openPcIdentityModal(state);
    }
  }

  let fleetEvidencePollTimer = null;
  let fleetEvidenceLiveTimer = null;
  let lastEvidencePrinter = null;
  let lastEvidenceTarget = null;
  let fleetEvidenceRequestToken = 0;

  function stopFleetEvidenceLiveLoop() {
    if (fleetEvidenceLiveTimer) {
      clearTimeout(fleetEvidenceLiveTimer);
      fleetEvidenceLiveTimer = null;
    }
  }

  function closeFleetEvidenceModal() {
    fleetEvidenceRequestToken += 1;
    if (fleetEvidencePollTimer) {
      clearTimeout(fleetEvidencePollTimer);
      fleetEvidencePollTimer = null;
    }
    stopFleetEvidenceLiveLoop();
    if (els.fleetEvidenceLiveToggle) els.fleetEvidenceLiveToggle.checked = false;
    els.fleetEvidenceModalOverlay?.classList.add('hidden');
    els.fleetEvidenceImg?.removeAttribute('src');
    els.fleetEvidenceImg?.classList.add('hidden');
    els.fleetEvidenceDownloadBtn?.classList.add('hidden');
    els.fleetEvidenceDiagBox?.classList.add('hidden');
  }

  async function openRemotePcScreen(targetInfo, { silentRefresh = false } = {}) {
    if (!els.fleetEvidenceModalOverlay || !targetInfo) return;
    const reqToken = ++fleetEvidenceRequestToken;
    stopFleetEvidenceLiveLoop();
    if (fleetEvidencePollTimer) {
      clearTimeout(fleetEvidencePollTimer);
      fleetEvidencePollTimer = null;
    }
    lastEvidenceTarget = targetInfo;
    if (targetInfo.targetId) {
      lastEvidencePrinter = {
        targetId: targetInfo.targetId,
        printerAssetId: targetInfo.printerAssetId || '',
        deviceId: targetInfo.deviceId || '',
        printerName: targetInfo.label || targetInfo.machineName || 'Estación',
        machineName: targetInfo.machineName || '',
      };
    } else {
      lastEvidencePrinter = null;
    }

    const mode = els.fleetEvidenceModeSelect?.value === 'window' ? 'window' : 'desktop';
    const label = targetInfo.label || targetInfo.machineName || 'Estación';
    const machine = targetInfo.machineName || label;

    if (!silentRefresh) {
      if (els.fleetEvidenceModalTitle) els.fleetEvidenceModalTitle.textContent = `Pantalla remota · ${label}`;
      if (els.fleetEvidenceModalMeta) els.fleetEvidenceModalMeta.textContent = `${machine} · conectando directo LAN/Tailscale...`;
      if (els.fleetEvidenceStatusPill) {
        els.fleetEvidenceStatusPill.className = 'pill pill-amber';
        els.fleetEvidenceStatusPill.textContent = 'Capturando...';
      }
      els.fleetEvidenceModeSelect?.classList.remove('hidden');
      els.fleetEvidenceRetryBtn?.classList.remove('hidden');
      els.fleetEvidenceDownloadBtn?.classList.add('hidden');
      if (els.fleetEvidenceEmpty) {
        els.fleetEvidenceEmpty.textContent = 'Capturando pantalla de la PC remota...';
        els.fleetEvidenceEmpty.classList.remove('hidden');
      }
      els.fleetEvidenceImg?.classList.add('hidden');
      els.fleetEvidenceDiagBox?.classList.add('hidden');
      els.fleetEvidenceModalOverlay.classList.remove('hidden');
    } else if (els.fleetEvidenceStatusPill) {
      els.fleetEvidenceStatusPill.className = 'pill pill-cyan';
      els.fleetEvidenceStatusPill.textContent = 'Actualizando...';
    }

    if (!window.letopBridge?.captureRemotePcScreen) {
      if (targetInfo.targetId) {
        await sendSelectedFleetAction('capture_screenshot', els.fleetEvidenceRetryBtn);
      } else if (els.fleetEvidenceEmpty) {
        els.fleetEvidenceEmpty.textContent = 'Actualiza la app para usar captura directa de pantalla.';
      }
      return;
    }

    const res = await window.letopBridge.captureRemotePcScreen({
      deviceId: targetInfo.deviceId || '',
      targetId: targetInfo.targetId || '',
      printerAssetId: targetInfo.printerAssetId || '',
      mode,
      maxWidth: 1280,
      quality: 74,
    });
    if (reqToken !== fleetEvidenceRequestToken || els.fleetEvidenceModalOverlay?.classList.contains('hidden')) return;

    if (res?.ok && res.transport === 'gateway' && res.screenshot?.dataUrl) {
      if (els.fleetEvidenceStatusPill) {
        els.fleetEvidenceStatusPill.className = 'pill pill-green';
        els.fleetEvidenceStatusPill.textContent = els.fleetEvidenceLiveToggle?.checked ? 'En vivo · Directo' : 'Recibido · Directo';
      }
      if (els.fleetEvidenceModalMeta) {
        const dims = res.screenshot.width && res.screenshot.height ? ` (${res.screenshot.width}×${res.screenshot.height})` : '';
        els.fleetEvidenceModalMeta.textContent = `${res.message || 'Captura directa recibida.'}${dims} · ${formatTime(res.screenshot.capturedAt || new Date().toISOString())}`;
      }
      if (els.fleetEvidenceEmpty) els.fleetEvidenceEmpty.classList.add('hidden');
      if (els.fleetEvidenceImg) {
        els.fleetEvidenceImg.src = res.screenshot.dataUrl;
        els.fleetEvidenceImg.classList.remove('hidden');
      }
      els.fleetEvidenceDownloadBtn?.classList.remove('hidden');
      if (els.fleetEvidenceLiveToggle?.checked) {
        fleetEvidenceLiveTimer = setTimeout(() => {
          if (lastEvidenceTarget && els.fleetEvidenceLiveToggle?.checked && !els.fleetEvidenceModalOverlay?.classList.contains('hidden')) {
            void openRemotePcScreen(lastEvidenceTarget, { silentRefresh: true });
          }
        }, 3000);
      }
      return;
    }

    if (res?.ok && res.transport === 'supabase_command' && res.commandId) {
      if (els.fleetEvidenceModalMeta) {
        els.fleetEvidenceModalMeta.textContent = `${machine} · esperando captura vía nube Supabase...`;
      }
      void pollFleetCommandEvidence(res.commandId, { printerName: label, machineName: machine }, 'capture_screenshot', 0);
      return;
    }

    if (els.fleetEvidenceStatusPill) {
      els.fleetEvidenceStatusPill.className = 'pill pill-danger';
      els.fleetEvidenceStatusPill.textContent = 'Error';
    }
    if (els.fleetEvidenceModalMeta) {
      els.fleetEvidenceModalMeta.textContent = res?.message || 'No se pudo capturar la pantalla remota.';
    }
    if (!silentRefresh && els.fleetEvidenceEmpty) {
      els.fleetEvidenceEmpty.textContent = res?.message || 'No se pudo capturar la pantalla remota.';
      els.fleetEvidenceEmpty.classList.remove('hidden');
    }
  }

  function openFleetEvidencePending(printer, actionKey) {
    if (!els.fleetEvidenceModalOverlay) return;
    lastEvidencePrinter = printer;
    const isShot = actionKey === 'capture_screenshot';
    if (els.fleetEvidenceModalTitle) {
      els.fleetEvidenceModalTitle.textContent = isShot
        ? `Pantalla remota · ${printer.printerName}`
        : `Diagnóstico remoto · ${printer.printerName}`;
    }
    if (els.fleetEvidenceModalMeta) {
      els.fleetEvidenceModalMeta.textContent = `${printer.machineName || 'Estación'} · solicitando captura al puente Windows...`;
    }
    if (els.fleetEvidenceStatusPill) {
      els.fleetEvidenceStatusPill.className = 'pill pill-amber';
      els.fleetEvidenceStatusPill.textContent = 'Esperando PC...';
    }
    els.fleetEvidenceModeSelect?.classList.toggle('hidden', !isShot);
    els.fleetEvidenceDownloadBtn?.classList.add('hidden');
    if (els.fleetEvidenceRetryBtn) {
      els.fleetEvidenceRetryBtn.classList.toggle('hidden', !isShot);
    }
    if (els.fleetEvidenceEmpty) {
      els.fleetEvidenceEmpty.textContent = isShot
        ? 'Capturando pantalla de la PC remota...'
        : 'Ejecutando diagnóstico del puente remoto...';
      els.fleetEvidenceEmpty.classList.remove('hidden');
    }
    els.fleetEvidenceImg?.classList.add('hidden');
    els.fleetEvidenceDiagBox?.classList.add('hidden');
    els.fleetEvidenceModalOverlay.classList.remove('hidden');
  }

  async function pollFleetCommandEvidence(commandId, printer, actionKey, attempt = 0) {
    if (!window.letopBridge?.pollAdminCommandResult) return;
    const res = await window.letopBridge.pollAdminCommandResult(commandId);
    if (res?.done) {
      if (els.fleetEvidenceStatusPill) {
        els.fleetEvidenceStatusPill.className = res.ok ? 'pill pill-green' : 'pill pill-danger';
        els.fleetEvidenceStatusPill.textContent = res.ok ? 'Recibido' : 'Error';
      }
      if (els.fleetEvidenceModalMeta) {
        els.fleetEvidenceModalMeta.textContent = res.message || (res.ok ? 'Evidencia recibida.' : 'No se recibió evidencia.');
      }
      if (res.ok && actionKey === 'capture_screenshot' && res.screenshot?.dataUrl) {
        if (els.fleetEvidenceEmpty) els.fleetEvidenceEmpty.classList.add('hidden');
        if (els.fleetEvidenceImg) {
          els.fleetEvidenceImg.src = res.screenshot.dataUrl;
          els.fleetEvidenceImg.classList.remove('hidden');
        }
        els.fleetEvidenceDownloadBtn?.classList.remove('hidden');
        if (els.fleetEvidenceLiveToggle?.checked && lastEvidenceTarget) {
          fleetEvidenceLiveTimer = setTimeout(() => {
            if (lastEvidenceTarget && els.fleetEvidenceLiveToggle?.checked && !els.fleetEvidenceModalOverlay?.classList.contains('hidden')) {
              void openRemotePcScreen(lastEvidenceTarget, { silentRefresh: true });
            }
          }, 3000);
        }
        return;
      }
      if (res.ok && actionKey === 'bridge_diagnostics' && res.diagnostics && els.fleetEvidenceDiagBox) {
        const d = res.diagnostics;
        const rows = [
          ['Versión Bridge', `v${d.bridgeVersion || '--'}`],
          ['Worker Win32', d.workerActive ? `Activo (${d.workerAvgLatencyMs ?? '--'} ms)` : 'Inactivo'],
          ['RIP / App abierta', d.targetFound ? 'Detectada' : 'No abierta'],
          ['UIPI Admin', d.uipiBlocked ? 'Bloqueado (ejecutar como Admin)' : 'OK'],
          ['Calibración', `Play:${d.playCalibrated ? 'OK' : 'NO'} · Pausa:${d.pauseResumeCalibrated ? 'OK' : 'NO'}`],
          ['Realtime', d.realtimeSubscribed ? 'Conectado' : 'Sin canal'],
        ];
        els.fleetEvidenceDiagBox.replaceChildren(
          ...rows.map(([k, v]) => {
            const box = document.createElement('div');
            box.className = 'fleet-diag-item';
            const lbl = document.createElement('small');
            lbl.className = 'meta-muted';
            lbl.textContent = k;
            const val = document.createElement('strong');
            val.textContent = v;
            box.append(lbl, val);
            return box;
          }),
        );
        if (els.fleetEvidenceEmpty) els.fleetEvidenceEmpty.classList.add('hidden');
        els.fleetEvidenceDiagBox.classList.remove('hidden');
        return;
      }
      if (els.fleetEvidenceEmpty) {
        els.fleetEvidenceEmpty.textContent = res.message || 'No se pudo obtener la evidencia remota.';
        els.fleetEvidenceEmpty.classList.remove('hidden');
      }
      return;
    }

    if (attempt < 15 && !els.fleetEvidenceModalOverlay?.classList.contains('hidden')) {
      fleetEvidencePollTimer = setTimeout(() => {
        void pollFleetCommandEvidence(commandId, printer, actionKey, attempt + 1);
      }, 1200);
    } else if (!els.fleetEvidenceModalOverlay?.classList.contains('hidden')) {
      if (els.fleetEvidenceStatusPill) {
        els.fleetEvidenceStatusPill.className = 'pill pill-amber';
        els.fleetEvidenceStatusPill.textContent = 'Tiempo agotado';
      }
      if (els.fleetEvidenceEmpty) {
        els.fleetEvidenceEmpty.textContent = 'La PC remota tardó en responder. Verifica que esté encendida y en línea.';
      }
    }
  }

  let latestFleetOverview = null;
  let selectedFleetTargetId = '';
  let fleetCancelArmedAt = 0;

  function getSelectedFleetPrinter() {
    const printers = Array.isArray(latestFleetOverview?.printers) ? latestFleetOverview.printers : [];
    return printers.find((p) => p.targetId === selectedFleetTargetId) || printers[0] || null;
  }

  async function sendSelectedFleetAction(actionKey, triggerBtn = null) {
    const printer = getSelectedFleetPrinter();
    if (!printer) {
      showToast('Selecciona primero una impresora.', 'error');
      return;
    }
    if (actionKey === 'cancel') {
      const now = Date.now();
      if (now - fleetCancelArmedAt > 4000) {
        fleetCancelArmedAt = now;
        if (els.fleetCancelSelectedBtn) {
          els.fleetCancelSelectedBtn.textContent = `Confirmar cancelar (${printer.printerName})`;
          setTimeout(() => {
            if (Date.now() - fleetCancelArmedAt >= 3900 && els.fleetCancelSelectedBtn) {
              els.fleetCancelSelectedBtn.textContent = 'Cancelar impresión';
            }
          }, 4100);
        }
        showToast('Pulsa otra vez "Cancelar impresión" para confirmar.', 'info');
        return;
      }
      fleetCancelArmedAt = 0;
      if (els.fleetCancelSelectedBtn) els.fleetCancelSelectedBtn.textContent = 'Cancelar impresión';
    }

    if (triggerBtn) triggerBtn.disabled = true;
    const isEvidenceAction = actionKey === 'capture_screenshot' || actionKey === 'bridge_diagnostics';
    if (isEvidenceAction) openFleetEvidencePending(printer, actionKey);
    const cmdRes = await window.letopBridge.sendAdminFleetCommand({
      targetId: printer.targetId,
      printerAssetId: printer.printerAssetId,
      deviceId: printer.deviceId,
      actionKey,
    });
    if (triggerBtn) triggerBtn.disabled = false;
    showToast(cmdRes?.message || 'Orden enviada.', cmdRes?.ok ? 'success' : 'error');
    if (isEvidenceAction && cmdRes?.ok && cmdRes.commandId) {
      void pollFleetCommandEvidence(cmdRes.commandId, printer, actionKey, 0);
    } else if (isEvidenceAction && !cmdRes?.ok) {
      if (els.fleetEvidenceStatusPill) {
        els.fleetEvidenceStatusPill.className = 'pill pill-danger';
        els.fleetEvidenceStatusPill.textContent = 'Error';
      }
      if (els.fleetEvidenceEmpty) {
        els.fleetEvidenceEmpty.textContent = cmdRes?.message || 'No se pudo enviar la orden.';
      }
    }
  }

  function renderFleetSelectedControls() {
    const printer = getSelectedFleetPrinter();
    if (!printer) {
      if (els.fleetTowerSubtitle) els.fleetTowerSubtitle.textContent = 'Controlando: sin impresora seleccionada';
      els.fleetSelectedUipiBanner?.classList.add('hidden');
      els.fleetActiveControlCard?.classList.add('hidden');
      return;
    }
    selectedFleetTargetId = printer.targetId;
    if (els.fleetTowerSubtitle) {
      els.fleetTowerSubtitle.textContent = `Controlando: ${printer.printerName}`;
    }
    if (els.fleetSelectedUipiBanner) {
      els.fleetSelectedUipiBanner.classList.toggle('hidden', !printer.uipiBlocked);
    }
    if (els.fleetSelectedUipiTitle) {
      els.fleetSelectedUipiTitle.textContent = `Permisos de Windows requeridos (${printer.printerName})`;
    }
    if (els.fleetActiveControlCard) {
      els.fleetActiveControlCard.classList.remove('hidden');
    }
    if (els.fleetActiveJobKicker) {
      els.fleetActiveJobKicker.textContent = `TRABAJO EN CURSO · ${String(printer.printerName || '').toUpperCase()}`;
    }
    if (els.fleetActiveJobName) {
      els.fleetActiveJobName.textContent =
        printer.activeJobTitle || printer.targetProcessName || printer.detectedStatusText || 'Sin trabajo activo visible';
    }
    if (els.fleetHeroPauseKicker) {
      els.fleetHeroPauseKicker.textContent = `ACCIÓN PRINCIPAL · ${String(printer.printerName || '').toUpperCase()}`;
    }
  }

  async function refreshFleetTower() {
    if (!window.letopBridge?.getAdminFleetOverview || !els.fleetTowerGrid) return;
    const res = await window.letopBridge.getAdminFleetOverview();
    if (!res?.ok) {
      const empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = res?.message || 'No se pudo cargar la Torre de Control.';
      els.fleetPrintersGrid?.replaceChildren(empty.cloneNode(true));
      els.fleetTowerGrid.replaceChildren(empty);
      els.fleetActiveControlCard?.classList.add('hidden');
      els.fleetWarningsPanel?.classList.add('hidden');
      return;
    }

    latestFleetOverview = res;
    const nodes = Array.isArray(res.nodes) ? res.nodes : [];
    const printers = Array.isArray(res.printers) ? res.printers : [];
    const warnings = Array.isArray(res.warnings) ? res.warnings : [];
    const onlineCount = nodes.filter((n) => n.online).length;

    if (els.fleetTowerOnlinePill) {
      els.fleetTowerOnlinePill.textContent = `${onlineCount}/${nodes.length} PCs en línea`;
      els.fleetTowerOnlinePill.className = onlineCount > 0 ? 'pill pill-success' : 'pill pill-neutral';
    }
    if (els.fleetTowerPrintersPill) {
      els.fleetTowerPrintersPill.textContent = `${printers.length} impresoras`;
    }

    // 0. Ubicación en vivo de equipos Android (instaladores y entregas)
    const liveLocations = Array.isArray(res.liveLocations) ? res.liveLocations : [];
    const activeLocCount = liveLocations.filter((l) => l.active).length;
    if (els.liveFieldLocationsCountPill) {
      els.liveFieldLocationsCountPill.textContent = activeLocCount > 0
        ? `${activeLocCount} en ruta`
        : (liveLocations.length > 0 ? `${liveLocations.length} reciente(s)` : '0 en ruta');
      els.liveFieldLocationsCountPill.className = activeLocCount > 0 ? 'pill pill-success' : 'pill pill-neutral';
    }
    if (els.liveFieldLocationsList) {
      if (!liveLocations.length) {
        const emptyLoc = document.createElement('div');
        emptyLoc.className = 'empty-box';
        emptyLoc.textContent = 'Sin equipos en ruta en este momento. Activa «Iniciar ruta en vivo» desde la app Android para ver su posición aquí.';
        els.liveFieldLocationsList.replaceChildren(emptyLoc);
      } else {
        const lFrag = document.createDocumentFragment();
        const fmtRel = (iso) => {
          const ts = iso ? Date.parse(iso) : 0;
          if (!ts) return '—';
          const sec = Math.max(0, Math.round((Date.now() - ts) / 1000));
          if (sec < 60) return `hace ${sec}s`;
          const min = Math.round(sec / 60);
          if (min < 60) return `hace ${min} min`;
          const hrs = Math.round(min / 60);
          return `hace ${hrs} h`;
        };
        for (const loc of liveLocations) {
          const card = document.createElement('article');
          card.className = `live-location-card${loc.active ? ' is-active' : ''}`;

          const top = document.createElement('div');
          top.className = 'live-location-head';
          const titleWrap = document.createElement('div');
          const name = document.createElement('strong');
          name.textContent = loc.displayName || 'Equipo móvil';
          titleWrap.appendChild(name);
          if (loc.routeLabel) {
            const sub = document.createElement('div');
            sub.className = 'live-location-route';
            sub.textContent = loc.routeLabel;
            titleWrap.appendChild(sub);
          }
          const badge = document.createElement('span');
          badge.className = loc.active ? 'pill pill-success' : 'pill pill-neutral';
          badge.textContent = loc.active ? 'En ruta' : 'Última pos.';
          top.append(titleWrap, badge);

          const meta = document.createElement('div');
          meta.className = 'live-location-meta';
          const metaParts = [
            fmtRel(loc.updatedAt),
            loc.speedKmh != null ? `${Math.round(loc.speedKmh)} km/h` : null,
            loc.batteryPct != null ? `Bat ${Math.round(loc.batteryPct)}%` : null,
            loc.accuracyM != null ? `±${Math.round(loc.accuracyM)} m` : null,
          ].filter(Boolean);
          meta.textContent = metaParts.join(' · ');

          card.append(top, meta);
          if (loc.lastCheckinNote) {
            const ci = document.createElement('div');
            ci.className = 'live-location-checkin';
            ci.textContent = `Check-in: ${loc.lastCheckinNote}${loc.lastCheckinAt ? ` (${fmtRel(loc.lastCheckinAt)})` : ''}`;
            card.appendChild(ci);
          }

          const actions = document.createElement('div');
          actions.className = 'live-location-actions';
          const coords = document.createElement('span');
          coords.className = 'live-location-coords';
          coords.textContent = `${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}`;
          const mapBtn = document.createElement('button');
          mapBtn.type = 'button';
          mapBtn.className = 'btn btn-cyan btn-sm';
          mapBtn.textContent = 'Abrir en Google Maps';
          mapBtn.addEventListener('click', () => {
            const url = `https://www.google.com/maps?q=${encodeURIComponent(`${loc.lat},${loc.lng}`)}`;
            if (window.letopBridge?.openExternal) {
              void window.letopBridge.openExternal(url);
            } else {
              window.open(url, '_blank', 'noopener,noreferrer');
            }
          });
          actions.append(coords, mapBtn);
          card.appendChild(actions);
          lFrag.appendChild(card);
        }
        els.liveFieldLocationsList.replaceChildren(lFrag);
      }
    }

    if (!selectedFleetTargetId || !printers.some((p) => p.targetId === selectedFleetTargetId)) {
      selectedFleetTargetId = printers[0]?.targetId || '';
    }

    // 1. Impresoras conectadas (tarjetas seleccionables estilo Web)
    if (els.fleetPrintersGrid) {
      if (!printers.length) {
        const emptyP = document.createElement('div');
        emptyP.className = 'empty-box';
        emptyP.textContent = 'No hay impresoras vinculadas en esta sucursal todavía.';
        els.fleetPrintersGrid.replaceChildren(emptyP);
      } else {
        const pFrag = document.createDocumentFragment();
        printers.forEach((p, pIdx) => {
          const isSelected = p.targetId === selectedFleetTargetId;
          const card = document.createElement('article');
          card.className = `fleet-printer-card${isSelected ? ' is-selected' : ''}`;
          if (pIdx < 10) card.style.setProperty('--stagger-i', String(pIdx));
          card.setAttribute('role', 'button');
          card.tabIndex = 0;
          const selectThis = () => {
            selectedFleetTargetId = p.targetId;
            for (const el of els.fleetPrintersGrid.querySelectorAll('.fleet-printer-card')) {
              el.classList.remove('is-selected');
            }
            card.classList.add('is-selected');
            renderFleetSelectedControls();
          };
          card.addEventListener('click', (ev) => {
            if (ev.target.closest('button')) return;
            selectThis();
          });
          card.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault();
              selectThis();
            }
          });

          const head = document.createElement('div');
          head.className = 'fleet-printer-card-head';
          const dot = document.createElement('span');
          dot.className = `fleet-printer-dot ${p.appRunning ? 'is-running' : (p.online ? 'is-warn' : '')}`;
          const titleWrap = document.createElement('div');
          titleWrap.style.minWidth = '0';
          const nameEl = document.createElement('h3');
          nameEl.className = 'art-card-title';
          nameEl.textContent = p.printerName;
          const subEl = document.createElement('div');
          subEl.className = 'art-card-sub';
          subEl.textContent = [
            p.machineName || 'Sin PC',
            p.bridgeVersion ? `v${p.bridgeVersion}` : null,
            p.targetProcessName || null,
          ].filter(Boolean).join(' · ');
          titleWrap.appendChild(nameEl);
          titleWrap.appendChild(subEl);
          head.appendChild(dot);
          head.appendChild(titleWrap);
          card.appendChild(head);

          const jobBox = document.createElement('div');
          jobBox.className = 'fleet-job-box';
          const jobRow = document.createElement('div');
          jobRow.className = 'fleet-job-row';
          const jobTitle = document.createElement('span');
          jobTitle.className = 'fleet-job-title';
          jobTitle.textContent = p.activeJobTitle || p.targetProcessName || 'Sin trabajo activo visible';
          jobRow.appendChild(jobTitle);
          if (p.progressPercent !== null && p.progressPercent !== undefined) {
            const pct = document.createElement('span');
            pct.className = 'pill pill-success';
            pct.textContent = `${p.progressPercent}%`;
            jobRow.appendChild(pct);
          }
          jobBox.appendChild(jobRow);
          const timeSub = document.createElement('span');
          timeSub.className = 'meta-muted';
          timeSub.textContent = p.updatedAt ? `Última lectura: ${formatTime(p.updatedAt)}` : 'Sin lectura reciente';
          jobBox.appendChild(timeSub);
          card.appendChild(jobBox);

          const tags = document.createElement('div');
          tags.className = 'art-tags-row';
          const appTag = document.createElement('span');
          appTag.className = `pill ${p.appRunning ? 'pill-success' : 'pill-amber'}`;
          appTag.textContent = p.appRunning ? 'App activa' : 'App cerrada';
          tags.appendChild(appTag);

          const stateTag = document.createElement('span');
          stateTag.className = 'pill pill-neutral';
          stateTag.textContent = p.online ? 'Lista' : 'Sin señal';
          tags.appendChild(stateTag);

          if (p.wDriveConnected) {
            const wTag = document.createElement('span');
            wTag.className = 'pill pill-success';
            wTag.textContent = 'W: Conectada';
            tags.appendChild(wTag);
          }
          if (p.uipiBlocked) {
            const uTag = document.createElement('span');
            uTag.className = 'pill pill-danger';
            uTag.textContent = 'UIPI Admin';
            tags.appendChild(uTag);
          }
          card.appendChild(tags);

          const quickBtns = document.createElement('div');
          quickBtns.className = 'fleet-printer-actions';
          const screenBtn = document.createElement('button');
          screenBtn.type = 'button';
          screenBtn.className = 'btn btn-ghost btn-sm';
          screenBtn.textContent = 'Ver pantalla';
          screenBtn.addEventListener('click', () => {
            selectedFleetTargetId = p.targetId;
            renderFleetSelectedControls();
            void openRemotePcScreen({
              deviceId: p.deviceId,
              targetId: p.targetId,
              printerAssetId: p.printerAssetId,
              label: p.printerName,
              machineName: p.machineName,
            });
          });
          quickBtns.appendChild(screenBtn);

          const diagBtn = document.createElement('button');
          diagBtn.type = 'button';
          diagBtn.className = 'btn btn-ghost btn-sm';
          diagBtn.textContent = 'Diagnosticar';
          diagBtn.addEventListener('click', async () => {
            selectedFleetTargetId = p.targetId;
            renderFleetSelectedControls();
            await sendSelectedFleetAction('bridge_diagnostics', diagBtn);
          });
          quickBtns.appendChild(diagBtn);
          card.appendChild(quickBtns);

          pFrag.appendChild(card);
        });
        els.fleetPrintersGrid.replaceChildren(pFrag);
      }
    }

    // 2. Avisos del taller
    if (els.fleetWarningsPanel && els.fleetWarningsList) {
      els.fleetWarningsPanel.classList.toggle('hidden', warnings.length === 0);
      if (els.fleetWarningsTitle) {
        els.fleetWarningsTitle.textContent = `⚠ Avisos del taller (${warnings.length})`;
      }
      const wFrag = document.createDocumentFragment();
      for (const w of warnings) {
        const item = document.createElement('div');
        item.className = `fleet-warning-item${w.severity === 'danger' ? ' is-danger' : ''}`;
        const strong = document.createElement('strong');
        strong.textContent = w.printerName;
        const msg = document.createElement('span');
        msg.textContent = w.title;
        const act = document.createElement('span');
        act.className = 'fleet-warning-action';
        act.textContent = `Acción recomendada: ${w.action}`;
        item.appendChild(strong);
        item.appendChild(msg);
        item.appendChild(act);
        wFrag.appendChild(item);
      }
      els.fleetWarningsList.replaceChildren(wFrag);
    }

    // 3. Panel de mando principal de la impresora seleccionada
    renderFleetSelectedControls();

    // 4. Resumen de estaciones PC (diseño, oficina, impresión) + asignación inline
    populateAdminPackageAndTargetSelects(nodes);
    void refreshAdminExecutiveSummary();
    void refreshRemoteScriptsHistory();
    void refreshZeroTouchVaultStatus();

    if (!nodes.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = 'No hay estaciones Windows registradas en esta sucursal todavía.';
      els.fleetTowerGrid.replaceChildren(empty);
      return;
    }

    const currentVersion = String(appState?.appVersion || '').trim();
    const frag = document.createDocumentFragment();
    for (const node of nodes) {
      const health = computeNodeHealth(node, currentVersion);
      const card = document.createElement('article');
      card.className = `fleet-node-card is-${health.level}`;

      const head = document.createElement('div');
      head.className = 'card-head';
      const titleWrap = document.createElement('div');
      const h3 = document.createElement('h3');
      h3.className = 'art-card-title';
      h3.textContent = node.displayName || node.hostname || 'Estación';
      const sub = document.createElement('div');
      sub.className = 'art-card-sub';
      sub.textContent = [
        node.assignedPerson ? `Persona: ${node.assignedPerson}` : null,
        node.assignedArea ? `Área: ${node.assignedArea}` : null,
        node.lanIp ? `LAN ${node.lanIp}` : null,
        node.tailscaleIp ? `TS ${node.tailscaleIp}` : null,
        node.bridgeVersion ? `v${node.bridgeVersion}` : null,
      ].filter(Boolean).join(' · ') || 'Sin IP reportada';
      titleWrap.appendChild(h3);
      titleWrap.appendChild(sub);

      const statusPill = document.createElement('span');
      statusPill.className = node.online ? 'pill pill-success' : 'pill pill-neutral';
      statusPill.textContent = node.online ? 'En línea' : 'Fuera de línea';
      head.appendChild(titleWrap);
      head.appendChild(statusPill);
      card.appendChild(head);

      const metricsRow = document.createElement('div');
      metricsRow.className = 'art-tags-row';
      for (const label of [
        node.cpuPercent !== null ? `CPU ${node.cpuPercent}%` : null,
        node.ramPercent !== null ? `RAM ${node.ramPercent}%` : null,
        node.diskFreeGb !== null ? `Disco libre ${node.diskFreeGb} GB` : null,
        Array.isArray(node.mountedDrives) && node.mountedDrives.length ? `Discos: ${node.mountedDrives.map((d) => d.letter).join(' ')}` : null,
        node.updatedAt ? `Última señal ${formatTime(node.updatedAt)}` : null,
      ].filter(Boolean)) {
        const chip = document.createElement('span');
        chip.className = 'art-tag-pill';
        chip.textContent = label;
        metricsRow.appendChild(chip);
      }
      for (const al of health.alerts) {
        const aChip = document.createElement('span');
        aChip.className = `fleet-health-chip is-${al.severity}`;
        aChip.textContent = al.text;
        metricsRow.appendChild(aChip);
      }
      card.appendChild(metricsRow);

      if (node.deviceId && window.letopBridge?.dispatchAdminRemoteScript) {
        const remoteBar = document.createElement('div');
        remoteBar.className = 'fleet-node-remote-actions';

        const consoleBtn = document.createElement('button');
        consoleBtn.type = 'button';
        consoleBtn.className = 'btn btn-ghost btn-sm';
        consoleBtn.textContent = 'Consola PS';
        consoleBtn.addEventListener('click', () => {
          if (els.remoteScriptTargetSelect) els.remoteScriptTargetSelect.value = node.deviceId;
          els.remoteScriptBodyInput?.focus();
          els.remoteScriptBodyInput?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
        remoteBar.appendChild(consoleBtn);

        const tsBtn = document.createElement('button');
        tsBtn.type = 'button';
        tsBtn.className = 'btn btn-ghost btn-sm';
        tsBtn.textContent = 'Reconectar Tailscale';
        tsBtn.addEventListener('click', async () => {
          tsBtn.disabled = true;
          try {
            const res = await window.letopBridge.dispatchAdminRemoteScript({
              targetDeviceId: node.deviceId,
              shell: 'powershell',
              title: 'Reconectar Tailscale y discos',
              scriptBody: 'tailscale status; tailscale up --unattended; net use',
            });
            showToast(res?.message || (res?.ok ? 'Comando enviado a esta PC.' : 'No se pudo enviar.'), res?.ok ? 'success' : 'error');
            if (res?.ok) void refreshRemoteScriptsHistory();
          } finally {
            tsBtn.disabled = false;
          }
        });
        remoteBar.appendChild(tsBtn);

        const restartBtn = document.createElement('button');
        restartBtn.type = 'button';
        restartBtn.className = 'btn btn-ghost btn-sm';
        restartBtn.textContent = 'Reiniciar Control';
        restartBtn.addEventListener('click', async () => {
          restartBtn.disabled = true;
          try {
            const scriptBody = [
              '$proc = Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "*Visual Corp Control*" } | Select-Object -First 1;',
              '$exe = if ($proc -and $proc.Path) { $proc.Path } elseif (Test-Path "$env:LOCALAPPDATA\\Programs\\Visual Corp Control\\Visual Corp Control.exe") { "$env:LOCALAPPDATA\\Programs\\Visual Corp Control\\Visual Corp Control.exe" } else { "$env:LOCALAPPDATA\\Programs\\visualcorp-letop-bridge\\Visual Corp Control.exe" };',
              'Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "*Visual Corp Control*" } | Stop-Process -Force -ErrorAction SilentlyContinue;',
              'Start-Sleep -Seconds 2;',
              'if (Test-Path $exe) { Start-Process $exe; Write-Output "Reiniciado: $exe" } else { Write-Output "No se encontró ejecutable: $exe" }',
            ].join(' ');
            const res = await window.letopBridge.dispatchAdminRemoteScript({
              targetDeviceId: node.deviceId,
              shell: 'powershell',
              title: 'Reiniciar Visual Corp Control (actualizar)',
              scriptBody,
            });
            showToast(res?.message || (res?.ok ? 'Reinicio remoto enviado.' : 'No se pudo enviar.'), res?.ok ? 'success' : 'error');
            if (res?.ok) void refreshRemoteScriptsHistory();
          } finally {
            restartBtn.disabled = false;
          }
        });
        remoteBar.appendChild(restartBtn);

        const diag360Btn = document.createElement('button');
        diag360Btn.type = 'button';
        diag360Btn.className = 'btn btn-ghost btn-sm remote-preset-btn is-diag';
        diag360Btn.textContent = 'Diagnóstico 360°';
        diag360Btn.title = 'Ejecutar Diagnóstico 360° en esta PC y mostrar resultado en el historial';
        diag360Btn.addEventListener('click', async () => {
          diag360Btn.disabled = true;
          try {
            const pb = getRemotePlaybooksList().find((p) => p.id === 'diag_full') || REMOTE_SCRIPT_PRESETS.smbDiag;
            const res = await window.letopBridge.dispatchAdminRemoteScript({
              targetDeviceId: node.deviceId,
              shell: pb.shell || 'powershell',
              title: `${pb.shortLabel || pb.title} · ${node.displayName || node.hostname || 'PC'}`,
              scriptBody: pb.body,
            });
            showToast(res?.message || (res?.ok ? 'Diagnóstico enviado.' : 'Error enviando diagnóstico.'), res?.ok ? 'success' : 'error');
            if (res?.ok) {
              scheduleRemoteHistoryAutoRefresh();
            }
          } finally {
            diag360Btn.disabled = false;
          }
        });
        remoteBar.appendChild(diag360Btn);

        const fixWebdavBtn = document.createElement('button');
        fixWebdavBtn.type = 'button';
        fixWebdavBtn.className = 'btn btn-ghost btn-sm remote-preset-btn is-fix';
        fixWebdavBtn.textContent = 'Autocorregir Discos';
        fixWebdavBtn.title = 'Habilitar WebClient WebDAV (4 GB) y verificar W:/Z: en esta PC';
        fixWebdavBtn.addEventListener('click', async () => {
          fixWebdavBtn.disabled = true;
          try {
            const pb = getRemotePlaybooksList().find((p) => p.id === 'fix_disks_webdav') || REMOTE_SCRIPT_PRESETS.smb;
            const res = await window.letopBridge.dispatchAdminRemoteScript({
              targetDeviceId: node.deviceId,
              shell: pb.shell || 'powershell',
              title: `${pb.shortLabel || pb.title} · ${node.displayName || node.hostname || 'PC'}`,
              scriptBody: pb.body,
            });
            showToast(res?.message || (res?.ok ? 'Autocorrección enviada.' : 'Error enviando autocorrección.'), res?.ok ? 'success' : 'error');
            if (res?.ok) {
              scheduleRemoteHistoryAutoRefresh();
            }
          } finally {
            fixWebdavBtn.disabled = false;
          }
        });
        remoteBar.appendChild(fixWebdavBtn);

        const doctorBtn = document.createElement('button');
        doctorBtn.type = 'button';
        doctorBtn.className = 'btn btn-sm btn-doctor';
        doctorBtn.textContent = 'Auto-Reparar PC';
        doctorBtn.title = 'Ejecutar Auto-Reparar PC (Doctor 1-Clic): Tailscale, WebClient WebDAV, Spooler, Updater y TEMP';
        doctorBtn.addEventListener('click', async () => {
          doctorBtn.disabled = true;
          try {
            const pb = getRemotePlaybooksList().find((p) => p.id === 'auto_doctor') || REMOTE_SCRIPT_PRESETS.smbDiag;
            const res = await window.letopBridge.dispatchAdminRemoteScript({
              targetDeviceId: node.deviceId,
              shell: pb.shell || 'powershell',
              title: `${pb.shortLabel || pb.title} · ${node.displayName || node.hostname || 'PC'}`,
              scriptBody: pb.body,
            });
            showToast(res?.message || (res?.ok ? 'Doctor 1-Clic enviado.' : 'Error enviando Auto-Reparar PC.'), res?.ok ? 'success' : 'error');
            if (res?.ok) {
              scheduleRemoteHistoryAutoRefresh();
            }
          } finally {
            doctorBtn.disabled = false;
          }
        });
        remoteBar.appendChild(doctorBtn);

        if (node.online && window.letopBridge?.remotePcFsDrives) {
          const fsBtn = document.createElement('button');
          fsBtn.type = 'button';
          fsBtn.className = 'btn btn-ghost btn-sm';
          fsBtn.textContent = 'Explorar archivos';
          fsBtn.title = node.pcExplorerAllowed === false
            ? 'Explorador Remoto desactivado en esa PC'
            : 'Explorar discos y archivos de esta PC (estilo AnyDesk)';
          fsBtn.addEventListener('click', () => {
            if (els.remotePcFsTargetSelect) els.remotePcFsTargetSelect.value = node.deviceId;
            document.getElementById('remotePcExplorerCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            void connectRemotePcFs(node.deviceId);
          });
          remoteBar.appendChild(fsBtn);
        }

        if ((node.tailscaleIp || node.lanIp) && window.letopBridge?.launchRemoteDesktop) {
          const rdBtn = document.createElement('button');
          rdBtn.type = 'button';
          rdBtn.className = 'btn btn-cyan btn-sm';
          rdBtn.textContent = 'Controlar PC';
          rdBtn.title = 'Controlar escritorio en vivo vía RustDesk Direct IP';
          rdBtn.addEventListener('click', async () => {
            rdBtn.disabled = true;
            try {
              let res = await window.letopBridge.launchRemoteDesktop({
                mode: 'rustdesk',
                tailscaleIp: node.tailscaleIp,
                lanIp: node.lanIp,
              });
              if (!res?.ok && /RustDesk no está instalado/i.test(res?.message || '') && window.letopBridge?.installApprovedPackage) {
                showToast('RustDesk no está en esta PC Admin. Instalándolo automáticamente vía WinGet...', 'info');
                const inst = await window.letopBridge.installApprovedPackage('rustdesk');
                if (inst?.ok) {
                  res = await window.letopBridge.launchRemoteDesktop({
                    mode: 'rustdesk',
                    tailscaleIp: node.tailscaleIp,
                    lanIp: node.lanIp,
                  });
                } else if (inst?.message) {
                  res = inst;
                }
              }
              showToast(res?.message || (res?.ok ? 'Abriendo RustDesk...' : 'No se pudo abrir RustDesk.'), res?.ok ? 'success' : 'error');
            } finally {
              rdBtn.disabled = false;
            }
          });
          remoteBar.appendChild(rdBtn);

          const rdpBtn = document.createElement('button');
          rdpBtn.type = 'button';
          rdpBtn.className = 'btn btn-ghost btn-sm';
          rdpBtn.textContent = 'RDP';
          rdpBtn.addEventListener('click', async () => {
            const res = await window.letopBridge.launchRemoteDesktop({
              mode: 'rdp',
              tailscaleIp: node.tailscaleIp,
              lanIp: node.lanIp,
            });
            showToast(res?.message || (res?.ok ? 'Abriendo RDP...' : 'No se pudo abrir RDP.'), res?.ok ? 'success' : 'error');
          });
          remoteBar.appendChild(rdpBtn);
        }

        if (!node.rustdeskInstalled && window.letopBridge?.provisionRemoteRustDesk) {
          const instRdBtn = document.createElement('button');
          instRdBtn.type = 'button';
          instRdBtn.className = 'btn btn-ghost btn-sm';
          instRdBtn.textContent = 'Instalar RustDesk';
          instRdBtn.addEventListener('click', async () => {
            instRdBtn.disabled = true;
            try {
              const res = await window.letopBridge.provisionRemoteRustDesk({ targetDeviceId: node.deviceId });
              showToast(res?.message || (res?.ok ? 'Aprovisionamiento enviado.' : 'Error enviando RustDesk.'), res?.ok ? 'success' : 'error');
              if (res?.ok) void refreshRemoteScriptsHistory();
            } finally {
              instRdBtn.disabled = false;
            }
          });
          remoteBar.appendChild(instRdBtn);
        }

        if (node.parsecPeerId && window.letopBridge?.launchRemoteDesktop) {
          const parsecBtn = document.createElement('button');
          parsecBtn.type = 'button';
          parsecBtn.className = 'btn btn-ghost btn-sm';
          parsecBtn.textContent = 'Parsec';
          parsecBtn.addEventListener('click', async () => {
            const res = await window.letopBridge.launchRemoteDesktop({
              mode: 'parsec',
              parsecPeerId: node.parsecPeerId,
            });
            showToast(res?.message || (res?.ok ? 'Abriendo Parsec...' : 'No se pudo abrir Parsec.'), res?.ok ? 'success' : 'error');
          });
          remoteBar.appendChild(parsecBtn);
        }

        const linkedPrinter = printers.find((p) => p.deviceId === node.deviceId);
        if (node.online) {
          const pcScreenBtn = document.createElement('button');
          pcScreenBtn.type = 'button';
          pcScreenBtn.className = 'btn btn-ghost btn-sm';
          pcScreenBtn.textContent = 'Ver pantalla';
          pcScreenBtn.title = 'Capturar pantalla en vivo vía LAN/Tailscale (o RIP)';
          pcScreenBtn.addEventListener('click', () => {
            if (linkedPrinter) {
              selectedFleetTargetId = linkedPrinter.targetId;
              renderFleetSelectedControls();
            }
            void openRemotePcScreen({
              deviceId: node.deviceId,
              targetId: linkedPrinter?.targetId || '',
              printerAssetId: linkedPrinter?.printerAssetId || '',
              label: node.displayName || node.hostname || 'PC Taller',
              machineName: node.hostname || node.displayName || '',
            });
          });
          remoteBar.appendChild(pcScreenBtn);
        }
        if (linkedPrinter) {
          const diagBtn = document.createElement('button');
          diagBtn.type = 'button';
          diagBtn.className = 'btn btn-ghost btn-sm';
          diagBtn.textContent = 'Diagnosticar';
          diagBtn.addEventListener('click', async () => {
            selectedFleetTargetId = linkedPrinter.targetId;
            renderFleetSelectedControls();
            await sendSelectedFleetAction('bridge_diagnostics', diagBtn);
          });
          remoteBar.appendChild(diagBtn);

          if (window.letopBridge?.sendAdminFleetCommand) {
            const remoteOps = [
              ['trigger_update', 'Actualizar App', { includeRustDesk: false }],
              ['one_click_setup', '1-Clic Red/SMB', { includeRustDesk: true, forceMigrate: false }],
              ['configure_bridge', 'Configurar Cola W:', { artQueueDirPath: 'W:\\', artQueueWorkerEnabled: true }],
            ];
            for (const [actKey, label, params] of remoteOps) {
              const opBtn = document.createElement('button');
              opBtn.type = 'button';
              opBtn.className = 'btn btn-ghost btn-sm';
              opBtn.textContent = label;
              opBtn.addEventListener('click', async () => {
                opBtn.disabled = true;
                try {
                  const res = await window.letopBridge.sendAdminFleetCommand({
                    targetId: linkedPrinter.targetId,
                    printerAssetId: linkedPrinter.printerAssetId,
                    deviceId: node.deviceId,
                    actionKey: actKey,
                    params,
                  });
                  showToast(res?.message || (res?.ok ? `${label} enviado.` : 'Error enviando orden.'), res?.ok ? 'success' : 'error');
                } finally {
                  opBtn.disabled = false;
                }
              });
              remoteBar.appendChild(opBtn);
            }
          }
        }

        let msgInlineForm = null;
        if (window.letopBridge?.sendFleetMessage) {
          msgInlineForm = document.createElement('form');
          msgInlineForm.className = 'fleet-assign-form hidden';
          const msgInput = document.createElement('input');
          msgInput.type = 'text';
          msgInput.className = 'input input-compact';
          msgInput.placeholder = `Mensaje directo para ${node.displayName || node.hostname || 'esta PC'}...`;
          msgInput.maxLength = 240;
          const msgSendBtn = document.createElement('button');
          msgSendBtn.type = 'submit';
          msgSendBtn.className = 'btn btn-cyan btn-sm';
          msgSendBtn.textContent = 'Enviar aviso';
          msgInlineForm.append(msgInput, msgSendBtn);
          msgInlineForm.addEventListener('submit', async (ev) => {
            ev.preventDefault();
            const text = msgInput.value.trim();
            if (!text) return;
            msgSendBtn.disabled = true;
            try {
              const res = await window.letopBridge.sendFleetMessage({
                targetDeviceId: node.deviceId,
                targetLabel: node.displayName || node.hostname || 'PC',
                body: text,
              });
              showToast(res?.message || (res?.ok ? 'Mensaje enviado.' : 'No se pudo enviar mensaje.'), res?.ok ? 'success' : 'error');
              if (res?.ok) {
                msgInput.value = '';
                msgInlineForm.classList.add('hidden');
              }
            } finally {
              msgSendBtn.disabled = false;
            }
          });

          const msgToggleBtn = document.createElement('button');
          msgToggleBtn.type = 'button';
          msgToggleBtn.className = 'btn btn-ghost btn-sm';
          msgToggleBtn.textContent = 'Mensaje PC';
          msgToggleBtn.addEventListener('click', () => {
            msgInlineForm.classList.toggle('hidden');
            if (!msgInlineForm.classList.contains('hidden')) msgInput.focus();
          });
          remoteBar.appendChild(msgToggleBtn);
        }

        card.appendChild(remoteBar);
        if (msgInlineForm) card.appendChild(msgInlineForm);
      }

      if (node.deviceId && window.letopBridge?.updateDeviceAssignment) {
        const assignForm = document.createElement('form');
        assignForm.className = 'fleet-assign-form';

        const nameInput = document.createElement('input');
        nameInput.type = 'text';
        nameInput.className = 'input input-compact';
        nameInput.placeholder = 'Nombre PC';
        nameInput.value = node.displayName || node.hostname || '';

        const personInput = document.createElement('input');
        personInput.type = 'text';
        personInput.className = 'input input-compact';
        personInput.placeholder = 'Persona asignada';
        personInput.value = node.assignedPerson || '';

        const areaInput = document.createElement('input');
        areaInput.type = 'text';
        areaInput.className = 'input input-compact';
        areaInput.placeholder = 'Área (Ventas, Diseño...)';
        areaInput.value = node.assignedArea || '';

        const roleSelect = document.createElement('select');
        roleSelect.className = 'input select-input input-compact';
        const rolesMap = appState?.pcUsageRoles || {
          impresion_rip: 'Impresión / RIP',
          diseno_oficina: 'Diseño / Oficina',
          ventas_pos: 'Ventas / POS',
          taller_produccion: 'Taller / Producción',
          admin_marketing: 'Admin / Marketing',
        };
        for (const [rKey, rLabel] of Object.entries(rolesMap)) {
          const opt = document.createElement('option');
          opt.value = rKey;
          opt.textContent = rLabel;
          if ((node.stationRole || '') === rKey) opt.selected = true;
          roleSelect.appendChild(opt);
        }

        const saveBtn = document.createElement('button');
        saveBtn.type = 'submit';
        saveBtn.className = 'btn btn-ghost btn-sm';
        saveBtn.textContent = 'Guardar asignación';

        assignForm.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          saveBtn.disabled = true;
          try {
            const upd = await window.letopBridge.updateDeviceAssignment({
              deviceId: node.deviceId,
              displayName: nameInput.value.trim(),
              assignedPerson: personInput.value.trim(),
              assignedArea: areaInput.value.trim(),
              stationRole: roleSelect.value,
            });
            showToast(upd?.message || (upd?.ok ? 'Asignación actualizada.' : 'No se pudo guardar.'), upd?.ok ? 'success' : 'error');
            if (upd?.ok) void refreshFleetTower();
          } finally {
            saveBtn.disabled = false;
          }
        });

        assignForm.appendChild(nameInput);
        assignForm.appendChild(personInput);
        assignForm.appendChild(areaInput);
        assignForm.appendChild(roleSelect);
        assignForm.appendChild(saveBtn);
        card.appendChild(assignForm);
      }

      frag.appendChild(card);
    }
    els.fleetTowerGrid.replaceChildren(frag);
  }

  async function refreshZeroTouchVaultStatus() {
    if (!els.vaultStatusPill || !window.letopBridge?.getZeroTouchStatus) return;
    const res = await window.letopBridge.getZeroTouchStatus().catch((err) => ({
      ok: false,
      message: err?.message || 'Error consultando Supabase Vault.',
    }));
    if (!res?.ok) {
      els.vaultStatusPill.className = 'pill pill-neutral';
      els.vaultStatusPill.textContent = 'Sin conexión Vault';
      if (els.vaultFeedbackText && res?.message) {
        els.vaultFeedbackText.textContent = res.message;
      }
      return;
    }
    if (els.vaultSmbUserInput && !els.vaultSmbUserInput.value && res.smbUsername) {
      els.vaultSmbUserInput.value = res.smbUsername;
    }
    const smbOk = Boolean(res.hasSmbCredential);
    const rdOk = Boolean(res.hasRustdeskPassword);
    els.vaultStatusPill.className = smbOk && rdOk ? 'pill pill-success' : (smbOk || rdOk ? 'pill pill-amber' : 'pill pill-neutral');
    els.vaultStatusPill.textContent = `SMB ${smbOk ? '✓' : '—'} · RustDesk ${rdOk ? '✓' : '—'}`;
    if (els.vaultFeedbackText && res.updatedAt) {
      els.vaultFeedbackText.textContent = `Última actualización Vault: ${formatTime(res.updatedAt)}`;
    }
  }

  const REMOTE_SCRIPT_PRESETS = {
    mouse: {
      shell: 'powershell',
      title: 'Reparar Mouse / USB y HID',
      body: 'Get-PnpDevice -Class Mouse,HIDClass | Where-Object { $_.Status -ne "OK" } | Disable-PnpDevice -Confirm:$false -ErrorAction SilentlyContinue; Get-PnpDevice -Class Mouse,HIDClass | Enable-PnpDevice -Confirm:$false -ErrorAction SilentlyContinue; pnputil /scan-devices',
    },
    optimize: {
      shell: 'powershell',
      title: 'Limpiar temporales y optimizar memoria',
      body: 'Remove-Item "$env:TEMP\\*" -Recurse -Force -ErrorAction SilentlyContinue; ipconfig /flushdns; [System.GC]::Collect(); Get-PSDrive C | Select-Object Name,@{N="LibreGB";E={[math]::Round($_.Free/1GB,2)}}',
    },
    smb: {
      shell: 'powershell',
      title: 'Reconectar discos SMB y Tailscale',
      body: 'tailscale status; net use; Test-NetConnection -ComputerName 100.108.44.121 -Port 445',
    },
    smbDiag: {
      shell: 'powershell',
      title: 'Diagnóstico SMB, Red, Tailscale y RAM',
      body: 'Get-NetIPConfiguration | Where-Object {$_.IPv4Address} | Select InterfaceAlias,@{N="IP";E={$_.IPv4Address.IPAddress -join ","}}; tailscale status; foreach($h in @("192.168.0.102","100.101.73.61","Esteban")){ $t=Test-NetConnection $h -Port 445 -WarningAction SilentlyContinue; "$h => $($t.TcpTestSucceeded)" }; Get-SmbClientConfiguration | Select EnableInsecureGuestLogons,RequireSecuritySignature; net use; Get-Process | Sort WorkingSet64 -Desc | Select -First 8 Name,@{N="MB";E={[math]::Round($_.WorkingSet64/1MB,1)}}',
    },
    smbWin11: {
      shell: 'powershell',
      title: 'Habilitar SMB Win11 y montar W:',
      body: 'Set-SmbClientConfiguration -EnableInsecureGuestLogons $true -RequireSecuritySignature $false -Force; New-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\LanmanWorkstation\\Parameters" -Name "AllowInsecureGuestAuth" -PropertyType DWord -Value 1 -Force | Out-Null; Remove-SmbMapping -LocalPath "W:" -Force -UpdateProfile -ErrorAction SilentlyContinue; New-SmbMapping -LocalPath "W:" -RemotePath "\\\\192.168.0.102\\NEW ARTES FINALES" -Persistent $true',
    },
    spooler: {
      shell: 'powershell',
      title: 'Reiniciar cola de impresión (Spooler)',
      body: 'Restart-Service -Name Spooler -Force; Get-Service Spooler | Format-Table Name,Status -AutoSize',
    },
    procs: {
      shell: 'powershell',
      title: 'Top procesos por CPU y RAM',
      body: 'Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 10 Name,Id,@{N="RAM_MB";E={[math]::Round($_.WorkingSet64/1MB,1)}},@{N="CPU_s";E={[math]::Round($_.CPU,1)}} | Format-Table -AutoSize',
    },
    toast: {
      shell: 'powershell_user',
      title: 'Aviso emergente en pantalla de usuario',
      body: 'Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.MessageBox]::Show("Mensaje de Administración Visual Corp: revisa Visual Corp Control.", "Visual Corp", "OK", "Information") | Out-Null',
    },
    ramClean: {
      shell: 'powershell',
      title: 'Liberar RAM y caché DNS / Explorador',
      body: 'ipconfig /flushdns; Remove-Item "$env:TEMP\\*" -Recurse -Force -ErrorAction SilentlyContinue; [System.GC]::Collect(); $os = Get-CimInstance Win32_OperatingSystem; "RAM libre: $([math]::Round($os.FreePhysicalMemory/1MB,2)) GB"',
    },
    forceUpdate: {
      shell: 'powershell_user',
      title: 'Buscar actualización y reiniciar Control',
      body: '$lnk = Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "*Visual Corp Control*" } | Select-Object -First 1 -ExpandProperty Path; if (-not $lnk) { $lnk = "$env:LOCALAPPDATA\\Programs\\visualcorp-letop-bridge\\Visual Corp Control.exe" }; Write-Output "Control: $lnk"',
    },
  };

  function hasAnyModalOpen() {
    if (document.body.classList.contains('drawer-open')) return true;
    return Array.from(document.querySelectorAll('.modal-overlay')).some(
      (el) => !el.classList.contains('hidden')
    );
  }

  async function syncDockedSuiteEmbed() {
    if (!window.letopBridge?.showSuiteEmbed || !window.letopBridge?.hideSuiteEmbed) return;
    const isPos = activeView === 'pos-suite';
    const isAdmin = activeView === 'admin-suite';
    if ((!isPos && !isAdmin) || hasAnyModalOpen()) {
      await window.letopBridge.hideSuiteEmbed().catch(() => null);
      return;
    }
    const hostEl = isPos ? els.posSuiteEmbedHost : els.adminSuiteEmbedHost;
    if (!hostEl) return;
    const rect = hostEl.getBoundingClientRect();
    if (rect.width < 120 || rect.height < 120) return;
    await window.letopBridge.showSuiteEmbed({
      route: isPos ? activePosSuiteRoute : activeAdminSuiteRoute,
      bounds: {
        x: Math.round(rect.left),
        y: Math.round(rect.top),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      },
    }).catch(() => null);
  }

  function scheduleDockedSuiteEmbedSync() {
    if (suiteEmbedSyncRaf) cancelAnimationFrame(suiteEmbedSyncRaf);
    suiteEmbedSyncRaf = requestAnimationFrame(() => {
      suiteEmbedSyncRaf = null;
      void syncDockedSuiteEmbed();
    });
  }
  window.vcSyncDockedSuiteEmbed = scheduleDockedSuiteEmbedSync;

  async function refreshPosRecentOrders() {
    if (!els.posRecentOrdersStrip || !window.letopBridge?.getAdminPosOrders) return;
    const res = await window.letopBridge.getAdminPosOrders({ limit: 8 });
    const orders = Array.isArray(res?.orders) ? res.orders : [];
    if (!res?.ok || !orders.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = res?.message || 'Aún no hay órdenes POS recientes en esta sucursal.';
      els.posRecentOrdersStrip.replaceChildren(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    for (const order of orders) {
      const card = document.createElement('article');
      card.className = 'pos-order-chip';

      const head = document.createElement('div');
      head.className = 'pos-order-chip-head';
      const codeEl = document.createElement('strong');
      codeEl.textContent = order.sale_code || 'SIN-ID';
      const statusEl = document.createElement('span');
      const pStatus = String(order.payment_status || 'unpaid');
      statusEl.className = pStatus === 'paid' ? 'pill pill-success' : (pStatus === 'partial' ? 'pill pill-amber' : 'pill pill-danger');
      statusEl.textContent = pStatus === 'paid'
        ? `Pagado $${Number(order.total || 0).toFixed(2)}`
        : `Debe $${Number(order.balance_due || 0).toFixed(2)}`;
      head.appendChild(codeEl);
      head.appendChild(statusEl);
      card.appendChild(head);

      const cust = document.createElement('div');
      cust.className = 'art-card-sub';
      cust.textContent = [
        order.customer_name || 'Consumidor final',
        order.advisor_name ? `Asesor: ${order.advisor_name}` : null,
        order.urgent_backorder ? 'URGENTE' : null,
      ].filter(Boolean).join(' · ');
      card.appendChild(cust);

      if (order.lines_summary) {
        const lines = document.createElement('div');
        lines.className = 'meta-muted';
        lines.textContent = order.lines_summary;
        card.appendChild(lines);
      }

      const actions = document.createElement('div');
      actions.className = 'pos-order-chip-actions';

      const qrBtn = document.createElement('button');
      qrBtn.type = 'button';
      qrBtn.className = 'btn btn-primary btn-sm';
      qrBtn.textContent = 'Ticket QR';
      qrBtn.addEventListener('click', async () => {
        qrBtn.disabled = true;
        try {
          const pr = await window.letopBridge.printPosTicketSilent(order);
          showToast(pr?.message || (pr?.ok ? 'Ticket QR enviado a impresora.' : 'No se pudo imprimir.'), pr?.ok ? 'success' : 'error');
        } finally {
          qrBtn.disabled = false;
        }
      });

      const tplBtn = document.createElement('button');
      tplBtn.type = 'button';
      tplBtn.className = 'btn btn-ghost btn-sm';
      tplBtn.textContent = 'Copiar plantilla Diseño';
      tplBtn.addEventListener('click', async () => {
        const custUpper = String(order.customer_name || 'CLIENTE').trim().toUpperCase().slice(0, 28);
        const tpl = `VN ${order.sale_code || ''} ${custUpper}`.replace(/\s+/g, ' ').trim();
        await window.letopBridge?.copyText?.(tpl);
        showToast(`Copiado: ${tpl}`, 'success');
      });

      actions.appendChild(qrBtn);
      actions.appendChild(tplBtn);
      card.appendChild(actions);
      frag.appendChild(card);
    }
    els.posRecentOrdersStrip.replaceChildren(frag);
  }

  async function refreshAdminExecutiveSummary() {
    if (!els.adminExecSummaryGrid || !window.letopBridge?.getAdminExecutiveSummary) return;
    const res = await window.letopBridge.getAdminExecutiveSummary();
    if (!res?.ok) {
      const empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = res?.message || 'Sin resumen ejecutivo disponible.';
      els.adminExecSummaryGrid.replaceChildren(empty);
      return;
    }

    const cards = [
      { label: 'Ventas hoy', value: String(res.salesCount ?? 0), sub: `Total facturado $${Number(res.salesTotal || 0).toFixed(2)}` },
      { label: 'Cobrado hoy', value: `$${Number(res.paidToday || 0).toFixed(2)}`, sub: `${res.openCashSessions ?? 0} caja(s) abiertas` },
      { label: 'Artes pendientes', value: String(res.artPending ?? 0), sub: `${res.artUrgent ?? 0} urgentes · ${res.artPrinted7d ?? 0} impresos 7d` },
      { label: 'PCs en línea', value: String(res.onlinePcs ?? 0), sub: 'Estaciones conectadas ahora' },
    ];
    const frag = document.createDocumentFragment();
    for (const c of cards) {
      const box = document.createElement('div');
      box.className = 'admin-kpi-card';
      const lbl = document.createElement('span');
      lbl.className = 'admin-kpi-label';
      lbl.textContent = c.label;
      const val = document.createElement('strong');
      val.className = 'admin-kpi-value';
      val.textContent = c.value;
      const sub = document.createElement('span');
      sub.className = 'admin-kpi-sub';
      sub.textContent = c.sub;
      box.appendChild(lbl);
      box.appendChild(val);
      box.appendChild(sub);
      frag.appendChild(box);
    }
    els.adminExecSummaryGrid.replaceChildren(frag);
  }

  function computeNodeHealth(node, currentAppVersion = '') {
    const alerts = [];
    if (!node?.online) {
      alerts.push({ severity: 'warn', text: 'Sin señal reciente' });
    }
    if (node?.online && !node?.tailscaleOnline) {
      alerts.push({ severity: 'critical', text: 'Tailscale desconectado' });
    }
    if (node?.ramPercent !== null && Number(node.ramPercent) >= 88) {
      alerts.push({ severity: 'critical', text: `RAM crítica (${node.ramPercent}%)` });
    }
    if (node?.diskFreeGb !== null && Number(node.diskFreeGb) < 20) {
      alerts.push({ severity: 'warn', text: `Disco C: bajo (${node.diskFreeGb} GB)` });
    }
    if (node?.online && (!Array.isArray(node.mountedDrives) || node.mountedDrives.length === 0)) {
      alerts.push({ severity: 'warn', text: 'Sin discos montados' });
    }
    if (currentAppVersion && node?.bridgeVersion && node.bridgeVersion !== currentAppVersion) {
      alerts.push({ severity: 'warn', text: `Desactualizada (v${node.bridgeVersion})` });
    }
    const level = alerts.some((a) => a.severity === 'critical')
      ? 'critical'
      : alerts.length > 0
        ? 'warn'
        : 'healthy';
    return { level, alerts };
  }

  let latestFleetNodesMap = new Map();

  function getRemotePlaybooksList() {
    if (Array.isArray(appState?.remotePlaybooks) && appState.remotePlaybooks.length) {
      return appState.remotePlaybooks;
    }
    return Object.entries(REMOTE_SCRIPT_PRESETS).map(([id, p]) => ({
      id,
      category: id.toLowerCase().includes('diag') || id === 'procs' ? 'diagnostico' : 'autocorreccion',
      shortLabel: p.title,
      title: p.title,
      description: p.title,
      shell: p.shell,
      body: p.body,
    }));
  }

  function renderRemotePresetBar() {
    if (!els.remotePresetBar) return;
    const playbooks = getRemotePlaybooksList();
    const frag = document.createDocumentFragment();
    for (const pb of playbooks) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const catCls = pb.category === 'diagnostico' ? 'is-diag' : (pb.category === 'autocorreccion' ? 'is-fix' : '');
      btn.className = `btn btn-ghost btn-sm remote-preset-btn ${catCls}`.trim();
      btn.dataset.remotePreset = pb.id;
      btn.textContent = pb.shortLabel || pb.title || pb.id;
      btn.title = pb.description || pb.title || '';
      frag.appendChild(btn);
    }
    els.remotePresetBar.replaceChildren(frag);
  }

  function populateAdminPackageAndTargetSelects(nodes = []) {
    latestFleetNodesMap = new Map(
      (Array.isArray(nodes) ? nodes : [])
        .filter((n) => n && n.deviceId)
        .map((n) => [n.deviceId, `${n.displayName || n.hostname || n.deviceId}${n.assignedPerson ? ` (${n.assignedPerson})` : ''}`])
    );
    renderRemotePresetBar();
    if (els.remoteScriptTargetSelect) {
      const prev = els.remoteScriptTargetSelect.value || 'ALL';
      const frag = document.createDocumentFragment();
      const allOpt = document.createElement('option');
      allOpt.value = 'ALL';
      allOpt.textContent = 'Todas las PCs en línea';
      frag.appendChild(allOpt);
      for (const n of nodes) {
        if (!n.deviceId) continue;
        const opt = document.createElement('option');
        opt.value = n.deviceId;
        opt.textContent = `${n.displayName || n.hostname || n.deviceId}${n.assignedPerson ? ` · ${n.assignedPerson}` : ''}${n.online ? '' : ' (offline)'}`;
        frag.appendChild(opt);
      }
      els.remoteScriptTargetSelect.replaceChildren(frag);
      if (Array.from(els.remoteScriptTargetSelect.options).some((o) => o.value === prev)) {
        els.remoteScriptTargetSelect.value = prev;
      }
    }
    if (els.pkgDispatchTargetSelect) {
      const prev = els.pkgDispatchTargetSelect.value || '';
      const frag = document.createDocumentFragment();
      for (const n of nodes) {
        if (!n.deviceId) continue;
        const opt = document.createElement('option');
        opt.value = n.deviceId;
        opt.textContent = `${n.displayName || n.hostname || n.deviceId}${n.assignedPerson ? ` · ${n.assignedPerson}` : ''}`;
        frag.appendChild(opt);
      }
      els.pkgDispatchTargetSelect.replaceChildren(frag);
      if (prev && Array.from(els.pkgDispatchTargetSelect.options).some((o) => o.value === prev)) {
        els.pkgDispatchTargetSelect.value = prev;
      }
    }
    if (els.pkgDispatchSelect) {
      const pkgs = Array.isArray(appState?.approvedPackages) ? appState.approvedPackages : [];
      const prev = els.pkgDispatchSelect.value || '';
      const frag = document.createDocumentFragment();
      for (const p of pkgs) {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = `${p.name} (${p.category})`;
        frag.appendChild(opt);
      }
      els.pkgDispatchSelect.replaceChildren(frag);
      if (prev && Array.from(els.pkgDispatchSelect.options).some((o) => o.value === prev)) {
        els.pkgDispatchSelect.value = prev;
      }
    }
    for (const selectEl of [els.remotePcFsTargetSelect, els.artExplorerBlipTargetSelect]) {
      if (!selectEl) continue;
      const prev = selectEl.value || '';
      const frag = document.createDocumentFragment();
      const sortedNodes = [...nodes].sort((a, b) => Number(Boolean(b?.online)) - Number(Boolean(a?.online)));
      for (const n of sortedNodes) {
        if (!n.deviceId) continue;
        const opt = document.createElement('option');
        opt.value = n.deviceId;
        const selfHint = n.deviceId === appState?.config?.deviceId ? ' [Esta PC]' : '';
        const routeHint = n.lanIp ? ` · LAN` : (n.tailscaleIp ? ' · Tailscale' : '');
        const permHint = n.pcExplorerAllowed === false ? ' · Sin permiso' : '';
        opt.textContent = `${n.displayName || n.hostname || n.deviceId}${n.assignedPerson ? ` (${n.assignedPerson})` : ''}${selfHint}${n.online ? routeHint : ' [offline]'}${permHint}`;
        frag.appendChild(opt);
      }
      selectEl.replaceChildren(frag);
      if (prev && Array.from(selectEl.options).some((o) => o.value === prev)) {
        selectEl.value = prev;
      }
    }
  }

  const remotePcFsState = {
    targetDeviceId: '',
    currentDir: '',
    parentDir: '',
    entries: [],
    selected: new Set(),
    clipboard: { mode: null, paths: [] },
    deleteArmedAt: 0,
    activeTransferId: '',
  };

  function updateRemotePcTransferBar(progress) {
    if (!els.remotePcFsTransferBar || !progress) return;
    if (progress.done) {
      remotePcFsState.activeTransferId = '';
      setTimeout(() => {
        if (!remotePcFsState.activeTransferId) {
          els.remotePcFsTransferBar?.classList.add('hidden');
        }
      }, 1500);
    } else if (progress.transferId) {
      remotePcFsState.activeTransferId = progress.transferId;
      els.remotePcFsTransferBar.classList.remove('hidden');
    }
    const pct = Math.max(0, Math.min(100, Math.round(Number(progress.percent || 0))));
    if (els.remotePcFsTransferPct) els.remotePcFsTransferPct.textContent = `${pct}%`;
    if (els.remotePcFsTransferFill) els.remotePcFsTransferFill.style.width = `${pct}%`;
    if (els.remotePcFsTransferLabel) {
      const arrow = progress.direction === 'download' ? '↓ Recibiendo' : '⚡ Enviando';
      els.remotePcFsTransferLabel.textContent = `${arrow} · ${progress.fileName || ''} (${progress.pcName || 'PC'})`;
    }
    if (els.remotePcFsTransferMeta) {
      const speed = Number(progress.speedMBps || 0);
      const eta = Number(progress.etaSeconds || 0);
      const sizeStr = progress.totalBytes > 0
        ? `${formatBytesCompact(progress.transferredBytes || 0)} / ${formatBytesCompact(progress.totalBytes)}`
        : '';
      const etaStr = eta > 0 ? ` · ETA ${eta}s` : '';
      els.remotePcFsTransferMeta.textContent = `${speed.toFixed(1)} MB/s${sizeStr ? ` · ${sizeStr}` : ''}${etaStr}`;
    }
  }

  function renderRemotePcFsBreadcrumbs(dirPath) {
    if (!els.remotePcFsBreadcrumbs) return;
    const clean = String(dirPath || '').trim();
    if (!clean) {
      els.remotePcFsBreadcrumbs.replaceChildren();
      return;
    }
    const parts = clean.split(/[\\/]+/).filter(Boolean);
    const frag = document.createDocumentFragment();
    let acc = '';
    for (let idx = 0; idx < parts.length; idx += 1) {
      const seg = parts[idx];
      if (idx === 0 && /^[A-Za-z]:$/.test(seg)) {
        acc = `${seg}\\`;
      } else {
        acc = acc.endsWith('\\') ? `${acc}${seg}` : `${acc}\\${seg}`;
      }
      const targetDir = acc;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `art-explorer-crumb${idx === parts.length - 1 ? ' is-current' : ''}`;
      btn.textContent = seg;
      btn.title = targetDir;
      btn.addEventListener('click', () => {
        void loadRemotePcFsDir(targetDir);
      });
      frag.appendChild(btn);
      if (idx < parts.length - 1) {
        const sep = document.createElement('span');
        sep.className = 'art-explorer-crumb-sep';
        sep.textContent = '›';
        frag.appendChild(sep);
      }
    }
    els.remotePcFsBreadcrumbs.replaceChildren(frag);
  }

  function syncRemotePcFsButtons() {
    const hasSel = remotePcFsState.selected.size > 0;
    const hasClip = Boolean(remotePcFsState.clipboard.mode && remotePcFsState.clipboard.paths.length > 0 && remotePcFsState.currentDir);
    if (els.remotePcFsPasteBtn) els.remotePcFsPasteBtn.disabled = !hasClip;
    if (els.remotePcFsCopyBtn) els.remotePcFsCopyBtn.disabled = !hasSel;
    if (els.remotePcFsCutBtn) els.remotePcFsCutBtn.disabled = !hasSel;
    if (els.remotePcFsRenameBtn) els.remotePcFsRenameBtn.disabled = remotePcFsState.selected.size !== 1;
    if (els.remotePcFsDeleteBtn) {
      els.remotePcFsDeleteBtn.disabled = !hasSel;
      if (remotePcFsState.deleteArmedAt && Date.now() - remotePcFsState.deleteArmedAt < 5000) {
        els.remotePcFsDeleteBtn.textContent = `Confirmar borrar (${remotePcFsState.selected.size})`;
      } else {
        els.remotePcFsDeleteBtn.textContent = 'Eliminar';
      }
    }
    const selEntry = remotePcFsState.selected.size === 1
      ? remotePcFsState.entries.find((e) => e.fullPath === Array.from(remotePcFsState.selected)[0])
      : null;
    if (els.remotePcFsDownloadBtn) {
      els.remotePcFsDownloadBtn.disabled = !selEntry || selEntry.isDir;
    }
    if (els.remotePcFsOpenBtn) {
      els.remotePcFsOpenBtn.disabled = !selEntry || selEntry.isDir;
    }
    if (els.remotePcFsUpBtn) els.remotePcFsUpBtn.disabled = !remotePcFsState.parentDir;
  }

  function renderRemotePcFsList() {
    if (!els.remotePcFsList) return;
    const list = Array.isArray(remotePcFsState.entries) ? remotePcFsState.entries : [];
    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = remotePcFsState.currentDir
        ? 'Esta carpeta está vacía o no coincide con los filtros actuales.'
        : 'Elige una PC y haz clic en Conectar / Abrir.';
      els.remotePcFsList.replaceChildren(empty);
      syncRemotePcFsButtons();
      return;
    }

    const groupBy = els.remotePcFsGroupSelect?.value || 'none';
    const typeLabels = {
      folder: 'Carpetas',
      image: 'Imágenes',
      design: 'Diseños y RIP (.cdr/.ai/.psd/.prn)',
      document: 'Documentos y Logs',
      archive: 'Comprimidos',
      video: 'Videos',
      other: 'Otros archivos',
    };

    const frag = document.createDocumentFragment();
    let lastGroup = '';

    for (const entry of list) {
      if (groupBy !== 'none') {
        const gKey = String(entry.groupKey || 'other');
        if (gKey !== lastGroup) {
          lastGroup = gKey;
          const gHead = document.createElement('div');
          gHead.className = 'remote-pc-fs-group-head';
          gHead.textContent = groupBy === 'type' ? (typeLabels[gKey] || gKey) : gKey;
          frag.appendChild(gHead);
        }
      }

      const row = document.createElement('button');
      row.type = 'button';
      row.className = `remote-pc-fs-row${remotePcFsState.selected.has(entry.fullPath) ? ' is-selected' : ''}`;
      row.title = entry.fullPath;

      const nameEl = document.createElement('span');
      nameEl.className = 'remote-pc-fs-row-name';
      nameEl.textContent = `${entry.isDir ? '📁' : (entry.category === 'image' ? '🖼️' : (entry.category === 'design' ? '🎨' : '📄'))} ${entry.name}`;

      const metaEl = document.createElement('span');
      metaEl.className = 'remote-pc-fs-row-meta';
      const sizeStr = entry.isDir ? 'Carpeta' : formatBytesCompact(entry.sizeBytes || 0);
      const dateStr = entry.modifiedAt ? observedDate(entry.modifiedAt) : '';
      metaEl.textContent = dateStr ? `${sizeStr} · ${dateStr}` : sizeStr;

      row.append(nameEl, metaEl);
      row.addEventListener('click', (ev) => {
        remotePcFsState.deleteArmedAt = 0;
        if (ev.ctrlKey || ev.metaKey) {
          if (remotePcFsState.selected.has(entry.fullPath)) remotePcFsState.selected.delete(entry.fullPath);
          else remotePcFsState.selected.add(entry.fullPath);
        } else {
          remotePcFsState.selected.clear();
          remotePcFsState.selected.add(entry.fullPath);
        }
        if (els.remotePcFsNameInput && remotePcFsState.selected.size === 1) {
          els.remotePcFsNameInput.value = entry.name;
        }
        renderRemotePcFsList();
        if (!entry.isDir && remotePcFsState.selected.size === 1) {
          void loadRemotePcFsPreview(entry.fullPath);
        }
      });
      row.addEventListener('dblclick', () => {
        if (entry.isDir) {
          void loadRemotePcFsDir(entry.fullPath);
        } else {
          void loadRemotePcFsPreview(entry.fullPath);
        }
      });
      frag.appendChild(row);
    }
    els.remotePcFsList.replaceChildren(frag);
    syncRemotePcFsButtons();
  }

  async function loadRemotePcFsPreview(filePath) {
    if (!els.remotePcFsPreviewPane || !window.letopBridge?.remotePcFsPreview || !remotePcFsState.targetDeviceId) return;
    els.remotePcFsPreviewPane.innerHTML = '<div class="empty-box">Cargando vista previa…</div>';
    const res = await window.letopBridge.remotePcFsPreview({
      targetDeviceId: remotePcFsState.targetDeviceId,
      filePath,
    });
    if (!res?.ok) {
      const box = document.createElement('div');
      box.className = 'empty-box';
      box.textContent = res?.message || 'Sin vista previa disponible.';
      els.remotePcFsPreviewPane.replaceChildren(box);
      return;
    }
    const frag = document.createDocumentFragment();
    const title = document.createElement('strong');
    title.textContent = res.fileName || 'Archivo';
    const meta = document.createElement('span');
    meta.className = 'meta-muted';
    meta.textContent = `${formatBytesCompact(res.sizeBytes || 0)}${res.truncated ? ' (primeros 16 KB)' : ''}`;
    frag.append(title, meta);

    if (res.kind === 'image' && res.dataUrl) {
      const img = document.createElement('img');
      img.src = res.dataUrl;
      img.alt = res.fileName || '';
      frag.appendChild(img);
    } else if (res.kind === 'text') {
      const pre = document.createElement('pre');
      pre.textContent = res.text || '(archivo vacío)';
      frag.appendChild(pre);
    } else {
      const info = document.createElement('p');
      info.className = 'card-desc';
      info.textContent = res.message || 'Usa ↓ Descargar para abrir este archivo en tu PC.';
      frag.appendChild(info);
    }
    els.remotePcFsPreviewPane.replaceChildren(frag);
  }

  async function loadRemotePcFsDir(dirPath) {
    if (!window.letopBridge?.remotePcFsList || !remotePcFsState.targetDeviceId) return;
    remotePcFsState.selected.clear();
    remotePcFsState.deleteArmedAt = 0;
    if (els.remotePcFsPathText) els.remotePcFsPathText.textContent = dirPath || 'Cargando…';

    const res = await window.letopBridge.remotePcFsList({
      targetDeviceId: remotePcFsState.targetDeviceId,
      dirPath,
      search: els.remotePcFsSearchInput?.value || '',
      typeFilter: els.remotePcFsTypeFilter?.value || 'all',
      sortBy: els.remotePcFsSortSelect?.value || 'name',
      sortDir: 'asc',
      groupBy: els.remotePcFsGroupSelect?.value || 'none',
    });

    if (!res?.ok) {
      if (els.remotePcFsStatusPill) {
        els.remotePcFsStatusPill.className = 'pill pill-danger';
        els.remotePcFsStatusPill.textContent = 'Error';
      }
      showToast(res?.message || 'No se pudo leer la carpeta remota.', 'error');
      remotePcFsState.entries = [];
      renderRemotePcFsList();
      return;
    }

    remotePcFsState.currentDir = res.dirPath || dirPath;
    remotePcFsState.parentDir = res.parentPath || '';
    remotePcFsState.entries = Array.isArray(res.entries) ? res.entries : [];
    renderRemotePcFsBreadcrumbs(remotePcFsState.currentDir);
    if (els.remotePcFsPathText) {
      const totalFileBytes = remotePcFsState.entries.reduce((acc, e) => acc + (e?.isDir ? 0 : Number(e?.sizeBytes || 0)), 0);
      const sizeSummary = totalFileBytes > 0 ? ` · ${formatBytesCompact(totalFileBytes)}` : '';
      els.remotePcFsPathText.textContent = `${res.totalCount || remotePcFsState.entries.length} elementos${sizeSummary}${res.truncated ? ' (truncado)' : ''}`;
    }
    renderRemotePcFsList();
  }

  async function connectRemotePcFs(explicitDeviceId) {
    const targetId = String(explicitDeviceId || els.remotePcFsTargetSelect?.value || '').trim();
    if (!targetId || !window.letopBridge?.remotePcFsDrives) {
      showToast('Selecciona una PC destino para explorar.', 'warn');
      return;
    }
    remotePcFsState.targetDeviceId = targetId;
    if (els.remotePcFsStatusPill) {
      els.remotePcFsStatusPill.className = 'pill pill-cyan';
      els.remotePcFsStatusPill.textContent = 'Conectando…';
    }
    const res = await window.letopBridge.remotePcFsDrives({ targetDeviceId: targetId });
    if (!res?.ok) {
      if (els.remotePcFsStatusPill) {
        els.remotePcFsStatusPill.className = 'pill pill-danger';
        els.remotePcFsStatusPill.textContent = 'Sin acceso';
      }
      els.remotePcFsDrivesBar?.replaceChildren();
      showToast(res?.message || 'No se pudo conectar al Explorador Remoto.', 'error');
      return;
    }

    if (els.remotePcFsStatusPill) {
      els.remotePcFsStatusPill.className = 'pill pill-success';
      els.remotePcFsStatusPill.textContent = `Conectado · ${res.hostname || 'PC'}`;
    }
    if (els.remotePcFsDrivesBar) {
      const frag = document.createDocumentFragment();
      for (const item of [...(res.drives || []), ...(res.quickPaths || [])]) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = item.kind === 'drive' ? 'btn btn-ghost btn-sm' : 'btn btn-cyan btn-sm';
        btn.textContent = item.label;
        btn.title = item.path;
        btn.addEventListener('click', () => { void loadRemotePcFsDir(item.path); });
        frag.appendChild(btn);
      }
      els.remotePcFsDrivesBar.replaceChildren(frag);
    }
    await loadRemotePcFsDir(res.defaultPath || res.drives?.[0]?.path || '');
  }

  let remoteHistoryAutoRefreshTimers = [];

  function scheduleRemoteHistoryAutoRefresh() {
    for (const t of remoteHistoryAutoRefreshTimers) {
      clearTimeout(t);
    }
    remoteHistoryAutoRefreshTimers = [];
    void refreshRemoteScriptsHistory();
    for (const delayMs of [2500, 6000, 12000, 20000]) {
      remoteHistoryAutoRefreshTimers.push(setTimeout(() => {
        void refreshRemoteScriptsHistory();
      }, delayMs));
    }
  }

  function resolveApprovedPackageLabel(packageId) {
    const clean = String(packageId || '').trim();
    if (!clean) return 'Paquete WinGet';
    const pkgs = Array.isArray(appState?.approvedPackages) ? appState.approvedPackages : [];
    const found = pkgs.find((p) => p && p.id === clean);
    return found ? `${found.name}${found.category ? ` (${found.category})` : ''}` : clean;
  }

  async function refreshRemoteScriptsHistory() {
    if (!els.remoteScriptHistoryList || !window.letopBridge?.listAdminRemoteScripts) return;
    const [scriptSettled, pkgSettled] = await Promise.allSettled([
      window.letopBridge.listAdminRemoteScripts(),
      typeof window.letopBridge.listAdminPackageRequests === 'function'
        ? window.letopBridge.listAdminPackageRequests()
        : Promise.resolve({ ok: true, packages: [] }),
    ]);
    const scriptRes = scriptSettled.status === 'fulfilled' ? scriptSettled.value : { ok: false, scripts: [] };
    const pkgRes = pkgSettled.status === 'fulfilled' ? pkgSettled.value : { ok: false, packages: [] };

    const rawScripts = Array.isArray(scriptRes?.scripts) ? scriptRes.scripts : [];
    const rawPackages = Array.isArray(pkgRes?.packages) ? pkgRes.packages : [];

    let timeline = [
      ...rawScripts.map((s) => ({ kind: 'script', createdAt: s.created_at || '', data: s })),
      ...rawPackages.map((p) => ({ kind: 'package', createdAt: p.created_at || '', data: p })),
    ].sort((a, b) => {
      const ta = new Date(a.createdAt || 0).getTime() || 0;
      const tb = new Date(b.createdAt || 0).getTime() || 0;
      return tb - ta;
    });

    const selectedTarget = els.remoteScriptTargetSelect?.value || 'ALL';
    if (els.remoteHistoryFilterSelected?.checked && selectedTarget && selectedTarget !== 'ALL') {
      timeline = timeline.filter((entry) => entry.data?.target_device_id === selectedTarget);
    }

    if ((!scriptRes?.ok && !pkgRes?.ok) || !timeline.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = els.remoteHistoryFilterSelected?.checked && selectedTarget !== 'ALL'
        ? 'Sin ejecuciones ni paquetes recientes para la PC seleccionada.'
        : 'Sin scripts ni paquetes remotos registrados aún.';
      els.remoteScriptHistoryList.replaceChildren(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    const modeBadges = {
      scheduled: 'Programado',
      user_prompt: 'A elección',
      immediate: '',
    };
    const statusLabelMap = {
      queued: 'En cola',
      pending: 'Pendiente',
      running: 'Ejecutando...',
      completed: 'Completado',
      succeeded: 'Completado',
      done: 'Completado',
      failed: 'Error',
      error: 'Error',
      declined: 'Rechazado',
      cancelled: 'Cancelado',
    };

    for (const entry of timeline.slice(0, 35)) {
      const row = document.createElement('div');
      row.className = 'remote-script-item';

      if (entry.kind === 'package') {
        const p = entry.data;
        const head = document.createElement('div');
        head.className = 'pos-order-chip-head';
        const title = document.createElement('strong');
        const pkgLabel = resolveApprovedPackageLabel(p.package_id);
        title.textContent = `[PAQUETE WINGET] ${pkgLabel}`;

        const pill = document.createElement('span');
        const st = String(p.status || 'queued').toLowerCase();
        pill.className = st === 'completed' || st === 'succeeded' || st === 'done'
          ? 'pill pill-success'
          : (st === 'failed' || st === 'error' || st === 'declined' || st === 'cancelled'
            ? 'pill pill-danger'
            : (st === 'running' ? 'pill pill-info' : 'pill pill-amber'));
        pill.textContent = statusLabelMap[st] || st;
        head.appendChild(title);
        head.appendChild(pill);
        row.appendChild(head);

        const meta = document.createElement('span');
        meta.className = 'meta-muted';
        const targetName = latestFleetNodesMap.get(p.target_device_id) || p.target_device_id || 'PC destino';
        const doneAt = p.completed_at ? ` · Fin: ${formatTime(p.completed_at)}` : '';
        meta.textContent = `PC: ${targetName} · Enviado: ${formatTime(p.created_at)}${doneAt}`;
        row.appendChild(meta);

        if (p.result_message) {
          const pre = document.createElement('pre');
          pre.className = 'remote-script-output';
          pre.textContent = String(p.result_message).slice(0, 800);
          row.appendChild(pre);
        }
        frag.appendChild(row);
        continue;
      }

      const s = entry.data;
      const head = document.createElement('div');
      head.className = 'pos-order-chip-head';
      const title = document.createElement('strong');
      const modeTag = modeBadges[s.execution_mode] ? ` · ${modeBadges[s.execution_mode]}` : '';
      title.textContent = `[SCRIPT] ${s.title || s.shell || 'Script'} (${String(s.shell || 'ps').toUpperCase()}${modeTag})`;
      const pill = document.createElement('span');
      const st = String(s.status || 'pending').toLowerCase();
      pill.className = st === 'completed' || st === 'succeeded' || st === 'done'
        ? 'pill pill-success'
        : (st === 'failed' || st === 'error' || st === 'declined' || st === 'cancelled'
          ? 'pill pill-danger'
          : (st === 'running' ? 'pill pill-info' : 'pill pill-amber'));
      const friendlySt = statusLabelMap[st] || st;
      pill.textContent = s.exit_code !== null && s.exit_code !== undefined ? `${friendlySt} · exit ${s.exit_code}` : friendlySt;
      head.appendChild(title);
      head.appendChild(pill);
      row.appendChild(head);

      const meta = document.createElement('span');
      meta.className = 'meta-muted';
      const targetName = s.target_device_id === 'ALL'
        ? 'Todas las PCs'
        : (latestFleetNodesMap.get(s.target_device_id) || s.target_device_id);
      const senderLabel = s.requested_by_name || s.requested_by_email || '';
      const schedLabel = s.execution_mode === 'scheduled' && s.scheduled_for ? ` · Prog: ${formatTime(s.scheduled_for)}` : '';
      meta.textContent = `PC: ${targetName}${senderLabel ? ` · Por: ${senderLabel}` : ''}${schedLabel} · ${formatTime(s.created_at)}`;
      row.appendChild(meta);

      const outText = [s.stdout_log, s.stderr_log].filter(Boolean).join('\n').trim();
      if (outText) {
        const pre = document.createElement('pre');
        pre.className = 'remote-script-output';
        pre.textContent = outText.slice(0, 1400);
        row.appendChild(pre);
      }

      if (outText || s.script_body) {
        const hActions = document.createElement('div');
        hActions.className = 'remote-history-actions';
        if (outText && window.letopBridge?.copyText) {
          const copyOutBtn = document.createElement('button');
          copyOutBtn.type = 'button';
          copyOutBtn.className = 'btn btn-ghost btn-sm';
          copyOutBtn.textContent = 'Copiar salida';
          copyOutBtn.addEventListener('click', async () => {
            await window.letopBridge.copyText(outText);
            showToast('Salida copiada al portapapeles.', 'success');
          });
          hActions.appendChild(copyOutBtn);
        }
        if (s.script_body) {
          const loadBtn = document.createElement('button');
          loadBtn.type = 'button';
          loadBtn.className = 'btn btn-ghost btn-sm';
          loadBtn.textContent = 'Cargar en consola';
          loadBtn.addEventListener('click', () => {
            if (els.remoteScriptTargetSelect && s.target_device_id) els.remoteScriptTargetSelect.value = s.target_device_id;
            if (els.remoteScriptShellSelect && s.shell) els.remoteScriptShellSelect.value = s.shell;
            if (els.remoteScriptTitleInput) els.remoteScriptTitleInput.value = s.title || '';
            if (els.remoteScriptBodyInput) els.remoteScriptBodyInput.value = s.script_body || '';
            els.remoteScriptBodyInput?.focus();
          });
          hActions.appendChild(loadBtn);

          if (window.letopBridge?.dispatchAdminRemoteScript) {
            const rerunBtn = document.createElement('button');
            rerunBtn.type = 'button';
            rerunBtn.className = 'btn btn-ghost btn-sm';
            rerunBtn.textContent = 'Re-ejecutar';
            rerunBtn.addEventListener('click', async () => {
              rerunBtn.disabled = true;
              try {
                const rr = await window.letopBridge.dispatchAdminRemoteScript({
                  targetDeviceId: s.target_device_id || 'ALL',
                  shell: s.shell || 'powershell',
                  executionMode: 'immediate',
                  title: s.title || 'Re-ejecución remota',
                  scriptBody: s.script_body,
                });
                showToast(rr?.message || (rr?.ok ? 'Re-enviado.' : 'Error al re-ejecutar.'), rr?.ok ? 'success' : 'error');
                if (rr?.ok) scheduleRemoteHistoryAutoRefresh();
              } finally {
                rerunBtn.disabled = false;
              }
            });
            hActions.appendChild(rerunBtn);
          }
        }
        row.appendChild(hActions);
      }
      frag.appendChild(row);
    }
    els.remoteScriptHistoryList.replaceChildren(frag);
  }

  function bindArtQueueAndFleetTowerEvents() {
    els.workOrdersRefreshBtn?.addEventListener('click', () => {
      void refreshWorkOrders();
    });
    for (const btn of els.workOrdersAreaBtns || []) {
      btn.addEventListener('click', () => {
        activeWorkOrderArea = btn.dataset.woArea || '';
        renderWorkOrdersView(latestWorkOrders);
      });
    }
    els.workOrdersSearchInput?.addEventListener('input', () => {
      renderWorkOrdersView(latestWorkOrders);
    });
    els.artQueueRefreshBtn?.addEventListener('click', () => {
      void refreshArtQueue({ scanNow: true });
    });
    els.artOpsToggleBtn?.addEventListener('click', () => {
      artOpsOpen = !artOpsOpen;
      els.artOpsBody?.classList.toggle('hidden', !artOpsOpen);
      els.artOpsToggleBtn.setAttribute('aria-expanded', String(artOpsOpen));
      els.artOpsToggleBtn.textContent = artOpsOpen ? 'Ocultar' : 'Expandir';
      if (artOpsOpen) {
        void loadConsumablesStock({ forceRender: true });
      }
    });
    els.artProductionOpsCard?.addEventListener('click', (ev) => {
      const tabBtn = ev.target?.closest?.('[data-art-ops-tab]');
      if (!tabBtn) return;
      artOpsActiveTab = tabBtn.dataset.artOpsTab || 'nesting';
      for (const b of els.artProductionOpsCard.querySelectorAll('[data-art-ops-tab]')) {
        b.classList.toggle('is-active', b === tabBtn);
      }
      els.artOpsNestingBody?.classList.toggle('hidden', artOpsActiveTab !== 'nesting');
      els.artOpsStockBody?.classList.toggle('hidden', artOpsActiveTab !== 'stock');
      els.artOpsDuplicatesBody?.classList.toggle('hidden', artOpsActiveTab !== 'duplicates');
    });
    els.artOpsSaveMachineRateBtn?.addEventListener('click', async () => {
      if (!window.letopBridge?.upsertConsumableStock) return;
      const rate = Math.max(0, Number(els.artOpsMachineRateInput?.value || 0));
      els.artOpsSaveMachineRateBtn.disabled = true;
      try {
        const res = await window.letopBridge.upsertConsumableStock({ machineHourlyCost: rate });
        if (res?.ok) {
          machineHourlyCost = Number(res.machineHourlyCost || rate);
          showToast(`Tarifa máquina guardada ($${machineHourlyCost.toFixed(2)}/h).`, 'success');
          if (latestArtQueueSnap) renderArtQueueView(latestArtQueueSnap, { force: true });
        } else {
          showToast(res?.message || 'Error guardando tarifa.', 'error');
        }
      } finally {
        els.artOpsSaveMachineRateBtn.disabled = false;
      }
    });
    els.artQueueWorkerToggle?.addEventListener('change', async () => {
      const enabled = Boolean(els.artQueueWorkerToggle.checked);
      const res = await window.letopBridge.saveArtQueueConfig({ artQueueWorkerEnabled: enabled });
      if (res?.state) renderState(res.state);
      if (res?.artQueue) renderArtQueueView(res.artQueue);
      showToast(enabled ? 'Esta PC compartirá rendimiento para Cola de Artes.' : 'Worker local pausado.', 'info');
    });
    els.artQueueWorkerProfileSelect?.addEventListener('change', async () => {
      const profile = els.artQueueWorkerProfileSelect.value || 'balanced';
      const res = await window.letopBridge.saveArtQueueConfig({ artQueueWorkerProfile: profile });
      if (res?.state) renderState(res.state, { forceForms: true });
      if (res?.artQueue) renderArtQueueView(res.artQueue, { force: true });
      showToast(`Perfil de rendimiento compartido cambiado a "${profile}".`, 'success');
    });
    els.settingsSubTabs?.addEventListener('click', (ev) => {
      const btn = ev.target?.closest?.('[data-settings-tab]');
      if (!btn) return;
      const tab = btn.dataset.settingsTab || 'all';
      for (const sibling of els.settingsSubTabs.querySelectorAll('[data-settings-tab]')) {
        sibling.classList.toggle('is-active', sibling === btn);
      }
      const viewSettings = document.getElementById('view-settings');
      if (!viewSettings) return;
      for (const card of viewSettings.querySelectorAll('[data-settings-section]')) {
        const show = tab === 'all' || card.dataset.settingsSection === tab;
        card.classList.toggle('hidden', !show);
      }
    });
    els.savePerformancePermsBtn?.addEventListener('click', async () => {
      if (!window.letopBridge?.saveConfig) return;
      const artQueueWorkerProfile = els.settingsWorkerProfileSelect?.value || 'balanced';
      const allowRemotePcExplorer = els.allowRemotePcExplorerCheckbox ? els.allowRemotePcExplorerCheckbox.checked : true;
      els.savePerformancePermsBtn.disabled = true;
      try {
        const res = await window.letopBridge.saveConfig({
          artQueueWorkerProfile,
          allowRemotePcExplorer,
        });
        if (res?.state) renderState(res.state, { forceForms: true });
        showToast(
          res?.ok ? 'Rendimiento compartido y permisos remotos guardados.' : (res?.message || 'Error guardando permisos.'),
          res?.ok ? 'success' : 'error'
        );
      } finally {
        els.savePerformancePermsBtn.disabled = false;
      }
    });
    for (const btn of els.artScopeBtns || []) {
      btn.addEventListener('click', () => {
        activeArtScope = btn.dataset.artScope || 'pending';
        syncArtQueueExplorerVisibility();
        for (const b of els.artScopeBtns || []) {
          b.classList.toggle('is-active', b.dataset.artScope === activeArtScope);
        }
        if (activeArtScope === 'explorer') {
          if (!artExplorerState.loadedOnce) {
            void loadArtExplorerDir(artExplorerState.relPath);
          } else {
            renderArtExplorer();
          }
          return;
        }
        if (latestArtQueueSnap) renderArtQueueView(latestArtQueueSnap);
      });
    }
    els.artCacheCleanBtn?.addEventListener('click', openArtCacheModal);
    els.closeArtCacheModalBtn?.addEventListener('click', closeArtCacheModal);
    els.closeArtCacheFooterBtn?.addEventListener('click', closeArtCacheModal);
    els.artCacheModalOverlay?.addEventListener('click', (ev) => {
      if (ev.target === els.artCacheModalOverlay) closeArtCacheModal();
    });
    const runCacheClean = async (mode) => {
      if (!window.letopBridge?.cleanArtThumbCache) return;
      if (els.cleanArtCacheOrphanBtn) els.cleanArtCacheOrphanBtn.disabled = true;
      if (els.cleanArtCacheAllBtn) els.cleanArtCacheAllBtn.disabled = true;
      try {
        const res = await window.letopBridge.cleanArtThumbCache({ mode, maxAgeDays: 3 });
        if (!res?.ok) {
          showToast(res?.message || 'No se pudo limpiar la caché.', 'error');
          return;
        }
        artExplorerState.thumbCache.clear();
        lastArtQueueRenderSig = '';
        await refreshArtCacheStats();
        if (activeArtScope === 'explorer') renderArtExplorer();
        showToast(`Caché limpiado: ${res.removedFiles} miniaturas (${formatBytesCompact(res.freedBytes)} liberados).`, 'success');
      } finally {
        if (els.cleanArtCacheOrphanBtn) els.cleanArtCacheOrphanBtn.disabled = false;
        if (els.cleanArtCacheAllBtn) els.cleanArtCacheAllBtn.disabled = false;
      }
    };
    els.cleanArtCacheOrphanBtn?.addEventListener('click', () => { void runCacheClean('orphaned'); });
    els.cleanArtCacheAllBtn?.addEventListener('click', () => { void runCacheClean('all'); });

    els.artExplorerUpBtn?.addEventListener('click', () => {
      if (artExplorerState.relPath) void loadArtExplorerDir(artExplorerState.parentRelPath);
    });
    els.artExplorerRefreshBtn?.addEventListener('click', () => {
      void loadArtExplorerDir(artExplorerState.relPath, { keepSelection: true });
    });
    els.artExplorerSourceSelect?.addEventListener('change', () => {
      artExplorerState.sourceMode = els.artExplorerSourceSelect?.value || 'auto';
      artExplorerState.relPath = '';
      artExplorerState.thumbCache.clear();
      void loadArtExplorerDir('');
    });
    els.artExplorerUploadBtn?.addEventListener('click', async () => {
      if (!window.letopBridge?.uploadArtExplorerFiles) return;
      els.artExplorerUploadBtn.disabled = true;
      try {
        const res = await window.letopBridge.uploadArtExplorerFiles({
          destDirRelPath: artExplorerState.relPath,
          sourceMode: artExplorerState.sourceMode,
        });
        if (res?.cancelled) return;
        showToast(res?.message || (res?.ok ? 'Archivo(s) subidos.' : 'Error subiendo archivos.'), res?.ok ? 'success' : 'error');
        if (res?.ok) await loadArtExplorerDir(artExplorerState.relPath);
      } finally {
        els.artExplorerUploadBtn.disabled = false;
      }
    });
    els.artExplorerNewFolderBtn?.addEventListener('click', openArtExplorerNewFolderModal);
    els.artExplorerSearchInput?.addEventListener('input', () => {
      artExplorerState.search = String(els.artExplorerSearchInput?.value || '').trim();
      void loadArtExplorerDir(artExplorerState.relPath);
    });
    els.artExplorerSortSelect?.addEventListener('change', () => {
      const [sBy, sDir] = String(els.artExplorerSortSelect?.value || 'name:asc').split(':');
      artExplorerState.sortBy = sBy || 'name';
      artExplorerState.sortDir = sDir || 'asc';
      void loadArtExplorerDir(artExplorerState.relPath, { keepSelection: true });
    });
    for (const btn of els.artExplorerViewBtns || []) {
      btn.addEventListener('click', () => {
        artExplorerState.viewMode = btn.dataset.explorerView === 'icons' ? 'icons' : 'list';
        renderArtExplorer();
      });
    }
    els.artExplorerCopyBtn?.addEventListener('click', () => setExplorerClipboard('copy'));
    els.artExplorerCutBtn?.addEventListener('click', () => setExplorerClipboard('cut'));
    els.artExplorerPasteBtn?.addEventListener('click', () => { void executeExplorerPaste(); });
    els.artExplorerClearClipBtn?.addEventListener('click', () => {
      artExplorerState.clipboard = null;
      renderArtExplorer();
    });
    els.artExplorerMoveBtn?.addEventListener('click', openArtExplorerMoveModal);
    els.artExplorerRenameBtn?.addEventListener('click', openExplorerRenameAction);
    els.artExplorerDownloadBtn?.addEventListener('click', async () => {
      const selected = getSelectedExplorerEntries();
      if (selected.length !== 1 || selected[0].isDir || !window.letopBridge?.downloadArtExplorerFile) return;
      els.artExplorerDownloadBtn.disabled = true;
      try {
        const res = await window.letopBridge.downloadArtExplorerFile({
          relPath: selected[0].relPath,
          sourceMode: artExplorerState.sourceMode,
        });
        showToast(res?.message || (res?.ok ? 'Descargado en Descargas.' : 'No se pudo descargar.'), res?.ok ? 'success' : 'error');
      } finally {
        updateArtExplorerActionBar();
      }
    });
    els.artExplorerRemotePcBtn?.addEventListener('click', () => {
      setActiveView('fleet-tower');
      setTimeout(() => {
        els.remotePcExplorerCard?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        els.remotePcFsTargetSelect?.focus();
      }, 120);
    });
    els.artExplorerSendBlipBtn?.addEventListener('click', () => {
      if (!els.artExplorerBlipBar) return;
      if (els.artExplorerBlipTargetSelect && !els.artExplorerBlipTargetSelect.options.length && els.remotePcFsTargetSelect?.options.length) {
        els.artExplorerBlipTargetSelect.innerHTML = els.remotePcFsTargetSelect.innerHTML;
      }
      els.artExplorerBlipBar.classList.toggle('hidden');
    });
    els.artExplorerBlipCancelBtn?.addEventListener('click', () => {
      els.artExplorerBlipBar?.classList.add('hidden');
    });
    els.artExplorerBlipConfirmBtn?.addEventListener('click', async () => {
      const files = getSelectedExplorerEntries().filter((e) => !e.isDir);
      const targetDeviceId = String(els.artExplorerBlipTargetSelect?.value || '').trim();
      if (!files.length) {
        showToast('Selecciona al menos un archivo para enviar.', 'warn');
        return;
      }
      if (!targetDeviceId || !window.letopBridge?.remotePcFsSendFiles) {
        showToast('Elige una computadora destino en línea.', 'warn');
        return;
      }
      if (els.artExplorerBlipConfirmBtn) els.artExplorerBlipConfirmBtn.disabled = true;
      try {
        showToast(`Enviando ${files.length} archivo(s) por LAN/Tailscale…`, 'info');
        const res = await window.letopBridge.remotePcFsSendFiles({
          targetDeviceId,
          relPaths: files.map((f) => f.relPath),
          artSourceMode: artExplorerState.sourceMode,
          destDir: '__INBOX__',
        });
        showToast(res?.message || (res?.ok ? 'Archivos enviados.' : 'Error enviando archivos.'), res?.ok ? 'success' : 'error');
        if (res?.ok) els.artExplorerBlipBar?.classList.add('hidden');
      } finally {
        if (els.artExplorerBlipConfirmBtn) els.artExplorerBlipConfirmBtn.disabled = false;
      }
    });
    els.artExplorerOpenBtn?.addEventListener('click', async () => {
      const selected = getSelectedExplorerEntries();
      if (selected.length !== 1 || !window.letopBridge?.openArtExplorerEntry) return;
      const res = await window.letopBridge.openArtExplorerEntry({
        relPath: selected[0].relPath,
        mode: artExplorerState.activeMode === 'remote' ? 'open' : 'folder',
        sourceMode: artExplorerState.sourceMode,
      });
      if (!res?.ok) showToast(res?.message || 'No se pudo abrir en Windows.', 'error');
    });
    els.artExplorerDeleteBtn?.addEventListener('click', openExplorerDeleteAction);
    els.artExplorerCancelOpBtn?.addEventListener('click', async () => {
      if (artExplorerState.activeOpId && window.letopBridge?.cancelArtExplorerOp) {
        await window.letopBridge.cancelArtExplorerOp(artExplorerState.activeOpId);
      }
    });
    els.artExplorerPreviewCloseBtn?.addEventListener('click', () => {
      artExplorerState.previewRelPath = '';
      els.artExplorerPreviewPanel?.classList.add('hidden');
    });

    els.closeArtExplorerNewFolderModalBtn?.addEventListener('click', closeArtExplorerNewFolderModal);
    els.cancelArtExplorerNewFolderBtn?.addEventListener('click', closeArtExplorerNewFolderModal);
    els.artExplorerNewFolderModalOverlay?.addEventListener('click', (ev) => {
      if (ev.target === els.artExplorerNewFolderModalOverlay) closeArtExplorerNewFolderModal();
    });
    els.artExplorerNewFolderForm?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const folderName = String(els.artExplorerNewFolderInput?.value || '').trim();
      if (!folderName) {
        if (els.artExplorerNewFolderError) {
          els.artExplorerNewFolderError.textContent = 'Escribe un nombre para la carpeta.';
          els.artExplorerNewFolderError.classList.remove('hidden');
        }
        return;
      }
      if (!window.letopBridge?.createArtExplorerFolder) return;
      if (els.submitArtExplorerNewFolderBtn) els.submitArtExplorerNewFolderBtn.disabled = true;
      try {
        const res = await window.letopBridge.createArtExplorerFolder({
          parentRelPath: artExplorerState.relPath,
          folderName,
          sourceMode: artExplorerState.sourceMode,
        });
        if (!res?.ok) {
          if (els.artExplorerNewFolderError) {
            els.artExplorerNewFolderError.textContent = res?.message || 'No se pudo crear la carpeta.';
            els.artExplorerNewFolderError.classList.remove('hidden');
          }
          return;
        }
        closeArtExplorerNewFolderModal();
        showToast(`Carpeta "${res.name}" creada.`, 'success');
        await loadArtExplorerDir(artExplorerState.relPath);
      } finally {
        if (els.submitArtExplorerNewFolderBtn) els.submitArtExplorerNewFolderBtn.disabled = false;
      }
    });

    els.closeArtExplorerMoveModalBtn?.addEventListener('click', closeArtExplorerMoveModal);
    els.cancelArtExplorerMoveBtn?.addEventListener('click', closeArtExplorerMoveModal);
    els.artExplorerMoveModalOverlay?.addEventListener('click', (ev) => {
      if (ev.target === els.artExplorerMoveModalOverlay) closeArtExplorerMoveModal();
    });
    els.artExplorerMoveUpBtn?.addEventListener('click', () => {
      const cur = artExplorerState.moveBrowseRelPath;
      if (!cur) return;
      const parent = cur.includes('/') ? cur.slice(0, cur.lastIndexOf('/')) : '';
      void loadMoveModalFolders(parent);
    });
    els.confirmArtExplorerMoveBtn?.addEventListener('click', async () => {
      const selected = getSelectedExplorerEntries();
      if (!selected.length || !window.letopBridge?.moveArtExplorerEntries) return;
      if (els.confirmArtExplorerMoveBtn) els.confirmArtExplorerMoveBtn.disabled = true;
      try {
        const res = await window.letopBridge.moveArtExplorerEntries({
          sourceRelPaths: selected.map((e) => e.relPath),
          destDirRelPath: artExplorerState.moveBrowseRelPath,
          conflictPolicy: 'rename',
          sourceMode: artExplorerState.sourceMode,
        });
        if (!res?.moved?.length) {
          if (els.artExplorerMoveError) {
            els.artExplorerMoveError.textContent = res?.message || 'No se pudieron mover los elementos.';
            els.artExplorerMoveError.classList.remove('hidden');
          }
          return;
        }
        closeArtExplorerMoveModal();
        showToast(`Movidos ${res.moved.length} elementos.`, 'success');
        if (res?.failed?.length) {
          showToast(`${res.failed.length} fallaron: ${res.failed[0].message}`, 'warn');
        }
        await loadArtExplorerDir(artExplorerState.relPath);
      } finally {
        if (els.confirmArtExplorerMoveBtn) els.confirmArtExplorerMoveBtn.disabled = false;
      }
    });
    for (const btn of els.artViewBtns || []) {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.artView || 'cards';
        activeArtViewMode = mode;
        try { window.localStorage.setItem('vc_art_view_mode', mode); } catch {}
        if (latestArtQueueSnap) renderArtQueueView(latestArtQueueSnap);
      });
    }
    document.getElementById('artQuickChipsBar')?.addEventListener('click', (ev) => {
      const chip = ev.target?.closest?.('[data-quick-chip]');
      if (!chip) return;
      const mode = chip.dataset.quickChip;
      if (mode === 'urgent' && els.artQueueUrgencyFilter) {
        els.artQueueUrgencyFilter.value = els.artQueueUrgencyFilter.value === 'urgent' ? 'all' : 'urgent';
      } else if (mode === 'preflight') {
        artQuickChipPreflightOnly = !artQuickChipPreflightOnly;
      } else if (mode === 'today') {
        artQuickChipTodayOnly = !artQuickChipTodayOnly;
      } else if (mode === 'large') {
        artQuickChipLargeOnly = !artQuickChipLargeOnly;
      } else if (mode === 'finish') {
        artQuickChipFinishOnly = !artQuickChipFinishOnly;
      } else if (mode === 'sla') {
        artQuickChipSlaOnly = !artQuickChipSlaOnly;
      } else if (mode === 'approved') {
        artQuickChipApprovedOnly = !artQuickChipApprovedOnly;
        if (artQuickChipApprovedOnly) artQuickChipRejectedOnly = false;
      } else if (mode === 'rejected') {
        artQuickChipRejectedOnly = !artQuickChipRejectedOnly;
        if (artQuickChipRejectedOnly) artQuickChipApprovedOnly = false;
      } else if (mode === 'reset') {
        if (els.artQueueSearchInput) els.artQueueSearchInput.value = '';
        if (els.artQueueUrgencyFilter) els.artQueueUrgencyFilter.value = 'all';
        if (els.artQueueMaterialFilter) els.artQueueMaterialFilter.value = '';
        if (els.artQueueAdvisorFilter) els.artQueueAdvisorFilter.value = '';
        if (els.artQueueDesignerFilter) els.artQueueDesignerFilter.value = '';
        artQuickChipTodayOnly = false;
        artQuickChipPreflightOnly = false;
        artQuickChipLargeOnly = false;
        artQuickChipFinishOnly = false;
        artQuickChipSlaOnly = false;
        artQuickChipApprovedOnly = false;
        artQuickChipRejectedOnly = false;
      }
      if (latestArtQueueSnap) renderArtQueueView(latestArtQueueSnap, { force: true });
    });

    function renderArtReviewModalNotes(item) {
      const listEl = document.getElementById('artReviewNotesList');
      if (!listEl) return;
      const rev = window.vcArtQueuePro?.getArtReviewState ? window.vcArtQueuePro.getArtReviewState(item) : { status: 'none', reason: '', notes: [] };
      const statusPill = document.getElementById('artReviewStatusPill');
      if (statusPill) {
        if (rev.status === 'approved') {
          statusPill.textContent = `✓ Aprobado${rev.updatedBy ? ` por ${rev.updatedBy}` : ''}`;
          statusPill.className = 'pill pill-success';
        } else if (rev.status === 'rejected') {
          statusPill.textContent = rev.reason ? `↩ Devuelto: ${rev.reason}` : '↩ Devuelto a Diseño';
          statusPill.className = 'pill pill-danger';
        } else {
          statusPill.textContent = 'Sin marca';
          statusPill.className = 'pill pill-neutral';
        }
      }
      listEl.replaceChildren();
      if (!rev.notes.length) {
        const empty = document.createElement('p');
        empty.className = 'meta-muted';
        empty.textContent = 'Sin notas aún para este arte.';
        listEl.appendChild(empty);
        return;
      }
      for (const note of rev.notes) {
        const row = document.createElement('div');
        row.className = 'art-review-note-row';
        const txtWrap = document.createElement('div');
        txtWrap.className = 'art-review-note-text';
        const body = document.createElement('div');
        body.textContent = note.text;
        const meta = document.createElement('small');
        meta.className = 'meta-muted';
        const timeStr = note.at ? new Date(note.at).toLocaleString('es-EC', { dateStyle: 'short', timeStyle: 'short' }) : '';
        meta.textContent = [note.author || 'Equipo', timeStr].filter(Boolean).join(' · ');
        txtWrap.append(body, meta);
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-ghost btn-sm';
        delBtn.textContent = '✕';
        delBtn.title = 'Borrar nota';
        delBtn.addEventListener('click', async () => {
          const res = await window.letopBridge?.updateArtReview?.({
            id: item.id || '',
            fileKey: item.fileKey || '',
            action: 'delete_note',
            noteId: note.id || '',
          });
          if (res?.ok && res.item) {
            activeArtReviewItem = res.item;
            renderArtReviewModalNotes(res.item);
          }
        });
        row.append(txtWrap, delBtn);
        listEl.appendChild(row);
      }
    }

    function openArtReviewModal(item) {
      const overlay = document.getElementById('artReviewModalOverlay');
      if (!overlay || !item) return;
      activeArtReviewItem = item;
      const titleEl = document.getElementById('artReviewModalTitle');
      if (titleEl) titleEl.textContent = item.jobTitle || item.fileName || 'Revisión y notas';
      const rev = window.vcArtQueuePro?.getArtReviewState ? window.vcArtQueuePro.getArtReviewState(item) : { reason: '' };
      const reasonInput = document.getElementById('artReviewReasonInput');
      if (reasonInput) reasonInput.value = rev.reason || '';
      const noteInput = document.getElementById('artReviewNoteInput');
      if (noteInput) noteInput.value = '';
      renderArtReviewModalNotes(item);
      overlay.classList.remove('hidden');
    }

    function closeArtReviewModal() {
      document.getElementById('artReviewModalOverlay')?.classList.add('hidden');
      activeArtReviewItem = null;
    }

    document.getElementById('artReviewModalCloseBtn')?.addEventListener('click', closeArtReviewModal);
    document.getElementById('artReviewModalOverlay')?.addEventListener('click', (ev) => {
      if (ev.target?.id === 'artReviewModalOverlay') closeArtReviewModal();
    });
    document.getElementById('artReviewReasonChips')?.addEventListener('click', (ev) => {
      const btn = ev.target?.closest?.('.art-review-reason-chip');
      const reasonInput = document.getElementById('artReviewReasonInput');
      if (btn && reasonInput) {
        reasonInput.value = btn.dataset.reason || '';
        reasonInput.focus();
      }
    });
    document.getElementById('artReviewApproveBtn')?.addEventListener('click', async () => {
      if (!activeArtReviewItem) return;
      const res = await window.letopBridge?.updateArtReview?.({
        id: activeArtReviewItem.id || '',
        fileKey: activeArtReviewItem.fileKey || '',
        action: 'status',
        status: 'approved',
      });
      if (res?.ok && res.item) {
        activeArtReviewItem = res.item;
        renderArtReviewModalNotes(res.item);
        showToast('Arte aprobado para impresión.', 'success');
      } else {
        showToast(res?.message || 'No se pudo aprobar.', 'error');
      }
    });
    document.getElementById('artReviewRejectBtn')?.addEventListener('click', async () => {
      if (!activeArtReviewItem) return;
      const reason = String(document.getElementById('artReviewReasonInput')?.value || '').trim();
      const res = await window.letopBridge?.updateArtReview?.({
        id: activeArtReviewItem.id || '',
        fileKey: activeArtReviewItem.fileKey || '',
        action: 'status',
        status: 'rejected',
        reason,
      });
      if (res?.ok && res.item) {
        activeArtReviewItem = res.item;
        renderArtReviewModalNotes(res.item);
        showToast('Arte marcado como devuelto a Diseño.', 'info');
      } else {
        showToast(res?.message || 'No se pudo devolver.', 'error');
      }
    });
    document.getElementById('artReviewClearStatusBtn')?.addEventListener('click', async () => {
      if (!activeArtReviewItem) return;
      const res = await window.letopBridge?.updateArtReview?.({
        id: activeArtReviewItem.id || '',
        fileKey: activeArtReviewItem.fileKey || '',
        action: 'status',
        status: 'none',
      });
      if (res?.ok && res.item) {
        activeArtReviewItem = res.item;
        renderArtReviewModalNotes(res.item);
        showToast('Marca de revisión removida.', 'info');
      }
    });
    document.getElementById('artReviewAddNoteBtn')?.addEventListener('click', async () => {
      if (!activeArtReviewItem) return;
      const inputEl = document.getElementById('artReviewNoteInput');
      const noteText = String(inputEl?.value || '').trim();
      if (!noteText) return;
      const res = await window.letopBridge?.updateArtReview?.({
        id: activeArtReviewItem.id || '',
        fileKey: activeArtReviewItem.fileKey || '',
        action: 'add_note',
        noteText,
      });
      if (res?.ok && res.item) {
        if (inputEl) inputEl.value = '';
        activeArtReviewItem = res.item;
        renderArtReviewModalNotes(res.item);
        showToast('Nota guardada.', 'success');
      } else {
        showToast(res?.message || 'No se pudo guardar la nota.', 'error');
      }
    });
    document.getElementById('artBatchSelectVisibleBtn')?.addEventListener('click', () => {
      const visible = Array.isArray(latestFilteredArtItems) ? latestFilteredArtItems.slice(0, artQueueVisibleLimit) : [];
      for (const it of visible) {
        const k = getArtSelectionKey(it);
        if (k) selectedArtKeys.add(k);
      }
      if (latestArtQueueSnap) renderArtQueueView(latestArtQueueSnap, { force: true });
    });
    document.getElementById('artBatchClearBtn')?.addEventListener('click', () => {
      selectedArtKeys.clear();
      if (latestArtQueueSnap) renderArtQueueView(latestArtQueueSnap, { force: true });
    });
    document.getElementById('artBatchCopyWhatsappBtn')?.addEventListener('click', () => {
      const selected = getSelectedArtItems();
      if (!selected.length) return;
      const msg = window.vcArtQueuePro?.formatBatchWhatsappSummary
        ? window.vcArtQueuePro.formatBatchWhatsappSummary(selected)
        : '';
      void copyArtSummaryText(msg, `Resumen de ${selected.length} arte(s) copiado para WhatsApp.`);
    });
    document.getElementById('artBatchNestingBtn')?.addEventListener('click', () => {
      const selected = getSelectedArtItems();
      if (!selected.length) return;
      artOpsOpen = true;
      artOpsActiveTab = 'nesting';
      if (els.artOpsBody) els.artOpsBody.classList.remove('hidden');
      if (els.artOpsToggleBtn) {
        els.artOpsToggleBtn.textContent = 'Ocultar';
        els.artOpsToggleBtn.setAttribute('aria-expanded', 'true');
      }
      els.artOpsNestingBody?.classList.remove('hidden');
      els.artOpsStockBody?.classList.add('hidden');
      els.artOpsDuplicatesBody?.classList.add('hidden');
      renderArtProductionOps(selected);
      els.artProductionOpsCard?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      showToast(`Plano 2D calculado para ${selected.length} arte(s) seleccionados.`, 'info');
    });
    els.artQueueSearchInput?.addEventListener('input', () => {
      if (artQueueSearchDebounceTimer) clearTimeout(artQueueSearchDebounceTimer);
      artQueueSearchDebounceTimer = setTimeout(() => {
        artQueueSearchDebounceTimer = null;
        if (latestArtQueueSnap) renderArtQueueView(latestArtQueueSnap);
      }, 120);
    });
    for (const ctrl of [
      els.artQueueSortSelect,
      els.artQueueGroupSelect,
      els.artQueueUrgencyFilter,
      els.artQueueMaterialFilter,
      els.artQueueAdvisorFilter,
      els.artQueueDesignerFilter,
    ]) {
      ctrl?.addEventListener('change', () => {
        if (latestArtQueueSnap) renderArtQueueView(latestArtQueueSnap);
      });
    }
    els.artQueueAutoDetectBtn?.addEventListener('click', async () => {
      if (!window.letopBridge?.autoDetectArtQueueDir) return;
      const res = await window.letopBridge.autoDetectArtQueueDir();
      if (res?.ok && res.dirPath && els.artQueueDirInput) {
        els.artQueueDirInput.value = res.dirPath;
      }
      if (res?.state) renderState(res.state, { forceForms: true });
      if (res?.artQueue) renderArtQueueView(res.artQueue);
      showToast(res?.message || 'Búsqueda automática completada.', res?.ok ? 'success' : 'warn');
    });
    els.artQueuePickDirBtn?.addEventListener('click', async () => {
      const picked = await window.letopBridge.pickFolder();
      if (picked?.ok && picked.folderPath && els.artQueueDirInput) {
        els.artQueueDirInput.value = picked.folderPath;
      }
    });
    els.artAddPcMapBtn?.addEventListener('click', () => {
      artQueueDraftMappings.push({
        hostnamePattern: '',
        designerName: '',
        defaultAdvisorName: '',
        assignmentMode: 'paired',
        active: true,
      });
      renderArtPcMappings(artQueueDraftMappings);
    });
    els.artQueueConfigForm?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const res = await window.letopBridge.saveArtQueueConfig({
        artQueueDirPath: els.artQueueDirInput?.value?.trim() || '',
        artQueueDesignerName: els.artQueueDesignerInput?.value?.trim() || '',
        artQueueDefaultAdvisor: els.artQueueAdvisorInput?.value?.trim() || '',
        artQueuePcMappings: artQueueDraftMappings,
      });
      if (res?.state) renderState(res.state, { forceForms: true });
      if (res?.artQueue) renderArtQueueView(res.artQueue);
      showToast(res?.ok ? 'Configuración de Cola de Artes guardada.' : (res?.message || 'Error guardando configuración.'), res?.ok ? 'success' : 'error');
    });
    els.togglePrinterToolsBtn?.addEventListener('click', () => {
      printerToolsExpanded = !printerToolsExpanded;
      applyViewMode(activeViewMode, { switchToDefault: false });
    });

    els.teleRipPresetSelect?.addEventListener('change', async () => {
      const presetId = els.teleRipPresetSelect.value;
      if (!presetId || !window.letopBridge?.applyRipPreset) return;
      const res = await window.letopBridge.applyRipPreset(presetId);
      if (res?.state) renderState(res.state, { forceForms: true });
      showToast(res?.message || 'Software RIP actualizado.', res?.ok ? 'success' : 'error');
    });

    els.detectRipWindowsBtn?.addEventListener('click', async () => {
      if (!window.letopBridge?.detectRipWindows || !els.detectRipResultsBox) return;
      els.detectRipWindowsBtn.disabled = true;
      els.detectRipResultsBox.classList.remove('hidden');
      els.detectRipResultsBox.innerHTML = '<div class="empty-box">Buscando programas RIP abiertos en Windows...</div>';
      try {
        const res = await window.letopBridge.detectRipWindows();
        const list = Array.isArray(res?.candidates) ? res.candidates : [];
        if (!res?.ok || !list.length) {
          els.detectRipResultsBox.innerHTML = `<div class="empty-box">${escapeHtml(res?.message || 'No se detectaron ventanas RIP abiertas. Abre PrintExp, LETOP o Maintop y vuelve a intentar.')}</div>`;
          return;
        }
        const frag = document.createDocumentFragment();
        for (const win of list) {
          const row = document.createElement('div');
          row.className = 'rip-detect-row';
          const info = document.createElement('div');
          info.className = 'item-info';
          const title = document.createElement('strong');
          title.textContent = `${win.title || win.processName || 'Ventana'}`;
          const meta = document.createElement('div');
          meta.className = 'meta-muted';
          meta.textContent = `${win.processName || '--'}.exe · ${win.suggestedLabel || 'Ventana abierta'}`;
          info.append(title, meta);

          const useBtn = document.createElement('button');
          useBtn.type = 'button';
          useBtn.className = `btn btn-sm ${win.isLikelyRip ? 'btn-cyan' : 'btn-ghost'}`;
          useBtn.textContent = 'Usar este RIP';
          useBtn.addEventListener('click', async () => {
            if (win.suggestedPresetId && win.suggestedPresetId !== 'custom' && window.letopBridge?.applyRipPreset) {
              await window.letopBridge.applyRipPreset(win.suggestedPresetId);
            }
            const selRes = await window.letopBridge.selectTargetWindow(win);
            if (selRes?.state) renderState(selRes.state, { forceForms: true });
            const telRes = await window.letopBridge.refreshTelemetry().catch(() => null);
            if (telRes?.state) renderState(telRes.state);
            showToast(`Ventana objetivo fijada en ${win.processName || win.title}.`, 'success');
          });
          row.append(info, useBtn);
          frag.appendChild(row);
        }
        els.detectRipResultsBox.replaceChildren(frag);
      } finally {
        els.detectRipWindowsBtn.disabled = false;
      }
    });

    els.idTeamMemberSelect?.addEventListener('change', () => {
      const selectedId = els.idTeamMemberSelect.value;
      const member = Array.isArray(appState?.teamDirectory)
        ? appState.teamDirectory.find((m) => m.id === selectedId)
        : null;
      if (!member) return;
      if (els.idOperatorNameInput) els.idOperatorNameInput.value = member.name;
      if (els.idUsageRoleSelect && member.usageRole) els.idUsageRoleSelect.value = member.usageRole;
      if (els.idDeviceNameInput) {
        const cur = els.idDeviceNameInput.value.trim();
        if (!cur || /^(DESKTOP|LAPTOP|WIN|PC)-/i.test(cur)) {
          els.idDeviceNameInput.value = `PC ${member.name} (${member.roleTitle.split('·')[0].trim()})`.slice(0, 75);
        }
      }
    });

    els.editPcIdentityBtn?.addEventListener('click', () => openPcIdentityModal(appState));
    els.closePcIdentityModalBtn?.addEventListener('click', closePcIdentityModal);
    els.cancelPcIdentityBtn?.addEventListener('click', closePcIdentityModal);
    els.pcIdentityModalOverlay?.addEventListener('click', (ev) => {
      if (ev.target === els.pcIdentityModalOverlay) closePcIdentityModal();
    });
    els.pcIdentityForm?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!window.letopBridge?.savePcIdentity) return;
      const operatorName = els.idOperatorNameInput?.value?.trim() || '';
      const deviceName = els.idDeviceNameInput?.value?.trim() || '';
      const pcUsageRole = els.idUsageRoleSelect?.value || '';
      const teamHit = Array.isArray(appState?.teamDirectory)
        ? appState.teamDirectory.find((m) => m.id === els.idTeamMemberSelect?.value || m.name.toLowerCase() === operatorName.toLowerCase())
        : null;
      if (!deviceName) {
        showToast('Escribe el nombre de la computadora.', 'error');
        return;
      }
      if (els.savePcIdentityBtn) els.savePcIdentityBtn.disabled = true;
      try {
        const res = await window.letopBridge.savePcIdentity({
          operatorName,
          deviceName,
          pcUsageRole,
          assignedArea: teamHit?.area || '',
        });
        if (res?.state) renderState(res.state, { forceForms: true });
        showToast(res?.message || 'Identidad guardada.', res?.ok ? 'success' : 'error');
        if (res?.ok) closePcIdentityModal();
      } finally {
        if (els.savePcIdentityBtn) els.savePcIdentityBtn.disabled = false;
      }
    });
    els.closeFleetEvidenceModalBtn?.addEventListener('click', closeFleetEvidenceModal);
    els.fleetEvidenceModalOverlay?.addEventListener('click', (ev) => {
      if (ev.target === els.fleetEvidenceModalOverlay) closeFleetEvidenceModal();
    });
    els.fleetEvidenceRetryBtn?.addEventListener('click', () => {
      if (lastEvidenceTarget) {
        void openRemotePcScreen(lastEvidenceTarget);
      } else if (lastEvidencePrinter) {
        selectedFleetTargetId = lastEvidencePrinter.targetId;
        void sendSelectedFleetAction('capture_screenshot', els.fleetEvidenceRetryBtn);
      }
    });
    els.fleetEvidenceModeSelect?.addEventListener('change', () => {
      if (lastEvidenceTarget && !els.fleetEvidenceModalOverlay?.classList.contains('hidden')) {
        void openRemotePcScreen(lastEvidenceTarget);
      }
    });
    els.fleetEvidenceLiveToggle?.addEventListener('change', () => {
      if (els.fleetEvidenceLiveToggle.checked && lastEvidenceTarget) {
        void openRemotePcScreen(lastEvidenceTarget, { silentRefresh: true });
      } else {
        stopFleetEvidenceLiveLoop();
      }
    });
    els.fleetEvidenceDownloadBtn?.addEventListener('click', () => {
      const src = els.fleetEvidenceImg?.getAttribute('src') || '';
      if (!src.startsWith('data:image/')) return;
      const a = document.createElement('a');
      const safeName = String(lastEvidenceTarget?.label || lastEvidencePrinter?.printerName || 'pantalla')
        .replace(/[^a-z0-9_-]+/gi, '-').toLowerCase();
      a.href = src;
      a.download = `pantalla-${safeName}-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.jpg`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast('Captura descargada.', 'success');
    });
    els.closeArtPreviewModalBtn?.addEventListener('click', closeArtPreviewModal);
    els.artPreviewModalOverlay?.addEventListener('click', (ev) => {
      if (ev.target === els.artPreviewModalOverlay) closeArtPreviewModal();
    });
    els.artPreviewOpenBtn?.addEventListener('click', async () => {
      if (!activeArtPreviewItem || !window.letopBridge?.openArtFile) return;
      const res = await window.letopBridge.openArtFile({
        fileName: activeArtPreviewItem.fileName,
        printedFolder: activeArtPreviewItem.printedFolder || '',
      });
      if (!res?.ok) showToast(res?.message || 'No se pudo abrir el archivo.', 'error');
    });
    els.artPreviewRenameBtn?.addEventListener('click', () => {
      if (activeArtPreviewItem) openArtRenameModal(activeArtPreviewItem);
    });
    els.artPreviewDeleteBtn?.addEventListener('click', () => {
      if (activeArtPreviewItem) openArtDeleteModal(activeArtPreviewItem);
    });
    document.getElementById('artPreviewZoomBtn')?.addEventListener('click', () => {
      artPreviewZoomLevel = artPreviewZoomLevel === 1 ? 2 : (artPreviewZoomLevel === 2 ? 3 : 1);
      applyArtPreviewModalStageState();
    });
    document.getElementById('artPreviewGuidesBtn')?.addEventListener('click', () => {
      artPreviewGuidesActive = !artPreviewGuidesActive;
      applyArtPreviewModalStageState();
    });
    document.getElementById('artPreviewSendTiffBtn')?.addEventListener('click', () => {
      if (activeArtPreviewItem) void handoffArtItemToTool(activeArtPreviewItem, 'tiff-studio');
    });
    document.getElementById('artPreviewSendEnhancerBtn')?.addEventListener('click', () => {
      if (activeArtPreviewItem) void handoffArtItemToTool(activeArtPreviewItem, 'image-enhancer');
    });
    document.getElementById('artPreviewCopyWhatsappBtn')?.addEventListener('click', () => {
      if (!activeArtPreviewItem) return;
      const msg = window.vcArtQueuePro?.formatArtWhatsappCard
        ? window.vcArtQueuePro.formatArtWhatsappCard(activeArtPreviewItem)
        : (activeArtPreviewItem.jobTitle || activeArtPreviewItem.fileName);
      void copyArtSummaryText(msg, 'Ficha copiada para WhatsApp.');
    });

    els.closeArtRenameModalBtn?.addEventListener('click', closeArtRenameModal);
    els.cancelArtRenameBtn?.addEventListener('click', closeArtRenameModal);
    els.artRenameModalOverlay?.addEventListener('click', (ev) => {
      if (ev.target === els.artRenameModalOverlay) closeArtRenameModal();
    });
    els.artRenameForm?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!activeArtRenameItem) return;
      const targetItem = activeArtRenameItem;
      const rawInput = String(els.artRenameInput?.value || '').trim();
      const isExplorerDir = Boolean(targetItem._isExplorerEntry && targetItem._isDir);
      const { ext } = isExplorerDir ? { ext: '' } : splitArtFileNameParts(targetItem.fileName);
      const requestedName = !isExplorerDir && ext && !rawInput.toLowerCase().endsWith(ext.toLowerCase())
        ? `${rawInput}${ext}`
        : rawInput;
      if (!rawInput) {
        if (els.artRenameError) {
          els.artRenameError.textContent = 'Escribe un nombre nuevo.';
          els.artRenameError.classList.remove('hidden');
        }
        els.artRenameInput?.focus();
        return;
      }
      if (els.artRenameError) {
        els.artRenameError.textContent = '';
        els.artRenameError.classList.add('hidden');
      }
      if (els.submitArtRenameBtn) {
        els.submitArtRenameBtn.disabled = true;
        els.submitArtRenameBtn.textContent = 'Renombrando…';
      }
      try {
        if (targetItem._isExplorerEntry) {
          if (!window.letopBridge?.renameArtExplorerEntry) {
            showToast('Actualiza la aplicación para usar esta función.', 'error');
            return;
          }
          const res = await window.letopBridge.renameArtExplorerEntry({
            relPath: targetItem.relPath,
            newName: requestedName,
            sourceMode: artExplorerState.sourceMode,
          });
          if (!res?.ok) {
            const errMsg = res?.message || 'No se pudo renombrar.';
            if (els.artRenameError) {
              els.artRenameError.textContent = errMsg;
              els.artRenameError.classList.remove('hidden');
            }
            showToast(errMsg, 'error');
            return;
          }
          closeArtRenameModal();
          showToast(`Renombrado a ${res.newName}`, 'success');
          await loadArtExplorerDir(artExplorerState.relPath);
          return;
        }
        if (!window.letopBridge?.renameArtFile) {
          showToast('Actualiza la aplicación para usar esta función.', 'error');
          return;
        }
        const res = await window.letopBridge.renameArtFile({
          id: targetItem.id || '',
          fileKey: targetItem.fileKey || '',
          fileName: targetItem.fileName,
          printedFolder: targetItem.printedFolder || '',
          newFileName: requestedName,
        });
        if (!res?.ok) {
          const errMsg = res?.message || 'No se pudo renombrar el archivo.';
          if (els.artRenameError) {
            els.artRenameError.textContent = errMsg;
            els.artRenameError.classList.remove('hidden');
          }
          showToast(errMsg, 'error');
          return;
        }
        const wasPreviewSame = activeArtPreviewItem && activeArtPreviewItem.fileName === targetItem.fileName;
        closeArtRenameModal();
        if (res.snapshot) {
          renderArtQueueView(res.snapshot, { force: true });
          if (wasPreviewSame) {
            const refreshedItem = (res.snapshot.items || []).find((i) => i.fileName === res.newFileName);
            if (refreshedItem && (refreshedItem.thumbUrl || refreshedItem.thumbDataUrl)) {
              openArtPreviewModal(refreshedItem);
            } else {
              closeArtPreviewModal();
            }
          }
        }
        showToast(`Renombrado a ${res.newFileName}`, 'success');
      } catch (err) {
        const errMsg = err?.message || 'Error al renombrar.';
        if (els.artRenameError) {
          els.artRenameError.textContent = errMsg;
          els.artRenameError.classList.remove('hidden');
        }
        showToast(errMsg, 'error');
      } finally {
        if (els.submitArtRenameBtn) {
          els.submitArtRenameBtn.disabled = false;
          els.submitArtRenameBtn.textContent = 'Guardar nombre';
        }
      }
    });

    els.closeArtDeleteModalBtn?.addEventListener('click', closeArtDeleteModal);
    els.cancelArtDeleteBtn?.addEventListener('click', closeArtDeleteModal);
    els.artDeleteModalOverlay?.addEventListener('click', (ev) => {
      if (ev.target === els.artDeleteModalOverlay) closeArtDeleteModal();
    });
    els.confirmArtDeleteBtn?.addEventListener('click', async () => {
      if (!activeArtDeleteItem) return;
      const targetItem = activeArtDeleteItem;
      if (els.confirmArtDeleteBtn) {
        els.confirmArtDeleteBtn.disabled = true;
        els.confirmArtDeleteBtn.textContent = 'Eliminando…';
      }
      try {
        if (targetItem._isExplorerDelete) {
          if (!window.letopBridge?.deleteArtExplorerEntries) {
            showToast('Actualiza la aplicación para usar esta función.', 'error');
            return;
          }
          const res = await window.letopBridge.deleteArtExplorerEntries({
            relPaths: targetItem.relPaths || [],
            sourceMode: artExplorerState.sourceMode,
          });
          if (!res?.deleted?.length) {
            showToast(res?.message || 'No se pudo eliminar.', 'error');
            return;
          }
          closeArtDeleteModal();
          showToast(`Eliminados ${res.deleted.length} elemento(s).`, 'success');
          if (res?.failed?.length) {
            showToast(`${res.failed.length} fallaron: ${res.failed[0].message}`, 'warn');
          }
          await loadArtExplorerDir(artExplorerState.relPath);
          return;
        }
        if (!window.letopBridge?.deleteArtFile) {
          showToast('Actualiza la aplicación para usar esta función.', 'error');
          return;
        }
        const res = await window.letopBridge.deleteArtFile({
          id: targetItem.id || '',
          fileKey: targetItem.fileKey || '',
          fileName: targetItem.fileName,
          printedFolder: targetItem.printedFolder || '',
        });
        if (!res?.ok) {
          showToast(res?.message || 'No se pudo eliminar el archivo.', 'error');
          return;
        }
        const wasPreviewSame = activeArtPreviewItem && activeArtPreviewItem.fileName === targetItem.fileName;
        closeArtDeleteModal();
        if (wasPreviewSame) {
          closeArtPreviewModal();
        }
        if (res.snapshot) {
          renderArtQueueView(res.snapshot, { force: true });
        }
        const modeText =
          res.deletionMode === 'trash'
            ? 'enviado a la Papelera'
            : res.deletionMode === 'cleanup'
              ? 'limpiado de la cola'
              : 'eliminado del disco/red';
        showToast(`"${res.deletedFileName}" ${modeText}.`, 'success');
      } catch (err) {
        showToast(err?.message || 'Error al eliminar el archivo.', 'error');
      } finally {
        if (els.confirmArtDeleteBtn) {
          els.confirmArtDeleteBtn.disabled = false;
          els.confirmArtDeleteBtn.textContent = 'Confirmar eliminación';
        }
      }
    });
    els.fleetTowerRefreshBtn?.addEventListener('click', () => {
      void refreshFleetTower();
    });
    els.fleetMassUpdateBtn?.addEventListener('click', async () => {
      if (!window.letopBridge?.triggerFleetMassUpdate) return;
      els.fleetMassUpdateBtn.disabled = true;
      const origTxt = els.fleetMassUpdateBtn.textContent;
      els.fleetMassUpdateBtn.textContent = 'Actualizando flota…';
      try {
        const res = await window.letopBridge.triggerFleetMassUpdate({});
        showToast(res?.message || (res?.ok ? 'Órdenes de actualización enviadas.' : 'Error actualizando flota.'), res?.ok ? 'success' : 'error');
      } finally {
        els.fleetMassUpdateBtn.disabled = false;
        els.fleetMassUpdateBtn.textContent = origTxt;
      }
    });
    els.fleetVideoWallToggleBtn?.addEventListener('click', () => {
      if (videoWallActive) stopVideoWall();
      else startVideoWall();
    });
    els.fleetVideoWallRefreshBtn?.addEventListener('click', () => {
      void captureVideoWallBatch();
    });
    els.toggleGatewayBtn?.addEventListener('click', async () => {
      if (!window.letopBridge?.toggleRemoteGateway) return;
      els.toggleGatewayBtn.disabled = true;
      try {
        const res = await window.letopBridge.toggleRemoteGateway({});
        showToast(res?.message || (res?.ok ? 'Gateway actualizado.' : 'Error en Gateway.'), res?.ok ? 'success' : 'error');
        await refreshAntiSmbGatewayCard();
      } finally {
        els.toggleGatewayBtn.disabled = false;
      }
    });
    els.mountRcloneDriveBtn?.addEventListener('click', async () => {
      if (!window.letopBridge?.mountRcloneDrive) return;
      els.mountRcloneDriveBtn.disabled = true;
      els.mountRcloneDriveBtn.textContent = 'Montando W: (Anti-SMB)…';
      try {
        const res = await window.letopBridge.mountRcloneDrive({ driveLetter: 'W:' });
        showToast(res?.message || (res?.ok ? 'W: montado.' : 'Error montando W:.'), res?.ok ? 'success' : 'error');
        await refreshAntiSmbGatewayCard();
        await refreshNetworkOverview();
      } finally {
        els.mountRcloneDriveBtn.disabled = false;
        els.mountRcloneDriveBtn.textContent = 'Montar W: (Modo Anti-SMB / Rclone)';
      }
    });
    const navigateToRemoteConsole = () => {
      const modeCfg = VIEW_MODES[activeViewMode] || VIEW_MODES.admin;
      if (!modeCfg.views.includes('fleet-tower')) {
        showToast('Cambia a vista Admin arriba en la barra lateral para abrir la Consola Remota.', 'warn');
        return;
      }
      setActiveView('fleet-tower');
      setTimeout(() => {
        els.remoteConsoleCard?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        els.remoteScriptTargetSelect?.focus();
      }, 120);
    };
    els.openRemoteConsoleBtn?.addEventListener('click', navigateToRemoteConsole);
    els.gatewayOpenConsoleBtn?.addEventListener('click', navigateToRemoteConsole);
    els.unmountRcloneDriveBtn?.addEventListener('click', async () => {
      if (!window.letopBridge?.unmountRcloneDrive) return;
      els.unmountRcloneDriveBtn.disabled = true;
      try {
        const res = await window.letopBridge.unmountRcloneDrive('W:');
        showToast(res?.message || 'Unidad virtual desmontada.', res?.ok ? 'info' : 'error');
        await refreshAntiSmbGatewayCard();
      } finally {
        els.unmountRcloneDriveBtn.disabled = false;
      }
    });
    els.zeroTouchVaultForm?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!window.letopBridge?.saveZeroTouchSecrets) {
        const msg = 'La API local saveZeroTouchSecrets no está disponible; reinicia la app tras actualizar.';
        if (els.vaultFeedbackText) els.vaultFeedbackText.textContent = msg;
        showToast(msg, 'error');
        return;
      }
      const smbUsername = els.vaultSmbUserInput?.value?.trim() || '';
      const smbPassword = els.vaultSmbPassInput?.value || '';
      const rustdeskPassword = els.vaultRustdeskPassInput?.value || '';
      if (!smbUsername && !smbPassword && !rustdeskPassword) {
        const msg = 'Ingresa al menos un usuario SMB o una contraseña para guardar en Vault.';
        if (els.vaultFeedbackText) els.vaultFeedbackText.textContent = msg;
        showToast(msg, 'error');
        return;
      }
      if (els.saveVaultSecretsBtn) els.saveVaultSecretsBtn.disabled = true;
      if (els.vaultFeedbackText) els.vaultFeedbackText.textContent = 'Guardando en Bóveda...';
      try {
        const res = await window.letopBridge.saveZeroTouchSecrets({
          smbUsername,
          smbPassword,
          rustdeskPassword,
        });
        const msg = res?.message || (res?.ok ? 'Guardado en Bóveda.' : 'No se pudo guardar.');
        if (els.vaultFeedbackText) els.vaultFeedbackText.textContent = msg;
        if (res?.ok) {
          if (els.vaultSmbPassInput) els.vaultSmbPassInput.value = '';
          if (els.vaultRustdeskPassInput) els.vaultRustdeskPassInput.value = '';
          void refreshZeroTouchVaultStatus();
        }
        showToast(msg, res?.ok ? 'success' : 'error');
      } catch (error) {
        const msg = error?.message || 'Error inesperado guardando en Bóveda.';
        if (els.vaultFeedbackText) els.vaultFeedbackText.textContent = msg;
        showToast(msg, 'error');
      } finally {
        if (els.saveVaultSecretsBtn) els.saveVaultSecretsBtn.disabled = false;
      }
    });
    els.adminExecRefreshBtn?.addEventListener('click', () => {
      void refreshAdminExecutiveSummary();
    });
    els.remoteScriptRefreshBtn?.addEventListener('click', () => {
      void refreshRemoteScriptsHistory();
    });
    els.remoteHistoryFilterSelected?.addEventListener('change', () => {
      void refreshRemoteScriptsHistory();
    });
    els.remoteScriptTargetSelect?.addEventListener('change', () => {
      if (els.remoteHistoryFilterSelected?.checked) void refreshRemoteScriptsHistory();
    });
    els.remotePresetBar?.addEventListener('click', (ev) => {
      const btn = ev.target?.closest?.('[data-remote-preset]');
      if (!btn) return;
      const presetId = btn.dataset.remotePreset;
      const preset = getRemotePlaybooksList().find((p) => p.id === presetId) || REMOTE_SCRIPT_PRESETS[presetId];
      if (!preset) return;
      if (els.remoteScriptShellSelect) els.remoteScriptShellSelect.value = preset.shell || 'powershell';
      if (els.remoteScriptTitleInput) els.remoteScriptTitleInput.value = preset.title || preset.shortLabel || '';
      if (els.remoteScriptBodyInput) els.remoteScriptBodyInput.value = preset.body || '';
    });
    renderRemotePresetBar();
    let activePendingPromptScript = null;
    function openRemoteScriptApprovalModal(promptData) {
      if (!promptData?.id || !els.remoteScriptApprovalModalOverlay) return;
      activePendingPromptScript = promptData;
      if (els.remoteScriptApprovalTitle) {
        els.remoteScriptApprovalTitle.textContent = promptData.title || 'Script remoto pendiente';
      }
      if (els.remoteScriptApprovalMeta) {
        const who = promptData.requestedByName || promptData.requestedByEmail || 'Administrador';
        els.remoteScriptApprovalMeta.textContent = `Enviado por ${who} · Plataforma: ${String(promptData.shell || 'powershell').toUpperCase()}`;
      }
      if (els.remoteScriptApprovalCode) {
        els.remoteScriptApprovalCode.textContent = promptData.scriptBody || '';
      }
      els.remoteScriptApprovalModalOverlay.classList.remove('hidden');
    }
    function closeRemoteScriptApprovalModal() {
      els.remoteScriptApprovalModalOverlay?.classList.add('hidden');
      activePendingPromptScript = null;
    }
    const handleRemoteScriptPromptDecision = async (accept) => {
      if (!activePendingPromptScript?.id || !window.letopBridge?.respondRemoteScriptPrompt) return;
      const scriptId = activePendingPromptScript.id;
      if (els.acceptRemoteScriptBtn) els.acceptRemoteScriptBtn.disabled = true;
      if (els.declineRemoteScriptBtn) els.declineRemoteScriptBtn.disabled = true;
      try {
        const res = await window.letopBridge.respondRemoteScriptPrompt({ scriptId, accept });
        closeRemoteScriptApprovalModal();
        showToast(res?.message || (accept ? 'Script ejecutado.' : 'Script rechazado.'), res?.ok ? 'success' : 'warn');
      } finally {
        if (els.acceptRemoteScriptBtn) els.acceptRemoteScriptBtn.disabled = false;
        if (els.declineRemoteScriptBtn) els.declineRemoteScriptBtn.disabled = false;
      }
    };
    els.acceptRemoteScriptBtn?.addEventListener('click', () => { void handleRemoteScriptPromptDecision(true); });
    els.declineRemoteScriptBtn?.addEventListener('click', () => { void handleRemoteScriptPromptDecision(false); });
    els.closeRemoteScriptApprovalBtn?.addEventListener('click', closeRemoteScriptApprovalModal);
    if (typeof window.letopBridge?.onRemoteScriptPrompt === 'function') {
      window.letopBridge.onRemoteScriptPrompt((promptData) => {
        openRemoteScriptApprovalModal(promptData);
      });
    }
    if (typeof window.letopBridge?.onNavigateView === 'function') {
      window.letopBridge.onNavigateView((viewId) => {
        if (viewId) setActiveView(viewId);
      });
    }

    if (typeof window.letopBridge?.onFocusArtQueue === 'function') {
      window.letopBridge.onFocusArtQueue(() => {
        setActiveView('art-queue');
        if (latestArtQueueSnap) renderArtQueueView(latestArtQueueSnap, { force: true });
      });
    }

    if (typeof window.letopBridge?.onNewPrintArtsAlert === 'function') {
      window.letopBridge.onNewPrintArtsAlert((payload) => {
        const count = Number(payload?.count || 0);
        if (count > 0) {
          const firstTitle = payload?.items?.[0]?.jobTitle || '';
          showToast(
            count === 1
              ? `🖨 Nuevo arte por imprimir: ${firstTitle}`
              : `🖨 ${count} nuevos artes por imprimir en Cola`,
            'info'
          );
          try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (Ctx) {
              const ctx = new Ctx();
              const osc = ctx.createOscillator();
              const gain = ctx.createGain();
              osc.type = 'sine';
              osc.frequency.value = 660;
              gain.gain.value = 0.04;
              osc.connect(gain);
              gain.connect(ctx.destination);
              osc.start();
              osc.stop(ctx.currentTime + 0.14);
            }
          } catch {
            // Non-fatal audio chime error
          }
        }
      });
    }

    // Salud del Espacio (Bóveda WebP Offline) y Notificaciones de impresión
    async function refreshStorageHealthPanel() {
      const summaryEl = document.getElementById('storageHealthSummaryText');
      if (!summaryEl || !window.letopBridge?.inspectArtThumbCache) return;
      try {
        const info = await window.letopBridge.inspectArtThumbCache();
        const usedBytes = Number(info?.totalBytes || 0);
        const maxMb = Number(info?.maxBudgetMb || 80);
        const retentionDays = Number(info?.retentionDays || 30);
        const usedMb = usedBytes / (1024 * 1024);
        const pct = Math.min(100, Math.max(2, Math.round((usedMb / Math.max(1, maxMb)) * 100)));
        const fill = document.getElementById('storageHealthBarFill');
        if (fill) {
          fill.style.width = `${usedBytes > 0 ? pct : 0}%`;
          fill.classList.toggle('is-warn', pct >= 70 && pct < 90);
          fill.classList.toggle('is-danger', pct >= 90);
        }
        const sizeVal = document.getElementById('storageHealthSizeVal');
        if (sizeVal) sizeVal.textContent = `${usedMb.toFixed(1)} / ${maxMb} MB`;
        const thumbsVal = document.getElementById('storageHealthThumbsVal');
        if (thumbsVal) thumbsVal.textContent = String(info?.totalFiles ?? 0);
        const daysVal = document.getElementById('storageHealthDaysVal');
        if (daysVal) daysVal.textContent = String(info?.summaryDaysCount ?? 0);
        const artsVal = document.getElementById('storageHealthArtsVal');
        if (artsVal) artsVal.textContent = String(info?.snapshotItemCount ?? 0);
        summaryEl.textContent = `Uso actual ${usedMb.toFixed(1)} MB de ${maxMb} MB (${usedBytes > 0 ? pct : 0}%) · Retención local ${retentionDays} días · Nube 60 días (sin TIFF pesados).`;
        const maxSel = document.getElementById('settingsArtCacheMaxMbSelect');
        if (maxSel && maxSel.value !== String(maxMb)) maxSel.value = String(maxMb);
        const retSel = document.getElementById('settingsArtCacheRetentionSelect');
        if (retSel && retSel.value !== String(retentionDays)) retSel.value = String(retentionDays);
        const notifyChk = document.getElementById('settingsNotifyNewPrintArtsToggle');
        if (notifyChk && appState?.config) {
          const explicit = appState.config.notifyNewPrintArts;
          const autoPrinter = ['printer', 'impresor', 'rip', 'plotters'].some((r) => String(appState.config.pcUsageRole || '').toLowerCase().includes(r));
          notifyChk.checked = explicit === true || (explicit === null && autoPrinter);
        }
      } catch {
        summaryEl.textContent = 'No se pudo medir el espacio local de miniaturas.';
      }
    }

    document.getElementById('settingsStorageRefreshBtn')?.addEventListener('click', () => {
      void refreshStorageHealthPanel();
    });
    document.getElementById('settingsStorageCleanBtn')?.addEventListener('click', async () => {
      if (!window.letopBridge?.cleanArtThumbCache) return;
      const retDays = Number(document.getElementById('settingsArtCacheRetentionSelect')?.value || 30);
      const res = await window.letopBridge.cleanArtThumbCache({ mode: 'orphaned', maxAgeDays: retDays });
      if (res?.ok) {
        showToast(`Caché depurado: ${res.removedFiles || 0} archivos liberados.`, 'success');
      } else {
        showToast(res?.message || 'No se pudo limpiar la caché.', 'error');
      }
      await refreshStorageHealthPanel();
    });
    document.getElementById('settingsArtCacheMaxMbSelect')?.addEventListener('change', async (ev) => {
      const nextMb = Number(ev.target?.value || 80);
      await window.letopBridge?.saveConfig?.({ artCacheMaxMb: nextMb });
      showToast(`Límite de bóveda WebP: ${nextMb} MB.`, 'success');
      void refreshStorageHealthPanel();
    });
    document.getElementById('settingsArtCacheRetentionSelect')?.addEventListener('change', async (ev) => {
      const nextDays = Number(ev.target?.value || 30);
      await window.letopBridge?.saveConfig?.({ artCacheRetentionDays: nextDays });
      showToast(`Retención local ajustada a ${nextDays} días.`, 'success');
      void refreshStorageHealthPanel();
    });
    document.getElementById('settingsNotifyNewPrintArtsToggle')?.addEventListener('change', async (ev) => {
      const enabled = Boolean(ev.target?.checked);
      await window.letopBridge?.saveConfig?.({ notifyNewPrintArts: enabled });
      showToast(enabled ? 'Notificaciones de impresión activadas.' : 'Notificaciones de impresión desactivadas.', 'info');
    });
    document.querySelector('#appSidebar .nav-item[data-view="settings"]')?.addEventListener('click', () => {
      setTimeout(() => void refreshStorageHealthPanel(), 80);
    });

    // Atajos rápidos mejorados en Cola de Artes y guía (?)
    let focusedArtCardIndex = -1;
    function getArtQueueCardsInDom() {
      return Array.from(document.querySelectorAll('#artQueueGrid .art-card'));
    }
    function setFocusedArtCard(nextIdx) {
      const cards = getArtQueueCardsInDom();
      cards.forEach((c) => c.classList.remove('is-kbd-focused'));
      if (!cards.length) {
        focusedArtCardIndex = -1;
        return null;
      }
      const clamped = ((nextIdx % cards.length) + cards.length) % cards.length;
      focusedArtCardIndex = clamped;
      const target = cards[clamped];
      target.classList.add('is-kbd-focused');
      target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return target;
    }
    function toggleShortcutsHelpModal(forceState) {
      const el = document.getElementById('shortcutsHelpModalOverlay');
      if (!el) return;
      const nextHidden = typeof forceState === 'boolean' ? !forceState : !el.classList.contains('hidden');
      el.classList.toggle('hidden', nextHidden);
    }
    document.getElementById('shortcutsHelpCloseBtn')?.addEventListener('click', () => toggleShortcutsHelpModal(false));
    document.getElementById('shortcutsHelpModalOverlay')?.addEventListener('click', (ev) => {
      if (ev.target?.id === 'shortcutsHelpModalOverlay') toggleShortcutsHelpModal(false);
    });
    window.addEventListener('keydown', (ev) => {
      const tag = String(ev.target?.tagName || '').toLowerCase();
      const isEditable = Boolean(ev.target?.isContentEditable || tag === 'input' || tag === 'textarea' || tag === 'select');
      if (ev.key === 'Escape') {
        const shortcutsEl = document.getElementById('shortcutsHelpModalOverlay');
        if (shortcutsEl && !shortcutsEl.classList.contains('hidden')) {
          toggleShortcutsHelpModal(false);
          return;
        }
        const reviewEl = document.getElementById('artReviewModalOverlay');
        if (reviewEl && !reviewEl.classList.contains('hidden')) {
          reviewEl.classList.add('hidden');
          return;
        }
        if (els.artPreviewModalOverlay && !els.artPreviewModalOverlay.classList.contains('hidden')) {
          closeArtPreviewModal();
          return;
        }
      }
      if (isEditable || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.key === '?') {
        ev.preventDefault();
        toggleShortcutsHelpModal();
        return;
      }
      const artPaneActive = document.getElementById('view-art-queue')?.classList.contains('active');
      if (!artPaneActive) return;
      if (ev.key === '/') {
        ev.preventDefault();
        els.artQueueSearchInput?.focus();
        return;
      }
      const k = ev.key.toLowerCase();
      if (k === 'j') {
        ev.preventDefault();
        setFocusedArtCard(focusedArtCardIndex + 1);
      } else if (k === 'k') {
        ev.preventDefault();
        setFocusedArtCard(focusedArtCardIndex <= 0 ? getArtQueueCardsInDom().length - 1 : focusedArtCardIndex - 1);
      } else if (ev.key === ' ' || ev.key === 'Enter') {
        const item = focusedArtCardIndex >= 0 ? latestFilteredArtItems?.[focusedArtCardIndex] : null;
        if (item) {
          ev.preventDefault();
          openArtPreviewModal(item);
        }
      } else if (k === 'a') {
        const item = focusedArtCardIndex >= 0 ? latestFilteredArtItems?.[focusedArtCardIndex] : null;
        if (item && item.status !== 'printed') {
          ev.preventDefault();
          const rev = window.vcArtQueuePro?.getArtReviewState ? window.vcArtQueuePro.getArtReviewState(item) : { status: 'none' };
          const nextStatus = rev.status === 'approved' ? 'none' : 'approved';
          void window.letopBridge?.updateArtReview?.({
            id: item.id || '',
            fileKey: item.fileKey || '',
            action: 'status',
            status: nextStatus,
          }).then((res) => {
            if (res?.ok) showToast(nextStatus === 'approved' ? 'Arte aprobado (atajo A).' : 'Aprobación removida.', 'success');
          });
        }
      } else if (k === 'n') {
        const card = focusedArtCardIndex >= 0 ? getArtQueueCardsInDom()[focusedArtCardIndex] : null;
        const notesBtn = card?.querySelector('button[title*="notas"]');
        if (notesBtn) {
          ev.preventDefault();
          notesBtn.click();
        }
      }
    });

    els.remoteScriptExecModeSelect?.addEventListener('change', () => {
      const mode = els.remoteScriptExecModeSelect?.value || 'immediate';
      els.remoteScriptScheduleWrap?.classList.toggle('hidden', mode !== 'scheduled');
    });
    els.remoteScriptCopyBtn?.addEventListener('click', async () => {
      const text = String(els.remoteScriptBodyInput?.value || '');
      if (!text.trim()) {
        showToast('No hay código para copiar.', 'warn');
        return;
      }
      try {
        if (window.letopBridge?.copyText) {
          await window.letopBridge.copyText(text);
        } else if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
        }
        showToast('Código copiado al portapapeles.', 'success');
      } catch {
        showToast('No se pudo copiar el código.', 'error');
      }
    });
    els.remoteScriptPasteBtn?.addEventListener('click', async () => {
      try {
        const clip = await navigator.clipboard.readText();
        if (!clip) {
          showToast('El portapapeles está vacío.', 'warn');
          return;
        }
        if (els.remoteScriptBodyInput) {
          els.remoteScriptBodyInput.value = clip;
          els.remoteScriptBodyInput.focus();
        }
        showToast('Código pegado.', 'success');
      } catch {
        showToast('No se pudo leer el portapapeles; usa Ctrl+V en el cuadro de código.', 'warn');
      }
    });

    els.remoteScriptRunBtn?.addEventListener('click', async () => {
      if (!window.letopBridge?.dispatchAdminRemoteScript) return;
      const targetDeviceId = els.remoteScriptTargetSelect?.value || 'ALL';
      const shell = els.remoteScriptShellSelect?.value || 'powershell';
      const executionMode = els.remoteScriptExecModeSelect?.value || 'immediate';
      const rawSched = els.remoteScriptScheduleInput?.value || '';
      const scheduledFor = executionMode === 'scheduled' && rawSched ? new Date(rawSched).toISOString() : null;
      const title = els.remoteScriptTitleInput?.value?.trim() || 'Script Admin remoto';
      const scriptBody = els.remoteScriptBodyInput?.value?.trim() || '';
      if (!scriptBody) {
        showToast('Escribe o elige un script antes de ejecutar.', 'error');
        return;
      }
      if (executionMode === 'scheduled' && !scheduledFor) {
        showToast('Selecciona la fecha y hora para programar la ejecución.', 'error');
        return;
      }
      els.remoteScriptRunBtn.disabled = true;
      try {
        const res = await window.letopBridge.dispatchAdminRemoteScript({
          targetDeviceId,
          shell,
          executionMode,
          scheduledFor,
          title,
          scriptBody,
        });
        showToast(res?.message || (res?.ok ? 'Script encolado.' : 'Error al enviar script.'), res?.ok ? 'success' : 'error');
        if (els.remoteScriptStatusText) els.remoteScriptStatusText.textContent = res?.message || '';
        if (res?.ok) {
          scheduleRemoteHistoryAutoRefresh();
        }
      } finally {
        els.remoteScriptRunBtn.disabled = false;
      }
    });
    els.pkgDispatchRunBtn?.addEventListener('click', async () => {
      if (!window.letopBridge?.dispatchAdminPackage) return;
      const targetDeviceId = els.pkgDispatchTargetSelect?.value || '';
      const packageId = els.pkgDispatchSelect?.value || '';
      if (!targetDeviceId || !packageId) {
        showToast('Selecciona una PC destino y un paquete aprobado.', 'error');
        return;
      }
      els.pkgDispatchRunBtn.disabled = true;
      try {
        const res = await window.letopBridge.dispatchAdminPackage({ targetDeviceId, packageId });
        showToast(res?.message || (res?.ok ? 'Paquete enviado.' : 'Error al enviar paquete.'), res?.ok ? 'success' : 'error');
        if (els.remoteScriptStatusText) els.remoteScriptStatusText.textContent = res?.message || '';
        if (res?.ok) {
          scheduleRemoteHistoryAutoRefresh();
        }
      } finally {
        els.pkgDispatchRunBtn.disabled = false;
      }
    });
    els.remotePcFsTargetSelect?.addEventListener('change', () => {
      if (els.remotePcFsTargetSelect.value) {
        void connectRemotePcFs(els.remotePcFsTargetSelect.value);
      }
    });
    els.remotePcFsConnectBtn?.addEventListener('click', () => { void connectRemotePcFs(); });
    els.remotePcFsUpBtn?.addEventListener('click', () => {
      if (remotePcFsState.parentDir) void loadRemotePcFsDir(remotePcFsState.parentDir);
    });
    els.remotePcFsRefreshBtn?.addEventListener('click', () => {
      if (remotePcFsState.currentDir) void loadRemotePcFsDir(remotePcFsState.currentDir);
      else void connectRemotePcFs();
    });
    let remotePcFsSearchTimer = null;
    els.remotePcFsSearchInput?.addEventListener('input', () => {
      clearTimeout(remotePcFsSearchTimer);
      remotePcFsSearchTimer = setTimeout(() => {
        if (remotePcFsState.currentDir) void loadRemotePcFsDir(remotePcFsState.currentDir);
      }, 240);
    });
    els.remotePcFsTypeFilter?.addEventListener('change', () => {
      if (remotePcFsState.currentDir) void loadRemotePcFsDir(remotePcFsState.currentDir);
    });
    els.remotePcFsSortSelect?.addEventListener('change', () => {
      if (remotePcFsState.currentDir) void loadRemotePcFsDir(remotePcFsState.currentDir);
    });
    els.remotePcFsGroupSelect?.addEventListener('change', () => {
      if (remotePcFsState.currentDir) void loadRemotePcFsDir(remotePcFsState.currentDir);
    });
    els.remotePcFsCopyBtn?.addEventListener('click', () => {
      if (!remotePcFsState.selected.size) return;
      remotePcFsState.clipboard = { mode: 'copy', paths: Array.from(remotePcFsState.selected) };
      syncRemotePcFsButtons();
      showToast(`${remotePcFsState.clipboard.paths.length} elemento(s) listo(s) para copiar. Navega a destino y pulsa «Pegar aquí».`, 'info');
    });
    els.remotePcFsCutBtn?.addEventListener('click', () => {
      if (!remotePcFsState.selected.size) return;
      remotePcFsState.clipboard = { mode: 'cut', paths: Array.from(remotePcFsState.selected) };
      syncRemotePcFsButtons();
      showToast(`${remotePcFsState.clipboard.paths.length} elemento(s) listo(s) para mover. Navega a destino y pulsa «Pegar aquí».`, 'info');
    });
    els.remotePcFsPasteBtn?.addEventListener('click', async () => {
      if (!remotePcFsState.clipboard.mode || !remotePcFsState.clipboard.paths.length || !remotePcFsState.currentDir) return;
      els.remotePcFsPasteBtn.disabled = true;
      try {
        const fn = remotePcFsState.clipboard.mode === 'cut'
          ? window.letopBridge.remotePcFsMove
          : window.letopBridge.remotePcFsCopy;
        const res = await fn({
          targetDeviceId: remotePcFsState.targetDeviceId,
          sourcePaths: remotePcFsState.clipboard.paths,
          destDir: remotePcFsState.currentDir,
          conflictPolicy: 'rename',
        });
        showToast(res?.message || (res?.ok ? 'Operación completada.' : 'Error al pegar.'), res?.ok ? 'success' : 'error');
        if (res?.ok && remotePcFsState.clipboard.mode === 'cut') {
          remotePcFsState.clipboard = { mode: null, paths: [] };
        }
        await loadRemotePcFsDir(remotePcFsState.currentDir);
      } finally {
        syncRemotePcFsButtons();
      }
    });
    els.remotePcFsMkdirBtn?.addEventListener('click', async () => {
      const folderName = String(els.remotePcFsNameInput?.value || '').trim();
      if (!remotePcFsState.currentDir || !folderName) {
        showToast('Abre una carpeta remota y escribe el nombre de la nueva carpeta en el cuadro superior.', 'warn');
        els.remotePcFsNameInput?.focus();
        return;
      }
      const res = await window.letopBridge.remotePcFsMkdir({
        targetDeviceId: remotePcFsState.targetDeviceId,
        parentDir: remotePcFsState.currentDir,
        folderName,
      });
      showToast(res?.ok ? `Carpeta "${res.name}" creada.` : (res?.message || 'Error creando carpeta.'), res?.ok ? 'success' : 'error');
      if (res?.ok) {
        if (els.remotePcFsNameInput) els.remotePcFsNameInput.value = '';
        await loadRemotePcFsDir(remotePcFsState.currentDir);
      }
    });
    els.remotePcFsRenameBtn?.addEventListener('click', async () => {
      if (remotePcFsState.selected.size !== 1) return;
      const targetPath = Array.from(remotePcFsState.selected)[0];
      const newName = String(els.remotePcFsNameInput?.value || '').trim();
      if (!newName) {
        showToast('Escribe el nuevo nombre en el cuadro superior.', 'warn');
        els.remotePcFsNameInput?.focus();
        return;
      }
      const res = await window.letopBridge.remotePcFsRename({
        targetDeviceId: remotePcFsState.targetDeviceId,
        targetPath,
        newName,
      });
      showToast(res?.ok ? `Renombrado a "${res.name}".` : (res?.message || 'Error renombrando.'), res?.ok ? 'success' : 'error');
      if (res?.ok) await loadRemotePcFsDir(remotePcFsState.currentDir);
    });
    els.remotePcFsUploadBtn?.addEventListener('click', async () => {
      const targetId = remotePcFsState.targetDeviceId || String(els.remotePcFsTargetSelect?.value || '').trim();
      if (!targetId) {
        showToast('Selecciona primero una PC destino.', 'warn');
        return;
      }
      const res = await window.letopBridge.remotePcFsUpload({
        targetDeviceId: targetId,
        destDir: remotePcFsState.currentDir || '__INBOX__',
      });
      if (res?.canceled) return;
      showToast(res?.message || (res?.ok ? 'Archivo subido.' : 'Error subiendo archivo.'), res?.ok ? 'success' : 'error');
      if (res?.ok && remotePcFsState.currentDir) await loadRemotePcFsDir(remotePcFsState.currentDir);
    });
    els.remotePcFsSendQuickBtn?.addEventListener('click', async () => {
      const targetId = String(els.remotePcFsTargetSelect?.value || remotePcFsState.targetDeviceId || '').trim();
      if (!targetId) {
        showToast('Elige una PC destino en el selector superior.', 'warn');
        return;
      }
      const res = await window.letopBridge.remotePcFsUpload({
        targetDeviceId: targetId,
        destDir: '__INBOX__',
      });
      if (res?.canceled) return;
      showToast(res?.message || (res?.ok ? 'Archivo enviado a Recibidos.' : 'Error enviando archivo.'), res?.ok ? 'success' : 'error');
    });
    els.remotePcFsTransferCancelBtn?.addEventListener('click', async () => {
      if (remotePcFsState.activeTransferId && window.letopBridge?.remotePcFsCancelTransfer) {
        await window.letopBridge.remotePcFsCancelTransfer({ transferId: remotePcFsState.activeTransferId });
      }
    });
    if (els.remotePcFsDropZone) {
      els.remotePcFsDropZone.addEventListener('dragover', (ev) => {
        ev.preventDefault();
        els.remotePcFsDropZone.classList.add('is-dragover');
      });
      els.remotePcFsDropZone.addEventListener('dragleave', () => {
        els.remotePcFsDropZone.classList.remove('is-dragover');
      });
      els.remotePcFsDropZone.addEventListener('drop', async (ev) => {
        ev.preventDefault();
        els.remotePcFsDropZone.classList.remove('is-dragover');
        const targetId = String(els.remotePcFsTargetSelect?.value || remotePcFsState.targetDeviceId || '').trim();
        if (!targetId) {
          showToast('Elige una PC destino antes de soltar archivos.', 'warn');
          return;
        }
        const dropped = Array.from(ev.dataTransfer?.files || [])
          .map((f) => (typeof window.letopBridge?.getPathForFile === 'function' ? window.letopBridge.getPathForFile(f) : f?.path) || '')
          .filter(Boolean);
        if (!dropped.length) {
          showToast('No se pudieron leer rutas locales de los archivos arrastrados.', 'warn');
          return;
        }
        const destDir = (remotePcFsState.targetDeviceId === targetId && remotePcFsState.currentDir)
          ? remotePcFsState.currentDir
          : '__INBOX__';
        const res = await window.letopBridge.remotePcFsSendFiles({
          targetDeviceId: targetId,
          filePaths: dropped,
          destDir,
        });
        showToast(res?.message || (res?.ok ? 'Enviado.' : 'Error enviando.'), res?.ok ? 'success' : 'error');
        if (res?.ok && destDir === remotePcFsState.currentDir && remotePcFsState.currentDir) {
          await loadRemotePcFsDir(remotePcFsState.currentDir);
        }
      });
    }
    els.remotePcFsDownloadBtn?.addEventListener('click', async () => {
      if (remotePcFsState.selected.size !== 1) return;
      const filePath = Array.from(remotePcFsState.selected)[0];
      const res = await window.letopBridge.remotePcFsDownload({
        targetDeviceId: remotePcFsState.targetDeviceId,
        filePath,
      });
      if (res?.canceled) return;
      showToast(res?.ok ? `Guardado en ${res.path}` : (res?.message || 'Error descargando.'), res?.ok ? 'success' : 'error');
    });
    els.remotePcFsOpenBtn?.addEventListener('click', async () => {
      if (remotePcFsState.selected.size !== 1 || !window.letopBridge?.remotePcFsOpen) return;
      const filePath = Array.from(remotePcFsState.selected)[0];
      const res = await window.letopBridge.remotePcFsOpen({
        targetDeviceId: remotePcFsState.targetDeviceId,
        filePath,
      });
      if (res?.canceled) return;
      showToast(res?.message || (res?.ok ? 'Abriendo archivo…' : 'No se pudo abrir.'), res?.ok ? 'success' : 'error');
    });
    els.remotePcFsDeleteBtn?.addEventListener('click', async () => {
      if (!remotePcFsState.selected.size) return;
      const now = Date.now();
      if (!remotePcFsState.deleteArmedAt || now - remotePcFsState.deleteArmedAt >= 5000) {
        remotePcFsState.deleteArmedAt = now;
        syncRemotePcFsButtons();
        showToast(`Pulsa «Confirmar borrar (${remotePcFsState.selected.size})» de nuevo antes de 5s para eliminar permanentemente.`, 'warn');
        return;
      }
      remotePcFsState.deleteArmedAt = 0;
      const res = await window.letopBridge.remotePcFsDelete({
        targetDeviceId: remotePcFsState.targetDeviceId,
        targetPaths: Array.from(remotePcFsState.selected),
      });
      showToast(res?.message || (res?.ok ? 'Eliminado.' : 'Error eliminando.'), res?.ok ? 'success' : 'error');
      await loadRemotePcFsDir(remotePcFsState.currentDir);
    });
    els.saveModulesBtn?.addEventListener('click', async () => {
      if (!window.letopBridge?.saveConfig) return;
      const artQueueEnabled = els.modArtQueueCheckbox ? els.modArtQueueCheckbox.checked : true;
      const ripModuleEnabled = els.modRipControlCheckbox ? els.modRipControlCheckbox.checked : false;
      const lanServerEnabled = els.modLanServerCheckbox ? els.modLanServerCheckbox.checked : false;
      els.saveModulesBtn.disabled = true;
      try {
        const res = await window.letopBridge.saveConfig({
          artQueueEnabled,
          ripModuleEnabled,
          lanServerEnabled,
        });
        if (res?.state) {
          renderState(res.state, { forceForms: true });
          applyViewMode(activeViewMode, { switchToDefault: false });
        }
        showToast(
          res?.ok ? 'Módulos actualizados y aplicados al instante.' : (res?.message || 'No se pudieron guardar los módulos.'),
          res?.ok ? 'success' : 'error'
        );
      } finally {
        els.saveModulesBtn.disabled = false;
      }
    });
    els.posSuiteOrdersRefreshBtn?.addEventListener('click', () => {
      void refreshPosRecentOrders();
    });
    els.posSuiteReloadBtn?.addEventListener('click', () => {
      void window.letopBridge?.reloadSuiteEmbed?.();
    });
    els.adminSuiteReloadBtn?.addEventListener('click', () => {
      void window.letopBridge?.reloadSuiteEmbed?.();
    });
    for (const btn of document.querySelectorAll('[data-pos-route]')) {
      btn.addEventListener('click', () => {
        activePosSuiteRoute = btn.dataset.posRoute || '/operaciones/pos';
        for (const sibling of document.querySelectorAll('[data-pos-route]')) {
          sibling.classList.toggle('is-active', sibling === btn);
        }
        void syncDockedSuiteEmbed();
      });
    }
    for (const btn of document.querySelectorAll('[data-admin-route]')) {
      btn.addEventListener('click', () => {
        activeAdminSuiteRoute = btn.dataset.adminRoute || '/operaciones/finanzas';
        for (const sibling of document.querySelectorAll('[data-admin-route]')) {
          sibling.classList.toggle('is-active', sibling === btn);
        }
        void syncDockedSuiteEmbed();
      });
    }

    if (typeof ResizeObserver === 'function') {
      suiteEmbedResizeObserver = new ResizeObserver(() => scheduleDockedSuiteEmbedSync());
      if (els.posSuiteEmbedHost) suiteEmbedResizeObserver.observe(els.posSuiteEmbedHost);
      if (els.adminSuiteEmbedHost) suiteEmbedResizeObserver.observe(els.adminSuiteEmbedHost);
    }
    window.addEventListener('resize', scheduleDockedSuiteEmbedSync);
    if (typeof MutationObserver === 'function') {
      const modalObs = new MutationObserver(() => scheduleDockedSuiteEmbedSync());
      for (const modalEl of document.querySelectorAll('.modal-overlay')) {
        modalObs.observe(modalEl, { attributes: true, attributeFilter: ['class'] });
      }
    }
    els.fleetPingSelectedBtn?.addEventListener('click', () => {
      void sendSelectedFleetAction('ping', els.fleetPingSelectedBtn);
    });
    els.fleetAuditSelectedBtn?.addEventListener('click', () => {
      void sendSelectedFleetAction('hardware_audit', els.fleetAuditSelectedBtn);
    });
    els.fleetFocusSelectedBtn?.addEventListener('click', () => {
      void sendSelectedFleetAction('focus_app', els.fleetFocusSelectedBtn);
    });
    els.fleetHeroPauseBtn?.addEventListener('click', () => {
      void sendSelectedFleetAction('pause_resume', els.fleetHeroPauseBtn);
    });
    els.fleetPlaySelectedBtn?.addEventListener('click', () => {
      void sendSelectedFleetAction('play', els.fleetPlaySelectedBtn);
    });
    els.fleetCancelSelectedBtn?.addEventListener('click', () => {
      void sendSelectedFleetAction('cancel');
    });
    initInteractiveCardSpotlight();
  }

  let cmdPaletteSelectedIdx = 0;
  let cmdPaletteFiltered = [];

  function getCommandPaletteItems() {
    const items = [
      { id: 'view-fleet-tower', title: 'Ir a Torre de Control (PCs, Consola y Paquetes)', hint: 'Vista', run: () => setActiveView('fleet-tower') },
      { id: 'view-network', title: 'Ir a Red, Discos y Paquetes', hint: 'Vista', run: () => setActiveView('network') },
      { id: 'view-art-queue', title: 'Ir a Cola de Artes y Explorador New Artes Finales', hint: 'Vista', run: () => setActiveView('art-queue') },
      { id: 'view-tiff-studio', title: 'Ir a Estudio TIFF & Preprensa IA (JPG/PNG/PDF → TIFF CMYK)', hint: 'Vista', run: () => setActiveView('tiff-studio') },
      { id: 'view-image-enhancer', title: 'Ir a Mejorador de Imágenes IA (Real-ESRGAN, Lotes, Fondo y Color)', hint: 'Vista', run: () => setActiveView('image-enhancer') },
      {
        id: 'view-art-calendar',
        title: 'Cola de Artes: Vista Calendario (Diaria / Semanal)',
        hint: 'Vista',
        run: () => {
          activeArtScope = activeArtScope === 'explorer' ? 'pending' : activeArtScope;
          activeArtViewMode = 'calendar';
          try { window.localStorage.setItem('vc_art_view_mode', 'calendar'); } catch {}
          setActiveView('art-queue');
          if (latestArtQueueSnap) renderArtQueueView(latestArtQueueSnap);
        },
      },
      {
        id: 'view-art-kanban',
        title: 'Cola de Artes: Tablero Kanban',
        hint: 'Vista',
        run: () => {
          activeArtScope = activeArtScope === 'explorer' ? 'pending' : activeArtScope;
          activeArtViewMode = 'kanban';
          try { window.localStorage.setItem('vc_art_view_mode', 'kanban'); } catch {}
          setActiveView('art-queue');
          if (latestArtQueueSnap) renderArtQueueView(latestArtQueueSnap);
        },
      },
      { id: 'view-pos-suite', title: 'Ir a POS Ventas · Visual Corp Suite', hint: 'Vista', run: () => setActiveView('pos-suite') },
      { id: 'view-admin-suite', title: 'Ir a Suite Admin', hint: 'Vista', run: () => setActiveView('admin-suite') },
      { id: 'view-work-orders', title: 'Ir a Órdenes de Trabajo', hint: 'Vista', run: () => setActiveView('work-orders') },
      { id: 'view-hardware', title: 'Ir a Diagnóstico PC', hint: 'Vista', run: () => setActiveView('hardware') },
      { id: 'view-settings', title: 'Ir a Ajustes y Cuenta Google', hint: 'Vista', run: () => setActiveView('settings') },
      {
        id: 'act-remote-console',
        title: 'Consola Remota: Elegir PC y enviar CMD / PowerShell',
        hint: 'Acción',
        run: () => {
          setActiveView('fleet-tower');
          setTimeout(() => {
            els.remoteConsoleCard?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            els.remoteScriptTargetSelect?.focus();
          }, 80);
        },
      },
      {
        id: 'act-mount-all',
        title: 'Montar todos los discos de red (Auto LAN / Tailscale / Anti-SMB)',
        hint: 'Discos',
        run: async () => {
          const res = await window.letopBridge?.mountAllCloudShares?.();
          showToast(res?.message || 'Montaje ejecutado.', res?.ok ? 'success' : 'info');
          await refreshNetworkOverview();
        },
      },
      {
        id: 'act-mount-rclone',
        title: 'Montar disco virtual vía Rclone Anti-SMB (auto-letra)',
        hint: 'Discos',
        run: async () => {
          const res = await window.letopBridge?.mountRcloneDrive?.({});
          showToast(res?.message || 'Operación completada.', res?.ok ? 'success' : 'error');
          await refreshNetworkOverview();
        },
      },
      {
        id: 'act-toggle-gateway',
        title: 'Activar / alternar Gateway Anti-SMB en esta PC',
        hint: 'Red',
        run: async () => {
          setActiveView('network');
          els.toggleGatewayBtn?.click();
        },
      },
      {
        id: 'act-shortcut-folder',
        title: 'Abrir carpeta sin letra (VisualCorp-Discos)',
        hint: 'Discos',
        run: () => window.letopBridge?.openShortcutFolder?.(),
      },
      {
        id: 'act-art-cache',
        title: 'Limpiar caché local de miniaturas WebP',
        hint: 'Artes',
        run: () => {
          setActiveView('art-queue');
          setTimeout(() => document.getElementById('openArtCacheModalBtn')?.click(), 80);
        },
      },
      {
        id: 'act-restart-update',
        title: 'Reiniciar y buscar actualización (Visual Corp Control)',
        hint: 'Sistema',
        run: () => els.sidebarRestartUpdateBtn?.click(),
      },
    ];
    return items;
  }

  function renderCommandPaletteList(filter = '') {
    if (!els.commandPaletteList) return;
    const q = String(filter || '').trim().toLowerCase();
    const all = getCommandPaletteItems();
    cmdPaletteFiltered = q
      ? all.filter((it) => `${it.title} ${it.hint}`.toLowerCase().includes(q))
      : all;
    if (cmdPaletteSelectedIdx >= cmdPaletteFiltered.length) cmdPaletteSelectedIdx = 0;

    if (!cmdPaletteFiltered.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = 'Sin comandos coincidentes.';
      els.commandPaletteList.replaceChildren(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    cmdPaletteFiltered.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cmd-palette-item${idx === cmdPaletteSelectedIdx ? ' is-active' : ''}`;
      const label = document.createElement('span');
      label.textContent = item.title;
      const hint = document.createElement('small');
      hint.textContent = item.hint;
      btn.append(label, hint);
      btn.addEventListener('click', () => {
        closeCommandPalette();
        void item.run();
      });
      frag.appendChild(btn);
    });
    els.commandPaletteList.replaceChildren(frag);
  }

  function openCommandPalette() {
    if (!els.commandPaletteModal) return;
    cmdPaletteSelectedIdx = 0;
    if (els.commandPaletteInput) els.commandPaletteInput.value = '';
    els.commandPaletteModal.classList.remove('hidden');
    renderCommandPaletteList('');
    setTimeout(() => els.commandPaletteInput?.focus(), 20);
  }

  function closeCommandPalette() {
    els.commandPaletteModal?.classList.add('hidden');
  }

  els.openCommandPaletteBtn?.addEventListener('click', openCommandPalette);
  els.closeCommandPaletteBtn?.addEventListener('click', closeCommandPalette);
  els.commandPaletteModal?.addEventListener('click', (ev) => {
    if (ev.target === els.commandPaletteModal) closeCommandPalette();
  });
  els.commandPaletteInput?.addEventListener('input', (ev) => {
    cmdPaletteSelectedIdx = 0;
    renderCommandPaletteList(ev.target.value || '');
  });
  els.commandPaletteInput?.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowDown' && cmdPaletteFiltered.length) {
      ev.preventDefault();
      cmdPaletteSelectedIdx = (cmdPaletteSelectedIdx + 1) % cmdPaletteFiltered.length;
      renderCommandPaletteList(els.commandPaletteInput.value || '');
    } else if (ev.key === 'ArrowUp' && cmdPaletteFiltered.length) {
      ev.preventDefault();
      cmdPaletteSelectedIdx = (cmdPaletteSelectedIdx - 1 + cmdPaletteFiltered.length) % cmdPaletteFiltered.length;
      renderCommandPaletteList(els.commandPaletteInput.value || '');
    } else if (ev.key === 'Enter' && cmdPaletteFiltered[cmdPaletteSelectedIdx]) {
      ev.preventDefault();
      const chosen = cmdPaletteFiltered[cmdPaletteSelectedIdx];
      closeCommandPalette();
      void chosen.run();
    }
  });

  init();
})();
