class SmartSearchController {
  static products(query, limit) { return SmartSearchService.searchProducts(query, limit); }
  static outlets(query, limit) { return SmartSearchService.searchOutlets(query, limit); }
  static suppliers(query, limit) { return SmartSearchService.searchSuppliers(query, limit); }
}
