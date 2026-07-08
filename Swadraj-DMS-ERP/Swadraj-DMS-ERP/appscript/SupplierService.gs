class SupplierService {
  static normalize(input) {
    const s = Object.assign({}, input);
    s['SUPPLIER_ID'] = safeString(s['SUPPLIER_ID']).trim();
    s['Supplier Name'] = titleCase(s['Supplier Name']);
    s['GSTIN'] = safeString(s['GSTIN']).trim().toUpperCase();
    s['PAN'] = safeString(s['PAN']).trim().toUpperCase();
    s['City'] = titleCase(s['City']);
    s['State'] = titleCase(s['State']);
    s['Credit Days'] = toNumber(s['Credit Days']);
    s['Budget Value'] = round2(toNumber(s['Budget Value']));
    return s;
  }

  static create(input) {
    const s = this.normalize(input);
    Validator.required(s['Supplier Name'], 'Supplier Name');
    Validator.gstin(s['GSTIN'], 'GSTIN');

    const repo = new SupplierRepository();
    if (!s['SUPPLIER_ID']) s['SUPPLIER_ID'] = `SUP-${uuid().substring(0, 8).toUpperCase()}`;
    if (repo.findByPk(s['SUPPLIER_ID'])) throw new Error(`Duplicate SUPPLIER_ID: ${s['SUPPLIER_ID']}`);
    if (s['GSTIN'] && repo.findByGstin(s['GSTIN'])) throw new Error(`A supplier with GSTIN ${s['GSTIN']} already exists`);

    s['Outstanding'] = 0;
    s['Status'] = s['Status'] || ENTITY_STATUS.ACTIVE;
    s['Created On'] = isoNow();
    s['Updated On'] = isoNow();

    repo.insert(s);
    Audit.log('SUPPLIER', 'CREATE', s['SUPPLIER_ID'], null, s);
    return s;
  }

  static update(input) {
    const s = this.normalize(input);
    Validator.required(s['SUPPLIER_ID'], 'SUPPLIER_ID');
    Validator.gstin(s['GSTIN'], 'GSTIN');

    const repo = new SupplierRepository();
    const old = repo.findByPk(s['SUPPLIER_ID']);
    if (!old) throw new Error(`Supplier not found: ${s['SUPPLIER_ID']}`);

    // Outstanding is derived from SUPPLIER_LEDGER, never edited directly from the form.
    delete s['Outstanding'];
    s['Created On'] = old['Created On'] || isoNow();
    s['Updated On'] = isoNow();

    repo.updateByPk(s['SUPPLIER_ID'], s);
    Audit.log('SUPPLIER', 'UPDATE', s['SUPPLIER_ID'], old, s);
    return repo.findByPk(s['SUPPLIER_ID']);
  }

  static delete(id) {
    const repo = new SupplierRepository();
    const old = repo.findByPk(id);
    if (!old) throw new Error(`Supplier not found: ${id}`);
    const balance = LedgerService.supplierBalance(id);
    if (balance !== 0) throw new Error(`Cannot delete: supplier has an outstanding balance of ₹${balance}. Settle it first.`);
    repo.deleteByPk(id);
    Audit.log('SUPPLIER', 'DELETE', id, old, null);
    return true;
  }

  static list(options = {}) {
    const rows = new SupplierRepository().list(options);
    return rows.map(r => Object.assign({}, r, { 'Outstanding': LedgerService.supplierBalance(r['SUPPLIER_ID']) }));
  }

  static get(id) {
    const row = new SupplierRepository().findByPk(id);
    if (!row) return null;
    return Object.assign({}, row, { 'Outstanding': LedgerService.supplierBalance(id) });
  }
}
