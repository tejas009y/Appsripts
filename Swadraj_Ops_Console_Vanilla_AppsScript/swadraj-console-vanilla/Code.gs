/**
 * Code.gs
 * ---------------------------------------------------------------------------
 * Entry point for the Ops Console web app. No doGet/HtmlService/API layer
 * existed yet in the Module 001+ backend dump you shared — it's schema,
 * repository, and business-logic code (Repository → Service → Controller →
 * apiXxx, per Module 008–014) with no frontend attached. This file is the
 * missing entry point, following that same layered naming convention.
 * ---------------------------------------------------------------------------
 */

function doGet(e) {
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('Swadraj Ops Console')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * ---------------------------------------------------------------------------
 * STUBS BELOW — honestly not wired to your real data yet.
 *
 * Your Module 001-090 dump has Repository, SheetRepository, and
 * WorkbookInitializer classes I don't have full visibility into (exact
 * column names beyond what MODULE 003/005 showed, exact SheetRepository
 * query methods, etc.) — guessing at those would risk exactly the kind of
 * unverified assumption your brief asks me not to make.
 *
 * Each function below returns data shaped EXACTLY like what the frontend
 * already expects (matching JavaScript.html's `DATA` object), so wiring
 * the real thing later is a pure implementation swap — nothing in
 * Index.html/Stylesheet.html/JavaScript.html needs to change.
 *
 * The real implementation almost certainly wants to follow your own
 * established pattern from MODULE 008-014:
 *   XxxRepository extends Repository  →  XxxService  →  apiGetXxx()
 * using DASHBOARD_SUMMARY / MASTER_VEHICLE_STOCK / MASTER_BEATS /
 * VEHICLE_SESSION directly (their schemas are already in your Module 003
 * registry) rather than anything invented here.
 * ---------------------------------------------------------------------------
 */

/** @return {Object} Shape matching the DASHBOARD_SUMMARY row for today. */
function apiGetDashboardSummary() {
  // TODO(wire-backend): read the latest DASHBOARD_SUMMARY row via your
  // existing Repository/SheetRepository layer instead of returning this.
  throw new Error('apiGetDashboardSummary is a stub — see Code.gs comment block.');
}

/** @return {Array<Object>} Rows matching MASTER_VEHICLE_STOCK. */
function apiGetVehicleStock() {
  // TODO(wire-backend): likely VehicleStockRepository.findAll() or similar,
  // following the ProductRepository pattern from MODULE 009.
  throw new Error('apiGetVehicleStock is a stub — see Code.gs comment block.');
}

/** @return {Array<Object>} Rows matching MASTER_BEATS. */
function apiGetBeats() {
  throw new Error('apiGetBeats is a stub — see Code.gs comment block.');
}

/** @return {Array<Object>} Rows matching VEHICLE_SESSION. */
function apiGetVehicleSessions() {
  throw new Error('apiGetVehicleSessions is a stub — see Code.gs comment block.');
}
