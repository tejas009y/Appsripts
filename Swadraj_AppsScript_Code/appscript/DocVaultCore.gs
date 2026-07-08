/**
 * DocVaultCore.gs — Document Vault RBAC foundation.
 * Roles: Admin (full access), Editor (upload/edit/check-in-out, cannot
 * change roles or delete other users' documents), Viewer (view/download only).
 *
 * NOTE: this is Foundation Phase only. Search, OCR-based auto-tagging, and
 * Approval Workflows are intentionally not implemented yet — see README.
 */

const DV_ROLES = ['Admin', 'Editor', 'Viewer'];

const DVUserRepository = {
  SHEET: 'DV_User',
  all: function () { return BaseRepository.readActive(this.SHEET); },
  byEmail: function (email) {
    return this.all().filter(function (u) { return u.Email === email; })[0] || null;
  },
  insert: function (obj) { return BaseRepository.insert(this.SHEET, 'DVU', obj); }
};

const DVAuthService = {

  /** Resolves the current Apps Script session user to a DV_User record, auto-provisioning as Viewer on first login. */
  getCurrentUser: function () {
    const email = Session.getActiveUser().getEmail();
    if (!email) throw new Error('Could not determine the current user — Apps Script session has no active user email.');
    let user = DVUserRepository.byEmail(email);
    if (!user) {
      user = DVUserRepository.insert({ Email: email, Display_Name: email.split('@')[0], Role: 'Viewer' });
      audit('DocVault', 'AutoProvisionUser', user.Row_UID, email, 'First login, defaulted to Viewer');
    }
    return user;
  },

  requireRole: function (allowedRoles) {
    const user = this.getCurrentUser();
    if (allowedRoles.indexOf(user.Role) === -1) {
      throw new Error('This action requires role: ' + allowedRoles.join(' or ') + ' (you are: ' + user.Role + ')');
    }
    return user;
  },

  /** Admin-only: change another user's role. */
  setUserRole: function (targetEmail, newRole, actingUser) {
    this.requireRole(['Admin']);
    if (DV_ROLES.indexOf(newRole) === -1) throw new Error('Invalid role: ' + newRole);
    const target = DVUserRepository.byEmail(targetEmail);
    if (!target) throw new Error('User not found: ' + targetEmail);
    BaseRepository.updateFields('DV_User', target._row, { Role: newRole });
    dvAudit(null, 'RoleChange', actingUser, targetEmail + ' -> ' + newRole);
    return { email: targetEmail, role: newRole };
  },

  listUsers: function () {
    this.requireRole(['Admin']);
    return DVUserRepository.all();
  }
};

/** Document-Vault-specific audit entry (kept separate from the ERP's Audit_Log for clarity). */
function dvAudit(documentUid, action, user, details) {
  BaseRepository.insert('DV_Audit_Log', 'DVA', {
    Event_Date: nowStr(),
    Document_UID: documentUid || '',
    Action: action,
    User: user || Session.getActiveUser().getEmail() || 'Unknown',
    Details: details || ''
  });
}

function api_dv_getCurrentUser() { return DVAuthService.getCurrentUser(); }
function api_dv_listUsers() { return DVAuthService.listUsers(); }
function api_dv_setUserRole(targetEmail, newRole) { return DVAuthService.setUserRole(targetEmail, newRole); }
