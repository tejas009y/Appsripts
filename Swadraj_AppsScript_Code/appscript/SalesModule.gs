/**
 * SalesModule.gs — Sales_Order and Sales_Invoice. Per Chapter 8: every
 * invoice must reference a valid outlet and (optionally) a vehicle session;
 * stock availability should be checked before billing; credit invoices pass
 * credit validation; cancellation is done through reversal only.
 *
 * RATE MODEL (July 2026 onward): every line's rate defaults to the
 * Standard_Rate_Card entry for that SKU (tax-inclusive, derived from real
 * May-June DayBook rates) times the outlet's Rate_Tier multiplier. Callers
 * may still pass an explicit rateInclTax to override. Printed Sales Orders
 * and Sales Invoices lead with Net_Rate_Excl_Tax + GST — the inclusive
 * Standard Rate is the calculation input, not the headline figure shown.
 *
 * FREE ITEMS & DISCOUNTS: a line with isFree=true carries zero GST and
 * zero row total — it is NOT included in the tax engine's slab totals at
 * all — and may only be added if the SKU has unused free stock earned
 * from a real Purchase_Order_Item scheme (see StandardRateService.checkFreeEligibility).
 * A discountAmount on a normal line reduces the taxable (tax-inclusive)
 * row total BEFORE GST is computed — GST is never charged on the
 * discounted-away portion.
 */

const StandardRateRepository = {
  SHEET: 'Standard_Rate_Card',
  all: function () { return BaseRepository.readActive(this.SHEET); },
  bySkuId: function (skuId) {
    return this.all().filter(function (r) { return r.SKU_ID === skuId; })[0] || null;
  }
};

const RATE_TIER_MULTIPLIERS = { Standard: 1, Wholesale: 0.96, Retail: 1.05, Distributor: 0.92 };

const StandardRateService = {

  /** Tax-inclusive effective rate for a SKU at a given outlet: Standard_Rate_Card x Rate_Tier multiplier. */
  getEffectiveRate: function (skuId, outletCode) {
    const rateCardRow = StandardRateRepository.bySkuId(skuId);
    if (!rateCardRow) throw new Error('No Standard Rate Card entry for SKU: ' + skuId);
    const outlet = OutletRepository.byCode(outletCode);
    const tierName = outlet ? outlet.Rate_Tier : 'Standard';
    const multiplier = RATE_TIER_MULTIPLIERS[tierName] !== undefined ? RATE_TIER_MULTIPLIERS[tierName] : 1;
    return round2(Number(rateCardRow.Standard_Rate_Incl_Tax) * multiplier);
  },

  /**
   * A free line item is only allowed if this SKU has earned free cases from
   * a real supplier scheme (Purchase_Order_Item.Scheme_Type = 'Free Goods
   * (Buy-Get-Free)') that haven't already been passed on to a customer.
   * Returns { eligible, availableFreeCases } so the UI can show/hide the
   * "mark as free" option and cap the free quantity offered.
   */
  checkFreeEligibility: function (skuId) {
    const poItems = BaseRepository.readActive('Purchase_Order_Item').filter(function (i) {
      return i.SKU_ID === skuId && i.Scheme_Type === 'Free Goods (Buy-Get-Free)' && Number(i.Free_Cases_Earned) > 0;
    });
    const totalEarned = poItems.reduce(function (s, i) { return s + Number(i.Free_Cases_Earned); }, 0);
    const totalConsumed = poItems.reduce(function (s, i) { return s + Number(i.Free_Cases_Consumed || 0); }, 0);
    const available = totalEarned - totalConsumed;
    return { eligible: available > 0, availableFreeCases: Math.max(0, available) };
  },

  /** Marks free cases as consumed against the oldest PO_Item with remaining free stock (FIFO). */
  consumeFreeStock: function (skuId, casesToConsume) {
    let remaining = casesToConsume;
    const poItems = BaseRepository.readActive('Purchase_Order_Item').filter(function (i) {
      return i.SKU_ID === skuId && i.Scheme_Type === 'Free Goods (Buy-Get-Free)' && Number(i.Free_Cases_Earned) > 0;
    }).sort(function (a, b) { return a._row - b._row; });

    for (let i = 0; i < poItems.length && remaining > 0; i++) {
      const item = poItems[i];
      const available = Number(item.Free_Cases_Earned) - Number(item.Free_Cases_Consumed || 0);
      if (available <= 0) continue;
      const take = Math.min(available, remaining);
      BaseRepository.updateFields('Purchase_Order_Item', item._row, {
        Free_Cases_Consumed: Number(item.Free_Cases_Consumed || 0) + take
      });
      remaining -= take;
    }
    if (remaining > 0) throw new Error('Not enough scheme-earned free stock for SKU ' + skuId + ' (' + remaining + ' cases short)');
  }
};

const DocumentNumberService = {
  /** Atomically gets-and-increments the next number for a document series. */
  next: function (seriesPrefix) {
    const s = sheet('Document_Counter');
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const values = s.getDataRange().getValues();
      for (let i = 1; i < values.length; i++) {
        if (values[i][0] === seriesPrefix) {
          const next = Number(values[i][1]) + 1;
          s.getRange(i + 1, 2).setValue(next);
          s.getRange(i + 1, 3).setValue(nowStr());
          return seriesPrefix + '/' + next;
        }
      }
      s.appendRow([seriesPrefix, 1, nowStr()]);
      return seriesPrefix + '/1';
    } finally {
      lock.releaseLock();
    }
  }
};

const SalesOrderRepository = {
  SHEET: 'Sales_Order',
  ITEM_SHEET: 'Sales_Order_Item',
  all: function () { return BaseRepository.readActive(this.SHEET); },
  items: function (orderUid) {
    return BaseRepository.readActive(this.ITEM_SHEET).filter(function (i) { return i.Order_UID === orderUid; });
  },
  insert: function (obj) { return BaseRepository.insert(this.SHEET, 'SO', obj); },
  insertItem: function (obj) { return BaseRepository.insert(this.ITEM_SHEET, 'SOI', obj); }
};

const SalesInvoiceRepository = {
  SHEET: 'Sales_Invoice',
  DETAIL_SHEET: 'Invoice_Detail',
  all: function () { return BaseRepository.readActive(this.SHEET); },
  byUid: function (uid) { return BaseRepository.findByUid(this.SHEET, uid); },
  details: function (invoiceUid) {
    return BaseRepository.readActive(this.DETAIL_SHEET).filter(function (d) { return d.Invoice_UID === invoiceUid; });
  },
  insert: function (obj) { return BaseRepository.insert(this.SHEET, 'INV', obj); },
  insertDetail: function (obj) { return BaseRepository.insert(this.DETAIL_SHEET, 'IND', obj); }
};

/**
 * Builds the enriched, GST-ready line list shared by createOrder and
 * createInvoice. Handles three line shapes:
 *   - Normal:    { skuId, quantityCases, rateInclTax? }  -- rate defaults to Standard Rate x tier
 *   - Discounted:{ skuId, quantityCases, rateInclTax?, discountAmount }
 *   - Free:      { skuId, quantityCases, isFree: true }  -- zero GST, zero row total, scheme-gated
 */
function buildInvoiceLines(items, outletCode) {
  return items.map(function (item) {
    const product = ProductRepository.bySkuId(item.skuId);
    if (!product) throw new Error('SKU not found: ' + item.skuId);
    const quantityCases = Number(item.quantityCases);
    const gstPercent = Number(product.GST_Percent);

    if (item.isFree) {
      const eligibility = StandardRateService.checkFreeEligibility(item.skuId);
      if (!eligibility.eligible || eligibility.availableFreeCases < quantityCases) {
        throw new Error(product.Product_Name + ': only ' + eligibility.availableFreeCases +
          ' free case(s) available from supplier schemes (requested ' + quantityCases + '). ' +
          'Free items can only be given if your own purchase from the supplier earned scheme stock.');
      }
      StandardRateService.consumeFreeStock(item.skuId, quantityCases);
      return {
        skuId: item.skuId, productName: product.Product_Name, hsnCode: product.HSN_Code,
        quantityCases: quantityCases, rateInclTax: 0, gstPercent: 0, isFree: true,
        discountAmount: 0, rowTotal: 0
      };
    }

    const rateInclTax = item.rateInclTax !== undefined && item.rateInclTax !== null && item.rateInclTax !== ''
      ? Number(item.rateInclTax)
      : StandardRateService.getEffectiveRate(item.skuId, outletCode);

    const discountAmount = round2(Number(item.discountAmount || 0));
    const grossRowTotal = quantityCases * rateInclTax;
    const rowTotal = round2(grossRowTotal - discountAmount); // GST computed only on the net-of-discount amount

    return {
      skuId: item.skuId, productName: product.Product_Name, hsnCode: product.HSN_Code,
      quantityCases: quantityCases, rateInclTax: rateInclTax, gstPercent: gstPercent, isFree: false,
      discountAmount: discountAmount, rowTotal: rowTotal
    };
  });
}

const SalesService = {

  /** Step 1 of Ch.8 workflow: capture the order before billing. */
  createOrder: function (payload, user) {
    if (!payload.items || payload.items.length === 0) throw new Error('Order must have at least one line item');
    const outlet = OutletRepository.byCode(payload.outletCode);
    if (!outlet) throw new Error('Outlet not found: ' + payload.outletCode);

    const orderNo = DocumentNumberService.next('SO/26-27');
    const enriched = buildInvoiceLines(payload.items, payload.outletCode);

    // Only non-free lines carry GST; free lines (rowTotal=0, gst=0) are harmless to include in the slab sum
    const taxResult = calculateInvoiceTaxSummary(enriched.filter(function (l) { return !l.isFree; }).map(function (l) {
      return { rowTotal: l.rowTotal, gstPercent: l.gstPercent };
    }));

    const order = SalesOrderRepository.insert({
      Order_No: orderNo, Order_Date: todayStr(), Outlet_Code: outlet.Outlet_Code, Outlet_Name: outlet.Outlet_Name,
      Vehicle_ID: payload.vehicleId || '', Salesman: payload.salesman || '',
      Delivery_Date: payload.deliveryDate || todayStr(), Status: 'Draft',
      Sub_Total: taxResult.taxableValue, Total_Tax: taxResult.totalTax, Grand_Total: taxResult.grandTotal,
      Notes: payload.notes || ''
    });

    enriched.forEach(function (line) {
      const netRate = line.gstPercent > 0 ? round2(line.rateInclTax / (1 + line.gstPercent / 100)) : line.rateInclTax;
      SalesOrderRepository.insertItem({
        Order_UID: order.Row_UID, SKU_ID: line.skuId, Product_Name: line.productName,
        Quantity_Cases: line.quantityCases, Rate_Incl_Tax: line.rateInclTax, Net_Rate_Excl_Tax: netRate,
        GST_Percent: line.gstPercent, Is_Free: line.isFree ? 'TRUE' : 'FALSE',
        Discount_Amount: line.discountAmount, Row_Total: round2(line.rowTotal)
      });
    });

    audit('Sales', 'CreateOrder', order.Row_UID, user, orderNo + ' for ' + outlet.Outlet_Name);
    return { orderUid: order.Row_UID, orderNo: orderNo, grandTotal: taxResult.grandTotal, lines: enriched };
  },

  /**
   * Step 2: converts a confirmed order (or a direct walk-in sale) into an
   * invoice. Applies the verified tax engine, posts the customer ledger
   * debit, and posts a credit for whatever was collected at billing time.
   */
  createInvoice: function (payload, user) {
    const outlet = OutletRepository.byCode(payload.outletCode);
    if (!outlet) throw new Error('Outlet not found: ' + payload.outletCode);
    if (!payload.items || payload.items.length === 0) throw new Error('Invoice must have at least one line item');

    if (outlet.Outlet_Status === 'Blacklisted') throw new Error('Cannot bill a Blacklisted outlet');
    if (outlet.Outlet_Status === 'Credit Hold' && (Number(payload.cashReceived || 0) + Number(payload.upiReceived || 0) + Number(payload.chequeReceived || 0)) === 0) {
      throw new Error('Outlet is on Credit Hold — a payment must accompany this invoice');
    }

    const enrichedItems = buildInvoiceLines(payload.items, payload.outletCode);
    const taxResult = calculateInvoiceTaxSummary(enrichedItems.filter(function (l) { return !l.isFree; }).map(function (l) {
      return { rowTotal: l.rowTotal, gstPercent: l.gstPercent };
    }));

    const cash = Number(payload.cashReceived || 0), upi = Number(payload.upiReceived || 0), cheque = Number(payload.chequeReceived || 0);
    const received = cash + upi + cheque;
    const creditAmount = round2(taxResult.grandTotal - received);
    if (creditAmount > 0) {
      const currentBalance = LedgerService.getOutletBalance(outlet.Outlet_Code);
      const projectedBalance = currentBalance + creditAmount;
      if (projectedBalance > Number(outlet.Credit_Limit) && !payload.managerOverride) {
        throw new Error('This invoice would put ' + outlet.Outlet_Name + ' at Rs.' + projectedBalance.toFixed(2) +
          ' outstanding, over its Rs.' + outlet.Credit_Limit + ' credit limit. Set managerOverride to proceed anyway.');
      }
    }

    const invoiceNo = DocumentNumberService.next(getConfig('Invoice_Series_Prefix') || 'SA/26-27');
    const paymentStatus = creditAmount <= 0 ? 'Paid' : (received > 0 ? 'Partial' : 'Credit');

    const invoice = SalesInvoiceRepository.insert({
      Invoice_No: invoiceNo, Invoice_Date: todayStr(), Outlet_Code: outlet.Outlet_Code, Outlet_Name: outlet.Outlet_Name,
      Vehicle_ID: payload.vehicleId || '', Sales_Order_UID: payload.salesOrderUid || '',
      Taxable_Value: taxResult.taxableValue, Total_CGST: round2(taxResult.totalTax / 2),
      Total_SGST: round2(taxResult.totalTax / 2), Total_IGST: 0, Round_Off: taxResult.roundOff,
      Grand_Total: taxResult.grandTotal, Amount_In_Words: amountInWords(taxResult.grandTotal),
      Payment_Status: paymentStatus, Cash_Received: cash, UPI_Received: upi, Cheque_Received: cheque,
      Credit_Amount: creditAmount, Created_By: user || 'Web App'
    });

    enrichedItems.forEach(function (line) {
      const taxable = line.gstPercent > 0 ? round2(line.rowTotal / (1 + line.gstPercent / 100)) : line.rowTotal;
      const tax = round2(line.rowTotal - taxable);
      const netRate = line.gstPercent > 0 ? round2(line.rateInclTax / (1 + line.gstPercent / 100)) : line.rateInclTax;
      SalesInvoiceRepository.insertDetail({
        Invoice_UID: invoice.Row_UID, SKU_ID: line.skuId, Product_Name: line.productName, HSN_Code: line.hsnCode,
        Quantity_Cases: line.quantityCases, Rate_Incl_Tax: line.rateInclTax, Net_Rate_Excl_Tax: netRate,
        Taxable_Value: taxable, GST_Percent: line.gstPercent, CGST_Amount: round2(tax / 2), SGST_Amount: round2(tax / 2),
        IGST_Amount: 0, Is_Free: line.isFree ? 'TRUE' : 'FALSE', Discount_Amount: line.discountAmount,
        Row_Total: round2(line.rowTotal)
      });
    });

    LedgerService.postCustomerEntry(outlet.Outlet_Code, outlet.Outlet_Name, 'Debit', taxResult.grandTotal,
      'Invoice', invoiceNo, 'Invoice ' + invoiceNo);
    if (received > 0) {
      LedgerService.postCustomerEntry(outlet.Outlet_Code, outlet.Outlet_Name, 'Credit', received,
        'Payment', invoiceNo, 'Payment received against ' + invoiceNo);
    }

    audit('Sales', 'CreateInvoice', invoice.Row_UID, user, invoiceNo + ' Rs.' + taxResult.grandTotal);

    return {
      invoiceUid: invoice.Row_UID, invoiceNo: invoiceNo, taxSummary: taxResult.taxSummary,
      taxableValue: taxResult.taxableValue, totalTax: taxResult.totalTax, roundOff: taxResult.roundOff,
      grandTotal: taxResult.grandTotal, amountInWords: amountInWords(taxResult.grandTotal),
      paymentStatus: paymentStatus, creditAmount: creditAmount
    };
  },

  getInvoiceDetail: function (invoiceUid) {
    const invoice = SalesInvoiceRepository.byUid(invoiceUid);
    if (!invoice) throw new Error('Invoice not found: ' + invoiceUid);
    return { invoice: invoice, items: SalesInvoiceRepository.details(invoiceUid) };
  },

  listInvoices: function (filters) {
    filters = filters || {};
    let rows = SalesInvoiceRepository.all();
    if (filters.outletCode) rows = rows.filter(function (r) { return r.Outlet_Code === filters.outletCode; });
    if (filters.dateFrom) rows = rows.filter(function (r) { return String(r.Invoice_Date) >= filters.dateFrom; });
    if (filters.dateTo) rows = rows.filter(function (r) { return String(r.Invoice_Date) <= filters.dateTo; });
    if (filters.paymentStatus) rows = rows.filter(function (r) { return r.Payment_Status === filters.paymentStatus; });
    return rows.sort(function (a, b) { return b._row - a._row; });
  },

  /** Cancellation via reversal, per Ch.8 — never edits or deletes the original invoice. */
  cancelInvoice: function (invoiceUid, reason, user) {
    const invoice = SalesInvoiceRepository.byUid(invoiceUid);
    if (!invoice) throw new Error('Invoice not found: ' + invoiceUid);
    LedgerService.reverseEntry(invoice.Invoice_No, invoice.Outlet_Code, invoice.Outlet_Name,
      Number(invoice.Grand_Total), 'Debit', user, reason || 'Invoice cancelled');
    const row = BaseRepository.findByUid('Sales_Invoice', invoiceUid);
    BaseRepository.updateFields('Sales_Invoice', row._row, { Payment_Status: 'Cancelled' });
    audit('Sales', 'CancelInvoice', invoiceUid, user, reason || 'Invoice cancelled');
    return { status: 'Cancelled' };
  }
};

function api_getStandardRate(skuId, outletCode) { return StandardRateService.getEffectiveRate(skuId, outletCode); }
function api_checkFreeEligibility(skuId) { return StandardRateService.checkFreeEligibility(skuId); }
function api_createSalesOrder(payload) { return SalesService.createOrder(payload); }
function api_createInvoice(payload) { return SalesService.createInvoice(payload); }
function api_getInvoiceDetail(invoiceUid) { return SalesService.getInvoiceDetail(invoiceUid); }
function api_listInvoices(filters) { return SalesService.listInvoices(filters); }
function api_cancelInvoice(invoiceUid, reason) { return SalesService.cancelInvoice(invoiceUid, reason); }
