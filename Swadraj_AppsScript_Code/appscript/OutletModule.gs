/**
 * OutletModule.gs — Outlet_Master repository/service/api.
 * Territory hierarchy per Chapter 5: State -> District -> City -> Area -> Beat -> Route -> Outlet.
 * Outlet_Status vocabulary per Ch.5: Active, Temporarily Closed, Permanently Closed, Holiday,
 * Shifted, Under Renovation, Blacklisted, Credit Hold.
 */

const OutletRepository = {
  SHEET: 'Outlet_Master',

  all: function () { return BaseRepository.readActive(this.SHEET); },

  byRowUid: function (rowUid) { return BaseRepository.findByUid(this.SHEET, rowUid); },

  byCode: function (code) {
    return this.all().filter(function (o) { return o.Outlet_Code === code; })[0] || null;
  },

  update: function (rowUid, fields) {
    const row = BaseRepository.findByUid(this.SHEET, rowUid);
    if (!row) throw new Error('Outlet not found: ' + rowUid);
    BaseRepository.updateFields(this.SHEET, row._row, fields);
    return this.byRowUid(rowUid);
  },

  insert: function (obj) { return BaseRepository.insert(this.SHEET, 'OUT', obj); }
};

const OutletService = {

  list: function () { return OutletRepository.all(); },

  /**
   * Smart search — a query like "AJ PUN" matches initials of Beat/Area
   * ("Ajmera", "Punawale") the same way "SM CH 10" matches product
   * abbreviations. See smartSearchRows in Core.gs for the matching rules.
   */
  search: function (query) {
    const q = String(query || '').trim();
    const all = this.list();
    if (!q) return all.slice(0, 50);
    return smartSearchRows(all, q, ['Outlet_Name', 'Outlet_Code', 'Beat', 'Route', 'Area', 'Tally_Billing_Name']).slice(0, 50);
  },

  create: function (payload, user) {
    const errors = [];
    if (!payload.outletName) errors.push('Outlet name is required');
    if (errors.length) throw new Error(errors.join('; '));

    const obj = OutletRepository.insert({
      Outlet_Code: 'OUT' + new Date().getTime(),
      Outlet_Name: payload.outletName,
      Beat: payload.beat || 'Unassigned',
      Route: payload.route || payload.beat || 'Unassigned',
      Area: payload.area || '',
      State: 'Maharashtra',
      District: 'Pune',
      City: 'Pimpri-Chinchwad',
      Outlet_Type: payload.outletType || 'General Store',
      Channel: payload.channel || 'Retail',
      Mobile_Number: payload.mobileNumber || '',
      GSTN: payload.gstn || '',
      Credit_Limit: payload.creditLimit || getConfig('Default_Credit_Limit') || 5000,
      Rate_Tier: payload.rateTier || 'Standard',
      Outlet_Status: 'Active'
    });
    audit('Outlet', 'Create', obj.Row_UID, user, 'Created outlet ' + payload.outletName);
    return obj;
  },

  setStatus: function (rowUid, status, user) {
    const validStatuses = ['Active', 'Temporarily Closed', 'Permanently Closed', 'Holiday',
      'Shifted', 'Under Renovation', 'Blacklisted', 'Credit Hold'];
    if (validStatuses.indexOf(status) === -1) throw new Error('Invalid outlet status: ' + status);
    const updated = OutletRepository.update(rowUid, { Outlet_Status: status });
    audit('Outlet', 'StatusChange', rowUid, user, 'Status -> ' + status);
    return updated;
  }
};

function api_getOutlets() { return OutletService.list(); }
function api_searchOutlets(query) { return OutletService.search(query); }
function api_createOutlet(payload) { return OutletService.create(payload); }
function api_setOutletStatus(rowUid, status) { return OutletService.setStatus(rowUid, status); }
