/**
 * NEW in Phase 2.
 *
 * Real invoices in this business prove the rule is NOT "always CGST+SGST":
 *   - Bisleri / Anmol Agro / Reliance (all GSTIN state code 27, Maharashtra)
 *     -> intrastate -> CGST + SGST, split evenly.
 *   - Masti Beverages (GSTIN state code 24, Gujarat) shipping into Maharashtra
 *     -> interstate -> IGST only, no CGST/SGST line.
 *
 * So the split must be decided per-document by comparing the OTHER PARTY's
 * GSTIN state code (first 2 digits) against the company's home state code
 * (SettingsService.homeStateCode()), not hardcoded.
 *
 * Every Sales invoice in the current outlet data is Maharashtra, so in
 * practice Sales will always resolve to CGST+SGST -- but the logic must stay
 * generic, because outlet data (or interstate purchases) will keep growing.
 */
class GstEngine {
  static isInterstate(partyGstin) {
    const home = SettingsService.homeStateCode();
    const partyState = safeString(partyGstin).trim().substring(0, 2);
    if (!partyState) return false; // no GSTIN on file (unregistered retailer) -> assume intrastate
    return partyState !== home;
  }

  /**
   * taxableAmount: line or document taxable value (GST-exclusive).
   * gstPercent: total GST rate for the line (e.g. 5, 12, 40).
   * partyGstin: the other party's GSTIN (supplier or outlet).
   * Returns { cgst, sgst, igst, totalTax, totalWithTax }.
   */
  static split(taxableAmount, gstPercent, partyGstin) {
    const taxable = round2(toNumber(taxableAmount));
    const rate = toNumber(gstPercent);
    const totalTax = round2(taxable * rate / 100);

    if (this.isInterstate(partyGstin)) {
      return { cgst: 0, sgst: 0, igst: totalTax, totalTax, totalWithTax: round2(taxable + totalTax) };
    }
    const half = round2(totalTax / 2);
    // guard against a rounding penny being lost/gained on the second half
    const sgst = round2(totalTax - half);
    return { cgst: half, sgst: sgst, igst: 0, totalTax, totalWithTax: round2(taxable + totalTax) };
  }

  /** Splits a tax-inclusive rate into net + tax, then applies interstate/intrastate. */
  static splitInclusive(inclusiveAmount, gstPercent, partyGstin) {
    const rate = toNumber(gstPercent);
    const inclusive = round2(toNumber(inclusiveAmount));
    const taxable = rate > 0 ? round2(inclusive / (1 + rate / 100)) : inclusive;
    return Object.assign({ taxable }, this.split(taxable, rate, partyGstin));
  }
}
