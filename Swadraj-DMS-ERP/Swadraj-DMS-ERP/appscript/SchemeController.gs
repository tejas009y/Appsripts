class SchemeController {
  static list(options = {}) { return SchemeService.list(options); }
  static save(data) { return isBlank(data['SCHEME_ID']) ? SchemeService.create(data) : SchemeService.update(data); }
  static delete(id) { return SchemeService.delete(id); }
  static activeForSku(skuId) { return SchemeService.activeForSku(skuId); }
}
