# Changelog

## Phase 3 (this delivery)

**Removed the 2-step CSV-paste import flow entirely.** The old flow (copy
CSV → paste into a browser `<textarea>` → click Import) serialized the whole
file as a giant string across the `google.script.run` bridge and rendered it
in a sandboxed modal `<textarea>` — genuinely slow for 1,000+ row files, and
the actual source of the "exceeding time limit" problem. Replaced with:

- `ImportService.sheetToRecords()`: reads a staging tab (`SKU_Master_Clean`,
  `Outlet_Master_Clean`, `Archive_Sales_MayJune`) directly via
  `SpreadsheetApp` in one `getValues()` call. Paste your CSV straight into
  that tab with native Sheets paste (instant, no size limit), click **Import
  Now** — zero text ever crosses the browser↔script bridge.
- `WorkbookInitializer` now provisions those three staging tabs automatically
  (with a header hint row) and never touches them again if they already hold data.
- The CSV-text entry points (`importSkuCsv`, `importOutletCsv`,
  `importArchiveSalesCsv`) still exist server-side for the Drive-file-driven
  menu import (a genuinely different, already-one-step flow) — but both paths
  now share one processing core (`_processSkuRecords`, `_processOutletRecords`,
  `_processArchiveRecords`), eliminating what used to be two near-duplicate
  copies of the same validation/upsert logic.

**Smart search ("OCR-style" matching), replacing every giant `<select>`.**
`SmartSearchService` tokenizes a query and matches each token as a prefix
against a weighted set of fields — e.g. "SM CH 10" against a product named
"Smoodh Chocolate Tetra 60ml-10rs" hits Brand ("Smoodh"), Category
("Chocolate"), and MRP/the "10RS" word in the name independently, so it
outranks anything matching only one field. Same approach for outlets
(Name/Beat/Route) and suppliers. A reusable `Typeahead()` frontend widget
replaced every native `<select>` that used to list all 139 products or all
1,356 outlets as DOM options — Sales, Purchase, Logistics, and Scheme
Manager all search live instead.

**Bugs found and fixed by actually executing the code (not just reading it):**
Built `tests/` — a real Node.js mock of the Apps Script runtime
(`SpreadsheetApp`/`CacheService`/`PropertiesService`/`Utilities`) that loads
the unmodified `.gs` files into a `vm` context and runs them against
realistic data. This caught two genuine defects static analysis had missed:
- `PurchaseService` posted a purchase invoice's supplier-ledger entry with
  Debit/Credit swapped relative to how `LedgerService`'s balance formula
  works, so a growing payable showed as a *negative* balance. Fixed at all
  three call sites (invoice, receipt-time payment, later `recordPayment`).
- The SKU CSV importer's placeholder rate formula (`mrp * 0.82`) treated a
  per-piece MRP as if it were already a per-case rate, pricing every
  freshly-imported SKU roughly `case_pack` times too cheap until its first
  real purchase invoice corrected it. Fixed to `mrp * case_pack * 0.82`.

It also caught two bugs in the test harness itself (arguments not crossing
the `vm` boundary correctly, a closure-scope reference inside an isolated
context) — both fixed before trusting any result from it. Final run: **35/35
scenarios passing (100%)**, covering GST split (intrastate/interstate),
scheme-gated free goods (both the happy path and two rejection paths),
Standard Rate Card derivation and outlet-specific override, the full cheque
lifecycle including a bounce reopening the balance, and dashboard/report
consistency.

**Also fixed:** a `Views.importData` edit from earlier in this session had
silently not applied (the HTML markup was replaced but the event-listener
code below it still referenced removed textareas and renamed API routes) —
caught by the final automated frontend/backend route cross-check, not by
re-reading the file, and fixed with a complete, verified replacement.

## Phase 2 (prior delivery)

**New modules:** Supplier Master, Outlet Master, Vehicle Master, Purchase,
Sales, Payments, Cheques, Logistics (load-out/load-in), Dashboard, Reports,
CSV Import, Scheme Master, Standard Rate Card, Archive (May–June).

**Schema additions:** `MASTER_SUPPLIERS`, `MASTER_OUTLETS`, `MASTER_VEHICLES`,
`PURCHASE`(+`_ITEMS`), `SALES`(+`_ITEMS`), `PAYMENTS`, `CHEQUES`,
`STOCK_LEDGER`, `CUSTOMER_LEDGER`, `SUPPLIER_LEDGER`, `DAYBOOK`, `SETTINGS`,
`IMPORT_LOG`, `SCHEME_MASTER`, `STANDARD_RATES`, `ARCHIVE_SALES`(+`_ITEMS`).

**Fixes to Phase-1 code carried forward:**
- `Validator.gst()` allowed only `[0,5,12,18,28]`, which would have rejected
  every 40%-GST carbonated-drink SKU in the real catalog. Now sources from
  `GST_SLABS = [0,5,12,18,28,40]`.
- `Repository.search('')` returned `[]` instead of "everything" — wrong
  default for a search box. Now returns `all()` on empty query.
- Added `Repository.bulkInsert()` / `count()` — the 1-row-per-call original
  `insert()` would have made a 1,356-row outlet import painfully slow.

**Pricing model rework (this turn's specific ask):**
- Sales pricing now resolves through `StandardRateService` (Outlet × SKU
  card, derived from the historical Day Book) instead of a single flat
  Product Master rate.
- Free Cases/Pieces are now backend-validated against `SchemeService`
  (must have an active scheme; capped at what it entitles) — previously
  free quantity had no such gate at all.
- Receipts now explicitly decompose the card's tax-inclusive rate into
  Net Rate + GST, and never show free lines as anything but ₹0.
- `SalesService`'s old behavior of silently overwriting the Product Master's
  shared default rate with whatever a single invoice charged was removed —
  that would have let one outlet's card price leak into every other
  outlet's fallback price. Master default rate now only changes on an
  explicit `MANUAL_OVERRIDE`.

**Performance rework:**
- `LedgerService` and `StockLedgerService` moved from "loop every
  outlet/vehicle and re-filter the whole ledger sheet" (O(n) sheet scans per
  dashboard render) to a single cached full-sheet pass per read (O(1) map
  lookups after that first pass). This is the difference between the
  Dashboard being fast and it timing out once the ledgers have a few
  thousand rows.

**Frontend additions:** Purchase, Sales (with scheme-aware line editor +
receipt), Logistics, Finance (cheque lifecycle), Reports, Data Import (CSV
paste + Standard Rate derivation + Scheme manager), Archive browse — on top
of the Phase-1 Products page and this delivery's Dashboard/Suppliers/
Outlets/Vehicles.

**Bugs caught and fixed during this delivery's own verification pass:**
- A missing `</script>` closing tag after the very first script block in
  `Scripts.html` silently nested all 12 subsequent blocks inside it —
  caught by an automated tag-balance check, not manual reading.
- The free-goods scheme cap only checked `Free Cases`, letting `Free Pieces`
  bypass the entitlement limit entirely — caught by re-reading the
  validation logic against the stated requirement, fixed before shipping.
- Stray leftover files from an unrelated earlier session
  (`WarehouseService.gs`, `VehicleSessionService.gs`, referencing a
  `MASTER_WAREHOUSES` schema that doesn't exist in this design) were found
  in the working directory and removed before packaging.

## Phase 1 (prior session, reproduced here for a complete deployable package)

Product Master (full CRUD, GST-aware pricing engine, SKU auto-generation),
core infrastructure (Repository/Schema/Validator/Audit/DocumentNumberService/
Cache/WorkbookInitializer), and the dark-themed app shell.
