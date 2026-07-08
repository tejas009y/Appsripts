class ProductRepository extends Repository {
  constructor() {
    super('MASTER_PRODUCTS');
  }

  findBySkuId(skuId) {
    return this.all().find(r => safeString(r['SKU_ID']) === safeString(skuId)) || null;
  }

  findBySkuCode(skuCode) {
    return this.all().find(r => safeString(r['SKU_CODE']) === safeString(skuCode)) || null;
  }

  search(keyword) {
    return super.search(keyword, ['SKU_ID', 'SKU_CODE', 'Product Name', 'Brand', 'Category', 'Package Type', 'HSN']);
  }

  list(options = {}) {
    let rows = this.all();
    if (options.keyword) rows = this.search(options.keyword);
    if (options.status) rows = rows.filter(r => safeString(r['Status']).toUpperCase() === safeString(options.status).toUpperCase());
    rows.sort((a, b) => safeString(a['Product Name']).localeCompare(safeString(b['Product Name'])));
    return rows;
  }
}
