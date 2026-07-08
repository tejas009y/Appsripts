class PurchaseItemsRepository extends Repository {
  constructor() { super('PURCHASE_ITEMS'); }
  byPurchaseId(purchaseId) { return this.filter(r => safeString(r['PURCHASE_ID']) === safeString(purchaseId)); }
}
