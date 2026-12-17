import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useHospital } from '../context/HospitalContext';
import { useDepartments } from '../hooks/useDepartments';
import { useStaff } from '../hooks/useStaff';
import { useAuditLogs } from '../hooks/useAuditLogs';
import { createDepartment, assignDepartmentHod } from '../services/departmentService';
import { createUserAccount } from '../services/userService';
import { Building2, Plus, ShieldAlert, FileText, Search, UserCog, UserPlus } from 'lucide-react';
import { BottomSheet } from '../components/common/BottomSheet';

export const SuperAdminDashboard = () => {
  const { showToast } = useHospital();
  const { departments, loading: deptsLoading } = useDepartments();
  const { staff } = useStaff(null, true);
  const { auditLogs } = useAuditLogs(null, true);

  const [isAddDeptOpen, setIsAddDeptOpen] = useState(false);
  const [isAddUserOpen, setIsAddUserOpen] = useState(false);
  const [assignModalDept, setAssignModalDept] = useState(null);
  const [selectedHodUid, setSelectedHodUid] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [saving, setSaving] = useState(false);

  // Add HOD / Staff account form state
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [userRole, setUserRole] = useState('hod');
  const [userDeptId, setUserDeptId] = useState('dept-er');

  // Add dept form state
  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [hodUid, setHodUid] = useState('');
  const [hodName, setHodName] = useState('');
  const [hodEmail, setHodEmail] = useState('');
  const [totalBeds, setTotalBeds] = useState(30);
  const [floor, setFloor] = useState('Ground Floor');

  const filteredDepts = departments.filter(
    (d) =>
      d.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      d.code?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (d.hodName || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleCreateDept = async (e) => {
    e.preventDefault();
    if (!deptName.trim() || !deptCode.trim()) return;
    try {
      setSaving(true);
      await createDepartment({
        name: deptName.trim(),
        code: deptCode.trim().toUpperCase(),
        hodUid: hodUid || undefined,
        hodName: hodName.trim(),
        hodEmail: hodEmail.trim(),
        totalBeds: Number(totalBeds),
        floor: floor.trim()
      });
      showToast(`Department ${deptName} created`, 'success');
      setDeptName('');
      setDeptCode('');
      setHodUid('');
      setHodName('');
      setHodEmail('');
      setIsAddDeptOpen(false);
    } catch (err) {
      showToast(err?.message || 'Failed to create department', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAssignHod = async (e) => {
    e.preventDefault();
    if (!assignModalDept || !selectedHodUid) return;
    try {
      setSaving(true);
      await assignDepartmentHod({ departmentId: assignModalDept.id, hodUid: selectedHodUid });
      showToast(`HOD assigned to ${assignModalDept.name}`, 'success');
      setAssignModalDept(null);
      setSelectedHodUid('');
    } catch (err) {
      showToast(err?.message || 'Failed to assign HOD', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!userName.trim() || !userEmail.trim() || !userPassword) return;
    try {
      setSaving(true);
      await createUserAccount({
        name: userName.trim(),
        email: userEmail.trim(),
        password: userPassword,
        mobile: '',
        role: userRole,
        designation: userRole === 'hod' ? 'HOD' : 'PG',
        departmentId: userDeptId,
        shift: 'Morning'
      });
      showToast(
        `${userRole === 'hod' ? 'HOD' : 'Staff'} login created for ${userName}`,
        'success',
        `Login at ${userRole === 'hod' ? '/hod/login' : '/staff/login'}`
      );
      setUserName('');
      setUserEmail('');
      setUserPassword('');
      setIsAddUserOpen(false);
    } catch (err) {
      showToast(err?.message || 'Failed to create user login', 'error');
    } finally {
      setSaving(false);
    }
  };

  const totalPatients = departments.reduce((acc, curr) => acc + (curr.activePatients || 0), 0);
  const totalBedsCount = departments.reduce((acc, curr) => acc + (curr.totalBeds || 0), 0);
  const totalStaffCount = staff.filter((s) => s.active).length;

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-purple-900 to-indigo-900 text-white rounded-3xl p-5 sm:p-6 shadow-xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-white/20 text-white mb-2">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Super Administrator Portal</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight">Institutional Command Overview</h1>
            <p className="text-xs text-purple-200 mt-1">
              Index Superspeciality Hospital, Indore • {departments.length} Active Specialties
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setIsAddUserOpen(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-emerald-500 text-white font-bold text-xs shadow-md hover:bg-emerald-600 transition-colors min-h-[44px] shrink-0"
            >
              <UserPlus className="w-4 h-4" />
              <span>Add HOD / Staff Login</span>
            </button>

            <button
              onClick={() => setIsAddDeptOpen(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white text-purple-950 font-bold text-xs shadow-md hover:bg-purple-50 transition-colors min-h-[44px] shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Create Department</span>
            </button>
          </div>
        </div>

        {/* Global Key Metrics */}
        <div className="grid grid-cols-3 gap-3 mt-5 pt-4 border-t border-purple-800/80 text-center">
          <div>
            <span className="text-xs text-purple-200 block">Active Patients</span>
            <span className="text-xl sm:text-2xl font-black">{totalPatients}</span>
          </div>
          <div>
            <span className="text-xs text-purple-200 block">Total Hospital Beds</span>
            <span className="text-xl sm:text-2xl font-black">{totalBedsCount}</span>
          </div>
          <div>
            <span className="text-xs text-purple-200 block">Active Staff Accounts</span>
            <span className="text-xl sm:text-2xl font-black">{totalStaffCount}</span>
          </div>
        </div>
      </div>

      {/* Departments Section */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Building2 className="w-5 h-5 text-purple-600 dark:text-purple-400" />
            Department Directory &amp; Occupancy ({departments.length})
          </h2>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search specialty, HOD..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white min-h-[40px]"
            />
          </div>
        </div>

        {deptsLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-44 rounded-2xl bg-slate-200 dark:bg-slate-800" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredDepts.map((dept) => (
              <div
                key={dept.id}
                className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition-shadow"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300">
                        {dept.code}
                      </span>
                      <span className="text-[10px] font-bold text-emerald-600 bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full">
                        {dept.active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white mt-1.5">{dept.name}</h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{dept.floor}</p>
                  </div>

                  <button
                    onClick={() => {
                      setAssignModalDept(dept);
                      setSelectedHodUid(dept.hodUid || '');
                    }}
                    className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-purple-600"
                    title="Assign HOD"
                  >
                    <UserCog className="w-4 h-4" />
                  </button>
                </div>

                <div className="mt-3.5 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                  <div>
                    <span className="text-slate-400 text-[11px] block">Head of Department (HOD):</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {dept.hodName || 'Unassigned'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1 text-center font-semibold">
                    <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <span className="text-[10px] text-slate-400 block">Patients</span>
                      <span className="text-sm font-bold text-medical-600 dark:text-medical-400">
                        {dept.activePatients ?? 0}
                      </span>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <span className="text-[10px] text-slate-400 block">Beds</span>
                      <span className="text-sm font-bold text-slate-700 dark:text-slate-200">
                        {dept.totalBeds ?? 0}
                      </span>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <span className="text-[10px] text-slate-400 block">Staff</span>
                      <span className="text-sm font-bold text-slate-700 dark:text-slate-200">
                        {dept.staffCount ?? 0}
                      </span>
                    </div>
                  </div>

                  <div className="pt-1">
                    <div className="flex justify-between text-[10px] font-semibold text-slate-500 mb-1">
                      <span>Bed Occupancy</span>
                      <span>{dept.occupancyRate ?? 0}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          (dept.occupancyRate ?? 0) > 90
                            ? 'bg-red-500'
                            : (dept.occupancyRate ?? 0) > 75
                            ? 'bg-amber-500'
                            : 'bg-medical-500'
                        }`}
                        style={{ width: `${dept.occupancyRate ?? 0}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Global Audit Log Snippet */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-3 flex items-center gap-2">
          <FileText className="w-4 h-4 text-purple-600 dark:text-purple-400" />
          Recent Institutional Audit Logs
        </h3>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {auditLogs.slice(0, 6).map((log) => (
            <div key={log.id} className="py-2.5 flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-slate-900 dark:text-white">{log.actorName || log.user}</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                    {log.departmentId}
                  </span>
                  <span className="text-[10px] font-mono font-bold text-purple-600 dark:text-purple-400">
                    {log.action}
                  </span>
                </div>
                <p className="text-slate-600 dark:text-slate-400 mt-0.5">{log.details}</p>
              </div>
              <span className="text-[11px] font-mono text-slate-400 shrink-0">
                {String(log.timestamp || '').substring(11)}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Create Department BottomSheet */}
      <BottomSheet
        isOpen={isAddDeptOpen}
        onClose={() => setIsAddDeptOpen(false)}
        title="Create New Clinical Specialty / Department"
        subtitle="Super Admin Institutional Configuration"
      >
        <form onSubmit={handleCreateDept} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Department Name *
              </label>
              <input
                type="text"
                required
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                placeholder="e.g. Neurosurgery"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Dept Code *
              </label>
              <input
                type="text"
                required
                value={deptCode}
                onChange={(e) => setDeptCode(e.target.value)}
                placeholder="e.g. NEURO"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Assign Existing Account as HOD (Optional)
            </label>
            <select
              value={hodUid}
              onChange={(e) => {
                setHodUid(e.target.value);
                const found = staff.find((u) => u.uid === e.target.value);
                if (found) {
                  setHodName(found.name);
                  setHodEmail(found.email);
                }
              }}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
            >
              <option value="">-- Assign Later --</option>
              {staff
                .filter((u) => u.active && u.role !== 'superAdmin')
                .map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.name} ({u.email})
                  </option>
                ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                HOD Display Name
              </label>
              <input
                type="text"
                value={hodName}
                onChange={(e) => setHodName(e.target.value)}
                placeholder="Dr. Full Name"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Total Ward Beds
              </label>
              <input
                type="number"
                value={totalBeds}
                onChange={(e) => setTotalBeds(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Floor / Wing Location
            </label>
            <input
              type="text"
              value={floor}
              onChange={(e) => setFloor(e.target.value)}
              placeholder="e.g. 3rd Floor - Surgical Block"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsAddDeptOpen(false)}
              className="px-4 py-2.5 text-xs font-bold rounded-xl text-slate-500 min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-xs font-bold rounded-xl bg-purple-600 hover:bg-purple-700 text-white min-h-[44px] disabled:opacity-60"
            >
              {saving ? 'Creating...' : 'Register Department'}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Assign HOD Modal */}
      <BottomSheet
        isOpen={!!assignModalDept}
        onClose={() => setAssignModalDept(null)}
        title={`Assign HOD: ${assignModalDept?.name || ''}`}
        subtitle="Updates custom claims and department HOD ownership"
      >
        <form onSubmit={handleAssignHod} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Select Staff Account *
            </label>
            <select
              required
              value={selectedHodUid}
              onChange={(e) => setSelectedHodUid(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
            >
              <option value="">-- Choose Doctor --</option>
              {staff
                .filter((u) => u.active && u.role !== 'superAdmin')
                .map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.name} ({u.departmentId} • {u.email})
                  </option>
                ))}
            </select>
          </div>
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setAssignModalDept(null)}
              className="px-4 py-2.5 text-xs font-bold rounded-xl text-slate-500 min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-xs font-bold rounded-xl bg-purple-600 text-white min-h-[44px] disabled:opacity-60"
            >
              {saving ? 'Assigning...' : 'Confirm HOD Assignment'}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Admin Quick Add HOD / Staff Login Modal */}
      <BottomSheet
        isOpen={isAddUserOpen}
        onClose={() => setIsAddUserOpen(false)}
        title="Add HOD or Staff Panel Login"
        subtitle="Create direct login credentials for /hod/login or /staff/login"
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Portal Access *
              </label>
              <select
                value={userRole}
                onChange={(e) => setUserRole(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
              >
                <option value="hod">HOD Panel (/hod/login)</option>
                <option value="staff">Staff Panel (/staff/login)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Department *
              </label>
              <select
                value={userDeptId}
                onChange={(e) => setUserDeptId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Full Name *</label>
            <input
              type="text"
              required
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              placeholder="e.g. Dr. Deepak Sharma"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Login Email *</label>
              <input
                type="email"
                required
                value={userEmail}
                onChange={(e) => setUserEmail(e.target.value)}
                placeholder="doctor@indexhospital.org"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Password *</label>
              <input
                type="password"
                required
                minLength={6}
                value={userPassword}
                onChange={(e) => setUserPassword(e.target.value)}
                placeholder="Min 6 characters"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsAddUserOpen(false)}
              className="px-4 py-2.5 text-xs font-bold rounded-xl text-slate-500 min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white min-h-[44px] disabled:opacity-60"
            >
              {saving ? 'Creating...' : `Create ${userRole === 'hod' ? 'HOD' : 'Staff'} Account`}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
};
