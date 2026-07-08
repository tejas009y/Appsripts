class ProductController {
  static list(options = {}) { return ProductService.list(options); }
  static search(keyword) { return ProductService.search(keyword); }
  static save(data) { return safeString(data['SKU_ID']).trim() === '' ? ProductService.create(data) : ProductService.update(data); }
  static delete(skuId) { return ProductService.delete(skuId); }
  static get(skuId) { return ProductService.getBySkuId(skuId); }
}
