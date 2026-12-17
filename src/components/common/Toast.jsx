import React from 'react';
import { useHospital } from '../../context/HospitalContext';
import { MessageSquare, CheckCircle2, AlertCircle, Info } from 'lucide-react';

export const Toast = () => {
  const { toast } = useHospital();

  if (!toast) return null;

  const isWhatsApp = toast.type === 'whatsapp';
  const isError = toast.type === 'error';

  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-md pointer-events-none transition-all duration-300 ease-out animate-in slide-in-from-top-4">
      <div
        className={`pointer-events-auto p-4 rounded-2xl shadow-xl border flex items-start gap-3 backdrop-blur-md ${
          isWhatsApp
            ? 'bg-emerald-900/95 text-emerald-50 border-emerald-700'
            : isError
            ? 'bg-red-950/95 text-red-50 border-red-800'
            : 'bg-slate-900/95 text-white border-slate-700'
        }`}
      >
        <div className="p-1 rounded-lg shrink-0">
          {isWhatsApp ? (
            <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-300 flex items-center justify-center ring-1 ring-emerald-400/40">
              <MessageSquare className="w-4 h-4 fill-emerald-400 text-emerald-400" />
            </div>
          ) : isError ? (
            <AlertCircle className="w-6 h-6 text-red-400" />
          ) : toast.type === 'success' ? (
            <CheckCircle2 className="w-6 h-6 text-emerald-400" />
          ) : (
            <Info className="w-6 h-6 text-medical-400" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          {isWhatsApp && (
            <span className="inline-block text-[10px] font-bold tracking-wider text-emerald-300 uppercase mb-0.5">
              WhatsApp Cloud Alert
            </span>
          )}
          <p className="text-sm font-semibold leading-tight text-white">{toast.message}</p>
          {toast.subtitle && (
            <p className="text-xs text-slate-300 mt-1 truncate">{toast.subtitle}</p>
          )}
        </div>
      </div>
    </div>
  );
};
