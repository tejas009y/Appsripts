/**
 * 00_Config.gs — Master constants. Loaded first (alphabetical).
 * All other .gs files read from here. NEVER duplicate.
 */

/* ── Company ─────────────────────────────────────────────────── */
var APP = {
  NAME:    'Swadraj DMS ERP',  VERSION: '3.1.0',
  COMPANY: 'Swadraj Agencies',
  ADDRESS: 'Walhekarwadi Road, Pimpri-Chinchwad, Pune 411033',
  GSTIN:   '27AMTPT4731E1ZM',
  TIMEZONE:'Asia/Kolkata',    LOCALE: 'en-IN'
};

/* ── Periods ─────────────────────────────────────────────────── */
var PERIOD = {
  ARCHIVE_START:  '2026-05-01',
  ARCHIVE_END:    '2026-06-30',
  ARCHIVE_LABEL:  'May–Jun 2026 (DayBook Archive)',
  CURRENT_START:  '2026-07-01',
  CURRENT_LABEL:  'Jul 2026 onwards',
  ARCHIVE_PREFIX: 'SA/26-27/',
  CURRENT_PREFIX: 'DMS-26-27-'
};

/* ── Sheet names ─────────────────────────────────────────────── */
var SHEET = {
  SKU_MASTER:'SKU_MASTER', OUTLET_MASTER:'OUTLET_MASTER',
  SUPPLIERS:'SUPPLIERS',   STD_RATES:'STD_RATES',
  DAYBOOK_MAP:'DAYBOOK_MAP',
  SALES:'SALES',           SALE_ITEMS:'SALE_ITEMS',
  PURCHASES:'PURCHASES',   PURCHASE_ITEMS:'PURCHASE_ITEMS',
  PAYMENTS:'PAYMENTS',
  SALES_ARCHIVE:'SALES_ARCHIVE',
  SALE_ITEMS_ARCHIVE:'SALE_ITEMS_ARCHIVE',
  STOCK_LEDGER:'STOCK_LEDGER',
  AUDIT_LOG:'AUDIT_LOG',   APP_SETTINGS:'APP_SETTINGS'
};

/* ── Business enums ─────────────────────────────────────────── */
var DOC_STATUS   = {DRAFT:'DRAFT',POSTED:'POSTED',CANCELLED:'CANCELLED'};
var PAYMENT_MODE = {CASH:'CASH',ONLINE:'ONLINE',UPI:'UPI',CHEQUE:'CHEQUE',CREDIT:'CREDIT',MIXED:'MIXED'};
var STOCK_MVT    = {PURCHASE:'PURCHASE',FREE_PUR:'FREE_PURCHASE',LOADOUT:'LOADOUT',
                    LOADIN:'LOADIN',SALE:'SALE',FREE_SALE:'FREE_SALE',
                    RETURN:'RETURN',DAMAGE:'DAMAGE',ADJUSTMENT:'ADJUSTMENT'};

/* ── Fleet & warehouse ──────────────────────────────────────── */
var VEHICLES = ['Rajgad','Sinhgad','Purandar'];
var GODOWNS  = ['Godown A','Godown B'];

/* ── GST rate map (category → %) ────────────────────────────── */
var GST_PCT = {WATER:5,JUICE:5,DAIRY:5,CARBONATED:40,BUTTERMILK:12};

/* ── Tuning ─────────────────────────────────────────────────── */
var CFG = {
  CACHE_TTL:      300,   // seconds
  NEGATIVE_STOCK: false,
  FREE_GOODS_GST: true,
  AUDIT:          true,
  BATCH_WRITE:    50     // rows per insertMany batch
};
