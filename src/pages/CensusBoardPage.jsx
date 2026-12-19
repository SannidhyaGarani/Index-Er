import React, { useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useHospital } from '../context/HospitalContext';
import {
  subscribeHospitalCensus,
  subscribeWardStats,
  getWardBedsPage,
  getBedHistory,
  adtAssignBed,
  adtTransferBed,
  adtReleaseBed,
  adtSetBedStatus
} from '../services/adtService';
import { BedDouble, ShieldAlert, ArrowRightLeft, LogOut, CheckCircle2, History } from 'lucide-react';
import { BottomSheet } from '../components/common/BottomSheet';

const STATUS_STYLE = {
  available: 'bg-emerald-50 border-emerald-300 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200',
  occupied: 'bg-red-50 border-red-300 text-red-800 dark:bg-red-950/40 dark:border-red-800 dark:text-red-200',
  cleaning: 'bg-amber-50 border-amber-300 text-amber-800 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-200',
  maintenance: 'bg-slate-200 border-slate-400 text-slate-700 dark:bg-slate-800 dark:border-slate-600 dark:text-slate-300',
  reserved: 'bg-blue-50 border-blue-300 text-blue-800 dark:bg-blue-950/40 dark:border-blue-800 dark:text-blue-200',
  blocked: 'bg-purple-50 border-purple-300 text-purple-800 dark:bg-purple-950/40 dark:border-purple-800 dark:text-purple-200'
};

export const CensusBoardPage = () => {
  const { currentUser, roles } = useAuth();
  const { showToast } = useHospital();
  const isSuperAdmin = currentUser?.role === roles.SUPER_ADMIN;

  const [census, setCensus] = useState({ total: 0, available: 0, occupied: 0, cleaning: 0, maintenance: 0, reserved: 0, blocked: 0 });
  const [wards, setWards] = useState([]);
  const [selectedWard, setSelectedWard] = useState(null);
  const [wardBeds, setWardBeds] = useState([]);
  const [bedsCursor, setBedsCursor] = useState(null);
  const [hasMoreBeds, setHasMoreBeds] = useState(false);
  const [historyRows, setHistoryRows] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [activeBed, setActiveBed] = useState(null);
  const [saving, setSaving] = useState(false);

  // ADT action inputs
  const [assignName, setAssignName] = useState('');
  const [assignUhid, setAssignUhid] = useState('');
  const [transferToBedId, setTransferToBedId] = useState('');
  const [nextStatus, setNextStatus] = useState('available');
  const [reason, setReason] = useState('');

  useEffect(() => {
    const u1 = subscribeHospitalCensus(setCensus);
    const u2 = subscribeWardStats(currentUser?.departmentId, isSuperAdmin, setWards);
    return () => {
      u1();
      u2();
    };
  }, [currentUser?.departmentId, isSuperAdmin]);

  const openWard = async (ward) => {
    setSelectedWard(ward);
    setShowHistory(false);
    try {
      const res = await getWardBedsPage({ wardId: ward.wardId || ward.id, pageSize: 40 });
      setWardBeds(res.beds);
      setBedsCursor(res.lastDoc);
      setHasMoreBeds(res.hasMore);
    } catch (err) {
      showToast(err?.message || 'Could not load ward beds (publish indexes first)', 'error');
      setWardBeds([]);
    }
  };

  const loadMoreBeds = async () => {
    if (!selectedWard || !hasMoreBeds || !bedsCursor) return;
    const res = await getWardBedsPage({ wardId: selectedWard.wardId || selectedWard.id, pageSize: 40, cursor: bedsCursor });
    setWardBeds((prev) => [...prev, ...res.beds]);
    setBedsCursor(res.lastDoc);
    setHasMoreBeds(res.hasMore);
  };

  const openHistory = async () => {
    if (!selectedWard) return;
    setShowHistory(true);
    try {
      const rows = await getBedHistory(selectedWard.wardId || selectedWard.id, 30);
      setHistoryRows(rows);
    } catch {
      setHistoryRows([]);
    }
  };

  const refreshSelectedWard = async () => {
    if (selectedWard) await openWard(selectedWard);
  };

  const handleAssign = async (e) => {
    e.preventDefault();
    if (!activeBed) return;
    try {
      setSaving(true);
      await adtAssignBed({
        bedId: activeBed.id,
        patientName: assignName.trim(),
        uhid: assignUhid.trim() || undefined,
        departmentId: activeBed.departmentId
      });
      showToast(`Assigned ${assignName} to ${activeBed.label}`, 'success');
      setActiveBed(null);
      setAssignName('');
      setAssignUhid('');
      await refreshSelectedWard();
    } catch (err) {
      showToast(err?.message || 'ADT assign failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTransfer = async () => {
    if (!activeBed || !transferToBedId.trim()) return;
    try {
      setSaving(true);
      await adtTransferBed({
        fromBedId: activeBed.id,
        toBedId: transferToBedId.trim(),
        patientName: activeBed.patientName || 'Patient',
        uhid: activeBed.uhid || undefined,
        reason: reason.trim() || 'Ward transfer'
      });
      showToast('Bed transfer completed', 'success');
      setActiveBed(null);
      setTransferToBedId('');
      await refreshSelectedWard();
    } catch (err) {
      showToast(err?.message || 'ADT transfer failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRelease = async () => {
    if (!activeBed) return;
    try {
      setSaving(true);
      await adtReleaseBed({ bedId: activeBed.id, nextStatus: 'cleaning', reason: reason.trim() || 'Patient vacated' });
      showToast(`Released ${activeBed.label} to cleaning`, 'info');
      setActiveBed(null);
      await refreshSelectedWard();
    } catch (err) {
      showToast(err?.message || 'ADT release failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async () => {
    if (!activeBed) return;
    try {
      setSaving(true);
      await adtSetBedStatus({ bedId: activeBed.id, status: nextStatus, reason: reason.trim() });
      showToast(`Updated ${activeBed.label} to ${nextStatus}`, 'success');
      setActiveBed(null);
      await refreshSelectedWard();
    } catch (err) {
      showToast(err?.message || 'Status update failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const total = Math.max(0, Number(census.total || 0));
  const occPct = total > 0 ? Math.min(100, Math.round((Number(census.occupied || 0) / total) * 100)) : 0;

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14">
      <div>
        <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
          <BedDouble className="w-6 h-6 text-medical-600 dark:text-medical-400" />
          Live Hospital Census &amp; ADT (1,500 Beds)
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Reads aggregate counter docs (<code>wardStats</code> &amp; <code>hospitalStats/census</code>) — never scans all 1,500 bed documents
        </p>
      </div>

      {/* Hospital Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-center">
        {[
          { label: 'Total Beds', val: total, cls: 'bg-slate-900 text-white dark:bg-slate-800' },
          { label: 'Occupancy', val: `${occPct}%`, cls: 'bg-medical-600 text-white' },
          { label: 'Occupied', val: census.occupied || 0, cls: STATUS_STYLE.occupied },
          { label: 'Available', val: census.available || 0, cls: STATUS_STYLE.available },
          { label: 'Cleaning', val: census.cleaning || 0, cls: STATUS_STYLE.cleaning },
          { label: 'Reserved', val: census.reserved || 0, cls: STATUS_STYLE.reserved },
          { label: 'Maint / Block', val: (census.maintenance || 0) + (census.blocked || 0), cls: STATUS_STYLE.maintenance }
        ].map((item) => (
          <div key={item.label} className={`p-3 rounded-2xl border ${item.cls}`}>
            <span className="text-[10px] font-bold uppercase opacity-80 block">{item.label}</span>
            <span className="text-lg font-black font-mono">{item.val}</span>
          </div>
        ))}
      </div>

      {/* Ward Aggregate Cards */}
      {wards.length === 0 ? (
        <div className="p-8 text-center rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500">
          No ward aggregate counters yet. Run <code>npx tsx scripts/seedBeds1500.ts --commit</code> to initialize the 1,500-bed hierarchy.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {wards.map((w) => {
            const wTotal = Number(w.total || 0);
            const wOcc = Number(w.occupied || 0);
            const wPct = wTotal > 0 ? Math.min(100, Math.round((wOcc / wTotal) * 100)) : 0;
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => openWard(w)}
                className={`text-left p-4 rounded-3xl border transition-all bg-white dark:bg-slate-900 ${
                  selectedWard?.id === w.id ? 'border-medical-600 ring-2 ring-medical-500/20' : 'border-slate-200 dark:border-slate-800 hover:border-medical-400'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-sm text-slate-900 dark:text-white">{w.wardName || w.id}</p>
                    <p className="text-[11px] text-slate-500">{w.buildingName} • {w.floorName}</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 text-[10px] font-bold uppercase">
                    {w.bedClass || 'general'}
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-3">
                  <div className="h-full bg-medical-600" style={{ width: `${wPct}%` }} />
                </div>
                <div className="flex items-center justify-between mt-2 text-[11px] font-mono">
                  <span className="text-red-600 font-bold">Occ: {wOcc}</span>
                  <span className="text-emerald-600 font-bold">Avail: {w.available || 0}</span>
                  <span className="text-amber-600">Clean: {w.cleaning || 0}</span>
                  <span className="text-slate-500">Tot: {wTotal}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Selected Ward Bed Grid */}
      {selectedWard && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h2 className="font-bold text-sm">{selectedWard.wardName} — Beds</h2>
              <p className="text-[11px] text-slate-500">Tap any bed to run transactional ADT (Assign / Transfer / Release)</p>
            </div>
            <button onClick={openHistory} className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1">
              <History className="w-3.5 h-3.5" /> Bed History
            </button>
          </div>

          {showHistory ? (
            <div className="space-y-2 text-xs max-h-72 overflow-y-auto">
              {historyRows.map((h) => (
                <div key={h.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 flex justify-between gap-2">
                  <span><strong>{h.action}</strong> • {h.bedLabel || `${h.fromBedLabel} → ${h.toBedLabel}`} • {h.patientName || h.toStatus || ''}</span>
                  <span className="text-slate-400">{h.actorName}</span>
                </div>
              ))}
              <button onClick={() => setShowHistory(false)} className="text-medical-600 font-bold">← Back to Beds</button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
                {wardBeds.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setActiveBed(b);
                      setNextStatus(b.status || 'available');
                      setReason('');
                    }}
                    className={`p-2.5 rounded-2xl border text-left text-[11px] min-h-[68px] ${STATUS_STYLE[String(b.status || 'available').toLowerCase()] || STATUS_STYLE.available}`}
                  >
                    <div className="flex items-center justify-between font-mono font-bold">
                      <span>{b.label}</span>
                      {b.isolationFlag && <ShieldAlert className="w-3 h-3 text-purple-600" />}
                    </div>
                    <p className="truncate font-semibold mt-1">{b.patientName || b.status}</p>
                    <p className="text-[9px] uppercase opacity-75">{b.bedClass} • {b.tariffClass}</p>
                  </button>
                ))}
              </div>
              {hasMoreBeds && (
                <button onClick={loadMoreBeds} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold">
                  Load Next 40 Beds
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* ADT Action Modal */}
      <BottomSheet isOpen={Boolean(activeBed)} onClose={() => setActiveBed(null)} title={activeBed ? `ADT — ${activeBed.label} (${activeBed.status})` : 'ADT'}>
        {activeBed && (
          <div className="space-y-4 text-xs">
            {activeBed.status !== 'occupied' ? (
              <form onSubmit={handleAssign} className="space-y-2.5">
                <p className="font-bold">Assign Patient to Bed</p>
                <input required placeholder="Patient Name *" value={assignName} onChange={(e) => setAssignName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[40px]" />
                <input placeholder="UHID (Optional, e.g. IDX-2612-000001)" value={assignUhid} onChange={(e) => setAssignUhid(e.target.value)} className="w-full px-3 py-2 font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[40px]" />
                <button type="submit" disabled={saving} className="w-full py-2.5 rounded-xl bg-medical-600 text-white font-bold flex items-center justify-center gap-1 min-h-[42px]">
                  <CheckCircle2 className="w-4 h-4" /> Assign Bed (Transactional)
                </button>
              </form>
            ) : (
              <div className="space-y-2.5">
                <p className="font-bold">Occupied by: {activeBed.patientName} ({activeBed.uhid || 'No UHID'})</p>
                <input placeholder="Target Bed ID to Transfer (e.g. bed-ward-icu-main-1)" value={transferToBedId} onChange={(e) => setTransferToBedId(e.target.value)} className="w-full px-3 py-2 font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[40px]" />
                <input placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[40px]" />
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={handleTransfer} disabled={saving} className="py-2.5 rounded-xl bg-blue-600 text-white font-bold flex items-center justify-center gap-1 min-h-[42px]">
                    <ArrowRightLeft className="w-3.5 h-3.5" /> Transfer Bed
                  </button>
                  <button type="button" onClick={handleRelease} disabled={saving} className="py-2.5 rounded-xl bg-amber-600 text-white font-bold flex items-center justify-center gap-1 min-h-[42px]">
                    <LogOut className="w-3.5 h-3.5" /> Release Bed
                  </button>
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <p className="font-bold">Update Housekeeping / Bed Status</p>
              <div className="flex gap-2">
                <select value={nextStatus} onChange={(e) => setNextStatus(e.target.value)} className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[40px]">
                  <option value="available">available</option>
                  <option value="cleaning">cleaning</option>
                  <option value="maintenance">maintenance</option>
                  <option value="reserved">reserved</option>
                  <option value="blocked">blocked</option>
                </select>
                <button type="button" onClick={handleStatusChange} disabled={saving} className="px-4 py-2 rounded-xl bg-slate-800 text-white font-bold min-h-[40px]">
                  Save
                </button>
              </div>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
};
