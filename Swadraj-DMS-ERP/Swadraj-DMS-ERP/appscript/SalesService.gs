/**
 * NEW in Phase 2. Mirrors PurchaseService's shape deliberately so the two
 * biggest modules in the system read the same way.
 *
 * Header-level 'Discount Amount' is applied AFTER GST (a flat round-off /
 * goodwill discount on the final total), matching how paper invoices in this
 * business are actually written -- it does not reopen the per-line GST maths.
 * Multi-payment: any combination of CASH/ONLINE/CHEQUE can be entered; any
 * shortfall against the invoice total is automatically treated as CREDIT so
 * every rupee of every invoice is always accounted for (paid or outstanding).
 */
class SalesService {
  /**
   * Pricing source of truth is now StandardRateService (Outlet x SKU rate card,
   * falling back to Product Master's flat rate) rather than a per-line manual
   * override -- a form can still pass 'Standard Sale Rate (Including Tax)' to
   * force a one-off rate, but the normal path always resolves through the card
   * so July-onward invoices reflect what StandardRateService.deriveFromArchive()
   * learned from the May-June Day Book.
   *
   * Free Cases/Free Pieces are only allowed when SchemeService confirms an
   * ACTIVE scheme exists for the SKU on the sale date, and are capped at what
   * that scheme actually entitles for the ordered quantity -- enforced here,
   * not just hidden in the UI, so no line can carry free stock without one.
   */
  static _priceLine(item, outletGstin, outletId, saleDate) {
    const product = ProductService.getBySkuId(item['SKU_ID']);
    if (!product) throw new Error('Unknown SKU_ID on sales line: ' + item['SKU_ID']);

    const unitsPerCase = toNumber(product['Units/Case']) || 1;
    const paidPieces = toNumber(item['Cases']) * unitsPerCase + toNumber(item['Pieces']);
    Validator.positive(paidPieces, 'Sale quantity for ' + item['SKU_ID']);

    const requestedFreeCases = toNumber(item['Free Cases']);
    const requestedFreePieces = toNumber(item['Free Pieces']);
    const requestedFreeTotalPieces = requestedFreeCases * unitsPerCase + requestedFreePieces;
    if (requestedFreeTotalPieces > 0) {
      const scheme = SchemeService.activeForSku(item['SKU_ID'], saleDate);
      if (!scheme) {
        throw new Error('No active scheme for ' + product['Product Name'] + ' -- free quantity is not allowed on this line');
      }
      const maxFreeCases = SchemeService.maxFreeCasesFor(item['SKU_ID'], toNumber(item['Cases']), saleDate);
      const maxFreeTotalPieces = maxFreeCases * unitsPerCase;
      if (requestedFreeTotalPieces > maxFreeTotalPieces) {
        throw new Error(
          product['Product Name'] + ': scheme "' + scheme['Scheme Name'] + '" only entitles ' + maxFreeCases +
          ' free case(s) (' + maxFreeTotalPieces + ' pcs) for ' + item['Cases'] + ' case(s) ordered -- requested ' +
          requestedFreeCases + ' case(s) + ' + requestedFreePieces + ' pc(s)'
        );
      }
    }
    const freePieces = requestedFreeTotalPieces;

    const rateInfo = item['Standard Sale Rate (Including Tax)'] !== undefined && item['Standard Sale Rate (Including Tax)'] !== ''
      ? { rate: round2(toNumber(item['Standard Sale Rate (Including Tax)'])), source: 'MANUAL_OVERRIDE' }
      : StandardRateService.getRate(outletId, item['SKU_ID']);
    const saleRate = rateInfo.rate;
    const gstPercent = item['GST%'] !== undefined && item['GST%'] !== '' ? toNumber(item['GST%']) : toNumber(product['GST%']);
    Validator.gst(gstPercent);

    // Free-quantity lines are priced and taxed at zero, by construction --
    // paidPieces (not paidPieces + freePieces) is the only quantity that ever
    // enters the taxable/GST maths below.
    const perPieceRate = saleRate / unitsPerCase;
    const lineInclusive = round2(perPieceRate * paidPieces);
    const split = GstEngine.splitInclusive(lineInclusive, gstPercent, outletGstin);

    return {
      product, unitsPerCase, paidPieces, freePieces, saleRate, gstPercent, perPieceRate, split, rateSource: rateInfo.source,
      row: {
        'SALES_ITEM_ID': uuid(), 'SKU_ID': item['SKU_ID'], 'Product Name': product['Product Name'],
        'Cases': toNumber(item['Cases']), 'Pieces': toNumber(item['Pieces']),
        'Free Cases': requestedFreeCases, 'Free Pieces': requestedFreePieces,
        'Standard Sale Rate (Including Tax)': saleRate, 'GST%': gstPercent,
        'Net Rate (Excluding Tax)': round2(split.taxable / paidPieces * unitsPerCase),
        'Line Tax': split.totalTax, 'Line Total': split.totalWithTax, 'Created On': isoNow()
      }
    };
  }

  static _stockLocation(vehicleNo) {
    return (vehicleNo && vehicleNo !== 'COUNTER') ? 'VEHICLE' : 'WAREHOUSE';
  }

  static create(input) {
    Validator.required(input['Outlet ID'], 'Outlet ID');
    Validator.required(input['Sales Date'], 'Sales Date');
    if (!input.items || !input.items.length) throw new Error('Add at least one item to the sale');

    const outlet = new OutletRepository().findByPk(input['Outlet ID']);
    if (!outlet) throw new Error('Outlet not found: ' + input['Outlet ID']);
    if (safeString(outlet['Status']).toUpperCase() === ENTITY_STATUS.INACTIVE) {
      throw new Error('Outlet ' + outlet['Outlet Name'] + ' is marked INACTIVE');
    }

    const priced = input.items.map(it => this._priceLine(it, outlet['GSTIN'], outlet['OUTLET_ID'], input['Sales Date']));
    const locationType = this._stockLocation(input['Vehicle No']);

    // credit-limit soft check: warn via thrown error unless explicitly overridden by caller
    const currentOutstanding = LedgerService.customerBalance(outlet['OUTLET_ID']);
    const creditLimit = toNumber(outlet['Credit Limit']);

    const salesId = DocumentNumberService.next('INV');
    let gross = 0, cgst = 0, sgst = 0, igst = 0, gstAmount = 0;
    priced.forEach(p => { gross += p.split.taxable; cgst += p.split.cgst; sgst += p.split.sgst; igst += p.split.igst; gstAmount += p.split.totalTax; });
    gross = round2(gross); cgst = round2(cgst); sgst = round2(sgst); igst = round2(igst); gstAmount = round2(gstAmount);
    const discount = round2(toNumber(input['Discount Amount']));
    const invoiceTotal = round2(gross + gstAmount - discount);
    if (invoiceTotal < 0) throw new Error('Discount Amount cannot exceed the invoice value');

    if (!input.allowOverLimit && creditLimit > 0 && (currentOutstanding + invoiceTotal) > creditLimit) {
      throw new Error(
        'Credit limit exceeded for ' + outlet['Outlet Name'] + ': current outstanding ₹' + currentOutstanding +
        ' + this invoice ₹' + invoiceTotal + ' > limit ₹' + creditLimit +
        '. Pass allowOverLimit=true to bill anyway.'
      );
    }

    // --- payments (multi-mode), shortfall auto-becomes CREDIT ---
    const payments = (input.payments || []).map(p => ({
      mode: safeString(p.mode).toUpperCase(), amount: round2(toNumber(p.amount)),
      referenceNo: p.referenceNo || '', bankName: p.bankName || '', chequeDate: p.chequeDate || ''
    })).filter(p => p.amount > 0);
    const receivedNow = round2(payments.reduce((s, p) => s + (p.mode === PAYMENT_MODE.CREDIT ? 0 : p.amount), 0));
    if (receivedNow > invoiceTotal) throw new Error('Total payments entered exceed the invoice total');
    const outstanding = round2(invoiceTotal - receivedNow);

    // --- 1. stock deduction: paid + free, from vehicle or warehouse counter ---
    priced.forEach(p => {
      StockLedgerService.post({
        'SKU_ID': p.product['SKU_ID'], 'Location Type': locationType,
        'Vehicle No': locationType === 'VEHICLE' ? input['Vehicle No'] : '',
        'Movement Type': STOCK_MOVEMENT.SALE, 'Qty Pieces': -p.paidPieces, 'Unit Value': p.perPieceRate,
        'Document Type': DOC_TYPES.SALES, 'Document No': salesId, 'Movement Date': input['Sales Date']
      });
      if (p.freePieces > 0) {
        StockLedgerService.post({
          'SKU_ID': p.product['SKU_ID'], 'Location Type': locationType,
          'Vehicle No': locationType === 'VEHICLE' ? input['Vehicle No'] : '',
          'Movement Type': STOCK_MOVEMENT.FREE_SALE, 'Qty Pieces': -p.freePieces, 'Unit Value': 0,
          'Document Type': DOC_TYPES.SALES, 'Document No': salesId, 'Movement Date': input['Sales Date']
        });
      }
    });

    // --- 2. Product Master upkeep: track Last Sale Date always; only touch the
    //        master DEFAULT rate on an explicit MANUAL_OVERRIDE at billing time.
    //        An Outlet-specific card rate (the normal case from July onward)
    //        must never silently overwrite the shared default -- that would
    //        leak one outlet's price into every other outlet's fallback rate. ---
    priced.forEach(p => {
      const patch = { 'Last Sale Date': input['Sales Date'] };
      if (p.rateSource === 'MANUAL_OVERRIDE' && round2(toNumber(p.product['Standard Sale Rate (Including Tax)'])) !== p.saleRate) {
        patch['Standard Sale Rate (Including Tax)'] = p.saleRate;
        patch['Rate Source'] = 'SALES:' + salesId;
      }
      ProductService.update(Object.assign({}, p.product, patch));
    });

    // --- 3. customer ledger: invoice debit, same-day receipt credit ---
    LedgerService.postCustomer({
      outletId: outlet['OUTLET_ID'], docType: LEDGER_DOC_TYPES.SALES_INVOICE, docNo: salesId,
      docDate: input['Sales Date'], debit: invoiceTotal, credit: 0, reference: 'Invoice ' + salesId
    });
    if (receivedNow > 0) {
      LedgerService.postCustomer({
        outletId: outlet['OUTLET_ID'], docType: LEDGER_DOC_TYPES.PAYMENT_IN, docNo: salesId,
        docDate: input['Sales Date'], debit: 0, credit: receivedNow,
        reference: payments.filter(p => p.mode !== PAYMENT_MODE.CREDIT).map(p => p.mode).join('+') || 'Collected on delivery'
      });
    }

    // --- 4. PAYMENTS + CHEQUES rows, one per payment mode entered ---
    const paymentsRepo = new Repository('PAYMENTS');
    payments.forEach(p => {
      if (p.mode === PAYMENT_MODE.CREDIT) return; // credit is just "not paid yet", no payment row
      paymentsRepo.insert({
        'PAYMENT_ID': uuid(), 'SALES_ID': salesId, 'Outlet ID': outlet['OUTLET_ID'], 'Payment Date': input['Sales Date'],
        'Payment Mode': p.mode, 'Amount': p.amount, 'Reference No': p.referenceNo, 'Bank Name': p.bankName,
        'Cheque Status': p.mode === PAYMENT_MODE.CHEQUE ? CHEQUE_STATUS.RECEIVED : '',
        'Status': DOC_STATUS.POSTED, 'Received By': input['Created By'] || '', 'Created On': isoNow()
      });
      if (p.mode === PAYMENT_MODE.CHEQUE) {
        new Repository('CHEQUES').insert({
          'CHEQUE_ID': uuid(), 'SALES_ID': salesId, 'Outlet ID': outlet['OUTLET_ID'], 'Cheque No': p.referenceNo,
          'Bank Name': p.bankName, 'Cheque Date': p.chequeDate || input['Sales Date'], 'Amount': p.amount,
          'Received Date': input['Sales Date'], 'Deposited Date': '', 'Cleared Date': '',
          'Status': CHEQUE_STATUS.RECEIVED, 'Remarks': ''
        });
      }
    });

    // --- 5. daybook (collections register) ---
    const byMode = { cash: 0, online: 0, cheque: 0 };
    payments.forEach(p => {
      if (p.mode === PAYMENT_MODE.CASH) byMode.cash += p.amount;
      if (p.mode === PAYMENT_MODE.ONLINE) byMode.online += p.amount;
      if (p.mode === PAYMENT_MODE.CHEQUE) byMode.cheque += p.amount;
    });
    DaybookService.post({
      docDate: input['Sales Date'], docType: DOC_TYPES.SALES, docNo: salesId, partyId: outlet['OUTLET_ID'],
      cash: byMode.cash, online: byMode.online, cheque: byMode.cheque, credit: outstanding, reference: outlet['Outlet Name']
    });

    // --- 6. header + lines ---
    new SalesRepository().insert({
      'SALES_ID': salesId, 'Outlet ID': outlet['OUTLET_ID'], 'Beat': outlet['Beat'], 'Route': outlet['Route'],
      'Vehicle No': locationType === 'VEHICLE' ? input['Vehicle No'] : '', 'Salesman': input['Salesman'] || outlet['Salesman'] || '',
      'Sales Date': input['Sales Date'], 'Gross Amount': gross, 'Discount Amount': discount, 'Taxable Amount': gross,
      'CGST': cgst, 'SGST': sgst, 'IGST': igst, 'Invoice Total': invoiceTotal, 'Received Amount': receivedNow,
      'Outstanding Amount': outstanding, 'Status': DOC_STATUS.POSTED,
      'Pricing Source': Array.from(new Set(priced.map(p => p.rateSource))).join('+'),
      'Created By': input['Created By'] || '', 'Created On': isoNow(), 'Updated On': isoNow()
    });
    new SalesItemsRepository().bulkInsert(priced.map(p => Object.assign(p.row, { 'SALES_ID': salesId })));

    Audit.log('SALES', 'CREATE', salesId, null, { salesId, invoiceTotal, items: priced.length });
    return this.get(salesId);
  }

  static get(salesId) {
    const header = new SalesRepository().findByPk(salesId);
    if (!header) return null;
    const items = new SalesItemsRepository().forSale(salesId);
    return Object.assign({}, header, { items });
  }

  static list(options = {}) { return new SalesRepository().list(options); }

  /** Later collection against an already-billed invoice (e.g. the credit portion, paid next week). */
  static recordPayment({ salesId, amount, mode, referenceNo, bankName, date }) {
    const repo = new SalesRepository();
    const header = repo.findByPk(salesId);
    if (!header) throw new Error('Sale not found: ' + salesId);
    const amt = round2(toNumber(amount));
    Validator.positive(amt, 'Payment amount');
    if (amt > toNumber(header['Outstanding Amount'])) throw new Error('Payment exceeds outstanding balance of ₹' + header['Outstanding Amount']);

    repo.updateByPk(salesId, {
      'Received Amount': round2(toNumber(header['Received Amount']) + amt),
      'Outstanding Amount': round2(toNumber(header['Outstanding Amount']) - amt),
      'Updated On': isoNow()
    });
    LedgerService.postCustomer({
      outletId: header['Outlet ID'], docType: LEDGER_DOC_TYPES.PAYMENT_IN, docNo: salesId,
      docDate: date || today(), debit: 0, credit: amt, reference: (mode || 'CASH') + (referenceNo ? ' Ref#' + referenceNo : '')
    });
    new Repository('PAYMENTS').insert({
      'PAYMENT_ID': uuid(), 'SALES_ID': salesId, 'Outlet ID': header['Outlet ID'], 'Payment Date': date || today(),
      'Payment Mode': safeString(mode).toUpperCase(), 'Amount': amt, 'Reference No': referenceNo || '', 'Bank Name': bankName || '',
      'Cheque Status': safeString(mode).toUpperCase() === PAYMENT_MODE.CHEQUE ? CHEQUE_STATUS.RECEIVED : '',
      'Status': DOC_STATUS.POSTED, 'Received By': '', 'Created On': isoNow()
    });
    DaybookService.post({
      docDate: date || today(), docType: DOC_TYPES.PAYMENT, docNo: salesId, partyId: header['Outlet ID'],
      cash: mode === PAYMENT_MODE.CASH ? amt : 0, online: mode === PAYMENT_MODE.ONLINE ? amt : 0,
      cheque: mode === PAYMENT_MODE.CHEQUE ? amt : 0, credit: 0, reference: 'Collection against ' + salesId
    });
    Audit.log('SALES', 'PAYMENT', salesId, null, { amt, mode });
    return this.get(salesId);
  }
}
