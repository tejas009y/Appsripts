class SalesItemsRepository extends Repository {
  constructor() { super('SALES_ITEMS'); }
  bySalesId(salesId) { return this.filter(r => safeString(r['SALES_ID']) === safeString(salesId)); }
}
