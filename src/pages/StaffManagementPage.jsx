import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useHospital } from '../context/HospitalContext';
import { useStaff } from '../hooks/useStaff';
import { useDepartments } from '../hooks/useDepartments';
import {
  createUserAccount,
  setUserActiveStatus,
  resetStaffPassword,
  updateUserRoleAndDepartment
} from '../services/userService';
import { UserCheck, Plus, KeyRound, Power, Phone, Search, User } from 'lucide-react';
import { BottomSheet } from '../components/common/BottomSheet';
import { ConfirmationDialog } from '../components/common/ConfirmationDialog';

export const StaffManagementPage = () => {
  const { currentUser, can, roles } = useAuth();
  const { showToast } = useHospital();

  const isSuperAdmin = currentUser?.role === roles.SUPER_ADMIN;
  const { staff, loading } = useStaff(currentUser?.departmentId, isSuperAdmin);
  const { departments } = useDepartments();

  const [searchTerm, setSearchTerm] = useState('');
  const [isAddStaffOpen, setIsAddStaffOpen] = useState(false);
  const [toggleConfirmMember, setToggleConfirmMember] = useState(null);
  const [resetMember, setResetMember] = useState(null);
  const [tempResetPassword, setTempResetPassword] = useState('');
  const [saving, setSaving] = useState(false);

  // Add Staff Form
  const [name, setName] = useState('');
  const [qualification, setQualification] = useState('MBBS, PG Trainee');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mobile, setMobile] = useState('');
  const [role, setRole] = useState('staff');
  const [designation, setDesignation] = useState('PG');
  const [departmentId, setDepartmentId] = useState(
    isSuperAdmin ? 'dept-er' : currentUser?.departmentId || 'dept-er'
  );
  const [shift, setShift] = useState('Night');

  const filteredStaff = staff.filter(
    (s) =>
      (s.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (s.email || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (s.designation || s.role || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !password) return;

    try {
      setSaving(true);
      const effectiveDept = isSuperAdmin ? departmentId : currentUser.departmentId;
      await createUserAccount({
        name: name.trim(),
        email: email.trim(),
        password,
        mobile: mobile.trim() || '+91 98000 00000',
        role: isSuperAdmin ? role : 'staff',
        designation,
        qualification: qualification.trim(),
        departmentId: effectiveDept,
        shift
      });

      showToast(
        `Login created for ${name}`,
        'success',
        `Sign in at ${(isSuperAdmin ? role : 'staff') === 'hod' ? '/hod/login' : '/staff/login'}`
      );
      setName('');
      setEmail('');
      setPassword('');
      setMobile('');
      setIsAddStaffOpen(false);
    } catch (err) {
      showToast(err?.message || 'Failed to create staff account', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async () => {
    if (!toggleConfirmMember) return;
    try {
      await setUserActiveStatus(toggleConfirmMember.uid, !toggleConfirmMember.active);
      showToast(
        `${toggleConfirmMember.name} ${toggleConfirmMember.active ? 'deactivated' : 'activated'}`,
        'info'
      );
      setToggleConfirmMember(null);
    } catch (err) {
      showToast(err?.message || 'Action denied', 'error');
    }
  };

  const handlePasswordResetSubmit = async (e) => {
    e.preventDefault();
    if (!resetMember) return;
    try {
      setSaving(true);
      const res = await resetStaffPassword(
        resetMember.uid,
        tempResetPassword.trim() || undefined
      );
      showToast(res.message || 'Password reset completed', 'success');
      setResetMember(null);
      setTempResetPassword('');
    } catch (err) {
      showToast(err?.message || 'Failed to reset password', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 max-w-4xl mx-auto pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <UserCheck className="w-6 h-6 text-medical-600 dark:text-medical-400" />
            {isSuperAdmin ? 'Hospital User Directory' : 'ER Staff & PG Roster Management'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Provisioned securely via Firebase Admin SDK with custom claims &amp; audit logging
          </p>
        </div>

        {can('MANAGE_STAFF') && (
          <button
            onClick={() => setIsAddStaffOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-medical-600 hover:bg-medical-700 text-white font-bold text-xs shadow-sm transition-colors min-h-[44px] shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Staff Member</span>
          </button>
        )}
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search by staff name, role, email..."
          className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white min-h-[44px]"
        />
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 animate-pulse">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-36 rounded-3xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredStaff.map((member) => (
            <div
              key={member.uid}
              className={`p-4 rounded-3xl border bg-white dark:bg-slate-900 transition-all ${
                member.active
                  ? 'border-slate-200 dark:border-slate-800 shadow-xs'
                  : 'border-slate-300 dark:border-slate-800 opacity-60 bg-slate-50 dark:bg-slate-950'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-medical-600/10 text-medical-700 dark:text-medical-300 flex items-center justify-center shrink-0">
                    <User className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white">{member.name}</h3>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-medical-50 dark:bg-medical-950/60 text-medical-700 dark:text-medical-300 border border-medical-200 dark:border-medical-800">
                        {member.designation || member.role}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {member.qualification || member.email}
                    </p>
                  </div>
                </div>

                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    member.active
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                      : 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                  }`}
                >
                  {member.active ? 'Active' : 'Disabled'}
                </span>
              </div>

              <div className="mt-3.5 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2 text-xs">
                <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  <span className="font-mono text-[11px]">{member.mobile || '-'}</span>
                </div>
                <div className="text-right">
                  <span className="text-[11px] font-semibold text-slate-500">
                    Shift: <strong className="text-slate-800 dark:text-slate-200">{member.shift}</strong>
                  </span>
                </div>
              </div>

              {isSuperAdmin && member.uid !== currentUser.uid && (
                <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/60 flex items-center gap-2 text-[11px]">
                  <span className="text-slate-400 font-semibold">Dept:</span>
                  <select
                    value={member.departmentId}
                    onChange={async (e) => {
                      await updateUserRoleAndDepartment(member.uid, member.role, e.target.value);
                      showToast(`Transferred ${member.name} to ${e.target.value}`, 'success');
                    }}
                    className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px]"
                  >
                    <option value="ALL">ALL</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {can('MANAGE_STAFF') && member.uid !== currentUser.uid && (
                <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => setResetMember(member)}
                    className="flex items-center gap-1 text-slate-500 hover:text-medical-600 font-semibold min-h-[36px]"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Reset Password</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setToggleConfirmMember(member)}
                    className={`flex items-center gap-1 font-semibold min-h-[36px] ${
                      member.active ? 'text-red-600 hover:text-red-700' : 'text-emerald-600 hover:text-emerald-700'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>{member.active ? 'Deactivate' : 'Activate'}</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <ConfirmationDialog
        isOpen={!!toggleConfirmMember}
        onClose={() => setToggleConfirmMember(null)}
        onConfirm={handleToggleActive}
        title={`${toggleConfirmMember?.active ? 'Deactivate' : 'Activate'} Staff Account?`}
        message={`This immediately ${
          toggleConfirmMember?.active ? 'blocks' : 'restores'
        } Firebase Auth login and revokes active tokens for ${toggleConfirmMember?.name}.`}
        confirmText={toggleConfirmMember?.active ? 'Deactivate Account' : 'Activate Account'}
        isDanger={toggleConfirmMember?.active}
      />

      {/* Reset Password Sheet */}
      <BottomSheet
        isOpen={!!resetMember}
        onClose={() => setResetMember(null)}
        title={`Reset Password: ${resetMember?.name || ''}`}
        subtitle="Forces password change on next login"
      >
        <form onSubmit={handlePasswordResetSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Temporary Password (Optional — leave blank to generate reset link)
            </label>
            <input
              type="text"
              value={tempResetPassword}
              onChange={(e) => setTempResetPassword(e.target.value)}
              placeholder="e.g. TempPass@2026"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
            />
          </div>
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setResetMember(null)}
              className="px-4 py-2.5 text-xs font-bold rounded-xl text-slate-500 min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-xs font-bold rounded-xl bg-medical-600 text-white min-h-[44px] disabled:opacity-60"
            >
              {saving ? 'Processing...' : 'Confirm Password Reset'}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Add Staff BottomSheet */}
      <BottomSheet
        isOpen={isAddStaffOpen}
        onClose={() => setIsAddStaffOpen(false)}
        title="Provision New Staff Account"
        subtitle={
          isSuperAdmin
            ? 'Super Admin user provisioning'
            : `Department locked to ${currentUser?.departmentId}`
        }
      >
        <form onSubmit={handleAddSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Full Name (with Title) *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Dr. Harish Chandra"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Designation *
              </label>
              <select
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
              >
                <option value="PG">PG Resident</option>
                <option value="Staff Nurse">Staff Nurse</option>
                <option value="Consultant">Consultant</option>
                {isSuperAdmin && <option value="HOD">HOD</option>}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Assigned Shift *
              </label>
              <select
                value={shift}
                onChange={(e) => setShift(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
              >
                <option value="Morning">Morning (08:00 - 14:00)</option>
                <option value="Evening">Evening (14:00 - 20:00)</option>
                <option value="Night">Night (20:00 - 08:00)</option>
              </select>
            </div>
          </div>

          {isSuperAdmin && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">System Role *</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
                >
                  <option value="staff">Staff</option>
                  <option value="hod">HOD</option>
                  <option value="superAdmin">Super Admin</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Department *</label>
                <select
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Email *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@indexhospital.org"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Password *
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 6 characters"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Qualification
              </label>
              <input
                type="text"
                value={qualification}
                onChange={(e) => setQualification(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Mobile Number
              </label>
              <input
                type="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="+91 98123 45678"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsAddStaffOpen(false)}
              className="px-4 py-2.5 text-xs font-bold rounded-xl text-slate-500 min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-xs font-bold rounded-xl bg-medical-600 text-white min-h-[44px] disabled:opacity-60"
            >
              {saving ? 'Provisioning...' : 'Register Staff'}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
};
