'use strict';
const crypto = require('crypto');

class MockRange {
  constructor(sheet, row, col, numRows, numCols) {
    this.sheet = sheet; this.row = row; this.col = col;
    this.numRows = numRows || 1; this.numCols = numCols || 1;
  }
  getValues() {
    const out = [];
    for (let r = 0; r < this.numRows; r++) {
      const rowArr = [];
      for (let c = 0; c < this.numCols; c++) {
        const rr = this.row - 1 + r, cc = this.col - 1 + c;
        rowArr.push(this.sheet.data[rr] && this.sheet.data[rr][cc] !== undefined ? this.sheet.data[rr][cc] : '');
      }
      out.push(rowArr);
    }
    return out;
  }
  getValue() { return this.getValues()[0][0]; }
  setValues(values) {
    values.forEach((rowArr, r) => {
      const rr = this.row - 1 + r;
      if (!this.sheet.data[rr]) this.sheet.data[rr] = [];
      rowArr.forEach((v, c) => { this.sheet.data[rr][this.col - 1 + c] = v; });
    });
    return this;
  }
  setValue(v) { return this.setValues([[v]]); }
  setFontWeight() { return this; }
  setBackground() { return this; }
  setFontColor() { return this; }
  setFontStyle() { return this; }
  setWrap() { return this; }
  setNumberFormat() { return this; }
}

class MockSheet {
  constructor(name) { this.name = name; this.data = []; this._id = Math.floor(Math.random() * 1e9); }
  getName() { return this.name; }
  getSheetId() { return this._id; }
  getLastRow() {
    for (let r = this.data.length - 1; r >= 0; r--) {
      if (this.data[r] && this.data[r].some(v => v !== '' && v !== undefined && v !== null)) return r + 1;
    }
    return 0;
  }
  getLastColumn() {
    let max = 0;
    this.data.forEach(row => { if (row) max = Math.max(max, row.length); });
    return max;
  }
  getRange(row, col, numRows, numCols) { return new MockRange(this, row, col, numRows, numCols); }
  getDataRange() { return new MockRange(this, 1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
  clear() { this.data = []; return this; }
  setFrozenRows() { return this; }
  autoResizeColumns() { return this; }
  deleteRow(rowNum) { this.data.splice(rowNum - 1, 1); return this; }
}

class MockSpreadsheet {
  constructor() { this.sheets = {}; }
  getSheetByName(name) { return this.sheets[name] || null; }
  insertSheet(name) { const sh = new MockSheet(name); this.sheets[name] = sh; return sh; }
  getSheets() { return Object.values(this.sheets); }
  deleteSheet(sh) { delete this.sheets[sh.name]; }
  getUrl() { return 'https://mock-sheet.local/spreadsheet'; }
}

function buildGasGlobals() {
  const ss = new MockSpreadsheet();
  const cache = new Map();
  const props = new Map();

  return {
    __ss: ss,
    SpreadsheetApp: { getActiveSpreadsheet: () => ss },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (cache.has(k) ? cache.get(k) : null),
        put: (k, v) => { cache.set(k, v); },
        remove: (k) => { cache.delete(k); },
        removeAll: (keys) => { keys.forEach(k => cache.delete(k)); }
      })
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (props.has(k) ? props.get(k) : null),
        setProperty: (k, v) => { props.set(k, v); }
      })
    },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      formatDate: (date, tz, fmt) => {
        const d = date instanceof Date ? date : new Date(date);
        const pad = (n) => String(n).padStart(2, '0');
        if (fmt === 'yyyy-MM-dd') return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        if (fmt === 'yyyy-MM-dd HH:mm:ss') return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
        return d.toISOString();
      }
    },
    Session: { getActiveUser: () => ({ getEmail: () => 'test@swadraj.local' }) },
    Logger: { log: () => {} },
    DriveApp: { getFilesByName: () => ({ hasNext: () => false }) },
    HtmlService: {}
  };
}

module.exports = { buildGasGlobals, MockSpreadsheet, MockSheet };
