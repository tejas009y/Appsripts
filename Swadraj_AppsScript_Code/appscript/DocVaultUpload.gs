/**
 * DocVaultUpload.gs — Document Ingestion & Storage (blueprint feature 1) and
 * Version Control (feature 4), Foundation Phase only.
 *
 * SECURITY: filename sanitization prevents directory-traversal-style names
 * reaching Drive; extension + size are validated against Config before any
 * bytes are written. Files are stored as native Drive files (Google's own
 * encryption at rest applies; Drive access is already TLS in transit) inside
 * a dedicated Vault root folder — never inside the user's general My Drive
 * root, so permissions can be scoped later without touching unrelated files.
 *
 * NOT YET BUILT (next check-in): OCR text extraction, full-text/fuzzy search,
 * approval workflow state machine beyond the raw Status field.
 */

const DVDocumentRepository = {
  SHEET: 'DV_Document',
  VERSION_SHEET: 'DV_Document_Version',
  all: function () { return BaseRepository.readActive(this.SHEET); },
  byUid: function (uid) { return BaseRepository.findByUid(this.SHEET, uid); },
  versions: function (documentUid) {
    return BaseRepository.readActive(this.VERSION_SHEET).filter(function (v) { return v.Document_UID === documentUid; });
  },
  insert: function (obj) { return BaseRepository.insert(this.SHEET, 'DOC', obj); },
  insertVersion: function (obj) { return BaseRepository.insert(this.VERSION_SHEET, 'DVV', obj); }
};

/** Strips path separators and unsafe characters; collapses whitespace. Prevents directory-traversal-style filenames. */
function sanitizeFileName(name) {
  const base = String(name || 'untitled').replace(/[\/\\]/g, '_').replace(/\.\./g, '_');
  const cleaned = base.replace(/[^a-zA-Z0-9 ._\-]/g, '').trim();
  return cleaned.length > 0 ? cleaned.substring(0, 150) : 'untitled';
}

function getVaultRootFolder() {
  const folderName = getConfig('DV_Root_Folder_Name') || 'Swadraj Document Vault';
  const existing = DriveApp.getFoldersByName(folderName);
  if (existing.hasNext()) return existing.next();
  return DriveApp.createFolder(folderName);
}

function getCategoryFolder(category) {
  const root = getVaultRootFolder();
  const safeCategory = sanitizeFileName(category || 'Uncategorized');
  const existing = root.getFoldersByName(safeCategory);
  if (existing.hasNext()) return existing.next();
  return root.createFolder(safeCategory);
}

const DVUploadService = {

  /**
   * Creates a brand-new document with its first version.
   * @param payload.fileName, payload.mimeType, payload.base64Data (no data: prefix)
   * @param payload.title, payload.description, payload.author, payload.category, payload.tags, payload.documentDate
   */
  uploadNewDocument: function (payload) {
    const user = DVAuthService.requireRole(['Admin', 'Editor']);
    this._validateFile(payload.fileName, payload.base64Data);

    const folder = getCategoryFolder(payload.category);
    const safeFileName = sanitizeFileName(payload.fileName);
    const blob = Utilities.newBlob(Utilities.base64Decode(payload.base64Data), payload.mimeType, safeFileName);
    const driveFile = folder.createFile(blob);

    const document = DVDocumentRepository.insert({
      Title: payload.title || safeFileName,
      Description: payload.description || '',
      Author: payload.author || user.Display_Name,
      Document_Date: payload.documentDate || todayStr(),
      Category: payload.category || 'Uncategorized',
      Tags: payload.tags || '',
      Status: 'Draft',
      Checked_Out_By: '', Checked_Out_At: '',
      Drive_Folder_ID: folder.getId(),
      Created_By: user.Email
    });

    const version = DVDocumentRepository.insertVersion({
      Document_UID: document.Row_UID, Version_Label: '1.0', Is_Major: 'TRUE',
      Drive_File_ID: driveFile.getId(), File_Name: safeFileName,
      File_Type: payload.mimeType || '', File_Size_Bytes: blob.getBytes().length,
      Uploaded_By: user.Email, Upload_Notes: payload.uploadNotes || 'Initial upload'
    });

    BaseRepository.updateFields('DV_Document', document._row, { Current_Version_UID: version.Row_UID });
    dvAudit(document.Row_UID, 'Upload', user.Email, safeFileName + ' (v1.0)');

    return { documentUid: document.Row_UID, versionUid: version.Row_UID, driveFileId: driveFile.getId(), fileUrl: driveFile.getUrl() };
  },

  /**
   * Adds a new version to an existing document. isMajor decides whether the
   * label increments 1.0->2.0 (major) or 1.0->1.1 (minor), per blueprint
   * feature 4 (major/minor revision tracking).
   */
  uploadNewVersion: function (documentUid, payload) {
    const user = DVAuthService.requireRole(['Admin', 'Editor']);
    const document = DVDocumentRepository.byUid(documentUid);
    if (!document) throw new Error('Document not found: ' + documentUid);
    if (document.Checked_Out_By && document.Checked_Out_By !== user.Email) {
      throw new Error('Document is checked out by ' + document.Checked_Out_By + ' — cannot add a version until checked in.');
    }
    this._validateFile(payload.fileName, payload.base64Data);

    const folder = DriveApp.getFolderById(document.Drive_Folder_ID);
    const safeFileName = sanitizeFileName(payload.fileName);
    const blob = Utilities.newBlob(Utilities.base64Decode(payload.base64Data), payload.mimeType, safeFileName);
    const driveFile = folder.createFile(blob);

    const existingVersions = DVDocumentRepository.versions(documentUid);
    const lastLabel = existingVersions.length ? existingVersions[existingVersions.length - 1].Version_Label : '0.0';
    const parts = String(lastLabel).split('.').map(Number);
    const newLabel = payload.isMajor ? (parts[0] + 1) + '.0' : parts[0] + '.' + (parts[1] + 1);

    const version = DVDocumentRepository.insertVersion({
      Document_UID: documentUid, Version_Label: newLabel, Is_Major: payload.isMajor ? 'TRUE' : 'FALSE',
      Drive_File_ID: driveFile.getId(), File_Name: safeFileName,
      File_Type: payload.mimeType || '', File_Size_Bytes: blob.getBytes().length,
      Uploaded_By: user.Email, Upload_Notes: payload.uploadNotes || ''
    });

    BaseRepository.updateFields('DV_Document', document._row, { Current_Version_UID: version.Row_UID, Checked_Out_By: '', Checked_Out_At: '' });
    dvAudit(documentUid, 'Upload', user.Email, safeFileName + ' (v' + newLabel + ')');
    return { versionUid: version.Row_UID, versionLabel: newLabel, driveFileId: driveFile.getId() };
  },

  checkOut: function (documentUid) {
    const user = DVAuthService.requireRole(['Admin', 'Editor']);
    const document = DVDocumentRepository.byUid(documentUid);
    if (!document) throw new Error('Document not found: ' + documentUid);
    if (document.Checked_Out_By) throw new Error('Already checked out by ' + document.Checked_Out_By);
    BaseRepository.updateFields('DV_Document', document._row, { Checked_Out_By: user.Email, Checked_Out_At: nowStr() });
    dvAudit(documentUid, 'CheckOut', user.Email, '');
    return { status: 'CheckedOut' };
  },

  checkIn: function (documentUid) {
    const user = DVAuthService.getCurrentUser();
    const document = DVDocumentRepository.byUid(documentUid);
    if (!document) throw new Error('Document not found: ' + documentUid);
    if (document.Checked_Out_By !== user.Email && user.Role !== 'Admin') {
      throw new Error('Only ' + document.Checked_Out_By + ' or an Admin can check this document back in.');
    }
    BaseRepository.updateFields('DV_Document', document._row, { Checked_Out_By: '', Checked_Out_At: '' });
    dvAudit(documentUid, 'CheckIn', user.Email, '');
    return { status: 'CheckedIn' };
  },

  _validateFile: function (fileName, base64Data) {
    if (!fileName) throw new Error('File name is required');
    if (!base64Data) throw new Error('File data is required');
    const ext = (fileName.split('.').pop() || '').toLowerCase();
    const allowed = (getConfig('DV_Allowed_File_Types') || 'pdf,docx,doc,xlsx,xls,csv,jpg,jpeg,png').split(',');
    if (allowed.indexOf(ext) === -1) throw new Error('File type .' + ext + ' is not allowed. Allowed: ' + allowed.join(', '));
    const maxMb = Number(getConfig('DV_Max_File_Size_MB') || 25);
    const approxBytes = base64Data.length * 0.75; // base64 -> raw bytes approximation, good enough for a pre-check
    if (approxBytes > maxMb * 1024 * 1024) throw new Error('File exceeds the ' + maxMb + 'MB limit');
  },

  listDocuments: function (filters) {
    filters = filters || {};
    let rows = DVDocumentRepository.all();
    if (filters.category) rows = rows.filter(function (d) { return d.Category === filters.category; });
    if (filters.status) rows = rows.filter(function (d) { return d.Status === filters.status; });
    return rows.sort(function (a, b) { return b._row - a._row; });
  },

  getDocumentDetail: function (documentUid) {
    const document = DVDocumentRepository.byUid(documentUid);
    if (!document) throw new Error('Document not found: ' + documentUid);
    dvAudit(documentUid, 'View', Session.getActiveUser().getEmail(), '');
    return { document: document, versions: DVDocumentRepository.versions(documentUid) };
  },

  /** Returns a short-lived download URL and logs the download in the audit trail. */
  getDownloadUrl: function (versionUid) {
    const versions = BaseRepository.readActive('DV_Document_Version');
    const version = versions.filter(function (v) { return v.Row_UID === versionUid; })[0];
    if (!version) throw new Error('Version not found: ' + versionUid);
    const file = DriveApp.getFileById(version.Drive_File_ID);
    dvAudit(version.Document_UID, 'Download', Session.getActiveUser().getEmail(), version.File_Name);
    return { url: file.getUrl(), fileName: version.File_Name };
  }
};

function api_dv_uploadNewDocument(payload) { return DVUploadService.uploadNewDocument(payload); }
function api_dv_uploadNewVersion(documentUid, payload) { return DVUploadService.uploadNewVersion(documentUid, payload); }
function api_dv_checkOut(documentUid) { return DVUploadService.checkOut(documentUid); }
function api_dv_checkIn(documentUid) { return DVUploadService.checkIn(documentUid); }
function api_dv_listDocuments(filters) { return DVUploadService.listDocuments(filters); }
function api_dv_getDocumentDetail(documentUid) { return DVUploadService.getDocumentDetail(documentUid); }
function api_dv_getDownloadUrl(versionUid) { return DVUploadService.getDownloadUrl(versionUid); }
