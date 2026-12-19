import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, limit } from '../../firebase/firestore';
import { db } from '../../firebase/config';
import { callFunction } from '../../firebase/functions';
import { useHospital } from '../../context/HospitalContext';
import { BottomSheet } from '../../components/common/BottomSheet';
import { generateHospitalPdf } from '../shared/pdfEngine';
import { Users, Plus, FileDown, CalendarCheck, AlertTriangle } from 'lucide-react';

export const HrPage = () => {
  const { showToast } = useHospital();
  const [tab, setTab] = useState('employees');
  const [employees, setEmployees] = useState([]);
  const [payslips, setPayslips] = useState([]);
  const [rosters, setRosters] = useState([]);
  const [modal, setModal] = useState(null);

  const [empId, setEmpId] = useState('EMP-101');
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('Nursing');
  const [designation, setDesignation] = useState('Staff Nurse');
  const [licenceType, setLicenceType] = useState('BLS/ACLS');
  const [licenceExpiry, setLicenceExpiry] = useState('2027-01-15');
  const [basic, setBasic] = useState(18000);
  const [hra, setHra] = useState(6000);
  const [allowances, setAllowances] = useState(2000);
  const [tdsPct, setTdsPct] = useState(0);
  const [month, setMonth] = useState('2026-12');

  useEffect(() => {
    const u1 = onSnapshot(query(collection(db, 'hrEmployees'), limit(60)), (s) => setEmployees(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u2 = onSnapshot(query(collection(db, 'hrPayslips'), limit(50)), (s) => setPayslips(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u3 = onSnapshot(query(collection(db, 'hrRosters'), limit(50)), (s) => setRosters(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    return () => { u1(); u2(); u3(); };
  }, []);

  const expiringCount = employees.filter((e) => e.licenceExpiry && (new Date(e.licenceExpiry) - Date.now()) / 86400000 <= 60).length;

  const submitEmployee = async (e) => {
    e.preventDefault();
    try {
      await callFunction('hrSaveEmployee', {
        employeeId: empId.trim().toUpperCase(), name, department, designation, licenceType, licenceExpiry,
        basic: Number(basic), hra: Number(hra), allowances: Number(allowances), tdsPct: Number(tdsPct)
      });
      showToast('Employee profile saved', 'success');
      setModal(null);
    } catch (err) {
      showToast(err?.message || 'Save failed', 'error');
    }
  };

  const runPayroll = async (emp) => {
    try {
      const res = await callFunction('hrRunPayroll', {
        employeeId: emp.employeeId, employeeName: emp.name, month,
        basic: Number(emp.basic || 0), hra: Number(emp.hra || 0), allowances: Number(emp.allowances || 0), tdsPct: Number(emp.tdsPct || 0)
      });
      showToast(`Payslip generated for ${emp.name} (Net ₹${res.netSalary})`, 'success');
    } catch (err) {
      showToast(err?.message || 'Payroll failed', 'error');
    }
  };

  const downloadPayslip = async (p) => {
    const pdf = await generateHospitalPdf({
      title: `Salary Payslip — ${p.month}`,
      docType: 'PAYSLIP',
      refId: `${p.employeeId}-${p.month}`,
      uhid: p.employeeId,
      patientName: p.employeeName,
      department: 'HR & Payroll',
      sections: [
        { heading: 'Earnings', lines: [`Basic: ₹${p.basic}`, `HRA: ₹${p.hra}`, `Allowances: ₹${p.allowances}`, `Overtime: ₹${p.overtimePay || 0}`, `Gross Salary: ₹${p.grossSalary}`] },
        { heading: 'Statutory Deductions', lines: [`PF (Employee): ₹${p.pfEmployee}`, `ESI (Employee): ₹${p.esiEmployee}`, `Professional Tax: ₹${p.professionalTax}`, `TDS: ₹${p.tds}`, `Total Deductions: ₹${p.totalDeductions}`, `NET PAYABLE: ₹${p.netSalary}`] }
      ]
    });
    pdf.download();
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14 text-xs">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2"><Users className="w-6 h-6 text-violet-600" /> HR, Payroll &amp; Duty Roster</h1>
          <p className="text-slate-500">Employees, licence expiry alerts, shift rosters, biometric CSV, leaves, PF/ESI/PT/TDS payroll &amp; payslips</p>
        </div>
        <button onClick={() => setModal('emp')} className="px-4 py-2.5 rounded-2xl bg-violet-600 text-white font-bold flex items-center gap-1 min-h-[44px]"><Plus className="w-4 h-4" /> Add Employee</button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-slate-500">Employees</p><p className="text-xl font-black">{employees.length}</p></div>
        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-amber-200"><p className="text-amber-600 font-bold flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" /> Licence Due (&le;60d)</p><p className="text-xl font-black text-amber-600">{expiringCount}</p></div>
        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200"><p className="text-emerald-600 font-bold">Payslips Run</p><p className="text-xl font-black text-emerald-600">{payslips.length}</p></div>
      </div>

      <div className="flex gap-2">
        {[['employees', 'Directory & Payroll'], ['payslips', 'Payslips (PDF)'], ['rosters', `Rosters (${rosters.length})`]].map(([k, lbl]) => (
          <button key={k} onClick={() => setTab(k)} className={`px-4 py-2 rounded-xl font-bold ${tab === k ? 'bg-violet-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'}`}>{lbl}</button>
        ))}
      </div>

      {tab === 'employees' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {employees.map((emp) => (
            <div key={emp.employeeId} className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between items-center gap-2">
              <div>
                <p className="font-bold text-sm">{emp.name} <span className="font-mono text-xs text-violet-600">({emp.employeeId})</span></p>
                <p className="text-slate-500">{emp.designation} • {emp.department} • {emp.licenceType} exp: {emp.licenceExpiry || '—'}</p>
                <p className="text-[11px] font-mono">CTC base: ₹{Number(emp.basic || 0) + Number(emp.hra || 0) + Number(emp.allowances || 0)}</p>
              </div>
              <button onClick={() => runPayroll(emp)} className="px-3 py-2 rounded-xl bg-violet-600 text-white font-bold flex items-center gap-1"><CalendarCheck className="w-3.5 h-3.5" /> Run {month}</button>
            </div>
          ))}
        </div>
      )}

      {tab === 'payslips' && (
        <div className="space-y-2">
          {payslips.map((p) => (
            <div key={p.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between items-center">
              <div><p className="font-bold">{p.employeeName} ({p.employeeId}) — {p.month}</p><p className="text-slate-500">Gross ₹{p.grossSalary} | PF ₹{p.pfEmployee} | ESI ₹{p.esiEmployee} | PT ₹{p.professionalTax} | TDS ₹{p.tds}</p></div>
              <div className="flex items-center gap-2"><span className="font-mono font-bold text-emerald-600">₹{p.netSalary}</span><button onClick={() => downloadPayslip(p)} className="px-3 py-1.5 rounded-xl border border-violet-400 text-violet-700 font-bold flex items-center gap-1"><FileDown className="w-3.5 h-3.5" /> PDF</button></div>
            </div>
          ))}
        </div>
      )}

      {tab === 'rosters' && (
        <div className="space-y-2">{rosters.map((r) => (<div key={r.id} className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between"><span>{r.employeeName} ({r.department}) — {r.date}</span><span className="font-bold">{r.shift} {r.overtimeHours > 0 ? `(+${r.overtimeHours}h OT)` : ''}</span></div>))}</div>
      )}

      <BottomSheet isOpen={modal === 'emp'} onClose={() => setModal(null)} title="Add Employee Master">
        <form onSubmit={submitEmployee} className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <input required placeholder="Employee ID *" value={empId} onChange={(e) => setEmpId(e.target.value)} className="px-3 py-2 font-mono rounded-xl border border-slate-300 bg-transparent" />
            <input required placeholder="Name *" value={name} onChange={(e) => setName(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input required placeholder="Department" value={department} onChange={(e) => setDepartment(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input required placeholder="Designation" value={designation} onChange={(e) => setDesignation(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input placeholder="Licence (NMC/Nursing/BLS)" value={licenceType} onChange={(e) => setLicenceType(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input type="date" value={licenceExpiry} onChange={(e) => setLicenceExpiry(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <label className="space-y-1"><span>Basic ₹</span><input type="number" value={basic} onChange={(e) => setBasic(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" /></label>
            <label className="space-y-1"><span>HRA ₹</span><input type="number" value={hra} onChange={(e) => setHra(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" /></label>
            <label className="space-y-1"><span>Allowances ₹</span><input type="number" value={allowances} onChange={(e) => setAllowances(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" /></label>
            <label className="space-y-1"><span>TDS %</span><input type="number" value={tdsPct} onChange={(e) => setTdsPct(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" /></label>
          </div>
          <button type="submit" className="w-full py-3 rounded-2xl bg-violet-600 text-white font-bold min-h-[44px]">Save Employee</button>
        </form>
      </BottomSheet>
    </div>
  );
};
