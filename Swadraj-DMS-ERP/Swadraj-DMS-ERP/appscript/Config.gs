const APP = Object.freeze({
  NAME: 'Swadraj DMS ERP',
  VERSION: '1.1.0',
  COMPANY: 'Swadraj Agencies',
  TIMEZONE: 'Asia/Kolkata',
  CURRENCY: 'INR',
  DECIMALS: 2
});

const SETTINGS = Object.freeze({
  AUTO_SKU_CODE: true,
  AUTO_OUTLET_CODE: true,
  AUTO_LEDGER_POSTING: true,
  AUTO_AUDIT: true,
  AUTO_DASHBOARD: true,
  AUTO_GST: true,
  FREE_GOODS_ENABLED: true,
  MULTI_PAYMENT_ENABLED: true,
  NEGATIVE_STOCK_ALLOWED: false
});

const DOC_STATUS = Object.freeze({
  DRAFT: 'DRAFT',
  POSTED: 'POSTED',
  CANCELLED: 'CANCELLED',
  CLOSED: 'CLOSED'
});

const PAYMENT_MODE = Object.freeze({
  CASH: 'CASH',
  ONLINE: 'ONLINE',
  CHEQUE: 'CHEQUE',
  CREDIT: 'CREDIT'
});

const STOCK_MOVEMENT = Object.freeze({
  PURCHASE: 'PURCHASE',
  FREE_PURCHASE: 'FREE_PURCHASE',
  LOADOUT: 'LOADOUT',
  LOAD_IN: 'LOAD_IN',
  MANUAL_LOAD: 'MANUAL_LOAD',
  SALE: 'SALE',
  FREE_SALE: 'FREE_SALE',
  RETURN: 'RETURN',
  DAMAGE: 'DAMAGE',
  ADJUSTMENT: 'ADJUSTMENT',
  REFILL: 'REFILL'
});

// Company's own home-state code (first 2 digits of GSTIN) drives CGST+SGST vs IGST
// on every Purchase and Sales document. Kept here as a hard fallback; the live
// value actually used at runtime comes from SettingsService (Settings sheet),
// so it can be corrected from the UI without a code deploy.
const COMPANY_DEFAULTS = Object.freeze({
  HOME_STATE_CODE: '27',                  // Maharashtra
  GSTIN: '27AMTPT4731E1ZM',
  LEGAL_NAME: 'SWADRAJ AGENCIES',
  ADDRESS: 'Walhekarwadi, Chinchwad, Pune - 411033',
  PHONE: '9579979976'
});

/**
 * NEW: staging sheet tabs the owner pastes raw CSV data into directly inside
 * the spreadsheet (native Sheets paste handles thousands of rows instantly).
 * Import then reads these tabs via SpreadsheetApp in one getValues() call --
 * no textarea, no serializing a giant string across the google.script.run
 * bridge, no risk of the browser hanging on a huge paste. This replaces the
 * old paste-into-a-modal-textarea flow entirely.
 */
const IMPORT_SHEETS = Object.freeze({
  SKU: 'SKU_Master_Clean',
  OUTLET: 'Outlet_Master_Clean',
  ARCHIVE: 'Archive_Sales_MayJune'
});
