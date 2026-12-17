import React, { useState } from 'react';
import { Microscope, Plus, CheckCircle2, ArrowRight } from 'lucide-react';
import { BottomSheet } from '../common/BottomSheet';

export const InvestigationOrders = ({ orders, onAddOrder, onAdvanceOrderStatus, isClosed = false }) => {
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState('Lab');
  const [reportModalOrder, setReportModalOrder] = useState(null);
  const [resultNote, setResultNote] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      setSaving(true);
      await onAddOrder({ name: name.trim(), type });
      setName('');
      setIsAddOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleReportSubmit = async (e) => {
    e.preventDefault();
    if (!reportModalOrder || !onAdvanceOrderStatus) return;
    try {
      setSaving(true);
      await onAdvanceOrderStatus(reportModalOrder.id, 'Reported', resultNote.trim() || 'Report verified');
      setReportModalOrder(null);
      setResultNote('');
    } finally {
      setSaving(false);
    }
  };

  const steps = ['Ordered', 'Sample sent', 'Reported'];

  const getStepIndex = (status) => {
    switch (status) {
      case 'Ordered':
        return 0;
      case 'Sample sent':
        return 1;
      case 'Reported':
        return 2;
      default:
        return 0;
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
          <Microscope className="w-4 h-4 text-medical-600 dark:text-medical-400" />
          Laboratory &amp; Imaging Investigations
        </h4>
        {!isClosed && (
          <button
            onClick={() => setIsAddOpen(true)}
            className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-medical-600 hover:bg-medical-700 text-white shadow-sm transition-colors min-h-[38px]"
          >
            <Plus className="w-4 h-4" />
            <span>New Order</span>
          </button>
        )}
      </div>

      {orders.length === 0 ? (
        <div className="p-8 text-center text-slate-400 text-sm bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          No lab or radiological investigations ordered yet.
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => {
            const currentStepIdx = getStepIndex(order.status);

            return (
              <div
                key={order.id}
                className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-medical-50 dark:bg-medical-950/60 text-medical-700 dark:text-medical-300 border border-medical-200 dark:border-medical-800">
                      {order.type}
                    </span>
                    <h5 className="text-sm font-bold text-slate-900 dark:text-white">{order.name}</h5>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                        order.status === 'Reported'
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {order.status}
                    </span>

                    {!isClosed && onAdvanceOrderStatus && order.status === 'Ordered' && (
                      <button
                        type="button"
                        onClick={() => onAdvanceOrderStatus(order.id, 'Sample sent', 'Sample dispatched to lab')}
                        className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-medical-50 text-medical-700 dark:text-medical-300 flex items-center gap-1"
                      >
                        <span>Mark Sample Sent</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}

                    {!isClosed && onAdvanceOrderStatus && order.status !== 'Reported' && (
                      <button
                        type="button"
                        onClick={() => {
                          setReportModalOrder(order);
                          setResultNote(order.result || '');
                        }}
                        className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                      >
                        Enter Report
                      </button>
                    )}
                  </div>
                </div>

                {/* 3-Step Visual Progress Bar */}
                <div className="mt-3.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between relative">
                    <div className="absolute top-1/2 left-0 right-0 h-0.5 bg-slate-200 dark:bg-slate-700 -translate-y-1/2 z-0" />
                    {steps.map((st, idx) => {
                      const isCompleted = idx <= currentStepIdx;
                      return (
                        <div key={st} className="relative z-10 flex flex-col items-center">
                          <div
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold transition-all ${
                              isCompleted
                                ? 'bg-medical-600 text-white shadow-sm'
                                : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                            }`}
                          >
                            {isCompleted ? <CheckCircle2 className="w-3.5 h-3.5" /> : idx + 1}
                          </div>
                          <span
                            className={`text-[10px] font-semibold mt-1 ${
                              isCompleted ? 'text-medical-700 dark:text-medical-300' : 'text-slate-400'
                            }`}
                          >
                            {st}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {order.result && (
                  <div className="mt-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 text-xs">
                    <span className="font-bold text-slate-600 dark:text-slate-300 block mb-0.5">
                      Finding / Notes:
                    </span>
                    <p className="text-slate-800 dark:text-slate-100 font-medium">{order.result}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add Order BottomSheet */}
      <BottomSheet
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        title="Order New Investigation"
        subtitle="Lab, Radiology or Bedside Test"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Investigation Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. NCCT Brain, ABG, Serum Potassium, Troponin-I"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-medical-500 min-h-[44px]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Category</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-medical-500 min-h-[44px]"
            >
              <option value="Lab">Biochemistry &amp; Haematology (Lab)</option>
              <option value="Radiology">Radiology (X-Ray / CT / MRI)</option>
              <option value="Bedside">Bedside / Ultrasound (E-FAST, ECHO)</option>
              <option value="Blood Bank">Blood Bank Crossmatch</option>
              <option value="Microbiology">Microbiology / Cultures</option>
            </select>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsAddOpen(false)}
              className="px-4 py-2.5 text-xs font-bold rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-xs font-bold rounded-xl bg-medical-600 hover:bg-medical-700 text-white shadow min-h-[44px] disabled:opacity-60"
            >
              {saving ? 'Ordering...' : 'Place Urgent Order'}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Enter Report BottomSheet */}
      <BottomSheet
        isOpen={!!reportModalOrder}
        onClose={() => setReportModalOrder(null)}
        title={`Report Finding: ${reportModalOrder?.name || ''}`}
        subtitle="Marks investigation as Reported"
      >
        <form onSubmit={handleReportSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Result / Clinical Interpretation *
            </label>
            <textarea
              rows={3}
              required
              value={resultNote}
              onChange={(e) => setResultNote(e.target.value)}
              placeholder="Enter numeric values or radiology impression..."
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setReportModalOrder(null)}
              className="px-4 py-2.5 text-xs font-bold rounded-xl text-slate-500 min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-xs font-bold rounded-xl bg-emerald-600 text-white min-h-[44px] disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Result'}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
};
