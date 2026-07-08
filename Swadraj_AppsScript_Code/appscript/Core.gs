/**
 * Core.gs — Shared infrastructure used by every Repository.
 * Implements the Chapter 10 conventions: Row_UID primary keys, Is_Active
 * soft deletion, Created_At/Updated_At timestamps, and a mandatory
 * Audit_Log entry on every create/update across all modules.
 */

const SS = SpreadsheetApp.getActiveSpreadsheet();

function sheet(name) {
  const s = SS.getSheetByName(name);
  if (!s) throw new Error('Sheet not found: ' + name);
  return s;
}

function nowStr() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Kolkata', 'yyyy-MM-dd HH:mm:ss');
}

function todayStr() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Kolkata', 'yyyy-MM-dd');
}

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Generates a prefixed Row_UID, e.g. "PRD-0140", by counting existing rows in that sheet. */
function generateRowUid(sheetName, prefix) {
  const s = sheet(sheetName);
  const n = Math.max(0, s.getLastRow() - 1) + 1;
  return prefix + '-' + String(n).padStart(5, '0');
}

function getConfig(key) {
  const rows = BaseRepository.readAll('Config');
  const row = rows.find(function (r) { return r.Key === key; });
  return row ? row.Value : '';
}

/**
 * BaseRepository — generic sheet-backed CRUD used by every module-specific
 * repository. Keeps the Repository -> Service -> Controller -> Api layering
 * consistent everywhere instead of each module hand-rolling its own reads.
 *
 * PERFORMANCE (free-tier Apps Script): _cache memoizes each sheet's parsed
 * rows for the lifetime of ONE script execution (a single doGet or a single
 * google.script.run call). A createInvoice() call typically reads
 * Outlet_Master, Product_Master, and Standard_Rate_Card multiple times
 * across several Service methods — without this cache that would be
 * several full-sheet reads per call; with it, each sheet is read from disk
 * at most once per execution. The cache is a plain object, so it is
 * automatically discarded when the execution ends — no manual cleanup,
 * and no risk of serving stale data to a *different* request.
 */
const BaseRepository = {
  _cache: {},

  /** Reads a sheet into an array of plain objects keyed by its header row (memoized per execution). */
  readAll: function (sheetName) {
    if (this._cache[sheetName]) return this._cache[sheetName];
    const s = sheet(sheetName);
    const values = s.getDataRange().getValues();
    if (values.length < 2) { this._cache[sheetName] = []; return []; }
    const headers = values[0];
    const rows = [];
    for (let i = 1; i < values.length; i++) {
      const row = values[i];
      if (row.every(function (c) { return c === '' || c === null; })) continue;
      const obj = {};
      headers.forEach(function (h, j) { obj[h] = row[j]; });
      obj._row = i + 1;
      rows.push(obj);
    }
    this._cache[sheetName] = rows;
    return rows;
  },

  /** Drops the memoized rows for a sheet — called automatically by insert/updateFields on that sheet. */
  _invalidate: function (sheetName) {
    delete this._cache[sheetName];
  },

  readActive: function (sheetName) {
    return this.readAll(sheetName).filter(function (r) {
      return String(r.Is_Active).toUpperCase() !== 'FALSE';
    });
  },

  findByUid: function (sheetName, rowUid) {
    return this.readAll(sheetName).filter(function (r) { return r.Row_UID === rowUid; })[0] || null;
  },

  /** Appends a row from an object; fills Row_UID/Is_Active/Created_At if the sheet has those columns. */
  insert: function (sheetName, prefix, obj) {
    const s = sheet(sheetName);
    const headers = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0];
    if (headers.indexOf('Row_UID') >= 0 && !obj.Row_UID) {
      obj.Row_UID = generateRowUid(sheetName, prefix);
    }
    if (headers.indexOf('Is_Active') >= 0 && obj.Is_Active === undefined) obj.Is_Active = 'TRUE';
    if (headers.indexOf('Created_At') >= 0 && !obj.Created_At) obj.Created_At = nowStr();
    const row = headers.map(function (h) { return obj[h] !== undefined ? obj[h] : ''; });
    s.appendRow(row);
    this._invalidate(sheetName);
    return obj;
  },

  updateFields: function (sheetName, rowIndex, fields) {
    const s = sheet(sheetName);
    const headers = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0];
    if (headers.indexOf('Updated_At') >= 0) fields.Updated_At = nowStr();
    Object.keys(fields).forEach(function (key) {
      const col = headers.indexOf(key);
      if (col >= 0) s.getRange(rowIndex, col + 1).setValue(fields[key]);
    });
    this._invalidate(sheetName);
  },

  softDelete: function (sheetName, rowUid) {
    const row = this.findByUid(sheetName, rowUid);
    if (!row) throw new Error('Row not found: ' + rowUid);
    this.updateFields(sheetName, row._row, { Is_Active: 'FALSE' });
  }
};

/** Writes one Audit_Log row. Called by every Service method that mutates data. */
function audit(module, action, referenceUid, user, details) {
  BaseRepository.insert('Audit_Log', 'AUD', {
    Event_Date: nowStr(),
    Module: module,
    Action: action,
    Reference_UID: referenceUid || '',
    User: user || Session.getActiveUser().getEmail() || 'Web App',
    Details: details || ''
  });
}

/**
 * ============================================================
 * SMART SEARCH — shared matcher for "SM CH 10" style abbreviation/initials
 * search, mirrored client-side in JsCore.html (smartSearch/smartTermMatches)
 * for the live-typing UX. Kept here so any server-side search (api_searchProducts,
 * api_searchOutlets) behaves identically to the cached-client search.
 * ============================================================
 */
function tokenizeForSearch(text) {
  return String(text || '').toLowerCase().split(/[^a-z0-9]+/).filter(function (w) { return w.length > 0; });
}

function smartTermMatches(term, words, haystack) {
  term = term.toLowerCase();
  if (!term) return true;
  if (/\d/.test(term)) return haystack.indexOf(term) !== -1;
  if (term.length <= 3) {
    if (words.some(function (w) { return w.indexOf(term) === 0; })) return true;
    if (term.length >= 2 && term.length <= words.length) {
      const initials = words.map(function (w) { return w[0]; }).join('');
      if (initials.indexOf(term) !== -1) return true;
    }
    return false;
  }
  return haystack.indexOf(term) !== -1;
}

function smartSearchRows(rows, query, fields) {
  const q = String(query || '').trim();
  if (!q) return rows;
  const terms = q.toLowerCase().split(/\s+/).filter(function (t) { return t.length > 0; });
  return rows.filter(function (r) {
    const haystack = fields.map(function (f) { return r[f]; }).join(' ').toLowerCase();
    const words = tokenizeForSearch(haystack);
    return terms.every(function (t) { return smartTermMatches(t, words, haystack); });
  });
}
