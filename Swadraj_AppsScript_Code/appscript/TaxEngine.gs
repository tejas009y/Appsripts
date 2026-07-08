/**
 * TaxEngine.gs — GST calculation engine.
 *
 * Rates in Product_Master are stored TAX-INCLUSIVE (per case). This engine
 * back-calculates the taxable (excl. tax) value, splits GST 50/50 into
 * CGST/SGST (intra-state Maharashtra — per your instruction, IGST fields
 * exist in the schema for interstate suppliers like Masti Beverages, but
 * are not required in the day-to-day billing UI), and rounds the grand
 * total to the nearest Rupee.
 *
 * VERIFIED against two independent real Swadraj invoices this session:
 *   SA/26-27/4197: SM Chocolate 15 Box @ Rs.320 (5%) + SM Hazelnut 5 Box @
 *     Rs.320 (5%) + Appy Fizz 15 Box @ Rs.460 (40%) -> Grand Total Rs.13,300.00 (exact match)
 *   SA/26-27/4227: Frooti 1 Box @ Rs.463 (5%) + SM Carmale 1 Box @ Rs.555 (5%)
 *     + SM Hazelnut 1 Box @ Rs.555 (5%) + Appy Fizz 1 Box @ Rs.370.01 (40%)
 *     -> Grand Total Rs.1,943.00 (exact match)
 */

/**
 * @param {Array<{rowTotal:number, gstPercent:number}>} lines - tax-inclusive line totals
 * @returns {{taxSummary:Array, taxableValue:number, totalTax:number, roundOff:number, grandTotal:number}}
 */
function calculateInvoiceTaxSummary(lines) {
  const slabTotals = {};
  lines.forEach(function (line) {
    const key = line.gstPercent;
    slabTotals[key] = (slabTotals[key] || 0) + line.rowTotal;
  });

  const taxSummary = Object.keys(slabTotals).map(function (gstStr) {
    const gstPercent = Number(gstStr);
    const rowTotalSum = slabTotals[gstStr];
    const taxable = rowTotalSum / (1 + gstPercent / 100);
    const totalTaxForSlab = rowTotalSum - taxable;
    const halfRate = gstPercent / 2;
    const halfTax = totalTaxForSlab / 2;
    return {
      GST_Percent: gstPercent,
      Taxable_Value: round2(taxable),
      CGST_Rate: halfRate,
      CGST_Amount: round2(halfTax),
      SGST_Rate: halfRate,
      SGST_Amount: round2(halfTax),
      Total_Tax: round2(totalTaxForSlab)
    };
  }).sort(function (a, b) { return a.GST_Percent - b.GST_Percent; });

  const taxableValue = round2(taxSummary.reduce(function (s, t) { return s + t.Taxable_Value; }, 0));
  const totalTax = round2(taxSummary.reduce(function (s, t) { return s + t.Total_Tax; }, 0));
  const preRoundGrandTotal = taxableValue + totalTax;
  const grandTotal = Math.round(preRoundGrandTotal);
  const roundOff = round2(grandTotal - preRoundGrandTotal);

  return { taxSummary: taxSummary, taxableValue: taxableValue, totalTax: totalTax, roundOff: roundOff, grandTotal: grandTotal };
}

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function numberToWordsIndian(n) {
  // Returns "" for 0 so recursive callers cleanly omit empty remainders
  // (e.g. 13000 -> "Thirteen Thousand", not "Thirteen Thousand Zero").
  if (n === 0) return "";
  if (n < 20) return ONES[n];
  if (n < 100) return (TENS[Math.floor(n / 10)] + " " + ONES[n % 10]).trim();
  if (n < 1000) return (ONES[Math.floor(n / 100)] + " Hundred " + numberToWordsIndian(n % 100)).trim();
  if (n < 100000) return (numberToWordsIndian(Math.floor(n / 1000)) + " Thousand " + numberToWordsIndian(n % 1000)).trim();
  if (n < 10000000) return (numberToWordsIndian(Math.floor(n / 100000)) + " Lakh " + numberToWordsIndian(n % 100000)).trim();
  return (numberToWordsIndian(Math.floor(n / 10000000)) + " Crore " + numberToWordsIndian(n % 10000000)).trim();
}

/** "INR Thirteen Thousand Three Hundred Only" — matches the real invoice's printed format exactly. */
function amountInWords(amount) {
  const rupees = Math.floor(amount);
  const paise = Math.round((amount - rupees) * 100);
  const rupeeWords = rupees === 0 ? 'Zero' : numberToWordsIndian(rupees);
  let result = 'INR ' + rupeeWords;
  if (paise > 0) result += ' and ' + numberToWordsIndian(paise) + ' Paise';
  return result + ' Only';
}

/** Formats a number in the Indian digit-grouping system: Rs.1,23,456.00 */
function formatIndianCurrency(amount) {
  const fixed = amount.toFixed(2);
  const parts = fixed.split('.');
  const intPart = parts[0], decPart = parts[1];
  const isNegative = intPart.charAt(0) === '-';
  const digits = isNegative ? intPart.slice(1) : intPart;
  let formatted;
  if (digits.length <= 3) {
    formatted = digits;
  } else {
    const lastThree = digits.slice(-3);
    const rest = digits.slice(0, -3);
    const restFormatted = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    formatted = restFormatted + ',' + lastThree;
  }
  return (isNegative ? '-' : '') + '\u20b9' + formatted + '.' + decPart;
}
