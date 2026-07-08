# Swadraj DMS ERP v3.1 — Setup Guide

## What changed from v3.0
- **No staging sheets.** All import now happens through the app's Setup page:
  products/rates are pre-embedded (one click), outlets import via direct
  CSV file upload from your browser in 100-row batches (no timeout risk).
- **Smart/fuzzy search** everywhere a product or outlet is picked. Type
  abbreviations like `"SM CH 10"` (Smoodh Chocolate, MRP ₹10) or
  `"af 160"` (Appy Fizz 160ml) or search outlets by partial beat/area
  names like `"akurdi"` or `"kri su"`.
- **Standard Rate (incl. GST)** drives every new bill. The receipt only
  ever shows Net Rate + CGST% + SGST% — never the inclusive rate — while
  the inclusive rate is what's actually used to derive it.
- **Free (scheme) items** carry their own GST line per GST Rule 28, and
  only appear on a bill when that line actually has free cases.
- **Archive tab** holds the May–Jun 2026 DayBook history completely
  separately from new (Jul 2026+) DMS bills, and is read-only.

## Install (5 minutes)

1. Open a blank Google Sheet → Extensions → Apps Script.
2. Delete the default `Code.gs`. Create each file below (File → New →
   Script file, or HTML file for the 3 under `html/`) and paste the
   matching content:
   ```
   00_Config.gs
   01_Schema.gs
   02_Core.gs
   03_Pricing_Fuzzy.gs
   04_Services.gs
   05_Api.gs
   06_SeedData.gs
   html/Index.html
   html/Styles.html
   html/AppLogic.html
   ```
3. Save. Reload the Google Sheet. A **🏭 Swadraj DMS** menu appears.
4. Deploy → New deployment → type "Web app" → Execute as **Me** →
   Who has access **Anyone with the link** (or your domain) → Deploy.
   Copy the web app URL.
5. Open the web app URL. Go to **⚙️ Setup & Import**:
   - Click **🌱 Seed Products & Rates** (139 SKUs + 46 standard rates,
     instant, embedded in the app — no file needed).
   - Under outlets, choose your `Outlet_Master_Clean.csv` file and click
     **📥 Import Outlets**. It streams in batches of 100 rows with a
     progress bar — all 1355 outlets import in a few seconds, entirely
     from the browser, no Apps Script execution-time limit risk.
   - To bring in the May–Jun DayBook history: paste your Tally
     "Sales Register" export into a new sheet tab named exactly
     `_DAYBOOK_RAW`, then click **📦 Import DayBook Archive**.
6. Go to **➕ New Sale Order** and start billing.

## Data model summary

| Sheet | Purpose | Editable? |
|---|---|---|
| `SKU_MASTER` | 139 products, GST%, MRP, pack size | Yes (via Setup re-run is safe — duplicates skipped) |
| `OUTLET_MASTER` | 1355 outlets from Bizom export | Yes |
| `STD_RATES` | Standard rate **incl. GST** per SKU (+ optional per-outlet override) | Yes, via Standard Rates page |
| `DAYBOOK_MAP` | Maps Tally product names → sku_code for archive import | System-managed |
| `SALES` / `SALE_ITEMS` | New bills, Jul 2026+ | System-managed (created only via New Sale Order) |
| `SALES_ARCHIVE` / `SALE_ITEMS_ARCHIVE` | May–Jun 2026 history from Tally | **Read-only** |
| `PAYMENTS` | Collection entries against bills or on-account | Yes, via Payments page |
| `PURCHASES` / `PURCHASE_ITEMS` | Supplier receipts | Yes, via Purchases page |
| `STOCK_LEDGER` | Signed running ledger — stock position is always derived from this, never stored separately | System-managed |

## GST logic (exact rules implemented)

- Every SKU has one authoritative `gst_percent` (5/12/40) in `SKU_MASTER`.
- Standard Rate is stored **inclusive** of GST — what the outlet pays per
  case, matching how DayBook rates were recorded in Tally.
- On sale: `net_rate = std_rate_incl / (1 + gst%/100)`, then
  `CGST% = SGST% = gst%/2`, applied to `qty_cases × net_rate`.
- **Free (scheme) cases**: GST is still charged on the same net rate ×
  free quantity (GST Rule 28 — free goods are not GST-exempt). This
  shows as a separate "Free Item GST" line and only appears when a line
  actually has `free_cases > 0`.
- The receipt/bill UI never displays the inclusive rate — only Net Rate,
  CGST%, SGST%, and the resulting amounts — even though the inclusive
  rate is what was used to derive everything.

## Self-test

Run **🏭 Swadraj DMS → 🧪 Run Self-Test** from the Sheet menu at any time.
It validates pricing math (5%/40% GST splits), free-item GST, fuzzy
search, and document numbering — 7/7 checks, no live data touched.
