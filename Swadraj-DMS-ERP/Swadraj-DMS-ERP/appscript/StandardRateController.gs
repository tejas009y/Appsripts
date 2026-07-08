class StandardRateController {
  static getRate(outletId, skuId) { return StandardRateService.getRate(outletId, skuId); }
  static setRate(data) { return StandardRateService.setRate(data.outletId, data.skuId, data.rate, data.source); }
  static forOutlet(outletId) { return StandardRateService.forOutlet(outletId); }
  static deriveFromArchive() { return StandardRateService.deriveFromArchive(); }
}
