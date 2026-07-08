class ProductService {
  static normalize(input) {
    const product = Object.assign({}, input);
    product['SKU_ID'] = safeString(product['SKU_ID']).trim();
    product['Product Name'] = titleCase(product['Product Name']);
    product['Brand'] = titleCase(product['Brand']);
    product['Category'] = titleCase(product['Category']);
    product['Package Type'] = titleCase(product['Package Type']);
    product['SKU_CODE'] = safeString(product['SKU_CODE']).trim();

    if (!product['SKU_CODE']) product['SKU_CODE'] = SKUGenerator.generate(product);

    product['MRP'] = round2(toNumber(product['MRP']));
    product['HSN'] = safeString(product['HSN']).trim();
    product['GST%'] = toNumber(product['GST%']);
    product['Landing Rate (Including Tax)'] = round2(toNumber(product['Landing Rate (Including Tax)']));
    product['Standard Sale Rate (Including Tax)'] = round2(toNumber(product['Standard Sale Rate (Including Tax)']));

    return PricingEngine.calculate(product);
  }

  static create(input) {
    const product = this.normalize(input);

    Validator.required(product['SKU_ID'], 'SKU ID');
    Validator.required(product['Product Name'], 'Product Name');
    Validator.required(product['Brand'], 'Brand');
    Validator.required(product['Category'], 'Category');
    Validator.required(product['Package Type'], 'Package Type');
    Validator.required(product['Net Qty'], 'Net Qty');
    Validator.required(product['Units/Case'], 'Units/Case');
    Validator.required(product['MRP'], 'MRP');
    Validator.required(product['HSN'], 'HSN');
    Validator.gst(product['GST%']);

    const repo = new ProductRepository();
    if (repo.findBySkuId(product['SKU_ID'])) throw new Error(`Duplicate SKU_ID found: ${product['SKU_ID']}`);
    if (repo.findBySkuCode(product['SKU_CODE'])) throw new Error(`Duplicate SKU_CODE found: ${product['SKU_CODE']}`);

    product['Status'] = product['Status'] || 'ACTIVE';
    product['Created On'] = isoNow();
    product['Updated On'] = isoNow();

    repo.insert(product);
    Audit.log('PRODUCT', 'CREATE', product['SKU_ID'], null, product);
    return product;
  }

  static update(input) {
    const product = this.normalize(input);
    Validator.required(product['SKU_ID'], 'SKU ID');

    const repo = new ProductRepository();
    const old = repo.findBySkuId(product['SKU_ID']);
    if (!old) throw new Error(`Product not found: ${product['SKU_ID']}`);

    product['Created On'] = old['Created On'] || isoNow();
    product['Updated On'] = isoNow();

    repo.updateByPk(product['SKU_ID'], product);
    Audit.log('PRODUCT', 'UPDATE', product['SKU_ID'], old, product);
    return product;
  }

  static delete(skuId) {
    Validator.required(skuId, 'SKU ID');
    const repo = new ProductRepository();
    const old = repo.findBySkuId(skuId);
    if (!old) throw new Error(`Product not found: ${skuId}`);
    repo.deleteByPk(skuId);
    Audit.log('PRODUCT', 'DELETE', skuId, old, null);
    return true;
  }

  static list(options = {}) { return new ProductRepository().list(options); }
  static search(keyword) { return new ProductRepository().search(keyword); }
  static getBySkuId(skuId) { return new ProductRepository().findBySkuId(skuId); }

  /** Live stock-on-hand for a SKU, summed across warehouse + every vehicle. */
  static currentStockPieces(skuId) {
    return StockLedgerService.currentStockPieces(skuId);
  }
}
