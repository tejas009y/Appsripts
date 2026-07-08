/**
 * NEW: enforces "free goods only exist where a scheme says they should".
 * A Sales line can only carry Free Cases/Free Pieces if the SKU has an
 * ACTIVE scheme covering today's date -- checked here on the backend (not
 * just hidden in the UI) so no line can sneak free stock out without one.
 */
class SchemeService {
  static _repo() { return new Repository('SCHEME_MASTER'); }

  static activeForSku(skuId, onDate) {
    const d = onDate ? new Date(onDate) : new Date();
    return this._repo().filter(r => {
      if (safeString(r['SKU_ID']) !== safeString(skuId)) return false;
      if (safeString(r['Status']).toUpperCase() !== ENTITY_STATUS.ACTIVE) return false;
      const from = r['Valid From'] ? new Date(r['Valid From']) : null;
      const to = r['Valid To'] ? new Date(r['Valid To']) : null;
      if (from && d < from) return false;
      if (to && d > to) return false;
      return true;
    })[0] || null;
  }

  static hasActiveScheme(skuId, onDate) { return !!this.activeForSku(skuId, onDate); }

  /** Max free cases a scheme entitles for a given ordered case quantity (floor of trigger ratio). */
  static maxFreeCasesFor(skuId, orderedCases, onDate) {
    const scheme = this.activeForSku(skuId, onDate);
    if (!scheme) return 0;
    const trigger = toNumber(scheme['Buy Trigger (Cases)']);
    const free = toNumber(scheme['Free Qty (Cases)']);
    if (trigger <= 0) return 0;
    return Math.floor(toNumber(orderedCases) / trigger) * free;
  }

  static list(options = {}) {
    let rows = this._repo().all();
    if (options.skuId) rows = rows.filter(r => safeString(r['SKU_ID']) === safeString(options.skuId));
    if (options.status) rows = rows.filter(r => safeString(r['Status']).toUpperCase() === safeString(options.status).toUpperCase());
    return rows;
  }

  static create(input) {
    Validator.required(input['SKU_ID'], 'SKU_ID');
    Validator.required(input['Scheme Name'], 'Scheme Name');
    Validator.positive(input['Buy Trigger (Cases)'], 'Buy Trigger (Cases)');
    Validator.positive(input['Free Qty (Cases)'], 'Free Qty (Cases)');
    if (!ProductService.getBySkuId(input['SKU_ID'])) throw new Error('Unknown SKU_ID: ' + input['SKU_ID']);

    const row = Object.assign({}, input, {
      'SCHEME_ID': 'SCH-' + uuid().substring(0, 8).toUpperCase(),
      'Buy Trigger (Cases)': toNumber(input['Buy Trigger (Cases)']),
      'Free Qty (Cases)': toNumber(input['Free Qty (Cases)']),
      'Status': input['Status'] || ENTITY_STATUS.ACTIVE,
      'Created On': isoNow(), 'Updated On': isoNow()
    });
    this._repo().insert(row);
    Audit.log('SCHEME', 'CREATE', row['SCHEME_ID'], null, row);
    return row;
  }

  static update(input) {
    Validator.required(input['SCHEME_ID'], 'SCHEME_ID');
    const repo = this._repo();
    const old = repo.findByPk(input['SCHEME_ID']);
    if (!old) throw new Error('Scheme not found: ' + input['SCHEME_ID']);
    const patch = Object.assign({}, input, { 'Updated On': isoNow() });
    repo.updateByPk(input['SCHEME_ID'], patch);
    Audit.log('SCHEME', 'UPDATE', input['SCHEME_ID'], old, patch);
    return repo.findByPk(input['SCHEME_ID']);
  }

  static delete(id) {
    const repo = this._repo();
    const old = repo.findByPk(id);
    if (!old) throw new Error('Scheme not found: ' + id);
    repo.deleteByPk(id);
    Audit.log('SCHEME', 'DELETE', id, old, null);
    return true;
  }
}
