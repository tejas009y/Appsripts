class PricingEngine {
  static calculate(product) {
    const gst = toNumber(product['GST%']);
    const landing = toNumber(product['Landing Rate (Including Tax)']);
    const standard = toNumber(product['Standard Sale Rate (Including Tax)']);

    const landingNet = gst > 0 ? landing / (1 + gst / 100) : landing;
    const standardNet = gst > 0 ? standard / (1 + gst / 100) : standard;

    return Object.assign({}, product, {
      'Net Rate (Excluding Tax)': round2(landingNet),
      'Landing Rate (Including Tax)': round2(landing),
      'Standard Sale Rate (Including Tax)': round2(standard),
      'Rate Source': product['Rate Source'] || 'MASTER',
      'Last Purchase Date': product['Last Purchase Date'] || '',
      'Last Sale Date': product['Last Sale Date'] || '',
      'Updated On': isoNow()
    });
  }

  static splitInclusiveRate(inclusiveRate, gst) {
    const rate = toNumber(inclusiveRate);
    const taxRate = toNumber(gst);
    const net = taxRate > 0 ? rate / (1 + taxRate / 100) : rate;
    const tax = rate - net;
    return { net: round2(net), tax: round2(tax), cgst: round2(tax / 2), sgst: round2(tax / 2), igst: 0 };
  }
}
