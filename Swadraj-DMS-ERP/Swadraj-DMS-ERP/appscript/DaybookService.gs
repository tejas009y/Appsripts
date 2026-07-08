/**
 * NEW in Phase 2.
 *
 * DAYBOOK is the cash/online/cheque/credit collection register the owner
 * checks every evening -- "how much cash did we actually collect today,
 * across every invoice and every vehicle". One row per money-movement event
 * (a Sales invoice's instant collection, a standalone Payment, a Purchase
 * payment going out). Purely a reporting projection; it never drives balances
 * itself (LedgerService owns balances) so it can be rebuilt/ignored safely.
 */
class DaybookService {
  static _repo() { return new Repository('DAYBOOK'); }

  static post({ docDate, docType, docNo, partyId, cash, online, cheque, credit, reference }) {
    const amount = round2(toNumber(cash) + toNumber(online) + toNumber(cheque) + toNumber(credit));
    const row = {
      'DAYBOOK_ID': uuid(), 'Document Date': docDate || today(), 'Document Type': docType, 'Document No': docNo,
      'Party ID': partyId || '', 'Cash': round2(toNumber(cash)), 'Online': round2(toNumber(online)),
      'Cheque': round2(toNumber(cheque)), 'Credit': round2(toNumber(credit)), 'Amount': amount,
      'Reference': reference || '', 'Status': DOC_STATUS.POSTED, 'Created On': isoNow()
    };
    this._repo().insert(row);
    return row;
  }

  static forDate(dateStr) {
    return this._repo().filter(r => toDateOnly(r['Document Date']) === toDateOnly(dateStr));
  }

  static forRange(fromDate, toDate) {
    const from = new Date(fromDate).getTime();
    const to = new Date(toDate).getTime();
    return this._repo().filter(r => {
      const d = new Date(r['Document Date']).getTime();
      return d >= from && d <= to;
    });
  }

  static summary(dateStr) {
    const rows = this.forDate(dateStr || today());
    return rows.reduce((acc, r) => {
      acc.cash += toNumber(r['Cash']);
      acc.online += toNumber(r['Online']);
      acc.cheque += toNumber(r['Cheque']);
      acc.credit += toNumber(r['Credit']);
      acc.total += toNumber(r['Amount']);
      return acc;
    }, { cash: 0, online: 0, cheque: 0, credit: 0, total: 0 });
  }
}
