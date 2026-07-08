/**
 * NEW in Phase 2.
 * Every other service reads company-level config (home state, credit-limit
 * default, low-stock threshold) through here instead of hardcoding it, so an
 * owner can correct a setting from the UI without a code deploy.
 */
class SettingsService {
  static all() {
    return Cache.wrap('SETTINGS_ALL', 120, () => new Repository('SETTINGS').all());
  }

  static get(key, fallback) {
    const row = this.all().find(r => r['SETTING_KEY'] === key);
    return row ? row['VALUE'] : fallback;
  }

  static getNumber(key, fallback) {
    const v = this.get(key, undefined);
    return v === undefined ? fallback : toNumber(v);
  }

  static set(key, value, description) {
    const repo = new Repository('SETTINGS');
    const existing = repo.findByPk(key);
    if (existing) {
      repo.updateByPk(key, { 'VALUE': value, 'UPDATED_ON': isoNow() });
    } else {
      repo.insert({ 'SETTING_KEY': key, 'VALUE': value, 'DESCRIPTION': description || '', 'UPDATED_ON': isoNow() });
    }
    Cache.remove('SETTINGS_ALL');
    return this.get(key);
  }

  static homeStateCode() {
    return safeString(this.get('HOME_STATE_CODE', COMPANY_DEFAULTS.HOME_STATE_CODE));
  }

  static defaultCreditLimit() {
    return this.getNumber('DEFAULT_CREDIT_LIMIT', 5000);
  }

  static lowStockThresholdPieces() {
    return this.getNumber('LOW_STOCK_THRESHOLD_PIECES', 240);
  }
}
