class Repository {
  constructor(schemaKey) {
    this.schemaKey = schemaKey;
    this.schema = SCHEMA[schemaKey];
    if (!this.schema) throw new Error(`Unknown schema: ${schemaKey}`);
    this.sheet = DataSource.sheet(this.schema.sheet);
    this.headers = DataSource.headers(this.schema.sheet);
    this.headerIndex = this._buildHeaderIndex();
  }

  _buildHeaderIndex() {
    const map = {};
    this.headers.forEach((h, i) => (map[h] = i));
    return map;
  }

  _rowToObject(row) {
    const obj = {};
    this.headers.forEach((h, i) => (obj[h] = row[i]));
    return obj;
  }

  _objectToRow(obj) {
    return this.headers.map(h => (obj[h] !== undefined ? obj[h] : ''));
  }

  all() {
    const lastRow = this.sheet.getLastRow();
    if (lastRow < 2) return [];
    const values = this.sheet.getRange(2, 1, lastRow - 1, this.headers.length).getValues();
    return values.map(r => this._rowToObject(r));
  }

  count() {
    return Math.max(0, this.sheet.getLastRow() - 1);
  }

  findByPk(value) {
    const pk = this.schema.pk;
    return this.all().find(r => safeString(r[pk]) === safeString(value)) || null;
  }

  filter(predicateFn) {
    return this.all().filter(predicateFn);
  }

  insert(record) {
    const row = this._objectToRow(record);
    this.sheet.getRange(this.sheet.getLastRow() + 1, 1, 1, row.length).setValues([row]);
    return record;
  }

  /**
   * Writes many records in a single Range.setValues() call.
   * Used by bulk CSV import (Outlet/SKU masters) and any batch posting
   * so we don't pay one HTTP round-trip per row on 1,000+ row imports.
   */
  bulkInsert(records) {
    if (!records || !records.length) return [];
    const rows = records.map(r => this._objectToRow(r));
    this.sheet.getRange(this.sheet.getLastRow() + 1, 1, rows.length, this.headers.length).setValues(rows);
    return records;
  }

  updateByPk(value, patch) {
    const pk = this.schema.pk;
    const data = this.sheet.getDataRange().getValues();
    const pkIndex = this.headerIndex[pk];
    if (pkIndex === undefined) throw new Error(`Primary key column not found: ${pk}`);

    for (let i = 1; i < data.length; i++) {
      if (safeString(data[i][pkIndex]) === safeString(value)) {
        const current = this._rowToObject(data[i]);
        const updated = Object.assign({}, current, patch);
        const row = this._objectToRow(updated);
        this.sheet.getRange(i + 1, 1, 1, row.length).setValues([row]);
        return updated;
      }
    }
    throw new Error(`Record not found in ${this.schema.sheet}: ${value}`);
  }

  deleteByPk(value) {
    const pk = this.schema.pk;
    const data = this.sheet.getDataRange().getValues();
    const pkIndex = this.headerIndex[pk];
    for (let i = 1; i < data.length; i++) {
      if (safeString(data[i][pkIndex]) === safeString(value)) {
        this.sheet.deleteRow(i + 1);
        return true;
      }
    }
    return false;
  }

  search(query, fields = []) {
    const q = safeString(query).toLowerCase().trim();
    if (!q) return this.all();
    const searchable = fields.length ? fields : this.headers;
    return this.all().filter(row =>
      searchable.some(f => safeString(row[f]).toLowerCase().includes(q))
    );
  }
}
