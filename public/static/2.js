(function () {
  var LAYER_ID = 'dataViewLayer';
  var STORE_KEY = 'dv-view-state';
  var COPIES_KEY = 'dv-copies';
  var YEARS = [2023, 2024, 2025, 2026];
  var MONTHS_FOR = {
    2023: [5, 6, 7, 8, 9, 10, 11, 12],
    2024: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    2025: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    2026: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
  };
  var TAG_MATCH_MAX = 50;

  var OVERVIEW_FIELDS = ['现金收入', '现金小费', '75折单数', '75折金额', '作废订单数', '作废金额', '取消单数', '取消金额', '应收现金', '实收金额', '差额'];
  var OVERVIEW_HEAD = [
    { key: '现金收入', label: '现金', head: 'dv-h-cash' },
    { key: '现金小费', label: '小费', head: 'dv-h-tip' }
  ];
  var OVERVIEW_PAIRS = [
    { label: '75折', qtyKey: '75折单数', qtyLabel: '75单', amtKey: '75折金额', amtLabel: '75折', head: 'dv-h-fold', qtyHead: 'dv-h-fold-n' },
    { label: '作废', qtyKey: '作废订单数', qtyLabel: '作废数', amtKey: '作废金额', amtLabel: '作废', head: 'dv-h-void', qtyHead: 'dv-h-void-n' },
    { label: '取消', qtyKey: '取消单数', qtyLabel: '取消数', amtKey: '取消金额', amtLabel: '取消', head: 'dv-h-cancel', qtyHead: 'dv-h-cancel-n' }
  ];
  var OVERVIEW_TAIL = [
    { key: '应收现金', label: '应收', head: 'dv-h-due', ink: 'dv-ink-green' },
    { key: '实收金额', label: '实收', head: 'dv-h-got', ink: 'dv-ink-purple' },
    { key: '差额', label: '差额', head: 'dv-h-diff', ink: 'dv-ink-red' }
  ];
  var MONTH_ZH = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一', '十二'];
  var MOBILE_MQ = window.matchMedia('(max-width: 480px)');
  var DETAIL_FIELDS = ['已取消', '已作废', '下单时间', '关单时间', '桌号', '服务员', '数量', '总金额'];
  var DETAIL_COLUMNS = [
    { id: 'open', key: '下单时间', label: '下单', short: '下单', cell: function (o) { return clockOf(o.time); } },
    { id: 'close', key: '关单时间', label: '关单', short: '关单', cell: function (o) { return clockOf(o.close); } },
    { id: 'table', key: '桌号', label: '桌号', short: '桌号', cell: function (o) { return o.table || ''; } },
    {
      id: 'server', key: '服务员', label: '服务员', short: '员工',
      cell: function (o) { return o.server || ''; },
      cellShort: function (o) { return String(o.server || '').split(/\s+/)[0]; }
    },
    {
      id: 'status', key: '数量', label: '数量', short: '数量',
      cell: function (o) { return String(o.n || 0); }
    },
    {
      id: 'total', key: '总金额', label: '总金额', short: '金额',
      cell: function (o) { return money(o.total); },
      cellShort: function (o) { return (Number(o.total) || 0).toFixed(2); }
    }
  ];
  var REPORT_NAME = '报告.xlsx';
  var REPORT_URL = 'static/data.json';
  var ordersData = null;
  var taskData = null;
  var importInfo = null;
  var dataState = 'idle';
  var COUNT_FIELDS = ['现金单数', '75折单数', '作废订单数', '取消单数'];
  var TASK_FIELDS = ['现金单数'].concat(OVERVIEW_FIELDS);
  var F_COLUMNS = {
    time: '下单时间', close: '关单时间', ticket: '小票', code: '订单号', table: '桌号',
    src: '来源', svc: '服务类型', server: '服务员', status: '状态', disc: '折扣',
    food: '菜品', tax: '税', n: '总数', total: '总金额', dishes: '菜品明细'
  };

  var selectedMonths = {
    2023: {},
    2024: {},
    2025: {},
    2026: {}
  };
  var viewMode = 'detail';
  var selectedFields = {
    overview: {},
    detail: {}
  };
  /* 详情表按值筛选：null = 全部；数组 = 明确选中的值（可为空数组） */
  var detailValueFilters = {
    table: null,
    server: null
  };
  var TAG_KEYS = ['JIM', 'Zhang'];
  var tagSets = { JIM: [], Zhang: [] };
  var tagFilters = { JIM: false, Zhang: false };
  /* 自定义副本：null = 原始面板；phase: create | view | edit */
  var copies = [];
  var saveStateBlocked = false;
  var copySession = null;
  var stashBeforeCopy = null;

  OVERVIEW_FIELDS.forEach(function (name) { selectedFields.overview[name] = true; });
  DETAIL_FIELDS.forEach(function (name) { selectedFields.detail[name] = true; });

  function liveOrders() {
    return copySession ? copySession.orders : ordersData;
  }

  function cloneOrders(list) {
    return JSON.parse(JSON.stringify(list || []));
  }

  function prefsGet(key) {
    if (typeof fetchJsonSafe !== 'function') return Promise.resolve(null);
    return fetchJsonSafe('/prefs/load?key=' + encodeURIComponent(key))
      .then(function (json) { return json && json.data ? json.data : null; })
      .catch(function () { return null; });
  }

  function prefsSet(key, data) {
    if (typeof fetchJsonSafe !== 'function') return;
    if (window.location.protocol === 'file:') return;
    fetchJsonSafe('/prefs/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: key, data: data })
    }).catch(function () {});
  }

  // 副本只保存订单编号，订单内容始终来自 data.json
  function ordersByCodes(codes) {
    var set = {};
    (codes || []).forEach(function (c) { set[c] = true; });
    return cloneOrders((ordersData || []).filter(function (o) { return o && set[o.code]; }));
  }

  function loadCopies() {
    return prefsGet(COPIES_KEY).then(function (payload) {
      var raw = payload && Array.isArray(payload.copies) ? payload.copies : [];
      copies = raw.filter(function (c) { return c && c.id && Array.isArray(c.codes); })
        .map(function (c) { return { id: c.id, name: c.name || '', codes: c.codes.slice() }; });
    });
  }

  function applyTagSetsFromData(data) {
    if (!data) return;
    if (data.tagSets && typeof data.tagSets === 'object') {
      TAG_KEYS.forEach(function (k) {
        if (Array.isArray(data.tagSets[k])) tagSets[k] = data.tagSets[k].slice();
      });
      return;
    }
    if (!Array.isArray(data.copies)) return;
    data.copies.forEach(function (c) {
      if (!c || !Array.isArray(c.codes)) return;
      var n = String(c.name || '');
      if (n.toUpperCase() === 'JIM') tagSets.JIM = c.codes.slice();
      if (n === 'Zhang') tagSets.Zhang = c.codes.slice();
    });
  }

  function anyTagFilterOn() {
    for (var i = 0; i < TAG_KEYS.length; i++) {
      if (tagFilters[TAG_KEYS[i]]) return true;
    }
    return false;
  }

  function orderPassesTagFilter(o) {
    if (!anyTagFilterOn() || !o) return true;
    var code = o.code;
    for (var i = 0; i < TAG_KEYS.length; i++) {
      var key = TAG_KEYS[i];
      if (!tagFilters[key]) continue;
      var codes = tagSets[key] || [];
      if (codes.indexOf(code) >= 0) return true;
    }
    return false;
  }

  function ordersForMonth(year, month) {
    var out = [];
    (ordersData || []).forEach(function (o) {
      if (o.year !== year || o.month !== month) return;
      if (!orderPassesTagFilter(o)) return;
      out.push(o);
    });
    return out;
  }

  function roundMoney(n) {
    return Math.round(n * 100) / 100;
  }

  function aggregateOrdersToTask(list) {
    var rec = {
      '现金单数': 0,
      '现金收入': 0,
      '75折单数': 0,
      '75折金额': 0,
      '作废订单数': 0,
      '作废金额': 0,
      '取消单数': 0,
      '取消金额': 0
    };
    (list || []).forEach(function (o) {
      var total = Number(o.total) || 0;
      var disc = Number(o.disc) || 0;
      var kind = statusKind(o.status);
      if (kind === 'cancel') {
        rec['取消单数']++;
        rec['取消金额'] += total;
      } else if (kind === 'void') {
        rec['作废订单数']++;
        rec['作废金额'] += total;
      } else if (disc > 0) {
        rec['75折单数']++;
        rec['75折金额'] += total;
      } else {
        rec['现金单数']++;
        rec['现金收入'] += total;
      }
    });
    Object.keys(rec).forEach(function (k) {
      if (COUNT_FIELDS.indexOf(k) < 0) rec[k] = roundMoney(rec[k]);
    });
    fillTaskFormulas(rec);
    rec['实收金额'] = rec['应收现金'];
    rec['差额'] = 0;
    return rec;
  }

  function ensureYearsFromOrders(list) {
    (list || []).forEach(function (o) {
      if (!o || !o.year || !o.month) return;
      if (YEARS.indexOf(o.year) < 0) {
        YEARS.push(o.year);
        YEARS.sort();
        selectedMonths[o.year] = selectedMonths[o.year] || {};
        if (!MONTHS_FOR[o.year]) {
          MONTHS_FOR[o.year] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
        }
      }
    });
  }

  function setImportBtnText(text, title) {
    var btn = document.getElementById('dvImportBtn');
    if (!btn) return;
    btn.textContent = text;
    btn.title = title || text;
  }

  function setImportMsg(msg) {
    setImportBtnText(msg || '导入 Excel', msg || '');
  }

  function saveCopies() {
    prefsSet(COPIES_KEY, {
      copies: copies.map(function (c) {
        return { id: c.id, name: c.name, codes: (c.codes || []).slice() };
      })
    });
  }

  function findCopy(id) {
    for (var i = 0; i < copies.length; i++) {
      if (copies[i].id === id) return copies[i];
    }
    return null;
  }

  function stashMainState() {
    stashBeforeCopy = {
      months: JSON.parse(JSON.stringify(selectedMonths)),
      fields: JSON.parse(JSON.stringify(selectedFields)),
      mode: viewMode,
      detailValueFilters: {
        table: detailValueFilters.table === null ? null : detailValueFilters.table.slice(),
        server: detailValueFilters.server === null ? null : detailValueFilters.server.slice()
      }
    };
  }

  function restoreMainState() {
    if (!stashBeforeCopy) return;
    selectedMonths = stashBeforeCopy.months;
    selectedFields = stashBeforeCopy.fields;
    viewMode = stashBeforeCopy.mode;
    detailValueFilters.table = stashBeforeCopy.detailValueFilters.table;
    detailValueFilters.server = stashBeforeCopy.detailValueFilters.server;
    stashBeforeCopy = null;
  }

  function selectMonthsFromOrders(list) {
    YEARS.forEach(function (year) { selectedMonths[year] = {}; });
    (list || []).forEach(function (o) {
      if (!o || monthsOf(o.year).indexOf(o.month) < 0) return;
      selectedMonths[o.year][o.month] = true;
    });
  }

  function ce(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function setPanelTitle(text) {
    var el = document.querySelector('#dataViewLayer .panel-title');
    if (el) el.textContent = text;
  }

  function setImportVisible(on) {
    var box = document.querySelector('#dataViewLayer .import-header-actions');
    if (box) box.hidden = !on;
  }

  if (typeof overlayIds !== 'undefined' && Array.isArray(overlayIds) && overlayIds.indexOf(LAYER_ID) < 0) {
    overlayIds.push(LAYER_ID);
  }

  function saveState() {
    if (copySession || saveStateBlocked) return;
    prefsSet(STORE_KEY, {
      months: selectedMonths,
      fields: selectedFields,
      mode: viewMode,
      tagFilters: JSON.parse(JSON.stringify(tagFilters))
    });
  }

  function loadState() {
    return prefsGet(STORE_KEY).then(function (s) {
      if (!s) return;
      saveStateBlocked = true;
      var months = s.months || {};
      YEARS.forEach(function (year) {
        monthsOf(year).forEach(function (month) {
          setMonth(year, month, !!(months[year] && months[year][month]));
        });
      });
      var fields = s.fields || {};
      ['overview', 'detail'].forEach(function (mode) {
        var saved = fields[mode] || {};
        fieldsOf(mode).forEach(function (name) {
          if (name in saved) selectedFields[mode][name] = !!saved[name];
        });
      });
      if (s.mode === 'detail' || s.mode === 'overview') viewMode = s.mode;
      var savedTags = s.tagFilters || {};
      TAG_KEYS.forEach(function (k) {
        if (k in savedTags) tagFilters[k] = !!savedTags[k];
      });
      saveStateBlocked = false;
    }).catch(function () { saveStateBlocked = false; });
  }


  function ymKey(year, month) {
    return year + '-' + month;
  }

  function monthsOf(year) {
    return MONTHS_FOR[year] || [];
  }

  function isMonthOn(year, month) {
    return !!selectedMonths[year][month];
  }

  function selectedMonthList(year) {
    return monthsOf(year).filter(function (month) { return isMonthOn(year, month); });
  }

  function hasAnyMonth(year) {
    return selectedMonthList(year).length > 0;
  }

  function isAllOn(year) {
    var all = monthsOf(year);
    return all.length > 0 && selectedMonthList(year).length === all.length;
  }

  function setMonth(year, month, on) {
    if (on) selectedMonths[year][month] = true;
    else delete selectedMonths[year][month];
  }

  function setAllMonths(year, on) {
    var months = monthsOf(year);
    for (var i = 0; i < months.length; i++) setMonth(year, months[i], on);
  }

  function fieldsOf(mode) {
    return mode === 'detail' ? DETAIL_FIELDS : OVERVIEW_FIELDS;
  }

  function selectedFieldCount(mode) {
    return fieldsOf(mode).filter(function (name) { return !!selectedFields[mode][name]; }).length;
  }

  function isAllFieldsOn(mode) {
    var fields = fieldsOf(mode);
    return fields.length > 0 && selectedFieldCount(mode) === fields.length;
  }

  function setAllFields(mode, on) {
    fieldsOf(mode).forEach(function (name) {
      selectedFields[mode][name] = !!on;
    });
  }

  function paintFilterCount() {
    var el = document.getElementById('dvFilterCount');
    if (el) el.textContent = String(selectedFieldCount(viewMode));
  }

  function setLayer(id, on, btnId) {
    var el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle('active', !!on);
    if (!on && document.activeElement && document.activeElement !== document.body && el.contains(document.activeElement)) {
      document.activeElement.blur();
    }
    el.setAttribute('aria-hidden', on ? 'false' : 'true');
    if (!btnId) return;
    var btn = document.getElementById(btnId);
    if (btn) btn.classList.toggle('active', !!on);
  }

  function isLayerOpen(id) {
    var el = document.getElementById(id);
    return !!(el && el.classList.contains('active'));
  }

  function isFilterOpen() { return isLayerOpen('dvFilterOverlay'); }
  function isRangeOpen() { return isLayerOpen('dvRangeOverlay'); }
  function isOrderOpen() { return isLayerOpen('dvOrderOverlay'); }

  function closeFilter() { setLayer('dvFilterOverlay', false, 'dvFilterBtn'); }
  function closeRange() { setLayer('dvRangeOverlay', false, 'dvRangeBtn'); }
  function closeOrder() { setLayer('dvOrderOverlay', false); }

  function openFilter() {
    closeRange();
    closeOrder();
    setLayer('dvFilterOverlay', true, 'dvFilterBtn');
  }

  function openRange() {
    closeFilter();
    closeOrder();
    setLayer('dvRangeOverlay', true, 'dvRangeBtn');
  }

  function paint() {
    YEARS.forEach(function (year) {
      var row = document.querySelector('.dv-year-row[data-year="' + year + '"]');
      if (!row) return;
      var yearBtn = row.querySelector('.dv-year-btn');
      if (yearBtn) yearBtn.classList.toggle('active', hasAnyMonth(year));
      row.querySelectorAll('.dv-month-btn').forEach(function (btn) {
        var month = Number(btn.getAttribute('data-month'));
        btn.classList.toggle('active', isMonthOn(year, month));
      });
    });
    paintRangeSummary();
    renderSelectedBlocks();
  }

  function onMonthsChanged() {
    saveState();
    paint();
  }

  function paintRangeSummary() {
    var host = document.getElementById('dvRangeSummary');
    if (!host) return;
    host.innerHTML = '';
    YEARS.forEach(function (year) {
      var months = selectedMonthList(year);
      if (!months.length) return;
      var item = ce('span', 'dv-range-year');
      item.setAttribute('data-year', String(year));
      item.appendChild(ce('span', 'dv-range-year-num', String(year)));
      if (!isAllOn(year)) item.appendChild(ce('span', '', months.join(' ')));
      host.appendChild(item);
    });
  }

  function isMobile() {
    return MOBILE_MQ.matches;
  }

  function overviewColumnDefs() {
    var cols = [{ type: 'year' }];
    var mobile = isMobile();
    OVERVIEW_HEAD.forEach(function (c) {
      cols.push({ type: 'single', key: c.key, label: c.label, head: c.head });
    });
    OVERVIEW_PAIRS.forEach(function (p) {
      if (mobile) {
        cols.push({ type: 'pair', label: p.label, qtyKey: p.qtyKey, amtKey: p.amtKey, head: p.head });
      } else {
        cols.push({ type: 'single', key: p.qtyKey, label: p.qtyLabel, head: p.qtyHead });
        cols.push({ type: 'single', key: p.amtKey, label: p.amtLabel, head: p.head });
      }
    });
    OVERVIEW_TAIL.forEach(function (c) {
      cols.push({ type: 'single', key: c.key, label: c.label, head: c.head, ink: c.ink });
    });
    return cols;
  }

  function pairColumnMode(col) {
    var qtyOn = !!selectedFields.overview[col.qtyKey];
    var amtOn = !!selectedFields.overview[col.amtKey];
    if (qtyOn && amtOn) return 'both';
    if (qtyOn) return 'qty';
    if (amtOn) return 'amt';
    return null;
  }

  function visibleOverviewColumns() {
    return overviewColumnDefs().filter(function (col) {
      if (col.type === 'year') return true;
      if (col.type === 'single') return !!selectedFields.overview[col.key];
      if (col.type === 'pair') return !!pairColumnMode(col);
      return false;
    });
  }

  function fieldText(values, key) {
    var v = values ? values[key] : undefined;
    if (v === undefined || v === null) return '';
    if (COUNT_FIELDS.indexOf(key) >= 0 || isMobile()) return String(Math.round(v));
    return (Math.round(v * 100) / 100).toFixed(2);
  }

  function sumTaskRecords(records) {
    var out = {};
    records.forEach(function (rec) {
      if (!rec) return;
      Object.keys(rec).forEach(function (k) {
        out[k] = Math.round(((out[k] || 0) + rec[k]) * 100) / 100;
      });
    });
    return out;
  }

  function taskRecord(year, month) {
    if (anyTagFilterOn() && ordersData && ordersData.length) {
      return aggregateOrdersToTask(ordersForMonth(year, month));
    }
    return taskData ? taskData[ymKey(year, month)] : undefined;
  }

  function overviewCaptionSuffix() {
    return anyTagFilterOn() ? '（已选汇总）' : '';
  }

  function makeOverviewPairCell(col, values) {
    var mode = pairColumnMode(col);
    var td = ce('td');
    if (mode === 'both') {
      var stack = ce('div', 'dv-pair-stack-inner');
      stack.appendChild(ce('span', 'dv-pair-qty', fieldText(values, col.qtyKey)));
      stack.appendChild(ce('span', '', fieldText(values, col.amtKey)));
      td.appendChild(stack);
    } else if (mode === 'qty') {
      td.appendChild(ce('span', 'dv-pair-qty', fieldText(values, col.qtyKey)));
    } else if (mode === 'amt') {
      td.textContent = fieldText(values, col.amtKey);
    }
    return td;
  }

  function overviewYearsActive() {
    return YEARS.filter(hasAnyMonth);
  }

  function yearShortLabel(year) {
    return String(year).slice(-2);
  }

  function appendOverviewThead(table, cols) {
    var thead = ce('thead');
    var headRow = ce('tr');
    cols.forEach(function (col) {
      headRow.appendChild(ce('th', col.head || '', col.label || ''));
    });
    thead.appendChild(headRow);
    table.appendChild(thead);
  }

  function appendOverviewDataRow(tbody, cols, firstColText, isTotal, values) {
    var tr = ce('tr', isTotal ? 'dv-table-total-row' : '');
    cols.forEach(function (col) {
      if (col.type === 'year') {
        var labelTd = ce('td');
        labelTd.appendChild(ce('span', 'dv-vlabel', firstColText));
        tr.appendChild(labelTd);
      } else if (col.type === 'single') {
        var singleTd = ce('td', isTotal ? col.head : (col.ink || ''), fieldText(values, col.key));
        tr.appendChild(singleTd);
      } else if (col.type === 'pair') {
        var pairTd = makeOverviewPairCell(col, values);
        if (isTotal) pairTd.classList.add(col.head);
        tr.appendChild(pairTd);
      }
    });
    tbody.appendChild(tr);
  }

  function clockOf(ts) {
    var m = /\s(\d{1,2}:\d{2})/.exec(String(ts || ''));
    return m ? m[1] : '';
  }

  function dayOf(ts) {
    var m = /^\d{4}\/(\d{1,2})\/(\d{1,2})/.exec(String(ts || ''));
    return m ? Number(m[1]) + '/' + Number(m[2]) : '';
  }

  function money(v) {
    return '$' + (Number(v) || 0).toFixed(2);
  }

  function ensureData() {
    if (dataState !== 'idle') return;
    if (window.location.protocol === 'file:') {
        dataState = 'failed';
        paintImportStatus();
        return;
    }
    dataState = 'loading';
    paintImportStatus();
    // 每次都取最新的 data.json（带时间戳 + 不走缓存）
    fetch(REPORT_URL + (REPORT_URL.indexOf('?') >= 0 ? '&' : '?') + '_t=' + Date.now(), { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        if (dataState === 'loading') applyExcelData(data);
      })
      .catch(function () {
        if (dataState === 'loading') {
          dataState = 'failed';
          importInfo = null;
        }
      })
      .then(function () {
        paintImportStatus();
        renderSelectedBlocks();
      });
  }

  function applyExcelData(data) {
    ordersData = data.orders;
    taskData = data.task || {};
    dataState = 'ready';
    ensureYearsFromOrders(ordersData);
    detailValueFilters.table = null;
    detailValueFilters.server = null;
    importInfo = {
      fileName: data.fileName || '',
      months: Object.keys(taskData).length,
      orders: data.orders.length
    };
    if (data.tagSets || data.copies) applyTagSetsFromData(data);
  }

  function cellText(v) {
    return v === null || v === undefined ? '' : String(v).trim();
  }

  function cellNum(v) {
    if (v === null || v === undefined || v === '') return null;
    var n = typeof v === 'number' ? v : Number(String(v).replace(/[$,\s]/g, ''));
    return isFinite(n) ? n : null;
  }

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function excelDateParts(v) {
    if (typeof v === 'number' && window.XLSX) {
      var d = XLSX.SSF.parse_date_code(v);
      if (d) return { y: d.y, m: d.m, d: d.d, H: d.H, M: d.M, S: Math.floor(d.S) };
    }
    var m = /(\d{4})[-\/.](\d{1,2})(?:[-\/.](\d{1,2}))?(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(cellText(v));
    if (!m) return null;
    return { y: +m[1], m: +m[2], d: +(m[3] || 1), H: +(m[4] || 0), M: +(m[5] || 0), S: +(m[6] || 0) };
  }

  function stampOf(p) {
    if (!p) return null;
    return p.y + '/' + pad2(p.m) + '/' + pad2(p.d) + ' ' + pad2(p.H) + ':' + pad2(p.M) + ':' + pad2(p.S);
  }

  function findSheet(wb, name) {
    var want = name.toLowerCase();
    for (var i = 0; i < wb.SheetNames.length; i++) {
      if (wb.SheetNames[i].trim().toLowerCase() === want) return wb.Sheets[wb.SheetNames[i]];
    }
    return null;
  }

  function resolveSheet(wb, primary, aliases) {
    var ws = findSheet(wb, primary);
    if (ws) return ws;
    for (var i = 0; i < aliases.length; i++) {
      ws = findSheet(wb, aliases[i]);
      if (ws) return ws;
    }
    return null;
  }

  function tableFromTagNote(note) {
    var m = /^A(\d+)/i.exec(cellText(note));
    if (m) {
      var n = Number(m[1]);
      return 'A' + (n < 10 ? '0' : '') + n;
    }
    if (cellText(note).indexOf('外卖') >= 0) return '外卖';
    return null;
  }

  function looksLikeOrderCode(v) {
    var s = cellText(v);
    if (!s || /^[\d.]+$/.test(s)) return '';
    if (/^cancel#/i.test(s) || /[a-z]/i.test(s)) return s;
    return '';
  }

  function matchTagEntry(entry, orders, used, note) {
    if (entry.code) {
      if (used[entry.code]) return null;
      for (var i = 0; i < orders.length; i++) {
        if (orders[i].code === entry.code) {
          used[entry.code] = true;
          return entry.code;
        }
      }
    }
    var best = null;
    var bestScore = 1e9;
    for (var j = 0; j < orders.length; j++) {
      var o = orders[j];
      if (used[o.code]) continue;
      if (o.year !== entry.y || o.month !== entry.m || o.day !== entry.d) continue;
      var diff = Math.abs((Number(o.total) || 0) - entry.amt);
      var hint = tableFromTagNote(note);
      if (hint === '外卖') {
        if (String(o.svc || '').indexOf('外') >= 0 || String(o.table || '').indexOf('外卖') >= 0) diff -= 20;
      } else if (hint && String(o.table || '') === hint) diff -= 30;
      if (diff < bestScore) {
        bestScore = diff;
        best = o;
      }
    }
    if (!best || bestScore > TAG_MATCH_MAX) return null;
    used[best.code] = true;
    return best.code;
  }

  function parseTagRows(rows, orders) {
    var used = {};
    var out = { JIM: [], Zhang: [] };
    rows.forEach(function (row, ri) {
      if (!row || ri === 0) return;
      if (cellText(row[0]).toLowerCase() === 'jim') {
        var p = excelDateParts(row[1]);
        var amt = cellNum(row[2]);
        if (!p || amt === null) return;
        var code = matchTagEntry({
          y: p.y, m: p.m, d: p.d, amt: amt,
          code: looksLikeOrderCode(row[4])
        }, orders, used, row[3]);
        if (code) out.JIM.push(code);
      }
      if (cellText(row[6]) === 'Zhang') {
        var pz = excelDateParts(row[7]);
        var amtz = cellNum(row[8]);
        if (!pz || amtz === null) return;
        var codeZ = matchTagEntry({
          y: pz.y, m: pz.m, d: pz.d, amt: amtz,
          code: looksLikeOrderCode(row[9])
        }, orders, used, '');
        if (codeZ) out.Zhang.push(codeZ);
      }
    });
    return { JIM: out.JIM, Zhang: out.Zhang };
  }

  // 有些表 !ref 被格式撑到百万行；仅在离谱时才扫全表收紧，否则直接用 !ref
  function sheetRows(ws) {
    var ref = ws['!ref'];
    if (ref) {
      var range = XLSX.utils.decode_range(ref);
      if (range.e.r < 100000 && range.e.c < 256) {
        return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: false });
      }
    }
    var maxR = 0;
    var maxC = 0;
    Object.keys(ws).forEach(function (addr) {
      if (addr.charAt(0) === '!') return;
      var c = XLSX.utils.decode_cell(addr);
      if (c.r > maxR) maxR = c.r;
      if (c.c > maxC) maxC = c.c;
    });
    ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } });
    return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: false });
  }

  function headerIndex(rows, mustHave) {
    for (var r = 0; r < Math.min(rows.length, 20); r++) {
      var row = rows[r] || [];
      var idx = {};
      row.forEach(function (c, i) {
        var h = cellText(c);
        if (h && !(h in idx)) idx[h] = i;
      });
      if (mustHave in idx) return { row: r, idx: idx };
    }
    return null;
  }

  function parseTaskRows(rows) {
    var head = headerIndex(rows, '年份');
    if (!head) throw new Error('Task 页找不到“年份”表头');
    var out = {};
    rows.slice(head.row + 1).forEach(function (r) {
      if (!r) return;
      var label = r[head.idx['年份']];
      if (/总计|合计/.test(cellText(label))) return;
      var p = excelDateParts(label);
      if (!p) return;
      var rec = {};
      TASK_FIELDS.forEach(function (f) {
        if (!(f in head.idx)) return;
        var n = cellNum(r[head.idx[f]]);
        if (n !== null) rec[f] = n;
      });
      fillTaskFormulas(rec);
      out[p.y + '-' + p.m] = rec;
    });
    return out;
  }

  // 脚本保存过的表里公式没有缓存结果，读出来是空的；按 Task 页原公式补算
  function fillTaskFormulas(rec) {
    var v = function (k) { return rec[k] || 0; };
    var r2 = function (n) { return Math.round(n * 100) / 100; };
    if (!('现金收入' in rec)) return;
    if (!('现金小费' in rec)) rec['现金小费'] = r2((v('现金收入') + v('75折金额') + v('作废金额')) * 0.18);
    if (!('应收现金' in rec)) {
      rec['应收现金'] = r2(v('现金收入') + v('75折金额') + v('取消金额') + v('作废金额') + v('现金小费'));
    }
    if (!('差额' in rec) && '实收金额' in rec) rec['差额'] = r2(v('应收现金') - v('实收金额'));
  }

  function parseDishLine(s, mod) {
    var text = s.trim();
    var m = /^(\d+(?:\.\d+)?)\s*[xX×]\s*(.+?)(?:\s+\$?(-?\d+(?:\.\d+)?))?$/.exec(text);
    if (!m) return { qty: '', name: text, price: null, mod: mod };
    return { qty: Number(m[1]), name: m[2].trim(), price: m[3] === undefined ? null : Number(m[3]), mod: mod };
  }

  function parseDishes(text) {
    var out = [];
    cellText(text).split(/\r?\n/).forEach(function (line) {
      line = line.trim();
      if (!line) return;
      var extra = /\s*[(（]([^()（）]*?)[:：]\s*([^()（）]*)[)）]\s*$/.exec(line);
      out.push(parseDishLine(extra ? line.slice(0, extra.index) : line, false));
      if (!extra) return;
      extra[2].split(/[,，;；]\s*/).forEach(function (part) {
        if (part.trim()) out.push(parseDishLine(part, true));
      });
    });
    return out;
  }

  function parseFRows(rows) {
    var head = headerIndex(rows, F_COLUMNS.time);
    if (!head) throw new Error('F 页找不到“下单时间”表头');
    var col = function (r, key) {
      var name = F_COLUMNS[key];
      return name in head.idx ? r[head.idx[name]] : null;
    };
    var out = [];
    rows.slice(head.row + 1).forEach(function (r) {
      if (!r) return;
      var p = excelDateParts(col(r, 'time'));
      if (!p) return;
      out.push({
        year: p.y,
        month: p.m,
        time: stampOf(p),
        close: stampOf(excelDateParts(col(r, 'close'))),
        ticket: cellText(col(r, 'ticket')),
        code: cellText(col(r, 'code')),
        table: cellText(col(r, 'table')),
        src: cellText(col(r, 'src')),
        svc: cellText(col(r, 'svc')),
        server: cellText(col(r, 'server')),
        status: cellText(col(r, 'status')),
        disc: cellNum(col(r, 'disc')) || 0,
        food: cellNum(col(r, 'food')) || 0,
        tax: cellNum(col(r, 'tax')) || 0,
        n: cellNum(col(r, 'n')) || 0,
        total: cellNum(col(r, 'total')) || 0,
        dishes: parseDishes(col(r, 'dishes'))
      });
    });
    return out;
  }

  function parseWorkbook(buf, fileName) {
    if (!window.XLSX) throw new Error('Excel 解析库没有加载');
    var wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
    var taskWs = resolveSheet(wb, 'Task', ['总结', 'task']);
    var fWs = resolveSheet(wb, 'F', ['全部订单', 'f']);
    if (!taskWs && !fWs) throw new Error('文件里没有 Task/总结 或 F/全部订单 页');
    var orders = fWs ? parseFRows(sheetRows(fWs)) : [];
    var tagWs = resolveSheet(wb, '1', ['标签1', '标签 1']);
    var tagSetsParsed = tagWs ? parseTagRows(sheetRows(tagWs), orders) : null;
    return {
      fileName: fileName,
      task: taskWs ? parseTaskRows(sheetRows(taskWs)) : {},
      orders: orders,
      tagSets: tagSetsParsed
    };
  }

  function paintImportStatus() {
    if (importInfo) {
      setImportBtnText(
        importInfo.fileName,
        importInfo.fileName + '\nTask：' + importInfo.months + ' 个月\nF：' + importInfo.orders + ' 单'
      );
      return;
    }
    if (dataState === 'failed') setImportBtnText('加载失败');
    else if (dataState === 'loading') setImportBtnText('读取中…');
    else setImportBtnText('导入 Excel');
  }

  function bindImportUi() {
    var btn = document.getElementById('dvImportBtn');
    var input = document.getElementById('dvImportInput');
    if (!btn || !input) return;
    btn.addEventListener('click', function () {
      input.value = '';
      input.click();
    });
    input.addEventListener('change', function () {
      var file = input.files && input.files[0];
      if (!file) return;
      btn.disabled = true;
      setImportBtnText('读取中…');
      file.arrayBuffer()
        .then(function (buf) {
          var parsed = parseWorkbook(buf, file.name);
          applyExcelData(parsed);
          if (copySession) selectMonthsFromOrders(liveOrders());
          renderSelectedBlocks();
        })
        .catch(function () {
          dataState = 'failed';
          importInfo = null;
        })
        .then(function () {
          btn.disabled = false;
          paintImportStatus();
        });
    });
  }

  function statusKind(status) {
    var s = String(status || '');
    if (s.indexOf('取消') >= 0) return 'cancel';
    if (s.indexOf('作废') >= 0) return 'void';
    return '';
  }

  function detailStatusPass(o) {
    return !!selectedFields.detail[statusKind(o.status) === 'cancel' ? '已取消' : '已作废'];
  }

  function visibleDetailColumns() {
    return DETAIL_COLUMNS.filter(function (col) {
      return !!selectedFields.detail[col.key];
    });
  }

  function eachVisibleDetailOrder(fn) {
    var list = liveOrders();
    if (!list) return;
    overviewYearsActive().forEach(function (year) {
      var months = selectedMonthList(year);
      list.forEach(function (o) {
        if (o.year !== year || months.indexOf(o.month) < 0 || !detailStatusPass(o)) return;
        if (!orderPassesTagFilter(o)) return;
        if (!detailValueAllowed('table', o.table) || !detailValueAllowed('server', o.server)) return;
        fn(o);
      });
    });
  }

  function makeStatLine(label, val) {
    var line = ce('div', 'dv-stat-line');
    line.appendChild(ce('span', 'dv-stat-k', label + ':'));
    line.appendChild(ce('span', 'dv-stat-v', String(val)));
    return line;
  }

  function makeStatCol(topLabel, topVal, botLabel, botVal) {
    var col = ce('div', 'dv-stat');
    col.appendChild(makeStatLine(topLabel, topVal));
    col.appendChild(makeStatLine(botLabel, botVal));
    return col;
  }

  function setDetailStatsVisible(on) {
    var root = document.getElementById('dvDetailStats');
    if (!root) return;
    root.hidden = !on;
    if (!on) root.innerHTML = '';
  }

  function paintDetailStats() {
    var root = document.getElementById('dvDetailStats');
    if (!root) return;
    var n = 0;
    var amt = 0;
    var cn = 0;
    var ca = 0;
    var vn = 0;
    var va = 0;
    eachVisibleDetailOrder(function (o) {
      var total = Number(o.total) || 0;
      n++;
      amt += total;
      var kind = statusKind(o.status);
      if (kind === 'cancel') { cn++; ca += total; }
      else if (kind === 'void') { vn++; va += total; }
    });
    root.hidden = false;
    root.innerHTML = '';
    root.appendChild(makeStatCol('总数', n, '总金额', amt.toFixed(2)));
    if (selectedFields.detail['已取消']) {
      root.appendChild(makeStatCol('取消数', cn, '总取消', ca.toFixed(2)));
    }
    if (selectedFields.detail['已作废']) {
      root.appendChild(makeStatCol('作废数', vn, '总作废', va.toFixed(2)));
    }
  }

  function detailEmptyRow(cols, text, cls) {
    var tr = ce('tr', cls || '');
    var td = ce('td', 'dv-detail-empty', text);
    td.colSpan = cols.length + 2;
    tr.appendChild(td);
    return tr;
  }

  function makeDetailFilterTh(col, labelText) {
    var th = ce('th', 'dv-dh-' + col.id);
    var wrap = ce('div', 'dv-th-filterwrap');
    wrap.appendChild(ce('span', 'dv-th-label', labelText));
    var fbtn = ce('button', 'dv-fhead-btn' + (detailValueFilters[col.id] !== null ? ' is-filtered' : ''), '▾');
    fbtn.type = 'button';
    fbtn.setAttribute('data-filter-col', col.id);
    fbtn.setAttribute('aria-label', '筛选' + col.label);
    fbtn.setAttribute('aria-expanded', 'false');
    wrap.appendChild(fbtn);
    th.appendChild(wrap);
    return th;
  }

  function renderDetailTables(host) {
    var list = liveOrders();
    var activeYears = overviewYearsActive();
    if (!activeYears.length || !list) {
      setDetailStatsVisible(false);
      return;
    }
    var mobile = isMobile();
    var cols = visibleDetailColumns();
    var canDrop = !!(copySession && (copySession.phase === 'create' || copySession.phase === 'edit'));
    paintDetailStats();

    activeYears.forEach(function (year) {
      var months = selectedMonthList(year);
      var rows = [];
      list.forEach(function (o, i) {
        if (o.year !== year || months.indexOf(o.month) < 0 || !detailStatusPass(o)) return;
        rows.push(i);
      });
      rows.sort(function (a, b) {
        return String(list[a].time).localeCompare(String(list[b].time));
      });

      var block = ce('div', 'dv-year-block');
      block.appendChild(ce('div', 'dv-year-caption', String(year)));
      var wrap = ce('div', 'dv-year-table-wrap');
      var table = ce('table', 'dv-table dv-detail-table');

      var colgroup = ce('colgroup');
      ['seq', 'date'].concat(cols.map(function (col) { return col.id; })).forEach(function (id) {
        colgroup.appendChild(ce('col', 'dv-dc-' + id));
      });
      table.appendChild(colgroup);

      var thead = ce('thead');
      var headRow = ce('tr');
      headRow.appendChild(ce('th', '', yearShortLabel(year)));
      headRow.appendChild(ce('th', 'dv-dh-date', '日期'));
      cols.forEach(function (col) {
        var labelText = mobile ? col.short : col.label;
        if (col.id === 'table' || col.id === 'server') {
          headRow.appendChild(makeDetailFilterTh(col, labelText));
        } else {
          headRow.appendChild(ce('th', 'dv-dh-' + col.id, labelText));
        }
      });
      thead.appendChild(headRow);
      table.appendChild(thead);

      var tbody = ce('tbody');
      if (!rows.length) tbody.appendChild(detailEmptyRow(cols, '无订单'));
      rows.forEach(function (i, idx) {
        var o = list[i];
        var tr = ce('tr');
        tr.setAttribute('data-order', String(i));
        tr.setAttribute('data-table', String(o.table || ''));
        tr.setAttribute('data-server', String(o.server || ''));
        var kind = statusKind(o.status);
        if (kind === 'cancel') tr.classList.add('dv-row-cancel');
        else if (kind === 'void') tr.classList.add('dv-row-void');
        tr.tabIndex = 0;
        tr.setAttribute('aria-label', '查看 ' + dayOf(o.time) + ' 订单菜品详情');
        var seqTd = ce('td', 'dv-detail-seq');
        if (canDrop) {
          var drop = ce('button', 'dv-copy-drop', '−');
          drop.type = 'button';
          drop.setAttribute('data-drop-order', String(i));
          drop.setAttribute('aria-label', '筛掉此订单');
          seqTd.appendChild(drop);
        } else {
          seqTd.textContent = String(idx + 1);
        }
        tr.appendChild(seqTd);
        tr.appendChild(ce('td', '', dayOf(o.time)));
        cols.forEach(function (col) {
          var td = ce('td', '', mobile && col.cellShort ? col.cellShort(o) : col.cell(o));
          if (col.id === 'server') td.title = col.cell(o);
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
      if (rows.length) {
        var noneTr = detailEmptyRow(cols, '无匹配订单', 'dv-detail-nomatch');
        noneTr.hidden = true;
        tbody.appendChild(noneTr);
      }
      table.appendChild(tbody);
      applyDetailValueFilters(table);
      wrap.appendChild(table);
      block.appendChild(wrap);
      host.appendChild(block);
    });
  }

  function detailFilterValues(colId) {
    var seen = {};
    var out = [];
    (liveOrders() || []).forEach(function (o) {
      var v = String(o[colId] || '');
      if (seen[v]) return;
      seen[v] = true;
      out.push(v);
    });
    out.sort(function (a, b) {
      return a.localeCompare(b, 'zh-Hans-CN', { numeric: true });
    });
    return out;
  }

  function detailValueAllowed(colId, value) {
    var sel = detailValueFilters[colId];
    if (sel === null) return true;
    return sel.indexOf(String(value || '')) >= 0;
  }

  function applyDetailValueFilters(table) {
    if (!table || !table.tBodies || !table.tBodies[0]) return;
    var shown = 0;
    Array.prototype.forEach.call(table.tBodies[0].rows, function (tr) {
      if (!tr.hasAttribute('data-order')) return;
      var ok = detailValueAllowed('table', tr.getAttribute('data-table')) &&
        detailValueAllowed('server', tr.getAttribute('data-server'));
      tr.hidden = !ok;
      if (ok) shown++;
    });
    var noneTr = table.querySelector('tr.dv-detail-nomatch');
    if (noneTr) noneTr.hidden = shown > 0;
  }

  function refreshDetailValueFilters() {
    var host = document.getElementById('dataViewContent');
    if (!host) return;
    Array.prototype.forEach.call(host.querySelectorAll('table.dv-detail-table'), applyDetailValueFilters);
    Array.prototype.forEach.call(host.querySelectorAll('.dv-fhead-btn'), function (btn) {
      var colId = btn.getAttribute('data-filter-col');
      btn.classList.toggle('is-filtered', detailValueFilters[colId] !== null);
    });
    paintDetailStats();
  }

  function detailFilterPop() {
    var pop = document.getElementById('dvDetailFilterPop');
    if (pop) return pop;
    var panel = document.querySelector('#dataViewLayer .data-view-panel');
    if (!panel) return null;
    pop = document.createElement('div');
    pop.id = 'dvDetailFilterPop';
    pop.className = 'dv-filter-pop';
    pop.hidden = true;
    panel.appendChild(pop);
    return pop;
  }

  function closeDetailFilterPop() {
    var pop = document.getElementById('dvDetailFilterPop');
    if (!pop || pop.hidden) return;
    pop.hidden = true;
    Array.prototype.forEach.call(document.querySelectorAll('.dv-fhead-btn[aria-expanded="true"]'), function (btn) {
      btn.setAttribute('aria-expanded', 'false');
    });
  }

  function positionDetailFilterPop(pop, btn) {
    var panel = pop.parentElement;
    if (!panel) return;
    var pRect = panel.getBoundingClientRect();
    var bRect = btn.getBoundingClientRect();
    var left = bRect.left - pRect.left - panel.clientLeft;
    var maxLeft = panel.clientWidth - pop.offsetWidth - 8;
    pop.style.left = Math.max(8, Math.min(maxLeft, left)) + 'px';
    pop.style.top = Math.max(8, bRect.bottom - pRect.top - panel.clientTop + 6) + 'px';
  }

  function renderDetailFilterPop(colId) {
    var pop = detailFilterPop();
    if (!pop) return;
    var values = detailFilterValues(colId);
    var sel = detailValueFilters[colId];
    var allOn = sel === null;

    pop.innerHTML = '';
    pop.setAttribute('data-col', colId);

    var head = ce('div', 'dv-filter-pop-head');
    head.appendChild(ce('strong', '', colId === 'table' ? '桌号' : '服务员'));
    var allBtn = ce('button', 'dv-filter-pop-all', allOn ? '全部取消' : '全选');
    allBtn.type = 'button';
    allBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      detailValueFilters[colId] = allOn ? [] : null;
      renderDetailFilterPop(colId);
      refreshDetailValueFilters();
    });
    head.appendChild(allBtn);
    pop.appendChild(head);

    var list = ce('div', 'dv-filter-pop-list');
    if (!values.length) list.appendChild(ce('div', 'dv-filter-pop-empty', '暂无数据'));
    values.forEach(function (v) {
      var checked = allOn || (sel && sel.indexOf(v) >= 0);
      var item = ce('button', 'dv-filter-pop-item' + (checked ? ' active' : ''));
      item.type = 'button';
      item.appendChild(ce('span', 'dv-filter-pop-box'));
      item.appendChild(ce('span', 'dv-filter-pop-text', v === '' ? '(空)' : v));
      item.addEventListener('click', function (e) {
        e.stopPropagation();
        var cur = detailValueFilters[colId];
        if (cur === null) cur = values.slice();
        var idx = cur.indexOf(v);
        if (idx >= 0) cur.splice(idx, 1);
        else cur.push(v);
        detailValueFilters[colId] = cur.length === values.length ? null : cur;
        renderDetailFilterPop(colId);
        refreshDetailValueFilters();
      });
      list.appendChild(item);
    });
    pop.appendChild(list);
    pop.hidden = false;
  }

  function openDetailFilterPop(btn) {
    var colId = btn.getAttribute('data-filter-col');
    var pop = detailFilterPop();
    if (!pop) return;
    renderDetailFilterPop(colId);
    positionDetailFilterPop(pop, btn);
    btn.setAttribute('aria-expanded', 'true');
  }

  var detailFilterUiBound = false;
  function bindDetailFilterUi() {
    if (detailFilterUiBound) return;
    detailFilterUiBound = true;
    var host = document.getElementById('dataViewContent');
    if (host) {
      host.addEventListener('click', function (e) {
        var btn = e.target.closest('.dv-fhead-btn');
        if (!btn) return;
        e.stopPropagation();
        var pop = document.getElementById('dvDetailFilterPop');
        if (pop && !pop.hidden && pop.getAttribute('data-col') === btn.getAttribute('data-filter-col')) {
          closeDetailFilterPop();
        } else {
          closeDetailFilterPop();
          openDetailFilterPop(btn);
        }
      });
      host.addEventListener('scroll', closeDetailFilterPop, true);
    }
    document.addEventListener('click', function (e) {
      var pop = document.getElementById('dvDetailFilterPop');
      if (!pop || pop.hidden) return;
      if (pop.contains(e.target)) return;
      if (e.target.closest && e.target.closest('.dv-fhead-btn')) return;
      closeDetailFilterPop();
    });
    window.addEventListener('resize', closeDetailFilterPop);
  }

  function orderField(cls, label, value) {
    var cell = ce('div', cls);
    cell.appendChild(ce('span', 'dv-order-info-k', label));
    cell.appendChild(ce('span', 'dv-order-info-v',
      value === null || value === undefined || value === '' ? '—' : String(value)));
    return cell;
  }

  function orderStatusTone(status) {
    var kind = statusKind(status);
    if (kind === 'void') return ' dv-order-status--void';
    if (kind === 'cancel') return ' dv-order-status--cancel';
    return '';
  }

  function orderSumRow(label, value, cls) {
    var row = ce('div', 'dv-order-sum-row' + (cls ? ' ' + cls : ''));
    row.appendChild(ce('span', '', label));
    row.appendChild(ce('span', '', value));
    return row;
  }

  function openOrder(o) {
    var body = document.getElementById('dvOrderBody');
    if (!document.getElementById('dvOrderOverlay') || !body || !o) return;
    closeFilter();
    closeRange();
    body.innerHTML = '';

    var head = ce('div', 'dv-order-head');
    var headline = ce('div', 'dv-order-headline');
    headline.appendChild(ce('span', 'dv-order-no-k', '订单号'));
    headline.appendChild(ce('span', 'dv-order-no-v', o.code || '-'));
    if (o.status) {
      headline.appendChild(ce('span', 'dv-order-status' + orderStatusTone(o.status), o.status));
    }
    head.appendChild(headline);

    var shortLabel = isMobile();
    var times = ce('div', 'dv-order-times');
    times.appendChild(orderField('dv-order-field', shortLabel ? '下单:' : '下单时间:', o.time));
    times.appendChild(orderField('dv-order-field', shortLabel ? '关单:' : '关单时间:', o.close));
    head.appendChild(times);

    var metas = ce('div', 'dv-order-metas');
    [
      ['订单来源', o.src], ['服务类型', o.svc],
      ['小票号', o.ticket], ['服务员', o.server]
    ].forEach(function (pair) {
      metas.appendChild(orderField('dv-order-info-cell', pair[0], pair[1]));
    });
    head.appendChild(metas);
    body.appendChild(head);

    var main = ce('div', 'dv-order-main');
    var dishHead = ce('div', 'dv-order-section', '菜品明细');
    var qty = ce('span', 'dv-order-qty', '数量: ');
    qty.appendChild(ce('b', '', String(o.n || 0)));
    dishHead.appendChild(qty);
    main.appendChild(dishHead);

    var dishes = ce('div', 'dv-order-dishes');
    var list = Array.isArray(o.dishes) ? o.dishes : [];
    if (!list.length) {
      dishes.appendChild(ce('div', 'dv-order-dish dv-order-dish--empty', '无菜品'));
    }
    list.forEach(function (d) {
      var line = ce('div', 'dv-order-dish' + (d.mod ? ' dv-order-dish--mod' : ''));
      line.appendChild(ce('span', 'dv-order-dish-name',
        (d.mod ? '↳ ' : '') + (d.qty === '' ? '' : d.qty + ' × ') + d.name));
      line.appendChild(ce('span', 'dv-order-dish-price',
        d.price === null || d.price === undefined ? '' : money(d.price)));
      dishes.appendChild(line);
    });
    main.appendChild(dishes);
    body.appendChild(main);

    var sum = ce('div', 'dv-order-sum');
    var disc = Number(o.disc) || 0;
    [
      ['菜品', money(o.food)],
      ['折扣', disc > 0 ? '-' + money(disc) : money(0)],
      ['税', money(o.tax)],
      ['总金额', money(o.total), 'dv-order-sum-total']
    ].forEach(function (row) {
      sum.appendChild(orderSumRow(row[0], row[1], row[2]));
    });
    body.appendChild(sum);
    setLayer('dvOrderOverlay', true);
  }

  function dropCopyOrder(index) {
    if (!copySession || (copySession.phase !== 'create' && copySession.phase !== 'edit')) return;
    if (index < 0 || index >= copySession.orders.length) return;
    copySession.orders.splice(index, 1);
    renderSelectedBlocks();
  }

  function orderFromRow(tr) {
    var list = liveOrders();
    if (!tr || !list) return null;
    return list[Number(tr.getAttribute('data-order'))] || null;
  }

  function bindOrderUi() {
    var host = document.getElementById('dataViewContent');
    var closeBtn = document.getElementById('dvOrderClose');
    if (host) {
      host.addEventListener('click', function (e) {
        var drop = e.target.closest('.dv-copy-drop');
        if (drop) {
          e.preventDefault();
          e.stopPropagation();
          dropCopyOrder(Number(drop.getAttribute('data-drop-order')));
          return;
        }
        var o = orderFromRow(e.target.closest('tr[data-order]'));
        if (o) openOrder(o);
      });
      host.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        if (e.target.closest && e.target.closest('.dv-copy-drop')) return;
        var o = orderFromRow(e.target.closest('tr[data-order]'));
        if (!o) return;
        e.preventDefault();
        openOrder(o);
      });
    }
    bindBackdropClose('dvOrderOverlay', closeOrder);
    if (closeBtn) closeBtn.addEventListener('click', closeOrder);
  }

  function renderSelectedBlocks() {
    closeDetailFilterPop();
    var host = document.getElementById('dataViewContent');
    if (!host) return;
    host.innerHTML = '';
    if (dataState !== 'ready' && overviewYearsActive().length) {
      setDetailStatsVisible(false);
      ensureData();
      paintImportStatus();
      return;
    }
    if (copySession || viewMode !== 'overview') {
      renderDetailTables(host);
      return;
    }
    setDetailStatsVisible(false);
    var cols = visibleOverviewColumns();
    var activeYears = overviewYearsActive();
    if (!activeYears.length) return;

    var yearSums = activeYears.map(function (year) {
      return sumTaskRecords(selectedMonthList(year).map(function (month) { return taskRecord(year, month); }));
    });
    appendOverviewBlock(host, cols, '总计' + overviewCaptionSuffix(), activeYears.map(yearShortLabel), yearSums);
    activeYears.forEach(function (year) {
      var months = selectedMonthList(year);
      appendOverviewBlock(host, cols, String(year) + overviewCaptionSuffix(),
        months.map(function (month) { return MONTH_ZH[month - 1]; }),
        months.map(function (month) { return taskRecord(year, month); }));
    });
  }

  function appendOverviewBlock(host, cols, captionText, labels, records) {
    var block = ce('div', 'dv-year-block');
    block.appendChild(ce('div', 'dv-year-caption', captionText));
    var wrap = ce('div', 'dv-year-table-wrap');
    var table = ce('table', 'dv-table dv-overview-table');
    appendOverviewThead(table, cols);
    var tbody = ce('tbody');
    labels.forEach(function (label, i) {
      appendOverviewDataRow(tbody, cols, label, false, records[i]);
    });
    appendOverviewDataRow(tbody, cols, '总', true, sumTaskRecords(records));
    table.appendChild(tbody);
    wrap.appendChild(table);
    block.appendChild(wrap);
    host.appendChild(block);
  }

  function onFieldsChanged() {
    saveState();
    renderFieldButtons();
    renderSelectedBlocks();
  }

  function makeFieldBtn(mode, name) {
    var btn = ce('button', 'dv-field-btn' + (selectedFields[mode][name] ? ' active' : ''), name);
    btn.type = 'button';
    btn.setAttribute('data-field', name);
    btn.addEventListener('click', function () {
      selectedFields[mode][name] = !selectedFields[mode][name];
      onFieldsChanged();
    });
    return btn;
  }

  function renderFieldButtons() {
    var root = document.getElementById('dvOptionFields');
    if (!root) return;
    var mode = viewMode;
    root.innerHTML = '';

    var allBtn = ce('button', 'dv-all-btn' + (isAllFieldsOn(mode) ? ' active' : ''), '全部');
    allBtn.type = 'button';
    allBtn.addEventListener('click', function () {
      setAllFields(mode, !isAllFieldsOn(mode));
      onFieldsChanged();
    });

    if (mode === 'overview') {
      // 五行：全部 / 金额三项 / 金额四项 / 单数四项 / 自定义
      var rows = [
        [allBtn],
        ['应收现金', '实收金额', '差额'],
        ['现金收入', '75折金额', '作废金额', '取消金额'],
        ['现金小费', '75折单数', '作废订单数', '取消单数']
      ];
      rows.forEach(function (items) {
        var row = ce('div', 'dv-filter-row');
        items.forEach(function (item) {
          row.appendChild(typeof item === 'string' ? makeFieldBtn(mode, item) : item);
        });
        root.appendChild(row);
      });
    } else {
      var topRow = ce('div', 'dv-filter-top-row');
      topRow.appendChild(allBtn);
      root.appendChild(topRow);
      topRow.appendChild(makeFieldBtn(mode, '已取消'));
      topRow.appendChild(makeFieldBtn(mode, '已作废'));
      var mainGrid = ce('div', 'dv-filter-detail-primary');
      ['下单时间', '关单时间', '总金额', '桌号', '服务员', '数量'].forEach(function (name) {
        mainGrid.appendChild(makeFieldBtn(mode, name));
      });
      root.appendChild(mainGrid);
    }
    root.appendChild(buildCopyRow());
    paintFilterCount();
  }

  function isReservedTagCopyName(name) {
    var n = String(name || '').toLowerCase();
    return n === 'jim' || n === 'zhang';
  }

  function onTagFiltersChanged() {
    saveState();
    renderFieldButtons();
    renderSelectedBlocks();
    paintFilterCount();
  }

  function buildCopyRow() {
    var row = ce('div', 'dv-copy-row');
    if (copySession) return row;
    TAG_KEYS.forEach(function (key) {
      var btn = ce('button', 'dv-copy-chip' + (tagFilters[key] ? ' active' : ''), key);
      btn.type = 'button';
      btn.setAttribute('data-tag-filter', key);
      btn.title = (tagSets[key] || []).length ? key + '：' + tagSets[key].length + ' 单' : key;
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        tagFilters[key] = !tagFilters[key];
        onTagFiltersChanged();
      });
      row.appendChild(btn);
    });
    var neu = ce('button', 'dv-copy-new', '自定义');
    neu.type = 'button';
    neu.addEventListener('click', function (e) {
      e.stopPropagation();
      openCopyNameDialog();
    });
    row.appendChild(neu);
    copies.forEach(function (c) {
      if (isReservedTagCopyName(c.name)) return;
      var chip = ce('button', 'dv-copy-chip', c.name);
      chip.type = 'button';
      chip.title = c.name;
      chip.addEventListener('click', function (e) {
        e.stopPropagation();
        openSavedCopy(c.id);
      });
      row.appendChild(chip);
    });
    return row;
  }

  function makeActionBtn(label, action, extraClass) {
    var btn = ce('button', 'dv-mode-btn' + (extraClass ? ' ' + extraClass : ''));
    btn.type = 'button';
    btn.setAttribute('data-action', action);
    btn.appendChild(ce('strong', '', label));
    return btn;
  }

  function appendFilterRange(root) {
    var filterBtn = makeActionBtn('内容筛选', 'filter');
    filterBtn.id = 'dvFilterBtn';
    var count = document.createElement('span');
    count.className = 'dv-filter-count';
    count.id = 'dvFilterCount';
    count.setAttribute('aria-label', '已选数量');
    count.textContent = '0';
    filterBtn.appendChild(count);
    root.appendChild(filterBtn);
    var br = document.createElement('span');
    br.className = 'dv-row-break';
    root.appendChild(br);
    var rangeBtn = makeActionBtn('选择时间范围', 'range');
    rangeBtn.id = 'dvRangeBtn';
    root.appendChild(rangeBtn);
    var summary = document.createElement('div');
    summary.className = 'dv-range-summary';
    summary.id = 'dvRangeSummary';
    summary.setAttribute('aria-label', '已选时间');
    root.appendChild(summary);
    paintFilterCount();
    paintRangeSummary();
  }

  function paintActionBar() {
    var root = document.getElementById('dvOptionModes');
    if (!root) return;
    root.innerHTML = '';

    if (!copySession) {
      var overviewBtn = makeActionBtn('数据总结', 'mode');
      overviewBtn.setAttribute('data-mode', 'overview');
      if (viewMode === 'overview') overviewBtn.classList.add('active');
      var detailBtn = makeActionBtn('详细报表', 'mode');
      detailBtn.setAttribute('data-mode', 'detail');
      if (viewMode === 'detail') detailBtn.classList.add('active');
      root.appendChild(overviewBtn);
      root.appendChild(detailBtn);
      appendFilterRange(root);
      return;
    }

    if (copySession.phase === 'view') {
      root.appendChild(makeActionBtn('更新', 'copy-update'));
      root.appendChild(makeActionBtn('删除', 'copy-delete'));
      root.appendChild(makeActionBtn('返回', 'copy-back'));
      return;
    }

    root.appendChild(makeActionBtn('取消', 'copy-cancel'));
    root.appendChild(makeActionBtn('保存', 'copy-save'));
    appendFilterRange(root);
  }

  function setViewMode(mode) {
    if (copySession) return;
    if (mode !== 'overview' && mode !== 'detail') return;
    if (viewMode === mode) return;
    viewMode = mode;
    saveState();
    paintActionBar();
    renderFieldButtons();
    renderSelectedBlocks();
  }

  function collectVisibleCopyOrders() {
    var out = [];
    eachVisibleDetailOrder(function (o) { out.push(o); });
    return cloneOrders(out);
  }

  function openCopyNameDialog() {
    if (dataState !== 'ready' || !ordersData || !ordersData.length) {
      setImportMsg('请先导入或等待数据就绪');
      return;
    }
    closeFilter();
    closeRange();
    var input = document.getElementById('dvCopyNameInput');
    if (!document.getElementById('dvCopyNameLayer') || !input) return;
    input.value = '';
    setLayer('dvCopyNameLayer', true);
    setTimeout(function () { input.focus(); }, 0);
  }

  function closeCopyNameDialog() { setLayer('dvCopyNameLayer', false); }

  function resetDetailFilters() {
    DETAIL_FIELDS.forEach(function (n) { selectedFields.detail[n] = true; });
    detailValueFilters.table = null;
    detailValueFilters.server = null;
  }

  function paintCopyWorkspace() {
    paintActionBar();
    buildControls();
    paint();
  }

  function applyCopySession(session) {
    copySession = session;
    viewMode = 'detail';
    resetDetailFilters();
    selectMonthsFromOrders(session.orders);
    setPanelTitle(session.name);
    setImportVisible(false);
    paintCopyWorkspace();
  }

  function startNewCopy(name) {
    stashMainState();
    applyCopySession({
      id: null,
      name: name,
      orders: cloneOrders(ordersData),
      phase: 'create'
    });
  }

  function openSavedCopy(id, retry) {
    var saved = findCopy(id);
    if (!saved) return;
    // 副本只存订单编号，需要 data.json 就绪才能还原
    if ((!ordersData || !ordersData.length) && (retry || 0) < 10) {
      ensureData();
      setTimeout(function () { openSavedCopy(id, (retry || 0) + 1); }, 400);
      return;
    }
    closeFilter();
    closeRange();
    closeOrder();
    stashMainState();
    applyCopySession({
      id: saved.id,
      name: saved.name,
      orders: ordersByCodes(saved.codes),
      phase: 'view'
    });
  }

  function exitCopyToMain() {
    copySession = null;
    restoreMainState();
    setPanelTitle('数据查看');
    setImportVisible(true);
    paintActionBar();
    buildControls();
    renderFieldButtons();
    paint();
  }

  function cancelCopySession() {
    if (!copySession) return;
    if (copySession.phase === 'edit' && copySession.id) {
      var saved = findCopy(copySession.id);
      if (saved) {
        copySession.orders = ordersByCodes(saved.codes);
        copySession.phase = 'view';
        selectMonthsFromOrders(copySession.orders);
        detailValueFilters.table = null;
        detailValueFilters.server = null;
        paintCopyWorkspace();
        return;
      }
    }
    exitCopyToMain();
  }

  function saveCopySession() {
    if (!copySession) return;
    var kept = collectVisibleCopyOrders();
    copySession.orders = kept;
    if (copySession.phase === 'create' || !copySession.id) {
      var item = {
        id: 'c' + Date.now(),
        name: copySession.name,
        codes: kept.map(function (o) { return o.code; })
      };
      copies.push(item);
      copySession.id = item.id;
    } else {
      var cur = findCopy(copySession.id);
      if (cur) {
        cur.codes = kept.map(function (o) { return o.code; });
        cur.name = copySession.name;
      }
    }
    saveCopies();
    copySession.phase = 'view';
    selectMonthsFromOrders(copySession.orders);
    detailValueFilters.table = null;
    detailValueFilters.server = null;
    paintCopyWorkspace();
  }

  function enterCopyEdit() {
    if (!copySession || copySession.phase !== 'view') return;
    copySession.phase = 'edit';
    paintActionBar();
    renderFieldButtons();
  }

  function openCopyDeleteDialog() {
    if (!copySession || !copySession.id) return;
    var text = document.getElementById('dvCopyDeleteText');
    if (text) text.textContent = '是否删除「' + copySession.name + '」？';
    setLayer('dvCopyDeleteLayer', true);
  }

  function closeCopyDeleteDialog() { setLayer('dvCopyDeleteLayer', false); }

  function confirmDeleteCopy() {
    if (!copySession || !copySession.id) return;
    copies = copies.filter(function (c) { return c.id !== copySession.id; });
    saveCopies();
    closeCopyDeleteDialog();
    exitCopyToMain();
  }

  function bindCopyUi() {
    var root = document.getElementById('dvOptionModes');
    if (root) {
      root.addEventListener('click', function (e) {
        var btn = e.target.closest('button[data-action]');
        if (!btn || !root.contains(btn)) return;
        var action = btn.getAttribute('data-action');
        if (action === 'mode') setViewMode(btn.getAttribute('data-mode'));
        else if (action === 'filter') {
          e.stopPropagation();
          if (isFilterOpen()) closeFilter();
          else openFilter();
        } else if (action === 'range') {
          e.stopPropagation();
          if (isRangeOpen()) closeRange();
          else openRange();
        } else if (action === 'copy-cancel') cancelCopySession();
        else if (action === 'copy-save') saveCopySession();
        else if (action === 'copy-update') enterCopyEdit();
        else if (action === 'copy-delete') openCopyDeleteDialog();
        else if (action === 'copy-back') exitCopyToMain();
      });
    }

    var nameOk = document.getElementById('dvCopyNameOk');
    var nameCancel = document.getElementById('dvCopyNameCancel');
    var nameInput = document.getElementById('dvCopyNameInput');
    if (nameOk) {
      nameOk.addEventListener('click', function () {
        var name = nameInput ? String(nameInput.value) : '';
        if (!name.length) return;
        closeCopyNameDialog();
        startNewCopy(name);
      });
    }
    if (nameCancel) nameCancel.addEventListener('click', closeCopyNameDialog);
    bindBackdropClose('dvCopyNameLayer', closeCopyNameDialog);
    if (nameInput) {
      nameInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (nameOk) nameOk.click();
        }
      });
    }

    var delOk = document.getElementById('dvCopyDeleteOk');
    var delCancel = document.getElementById('dvCopyDeleteCancel');
    if (delOk) delOk.addEventListener('click', confirmDeleteCopy);
    if (delCancel) delCancel.addEventListener('click', closeCopyDeleteDialog);
    bindBackdropClose('dvCopyDeleteLayer', closeCopyDeleteDialog);
  }

  function buildOptionControls() {
    paintActionBar();
    renderFieldButtons();
  }

  function buildControls() {
    var root = document.getElementById('dvYearControls');
    if (!root) return;
    root.innerHTML = '';
    YEARS.forEach(function (year) {
      var row = ce('div', 'dv-year-row');
      row.setAttribute('data-year', String(year));
      var yearBtn = ce('button', 'dv-year-btn', String(year));
      yearBtn.type = 'button';
      yearBtn.addEventListener('click', function () {
        setAllMonths(year, !isAllOn(year));
        onMonthsChanged();
      });
      var wrap = ce('div', 'dv-month-wrap');
      for (var month = 1; month <= 12; month++) {
        var btn = ce('button', 'dv-month-btn', String(month));
        btn.type = 'button';
        btn.setAttribute('data-month', String(month));
        if (monthsOf(year).indexOf(month) < 0) {
          btn.disabled = true;
        } else {
          btn.addEventListener('click', function (m) {
            return function () {
              setMonth(year, m, !isMonthOn(year, m));
              onMonthsChanged();
            };
          }(month));
        }
        wrap.appendChild(btn);
      }
      row.appendChild(yearBtn);
      row.appendChild(wrap);
      root.appendChild(row);
    });
  }

  function bindBackdropClose(id, closeFn) {
    var overlay = document.getElementById(id);
    if (!overlay) return;
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeFn();
    });
  }

  function bindLayerUi() {
    bindBackdropClose('dvFilterOverlay', closeFilter);
    bindBackdropClose('dvRangeOverlay', closeRange);
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (isLayerOpen('dvCopyNameLayer')) closeCopyNameDialog();
      else if (isLayerOpen('dvCopyDeleteLayer')) closeCopyDeleteDialog();
      else if (isOrderOpen()) closeOrder();
      else if (isFilterOpen()) closeFilter();
      else if (isRangeOpen()) closeRange();
      else return;
      e.stopPropagation();
    }, true);
  }

  function openDataView() {
    if (typeof openOverlay === 'function') openOverlay(LAYER_ID);
    if (copySession) exitCopyToMain();
    closeRange();
    closeOrder();
    closeFilter();
    closeCopyNameDialog();
    closeCopyDeleteDialog();
    paintActionBar();
    paint();
  }

  Promise.all([loadCopies(), loadState()]).finally(function () {
    ensureData();
    buildOptionControls();
    buildControls();
    bindLayerUi();
    bindCopyUi();
    bindOrderUi();
    bindDetailFilterUi();
    bindImportUi();
    MOBILE_MQ.addEventListener('change', renderSelectedBlocks);

    var openBtn = document.getElementById('openDataViewBtn');
    if (openBtn) {
      openBtn.addEventListener('click', openDataView);
    }

    window.openDataView = openDataView;
  });
})();
