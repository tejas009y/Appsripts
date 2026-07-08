class ChequeController {
  static list(options = {}) { return ChequeService.list(options); }
  static deposit(chequeId, date) { return ChequeService.deposit(chequeId, date); }
  static clear(chequeId, date) { return ChequeService.clear(chequeId, date); }
  static markReturned(chequeId, remarks) { return ChequeService.markReturned(chequeId, remarks); }
  static pendingDeposit() { return ChequeService.pendingDeposit(); }
  static pendingClearance() { return ChequeService.pendingClearance(); }
}
