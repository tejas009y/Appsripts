class ArchiveController {
  static importFromSheet() { return ArchiveImportService.importFromSheet(); }
  static importCsv(csvText, fileName) { return ArchiveImportService.importArchiveSalesCsv(csvText, fileName); }
  static list(options = {}) { return ArchiveImportService.list(options); }
  static items(archiveSalesId) { return ArchiveImportService.items(archiveSalesId); }
}
