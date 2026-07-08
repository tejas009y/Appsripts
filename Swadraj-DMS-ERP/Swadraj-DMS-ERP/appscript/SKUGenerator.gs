class SKUGenerator {
  static generate(product) {
    const brand = safeString(product['Brand'] || '')
      .replace(/[^A-Za-z0-9]/g, '').substring(0, 3).toUpperCase() || 'PRD';
    const category = safeString(product['Category'] || '')
      .replace(/[^A-Za-z0-9]/g, '').substring(0, 3).toUpperCase() || 'CAT';
    const pack = safeString(product['Package Type'] || '')
      .replace(/[^A-Za-z0-9]/g, '').substring(0, 2).toUpperCase() || 'PK';
    const qty = safeString(product['Net Qty'] || '').replace(/[^0-9]/g, '') || '0';
    const mrp = String(Math.round(toNumber(product['MRP'])) || 0);
    return `${brand}-${category}-${pack}-${qty}-${mrp}`;
  }
}
