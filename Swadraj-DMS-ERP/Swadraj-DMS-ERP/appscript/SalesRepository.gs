class SalesRepository extends Repository {
  constructor() { super('SALES'); }

  list(options = {}) {
    let rows = this.all();
    if (options.outletId) rows = rows.filter(r => safeString(r['Outlet ID']) === safeString(options.outletId));
    if (options.vehicleNo) rows = rows.filter(r => safeString(r['Vehicle No']) === safeString(options.vehicleNo));
    if (options.route) rows = rows.filter(r => safeString(r['Route']) === safeString(options.route));
    if (options.status) rows = rows.filter(r => safeString(r['Status']).toUpperCase() === safeString(options.status).toUpperCase());
    if (options.fromDate) rows = rows.filter(r => new Date(r['Sales Date']) >= new Date(options.fromDate));
    if (options.toDate) rows = rows.filter(r => new Date(r['Sales Date']) <= new Date(options.toDate));
    rows.sort((a, b) => new Date(b['Sales Date']) - new Date(a['Sales Date']));
    return rows;
  }
}

class SalesItemsRepository extends Repository {
  constructor() { super('SALES_ITEMS'); }
  forSale(salesId) { return this.filter(r => safeString(r['SALES_ID']) === safeString(salesId)); }
}
