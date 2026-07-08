/**
 * Multi-token, multi-field prefix search ("smart search") for the Product
 * and Outlet pickers used throughout Sales/Purchase/Logistics/Schemes.
 *
 * The query is split into tokens on whitespace, and each token is matched
 * independently against a weighted set of fields -- so "SM CH 10" against a
 * product named "Smoodh Chocolate Tetra 60ml-10rs" (Brand=Smoodh,
 * Category=Chocolate, MRP=10) matches "SM" on Brand, "CH" on Category, and
 * "10" on MRP (or the "10RS" word inside the product name) -- three
 * independent token hits, which is what pushes it to the top of the results
 * even though no single field contains the literal string "SM CH 10".
 *
 * A token matches a field if it's a prefix of the field's full value OR a
 * prefix of any individual word inside it (so "10" matches the word "10RS"
 * embedded in a longer name, not just a field that starts with "10").
 * Records need at least one matching token to appear at all; ranking is by
 * (tokens matched, then weighted score) so the closest match always wins.
 *
 * O(records x tokens x fields) per call -- for 139 products or ~1,400
 * outlets this is a few thousand string comparisons, comfortably sub-50ms,
 * so no caching is needed (unlike the ledger/stock maps, which cache because
 * they're read on every dashboard render, not once per keystroke pause).
 */
class SmartSearchService {
  static _tokenize(query) {
    return safeString(query).toUpperCase().split(/\s+/).map(t => t.trim()).filter(Boolean);
  }

  static _words(value) {
    return safeString(value).toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
  }

  /** fieldGroups: [{ weight, values: [rawValue, ...] }, ...] */
  static _score(tokens, fieldGroups) {
    let score = 0, matchedTokens = 0;
    tokens.forEach(token => {
      let hit = false;
      fieldGroups.forEach(group => {
        group.values.forEach(raw => {
          if (raw === undefined || raw === null || raw === '') return;
          const upper = String(raw).toUpperCase();
          if (upper.startsWith(token)) { score += group.weight * 2; hit = true; return; }
          if (this._words(raw).some(w => w.startsWith(token))) { score += group.weight; hit = true; }
        });
      });
      if (hit) matchedTokens++;
    });
    return { score, matchedTokens };
  }

  static _rank(records, tokens, fieldGroupsFn, limit) {
    if (!tokens.length) return records.slice(0, limit);
    const scored = records.map(record => {
      const { score, matchedTokens } = this._score(tokens, fieldGroupsFn(record));
      return { record, score, matchedTokens };
    }).filter(r => r.matchedTokens > 0);
    scored.sort((a, b) => (b.matchedTokens - a.matchedTokens) || (b.score - a.score));
    return scored.slice(0, limit).map(r => r.record);
  }

  static searchProducts(query, limit) {
    const tokens = this._tokenize(query);
    const products = new ProductRepository().filter(p => safeString(p['Status']).toUpperCase() !== ENTITY_STATUS.INACTIVE);
    return this._rank(products, tokens, p => ([
      { weight: 5, values: [p['SKU_CODE']] },
      { weight: 4, values: [p['Brand']] },
      { weight: 4, values: [p['Category']] },
      { weight: 3, values: [p['Package Type'], p['Net Qty'], p['MRP']] },
      { weight: 2, values: [p['Product Name']] },
      { weight: 1, values: [p['HSN']] }
    ]), limit || 20);
  }

  static searchOutlets(query, limit) {
    const tokens = this._tokenize(query);
    const outlets = new OutletRepository().filter(o => safeString(o['Status']).toUpperCase() !== ENTITY_STATUS.INACTIVE);
    return this._rank(outlets, tokens, o => ([
      { weight: 5, values: [o['Outlet Code']] },
      { weight: 4, values: [o['Outlet Name']] },
      { weight: 3, values: [o['Beat'], o['Route']] },
      { weight: 2, values: [o['Owner'], o['Phone']] }
    ]), limit || 20);
  }

  static searchSuppliers(query, limit) {
    const tokens = this._tokenize(query);
    const suppliers = new SupplierRepository().filter(s => safeString(s['Status']).toUpperCase() !== ENTITY_STATUS.INACTIVE);
    return this._rank(suppliers, tokens, s => ([
      { weight: 5, values: [s['Supplier Name']] },
      { weight: 3, values: [s['City'], s['State']] },
      { weight: 2, values: [s['GSTIN'], s['Contact Person']] }
    ]), limit || 20);
  }
}
