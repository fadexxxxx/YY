(function () {
  var LAYER_ID = 'dataViewLayer';
  var STORE_KEY = 'dv-view-state';
  var COPIES_KEY = 'dv-copies';
  var YEARS = [2023, 2024, 2025];
  var MONTHS_FOR = {
    2023: [5, 6, 7, 8, 9, 10, 11, 12],
    2024: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    2025: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
  };

  var OVERVIEW_FIELDS = ['现金收入', '现金小费', '75折单数', '75折金额', '作废订单数', '作废金额', '取消单数', '取消金额', '应收现金', '实收金额', '差额'];
  var OVERVIEW_COLUMNS_MOBILE = [
    { type: 'year' },
    { type: 'single', key: '现金收入', label: '现金', head: 'dv-h-cash' },
    { type: 'single', key: '现金小费', label: '小费', head: 'dv-h-tip' },
    { type: 'pair', label: '75折', qtyKey: '75折单数', amtKey: '75折金额', head: 'dv-h-fold' },
    { type: 'pair', label: '作废', qtyKey: '作废订单数', amtKey: '作废金额', head: 'dv-h-void' },
    { type: 'pair', label: '取消', qtyKey: '取消单数', amtKey: '取消金额', head: 'dv-h-cancel' },
    { type: 'single', key: '应收现金', label: '应收', head: 'dv-h-due', ink: 'dv-ink-green' },
    { type: 'single', key: '实收金额', label: '实收', head: 'dv-h-got', ink: 'dv-ink-purple' },
    { type: 'single', key: '差额', label: '差额', head: 'dv-h-diff', ink: 'dv-ink-red' }
  ];
  var OVERVIEW_COLUMNS_DESKTOP = [
    { type: 'year' },
    { type: 'single', key: '现金收入', label: '现金', head: 'dv-h-cash' },
    { type: 'single', key: '现金小费', label: '小费', head: 'dv-h-tip' },
    { type: 'single', key: '75折单数', label: '75单', head: 'dv-h-fold-n' },
    { type: 'single', key: '75折金额', label: '75折', head: 'dv-h-fold' },
    { type: 'single', key: '作废订单数', label: '作废数', head: 'dv-h-void-n' },
    { type: 'single', key: '作废金额', label: '作废', head: 'dv-h-void' },
    { type: 'single', key: '取消单数', label: '取消数', head: 'dv-h-cancel-n' },
    { type: 'single', key: '取消金额', label: '取消', head: 'dv-h-cancel' },
    { type: 'single', key: '应收现金', label: '应收', head: 'dv-h-due', ink: 'dv-ink-green' },
    { type: 'single', key: '实收金额', label: '实收', head: 'dv-h-got', ink: 'dv-ink-purple' },
    { type: 'single', key: '差额', label: '差额', head: 'dv-h-diff', ink: 'dv-ink-red' }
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
  var REPORT_URL = encodeURI(REPORT_NAME);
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
    2025: {}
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
  /* 自定义副本：null = 原始面板；phase: create | view | edit */
  var copies = [];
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

  function loadCopies() {
    try {
      var raw = JSON.parse(localStorage.getItem(COPIES_KEY));
      copies = Array.isArray(raw) ? raw : [];
    } catch (e) {
      copies = [];
    }
  }

  function saveCopies() {
    try {
      localStorage.setItem(COPIES_KEY, JSON.stringify(copies));
    } catch (e) {
      var el = document.getElementById('dvImportStatus');
      if (el) {
        el.textContent = '副本保存失败（本地空间不足）';
        el.title = el.textContent;
        el.classList.add('is-msg', 'is-error');
      }
    }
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

  function panelTitleEl() {
    return document.querySelector('#dataViewLayer .panel-title');
  }

  function setPanelTitle(text) {
    var el = panelTitleEl();
    if (el) el.textContent = text;
  }

  function setImportVisible(on) {
    var box = document.querySelector('#dataViewLayer .dv-import');
    if (box) box.hidden = !on;
  }

  if (typeof overlayIds !== 'undefined' && Array.isArray(overlayIds) && overlayIds.indexOf(LAYER_ID) < 0) {
    overlayIds.push(LAYER_ID);
  }

  function saveState() {
    if (copySession) return;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ months: selectedMonths, fields: selectedFields, mode: viewMode }));
    } catch (e) {}
  }

  function loadState() {
    var s;
    try {
      s = JSON.parse(localStorage.getItem(STORE_KEY));
    } catch (e) {
      return;
    }
    if (!s) return;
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
    if (s.mode === 'overview' || s.mode === 'detail') viewMode = s.mode;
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

  function isAllOn(year) {
    var months = monthsOf(year);
    for (var i = 0; i < months.length; i++) {
      if (!isMonthOn(year, months[i])) return false;
    }
    return months.length > 0;
  }

  function hasAnyMonth(year) {
    var months = monthsOf(year);
    for (var i = 0; i < months.length; i++) {
      if (isMonthOn(year, months[i])) return true;
    }
    return false;
  }

  function selectedMonthList(year) {
    return monthsOf(year).filter(function (month) { return isMonthOn(year, month); });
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

  function isAllFieldsOn(mode) {
    var fields = fieldsOf(mode);
    for (var i = 0; i < fields.length; i++) {
      if (!selectedFields[mode][fields[i]]) return false;
    }
    return fields.length > 0;
  }

  function setAllFields(mode, on) {
    fieldsOf(mode).forEach(function (name) {
      selectedFields[mode][name] = !!on;
    });
  }

  function selectedFieldCount(mode) {
    var fields = fieldsOf(mode);
    var n = 0;
    for (var i = 0; i < fields.length; i++) {
      if (selectedFields[mode][fields[i]]) n++;
    }
    return n;
  }

  function paintFilterCount() {
    var el = document.getElementById('dvFilterCount');
    if (el) el.textContent = String(selectedFieldCount(viewMode));
  }

  function filterOverlay() {
    return document.getElementById('dvFilterOverlay');
  }

  function isFilterOpen() {
    var el = filterOverlay();
    return !!(el && el.classList.contains('active'));
  }

  function openFilter() {
    closeRange();
    closeOrder();
    var el = filterOverlay();
    var btn = document.getElementById('dvFilterBtn');
    if (!el) return;
    el.classList.add('active');
    el.setAttribute('aria-hidden', 'false');
    if (btn) btn.classList.add('active');
  }

  function closeFilter() {
    var el = filterOverlay();
    var btn = document.getElementById('dvFilterBtn');
    if (!el) return;
    el.classList.remove('active');
    el.setAttribute('aria-hidden', 'true');
    if (btn) btn.classList.remove('active');
  }

  function rangeOverlay() {
    return document.getElementById('dvRangeOverlay');
  }

  function isRangeOpen() {
    var el = rangeOverlay();
    return !!(el && el.classList.contains('active'));
  }

  function openRange() {
    closeFilter();
    closeOrder();
    var el = rangeOverlay();
    var btn = document.getElementById('dvRangeBtn');
    if (!el) return;
    el.classList.add('active');
    el.setAttribute('aria-hidden', 'false');
    if (btn) btn.classList.add('active');
  }

  function closeRange() {
    var el = rangeOverlay();
    var btn = document.getElementById('dvRangeBtn');
    if (!el) return;
    el.classList.remove('active');
    el.setAttribute('aria-hidden', 'true');
    if (btn) btn.classList.remove('active');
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
      var item = document.createElement('span');
      item.className = 'dv-range-year';
      item.setAttribute('data-year', String(year));

      var yearEl = document.createElement('span');
      yearEl.className = 'dv-range-year-num';
      yearEl.textContent = String(year);
      item.appendChild(yearEl);

      if (!isAllOn(year)) {
        var monthsEl = document.createElement('span');
        monthsEl.textContent = months.join(' ');
        item.appendChild(monthsEl);
      }

      host.appendChild(item);
    });
  }

  function isMobile() {
    return MOBILE_MQ.matches;
  }

  function overviewColumnDefs() {
    return isMobile() ? OVERVIEW_COLUMNS_MOBILE : OVERVIEW_COLUMNS_DESKTOP;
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
    return taskData ? taskData[ymKey(year, month)] : undefined;
  }

  function makeOverviewPairCell(col, values) {
    var mode = pairColumnMode(col);
    var td = document.createElement('td');
    if (mode === 'both') {
      var stack = document.createElement('div');
      stack.className = 'dv-pair-stack-inner';
      var qty = document.createElement('span');
      qty.className = 'dv-pair-qty';
      qty.textContent = fieldText(values, col.qtyKey);
      var amt = document.createElement('span');
      amt.textContent = fieldText(values, col.amtKey);
      stack.appendChild(qty);
      stack.appendChild(amt);
      td.appendChild(stack);
    } else if (mode === 'qty') {
      var qtyOnly = document.createElement('span');
      qtyOnly.className = 'dv-pair-qty';
      qtyOnly.textContent = fieldText(values, col.qtyKey);
      td.appendChild(qtyOnly);
    } else if (mode === 'amt') {
      td.textContent = fieldText(values, col.amtKey);
    }
    return td;
  }

  function overviewYearsActive() {
    return YEARS.filter(function (year) {
      return selectedMonthList(year).length > 0;
    });
  }

  function yearShortLabel(year) {
    return String(year).slice(-2);
  }

  function appendOverviewThead(table, cols) {
    var thead = document.createElement('thead');
    var headRow = document.createElement('tr');
    cols.forEach(function (col) {
      var th = document.createElement('th');
      if (col.label) th.textContent = col.label;
      if (col.head) th.className = col.head;
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);
  }

  function appendOverviewDataRow(tbody, cols, firstColText, isTotal, values) {
    var tr = document.createElement('tr');
    if (isTotal) tr.className = 'dv-table-total-row';
    cols.forEach(function (col) {
      if (col.type === 'year') {
        var labelTd = document.createElement('td');
        var label = document.createElement('span');
        label.className = 'dv-vlabel';
        label.textContent = firstColText;
        labelTd.appendChild(label);
        tr.appendChild(labelTd);
      } else if (col.type === 'single') {
        var singleTd = document.createElement('td');
        singleTd.textContent = fieldText(values, col.key);
        if (isTotal) singleTd.className = col.head;
        else if (col.ink) singleTd.className = col.ink;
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
    dataState = 'loading';
    fetch(REPORT_URL, { cache: 'no-cache' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.arrayBuffer();
      })
      .then(function (buf) {
        if (dataState === 'loading') applyExcelData(parseWorkbook(buf, REPORT_NAME));
      })
      .catch(function () {
        if (dataState === 'loading') dataState = 'failed';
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
    detailValueFilters.table = null;
    detailValueFilters.server = null;
    importInfo = {
      fileName: data.fileName || '',
      months: Object.keys(taskData).length,
      orders: data.orders.length
    };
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

  // 有些表的 !ref 被格式撑到 100 万行，按实际有值的单元格收紧范围
  function sheetRows(ws) {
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
    var bytes = new Uint8Array(buf);
    var names = XLSX.read(bytes, { type: 'array', bookSheets: true }).SheetNames.filter(function (n) {
      var k = n.trim().toLowerCase();
      return k === 'task' || k === 'f';
    });
    if (!names.length) throw new Error('文件里没有 Task 页和 F 页');
    var wb = XLSX.read(bytes, { type: 'array', sheets: names });
    var taskWs = findSheet(wb, 'Task');
    var fWs = findSheet(wb, 'F');
    return {
      fileName: fileName,
      task: taskWs ? parseTaskRows(sheetRows(taskWs)) : {},
      orders: fWs ? parseFRows(sheetRows(fWs)) : []
    };
  }

  function paintImportStatus() {
    var el = document.getElementById('dvImportStatus');
    if (!el) return;
    el.classList.remove('is-msg', 'is-error');
    if (!importInfo) {
      var msg = '';
      if (dataState === 'failed') msg = '读取 ' + REPORT_NAME + ' 失败';
      else if (dataState === 'loading') msg = '正在读取 ' + REPORT_NAME + '…';
      el.textContent = msg;
      el.title = msg;
      if (msg) el.classList.add('is-msg');
      if (dataState === 'failed') el.classList.add('is-error');
      return;
    }
    el.textContent = importInfo.fileName;
    el.title = importInfo.fileName + '\nTask：' + importInfo.months + ' 个月\nF：' + importInfo.orders + ' 单';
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
      btn.textContent = '读取中…';
      file.arrayBuffer()
        .then(function (buf) {
          applyExcelData(parseWorkbook(buf, file.name));
          paintImportStatus();
          renderSelectedBlocks();
        })
        .catch(function (err) {
          var el = document.getElementById('dvImportStatus');
          if (el) {
            el.textContent = '导入失败：' + (err && err.message ? err.message : err);
            el.title = el.textContent;
            el.classList.add('is-msg', 'is-error');
          }
        })
        .then(function () {
          btn.disabled = false;
          btn.textContent = '导入 Excel';
        });
    });
  }

  function detailStatusPass(o) {
    var cancelled = String(o.status || '').indexOf('取消') >= 0;
    return !!selectedFields.detail[cancelled ? '已取消' : '已作废'];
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
        if (!detailValueAllowed('table', o.table) || !detailValueAllowed('server', o.server)) return;
        fn(o);
      });
    });
  }

  function makeStatCol(topLabel, topVal, botLabel, botVal) {
    var col = document.createElement('div');
    col.className = 'dv-stat';
    var top = document.createElement('div');
    top.className = 'dv-stat-line';
    var tk = document.createElement('span');
    tk.className = 'dv-stat-k';
    tk.textContent = topLabel + ':';
    var tv = document.createElement('span');
    tv.className = 'dv-stat-v';
    tv.textContent = String(topVal);
    top.appendChild(tk);
    top.appendChild(tv);
    var bot = document.createElement('div');
    bot.className = 'dv-stat-line';
    var bk = document.createElement('span');
    bk.className = 'dv-stat-k';
    bk.textContent = botLabel + ':';
    var bv = document.createElement('span');
    bv.className = 'dv-stat-v';
    bv.textContent = String(botVal);
    bot.appendChild(bk);
    bot.appendChild(bv);
    col.appendChild(top);
    col.appendChild(bot);
    return col;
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
      var s = String(o.status || '');
      if (s.indexOf('取消') >= 0) {
        cn++;
        ca += total;
      } else if (s.indexOf('作废') >= 0) {
        vn++;
        va += total;
      }
    });
    root.innerHTML = '';
    root.appendChild(makeStatCol('总数', n, '总金额', money(amt)));
    if (selectedFields.detail['已取消']) {
      root.appendChild(makeStatCol('取消数', cn, '总取消', money(ca)));
    }
    if (selectedFields.detail['已作废']) {
      root.appendChild(makeStatCol('作废数', vn, '总作废', money(va)));
    }
  }

  function renderDetailTables(host) {
    var list = liveOrders();
    var activeYears = overviewYearsActive();
    if (!activeYears.length || !list) return;
    var mobile = isMobile();
    var cols = visibleDetailColumns();

    var stats = document.createElement('div');
    stats.id = 'dvDetailStats';
    stats.className = 'dv-detail-stats';
    host.appendChild(stats);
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

      var block = document.createElement('div');
      block.className = 'dv-year-block';
      var caption = document.createElement('div');
      caption.className = 'dv-year-caption';
      caption.textContent = String(year);
      block.appendChild(caption);

      var wrap = document.createElement('div');
      wrap.className = 'dv-year-table-wrap';
      var table = document.createElement('table');
      table.className = 'dv-table dv-detail-table';

      var colgroup = document.createElement('colgroup');
      ['seq', 'date'].concat(cols.map(function (col) { return col.id; })).forEach(function (id) {
        var c = document.createElement('col');
        c.className = 'dv-dc-' + id;
        colgroup.appendChild(c);
      });
      table.appendChild(colgroup);

      var thead = document.createElement('thead');
      var headRow = document.createElement('tr');
      var corner = document.createElement('th');
      corner.textContent = yearShortLabel(year);
      headRow.appendChild(corner);
      var dateTh = document.createElement('th');
      dateTh.className = 'dv-dh-date';
      dateTh.textContent = '日期';
      headRow.appendChild(dateTh);
      cols.forEach(function (col) {
        var th = document.createElement('th');
        th.className = 'dv-dh-' + col.id;
        var labelText = mobile ? col.short : col.label;
        if (col.id === 'table' || col.id === 'server') {
          var filterWrap = document.createElement('div');
          filterWrap.className = 'dv-th-filterwrap';
          var label = document.createElement('span');
          label.className = 'dv-th-label';
          label.textContent = labelText;
          var fbtn = document.createElement('button');
          fbtn.type = 'button';
          fbtn.className = 'dv-fhead-btn' + (detailValueFilters[col.id] !== null ? ' is-filtered' : '');
          fbtn.setAttribute('data-filter-col', col.id);
          fbtn.setAttribute('aria-label', '筛选' + col.label);
          fbtn.setAttribute('aria-expanded', 'false');
          fbtn.textContent = '▾';
          filterWrap.appendChild(label);
          filterWrap.appendChild(fbtn);
          th.appendChild(filterWrap);
        } else {
          th.textContent = labelText;
        }
        headRow.appendChild(th);
      });
      thead.appendChild(headRow);
      table.appendChild(thead);

      var tbody = document.createElement('tbody');
      if (!rows.length) {
        var emptyTr = document.createElement('tr');
        var emptyTd = document.createElement('td');
        emptyTd.className = 'dv-detail-empty';
        emptyTd.colSpan = cols.length + 2;
        emptyTd.textContent = '无订单';
        emptyTr.appendChild(emptyTd);
        tbody.appendChild(emptyTr);
      }
      rows.forEach(function (i, idx) {
        var o = list[i];
        var tr = document.createElement('tr');
        tr.setAttribute('data-order', String(i));
        tr.setAttribute('data-table', String(o.table || ''));
        tr.setAttribute('data-server', String(o.server || ''));
        var statusText = String(o.status || '');
        if (statusText.indexOf('取消') >= 0) tr.classList.add('dv-row-cancel');
        else if (statusText.indexOf('作废') >= 0) tr.classList.add('dv-row-void');
        tr.tabIndex = 0;
        tr.setAttribute('aria-label', '查看 ' + dayOf(o.time) + ' 订单菜品详情');
        var seqTd = document.createElement('td');
        seqTd.className = 'dv-detail-seq';
        if (copySession && (copySession.phase === 'create' || copySession.phase === 'edit')) {
          var drop = document.createElement('button');
          drop.type = 'button';
          drop.className = 'dv-copy-drop';
          drop.setAttribute('data-drop-order', String(i));
          drop.setAttribute('aria-label', '筛掉此订单');
          drop.textContent = '−';
          seqTd.appendChild(drop);
        } else {
          seqTd.textContent = String(idx + 1);
        }
        tr.appendChild(seqTd);
        var dateTd = document.createElement('td');
        dateTd.textContent = dayOf(o.time);
        tr.appendChild(dateTd);
        cols.forEach(function (col) {
          var td = document.createElement('td');
          td.textContent = mobile && col.cellShort ? col.cellShort(o) : col.cell(o);
          if (col.id === 'server') td.title = col.cell(o);
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
      if (rows.length) {
        var noneTr = document.createElement('tr');
        noneTr.className = 'dv-detail-nomatch';
        noneTr.hidden = true;
        var noneTd = document.createElement('td');
        noneTd.className = 'dv-detail-empty';
        noneTd.colSpan = cols.length + 2;
        noneTd.textContent = '无匹配订单';
        noneTr.appendChild(noneTd);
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

    var head = document.createElement('div');
    head.className = 'dv-filter-pop-head';
    var title = document.createElement('strong');
    title.textContent = colId === 'table' ? '桌号' : '服务员';
    var allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = 'dv-filter-pop-all';
    allBtn.textContent = allOn ? '全部取消' : '全选';
    allBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      detailValueFilters[colId] = allOn ? [] : null;
      renderDetailFilterPop(colId);
      refreshDetailValueFilters();
    });
    head.appendChild(title);
    head.appendChild(allBtn);
    pop.appendChild(head);

    var list = document.createElement('div');
    list.className = 'dv-filter-pop-list';
    if (!values.length) {
      var none = document.createElement('div');
      none.className = 'dv-filter-pop-empty';
      none.textContent = '暂无数据';
      list.appendChild(none);
    }
    values.forEach(function (v) {
      var checked = allOn || (sel && sel.indexOf(v) >= 0);
      var item = document.createElement('button');
      item.type = 'button';
      item.className = 'dv-filter-pop-item' + (checked ? ' active' : '');
      var box = document.createElement('span');
      box.className = 'dv-filter-pop-box';
      var text = document.createElement('span');
      text.className = 'dv-filter-pop-text';
      text.textContent = v === '' ? '(空)' : v;
      item.appendChild(box);
      item.appendChild(text);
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

  function orderOverlay() {
    return document.getElementById('dvOrderOverlay');
  }

  function isOrderOpen() {
    var el = orderOverlay();
    return !!(el && el.classList.contains('active'));
  }

  function closeOrder() {
    var el = orderOverlay();
    if (!el) return;
    el.classList.remove('active');
    el.setAttribute('aria-hidden', 'true');
  }

  function orderField(cls, label, value) {
    var cell = document.createElement('div');
    cell.className = cls;
    var k = document.createElement('span');
    k.className = 'dv-order-info-k';
    k.textContent = label;
    var v = document.createElement('span');
    v.className = 'dv-order-info-v';
    v.textContent = value === null || value === undefined || value === '' ? '—' : String(value);
    cell.appendChild(k);
    cell.appendChild(v);
    return cell;
  }

  function orderStatusTone(status) {
    var s = String(status || '');
    if (s.indexOf('作废') >= 0) return ' dv-order-status--void';
    if (s.indexOf('取消') >= 0) return ' dv-order-status--cancel';
    return '';
  }

  function orderSumRow(label, value, cls) {
    var row = document.createElement('div');
    row.className = 'dv-order-sum-row' + (cls ? ' ' + cls : '');
    var k = document.createElement('span');
    k.textContent = label;
    var v = document.createElement('span');
    v.textContent = value;
    row.appendChild(k);
    row.appendChild(v);
    return row;
  }

  function openOrder(o) {
    var el = orderOverlay();
    var body = document.getElementById('dvOrderBody');
    if (!el || !body || !o) return;
    closeFilter();
    closeRange();
    body.innerHTML = '';

    var head = document.createElement('div');
    head.className = 'dv-order-head';

    var headline = document.createElement('div');
    headline.className = 'dv-order-headline';
    var noLabel = document.createElement('span');
    noLabel.className = 'dv-order-no-k';
    noLabel.textContent = '订单号';
    var noVal = document.createElement('span');
    noVal.className = 'dv-order-no-v';
    noVal.textContent = o.code || '-';
    headline.appendChild(noLabel);
    headline.appendChild(noVal);
    if (o.status) {
      var badge = document.createElement('span');
      badge.className = 'dv-order-status' + orderStatusTone(o.status);
      badge.textContent = o.status;
      headline.appendChild(badge);
    }
    head.appendChild(headline);

    var times = document.createElement('div');
    times.className = 'dv-order-times';
    var shortLabel = isMobile();
    times.appendChild(orderField('dv-order-field', shortLabel ? '下单:' : '下单时间:', o.time));
    times.appendChild(orderField('dv-order-field', shortLabel ? '关单:' : '关单时间:', o.close));
    head.appendChild(times);

    var metas = document.createElement('div');
    metas.className = 'dv-order-metas';
    metas.appendChild(orderField('dv-order-info-cell', '订单来源', o.src));
    metas.appendChild(orderField('dv-order-info-cell', '服务类型', o.svc));
    metas.appendChild(orderField('dv-order-info-cell', '小票号', o.ticket));
    metas.appendChild(orderField('dv-order-info-cell', '服务员', o.server));
    head.appendChild(metas);

    body.appendChild(head);

    var main = document.createElement('div');
    main.className = 'dv-order-main';

    var dishHead = document.createElement('div');
    dishHead.className = 'dv-order-section';
    dishHead.textContent = '菜品明细';
    var qty = document.createElement('span');
    qty.className = 'dv-order-qty';
    qty.textContent = '数量: ';
    var qtyVal = document.createElement('b');
    qtyVal.textContent = String(o.n || 0);
    qty.appendChild(qtyVal);
    dishHead.appendChild(qty);
    main.appendChild(dishHead);

    var dishes = document.createElement('div');
    dishes.className = 'dv-order-dishes';
    var list = Array.isArray(o.dishes) ? o.dishes : [];
    if (!list.length) {
      var none = document.createElement('div');
      none.className = 'dv-order-dish dv-order-dish--empty';
      none.textContent = '无菜品';
      dishes.appendChild(none);
    }
    list.forEach(function (d) {
      var line = document.createElement('div');
      line.className = 'dv-order-dish' + (d.mod ? ' dv-order-dish--mod' : '');
      var nm = document.createElement('span');
      nm.className = 'dv-order-dish-name';
      nm.textContent = (d.mod ? '↳ ' : '') + (d.qty === '' ? '' : d.qty + ' × ') + d.name;
      var pr = document.createElement('span');
      pr.className = 'dv-order-dish-price';
      pr.textContent = d.price === null || d.price === undefined ? '' : money(d.price);
      line.appendChild(nm);
      line.appendChild(pr);
      dishes.appendChild(line);
    });
    main.appendChild(dishes);
    body.appendChild(main);

    var sum = document.createElement('div');
    sum.className = 'dv-order-sum';
    var disc = Number(o.disc) || 0;
    sum.appendChild(orderSumRow('菜品', money(o.food)));
    sum.appendChild(orderSumRow('折扣', disc > 0 ? '-' + money(disc) : money(0)));
    sum.appendChild(orderSumRow('税', money(o.tax)));
    sum.appendChild(orderSumRow('总金额', money(o.total), 'dv-order-sum-total'));
    body.appendChild(sum);

    el.classList.add('active');
    el.setAttribute('aria-hidden', 'false');
  }

  function dropCopyOrder(index) {
    if (!copySession || (copySession.phase !== 'create' && copySession.phase !== 'edit')) return;
    if (index < 0 || index >= copySession.orders.length) return;
    copySession.orders.splice(index, 1);
    renderSelectedBlocks();
  }

  function bindOrderUi() {
    var host = document.getElementById('dataViewContent');
    var overlay = orderOverlay();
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
        var tr = e.target.closest('tr[data-order]');
        var list = liveOrders();
        if (!tr || !list) return;
        openOrder(list[Number(tr.getAttribute('data-order'))]);
      });
      host.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        if (e.target.closest && e.target.closest('.dv-copy-drop')) return;
        var tr = e.target.closest('tr[data-order]');
        var list = liveOrders();
        if (!tr || !list) return;
        e.preventDefault();
        openOrder(list[Number(tr.getAttribute('data-order'))]);
      });
    }
    if (overlay) {
      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) closeOrder();
      });
    }
    if (closeBtn) closeBtn.addEventListener('click', closeOrder);
  }

  function renderSelectedBlocks() {
    closeDetailFilterPop();
    var host = document.getElementById('dataViewContent');
    if (!host) return;
    host.innerHTML = '';
    if (dataState !== 'ready' && overviewYearsActive().length) {
      ensureData();
      paintImportStatus();
      return;
    }
    if (copySession || viewMode !== 'overview') {
      renderDetailTables(host);
      return;
    }
    var cols = visibleOverviewColumns();
    var activeYears = overviewYearsActive();
    if (!activeYears.length) return;

    var yearSums = activeYears.map(function (year) {
      return sumTaskRecords(selectedMonthList(year).map(function (month) { return taskRecord(year, month); }));
    });
    appendOverviewBlock(host, cols, '总计', activeYears.map(yearShortLabel), yearSums);
    activeYears.forEach(function (year) {
      var months = selectedMonthList(year);
      appendOverviewBlock(host, cols, String(year),
        months.map(function (month) { return MONTH_ZH[month - 1]; }),
        months.map(function (month) { return taskRecord(year, month); }));
    });
  }

  function appendOverviewBlock(host, cols, captionText, labels, records) {
    var block = document.createElement('div');
    block.className = 'dv-year-block';
    var caption = document.createElement('div');
    caption.className = 'dv-year-caption';
    caption.textContent = captionText;
    block.appendChild(caption);
    var wrap = document.createElement('div');
    wrap.className = 'dv-year-table-wrap';
    var table = document.createElement('table');
    table.className = 'dv-table dv-overview-table';
    appendOverviewThead(table, cols);
    var tbody = document.createElement('tbody');
    labels.forEach(function (label, i) {
      appendOverviewDataRow(tbody, cols, label, false, records[i]);
    });
    appendOverviewDataRow(tbody, cols, '总', true, sumTaskRecords(records));
    table.appendChild(tbody);
    wrap.appendChild(table);
    block.appendChild(wrap);
    host.appendChild(block);
  }

  function overviewFieldGroups() {
    return [
      ['现金收入', '现金小费'],
      ['75折单数', '75折金额'],
      ['作废订单数', '作废金额'],
      ['取消单数', '取消金额'],
      ['应收现金', '实收金额', '差额']
    ];
  }

  function onFieldsChanged() {
    saveState();
    renderFieldButtons();
    renderSelectedBlocks();
  }

  function makeFieldBtn(mode, name) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dv-field-btn' + (selectedFields[mode][name] ? ' active' : '');
    btn.textContent = name;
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

    var allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = 'dv-all-btn' + (isAllFieldsOn(mode) ? ' active' : '');
    allBtn.textContent = '全部';
    allBtn.addEventListener('click', function () {
      setAllFields(mode, !isAllFieldsOn(mode));
      onFieldsChanged();
    });

    var topRow = document.createElement('div');
    topRow.className = 'dv-filter-top-row';
    topRow.appendChild(allBtn);
    root.appendChild(topRow);

    if (mode === 'overview') {
      var groups = overviewFieldGroups();
      groups[4].forEach(function (name) {
        topRow.appendChild(makeFieldBtn(mode, name));
      });
      for (var p = 0; p < 2; p++) {
        var pairRow = document.createElement('div');
        pairRow.className = 'dv-filter-pair-row';
        [groups[p * 2], groups[p * 2 + 1]].forEach(function (keys) {
          var box = document.createElement('div');
          box.className = 'dv-field-group';
          keys.forEach(function (name) {
            box.appendChild(makeFieldBtn(mode, name));
          });
          pairRow.appendChild(box);
        });
        root.appendChild(pairRow);
      }
      root.appendChild(buildCopyRow());
    } else {
      topRow.appendChild(makeFieldBtn(mode, '已取消'));
      topRow.appendChild(makeFieldBtn(mode, '已作废'));
      var mainGrid = document.createElement('div');
      mainGrid.className = 'dv-filter-detail-primary';
      ['下单时间', '关单时间', '总金额', '桌号', '服务员', '数量'].forEach(function (name) {
        mainGrid.appendChild(makeFieldBtn(mode, name));
      });
      root.appendChild(mainGrid);
      root.appendChild(buildCopyRow());
    }
    paintFilterCount();
  }

  function buildCopyRow() {
    var row = document.createElement('div');
    row.className = 'dv-copy-row';
    if (copySession) return row;
    var neu = document.createElement('button');
    neu.type = 'button';
    neu.className = 'dv-copy-new';
    neu.textContent = '自定义';
    neu.addEventListener('click', function (e) {
      e.stopPropagation();
      openCopyNameDialog();
    });
    row.appendChild(neu);
    copies.forEach(function (c) {
      var chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'dv-copy-chip';
      chip.textContent = c.name;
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
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dv-mode-btn' + (extraClass ? ' ' + extraClass : '');
    btn.setAttribute('data-action', action);
    var strong = document.createElement('strong');
    strong.textContent = label;
    btn.appendChild(strong);
    return btn;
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
    var filterBtn2 = makeActionBtn('内容筛选', 'filter');
    filterBtn2.id = 'dvFilterBtn';
    var count2 = document.createElement('span');
    count2.className = 'dv-filter-count';
    count2.id = 'dvFilterCount';
    count2.setAttribute('aria-label', '已选数量');
    count2.textContent = '0';
    filterBtn2.appendChild(count2);
    root.appendChild(filterBtn2);
    var br2 = document.createElement('span');
    br2.className = 'dv-row-break';
    root.appendChild(br2);
    var rangeBtn2 = makeActionBtn('选择时间范围', 'range');
    rangeBtn2.id = 'dvRangeBtn';
    root.appendChild(rangeBtn2);
    var summary2 = document.createElement('div');
    summary2.className = 'dv-range-summary';
    summary2.id = 'dvRangeSummary';
    summary2.setAttribute('aria-label', '已选时间');
    root.appendChild(summary2);
    paintFilterCount();
    paintRangeSummary();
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
      var tip = document.getElementById('dvImportStatus');
      if (tip) {
        tip.textContent = '请先导入或等待数据就绪';
        tip.title = tip.textContent;
        tip.classList.add('is-msg', 'is-error');
      }
      return;
    }
    closeFilter();
    closeRange();
    var layer = document.getElementById('dvCopyNameLayer');
    var input = document.getElementById('dvCopyNameInput');
    if (!layer || !input) return;
    input.value = '';
    layer.classList.add('active');
    layer.setAttribute('aria-hidden', 'false');
    setTimeout(function () { input.focus(); }, 0);
  }

  function closeCopyNameDialog() {
    var layer = document.getElementById('dvCopyNameLayer');
    if (!layer) return;
    layer.classList.remove('active');
    layer.setAttribute('aria-hidden', 'true');
  }

  function startNewCopy(name) {
    stashMainState();
    copySession = {
      id: null,
      name: name,
      orders: cloneOrders(ordersData),
      phase: 'create'
    };
    viewMode = 'detail';
    DETAIL_FIELDS.forEach(function (n) { selectedFields.detail[n] = true; });
    detailValueFilters.table = null;
    detailValueFilters.server = null;
    selectMonthsFromOrders(copySession.orders);
    setPanelTitle(name);
    setImportVisible(false);
    paintActionBar();
    buildControls();
    paint();
  }

  function openSavedCopy(id) {
    var saved = findCopy(id);
    if (!saved) return;
    closeFilter();
    closeRange();
    closeOrder();
    stashMainState();
    copySession = {
      id: saved.id,
      name: saved.name,
      orders: cloneOrders(saved.orders),
      phase: 'view'
    };
    viewMode = 'detail';
    DETAIL_FIELDS.forEach(function (n) { selectedFields.detail[n] = true; });
    detailValueFilters.table = null;
    detailValueFilters.server = null;
    selectMonthsFromOrders(copySession.orders);
    setPanelTitle(saved.name);
    setImportVisible(false);
    paintActionBar();
    buildControls();
    paint();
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
        copySession.orders = cloneOrders(saved.orders);
        copySession.phase = 'view';
        selectMonthsFromOrders(copySession.orders);
        detailValueFilters.table = null;
        detailValueFilters.server = null;
        paintActionBar();
        buildControls();
        paint();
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
        orders: cloneOrders(kept)
      };
      copies.push(item);
      copySession.id = item.id;
    } else {
      var cur = findCopy(copySession.id);
      if (cur) {
        cur.orders = cloneOrders(kept);
        cur.name = copySession.name;
      }
    }
    saveCopies();
    copySession.phase = 'view';
    selectMonthsFromOrders(copySession.orders);
    detailValueFilters.table = null;
    detailValueFilters.server = null;
    paintActionBar();
    buildControls();
    paint();
  }

  function enterCopyEdit() {
    if (!copySession || copySession.phase !== 'view') return;
    copySession.phase = 'edit';
    paintActionBar();
    renderFieldButtons();
  }

  function openCopyDeleteDialog() {
    if (!copySession || !copySession.id) return;
    var layer = document.getElementById('dvCopyDeleteLayer');
    var text = document.getElementById('dvCopyDeleteText');
    if (text) text.textContent = '是否删除「' + copySession.name + '」？';
    if (!layer) return;
    layer.classList.add('active');
    layer.setAttribute('aria-hidden', 'false');
  }

  function closeCopyDeleteDialog() {
    var layer = document.getElementById('dvCopyDeleteLayer');
    if (!layer) return;
    layer.classList.remove('active');
    layer.setAttribute('aria-hidden', 'true');
  }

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
    var nameLayer = document.getElementById('dvCopyNameLayer');
    if (nameOk) {
      nameOk.addEventListener('click', function () {
        var name = nameInput ? String(nameInput.value) : '';
        if (!name.length) return;
        closeCopyNameDialog();
        startNewCopy(name);
      });
    }
    if (nameCancel) nameCancel.addEventListener('click', closeCopyNameDialog);
    if (nameLayer) {
      nameLayer.addEventListener('click', function (e) {
        if (e.target === nameLayer) closeCopyNameDialog();
      });
    }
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
    var delLayer = document.getElementById('dvCopyDeleteLayer');
    if (delOk) delOk.addEventListener('click', confirmDeleteCopy);
    if (delCancel) delCancel.addEventListener('click', closeCopyDeleteDialog);
    if (delLayer) {
      delLayer.addEventListener('click', function (e) {
        if (e.target === delLayer) closeCopyDeleteDialog();
      });
    }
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
      var row = document.createElement('div');
      row.className = 'dv-year-row';
      row.setAttribute('data-year', String(year));

      var yearBtn = document.createElement('button');
      yearBtn.type = 'button';
      yearBtn.className = 'dv-year-btn';
      yearBtn.textContent = String(year);
      yearBtn.addEventListener('click', function () {
        setAllMonths(year, !isAllOn(year));
        onMonthsChanged();
      });

      var wrap = document.createElement('div');
      wrap.className = 'dv-month-wrap';
      for (var month = 1; month <= 12; month++) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dv-month-btn';
        btn.setAttribute('data-month', String(month));
        btn.textContent = String(month);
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

  function bindFilterUi() {
    var overlay = filterOverlay();
    if (overlay) {
      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) closeFilter();
      });
    }
  }

  function bindRangeUi() {
    var overlay = rangeOverlay();
    if (overlay) {
      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) closeRange();
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var nameLayer = document.getElementById('dvCopyNameLayer');
      var delLayer = document.getElementById('dvCopyDeleteLayer');
      if (nameLayer && nameLayer.classList.contains('active')) {
        closeCopyNameDialog();
      } else if (delLayer && delLayer.classList.contains('active')) {
        closeCopyDeleteDialog();
      } else if (isOrderOpen()) closeOrder();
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

  loadCopies();
  loadState();
  buildOptionControls();
  buildControls();
  bindRangeUi();
  bindFilterUi();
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
})();
