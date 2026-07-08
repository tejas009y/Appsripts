class SupplierRepository extends Repository {
  constructor() { super('MASTER_SUPPLIERS'); }

  findBySupplierId(id) { return this.findByPk(id); }

  findByGstin(gstin) {
    if (isBlank(gstin)) return null;
    return this.all().find(r => safeString(r['GSTIN']).toUpperCase() === safeString(gstin).toUpperCase()) || null;
  }

  search(keyword) {
    return super.search(keyword, ['SUPPLIER_ID', 'Supplier Name', 'GSTIN', 'City', 'State', 'Contact Person', 'Phone']);
  }

  list(options = {}) {
    let rows = this.all();
    if (options.keyword) rows = this.search(options.keyword);
    if (options.status) rows = rows.filter(r => safeString(r['Status']).toUpperCase() === safeString(options.status).toUpperCase());
    rows.sort((a, b) => safeString(a['Supplier Name']).localeCompare(safeString(b['Supplier Name'])));
    return rows;
  }
}
