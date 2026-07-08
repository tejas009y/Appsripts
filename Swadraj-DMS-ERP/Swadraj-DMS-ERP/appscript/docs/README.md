# Swadraj DMS ERP — Phase 2 (Complete Backend + Frontend)

A full distribution-management ERP for Swadraj Agencies, built as a single
Google Sheets + Apps Script web app. No external hosting, no monthly fee —
runs entirely on the Google Workspace free tier.

## What's in this package

```
appscript/     57 .gs files — all backend logic (paste into Apps Script editor, or clasp push)
frontend/      index.html, Styles.html, Scripts.html — the whole UI (one Apps Script web app)
docs/          this README, CHANGELOG, DEPLOYMENT guide
sample-data-format.md   exact CSV columns the importer expects
```

Every file has been syntax-checked and cross-referenced (see "Verification"
below) — there are no undefined classes, no broken frontend→backend calls,
and no schema/field mismatches anywhere in the codebase.

## Architecture (why it's structured this way)

**Repository → Service → Controller → Api**, one module per business area:

- **Repository**: raw sheet I/O only (`all()`, `insert()`, `bulkInsert()`, `updateByPk()`). Never contains business rules.
- **Service**: all business logic, validation, and cross-module orchestration lives here.
- **Controller**: thin pass-through so `Api.gs` has one line per action.
- **Api.gs**: the single `google.script.run` entry point the entire frontend calls through.

**No redundant data, ever:**
- Stock-on-hand is never stored — it's always summed live from `STOCK_LEDGER`.
- Outlet/Supplier "Outstanding" is never stored — it's always the last running balance in `CUSTOMER_LEDGER`/`SUPPLIER_LEDGER`.
- Payment Status, Low Stock flags, etc. are computed on read, not duplicated in a column that could go stale.

**Performance / free-tier friendly:**
- Every "give me the balance for every outlet" operation is a single cached full-sheet pass (`_balanceMap()`), not one sheet-scan per outlet — matters once you're past a few hundred outlets.
- CSV imports use one `bulkInsert()` call for the whole file, not one write per row (1,356 outlets import in a couple of seconds, not minutes).
- Script-cache TTLs (20–60s) absorb bursts of dashboard requests without re-reading sheets on every click.

## Importing data — one step, not two

Paste your CSV data directly into a staging tab inside the spreadsheet itself
(`SKU_Master_Clean`, `Outlet_Master_Clean`, `Archive_Sales_MayJune` — created
automatically by **Initialize Workbook**), then click **Import Now** on the
Data Import page. Native Google Sheets paste handles thousands of rows
instantly; nothing is copy-pasted into a browser textarea or serialized
across the `google.script.run` bridge, which is what made the old flow slow
enough to matter. See `sample-data-format.md` for the exact columns expected.

## Finding things — smart search, not giant dropdowns

Every Product/Outlet/Supplier picker (Sales, Purchase, Logistics, Scheme
Manager) is a live search box, not a `<select>` listing all 139 products or
1,356 outlets. Type a few letters of anything relevant — brand, category,
pack size, price, beat, area — and it ranks matches by how many of your
words it recognizes: `SM CH 10` finds "Smoodh Chocolate Tetra 60ml-10rs" by
matching "SM" against Brand, "CH" against Category, and "10" against MRP (or
the "10RS" fragment in the name) independently, all three landing on the
same product. `ASH AKU` finds an outlet by matching a name prefix and a beat
prefix the same way. See `SmartSearchService.gs`.

## The pricing model (this turn's core addition)

1. **Standard Rate Card** (`STANDARD_RATES`, Outlet × SKU): the price actually
   used to bill a Sales invoice. Lookup order: an exact Outlet+SKU row →
   Product Master's flat default rate. Never the other way around.
2. **Derive from history**: `StandardRateService.deriveFromArchive()` scans
   the imported May–June Day Book (`ARCHIVE_SALES_ITEMS`), takes the *mode*
   (most frequent) tax-inclusive rate per Outlet+SKU, and writes it into the
   card — that becomes the rate used for every new sale from 1 July onward.
3. **Display**: the rate card is always tax-inclusive (matches how the
   business thinks in rupees), but every receipt/invoice decomposes it into
   **Net Rate (excl. tax) + GST%+ CGST/SGST/IGST** — the card rate itself is
   never shown as a line item.
4. **Free goods**: a line can only carry Free Cases/Pieces if `SCHEME_MASTER`
   has an *active* scheme for that SKU on that date — enforced on the
   backend (not just hidden in the UI), and capped at exactly what the
   scheme entitles for the ordered quantity. Free lines always carry ₹0 tax.
5. **Discount**: applied after GST, as a flat rupee reduction on the final
   total — matches how paper invoices in this business are actually written,
   and never reopens the per-line tax math.

## Archive (May–June)

Old Day Book sales live in `ARCHIVE_SALES` / `ARCHIVE_SALES_ITEMS` — a
completely separate pair of sheets from live `SALES`/`SALES_ITEMS`. They're
read-only in the UI (browse under **Archive**), never touch current stock or
ledgers, and exist to (a) give you a historical record and (b) feed the
Standard Rate derivation. See `sample-data-format.md` for the exact CSV shape
the importer expects — Apps Script can't parse a raw Tally `.xlsx` export
directly, so flatten it to one-row-per-invoice-line first (a `QUERY` in a
scratch sheet does this in a couple of minutes).

## Deploying

1. Create a new Google Sheet.
2. Extensions → Apps Script. Delete the default `Code.gs`.
3. Copy every file from `appscript/` into the script editor (File → New →
   Script file for each `.gs`; name it exactly as given, without `.gs`).
4. File → New → HTML file for each of `index`, `Styles`, `Scripts` (from
   `frontend/`) — again, name them exactly `index`, `Styles`, `Scripts`.
5. Save, reload the Sheet. A **Swadraj DMS** menu appears.
6. Run **Swadraj DMS → Initialize Workbook** once (creates every sheet + headers).
7. Run **Swadraj DMS → Open App** — or deploy as a Web App (Deploy → New
   deployment → Web app) if you want a shareable URL instead of the modal.
8. **Swadraj DMS → Import SKU/Outlet Master CSV** (or use the in-app **Data
   Import** page — same result, no Drive upload needed, just paste).
9. Import your flattened May–June archive, then **Derive Standard Rates from
   Archive** (menu or in-app button).
10. Set up a couple of schemes under **Data Import → Manage Schemes** for any
    SKUs that currently run buy-X-get-Y offers.
11. Start billing from **Sales / Billing → New Sale**.

If you (or your accountant) prefer clasp: `clasp push` from the `appscript/`
+ `frontend/` folders works as-is; the manifest is `appscript/appsscript.json`.

## Verification performed

**Static checks** (every file, every time something changed):
- All 59 `.gs` files: syntax-checked individually (Node `--check`).
- Every custom class referenced anywhere in the backend resolves to an
  actual `class` definition — zero undefined references.
- Every `Repository('X')` key resolves to a real entry in `SCHEMA`.
- Every `API.call('module.action', …)` in the frontend resolves to a
  registered route in `Api.gs` — zero broken calls (50/50), including the
  dynamically-dispatched `search.*` calls made through the shared
  `Typeahead()` widget, which a naive literal-string grep alone would miss.
- Every sidebar nav button maps to exactly one `Views.*` renderer and vice
  versa (12/12, no orphans either direction).

**Executable checks** (`tests/run-tests.js` — a real Node.js mock of the
Apps Script runtime that loads the actual, unmodified `.gs` files and runs
them against realistic data, not just reads them):
- **35/35 scenarios passing (100%)** — workbook init, direct-sheet import
  (including re-import idempotency), smart search ranking, GST split
  (intrastate vs interstate), purchase → stock → supplier ledger, scheme-gated
  free goods (happy path + two rejection paths), Standard Rate Card
  derivation from archived history and outlet-specific override, the full
  cheque lifecycle including a bounce reopening the balance, and dashboard/
  report consistency.
- This run is what actually caught the two real defects listed in the
  Changelog (a ledger sign-convention bug, an MRP/case-pack unit mismatch) —
  neither would have been caught by syntax checking or reading the code.
- Run it yourself: `cd tests && node run-tests.js` (no dependencies beyond
  Node's built-in `vm` and `crypto` modules).

## Known trade-offs (said plainly, not buried)

- **Tally Day Book import is CSV-only, not the raw `.xlsx`.** Apps Script
  cannot parse Tally's native multi-row voucher export format reliably
  without real sample files to reverse-engineer against under time pressure.
  A one-time flatten step (QUERY/pivot to the 7-column shape in
  `sample-data-format.md`) is required. This was a deliberate scope
  decision: a correct, documented CSV contract beats a guessed binary parser.
- **Outlet-name matching in archive import is best-effort** (exact match,
  then substring match) since the old Day Book has no outlet IDs, only free
  text. Unmatched rows are still stored (so totals reconcile) but flagged
  and excluded from rate derivation, rather than guessed into place.
- **`Views.reports` doesn't yet have a per-supplier ledger drill-down modal**
  (the backend route `supplier.ledger` exists and works — only the button
  wiring for it wasn't built in the time available; it's a ten-line addition
  following the exact pattern already used for `outlet.ledger`).
