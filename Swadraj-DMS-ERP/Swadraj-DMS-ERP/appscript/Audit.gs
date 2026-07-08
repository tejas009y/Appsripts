class Audit {
  static log(module, action, docNo, beforeObj, afterObj) {
    try {
      const repo = new Repository('AUDIT');
      let user = 'SYSTEM';
      try { user = Session.getActiveUser().getEmail() || 'SYSTEM'; } catch (e) { /* anonymous web app */ }
      repo.insert({
        'AUDIT_ID': uuid(),
        'Timestamp': isoNow(),
        'User': user,
        'Module': module,
        'Action': action,
        'Document No': docNo || '',
        'Before JSON': beforeObj ? JSON.stringify(beforeObj) : '',
        'After JSON': afterObj ? JSON.stringify(afterObj) : '',
        'IP': '',
        'Created On': isoNow()
      });
    } catch (e) {
      // Audit must never block a business transaction.
      Logger.log(`Audit.log failed: ${e.message}`);
    }
  }
}
