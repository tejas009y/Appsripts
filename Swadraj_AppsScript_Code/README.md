# Swadraj Agencies — Distribution Management Platform
### Google Sheets + Apps Script (Free Tier), Complete Backend + Frontend

## What's in this package

- **`Swadraj_DMP_Database.xlsx`** — the database. 26 sheets: master data (Product,
  Outlet, Supplier, Vehicle, Warehouse, Standard Rate Card), transactional tables
  (Sales Order/Invoice, Purchase Order, Collections, Ledgers, Stock, Vehicle
  Sessions, Payroll), an Archive of your real May–June 2026 transactions, plus
  Audit Log, Document Counter, and Config.
- **`appscript/`** — 13 `.gs` files implementing Repository → Service → Controller
  → Api layering for every module.
- **`frontend/`** — 10 `.html` files: the single-page web app UI.

## Deploy in 4 steps

1. Upload `Swadraj_DMP_Database.xlsx` to Google Drive → right-click → **Open with
   → Google Sheets** (this converts it into a live Google Sheet — your database).
2. In that Sheet: **Extensions → Apps Script**. Delete the default `Code.gs` stub,
   then create each file in `appscript/` and `frontend/` by name (use **+ → Script**
   for `.gs` files, **+ → HTML** for `.html` files) and paste in the matching content.
3. **Deploy → New deployment → Web app**. Set *Execute as: Me*, *Who has access:
   Only myself* (matches your single-user requirement).
4. Open the deployment URL — that's your working app.

## What changed in this pass

**Standard Rate Card (new)** — one tax-inclusive standard rate per product,
derived from the **median real rate** in your actual May–June 2026 Tally
DayBook (8,965 real transaction lines). 94 of 139 products matched a real
rate directly; the other 45 (low-volume SKUs like BRU, Red Label) use an
estimated rate, clearly flagged in the `Rate_Source` column — search for
`ESTIMATED` in `Standard_Rate_Card` to find and correct them.

**Archive_Sales_Order (new)** — all 8,965 real May–June transaction lines,
kept as historical reference. The live `Sales_Order` / `Sales_Invoice` tables
start fresh from July — they are not mixed with the archive.

**Rate flow for new orders (July onward)** — creating a line item defaults its
rate to `Standard_Rate_Card` × the outlet's `Rate_Tier` multiplier
(Standard/Wholesale/Retail/Distributor). You can still override the rate
manually per line if needed.

**Printed documents show Net Rate, not the inclusive standard rate** — the
Billing screen and every invoice/order record display **Net Rate (excl. GST)
+ GST% + GST amount** as the primary figures. The tax-inclusive Standard Rate
is only the calculation input, matching your real Tally invoice format.

**Free items and discounts carry zero GST** — a line marked free contributes
₹0 to both the taxable value and GST; a discount reduces the taxable amount
*before* GST is calculated, never added back afterward. A free line can only
be added if the SKU has real, unused free stock earned from a supplier
scheme (`Purchase_Order_Item.Scheme_Type = 'Free Goods (Buy-Get-Free)'`) —
the Billing screen only shows the "mark as free" checkbox when eligible, and
shows exactly how many free cases remain.

**Free-tier performance** — `BaseRepository` (in `Core.gs`) memoizes each
sheet's parsed rows for the lifetime of one script execution. A single
`createInvoice()` call touches `Outlet_Master`, `Product_Master`, and
`Standard_Rate_Card` several times across different service methods; with
this cache each sheet is read from disk once per call, not repeatedly — this
keeps the app comfortably inside Apps Script's free-tier execution-time quota
even at 1,957 outlets and 139 products. The cache is invalidated automatically
on every write, so it can never serve stale data within a request.

## Verified against real data

The tax engine (`TaxEngine.gs`) reproduces **two independent real Swadraj
invoices exactly**:
- `SA/26-27/4197`: Grand Total ₹13,300.00 ✓
- `SA/26-27/4227`: Grand Total ₹1,943.00 ✓

GST rates (5% standard, 40% on aerated drinks) are confirmed by four real
supplier tax invoices captured this session (Bisleri International, Anmol
Agro Industries, Masti Beverages, Reliance Consumer Products/Campa) plus the
two invoices above.

## Compatibility check performed

Every `google.script.run` call in the frontend was cross-checked against a
real `api_*` function in the backend — one mismatch was found
(`api_getStockBalance` vs the actual `api_getWarehouseStock`) and fixed. All
`.gs` files pass a brace/parenthesis balance check.

## Known open items (flagged, not silently guessed)

- **Masti Beverages is Gujarat-registered (interstate)** — its purchases
  would technically use IGST. Per your instruction, IGST fields exist in the
  schema (`Total_IGST`, `IGST_Amount`) but are not required in the day-to-day
  billing UI, since your outbound billing is intra-state Maharashtra only.
- **45 products in Standard_Rate_Card use an estimated rate** (no real
  May–June transaction to derive from) — flagged via `Rate_Source =
  ESTIMATED_no_real_match`.
- **Supplier contact details** for Parle Agro and Sahyadri are unverified
  placeholders in `Supplier_Master` — real GSTINs are filled in for the other
  four suppliers from actual invoices seen this session.
- Given time constraints, the Purchase Order, Vehicle Session, and Payroll
  *creation* screens are not yet built in the frontend (their `api_*`
  backend functions exist and are ready — e.g. `api_createPurchaseOrder`,
  `api_openVehicleSession`, `api_processPayroll` — but there's no button/form
  for them yet). Billing, Dashboard, Inventory, Ledger have full read/write
  or full read screens. Happy to build these remaining forms next.


---

## Critical fix this session — Standard Rate Card was storing net rates mislabeled as inclusive

You caught a real bug by pointing out: **"Rate generated by Tally imports are
excluding tax (Net Rate). Standard rates are Including Tax."**

Checking this against the real invoice `SA/26-27/4227` confirmed it precisely:
the stored `Standard_Rate_Incl_Tax` for Appy Fizz 160ml was **264.29** — which
is exactly the invoice's printed **net** rate, not its inclusive rate
(370.01). The median rates I'd extracted from your Tally DayBook export were
net (excl. tax) all along, but I'd stored them directly as if already
tax-inclusive.

**Fixed**: `Standard_Rate_Card` now has two explicit columns —
`Standard_Rate_Net_Excl_Tax` (the authoritative value straight from Tally) and
`Standard_Rate_Incl_Tax` (correctly derived as `Net × (1 + GST%/100)`) — for
all 94 real DayBook-sourced rows. Re-verified against the same real invoice:
Appy Fizz 160ml now shows exactly **370.01**, matching the printed inclusive
rate to the paisa. The 45 estimated rows (MRP-based, no real Tally match)
were left as-is since MRP is inherently inclusive — their estimate was already
reasonable.

**No application logic changed** — the bug was entirely in the data, not the
calculation code, since `SalesModule.gs` was already reading from a column
named `Standard_Rate_Incl_Tax` and treating it correctly as inclusive; it was
the *values* underneath that were wrong. Re-ran the full tax engine against
the corrected rate for Appy Fizz 160ml and confirmed the round-trip: Standard
Rate 370.01 → taxable value 264.29 (exact match to the real invoice) → GST
₹105.72.

## Container state note

Between the previous two turns, the sandbox environment reset and lost the
Document Vault work (`DocVaultCore.gs`, `DocVaultUpload.gs`, `PageDocuments.html`,
and the 5 `DV_*` schema tables) — this is now fully rebuilt and re-verified
in this pass, on top of the rate card fix. Flagging this plainly rather than
silently re-doing the work without mention, since it's happened more than
once this session and you should know the file set can be fragile across
long gaps — recommend downloading and keeping your own copy of these files
once satisfied, rather than relying on this environment to persist them.
