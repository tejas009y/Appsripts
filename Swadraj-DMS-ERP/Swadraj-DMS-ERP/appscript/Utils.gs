function now() { return new Date(); }
function today() { return Utilities.formatDate(new Date(), APP.TIMEZONE, 'yyyy-MM-dd'); }
function isoNow() { return Utilities.formatDate(new Date(), APP.TIMEZONE, 'yyyy-MM-dd HH:mm:ss'); }
function uuid() { return Utilities.getUuid(); }
function round2(value) { return Number(Number(value || 0).toFixed(APP.DECIMALS)); }
function safeString(v) { return v === null || v === undefined ? '' : String(v); }
function toNumber(v) { const n = Number(v); return isNaN(n) ? 0 : n; }
function titleCase(str) {
  return safeString(str).toLowerCase().split(' ').filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}
function toDateOnly(v) {
  if (!v) return '';
  if (v instanceof Date) return Utilities.formatDate(v, APP.TIMEZONE, 'yyyy-MM-dd');
  return safeString(v);
}
function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }
function isBlank(v) { return v === null || v === undefined || safeString(v).trim() === ''; }
