import React, { useState, useMemo } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useHospital } from '../context/HospitalContext';
import { useStaff } from '../hooks/useStaff';
import { useDepartments } from '../hooks/useDepartments';
import {
  createUserAccount,
  bulkImportUsers,
  setUserActiveStatus,
  resetStaffPassword,
  updateUserPermissions,
  getUserSessions,
  revokeUserSession
} from '../services/userService';
import {
  ROLE_CREATION_MATRIX,
  ROLE_LABELS,
  DESIGNATION_PERMISSION_TEMPLATES,
  PERMISSION_GROUPS
} from '../data/hmsCatalogue';
import {
  UserCheck,
  Plus,
  KeyRound,
  Power,
  Phone,
  Search,
  Upload,
  Shield,
  Monitor,
  Check
} from 'lucide-react';
import { BottomSheet } from '../components/common/BottomSheet';
import { ConfirmationDialog } from '../components/common/ConfirmationDialog';

export const StaffManagementPage = () => {
  const { currentUser, roles } = useAuth();
  const { showToast } = useHospital();

  const isSuperAdmin = currentUser?.role === roles.SUPER_ADMIN;
  const isHod = currentUser?.role === roles.HOD;
  const { staff, loading } = useStaff(currentUser?.departmentId, isSuperAdmin);
  const { departments } = useDepartments();

  const [searchTerm, setSearchTerm] = useState('');
  const [deptFilter, setDeptFilter] = useState(isSuperAdmin ? 'ALL' : currentUser?.departmentId || 'dept-er');
  const [roleFilter, setRoleFilter] = useState('ALL');

  const [isAddStaffOpen, setIsAddStaffOpen] = useState(false);
  const [isCsvOpen, setIsCsvOpen] = useState(false);
  const [csvText, setCsvText] = useState(
    'name,email,password,mobile,role,designation,qualification,nmcRegNo,employeeId,departmentId,shift\nDr. Aarav Verma,aarav@indexhospital.in,Temp@1234,9826011122,pg,PG,MBBS,MP-2024-1122,IDX-ER-201,dept-er,Night'
  );
  const [csvReport, setCsvReport] = useState(null);

  const [toggleConfirmMember, setToggleConfirmMember] = useState(null);
  const [resetMember, setResetMember] = useState(null);
  const [tempResetPassword, setTempResetPassword] = useState('');
  const [forceChangeOnReset, setForceChangeOnReset] = useState(true);

  const [permMember, setPermMember] = useState(null);
  const [selectedPerms, setSelectedPerms] = useState([]);
  const [selectedDesignationEdit, setSelectedDesignationEdit] = useState('');

  const [sessionMember, setSessionMember] = useState(null);
  const [sessionsList, setSessionsList] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Add Staff Form
  const allowedCreatableRoles = ROLE_CREATION_MATRIX[currentUser?.role] || [];
  const defaultNewRole = allowedCreatableRoles.includes('staff')
    ? 'staff'
    : allowedCreatableRoles[0] || 'staff';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mobile, setMobile] = useState('');
  const [role, setRole] = useState(defaultNewRole);
  const [designation, setDesignation] = useState('Nurse');
  const [qualification, setQualification] = useState('');
  const [nmcRegNo, setNmcRegNo] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [reportingTo, setReportingTo] = useState(currentUser?.uid || '');
  const [departmentId, setDepartmentId] = useState(isSuperAdmin ? 'dept-er' : currentUser?.departmentId || 'dept-er');
  const [shift, setShift] = useState('Morning');
  const [mustChangePassword, setMustChangePassword] = useState(true);

  const filteredStaff = useMemo(() => {
    const q = searchTerm.toLowerCase();
    return staff.filter((s) => {
      if (isSuperAdmin && deptFilter !== 'ALL' && s.departmentId !== deptFilter) return false;
      if (roleFilter !== 'ALL' && s.role !== roleFilter) return false;
      return (
        !q ||
        (s.name || '').toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q) ||
        (s.employeeId || '').toLowerCase().includes(q) ||
        (s.designation || s.role || '').toLowerCase().includes(q)
      );
    });
  }, [staff, searchTerm, deptFilter, roleFilter, isSuperAdmin]);

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !password) return;
    try {
      setSaving(true);
      const effectiveDept = isSuperAdmin ? (role === 'superAdmin' ? 'ALL' : departmentId) : currentUser.departmentId;
      await createUserAccount({
        name: name.trim(),
        email: email.trim(),
        password,
        mobile: mobile.trim(),
        role,
        designation,
        qualification: qualification.trim(),
        nmcRegNo: nmcRegNo.trim(),
        employeeId: employeeId.trim(),
        reportingTo: reportingTo || currentUser.uid,
        departmentId: effectiveDept,
        shift,
        permissions: DESIGNATION_PERMISSION_TEMPLATES[designation] || [],
        mustChangePassword
      });
      showToast(`Created ${ROLE_LABELS[role] || role} login for ${name}`, 'success');
      setName('');
      setEmail('');
      setPassword('');
      setMobile('');
      setQualification('');
      setNmcRegNo('');
      setEmployeeId('');
      setIsAddStaffOpen(false);
    } catch (err) {
      showToast(err?.message || 'Failed to create staff account', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCsvImport = async (e) => {
    e.preventDefault();
    try {
      const lines = csvText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        showToast('Provide a header row plus at least one staff row.', 'error');
        return;
      }
      const headers = lines[0].split(',').map((h) => h.trim());
      const rows = lines.slice(1).map((line) => {
        const cols = line.split(',').map((c) => c.trim());
        const obj = {};
        headers.forEach((h, i) => {
          obj[h] = cols[i] ?? '';
        });
        return {
          name: obj.name || '',
          email: obj.email || '',
          password: obj.password || 'Temp@1234',
          mobile: obj.mobile || '',
          role: obj.role || 'staff',
          designation: obj.designation || 'Nurse',
          qualification: obj.qualification || '',
          nmcRegNo: obj.nmcRegNo || '',
          employeeId: obj.employeeId || '',
          departmentId: isSuperAdmin ? obj.departmentId || 'dept-er' : currentUser.departmentId,
          shift: obj.shift || 'Morning'
        };
      });

      setSaving(true);
      const res = await bulkImportUsers(rows);
      setCsvReport(res);
      showToast(`Imported ${res.succeeded}/${res.total} staff accounts`, res.failed > 0 ? 'info' : 'success');
    } catch (err) {
      showToast(err?.message || 'Bulk CSV import failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleConfirm = async () => {
    if (!toggleConfirmMember) return;
    try {
      setSaving(true);
      await setUserActiveStatus(toggleConfirmMember.uid, !toggleConfirmMember.active);
      showToast(
        `${toggleConfirmMember.name} ${!toggleConfirmMember.active ? 'activated' : 'deactivated & signed out'}`,
        'info'
      );
      setToggleConfirmMember(null);
    } catch (err) {
      showToast(err?.message || 'Unable to change account status', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordReset = async (e) => {
    e.preventDefault();
    if (!resetMember) return;
    try {
      setSaving(true);
      const res = await resetStaffPassword(resetMember.uid, tempResetPassword.trim() || undefined, forceChangeOnReset);
      showToast(res.message || 'Password reset completed', 'success');
      if (res.resetLink && navigator.clipboard) {
        navigator.clipboard.writeText(res.resetLink).catch(() => {});
      }
      setResetMember(null);
      setTempResetPassword('');
    } catch (err) {
      showToast(err?.message || 'Failed to reset password', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openPermissionsEditor = (member) => {
    setPermMember(member);
    setSelectedDesignationEdit(member.designation || 'Nurse');
    setSelectedPerms(
      Array.isArray(member.permissions) && member.permissions.length > 0
        ? member.permissions
        : DESIGNATION_PERMISSION_TEMPLATES[member.designation] || []
    );
  };

  const togglePerm = (key) => {
    setSelectedPerms((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const savePermissions = async () => {
    if (!permMember) return;
    try {
      setSaving(true);
      await updateUserPermissions(permMember.uid, selectedPerms, selectedDesignationEdit);
      showToast(`Saved ${selectedPerms.length} permissions for ${permMember.name}`, 'success');
      setPermMember(null);
    } catch (err) {
      showToast(err?.message || 'Failed to update permissions', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openSessionsModal = async (member) => {
    setSessionMember(member);
    setSessionsLoading(true);
    try {
      const list = await getUserSessions(member.uid);
      setSessionsList(list);
    } catch {
      setSessionsList([]);
    } finally {
      setSessionsLoading(false);
    }
  };

  const handleRevokeAllSessions = async () => {
    if (!sessionMember) return;
    try {
      setSaving(true);
      await revokeUserSession(sessionMember.uid, undefined, true);
      showToast(`All sessions revoked for ${sessionMember.name}`, 'success');
      setSessionMember(null);
    } catch (err) {
      showToast(err?.message || 'Failed to revoke sessions', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <UserCheck className="w-6 h-6 text-medical-600 dark:text-medical-400" />
            User Directory &amp; Role Control
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Chain of control enforced on server: Super Admin → HOD → Consultant → PG / Staff
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {(isSuperAdmin || isHod) && (
            <button
              type="button"
              onClick={() => {
                setCsvReport(null);
                setIsCsvOpen(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-bold text-xs min-h-[44px]"
            >
              <Upload className="w-4 h-4" />
              <span>CSV Import</span>
            </button>
          )}
          {allowedCreatableRoles.length > 0 && (
            <button
              type="button"
              onClick={() => setIsAddStaffOpen(true)}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-medical-600 hover:bg-medical-700 text-white font-bold text-xs shadow-md min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              <span>Add User</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
        <div className="relative sm:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search name, email, employee ID, designation..."
            className="w-full pl-10 pr-4 py-2.5 text-xs rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-h-[44px]"
          />
        </div>
        {isSuperAdmin && (
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3 py-2.5 text-xs font-semibold rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-h-[44px]"
          >
            <option value="ALL">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
        )}
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="px-3 py-2.5 text-xs font-semibold rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-h-[44px]"
        >
          <option value="ALL">All Roles</option>
          <option value="superAdmin">Super Admin</option>
          <option value="hod">HOD</option>
          <option value="consultant">Consultant</option>
          <option value="pg">PG Resident</option>
          <option value="staff">Staff</option>
        </select>
      </div>

      {/* Staff List */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 animate-pulse">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-44 rounded-3xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredStaff.map((member) => {
            const deptName = departments.find((d) => d.id === member.departmentId)?.code || member.departmentId;
            const lastLogin = member.lastLoginAt?.toDate
              ? member.lastLoginAt.toDate().toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })
              : 'Never';
            return (
              <div
                key={member.uid}
                className={`p-4 rounded-3xl border shadow-xs flex flex-col justify-between gap-3 ${
                  member.active
                    ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                    : 'bg-slate-100 dark:bg-slate-950 border-slate-300 dark:border-slate-800 opacity-75'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-sm text-slate-900 dark:text-white leading-tight">{member.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[190px]">{member.email}</p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        member.active
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'
                      }`}
                    >
                      {member.active ? 'Active' : 'Disabled'}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5 mt-2.5">
                    <span className="px-2 py-0.5 rounded-md bg-medical-50 dark:bg-medical-950/60 text-medical-700 dark:text-medical-300 text-[10px] font-bold uppercase">
                      {ROLE_LABELS[member.role] || member.role}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 text-[10px] font-bold">
                      {member.designation || 'Staff'}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-mono font-semibold">
                      {deptName}
                    </span>
                  </div>

                  <div className="mt-3 text-[11px] text-slate-600 dark:text-slate-400 space-y-1">
                    {member.employeeId && <p>Emp ID: <span className="font-mono font-semibold">{member.employeeId}</span></p>}
                    {member.nmcRegNo && <p>NMC/State Reg: <span className="font-mono">{member.nmcRegNo}</span></p>}
                    {member.qualification && <p>Qual: {member.qualification}</p>}
                    <p className="flex items-center gap-1">
                      <Phone className="w-3 h-3" /> {member.mobile || '—'} • Shift: {member.shift || 'Morning'}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      Last login: {lastLogin} • {(member.permissions || []).length} perms
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {(isSuperAdmin || isHod) && (
                    <button
                      type="button"
                      onClick={() => openPermissionsEditor(member)}
                      className="flex items-center justify-center gap-1 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 min-h-[36px]"
                    >
                      <Shield className="w-3 h-3" /> Permissions
                    </button>
                  )}
                  {(isSuperAdmin || isHod) && (
                    <button
                      type="button"
                      onClick={() => openSessionsModal(member)}
                      className="flex items-center justify-center gap-1 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 min-h-[36px]"
                    >
                      <Monitor className="w-3 h-3" /> Sessions
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setResetMember(member)}
                    className="flex items-center justify-center gap-1 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-[11px] font-bold min-h-[36px]"
                  >
                    <KeyRound className="w-3 h-3" /> Reset Pwd
                  </button>
                  <button
                    type="button"
                    onClick={() => setToggleConfirmMember(member)}
                    className={`flex items-center justify-center gap-1 py-2 rounded-xl text-[11px] font-bold min-h-[36px] ${
                      member.active
                        ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                        : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    <Power className="w-3 h-3" /> {member.active ? 'Disable' : 'Activate'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add User Modal */}
      <BottomSheet isOpen={isAddStaffOpen} onClose={() => setIsAddStaffOpen(false)} title="Create Hospital Staff Account">
        <form onSubmit={handleAddSubmit} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold block mb-1">Full Name *</label>
              <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            </div>
            <div>
              <label className="font-bold block mb-1">Email *</label>
              <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            </div>
            <div>
              <label className="font-bold block mb-1">Initial Password * (min 6 chars)</label>
              <input required type="text" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            </div>
            <div>
              <label className="font-bold block mb-1">Mobile</label>
              <input value={mobile} onChange={(e) => setMobile(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            </div>
            <div>
              <label className="font-bold block mb-1">Role (Chain-restricted) *</label>
              <select value={role} onChange={(e) => setRole(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[42px]">
                {allowedCreatableRoles.map((r) => (
                  <option key={r} value={r}>{ROLE_LABELS[r] || r}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-bold block mb-1">Designation (Permission Template)</label>
              <select value={designation} onChange={(e) => setDesignation(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[42px]">
                {Object.keys(DESIGNATION_PERMISSION_TEMPLATES).map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-bold block mb-1">Department</label>
              <select
                value={isSuperAdmin ? departmentId : currentUser?.departmentId}
                disabled={!isSuperAdmin || role === 'superAdmin'}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[42px] disabled:opacity-60"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.code} — {d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-bold block mb-1">Shift</label>
              <select value={shift} onChange={(e) => setShift(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[42px]">
                <option>Morning</option>
                <option>Evening</option>
                <option>Night</option>
                <option>All</option>
              </select>
            </div>
            <div>
              <label className="font-bold block mb-1">Employee ID</label>
              <input value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} placeholder="IDX-ER-102" className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            </div>
            <div>
              <label className="font-bold block mb-1">NMC / State Reg No</label>
              <input value={nmcRegNo} onChange={(e) => setNmcRegNo(e.target.value)} placeholder="MP-2023-XXXX" className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            </div>
            <div>
              <label className="font-bold block mb-1">Qualification</label>
              <input value={qualification} onChange={(e) => setQualification(e.target.value)} placeholder="MBBS, MD" className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            </div>
            <div>
              <label className="font-bold block mb-1">Reporting To</label>
              <select value={reportingTo} onChange={(e) => setReportingTo(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[42px]">
                <option value={currentUser?.uid || ''}>{currentUser?.name} (Self)</option>
                {staff.filter((s) => s.active).map((s) => (
                  <option key={s.uid} value={s.uid}>{s.name} ({ROLE_LABELS[s.role] || s.role})</option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 pt-1 cursor-pointer">
            <input type="checkbox" checked={mustChangePassword} onChange={(e) => setMustChangePassword(e.target.checked)} />
            <span>Force password change on first login</span>
          </label>

          <button type="submit" disabled={saving} className="w-full py-3 rounded-2xl bg-medical-600 text-white font-bold min-h-[44px]">
            {saving ? 'Creating...' : 'Create Account'}
          </button>
        </form>
      </BottomSheet>

      {/* Bulk CSV Import Modal */}
      <BottomSheet isOpen={isCsvOpen} onClose={() => setIsCsvOpen(false)} title="Bulk CSV Staff Import (up to 50 rows)">
        <form onSubmit={handleCsvImport} className="space-y-3 text-xs">
          <p className="text-slate-500">
            Columns: <code className="text-medical-600">name,email,password,mobile,role,designation,qualification,nmcRegNo,employeeId,departmentId,shift</code>
          </p>
          <textarea
            rows={8}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full p-3 font-mono text-[11px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />
          {csvReport && (
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 space-y-1 max-h-40 overflow-y-auto">
              <p className="font-bold">Succeeded: {csvReport.succeeded} / {csvReport.total} • Failed: {csvReport.failed}</p>
              {csvReport.results?.map((r, i) => (
                <p key={i} className={r.ok ? 'text-emerald-600' : 'text-red-600'}>
                  {r.email}: {r.ok ? `OK (${r.uid})` : r.error}
                </p>
              ))}
            </div>
          )}
          <button type="submit" disabled={saving} className="w-full py-3 rounded-2xl bg-medical-600 text-white font-bold min-h-[44px]">
            {saving ? 'Importing...' : 'Run Bulk CSV Import'}
          </button>
        </form>
      </BottomSheet>

      {/* Permission Editor Modal */}
      <BottomSheet
        isOpen={Boolean(permMember)}
        onClose={() => setPermMember(null)}
        title={permMember ? `Permissions — ${permMember.name}` : 'Permissions'}
      >
        {permMember && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold">Apply Template:</span>
              <select
                value={selectedDesignationEdit}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedDesignationEdit(val);
                  if (DESIGNATION_PERMISSION_TEMPLATES[val]) {
                    setSelectedPerms([...DESIGNATION_PERMISSION_TEMPLATES[val]]);
                  }
                }}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[38px]"
              >
                {Object.keys(DESIGNATION_PERMISSION_TEMPLATES).map((tpl) => (
                  <option key={tpl} value={tpl}>{tpl}</option>
                ))}
              </select>
              <span className="text-slate-500">({selectedPerms.length} selected)</span>
            </div>

            <div className="space-y-3 max-h-[50vh] overflow-y-auto pr-1">
              {PERMISSION_GROUPS.map((grp) => (
                <div key={grp.group} className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 space-y-2">
                  <p className="font-bold text-slate-700 dark:text-slate-300">{grp.group}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {grp.permissions.map((perm) => {
                      const active = selectedPerms.includes(perm.key);
                      return (
                        <button
                          key={perm.key}
                          type="button"
                          onClick={() => togglePerm(perm.key)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                            active
                              ? 'bg-medical-600 text-white border-medical-600'
                              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {active && <Check className="w-3 h-3" />}
                          {perm.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <button onClick={savePermissions} disabled={saving} className="w-full py-3 rounded-2xl bg-medical-600 text-white font-bold min-h-[44px]">
              {saving ? 'Saving...' : 'Save Permissions & Refresh Claims'}
            </button>
          </div>
        )}
      </BottomSheet>

      {/* Active Sessions Modal */}
      <BottomSheet
        isOpen={Boolean(sessionMember)}
        onClose={() => setSessionMember(null)}
        title={sessionMember ? `Sessions — ${sessionMember.name}` : 'Active Sessions'}
      >
        {sessionMember && (
          <div className="space-y-3 text-xs">
            {sessionsLoading ? (
              <p className="text-slate-400">Loading sessions...</p>
            ) : sessionsList.length === 0 ? (
              <p className="text-slate-500">No recorded sessions yet for this user.</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {sessionsList.map((s) => (
                  <div key={s.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{s.deviceLabel || 'Web Browser'}</p>
                      <p className="text-[10px] text-slate-400 font-mono">IP: {s.ip || 'unknown'}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${s.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                      {s.active ? 'Active' : 'Revoked'}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <button onClick={handleRevokeAllSessions} disabled={saving} className="w-full py-3 rounded-2xl bg-red-600 text-white font-bold min-h-[44px]">
              {saving ? 'Revoking...' : 'Revoke All Sessions & Force Logout'}
            </button>
          </div>
        )}
      </BottomSheet>

      {/* Reset Password Sheet */}
      <BottomSheet
        isOpen={Boolean(resetMember)}
        onClose={() => setResetMember(null)}
        title={resetMember ? `Reset Password — ${resetMember.name}` : 'Reset Password'}
      >
        <form onSubmit={handlePasswordReset} className="space-y-3 text-xs">
          <p className="text-slate-500">Leave blank to generate a password reset link (copied to clipboard), or enter a temporary password.</p>
          <input
            type="text"
            placeholder="Optional temporary password (min 6 chars)"
            value={tempResetPassword}
            onChange={(e) => setTempResetPassword(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]"
          />
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={forceChangeOnReset} onChange={(e) => setForceChangeOnReset(e.target.checked)} />
            <span>Force password change at next login</span>
          </label>
          <button type="submit" disabled={saving} className="w-full py-3 rounded-2xl bg-amber-600 text-white font-bold min-h-[44px]">
            {saving ? 'Resetting...' : 'Reset Password'}
          </button>
        </form>
      </BottomSheet>

      <ConfirmationDialog
        isOpen={Boolean(toggleConfirmMember)}
        onClose={() => setToggleConfirmMember(null)}
        onConfirm={handleToggleConfirm}
        title={toggleConfirmMember?.active ? 'Deactivate Account & Revoke Tokens?' : 'Reactivate Account?'}
        message={
          toggleConfirmMember?.active
            ? `${toggleConfirmMember?.name} will be immediately logged out via revokeRefreshTokens and blocked from all data.`
            : `Restore login access for ${toggleConfirmMember?.name}?`
        }
        confirmText={toggleConfirmMember?.active ? 'Disable User' : 'Activate User'}
        variant={toggleConfirmMember?.active ? 'danger' : 'primary'}
      />
    </div>
  );
};
