class OutletService {
  static normalize(input) {
    const o = Object.assign({}, input);
    o['OUTLET_ID'] = safeString(o['OUTLET_ID']).trim();
    o['Outlet Name'] = titleCase(o['Outlet Name']);
    o['Beat'] = safeString(o['Beat']).trim();
    o['Route'] = safeString(o['Route']).trim();
    o['Owner'] = titleCase(o['Owner']);
    o['Phone'] = safeString(o['Phone']).replace(/[^0-9]/g, '').slice(-10);
    o['GSTIN'] = safeString(o['GSTIN']).trim().toUpperCase();
    o['Credit Limit'] = o['Credit Limit'] === undefined || o['Credit Limit'] === ''
      ? SettingsService.defaultCreditLimit()
      : round2(toNumber(o['Credit Limit']));
    return o;
  }

  static autoCode(seedId) {
    const n = toNumber(seedId) || Math.floor(Math.random() * 90000 + 10000);
    return `OUT${String(n).padStart(6, '0')}`;
  }

  static create(input) {
    const o = this.normalize(input);
    Validator.required(o['Outlet Name'], 'Outlet Name');
    Validator.gstin(o['GSTIN'], 'GSTIN');

    const repo = new OutletRepository();
    if (!o['OUTLET_ID']) o['OUTLET_ID'] = uuid();
    if (repo.findByPk(o['OUTLET_ID'])) throw new Error(`Duplicate OUTLET_ID: ${o['OUTLET_ID']}`);

    if (!o['Outlet Code']) o['Outlet Code'] = this.autoCode(o['OUTLET_ID']);
    if (repo.findByCode(o['Outlet Code'])) throw new Error(`Duplicate Outlet Code: ${o['Outlet Code']}`);

    o['Outstanding'] = 0;
    o['Status'] = o['Status'] || OUTLET_STATUS.ACTIVE;
    if (o['Status']) Validator.oneOf(o['Status'], Object.values(OUTLET_STATUS), 'Outlet Status');
    o['Created On'] = isoNow();
    o['Updated On'] = isoNow();

    repo.insert(o);
    Audit.log('OUTLET', 'CREATE', o['OUTLET_ID'], null, o);
    return o;
  }

  static update(input) {
    const o = this.normalize(input);
    Validator.required(o['OUTLET_ID'], 'OUTLET_ID');
    Validator.gstin(o['GSTIN'], 'GSTIN');

    const repo = new OutletRepository();
    const old = repo.findByPk(o['OUTLET_ID']);
    if (!old) throw new Error(`Outlet not found: ${o['OUTLET_ID']}`);

    delete o['Outstanding']; // derived from CUSTOMER_LEDGER only
    o['Created On'] = old['Created On'] || isoNow();
    o['Updated On'] = isoNow();

    repo.updateByPk(o['OUTLET_ID'], o);
    Audit.log('OUTLET', 'UPDATE', o['OUTLET_ID'], old, o);
    return repo.findByPk(o['OUTLET_ID']);
  }

  static delete(id) {
    const repo = new OutletRepository();
    const old = repo.findByPk(id);
    if (!old) throw new Error(`Outlet not found: ${id}`);
    const balance = LedgerService.customerBalance(id);
    if (balance !== 0) throw new Error(`Cannot delete: outlet has an outstanding balance of ₹${balance}. Settle it first.`);
    repo.deleteByPk(id);
    Audit.log('OUTLET', 'DELETE', id, old, null);
    return true;
  }

  static _withLive(row) {
    const outstanding = LedgerService.customerBalance(row['OUTLET_ID']);
    return Object.assign({}, row, {
      'Outstanding': outstanding,
      'Over Credit Limit': outstanding > toNumber(row['Credit Limit']) && toNumber(row['Credit Limit']) > 0
    });
  }

  static list(options = {}) {
    return new OutletRepository().list(options).map(r => this._withLive(r));
  }

  static get(id) {
    const row = new OutletRepository().findByPk(id);
    return row ? this._withLive(row) : null;
  }

  static beats() { return new OutletRepository().distinctBeats(); }
  static routes() { return new OutletRepository().distinctRoutes(); }

  /** Chapter 5/8: BLACKLISTED and CREDIT_HOLD outlets cannot take new credit sales. */
  static canSellOnCredit(outletId) {
    const o = new OutletRepository().findByPk(outletId);
    if (!o) return false;
    return ![OUTLET_STATUS.BLACKLISTED, OUTLET_STATUS.CREDIT_HOLD, OUTLET_STATUS.PERMANENT_CLOSED].includes(o['Status']);
  }

  static canSell(outletId) {
    const o = new OutletRepository().findByPk(outletId);
    if (!o) return false;
    return ![OUTLET_STATUS.BLACKLISTED, OUTLET_STATUS.PERMANENT_CLOSED].includes(o['Status']);
  }

  static topOutstanding(limit) {
    const rows = this.list().filter(r => toNumber(r['Outstanding']) > 0);
    rows.sort((a, b) => toNumber(b['Outstanding']) - toNumber(a['Outstanding']));
    return rows.slice(0, limit || 10);
  }
}
