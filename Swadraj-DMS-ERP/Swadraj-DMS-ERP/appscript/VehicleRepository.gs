class VehicleRepository extends Repository {
  constructor() { super('MASTER_VEHICLES'); }

  findByVehicleNo(no) {
    if (isBlank(no)) return null;
    return this.all().find(r => safeString(r['Vehicle No']).toUpperCase() === safeString(no).toUpperCase()) || null;
  }

  search(keyword) {
    return super.search(keyword, ['VEHICLE_ID', 'Vehicle No', 'Driver', 'Salesman', 'Route']);
  }

  list(options = {}) {
    let rows = this.all();
    if (options.keyword) rows = this.search(options.keyword);
    if (options.status) rows = rows.filter(r => safeString(r['Status']).toUpperCase() === safeString(options.status).toUpperCase());
    rows.sort((a, b) => safeString(a['Vehicle No']).localeCompare(safeString(b['Vehicle No'])));
    return rows;
  }
}
