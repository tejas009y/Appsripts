/**
 * ProductModule.gs — Product_Master repository/service/controller/api.
 * Product identity follows Chapter 3: SKU_ID is the permanent business key,
 * Row_UID is the ERP-internal key used for joins across sheets.
 */

const ProductRepository = {
  SHEET: 'Product_Master',

  all: function () { return BaseRepository.readActive(this.SHEET); },

  byRowUid: function (rowUid) { return BaseRepository.findByUid(this.SHEET, rowUid); },

  bySkuId: function (skuId) {
    return this.all().filter(function (p) { return p.SKU_ID === skuId; })[0] || null;
  },

  update: function (rowUid, fields) {
    const row = BaseRepository.findByUid(this.SHEET, rowUid);
    if (!row) throw new Error('Product not found: ' + rowUid);
    BaseRepository.updateFields(this.SHEET, row._row, fields);
    return this.byRowUid(rowUid);
  }
};

const ProductValidator = {
  /** Per Ch.3: GST valid, unit conversion valid, rates non-negative, brand/category required. */
  validate: function (product) {
    const errors = [];
    if (!product.Product_Name) errors.push('Product name is required');
    if (!product.Brand) errors.push('Brand is required');
    const validGst = [0, 5, 12, 18, 28, 40]; // 40 = aerated drinks (28% GST + 12% compensation cess), confirmed by real invoices
    if (validGst.indexOf(Number(product.GST_Percent)) === -1) {
      errors.push('GST% must be one of: ' + validGst.join(', ') + ' (got ' + product.GST_Percent + ')');
    }
    if (Number(product.Case_Pack) <= 0) errors.push('Case_Pack must be greater than zero');
    if (Number(product.Sell_Rate_Per_Case_InclTax) < 0) errors.push('Sell rate cannot be negative');
    if (Number(product.Purchase_Rate_Per_Case_InclTax) < 0) errors.push('Purchase rate cannot be negative');
    return errors;
  }
};

const ProductService = {

  list: function () { return ProductRepository.all(); },

  /**
   * Smart multi-key search — handles abbreviation/initials queries like
   * "SM CH 10" matching "Smoodh Chocolate Tetra 60ml-10rs" (SM/CH match
   * word-start or cross-word initials, "10" matches the embedded price/volume
   * token). See smartSearchRows in Core.gs for the exact matching rules;
   * mirrored client-side in JsCore.html for the live Billing search.
   */
  search: function (query) {
    return smartSearchRows(this.list(), query, ['SKU_ID', 'Product_Name', 'Brand', 'Packaging', 'Volume_ML', 'MRP_Per_Piece']);
  },

  getEffectiveRate: function (skuId, outletCode) {
    const product = ProductRepository.bySkuId(skuId);
    if (!product) return 0;
    const outlet = OutletRepository.byCode(outletCode);
    const tierName = outlet ? outlet.Rate_Tier : 'Standard';
    const tiers = { Standard: 1, Wholesale: 0.96, Retail: 1.05, Distributor: 0.92 };
    const multiplier = tiers[tierName] !== undefined ? tiers[tierName] : 1;
    return round2(Number(product.Sell_Rate_Per_Case_InclTax) * multiplier);
  },

  updateRates: function (rowUid, sellRate, purchaseRate, user) {
    const updated = ProductRepository.update(rowUid, {
      Sell_Rate_Per_Case_InclTax: round2(Number(sellRate)),
      Purchase_Rate_Per_Case_InclTax: round2(Number(purchaseRate))
    });
    audit('Product', 'UpdateRates', rowUid, user, 'Sell=' + sellRate + ' Purchase=' + purchaseRate);
    return updated;
  }
};

// ============================================================
// Api — thin, side-effect-documented functions callable via google.script.run
// ============================================================
function api_getProducts() { return ProductService.list(); }
function api_searchProducts(query) { return ProductService.search(query); }
function api_getEffectiveRate(skuId, outletCode) { return ProductService.getEffectiveRate(skuId, outletCode); }
function api_updateProductRates(rowUid, sellRate, purchaseRate) {
  return ProductService.updateRates(rowUid, sellRate, purchaseRate);
}
