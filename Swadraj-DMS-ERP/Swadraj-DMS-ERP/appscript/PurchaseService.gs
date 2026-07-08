/**
 * NEW in Phase 2.
 *
 * One Purchase call does five things atomically (as atomically as Apps Script
 * allows -- see note at the bottom on partial-failure handling):
 *   1. Validate + price every line (GstEngine decides CGST+SGST vs IGST from
 *      the supplier's GSTIN, not a hardcoded assumption).
 *   2. Post paid + free quantities to StockLedgerService (warehouse +qty).
 *   3. Refresh Product Master's Landing Rate / Last Purchase Date when this
 *      invoice's rate differs from what's on file (rate history lives in
 *      PURCHASE_ITEMS; Product Master only ever holds the *current* rate --
 *      no redundant duplicate rate storage).
 *   4. Post one SUPPLIER_LEDGER credit for the full invoice, and a second
 *      debit if any amount was paid at the counter on receipt.
 *   5. Write the PURCHASE + PURCHASE_ITEMS rows.
 */
class PurchaseService {
  static _priceLine(item, supplierGstin) {
    const product = ProductService.getBySkuId(item['SKU_ID']);
    if (!product) throw new Error('Unknown SKU_ID on purchase line: ' + item['SKU_ID']);

    const unitsPerCase = toNumber(product['Units/Case']) || 1;
    const paidPieces = toNumber(item['Cases']) * unitsPerCase + toNumber(item['Pieces']);
    const freePieces = toNumber(item['Free Cases']) * unitsPerCase + toNumber(item['Free Pieces']);
    Validator.positive(paidPieces, 'Purchased quantity for ' + item['SKU_ID']);

    const landingRate = item['Landing Rate (Including Tax)'] !== undefined && item['Landing Rate (Including Tax)'] !== ''
      ? round2(toNumber(item['Landing Rate (Including Tax)'])) : round2(toNumber(product['Landing Rate (Including Tax)']));
    const gstPercent = item['GST%'] !== undefined && item['GST%'] !== '' ? toNumber(item['GST%']) : toNumber(product['GST%']);
    Validator.gst(gstPercent);

    const perPieceRate = landingRate / unitsPerCase;
    const lineInclusive = round2(perPieceRate * paidPieces);
    const split = GstEngine.splitInclusive(lineInclusive, gstPercent, supplierGstin);

    return {
      product, unitsPerCase, paidPieces, freePieces, landingRate, gstPercent, perPieceRate, split,
      row: {
        'PURCHASE_ITEM_ID': uuid(), 'SKU_ID': item['SKU_ID'], 'Product Name': product['Product Name'],
        'Cases': toNumber(item['Cases']), 'Pieces': toNumber(item['Pieces']),
        'Free Cases': toNumber(item['Free Cases']), 'Free Pieces': toNumber(item['Free Pieces']),
        'Landing Rate (Including Tax)': landingRate, 'GST%': gstPercent,
        'Net Rate (Excluding Tax)': round2(split.taxable / paidPieces * unitsPerCase),
        'Line Tax': split.totalTax, 'Line Total': split.totalWithTax, 'Created On': isoNow()
      }
    };
  }

  static create(input) {
    Validator.required(input['Supplier ID'], 'Supplier ID');
    Validator.required(input['Supplier Invoice No'], 'Supplier Invoice No');
    Validator.required(input['Invoice Date'], 'Invoice Date');
    if (!input.items || !input.items.length) throw new Error('Add at least one item to the purchase');

    const supplier = new SupplierRepository().findByPk(input['Supplier ID']);
    if (!supplier) throw new Error('Supplier not found: ' + input['Supplier ID']);

    if (new PurchaseRepository().findByInvoiceNo(input['Supplier ID'], input['Supplier Invoice No'])) {
      throw new Error('This supplier invoice number has already been recorded: ' + input['Supplier Invoice No']);
    }

    const priced = input.items.map(it => this._priceLine(it, supplier['GSTIN']));

    const purchaseId = DocumentNumberService.next('PUR');
    let gross = 0, cgst = 0, sgst = 0, igst = 0, gstAmount = 0;
    priced.forEach(p => {
      gross += p.split.taxable;
      cgst += p.split.cgst; sgst += p.split.sgst; igst += p.split.igst;
      gstAmount += p.split.totalTax;
    });
    gross = round2(gross); cgst = round2(cgst); sgst = round2(sgst); igst = round2(igst); gstAmount = round2(gstAmount);
    const netAmount = round2(gross + gstAmount);
    const paidAmount = round2(toNumber(input['Paid Amount']));
    if (paidAmount > netAmount) throw new Error('Paid Amount cannot exceed the invoice Net Amount');
    const balanceAmount = round2(netAmount - paidAmount);

    // --- 1. stock: paid units + free units, warehouse only ---
    priced.forEach(p => {
      StockLedgerService.post({
        'SKU_ID': p.product['SKU_ID'], 'Location Type': 'WAREHOUSE', 'Movement Type': STOCK_MOVEMENT.PURCHASE,
        'Qty Pieces': p.paidPieces, 'Unit Value': p.perPieceRate, 'Document Type': DOC_TYPES.PURCHASE,
        'Document No': purchaseId, 'Movement Date': input['Received Date'] || input['Invoice Date']
      });
      if (p.freePieces > 0) {
        StockLedgerService.post({
          'SKU_ID': p.product['SKU_ID'], 'Location Type': 'WAREHOUSE', 'Movement Type': STOCK_MOVEMENT.FREE_PURCHASE,
          'Qty Pieces': p.freePieces, 'Unit Value': 0, 'Document Type': DOC_TYPES.PURCHASE,
          'Document No': purchaseId, 'Movement Date': input['Received Date'] || input['Invoice Date']
        });
      }
    });

    // --- 2. refresh Product Master's current rate (not a history log -- PURCHASE_ITEMS is the history) ---
    priced.forEach(p => {
      if (round2(toNumber(p.product['Landing Rate (Including Tax)'])) !== p.landingRate) {
        ProductService.update(Object.assign({}, p.product, {
          'Landing Rate (Including Tax)': p.landingRate, 'GST%': p.gstPercent, 'Rate Source': 'PURCHASE:' + purchaseId,
          'Last Purchase Date': input['Invoice Date']
        }));
      } else if (p.product['Last Purchase Date'] !== input['Invoice Date']) {
        ProductService.update(Object.assign({}, p.product, { 'Last Purchase Date': input['Invoice Date'] }));
      }
    });

    // --- 3. supplier ledger: invoice increases what we owe (debit), any counter payment reduces it (credit).
    //        LedgerService's balance formula is uniformly "last + debit - credit" for both ledgers, so here
    //        (unlike textbook accounts-payable bookkeeping) Debit means "this event increases the tracked
    //        balance" -- keeping one formula and one mental model across Customer and Supplier ledgers. ---
    LedgerService.postSupplier({
      supplierId: input['Supplier ID'], docType: LEDGER_DOC_TYPES.PURCHASE_INVOICE, docNo: purchaseId,
      docDate: input['Invoice Date'], debit: netAmount, credit: 0, reference: input['Supplier Invoice No']
    });
    if (paidAmount > 0) {
      LedgerService.postSupplier({
        supplierId: input['Supplier ID'], docType: LEDGER_DOC_TYPES.PAYMENT_OUT, docNo: purchaseId,
        docDate: input['Invoice Date'], debit: 0, credit: paidAmount,
        reference: (input['Payment Mode'] || 'CASH') + ' paid on receipt'
      });
    }

    // --- 4. write header + lines ---
    new PurchaseRepository().insert({
      'PURCHASE_ID': purchaseId, 'Supplier ID': input['Supplier ID'], 'Supplier Invoice No': input['Supplier Invoice No'],
      'Invoice Date': input['Invoice Date'], 'Received Date': input['Received Date'] || input['Invoice Date'],
      'Vehicle No': input['Vehicle No'] || '', 'Gross Amount': gross, 'GST Amount': gstAmount,
      'CGST Amount': cgst, 'SGST Amount': sgst, 'IGST Amount': igst, 'Net Amount': netAmount,
      'Paid Amount': paidAmount, 'Balance Amount': balanceAmount, 'Status': DOC_STATUS.POSTED,
      'Created By': input['Created By'] || '', 'Created On': isoNow(), 'Updated On': isoNow()
    });
    const itemsRepo = new PurchaseItemsRepository();
    itemsRepo.bulkInsert(priced.map(p => Object.assign(p.row, { 'PURCHASE_ID': purchaseId })));

    Audit.log('PURCHASE', 'CREATE', purchaseId, null, { purchaseId, netAmount, items: priced.length });
    return this.get(purchaseId);
  }

  static get(purchaseId) {
    const header = new PurchaseRepository().findByPk(purchaseId);
    if (!header) return null;
    const items = new PurchaseItemsRepository().forPurchase(purchaseId);
    const paymentStatus = toNumber(header['Balance Amount']) <= 0 ? 'PAID'
      : toNumber(header['Paid Amount']) > 0 ? 'PARTIAL' : 'UNPAID';
    return Object.assign({}, header, { items, 'Payment Status': paymentStatus });
  }

  static list(options = {}) {
    return new PurchaseRepository().list(options).map(h => Object.assign({}, h, {
      'Payment Status': toNumber(h['Balance Amount']) <= 0 ? 'PAID' : toNumber(h['Paid Amount']) > 0 ? 'PARTIAL' : 'UNPAID'
    }));
  }

  /** Settle (fully or partially) an existing purchase's outstanding balance later. */
  static recordPayment({ purchaseId, amount, mode, reference, date }) {
    const repo = new PurchaseRepository();
    const header = repo.findByPk(purchaseId);
    if (!header) throw new Error('Purchase not found: ' + purchaseId);
    const amt = round2(toNumber(amount));
    Validator.positive(amt, 'Payment amount');
    if (amt > toNumber(header['Balance Amount'])) throw new Error('Payment exceeds outstanding balance of ₹' + header['Balance Amount']);

    repo.updateByPk(purchaseId, {
      'Paid Amount': round2(toNumber(header['Paid Amount']) + amt),
      'Balance Amount': round2(toNumber(header['Balance Amount']) - amt),
      'Updated On': isoNow()
    });
    LedgerService.postSupplier({
      supplierId: header['Supplier ID'], docType: LEDGER_DOC_TYPES.PAYMENT_OUT, docNo: purchaseId,
      docDate: date || today(), debit: 0, credit: amt, reference: (mode || 'CASH') + (reference ? ' Ref#' + reference : '')
    });
    Audit.log('PURCHASE', 'PAYMENT', purchaseId, null, { amt, mode });
    return this.get(purchaseId);
  }
}
