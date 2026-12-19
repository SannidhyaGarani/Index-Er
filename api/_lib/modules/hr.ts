import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { writeAuditLog } from '../audit';
import { parseInput } from '../schemas';

export interface PayrollInput {
  basic: number;
  hra: number;
  allowances: number;
  overtimePay?: number;
  lopDays?: number;
  daysInMonth?: number;
  tdsPct?: number;
}

export interface PayrollResult {
  grossSalary: number;
  pfEmployee: number;
  esiEmployee: number;
  professionalTax: number;
  tds: number;
  totalDeductions: number;
  netSalary: number;
}

/**
 * Indian Hospital Payroll Engine (MP / Indore statutory slabs):
 * - Gross = (Basic + HRA + Allowances) * ((daysInMonth - lopDays) / daysInMonth) + OT
 * - PF (Employee) = 12% of Basic (capped at ₹15,000 wage ceiling -> max ₹1,800)
 * - ESI (Employee) = 0.75% of Gross when Gross <= ₹21,000 (else ₹0)
 * - Professional Tax (MP): ₹0 (<= ₹18,750), ₹166 (<= ₹25,000), ₹208 (> ₹25,000)
 * - TDS: configurable percentage of Gross
 */
export function computeMonthlyPayroll(input: PayrollInput): PayrollResult {
  const dim = input.daysInMonth || 30;
  const paidDays = Math.max(0, dim - (input.lopDays || 0));
  const factor = paidDays / dim;
  const proratedBasic = input.basic * factor;
  const proratedHra = input.hra * factor;
  const proratedAllow = input.allowances * factor;
  const grossSalary = Number((proratedBasic + proratedHra + proratedAllow + (input.overtimePay || 0)).toFixed(2));

  const pfWage = Math.min(proratedBasic, 15000);
  const pfEmployee = Number((pfWage * 0.12).toFixed(2));
  const esiEmployee = grossSalary <= 21000 ? Number((grossSalary * 0.0075).toFixed(2)) : 0;
  const professionalTax = grossSalary > 25000 ? 208 : grossSalary > 18750 ? 166 : 0;
  const tds = Number((grossSalary * ((input.tdsPct || 0) / 100)).toFixed(2));
  const totalDeductions = Number((pfEmployee + esiEmployee + professionalTax + tds).toFixed(2));
  const netSalary = Number((grossSalary - totalDeductions).toFixed(2));

  return { grossSalary, pfEmployee, esiEmployee, professionalTax, tds, totalDeductions, netSalary };
}

export function isCredentialExpiringSoon(expiryIso: string, daysAhead = 60, todayIso = new Date().toISOString().slice(0, 10)): boolean {
  const diffDays = (new Date(expiryIso).getTime() - new Date(todayIso).getTime()) / 86400000;
  return diffDays <= daysAhead;
}

export function parseBiometricCsv(csvText: string): Array<{ employeeId: string; date: string; inTime: string; outTime: string }> {
  return csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.toLowerCase().startsWith('employeeid'))
    .map((line) => {
      const [employeeId, date, inTime, outTime] = line.split(',').map((s) => s.trim());
      return { employeeId, date, inTime: inTime || '09:00', outTime: outTime || '17:00' };
    })
    .filter((r) => Boolean(r.employeeId && r.date));
}

const employeeSchema = z.object({
  employeeId: z.string().trim().min(2),
  name: z.string().trim().min(2),
  department: z.string().trim().min(2),
  designation: z.string().trim().min(2),
  licenceType: z.string().trim().optional().default('None'),
  licenceNo: z.string().trim().optional().default(''),
  licenceExpiry: z.string().trim().optional().default(''),
  basic: z.number().min(0),
  hra: z.number().min(0).default(0),
  allowances: z.number().min(0).default(0),
  tdsPct: z.number().min(0).max(30).default(0),
  docsS3Ref: z.string().trim().optional().default('')
});

const rosterSchema = z.object({
  employeeId: z.string().trim().min(1),
  employeeName: z.string().trim().min(1),
  department: z.string().trim().min(1),
  date: z.string().trim().min(8),
  shift: z.enum(['Morning', 'Evening', 'Night', 'Off']),
  swapRequested: z.boolean().default(false),
  overtimeHours: z.number().min(0).max(16).default(0)
});

const leaveSchema = z.object({
  employeeId: z.string().trim().min(1),
  employeeName: z.string().trim().min(1),
  type: z.enum(['CL', 'SL', 'EL', 'LOP']),
  fromDate: z.string().trim().min(8),
  toDate: z.string().trim().min(8),
  reason: z.string().trim().min(2).max(200)
});

const payrollRunSchema = z.object({
  employeeId: z.string().trim().min(1),
  employeeName: z.string().trim().min(1),
  month: z.string().trim().min(7),
  basic: z.number().min(0),
  hra: z.number().min(0),
  allowances: z.number().min(0),
  overtimePay: z.number().min(0).default(0),
  lopDays: z.number().min(0).max(31).default(0),
  tdsPct: z.number().min(0).max(30).default(0)
});

export async function handleHrSaveEmployee(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(employeeSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection('hrEmployees').doc(data.employeeId);
  await ref.set({ ...data, status: 'active', departmentId: 'dept-hr', updatedBy: caller.uid, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  return { employeeId: data.employeeId };
}

export async function handleHrSaveRoster(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(rosterSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection('hrRosters').doc();
  await ref.set({ id: ref.id, ...data, departmentId: 'dept-hr', createdBy: caller.uid, createdAt: FieldValue.serverTimestamp() });
  return { rosterId: ref.id };
}

export async function handleHrApplyLeave(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(leaveSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection('hrLeaves').doc();
  await ref.set({ id: ref.id, ...data, status: 'pending', departmentId: 'dept-hr', createdBy: caller.uid, createdAt: FieldValue.serverTimestamp() });
  return { leaveId: ref.id };
}

export async function handleHrRunPayroll(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(payrollRunSchema, raw);
  const { adminDb } = ensureAdmin();
  const slip = computeMonthlyPayroll(data);
  const ref = adminDb.collection('hrPayslips').doc();
  await ref.set({ id: ref.id, ...data, ...slip, departmentId: 'dept-hr', generatedBy: caller.uid, createdAt: FieldValue.serverTimestamp() });

  await writeAuditLog(adminDb, {
    departmentId: 'dept-hr',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'HR_PAYSLIP_GENERATED',
    entity: 'hrPayslips',
    entityId: ref.id,
    requestId: ctx.requestId,
    details: `${data.employeeId} (${data.month}) Net ₹${slip.netSalary}`
  });

  return { payslipId: ref.id, ...slip };
}
