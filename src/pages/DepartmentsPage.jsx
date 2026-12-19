import React, { useState } from 'react';
import { useHospital } from '../context/HospitalContext';
import { useDepartments } from '../hooks/useDepartments';
import { useStaff } from '../hooks/useStaff';
import { createDepartment, updateDepartment, assignDepartmentHod } from '../services/departmentService';
import { DEPARTMENT_TYPES, HOSPITAL_MODULES } from '../data/hmsCatalogue';
import { Building2, Plus, Search, Power, SlidersHorizontal, UserCog, Users } from 'lucide-react';
import { BottomSheet } from '../components/common/BottomSheet';

export const DepartmentsPage = () => {
  const { showToast } = useHospital();
  const { departments, loading } = useDepartments();
  const { staff } = useStaff(null, true);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editDept, setEditDept] = useState(null);
  const [hodDept, setHodDept] = useState(null);
  const [usersDept, setUsersDept] = useState(null);
  const [saving, setSaving] = useState(false);

  // Create form
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [type, setType] = useState('clinical');
  const [building, setBuilding] = useState('Main Block A');
  const [floor, setFloor] = useState('1st Floor');
  const [costCentre, setCostCentre] = useState('');
  const [bedCount, setBedCount] = useState(30);
  const [enabledModules, setEnabledModules] = useState(['opd', 'ipd', 'adt', 'lab', 'radiology', 'reports']);
  const [selectedHodUid, setSelectedHodUid] = useState('');

  const filtered = departments.filter((d) => {
    if (typeFilter !== 'all' && (d.type || 'clinical') !== typeFilter) return false;
    const q = search.toLowerCase();
    return (
      !q ||
      (d.name || '').toLowerCase().includes(q) ||
      (d.code || '').toLowerCase().includes(q) ||
      (d.building || '').toLowerCase().includes(q) ||
      (d.hodName || '').toLowerCase().includes(q)
    );
  });

  const toggleMod = (list, setList, modId) => {
    setList(list.includes(modId) ? list.filter((m) => m !== modId) : [...list, modId]);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await createDepartment({
        name: name.trim(),
        code: code.trim().toUpperCase(),
        type,
        building: building.trim(),
        floor: floor.trim(),
        costCentre: costCentre.trim(),
        bedCount: Number(bedCount),
        enabledModules
      });
      showToast(`Department ${name} created`, 'success');
      setName('');
      setCode('');
      setCostCentre('');
      setIsCreateOpen(false);
    } catch (err) {
      showToast(err?.message || 'Failed to create department', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editDept) return;
    try {
      setSaving(true);
      await updateDepartment({
        departmentId: editDept.id,
        name: editDept.name,
        type: editDept.type || 'clinical',
        building: editDept.building || '',
        floor: editDept.floor || '',
        costCentre: editDept.costCentre || '',
        bedCount: Number(editDept.bedCount ?? editDept.totalBeds ?? 0),
        enabledModules: editDept.enabledModules || []
      });
      showToast(`Updated ${editDept.name}`, 'success');
      setEditDept(null);
    } catch (err) {
      showToast(err?.message || 'Failed to update department', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (dept) => {
    try {
      await updateDepartment({ departmentId: dept.id, active: !dept.active });
      showToast(`${dept.name} ${dept.active ? 'disabled' : 'enabled'}`, 'info');
    } catch (err) {
      showToast(err?.message || 'Unable to update department status', 'error');
    }
  };

  const handleAssignHod = async (e) => {
    e.preventDefault();
    if (!hodDept || !selectedHodUid) return;
    try {
      setSaving(true);
      await assignDepartmentHod({ departmentId: hodDept.id, hodUid: selectedHodUid });
      showToast(`Assigned HOD to ${hodDept.name}`, 'success');
      setHodDept(null);
      setSelectedHodUid('');
    } catch (err) {
      showToast(err?.message || 'Failed to assign HOD', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Building2 className="w-6 h-6 text-purple-600 dark:text-purple-400" />
            Department Master &amp; Module Switches
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configure clinical, diagnostic, support, business &amp; admin departments for IndexHMS
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsCreateOpen(true)}
          className="flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs min-h-[44px]"
        >
          <Plus className="w-4 h-4" /> Create Department
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search department name, code, building, HOD..."
            className="w-full pl-10 pr-4 py-2.5 text-xs rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-h-[44px]"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2.5 text-xs font-semibold rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-h-[44px]"
        >
          <option value="all">All Types</option>
          {DEPARTMENT_TYPES.map((t) => (
            <option key={t} value={t}>{t.toUpperCase()}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 animate-pulse">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-44 rounded-3xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((dept) => {
            const deptUsersCount = staff.filter((s) => s.departmentId === dept.id && s.active).length;
            return (
              <div
                key={dept.id}
                className={`p-4 rounded-3xl border shadow-xs flex flex-col justify-between gap-3 ${
                  dept.active
                    ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                    : 'bg-slate-100 dark:bg-slate-950 border-slate-300 dark:border-slate-800 opacity-70'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 text-[10px] font-mono font-bold">
                        {dept.code}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] uppercase font-bold">
                        {dept.type || 'clinical'}
                      </span>
                    </div>
                    <button
                      onClick={() => handleToggleActive(dept)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${
                        dept.active ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                      }`}
                    >
                      <Power className="w-2.5 h-2.5" /> {dept.active ? 'Active' : 'Disabled'}
                    </button>
                  </div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white mt-2">{dept.name}</h3>
                  <p className="text-[11px] text-slate-500">
                    {dept.building || 'Main Block'} • {dept.floor || 'Floor'} • CC: {dept.costCentre || '—'}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                    HOD: <strong>{dept.hodName || 'Unassigned'}</strong> • Beds: <strong>{dept.bedCount ?? dept.totalBeds ?? 0}</strong> • Users: <strong>{deptUsersCount}</strong>
                  </p>
                  <div className="flex flex-wrap gap-1 mt-2">
                    {(dept.enabledModules || []).slice(0, 6).map((m) => (
                      <span key={m} className="px-1.5 py-0.5 rounded bg-medical-50 dark:bg-medical-950/60 text-medical-700 dark:text-medical-300 text-[9px] font-bold uppercase">
                        {m}
                      </span>
                    ))}
                    {(dept.enabledModules || []).length > 6 && (
                      <span className="text-[9px] text-slate-400 font-bold">+{dept.enabledModules.length - 6}</span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                  <button
                    onClick={() => setEditDept({ ...dept, enabledModules: [...(dept.enabledModules || [])] })}
                    className="py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-bold flex items-center justify-center gap-1"
                  >
                    <SlidersHorizontal className="w-3 h-3" /> Modules
                  </button>
                  <button
                    onClick={() => {
                      setHodDept(dept);
                      setSelectedHodUid(dept.hodUid || '');
                    }}
                    className="py-2 rounded-xl border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 font-bold flex items-center justify-center gap-1"
                  >
                    <UserCog className="w-3 h-3" /> HOD
                  </button>
                  <button
                    onClick={() => setUsersDept(dept)}
                    className="py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-bold flex items-center justify-center gap-1"
                  >
                    <Users className="w-3 h-3" /> Users
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Department */}
      <BottomSheet isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="Create Department">
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input required placeholder="Department Name *" value={name} onChange={(e) => setName(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            <input required placeholder="Code (e.g. CARD) *" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            <select value={type} onChange={(e) => setType(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[42px]">
              {DEPARTMENT_TYPES.map((t) => <option key={t} value={t}>{t.toUpperCase()}</option>)}
            </select>
            <input type="number" min={0} max={1500} placeholder="Bed Count" value={bedCount} onChange={(e) => setBedCount(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            <input placeholder="Building" value={building} onChange={(e) => setBuilding(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            <input placeholder="Floor" value={floor} onChange={(e) => setFloor(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            <input placeholder="Cost Centre (e.g. CC-CARD-01)" value={costCentre} onChange={(e) => setCostCentre(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px] sm:col-span-2" />
          </div>
          <div>
            <p className="font-bold mb-1.5">Enabled Modules</p>
            <div className="flex flex-wrap gap-1.5">
              {HOSPITAL_MODULES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => toggleMod(enabledModules, setEnabledModules, m.id)}
                  className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold uppercase ${
                    enabledModules.includes(m.id) ? 'bg-purple-600 text-white border-purple-600' : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {m.id}
                </button>
              ))}
            </div>
          </div>
          <button type="submit" disabled={saving} className="w-full py-3 rounded-2xl bg-purple-600 text-white font-bold min-h-[44px]">
            {saving ? 'Saving...' : 'Create Department'}
          </button>
        </form>
      </BottomSheet>

      {/* Edit & Module Switches */}
      <BottomSheet isOpen={Boolean(editDept)} onClose={() => setEditDept(null)} title={editDept ? `Edit ${editDept.name}` : 'Edit Department'}>
        {editDept && (
          <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input value={editDept.name} onChange={(e) => setEditDept({ ...editDept, name: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
              <select value={editDept.type || 'clinical'} onChange={(e) => setEditDept({ ...editDept, type: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[42px]">
                {DEPARTMENT_TYPES.map((t) => <option key={t} value={t}>{t.toUpperCase()}</option>)}
              </select>
              <input value={editDept.building || ''} onChange={(e) => setEditDept({ ...editDept, building: e.target.value })} placeholder="Building" className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
              <input value={editDept.floor || ''} onChange={(e) => setEditDept({ ...editDept, floor: e.target.value })} placeholder="Floor" className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
              <input value={editDept.costCentre || ''} onChange={(e) => setEditDept({ ...editDept, costCentre: e.target.value })} placeholder="Cost Centre" className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
              <input type="number" min={0} max={1500} value={editDept.bedCount ?? editDept.totalBeds ?? 0} onChange={(e) => setEditDept({ ...editDept, bedCount: Number(e.target.value) })} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            </div>
            <div>
              <p className="font-bold mb-1.5">Toggle Modules</p>
              <div className="flex flex-wrap gap-1.5">
                {HOSPITAL_MODULES.map((m) => {
                  const on = (editDept.enabledModules || []).includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setEditDept({
                          ...editDept,
                          enabledModules: on
                            ? editDept.enabledModules.filter((x) => x !== m.id)
                            : [...(editDept.enabledModules || []), m.id]
                        })
                      }
                      className={`px-2.5 py-1.5 rounded-lg border text-[10px] font-bold ${
                        on ? 'bg-medical-600 text-white border-medical-600' : 'border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <button type="submit" disabled={saving} className="w-full py-3 rounded-2xl bg-medical-600 text-white font-bold min-h-[44px]">
              {saving ? 'Saving...' : 'Save Department Settings'}
            </button>
          </form>
        )}
      </BottomSheet>

      {/* Assign HOD */}
      <BottomSheet isOpen={Boolean(hodDept)} onClose={() => setHodDept(null)} title={hodDept ? `Assign HOD — ${hodDept.name}` : 'Assign HOD'}>
        <form onSubmit={handleAssignHod} className="space-y-3 text-xs">
          <select required value={selectedHodUid} onChange={(e) => setSelectedHodUid(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[44px]">
            <option value="">Select user to promote as HOD...</option>
            {staff.filter((s) => s.active).map((s) => (
              <option key={s.uid} value={s.uid}>{s.name} ({s.email})</option>
            ))}
          </select>
          <button type="submit" disabled={saving} className="w-full py-3 rounded-2xl bg-purple-600 text-white font-bold min-h-[44px]">
            Assign HOD
          </button>
        </form>
      </BottomSheet>

      {/* Department Users */}
      <BottomSheet isOpen={Boolean(usersDept)} onClose={() => setUsersDept(null)} title={usersDept ? `Users — ${usersDept.name}` : 'Department Users'}>
        {usersDept && (
          <div className="space-y-2 text-xs max-h-80 overflow-y-auto">
            {staff.filter((s) => s.departmentId === usersDept.id).length === 0 ? (
              <p className="text-slate-500">No staff assigned to this department yet.</p>
            ) : (
              staff
                .filter((s) => s.departmentId === usersDept.id)
                .map((s) => (
                  <div key={s.uid} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <div>
                      <p className="font-bold">{s.name}</p>
                      <p className="text-[11px] text-slate-400">{s.designation || s.role} • {s.email}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${s.active ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                      {s.active ? 'Active' : 'Disabled'}
                    </span>
                  </div>
                ))
            )}
          </div>
        )}
      </BottomSheet>
    </div>
  );
};
