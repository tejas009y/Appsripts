class Validator {
  static required(value, fieldName) {
    if (isBlank(value)) throw new Error(`${fieldName} is required`);
  }

  static positive(value, fieldName) {
    if (toNumber(value) <= 0) throw new Error(`${fieldName} must be greater than zero`);
  }

  static notNegative(value, fieldName) {
    if (toNumber(value) < 0) throw new Error(`${fieldName} cannot be negative`);
  }

  // FIX (Phase 2): the real product catalog uses 5%, 12% and 40% slabs
  // (post-2025 GST reform). The Phase-1 list of [0,5,12,18,28] would have
  // rejected every carbonated-drink SKU (40%) on save. Source of truth is
  // now the shared GST_SLABS constant in Constants.gs.
  static gst(value) {
    if (!GST_SLABS.includes(Number(value))) {
      throw new Error(`Invalid GST%: ${value}. Allowed: ${GST_SLABS.join(', ')}`);
    }
  }

  static oneOf(value, allowed, fieldName) {
    if (!allowed.map(String).includes(String(value))) {
      throw new Error(`Invalid ${fieldName}: ${value}. Allowed: ${allowed.join(', ')}`);
    }
  }

  static chequeStatus(value) {
    this.oneOf(String(value).toUpperCase(), Object.values(CHEQUE_STATUS), 'cheque status');
  }

  static gstin(value, fieldName) {
    if (isBlank(value)) return; // GSTIN optional for unregistered retailers
    const v = safeString(value).trim().toUpperCase();
    if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v)) {
      throw new Error(`${fieldName} does not look like a valid GSTIN: ${value}`);
    }
  }

  static dateNotFuture(value, fieldName) {
    if (isBlank(value)) return;
    const d = new Date(value);
    if (isNaN(d.getTime())) throw new Error(`${fieldName} is not a valid date`);
    const t = new Date();
    t.setHours(23, 59, 59, 999);
    if (d.getTime() > t.getTime()) throw new Error(`${fieldName} cannot be in the future`);
  }
}
