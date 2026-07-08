class OutletRepository extends Repository {
  constructor() { super('MASTER_OUTLETS'); }

  findByOutletId(id) { return this.findByPk(id); }

  findByCode(code) {
    if (isBlank(code)) return null;
    return this.all().find(r => safeString(r['Outlet Code']).toUpperCase() === safeString(code).toUpperCase()) || null;
  }

  byBeat(beat) { return this.filter(r => safeString(r['Beat']) === safeString(beat)); }
  byRoute(route) { return this.filter(r => safeString(r['Route']) === safeString(route)); }

  search(keyword) {
    return super.search(keyword, ['OUTLET_ID', 'Outlet Code', 'Outlet Name', 'Beat', 'Route', 'Owner', 'Phone', 'Salesman']);
  }

  list(options = {}) {
    let rows = this.all();
    if (options.keyword) rows = this.search(options.keyword);
    if (options.beat) rows = rows.filter(r => safeString(r['Beat']) === safeString(options.beat));
    if (options.route) rows = rows.filter(r => safeString(r['Route']) === safeString(options.route));
    if (options.status) rows = rows.filter(r => safeString(r['Status']).toUpperCase() === safeString(options.status).toUpperCase());
    rows.sort((a, b) => safeString(a['Outlet Name']).localeCompare(safeString(b['Outlet Name'])));
    return rows;
  }

  distinctBeats() {
    return Array.from(new Set(this.all().map(r => safeString(r['Beat'])).filter(Boolean))).sort();
  }

  distinctRoutes() {
    return Array.from(new Set(this.all().map(r => safeString(r['Route'])).filter(Boolean))).sort();
  }
}
