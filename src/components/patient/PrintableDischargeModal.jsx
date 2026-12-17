import React from 'react';
import { Printer, X, Shield, FileCheck, Building2 } from 'lucide-react';

export const PrintableDischargeModal = ({ isOpen, onClose, patient }) => {
  if (!isOpen || !patient) return null;

  const handlePrint = () => {
    window.print();
  };

  const outcome = patient.outcome || {};

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={onClose} />

      {/* Sheet Content */}
      <div className="relative w-full max-w-2xl bg-white text-slate-900 rounded-3xl shadow-2xl p-6 sm:p-8 z-10 max-h-[90vh] overflow-y-auto">
        {/* Action Header */}
        <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-200 print:hidden">
          <span className="font-bold text-sm text-slate-500">
            Discharge Summary Preview
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-medical-600 hover:bg-medical-700 text-white shadow-sm min-h-[40px]"
            >
              <Printer className="w-4 h-4" />
              <span>Print / Save PDF</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Document on Index Hospital Letterhead */}
        <div id="printable-summary" className="space-y-6 text-slate-900 font-sans p-2">
          {/* Hospital Crest Header */}
          <div className="flex items-center gap-4 pb-4 border-b-2 border-slate-800">
            <div className="w-16 h-16 shrink-0 p-1 bg-white border border-slate-300 rounded-2xl flex items-center justify-center">
              <img src="/hospital-logo.jpg" alt="Index Superspeciality Hospital Logo" className="w-full h-full object-contain" />
            </div>
            <div className="flex-1 text-center sm:text-left">
              <h2 className="text-lg sm:text-xl font-extrabold uppercase tracking-tight text-slate-900 leading-tight">
                Index Superspeciality Hospital, Indore
              </h2>
              <p className="text-xs font-bold text-red-600">
                Department of Emergency Medicine & Trauma Centre
              </p>
              <p className="text-[11px] text-slate-600">
                Nemawar Road, NH-59A, Indore, Madhya Pradesh - 452016 • Phone: +91 731 4013600
              </p>
              <div className="inline-block mt-1 px-3 py-0.5 rounded bg-slate-100 border border-slate-300 font-bold text-[11px] uppercase tracking-wider">
                Emergency Discharge Summary
              </div>
            </div>
          </div>

          {/* Patient Demographic Table */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
            <div>
              <span className="text-slate-500 block">Patient Name:</span>
              <span className="font-bold">{patient.name}</span>
            </div>
            <div>
              <span className="text-slate-500 block">ER Number:</span>
              <span className="font-mono font-bold">{patient.erNo}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Age / Gender:</span>
              <span className="font-bold">{patient.age} Yrs / {patient.gender}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Date of Arrival:</span>
              <span className="font-bold">{patient.arrivalTime?.substring(0, 10)}</span>
            </div>
            <div className="col-span-2">
              <span className="text-slate-500 block">Address:</span>
              <span className="font-medium">{patient.address}</span>
            </div>
            <div>
              <span className="text-slate-500 block">ABHA ID:</span>
              <span className="font-mono">{patient.abhaId || 'N/A'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">MLC Status:</span>
              <span className="font-bold">{patient.isMLC ? `Yes (${patient.mlcDetails?.mlcNumber || 'Registered'})` : 'No'}</span>
            </div>
          </div>

          {/* Clinical Details */}
          <div className="space-y-4 text-xs">
            <div>
              <h4 className="font-bold text-slate-800 uppercase tracking-wider border-b pb-1 mb-1">
                Final Diagnosis
              </h4>
              <p className="font-semibold text-slate-900">
                {patient.provisionalDiagnosis}
              </p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 uppercase tracking-wider border-b pb-1 mb-1">
                Clinical Course in Emergency Department
              </h4>
              <p className="text-slate-700 leading-relaxed">
                {outcome.summary || "Patient received in ER and triaged appropriately. Primary resuscitation and stabilization performed. Continuous vitals monitoring conducted. Patient responded well to therapy and reached hemodynamically stable condition."}
              </p>
            </div>

            {patient.medications && patient.medications.length > 0 && (
              <div>
                <h4 className="font-bold text-slate-800 uppercase tracking-wider border-b pb-1 mb-1">
                  Emergency Medications Administered
                </h4>
                <ul className="list-disc pl-5 space-y-0.5 text-slate-700">
                  {patient.medications.map((m) => (
                    <li key={m.id}>
                      <span className="font-bold">{m.name}</span> ({m.dose}, {m.route}) - {m.status}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <h4 className="font-bold text-slate-800 uppercase tracking-wider border-b pb-1 mb-1">
                Discharge Advice & Prescription
              </h4>
              <p className="text-slate-700 font-medium">
                {outcome.advice || "Continue prescribed oral hydration and medications. Avoid strenuous physical exertion. Return immediately if symptoms reoccur or warning signs appear."}
              </p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 uppercase tracking-wider border-b pb-1 mb-1">
                Follow-up Schedule
              </h4>
              <p className="font-semibold text-medical-800">
                {outcome.followUp || "OPD Room No. 104 on Monday (09:00 AM)"}
              </p>
            </div>
          </div>

          {/* Signatures Footer */}
          <div className="pt-8 border-t border-slate-300 flex items-end justify-between text-xs">
            <div>
              <p className="font-bold">Attending PG Resident:</p>
              <p className="text-slate-600">{patient.assignedPg}</p>
            </div>
            <div className="text-right">
              <div className="w-28 border-b border-slate-400 mb-1" />
              <p className="font-bold">HOD / Consultant on Duty</p>
              <p className="text-slate-600">{patient.consultant || 'Dr. Deepak Sharma, MD'}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

