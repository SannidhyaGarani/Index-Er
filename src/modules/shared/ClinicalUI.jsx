import React, { useState } from 'react';
import { AlertTriangle, FilePlus2, ShieldCheck } from 'lucide-react';
import { callFunction } from '../../firebase/functions';
import { BottomSheet } from '../../components/common/BottomSheet';

export const SignatureStamp = ({ signature }) => {
  if (!signature) return null;
  return (
    <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-500 dark:text-slate-400">
      <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
        <ShieldCheck className="w-3 h-3" /> Digitally Signed
      </span>
      <span className="font-semibold text-slate-700 dark:text-slate-200">{signature.name}</span>
      <span>{signature.designation}</span>
      <span className="font-mono">Reg: {signature.nmcRegNo || 'N/A'}</span>
      <span className="font-mono">{String(signature.signedAt || '').slice(0, 19).replace('T', ' ')}</span>
    </div>
  );
};

export const SafetyAlertsBanner = ({ alerts = [] }) => {
  if (!alerts || alerts.length === 0) return null;
  return (
    <div className="space-y-1.5">
      {alerts.map((a, idx) => (
        <div
          key={idx}
          className={`p-3 rounded-2xl border text-xs flex items-start gap-2 ${
            a.severity === 'HIGH'
              ? 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-800 dark:text-red-200'
              : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold uppercase text-[10px] mr-1.5">[{a.type}]</span>
            <span>{a.message}</span>
          </div>
        </div>
      ))}
    </div>
  );
};

export const AddendumSheet = ({ isOpen, onClose, collectionPath, originalId, uhid, encounterId, onAdded }) => {
  const [text, setText] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      setSaving(true);
      const res = await callFunction('addClinicalAddendum', {
        collectionPath,
        originalId,
        text: text.trim(),
        reason: reason.trim(),
        uhid,
        encounterId
      });
      setText('');
      setReason('');
      onAdded?.(res);
      onClose();
    } catch (err) {
      setError(err?.message || 'Failed to append addendum');
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet isOpen={isOpen} onClose={onClose} title="Append Clinical Addendum (Original Unchanged)">
      <form onSubmit={handleSubmit} className="space-y-3 text-xs">
        <p className="text-slate-500">Original signed entries are immutable. Addenda record corrections with reason, author, registration number, and timestamp.</p>
        {error && <p className="text-red-600 font-semibold">{error}</p>}
        <input
          required
          minLength={3}
          placeholder="Reason for addendum (e.g. Updated history / typo correction) *"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]"
        />
        <textarea
          required
          rows={4}
          minLength={3}
          placeholder="Addendum text *"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
        />
        <button type="submit" disabled={saving} className="w-full py-3 rounded-2xl bg-medical-600 text-white font-bold flex items-center justify-center gap-1.5 min-h-[44px]">
          <FilePlus2 className="w-4 h-4" />
          {saving ? 'Signing & Appending...' : 'Sign & Append Addendum'}
        </button>
      </form>
    </BottomSheet>
  );
};
