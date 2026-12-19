import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHospital } from '../context/HospitalContext';
import { useDepartments } from '../hooks/useDepartments';
import { useStaff } from '../hooks/useStaff';
import { useAuditLogs } from '../hooks/useAuditLogs';
import { subscribeHospitalCensus, subscribeWardStats } from '../services/adtService';
import { createDepartment, assignDepartmentHod } from '../services/departmentService';
import { createUserAccount } from '../services/userService';
import { DESIGNATION_PERMISSION_TEMPLATES, ROLE_LABELS } from '../data/hmsCatalogue';
import {
  Building2,
  Plus,
  ShieldAlert,
  FileText,
  UserCog,
  UserPlus,
  BedDouble,
  Users,
  Activity,
  ArrowRight,
  AlertTriangle
} from 'lucide-react';
import { BottomSheet } from '../components/common/BottomSheet';

export const SuperAdminDashboard = () => {
  const navigate = useNavigate();
  const { showToast } = useHospital();
  const { departments, loading: deptsLoading } = useDepartments();
  const { staff } = useStaff(null, true);
  const { auditLogs } = useAuditLogs(null, true);

  const [census, setCensus] = useState({ total: 0, occupied: 0, available: 0, cleaning: 0 });
  const [wards, setWards] = useState([]);
  const [isAddDeptOpen, setIsAddDeptOpen] = useState(false);
  const [isAddUserOpen, setIsAddUserOpen] = useState(false);
  const [assignModalDept, setAssignModalDept] = useState(null);
  const [selectedHodUid, setSelectedHodUid] = useState('');
  const [saving, setSaving] = useState(false);

  // Add User Form
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [userRole, setUserRole] = useState('hod');
  const [userDesignation, setUserDesignation] = useState('HOD');
  const [userDeptId, setUserDeptId] = useState('dept-er');

  // Add Dept Form
  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [deptType, setDeptType] = useState('clinical');
  const [totalBeds, setTotalBeds] = useState(30);
  const [floor, setFloor] = useState('1st Floor');

  useEffect(() => {
    const u1 = subscribeHospitalCensus(setCensus);
    const u2 = subscribeWardStats(null, true, setWards);
    return () => {
      u1();
      u2();
    };
  }, []);

  const erDept = departments.find((d) => d.id === 'dept-er');
  const totalActiveStaff = staff.filter((s) => s.active).length;
  const totalPlannedBeds = census.total || departments.reduce((sum, d) => sum + Number(d.bedCount || d.totalBeds || 0), 0);
  const totalOccupied = census.occupied || departments.reduce((sum, d) => sum + Number(d.activePatients || 0), 0);
  const criticalAlertsCount = departments.reduce((sum, d) => sum + Number(d.criticalAlerts || 0), 0);
  const occPct = totalPlannedBeds > 0 ? Math.min(100, Math.round((totalOccupied / totalPlannedBeds) * 100)) : 0;

  const handleCreateDept = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await createDepartment({
        name: deptName.trim(),
        code: deptCode.trim().toUpperCase(),
        type: deptType,
        bedCount: Number(totalBeds),
        floor: floor.trim()
      });
      showToast(`Department ${deptName} created`, 'success');
      setDeptName('');
      setDeptCode('');
      setIsAddDeptOpen(false);
    } catch (err) {
      showToast(err?.message || 'Failed to create department', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await createUserAccount({
        name: userName.trim(),
        email: userEmail.trim(),
        password: userPassword,
        mobile: '',
        role: userRole,
        designation: userDesignation,
        departmentId: userRole === 'superAdmin' ? 'ALL' : userDeptId,
        shift: 'Morning',
        permissions: DESIGNATION_PERMISSION_TEMPLATES[userDesignation] || [],
        mustChangePassword: true
      });
      showToast(`Created ${ROLE_LABELS[userRole] || userRole} login for ${userName}`, 'success');
      setUserName('');
      setUserEmail('');
      setUserPassword('');
      setIsAddUserOpen(false);
    } catch (err) {
      showToast(err?.message || 'Failed to create user', 'error');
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
      showToast(`Assigned HOD to ${assignModalDept.name}`, 'success');
      setAssignModalDept(null);
      setSelectedHodUid('');
    } catch (err) {
      showToast(err?.message || 'Failed to assign HOD', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-14">
      {/* Control Centre Hero */}
      <div className="bg-gradient-to-br from-slate-900 via-purple-950 to-slate-900 text-white rounded-3xl p-5 sm:p-6 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/20 text-purple-200 border border-purple-400/30 mb-2">
              <ShieldAlert className="w-3.5 h-3.5" /> IndexHMS Super Admin Control Centre
            </span>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight">Index Superspeciality Hospital, Indore</h1>
            <p className="text-xs text-purple-200/90 mt-1">1,500-bed multi-speciality command view • Live aggregate counters</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setIsAddUserOpen(true)} className="px-4 py-2.5 rounded-2xl bg-purple-500 hover:bg-purple-400 text-white text-xs font-bold flex items-center gap-1.5 min-h-[42px]">
              <UserPlus className="w-4 h-4" /> Add HOD / Staff
            </button>
            <button onClick={() => setIsAddDeptOpen(true)} className="px-4 py-2.5 rounded-2xl bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold flex items-center gap-1.5 min-h-[42px]">
              <Plus className="w-4 h-4" /> Create Department
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-5 pt-4 border-t border-white/10 text-center">
          <div><span className="text-[11px] text-purple-200 block">Hospital Occupancy</span><span className="text-xl font-black">{occPct}%</span></div>
          <div><span className="text-[11px] text-purple-200 block">Occupied / Beds</span><span className="text-xl font-black font-mono">{totalOccupied}/{totalPlannedBeds}</span></div>
          <div><span className="text-[11px] text-purple-200 block">ER Active Load</span><span className="text-xl font-black">{erDept?.activePatients ?? 0}</span></div>
          <div><span className="text-[11px] text-purple-200 block">Staff On Duty</span><span className="text-xl font-black">{totalActiveStaff}</span></div>
          <div><span className="text-[11px] text-purple-200 block">Critical Alerts</span><span className="text-xl font-black text-rose-400">{criticalAlertsCount}</span></div>
        </div>
      </div>

      {/* Control Centre Shortcuts */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
        {[
          { label: 'Departments & Modules', path: '/departments', icon: Building2, sub: `${departments.length} departments` },
          { label: 'User Directory', path: '/staff', icon: Users, sub: `${totalActiveStaff} active users` },
          { label: '1,500-Bed Census', path: '/census', icon: BedDouble, sub: `${wards.length} ward counters` },
          { label: 'Patient Master (UHID)', path: '/patient-master', icon: Activity, sub: 'Search & merge' },
          { label: 'Audit Explorer', path: '/audit', icon: FileText, sub: `${auditLogs.length} recent logs` }
        ].map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.path}
              onClick={() => navigate(card.path)}
              className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-purple-400 text-left space-y-1 transition-all"
            >
              <div className="flex items-center justify-between">
                <Icon className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
              </div>
              <p className="font-bold text-slate-900 dark:text-white pt-1">{card.label}</p>
              <p className="text-[11px] text-slate-500">{card.sub}</p>
            </button>
          );
        })}
      </div>

      {/* Ward Occupancy Summary (aggregate wardStats only) */}
      {wards.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm flex items-center gap-2"><BedDouble className="w-4 h-4 text-medical-600" /> Occupancy by Ward (Top 8)</h2>
            <button onClick={() => navigate('/census')} className="text-xs font-bold text-medical-600 hover:underline">Full Census →</button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            {wards.slice(0, 8).map((w) => {
              const pct = w.total > 0 ? Math.min(100, Math.round(((w.occupied || 0) / w.total) * 100)) : 0;
              return (
                <div key={w.id} className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 space-y-1.5">
                  <div className="flex justify-between gap-2 font-bold">
                    <span className="truncate">{w.wardName}</span>
                    <span className="font-mono">{pct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div className={`h-full ${pct >= 85 ? 'bg-red-500' : 'bg-medical-600'}`} style={{ width: `${pct}%` }} />
                  </div>
                  <p className="text-[10px] text-slate-500 font-mono">Occ: {w.occupied || 0} / {w.total || 0}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Departments Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Building2 className="w-4 h-4 text-purple-600" /> Departments ({departments.length})
          </h2>
          <button onClick={() => navigate('/departments')} className="text-xs font-bold text-purple-600 hover:underline">
            Manage Modules →
          </button>
        </div>
        {deptsLoading ? (
          <div className="h-32 rounded-3xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {departments.slice(0, 9).map((dept) => (
              <div key={dept.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 font-mono font-bold text-[10px]">
                    {dept.code}
                  </span>
                  <button
                    onClick={() => {
                      setAssignModalDept(dept);
                      setSelectedHodUid(dept.hodUid || '');
                    }}
                    className="text-[10px] font-bold text-medical-600 flex items-center gap-1 hover:underline"
                  >
                    <UserCog className="w-3 h-3" /> Assign HOD
                  </button>
                </div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">{dept.name}</h3>
                <p className="text-[11px] text-slate-500">HOD: {dept.hodName || 'Unassigned'} • Beds: {dept.bedCount ?? dept.totalBeds ?? 0}</p>
                {dept.criticalAlerts > 0 && (
                  <p className="text-[10px] font-bold text-red-600 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> {dept.criticalAlerts} Critical P1</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add User Modal */}
      <BottomSheet isOpen={isAddUserOpen} onClose={() => setIsAddUserOpen(false)} title="Create HOD / Consultant / PG / Staff Login">
        <form onSubmit={handleCreateUser} className="space-y-3 text-xs">
          <input required placeholder="Full Name *" value={userName} onChange={(e) => setUserName(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
          <input required type="email" placeholder="Email *" value={userEmail} onChange={(e) => setUserEmail(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
          <input required minLength={6} placeholder="Temporary Password (min 6 chars) *" value={userPassword} onChange={(e) => setUserPassword(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
          <div className="grid grid-cols-2 gap-2">
            <select value={userRole} onChange={(e) => setUserRole(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[42px]">
              <option value="hod">HOD</option>
              <option value="consultant">Consultant</option>
              <option value="pg">PG Resident</option>
              <option value="staff">Staff</option>
            </select>
            <select value={userDesignation} onChange={(e) => setUserDesignation(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[42px]">
              {Object.keys(DESIGNATION_PERMISSION_TEMPLATES).map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <select value={userDeptId} onChange={(e) => setUserDeptId(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[42px]">
            {departments.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
          </select>
          <button type="submit" disabled={saving} className="w-full py-3 rounded-2xl bg-purple-600 text-white font-bold min-h-[44px]">
            {saving ? 'Creating...' : 'Create Login'}
          </button>
        </form>
      </BottomSheet>

      {/* Add Dept Modal */}
      <BottomSheet isOpen={isAddDeptOpen} onClose={() => setIsAddDeptOpen(false)} title="Create Department">
        <form onSubmit={handleCreateDept} className="space-y-3 text-xs">
          <input required placeholder="Department Name *" value={deptName} onChange={(e) => setDeptName(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
          <div className="grid grid-cols-2 gap-2">
            <input required placeholder="Code *" value={deptCode} onChange={(e) => setDeptCode(e.target.value.toUpperCase())} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            <select value={deptType} onChange={(e) => setDeptType(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[42px]">
              <option value="clinical">clinical</option>
              <option value="diagnostic">diagnostic</option>
              <option value="support">support</option>
              <option value="business">business</option>
              <option value="admin">admin</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input type="number" min={0} max={1500} placeholder="Beds" value={totalBeds} onChange={(e) => setTotalBeds(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            <input placeholder="Floor" value={floor} onChange={(e) => setFloor(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
          </div>
          <button type="submit" disabled={saving} className="w-full py-3 rounded-2xl bg-purple-600 text-white font-bold min-h-[44px]">
            {saving ? 'Creating...' : 'Create Department'}
          </button>
        </form>
      </BottomSheet>

      {/* Assign HOD Modal */}
      <BottomSheet isOpen={Boolean(assignModalDept)} onClose={() => setAssignModalDept(null)} title={assignModalDept ? `Assign HOD — ${assignModalDept.name}` : 'Assign HOD'}>
        <form onSubmit={handleAssignHod} className="space-y-3 text-xs">
          <select required value={selectedHodUid} onChange={(e) => setSelectedHodUid(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[44px]">
            <option value="">Select active user...</option>
            {staff.filter((s) => s.active).map((s) => <option key={s.uid} value={s.uid}>{s.name} ({s.email})</option>)}
          </select>
          <button type="submit" disabled={saving} className="w-full py-3 rounded-2xl bg-purple-600 text-white font-bold min-h-[44px]">
            Assign HOD
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};
