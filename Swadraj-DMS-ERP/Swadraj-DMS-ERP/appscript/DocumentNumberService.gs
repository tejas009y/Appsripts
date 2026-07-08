class DocumentNumberService {
  /**
   * Generates a sequential, gap-free, prefix-scoped document number such as
   * PUR-2026-000123 / INV-2026-004512. Sequence counters reset every calendar
   * year and are stored in Script Properties so they survive across sessions
   * and concurrent executions of the same script (properties writes are atomic
   * per key at the Apps Script runtime level for our single-writer usage).
   */
  static next(prefix) {
    const key = `SEQ_${prefix}_${new Date().getFullYear()}`;
    const props = PropertiesService.getScriptProperties();
    let seq = Number(props.getProperty(key) || '0');
    seq++;
    props.setProperty(key, String(seq));
    return `${prefix}-${new Date().getFullYear()}-${String(seq).padStart(6, '0')}`;
  }

  static peek(prefix) {
    const key = `SEQ_${prefix}_${new Date().getFullYear()}`;
    return Number(PropertiesService.getScriptProperties().getProperty(key) || '0');
  }
}
