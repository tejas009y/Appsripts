const DOC_TYPES = Object.freeze({
  PURCHASE: 'PURCHASE',
  SALES: 'SALES',
  PAYMENT: 'PAYMENT',
  CHEQUE: 'CHEQUE',
  LOADOUT: 'LOADOUT',
  RETURN: 'RETURN',
  ADJUSTMENT: 'ADJUSTMENT'
});

const ENTITY_STATUS = Object.freeze({
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE'
});

// GST rate slabs actually in use by this business (post-2025 GST reform):
// 5% (juices/water/flavoured milk), 12% (a few legacy SKUs), 40% (aerated/carbonated).
// 0/18/28 kept for compatibility with any older or future SKU.
const GST_SLABS = Object.freeze([0, 5, 12, 18, 28, 40]);

// Chapter 5: outlet lifecycle is richer than plain ACTIVE/INACTIVE.
// CREDIT_HOLD and BLACKLISTED both block new credit sales (see SalesService).
const OUTLET_STATUS = Object.freeze({
  ACTIVE: 'ACTIVE',
  TEMP_CLOSED: 'TEMP_CLOSED',
  PERMANENT_CLOSED: 'PERMANENT_CLOSED',
  HOLIDAY: 'HOLIDAY',
  SHIFTED: 'SHIFTED',
  UNDER_RENOVATION: 'UNDER_RENOVATION',
  BLACKLISTED: 'BLACKLISTED',
  CREDIT_HOLD: 'CREDIT_HOLD'
});

const VEHICLE_SESSION_STATUS = Object.freeze({ OPEN: 'OPEN', CLOSED: 'CLOSED' });

const CHEQUE_STATUS = Object.freeze({
  RECEIVED: 'RECEIVED',
  DEPOSITED: 'DEPOSITED',
  CLEARED: 'CLEARED',
  RETURNED: 'RETURNED'
});

const LEDGER_DOC_TYPES = Object.freeze({
  SALES_INVOICE: 'SALES_INVOICE',
  PURCHASE_INVOICE: 'PURCHASE_INVOICE',
  PAYMENT_IN: 'PAYMENT_IN',
  PAYMENT_OUT: 'PAYMENT_OUT',
  CREDIT_NOTE: 'CREDIT_NOTE',
  DEBIT_NOTE: 'DEBIT_NOTE',
  OPENING_BALANCE: 'OPENING_BALANCE'
});
