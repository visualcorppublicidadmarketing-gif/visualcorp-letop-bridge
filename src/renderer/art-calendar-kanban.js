(function (rootFactory) {
  const api = rootFactory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (typeof window !== 'undefined') {
    window.vcArtViews = api;
  }
}(function () {
  'use strict';

  const DAY_NAMES_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const DAY_NAMES_MON = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const MONTH_NAMES_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const MONTH_NAMES_FULL = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function toLocalDateKey(dateInput) {
    if (!dateInput) return '';
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (Number.isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function parseDateKeyLocal(dateKey) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || '').trim());
    if (!m) {
      const now = new Date();
      return new Date(now.getFullYear(), now.getMonth(), now.getDate());
    }
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function addDaysDateKey(dateKey, deltaDays) {
    const d = parseDateKeyLocal(dateKey);
    d.setDate(d.getDate() + Number(deltaDays || 0));
    return toLocalDateKey(d);
  }

  function shiftMonthDateKey(anchorDateKey, deltaMonths) {
    const base = parseDateKeyLocal(anchorDateKey);
    const targetMonth = base.getMonth() + Number(deltaMonths || 0);
    const first = new Date(base.getFullYear(), targetMonth, 1);
    const maxDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    first.setDate(Math.min(base.getDate(), maxDay));
    return toLocalDateKey(first);
  }

  function buildMonthDates(anchorDateKey) {
    const base = parseDateKeyLocal(anchorDateKey);
    const year = base.getFullYear();
    const month = base.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const lastOfMonth = new Date(year, month + 1, 0);
    const startOffset = firstOfMonth.getDay() === 0 ? 6 : firstOfMonth.getDay() - 1;
    const totalNeeded = startOffset + lastOfMonth.getDate();
    const cellCount = totalNeeded > 35 ? 42 : 35;
    const gridStart = new Date(year, month, 1 - startOffset);
    const todayKey = toLocalDateKey(new Date());
    const out = [];
    for (let i = 0; i < cellCount; i += 1) {
      const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      const key = toLocalDateKey(d);
      out.push({
        dateKey: key,
        dayNum: d.getDate(),
        monthShort: MONTH_NAMES_SHORT[d.getMonth()],
        year: d.getFullYear(),
        isCurrentMonth: d.getMonth() === month && d.getFullYear() === year,
        isToday: key === todayKey,
      });
    }
    return out;
  }

  function buildWeekDates(anchorDateKey) {
    const base = parseDateKeyLocal(anchorDateKey);
    const dayOfWeek = base.getDay(); // 0=Sun..6=Sat
    const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(base.getFullYear(), base.getMonth(), base.getDate() + diffToMon);
    const todayKey = toLocalDateKey(new Date());
    const out = [];
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      const key = toLocalDateKey(d);
      out.push({
        dateKey: key,
        shortDay: DAY_NAMES_SHORT[d.getDay()],
        dayNum: d.getDate(),
        monthShort: MONTH_NAMES_SHORT[d.getMonth()],
        year: d.getFullYear(),
        isToday: key === todayKey,
        label: `${DAY_NAMES_SHORT[d.getDay()]} ${d.getDate()} ${MONTH_NAMES_SHORT[d.getMonth()]}`,
      });
    }
    return out;
  }

  function parseDeliveryHourMinutes(rawText) {
    const text = String(rawText || '').trim();
    if (!text) return null;
    const m = /\b(\d{1,2})(?::(\d{2}))?\s*(a\.?\s*m\.?|p\.?\s*m\.?|am|pm|hrs?|h)?\b/i.exec(text);
    if (!m) return null;
    let hour = Number(m[1]);
    const min = m[2] !== undefined ? Number(m[2]) : 0;
    const meridiem = String(m[3] || '').replace(/[.\s]/g, '').toLowerCase();
    if (!Number.isInteger(hour) || !Number.isInteger(min) || min < 0 || min > 59) return null;
    if (meridiem.startsWith('p')) {
      if (hour < 1 || hour > 12) return null;
      if (hour < 12) hour += 12;
    } else if (meridiem.startsWith('a')) {
      if (hour < 1 || hour > 12) return null;
      if (hour === 12) hour = 0;
    } else {
      if (hour < 0 || hour > 23) return null;
      if (hour >= 1 && hour <= 7 && !meridiem) {
        // Shop delivery heuristics: "3" or "5" without AM/PM usually means afternoon 15:00-17:00
        hour += 12;
      }
    }
    return hour * 60 + min;
  }

  function formatMinutesHHMM(totalMin) {
    const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMin || 0)));
    const h = Math.floor(clamped / 60);
    const m = clamped % 60;
    return `${pad2(h)}:${pad2(m)}`;
  }

  function formatDurationShort(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s < 60) return s > 0 ? `${s}s` : '';
    const mins = Math.round(s / 60);
    if (mins < 60) return `~${mins}m`;
    return `~${Math.floor(mins / 60)}h ${mins % 60}m`;
  }

  function computeItemSqm(item) {
    const direct = Number(item?.totalSqm);
    if (Number.isFinite(direct) && direct > 0) return direct;
    const w = Number(item?.widthCm);
    const h = Number(item?.heightCm);
    const copies = Math.max(1, Number(item?.copies) || 1);
    if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
      return (w * h * copies) / 10000;
    }
    return 0;
  }

  function summarizeArtBucket(items = [], getInkEstimate = null) {
    const list = Array.isArray(items) ? items : [];
    let copies = 0;
    let sqm = 0;
    let inkMl = 0;
    let forecastSec = 0;
    const byMat = new Map();

    for (const item of list) {
      const c = Math.max(1, Number(item?.copies) || 1);
      const area = computeItemSqm(item);
      copies += c;
      sqm += area;
      if (typeof getInkEstimate === 'function') {
        const est = getInkEstimate(item);
        if (est?.totalMl > 0) inkMl += Number(est.totalMl);
      } else if (item?.tiffMeta?.inkEstimate?.totalMl > 0) {
        inkMl += Number(item.tiffMeta.inkEstimate.totalMl);
      }
      if (item?.status !== 'printed') {
        if (item?.livePrint?.etaSeconds > 0) forecastSec += Number(item.livePrint.etaSeconds);
        else if (item?.printTimeForecast?.estimatedSeconds > 0) forecastSec += Number(item.printTimeForecast.estimatedSeconds);
      }
      const matCode = String(item?.materialCode || 'OTRO').trim().toUpperCase().replace(/_/g, ' ') || 'OTRO';
      const prev = byMat.get(matCode) || { code: matCode, rawCode: String(item?.materialCode || '').trim(), count: 0, sqm: 0 };
      prev.count += 1;
      prev.sqm += area;
      byMat.set(matCode, prev);
    }

    return {
      count: list.length,
      copies,
      sqm: Number(sqm.toFixed(2)),
      inkMl: Number(inkMl.toFixed(1)),
      forecastSec,
      materials: Array.from(byMat.values()).sort((a, b) => (b.sqm - a.sqm) || (b.count - a.count)),
    };
  }

  function resolveArtCalendarEvent(item, { timeAxis = 'smart', todayKey = '' } = {}) {
    const effectiveToday = todayKey || toLocalDateKey(new Date());
    const detectedDate = item?.detectedAt ? new Date(item.detectedAt) : null;
    const printedDate = item?.printedAt ? new Date(item.printedAt) : null;
    const detectedKey = (detectedDate && !Number.isNaN(detectedDate.getTime()) ? toLocalDateKey(detectedDate) : '')
      || item?.queueDate
      || effectiveToday;
    const printedKey = printedDate && !Number.isNaN(printedDate.getTime()) ? toLocalDateKey(printedDate) : '';

    const rawSec = Number(
      item?.actualPrintDuration?.elapsedSeconds
      || item?.livePrint?.etaSeconds
      || item?.printTimeForecast?.estimatedSeconds
      || 1800
    );
    const durationMin = Math.max(25, Math.min(180, Math.round(rawSec / 60)));

    let dateKey = detectedKey;
    let startMin = detectedDate && !Number.isNaN(detectedDate.getTime())
      ? detectedDate.getHours() * 60 + detectedDate.getMinutes()
      : 9 * 60;
    let allDay = false;
    let isOverduePinned = false;
    let timeOrigin = 'arrival';

    const scheduledDate = item?.scheduledStartAt ? new Date(item.scheduledStartAt) : null;
    const hasValidScheduled = Boolean(scheduledDate && !Number.isNaN(scheduledDate.getTime()));

    if (hasValidScheduled && (timeAxis !== 'printed' || item?.status !== 'printed')) {
      dateKey = toLocalDateKey(scheduledDate) || detectedKey;
      startMin = scheduledDate.getHours() * 60 + scheduledDate.getMinutes();
      allDay = false;
      isOverduePinned = false;
      timeOrigin = 'scheduled';
    } else if (timeAxis === 'printed') {
      if (item?.status === 'printed' && printedDate && !Number.isNaN(printedDate.getTime())) {
        dateKey = printedKey;
        startMin = printedDate.getHours() * 60 + printedDate.getMinutes();
        timeOrigin = 'printed';
      } else {
        dateKey = item?.status !== 'printed' && detectedKey < effectiveToday ? effectiveToday : detectedKey;
        allDay = true;
        isOverduePinned = item?.status !== 'printed' && detectedKey < effectiveToday;
        timeOrigin = 'pending';
      }
    } else if (timeAxis === 'arrival') {
      dateKey = detectedKey;
      timeOrigin = 'arrival';
      if (item?.status !== 'printed' && detectedKey < effectiveToday) {
        isOverduePinned = true;
      }
    } else {
      // 'smart': printed uses printedAt; pending with delivery hour uses delivery time on queueDate (or today if overdue); else detectedAt
      if (item?.status === 'printed' && printedDate && !Number.isNaN(printedDate.getTime())) {
        dateKey = printedKey;
        startMin = printedDate.getHours() * 60 + printedDate.getMinutes();
        timeOrigin = 'printed';
      } else {
        const deliveryMin = parseDeliveryHourMinutes(item?.deliveryTimeText);
        if (deliveryMin !== null) {
          startMin = deliveryMin;
          dateKey = detectedKey < effectiveToday ? effectiveToday : detectedKey;
          timeOrigin = 'delivery';
        } else {
          dateKey = detectedKey;
          timeOrigin = 'arrival';
        }
        if (item?.status !== 'printed' && detectedKey < effectiveToday) {
          isOverduePinned = true;
        }
      }
    }

    return {
      item,
      dateKey,
      startMin,
      durationMin,
      endMin: Math.min(24 * 60, startMin + durationMin),
      allDay,
      isOverduePinned,
      pinnedDateKey: isOverduePinned ? effectiveToday : '',
      timeOrigin,
    };
  }

  function layoutOverlappingEvents(events = []) {
    if (!Array.isArray(events) || !events.length) return [];
    const sorted = [...events].sort((a, b) => (a.startMin - b.startMin) || (b.durationMin - a.durationMin));
    const result = [];
    let cluster = [];
    let clusterMaxEnd = -1;

    const flushCluster = () => {
      if (!cluster.length) return;
      const colEnds = [];
      const placed = [];
      for (const ev of cluster) {
        let assignedCol = colEnds.findIndex((endMin) => endMin <= ev.startMin);
        if (assignedCol === -1) {
          assignedCol = colEnds.length;
          colEnds.push(ev.endMin);
        } else {
          colEnds[assignedCol] = ev.endMin;
        }
        placed.push({ ...ev, col: assignedCol });
      }
      const totalCols = Math.max(1, colEnds.length);
      for (const p of placed) {
        result.push({ ...p, totalCols });
      }
      cluster = [];
      clusterMaxEnd = -1;
    };

    for (const ev of sorted) {
      if (cluster.length && ev.startMin >= clusterMaxEnd) {
        flushCluster();
      }
      cluster.push(ev);
      if (ev.endMin > clusterMaxEnd) clusterMaxEnd = ev.endMin;
    }
    flushCluster();
    return result;
  }

  function resolveItemKey(item) {
    return String(item?.id || item?.fileKey || item?.fileName || '').trim();
  }

  function buildKanbanColumns(items = [], { groupBy = 'status', localOverrides = {}, getInkEstimate = null, cleanDesigner = null } = {}) {
    const list = Array.isArray(items) ? items : [];
    const safeDes = typeof cleanDesigner === 'function'
      ? cleanDesigner
      : (raw) => {
        const s = String(raw || '').trim();
        return !s || /^(?:[A-Z]:)?S-1-\d+(?:-\d+)+$/i.test(s) ? '' : s;
      };

    if (groupBy === 'status') {
      const buckets = [
        { key: 'urgent', title: '🔥 Urgentes / Rezagados', color: '#ef4444', items: [] },
        { key: 'pending', title: '📥 En Cola / Pendientes', color: '#009ee2', items: [] },
        { key: 'printing', title: '🖨️ Imprimiendo en vivo', color: '#22c55e', items: [] },
        { key: 'printed', title: '✅ Impresos (7 días)', color: '#a855f7', items: [] },
      ];
      const byKey = new Map(buckets.map((b) => [b.key, b]));

      for (const item of list) {
        const ik = resolveItemKey(item);
        const forced = (ik && localOverrides && localOverrides[ik]) || item?.kanbanColumn || '';
        let colKey = 'pending';
        if (forced && byKey.has(forced)) {
          colKey = forced;
        } else if (item?.livePrint && item?.status !== 'printed') {
          colKey = 'printing';
        } else if (item?.status === 'printed') {
          colKey = 'printed';
        } else if (item?.isUrgent || item?.agingLevel === 'overdue' || item?.agingLevel === 'critical') {
          colKey = 'urgent';
        }
        byKey.get(colKey).items.push(item);
      }

      return buckets.map((b) => ({
        ...b,
        summary: summarizeArtBucket(b.items, getInkEstimate),
      }));
    }

    const dynMap = new Map();
    for (const item of list) {
      let k = '';
      if (groupBy === 'material') {
        k = String(item?.materialCode || 'OTRO').trim().toUpperCase().replace(/_/g, ' ') || 'OTRO';
      } else if (groupBy === 'advisor') {
        k = String(item?.advisorName || 'Sin asesor').trim() || 'Sin asesor';
      } else if (groupBy === 'designer') {
        k = safeDes(item?.designerName) || 'Sin diseñador';
      } else {
        k = 'General';
      }
      if (!dynMap.has(k)) dynMap.set(k, []);
      dynMap.get(k).push(item);
    }

    return Array.from(dynMap.entries())
      .map(([title, colItems]) => ({
        key: title,
        title,
        color: '#009ee2',
        items: colItems,
        summary: summarizeArtBucket(colItems, getInkEstimate),
      }))
      .sort((a, b) => (b.summary.sqm - a.summary.sqm) || (b.summary.count - a.summary.count));
  }

  function createThumbElement(item, className) {
    const src = item?.thumbDataUrl || item?.thumbUrl || '';
    if (src) {
      const img = document.createElement('img');
      img.className = className;
      img.src = src;
      img.alt = '';
      img.loading = 'lazy';
      return img;
    }
    const ph = document.createElement('div');
    ph.className = `${className} is-placeholder`;
    ph.textContent = String(item?.materialCode || 'ART').slice(0, 4).toUpperCase();
    return ph;
  }

  function createQuickActionRow(item, ctx) {
    const row = document.createElement('div');
    row.className = 'art-mini-actions';
    const actions = [
      ...(item?.status === 'printed' && typeof ctx.onNotifyReady === 'function'
        ? [{ label: '📲 Avisar', title: 'Notificar cliente / asesor por WhatsApp o copiar mensaje', fn: ctx.onNotifyReady, cls: 'btn btn-ghost btn-xs' }]
        : []),
      { label: 'Abrir', title: 'Abrir archivo / carpeta', fn: ctx.onOpen, cls: 'btn btn-ghost btn-xs' },
      { label: 'Renombrar', title: 'Renombrar archivo', fn: ctx.onRename, cls: 'btn btn-ghost btn-xs' },
      { label: 'Eliminar', title: 'Eliminar archivo', fn: ctx.onDelete, cls: 'btn btn-danger-outline btn-xs' },
    ];
    for (const act of actions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = act.cls;
      btn.textContent = act.label;
      btn.title = act.title;
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (typeof act.fn === 'function') act.fn(item);
      });
      row.appendChild(btn);
    }
    return row;
  }

  function renderArtCalendarView(container, items, ctx = {}) {
    if (!container) return;
    const todayKey = ctx.todayKey || toLocalDateKey(new Date());
    const calState = ctx.calendarState || { mode: 'week', anchorDate: todayKey, timeAxis: 'smart' };
    const mode = ['day', 'week', 'month'].includes(calState.mode) ? calState.mode : 'week';
    const anchorDate = /^\d{4}-\d{2}-\d{2}$/.test(String(calState.anchorDate || ''))
      ? calState.anchorDate
      : todayKey;
    const timeAxis = ['smart', 'arrival', 'printed'].includes(calState.timeAxis) ? calState.timeAxis : 'smart';
    const getMatColor = typeof ctx.getMaterialColor === 'function' ? ctx.getMaterialColor : () => '#009ee2';
    const getInkEst = typeof ctx.getInkEstimate === 'function' ? ctx.getInkEstimate : () => null;
    const cleanDes = typeof ctx.cleanDesigner === 'function' ? ctx.cleanDesigner : (s) => s || '';

    const visibleDays = mode === 'day'
      ? (() => {
        const d = parseDateKeyLocal(anchorDate);
        return [{
          dateKey: anchorDate,
          shortDay: DAY_NAMES_SHORT[d.getDay()],
          dayNum: d.getDate(),
          monthShort: MONTH_NAMES_SHORT[d.getMonth()],
          year: d.getFullYear(),
          isToday: anchorDate === todayKey,
          label: `${DAY_NAMES_SHORT[d.getDay()]} ${d.getDate()} ${MONTH_NAMES_SHORT[d.getMonth()]}`,
        }];
      })()
      : (mode === 'month' ? buildMonthDates(anchorDate) : buildWeekDates(anchorDate));

    const visibleKeys = new Set(visibleDays.map((d) => d.dateKey));
    const resolvedAll = (Array.isArray(items) ? items : []).map((it) => resolveArtCalendarEvent(it, { timeAxis, todayKey }));

    // Determine visible items across active days (either time-grid or pinned/all-day tray)
    const gridEventsByDay = new Map(visibleDays.map((d) => [d.dateKey, []]));
    const allDayEventsByDay = new Map(visibleDays.map((d) => [d.dateKey, []]));
    const visibleItemsFlat = [];

    for (const ev of resolvedAll) {
      if (visibleKeys.has(ev.dateKey) && !ev.allDay) {
        gridEventsByDay.get(ev.dateKey).push(ev);
        visibleItemsFlat.push(ev.item);
      } else if (visibleKeys.has(ev.dateKey) && ev.allDay) {
        allDayEventsByDay.get(ev.dateKey).push(ev);
        visibleItemsFlat.push(ev.item);
      } else if (ev.isOverduePinned && visibleKeys.has(ev.pinnedDateKey)) {
        allDayEventsByDay.get(ev.pinnedDateKey).push(ev);
        visibleItemsFlat.push(ev.item);
      }
    }

    const shell = document.createElement('div');
    shell.className = 'art-cal-shell';

    // 1. Toolbar (Google Calendar style)
    const toolbar = document.createElement('div');
    toolbar.className = 'art-cal-toolbar';

    const navGroup = document.createElement('div');
    navGroup.className = 'art-cal-nav-group';

    const todayBtn = document.createElement('button');
    todayBtn.type = 'button';
    todayBtn.className = 'btn btn-ghost btn-sm';
    todayBtn.textContent = 'Hoy';
    todayBtn.addEventListener('click', () => {
      ctx.onUpdateCalendarState?.({ anchorDate: todayKey });
    });

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'btn btn-ghost btn-sm';
    prevBtn.textContent = '◀';
    prevBtn.title = mode === 'day' ? 'Día anterior' : (mode === 'month' ? 'Mes anterior' : 'Semana anterior');
    prevBtn.addEventListener('click', () => {
      const nextAnchor = mode === 'month'
        ? shiftMonthDateKey(anchorDate, -1)
        : addDaysDateKey(anchorDate, mode === 'day' ? -1 : -7);
      ctx.onUpdateCalendarState?.({ anchorDate: nextAnchor });
    });

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'btn btn-ghost btn-sm';
    nextBtn.textContent = '▶';
    nextBtn.title = mode === 'day' ? 'Día siguiente' : (mode === 'month' ? 'Mes siguiente' : 'Semana siguiente');
    nextBtn.addEventListener('click', () => {
      const nextAnchor = mode === 'month'
        ? shiftMonthDateKey(anchorDate, 1)
        : addDaysDateKey(anchorDate, mode === 'day' ? 1 : 7);
      ctx.onUpdateCalendarState?.({ anchorDate: nextAnchor });
    });

    const rangeLabel = document.createElement('strong');
    rangeLabel.className = 'art-cal-range-label';
    if (mode === 'day') {
      const d = visibleDays[0];
      rangeLabel.textContent = `${d.label} ${d.year}`;
    } else if (mode === 'month') {
      const anchorObj = parseDateKeyLocal(anchorDate);
      rangeLabel.textContent = `${MONTH_NAMES_FULL[anchorObj.getMonth()]} ${anchorObj.getFullYear()}`;
    } else {
      const first = visibleDays[0];
      const last = visibleDays[visibleDays.length - 1];
      rangeLabel.textContent = `${first.dayNum} ${first.monthShort} – ${last.dayNum} ${last.monthShort} ${last.year}`;
    }
    navGroup.append(todayBtn, prevBtn, nextBtn, rangeLabel);

    const rightControls = document.createElement('div');
    rightControls.className = 'art-cal-right-controls';

    const modeTabs = document.createElement('div');
    modeTabs.className = 'daily-period-tabs';
    for (const [mVal, mLbl] of [['day', 'Vista Diaria'], ['week', 'Vista Semanal'], ['month', 'Vista Mensual']]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `daily-period-btn${mode === mVal ? ' is-active' : ''}`;
      b.textContent = mLbl;
      b.addEventListener('click', () => {
        ctx.onUpdateCalendarState?.({ mode: mVal });
      });
      modeTabs.appendChild(b);
    }

    const axisSelect = document.createElement('select');
    axisSelect.className = 'input select-input input-compact';
    axisSelect.setAttribute('aria-label', 'Eje horario del calendario');
    for (const [val, lbl] of [
      ['smart', 'Eje: Entrega / Impresión'],
      ['arrival', 'Eje: Hora de llegada'],
      ['printed', 'Eje: Solo hora impresa'],
    ]) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = lbl;
      axisSelect.appendChild(opt);
    }
    axisSelect.value = timeAxis;
    axisSelect.addEventListener('change', () => {
      ctx.onUpdateCalendarState?.({ timeAxis: axisSelect.value });
    });

    rightControls.append(modeTabs, axisSelect);
    toolbar.append(navGroup, rightControls);
    shell.appendChild(toolbar);

    // 2. Period Breakdown Strip (works, copies, m2, ETA, ink, material chips)
    const periodSum = summarizeArtBucket(visibleItemsFlat, getInkEst);
    const sumBar = document.createElement('div');
    sumBar.className = 'art-cal-summary';
    const sumTitle = document.createElement('span');
    sumTitle.className = 'pill pill-cyan';
    const durBit = formatDurationShort(periodSum.forecastSec);
    const inkBit = periodSum.inkMl > 0 ? ` · 💧~${periodSum.inkMl.toFixed(0)}ml` : '';
    sumTitle.textContent = `${mode === 'day' ? 'Día visible' : (mode === 'month' ? 'Mes visible' : 'Semana visible')}: ${periodSum.count} trab. · ${periodSum.copies}V · ${periodSum.sqm.toFixed(2)} m²${durBit ? ` · ${durBit}` : ''}${inkBit}`;
    sumBar.appendChild(sumTitle);
    for (const mat of periodSum.materials.slice(0, 6)) {
      const chip = document.createElement('span');
      chip.className = 'pill pill-neutral';
      chip.textContent = `${mat.code}: ${mat.count} (${mat.sqm.toFixed(2)} m²)`;
      sumBar.appendChild(chip);
    }
    shell.appendChild(sumBar);

    // 3. Monthly Grid View
    if (mode === 'month') {
      const monthWrap = document.createElement('div');
      monthWrap.className = 'art-cal-month-wrap';

      const dowHeader = document.createElement('div');
      dowHeader.className = 'art-cal-month-dow-row';
      for (const dName of DAY_NAMES_MON) {
        const dCell = document.createElement('div');
        dCell.className = 'art-cal-month-dow';
        dCell.textContent = dName;
        dowHeader.appendChild(dCell);
      }
      monthWrap.appendChild(dowHeader);

      const monthGrid = document.createElement('div');
      monthGrid.className = 'art-cal-month-grid';

      for (const cell of visibleDays) {
        const dayEvs = [
          ...(gridEventsByDay.get(cell.dateKey) || []),
          ...(allDayEventsByDay.get(cell.dateKey) || []),
        ].sort((a, b) => a.startMin - b.startMin);
        const daySum = summarizeArtBucket(dayEvs.map((e) => e.item), getInkEst);

        const cellEl = document.createElement('div');
        cellEl.className = `art-cal-month-cell${cell.isCurrentMonth ? '' : ' is-outside'}${cell.isToday ? ' is-today' : ''}`;

        const headBtn = document.createElement('button');
        headBtn.type = 'button';
        headBtn.className = 'art-cal-month-cell-head';
        headBtn.title = `Ver día ${cell.dayNum} ${cell.monthShort}`;
        headBtn.addEventListener('click', () => {
          ctx.onUpdateCalendarState?.({ mode: 'day', anchorDate: cell.dateKey });
        });

        const numEl = document.createElement('span');
        numEl.className = 'art-cal-month-daynum';
        numEl.textContent = cell.dayNum === 1 ? `${cell.dayNum} ${cell.monthShort}` : String(cell.dayNum);
        headBtn.appendChild(numEl);

        if (daySum.count > 0) {
          const badgeEl = document.createElement('span');
          badgeEl.className = 'art-cal-month-sqm';
          badgeEl.textContent = `${daySum.count} · ${daySum.sqm.toFixed(1)} m²`;
          headBtn.appendChild(badgeEl);
        }
        cellEl.appendChild(headBtn);

        const chipsWrap = document.createElement('div');
        chipsWrap.className = 'art-cal-month-chips';
        const maxShow = 3;
        for (const ev of dayEvs.slice(0, maxShow)) {
          const item = ev.item;
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = `art-cal-month-chip${item.status === 'printed' ? ' is-printed' : ''}${item.isUrgent && item.status !== 'printed' ? ' is-urgent' : ''}${item.livePrint && item.status !== 'printed' ? ' is-printing' : ''}`;
          chip.style.borderLeftColor = getMatColor(item.materialCode);
          chip.title = `${item.fileName} (${formatMinutesHHMM(ev.startMin)})`;
          chip.addEventListener('click', () => ctx.onPreview?.(item));

          const timeTag = document.createElement('span');
          timeTag.className = 'art-cal-month-chip-time';
          timeTag.textContent = item.livePrint && item.status !== 'printed'
            ? `${Number(item.livePrint.progressPercent || 0).toFixed(0)}%`
            : formatMinutesHHMM(ev.startMin);

          const titleSpan = document.createElement('span');
          titleSpan.className = 'art-cal-month-chip-title';
          titleSpan.textContent = item.jobTitle || item.fileName;

          chip.append(timeTag, titleSpan);
          chipsWrap.appendChild(chip);
        }

        if (dayEvs.length > maxShow) {
          const moreBtn = document.createElement('button');
          moreBtn.type = 'button';
          moreBtn.className = 'art-cal-month-more';
          moreBtn.textContent = `+${dayEvs.length - maxShow} más`;
          moreBtn.addEventListener('click', () => {
            ctx.onUpdateCalendarState?.({ mode: 'day', anchorDate: cell.dateKey });
          });
          chipsWrap.appendChild(moreBtn);
        }

        cellEl.appendChild(chipsWrap);
        monthGrid.appendChild(cellEl);
      }

      monthWrap.appendChild(monthGrid);
      shell.appendChild(monthWrap);

      if (!visibleItemsFlat.length) {
        const hint = document.createElement('div');
        hint.className = 'empty-box';
        hint.textContent = 'No hay artes programados o registrados en este mes.';
        shell.appendChild(hint);
      }
      container.replaceChildren(shell);
      return;
    }

    // Dynamic hour bounds covering at least 07:00..21:00 and expanding for edge jobs
    let minHour = 7;
    let maxHour = 21;
    for (const dayEvents of gridEventsByDay.values()) {
      for (const ev of dayEvents) {
        minHour = Math.min(minHour, Math.floor(ev.startMin / 60));
        maxHour = Math.max(maxHour, Math.min(24, Math.ceil(ev.endMin / 60)));
      }
    }
    const pxPerHour = 64;
    const totalGridHeight = (maxHour - minHour) * pxPerHour;

    // 3b. Day / Week Grid Container (Sticky day headers + Overdue/All-Day tray + Hourly Columns)
    const gridWrap = document.createElement('div');
    gridWrap.className = `art-cal-grid-wrap${mode === 'day' ? ' is-day-mode' : ' is-week-mode'}`;

    const colTemplate = mode === 'day'
      ? '58px minmax(0, 1fr)'
      : '58px repeat(7, minmax(150px, 1fr))';

    // Header Row
    const headRow = document.createElement('div');
    headRow.className = 'art-cal-header-row';
    headRow.style.gridTemplateColumns = colTemplate;

    const cornerCell = document.createElement('div');
    cornerCell.className = 'art-cal-gutter-head';
    cornerCell.textContent = 'Hora';
    headRow.appendChild(cornerCell);

    for (const day of visibleDays) {
      const dayItems = [
        ...(gridEventsByDay.get(day.dateKey) || []).map((e) => e.item),
        ...(allDayEventsByDay.get(day.dateKey) || []).map((e) => e.item),
      ];
      const daySum = summarizeArtBucket(dayItems, getInkEst);

      const dHead = document.createElement('button');
      dHead.type = 'button';
      dHead.className = `art-cal-day-head${day.isToday ? ' is-today' : ''}`;
      dHead.title = mode === 'week' ? `Ver detalle del ${day.label}` : day.label;
      dHead.addEventListener('click', () => {
        if (mode === 'week') {
          ctx.onUpdateCalendarState?.({ mode: 'day', anchorDate: day.dateKey });
        }
      });

      const topLine = document.createElement('div');
      topLine.className = 'art-cal-day-top';
      const nameSpan = document.createElement('span');
      nameSpan.className = 'art-cal-day-name';
      nameSpan.textContent = day.shortDay;
      const numSpan = document.createElement('span');
      numSpan.className = 'art-cal-day-num';
      numSpan.textContent = String(day.dayNum);
      topLine.append(nameSpan, numSpan);

      const subLine = document.createElement('div');
      subLine.className = 'art-cal-day-meta';
      subLine.textContent = daySum.count > 0
        ? `${daySum.count} · ${daySum.sqm.toFixed(1)} m²${daySum.inkMl > 0 ? ` · ${daySum.inkMl.toFixed(0)}ml` : ''}`
        : 'Libre';

      dHead.append(topLine, subLine);
      headRow.appendChild(dHead);
    }
    gridWrap.appendChild(headRow);

    // Overdue / All-day tray row (renders only when at least 1 day has pinned/all-day items)
    const hasAnyAllDay = visibleDays.some((d) => (allDayEventsByDay.get(d.dateKey) || []).length > 0);
    if (hasAnyAllDay) {
      const allDayRow = document.createElement('div');
      allDayRow.className = 'art-cal-allday-row';
      allDayRow.style.gridTemplateColumns = colTemplate;

      const allDayGutter = document.createElement('div');
      allDayGutter.className = 'art-cal-allday-gutter';
      allDayGutter.textContent = 'Rezag. / Día';
      allDayRow.appendChild(allDayGutter);

      for (const day of visibleDays) {
        const cell = document.createElement('div');
        cell.className = 'art-cal-allday-cell';
        const list = allDayEventsByDay.get(day.dateKey) || [];
        for (const ev of list) {
          const item = ev.item;
          const chip = document.createElement('div');
          chip.className = `art-cal-allday-chip${item.isUrgent ? ' is-urgent' : ''}`;
          chip.style.borderLeftColor = getMatColor(item.materialCode);
          chip.title = `${item.fileName} (Clic para vista previa)`;
          chip.addEventListener('click', () => ctx.onPreview?.(item));

          const thumb = createThumbElement(item, 'art-cal-chip-thumb');
          const txtWrap = document.createElement('div');
          txtWrap.className = 'art-cal-chip-copy';
          const titleEl = document.createElement('strong');
          titleEl.textContent = item.jobTitle || item.fileName;
          const metaEl = document.createElement('small');
          const area = computeItemSqm(item);
          metaEl.textContent = [
            ev.isOverduePinned ? `Llegó ${item.queueDate || ''}` : null,
            item.materialCode ? String(item.materialCode).toUpperCase() : null,
            area > 0 ? `${area.toFixed(2)} m²` : null,
            item.advisorName || null,
          ].filter(Boolean).join(' · ');
          txtWrap.append(titleEl, metaEl);
          chip.append(thumb, txtWrap);
          cell.appendChild(chip);
        }
        allDayRow.appendChild(cell);
      }
      gridWrap.appendChild(allDayRow);
    }

    // Time Grid Body
    const bodyGrid = document.createElement('div');
    bodyGrid.className = 'art-cal-body-grid';
    bodyGrid.style.gridTemplateColumns = colTemplate;

    const hoursCol = document.createElement('div');
    hoursCol.className = 'art-cal-hours-col';
    hoursCol.style.height = `${totalGridHeight}px`;
    for (let h = minHour; h < maxHour; h += 1) {
      const slot = document.createElement('div');
      slot.className = 'art-cal-hour-label';
      slot.style.height = `${pxPerHour}px`;
      slot.textContent = `${pad2(h)}:00`;
      hoursCol.appendChild(slot);
    }
    bodyGrid.appendChild(hoursCol);

    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    let draggedCalItem = null;
    const itemsByKey = new Map();
    for (const it of (Array.isArray(items) ? items : [])) {
      const ik = resolveItemKey(it);
      if (ik) itemsByKey.set(ik, it);
    }

    for (const day of visibleDays) {
      const col = document.createElement('div');
      col.className = `art-cal-day-col${day.isToday ? ' is-today' : ''}`;
      col.style.height = `${totalGridHeight}px`;

      for (let h = minHour; h < maxHour; h += 1) {
        const line = document.createElement('div');
        line.className = 'art-cal-hour-slot';
        line.style.height = `${pxPerHour}px`;
        line.dataset.dateKey = day.dateKey;
        line.dataset.hour = String(h);
        if (typeof ctx.onRescheduleArt === 'function') {
          line.addEventListener('dragover', (ev) => {
            ev.preventDefault();
            line.classList.add('is-drop-target');
          });
          line.addEventListener('dragleave', () => {
            line.classList.remove('is-drop-target');
          });
          line.addEventListener('drop', (ev) => {
            ev.preventDefault();
            line.classList.remove('is-drop-target');
            const keyFromTransfer = ev.dataTransfer?.getData('text/plain') || '';
            const droppedItem = (keyFromTransfer && itemsByKey.get(keyFromTransfer)) || draggedCalItem;
            draggedCalItem = null;
            if (!droppedItem) return;
            const dLocal = parseDateKeyLocal(day.dateKey);
            dLocal.setHours(h, 0, 0, 0);
            ctx.onRescheduleArt(droppedItem, dLocal.toISOString());
          });
        }
        col.appendChild(line);
      }

      if (day.isToday && nowMinutes >= minHour * 60 && nowMinutes <= maxHour * 60) {
        const nowTop = ((nowMinutes - minHour * 60) / 60) * pxPerHour;
        const nowLine = document.createElement('div');
        nowLine.className = 'art-cal-now-line';
        nowLine.style.top = `${nowTop.toFixed(1)}px`;
        nowLine.title = `Hora actual: ${formatMinutesHHMM(nowMinutes)}`;
        col.appendChild(nowLine);
      }

      const dayRawEvents = gridEventsByDay.get(day.dateKey) || [];
      const packed = layoutOverlappingEvents(dayRawEvents);

      for (const ev of packed) {
        const item = ev.item;
        const topPx = Math.max(0, ((ev.startMin - minHour * 60) / 60) * pxPerHour);
        const heightPx = Math.max(mode === 'day' ? 76 : 64, (ev.durationMin / 60) * pxPerHour - 3);
        const colPct = 100 / ev.totalCols;
        const leftPct = ev.col * colPct;

        const block = document.createElement('article');
        block.className = `art-cal-event${item.status === 'printed' ? ' is-printed' : ''}${item.isUrgent && item.status !== 'printed' ? ' is-urgent' : ''}${item.livePrint && item.status !== 'printed' ? ' is-printing' : ''}`;
        block.style.top = `${topPx.toFixed(1)}px`;
        block.style.height = `${heightPx.toFixed(1)}px`;
        block.style.left = `calc(${leftPct.toFixed(2)}% + 2px)`;
        block.style.width = `calc(${colPct.toFixed(2)}% - 4px)`;
        block.style.borderLeftColor = getMatColor(item.materialCode);
        block.title = `${item.fileName}\nClic para vista previa · Arrastra para reprogramar`;
        const ik = resolveItemKey(item);
        if (typeof ctx.onRescheduleArt === 'function' && ik) {
          block.draggable = true;
          block.addEventListener('dragstart', (dragEv) => {
            draggedCalItem = item;
            block.classList.add('is-dragging');
            if (dragEv.dataTransfer) {
              dragEv.dataTransfer.effectAllowed = 'move';
              dragEv.dataTransfer.setData('text/plain', ik);
            }
          });
          block.addEventListener('dragend', () => {
            block.classList.remove('is-dragging');
            for (const sl of bodyGrid.querySelectorAll('.art-cal-hour-slot.is-drop-target')) {
              sl.classList.remove('is-drop-target');
            }
          });
        }
        block.addEventListener('click', () => ctx.onPreview?.(item));

        const evHead = document.createElement('div');
        evHead.className = 'art-cal-event-head';
        evHead.appendChild(createThumbElement(item, 'art-cal-event-thumb'));

        const titleWrap = document.createElement('div');
        titleWrap.className = 'art-cal-event-titles';
        const titleEl = document.createElement('strong');
        titleEl.textContent = item.jobTitle || item.fileName;
        const subEl = document.createElement('small');
        const sqm = computeItemSqm(item);
        const timeStr = formatMinutesHHMM(ev.startMin);
        const estInk = getInkEst(item);
        const inkTxt = estInk?.totalMl > 0 ? ` · 💧${Number(estInk.totalMl).toFixed(0)}ml` : '';
        subEl.textContent = `${timeStr} · ${sqm > 0 ? `${sqm.toFixed(2)} m²` : `${item.copies || 1}V`}${inkTxt}`;
        titleWrap.append(titleEl, subEl);
        evHead.appendChild(titleWrap);
        block.appendChild(evHead);

        const tagRow = document.createElement('div');
        tagRow.className = 'art-cal-event-tags';
        const pushMiniTag = (text, cls = '') => {
          if (!text) return;
          const sp = document.createElement('span');
          sp.className = `art-cal-tag${cls ? ` ${cls}` : ''}`;
          sp.textContent = text;
          tagRow.appendChild(sp);
        };
        if (item.livePrint && item.status !== 'printed') {
          pushMiniTag(`🖨️ ${Number(item.livePrint.progressPercent || 0).toFixed(0)}%`, 'is-live');
        } else if (item.status === 'printed') {
          pushMiniTag('Impreso', 'is-done');
        } else if (item.isUrgent) {
          pushMiniTag('URGENTE', 'is-urgent');
        }
        if (item.materialCode) pushMiniTag(String(item.materialCode).toUpperCase().replace(/_/g, ' '));
        if (item.widthCm && item.heightCm) pushMiniTag(`${item.widthCm}×${item.heightCm}${item.copies > 1 ? ` (${item.copies}V)` : ''}`);
        if (item.advisorName) pushMiniTag(item.advisorName);
        const des = cleanDes(item.designerName);
        if (des) pushMiniTag(des);
        if (item.deliveryTimeText) pushMiniTag(`⏰ ${item.deliveryTimeText}`);
        for (const ft of (Array.isArray(item.finishTags) ? item.finishTags.slice(0, 2) : [])) {
          pushMiniTag(ft);
        }
        block.appendChild(tagRow);

        if (item.livePrint && item.status !== 'printed') {
          const bar = document.createElement('div');
          bar.className = 'art-cal-live-bar';
          const fill = document.createElement('div');
          fill.className = 'art-cal-live-fill';
          fill.style.width = `${Math.max(4, Math.min(100, Number(item.livePrint.progressPercent || 0)))}%`;
          bar.appendChild(fill);
          block.appendChild(bar);
        }

        block.appendChild(createQuickActionRow(item, ctx));
        col.appendChild(block);
      }

      bodyGrid.appendChild(col);
    }

    gridWrap.appendChild(bodyGrid);
    shell.appendChild(gridWrap);

    if (!visibleItemsFlat.length) {
      const hint = document.createElement('div');
      hint.className = 'empty-box';
      hint.textContent = `No hay artes programados o registrados en ${mode === 'day' ? 'este día' : 'esta semana'}. Usa ◀ ▶ o pulsa «Hoy» para navegar.`;
      shell.appendChild(hint);
    }

    container.replaceChildren(shell);
  }

  function renderArtKanbanView(container, items, ctx = {}) {
    if (!container) return;
    const kbState = ctx.kanbanState || { groupBy: 'status', overrides: {} };
    const groupBy = ['status', 'material', 'advisor', 'designer'].includes(kbState.groupBy)
      ? kbState.groupBy
      : 'status';
    const overrides = kbState.overrides && typeof kbState.overrides === 'object' ? kbState.overrides : {};
    const getMatColor = typeof ctx.getMaterialColor === 'function' ? ctx.getMaterialColor : () => '#009ee2';
    const getInkEst = typeof ctx.getInkEstimate === 'function' ? ctx.getInkEstimate : () => null;
    const cleanDes = typeof ctx.cleanDesigner === 'function' ? ctx.cleanDesigner : (s) => s || '';

    const columns = buildKanbanColumns(items, {
      groupBy,
      localOverrides: overrides,
      getInkEstimate: getInkEst,
      cleanDesigner: cleanDes,
    });

    const shell = document.createElement('div');
    shell.className = 'art-kanban-shell';

    // 1. Kanban Toolbar
    const toolbar = document.createElement('div');
    toolbar.className = 'art-kanban-toolbar';

    const leftGrp = document.createElement('div');
    leftGrp.className = 'art-cal-nav-group';
    const grpSelect = document.createElement('select');
    grpSelect.className = 'input select-input input-compact';
    grpSelect.setAttribute('aria-label', 'Columnas del tablero Kanban');
    for (const [val, lbl] of [
      ['status', 'Tablero: Por Estado (Urgente / Cola / Imprimiendo / Impreso)'],
      ['material', 'Tablero: Por Material (EC · VN · LC · BL)'],
      ['advisor', 'Tablero: Por Asesor'],
      ['designer', 'Tablero: Por Diseñador'],
    ]) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = lbl;
      grpSelect.appendChild(opt);
    }
    grpSelect.value = groupBy;
    grpSelect.addEventListener('change', () => {
      ctx.onUpdateKanbanState?.({ groupBy: grpSelect.value });
    });
    leftGrp.appendChild(grpSelect);

    const hintPill = document.createElement('span');
    hintPill.className = 'meta-muted';
    hintPill.textContent = groupBy === 'status'
      ? 'Arrastra tarjetas entre columnas para priorizar visualmente'
      : `${columns.length} columna(s) activas`;
    leftGrp.appendChild(hintPill);

    const rightGrp = document.createElement('div');
    rightGrp.className = 'art-cal-right-controls';
    if (groupBy === 'status' && Object.keys(overrides).length > 0) {
      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'btn btn-ghost btn-sm';
      resetBtn.textContent = `Restablecer orden (${Object.keys(overrides).length})`;
      resetBtn.addEventListener('click', () => {
        ctx.onResetKanbanOverrides?.();
      });
      rightGrp.appendChild(resetBtn);
    }
    toolbar.append(leftGrp, rightGrp);
    shell.appendChild(toolbar);

    // 2. Kanban Board Columns
    const board = document.createElement('div');
    board.className = 'art-kanban-board';

    let draggedItemKey = '';

    for (const col of columns) {
      const colEl = document.createElement('section');
      colEl.className = 'art-kanban-col';
      colEl.dataset.kanbanCol = col.key;

      const head = document.createElement('header');
      head.className = 'art-kanban-col-head';
      head.style.borderTopColor = groupBy === 'material' ? getMatColor(col.title) : col.color;

      const hTop = document.createElement('div');
      hTop.className = 'art-kanban-col-title-row';
      const titleEl = document.createElement('strong');
      titleEl.textContent = col.title;
      const countPill = document.createElement('span');
      countPill.className = 'pill pill-neutral';
      countPill.textContent = String(col.summary.count);
      hTop.append(titleEl, countPill);

      const hMeta = document.createElement('div');
      hMeta.className = 'art-kanban-col-meta';
      const durBit = formatDurationShort(col.summary.forecastSec);
      const inkBit = col.summary.inkMl > 0 ? ` · 💧${col.summary.inkMl.toFixed(0)}ml` : '';
      hMeta.textContent = `${col.summary.sqm.toFixed(2)} m² · ${col.summary.copies}V${durBit ? ` · ${durBit}` : ''}${inkBit}`;
      head.append(hTop, hMeta);
      colEl.appendChild(head);

      const body = document.createElement('div');
      body.className = 'art-kanban-col-body';

      if (groupBy === 'status') {
        colEl.addEventListener('dragover', (ev) => {
          ev.preventDefault();
          colEl.classList.add('is-dragover');
        });
        colEl.addEventListener('dragleave', () => {
          colEl.classList.remove('is-dragover');
        });
        colEl.addEventListener('drop', (ev) => {
          ev.preventDefault();
          colEl.classList.remove('is-dragover');
          const keyFromTransfer = ev.dataTransfer?.getData('text/plain') || draggedItemKey;
          if (keyFromTransfer) {
            ctx.onDropKanbanCard?.(keyFromTransfer, col.key);
          }
          draggedItemKey = '';
        });
      }

      if (!col.items.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-box art-kanban-empty';
        empty.textContent = groupBy === 'status' ? 'Suelta aquí un arte o sin elementos.' : 'Sin elementos.';
        body.appendChild(empty);
      } else {
        col.items.forEach((item, idx) => {
          const ik = resolveItemKey(item);
          const card = document.createElement('article');
          card.className = `art-kanban-card${item.isUrgent && item.status !== 'printed' ? ' is-urgent' : ''}${item.livePrint && item.status !== 'printed' ? ' is-printing' : ''}${item.status === 'printed' ? ' is-printed' : ''}`;
          if (idx < 8) card.style.setProperty('--stagger-i', String(idx));
          card.style.borderLeftColor = getMatColor(item.materialCode);
          if (groupBy === 'status' && ik) {
            card.draggable = true;
            card.addEventListener('dragstart', (ev) => {
              draggedItemKey = ik;
              card.classList.add('is-dragging');
              if (ev.dataTransfer) {
                ev.dataTransfer.effectAllowed = 'move';
                ev.dataTransfer.setData('text/plain', ik);
              }
            });
            card.addEventListener('dragend', () => {
              card.classList.remove('is-dragging');
              for (const c of board.querySelectorAll('.art-kanban-col.is-dragover')) {
                c.classList.remove('is-dragover');
              }
            });
          }

          const top = document.createElement('div');
          top.className = 'art-kanban-card-top';
          const thumb = createThumbElement(item, 'art-kanban-thumb');
          thumb.addEventListener('click', (ev) => {
            ev.stopPropagation();
            ctx.onPreview?.(item);
          });
          const titleWrap = document.createElement('div');
          titleWrap.className = 'art-kanban-titles';
          const title = document.createElement('strong');
          title.textContent = item.jobTitle || item.fileName;
          title.title = item.fileName;
          title.addEventListener('click', () => ctx.onPreview?.(item));
          const sub = document.createElement('small');
          const sqm = computeItemSqm(item);
          const ink = getInkEst(item);
          sub.textContent = [
            item.widthCm && item.heightCm ? `${item.widthCm}×${item.heightCm} cm` : null,
            item.copies > 1 ? `${item.copies}V` : null,
            sqm > 0 ? `${sqm.toFixed(2)} m²` : null,
            ink?.totalMl > 0 ? `💧~${Number(ink.totalMl).toFixed(0)}ml` : null,
          ].filter(Boolean).join(' · ') || item.fileName;
          titleWrap.append(title, sub);
          top.append(thumb, titleWrap);
          card.appendChild(top);

          if (item.livePrint && item.status !== 'printed') {
            const liveWrap = document.createElement('div');
            liveWrap.className = 'art-kanban-live';
            const liveLbl = document.createElement('small');
            liveLbl.textContent = `🖨️ ${item.livePrint.printerName} · ${Number(item.livePrint.progressPercent || 0).toFixed(1)}% · ETA ${item.livePrint.etaText || '--'}`;
            const bar = document.createElement('div');
            bar.className = 'art-cal-live-bar';
            const fill = document.createElement('div');
            fill.className = 'art-cal-live-fill';
            fill.style.width = `${Math.max(4, Math.min(100, Number(item.livePrint.progressPercent || 0)))}%`;
            bar.appendChild(fill);
            liveWrap.append(liveLbl, bar);
            card.appendChild(liveWrap);
          }

          const tags = document.createElement('div');
          tags.className = 'art-cal-event-tags';
          const addTag = (t, cls = '') => {
            if (!t) return;
            const sp = document.createElement('span');
            sp.className = `art-cal-tag${cls ? ` ${cls}` : ''}`;
            sp.textContent = t;
            tags.appendChild(sp);
          };
          if (item.materialCode) addTag(String(item.materialCode).toUpperCase().replace(/_/g, ' '));
          if (item.advisorName) addTag(`Asesor: ${item.advisorName}`);
          const des = cleanDes(item.designerName);
          if (des) addTag(`Diseño: ${des}`);
          if (item.deliveryTimeText) addTag(`⏰ ${item.deliveryTimeText}`);
          if (item.printTimeForecast?.estimatedText && item.status !== 'printed' && !item.livePrint) {
            addTag(`Est. ${item.printTimeForecast.estimatedText}`);
          }
          for (const ft of (Array.isArray(item.finishTags) ? item.finishTags.slice(0, 2) : [])) {
            addTag(ft);
          }
          card.appendChild(tags);

          card.appendChild(createQuickActionRow(item, ctx));
          body.appendChild(card);
        });
      }

      colEl.appendChild(body);
      board.appendChild(colEl);
    }

    shell.appendChild(board);
    container.replaceChildren(shell);
  }

  return {
    toLocalDateKey,
    addDaysDateKey,
    shiftMonthDateKey,
    buildWeekDates,
    buildMonthDates,
    parseDeliveryHourMinutes,
    formatMinutesHHMM,
    summarizeArtBucket,
    resolveArtCalendarEvent,
    layoutOverlappingEvents,
    buildKanbanColumns,
    renderArtCalendarView,
    renderArtKanbanView,
  };
}));
