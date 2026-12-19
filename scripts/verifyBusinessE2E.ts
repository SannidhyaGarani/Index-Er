/**
 * Scripted Acceptance Verification for Business, Administrative & Facility Modules
 * (In-Memory Simulation — live Firestore rules verification requires Java 11+ emulator).
 */
import assert from 'node:assert/strict';
import { DESIGNATION_PERMISSION_TEMPLATES, isNonClinicalDepartment } from '../api/_lib/permissions';
import { getVisibleModulesForUser } from '../src/data/moduleRegistry';
import { computeBillTotals } from '../api/_lib/modules/billing';
import { computeSettlementReconciliation } from '../api/_lib/modules/tpa';
import { canFreeBedAfterCleaning } from '../api/_lib/modules/facility';
import { aggregateRevenueBySource, computeCampaignMetrics } from '../api/_lib/modules/marketing';
import { computeMonthlyPayroll } from '../api/_lib/modules/hr';
import { FIFTEEN_ACCEPTANCE_USERS } from './seedBusinessLogins';

async function main() {
  console.log('=== IndexHMS Business, Admin & Facility Acceptance Verification (Simulation) ===');

  // 1. All 15 acceptance logins: sidebar visibility & zero clinical notes access
  console.log('\n[1/4] 15 Acceptance Personas — Sidebar & Clinical-Note Block Proof:');
  for (const u of FIFTEEN_ACCEPTANCE_USERS) {
    const permissions = DESIGNATION_PERMISSION_TEMPLATES[u.designation] || [];
    assert.equal(isNonClinicalDepartment(u.departmentId), true, `${u.designation} must be non-clinical`);
    assert.equal(permissions.includes('patient.chart.view'), false, `${u.designation} must NOT hold patient.chart.view`);
    assert.equal(permissions.includes('notes.add'), false, `${u.designation} must NOT hold notes.add`);
    const sidebar = getVisibleModulesForUser({ role: u.role, departmentId: u.departmentId, permissions }).map((m) => m.to);
    assert.equal(sidebar.includes('/patients'), false, `${u.designation} sidebar must exclude ER chart`);
    assert.equal(sidebar.includes('/ipd'), false, `${u.designation} sidebar must exclude IPD clinical notes`);
    console.log(`  - ${u.designation.padEnd(24)} | dept=${u.departmentId.padEnd(15)} | sidebar=${sidebar.join(', ')}`);
  }

  // 2. End-to-end financial + TPA + Discharge -> Housekeeping bed-free scenario
  console.log('\n[2/4] Patient -> OPD Bill -> Admit -> Lab/Rx/OT Charges -> TPA Pre-Auth -> Discharge/HK -> Claim Settle:');
  const opdBill = computeBillTotals({ lines: [{ item: 'OPD Consultation', qty: 1, unitPrice: 600, gstPct: 0 }] });
  assert.equal(opdBill.netTotal, 600);

  const accrued = [
    { item: 'Bed Days (2d)', qty: 2, unitPrice: 2500, gstPct: 0 },
    { item: 'Lab: Troponin-I', qty: 1, unitPrice: 950, gstPct: 0 },
    { item: 'Pharmacy: Ceftriaxone x4', qty: 4, unitPrice: 76.16, gstPct: 0 },
    { item: 'OT Implant: Mesh', qty: 1, unitPrice: 12000, gstPct: 5 }
  ];
  const finalBill = computeBillTotals({ lines: accrued, discountPct: 0, advancePaid: 5000 });
  assert.equal(finalBill.grossSubtotal, 18254.64);
  assert.equal(finalBill.gstAmount, 600);
  assert.equal(finalBill.netTotal, 18854.64);
  assert.equal(finalBill.balanceDue, 13854.64);

  // Discharge moves bed -> cleaning; ONLY closing housekeeping task frees bed -> available
  assert.equal(canFreeBedAfterCleaning('cleaning', false), false);
  assert.equal(canFreeBedAfterCleaning('cleaning', true), true);

  // TPA settlement reconciliation
  const recon = computeSettlementReconciliation({ claimedAmount: finalBill.netTotal, settledAmount: 16500, tdsDeducted: 1500, disallowedAmount: 354.64 });
  assert.equal(recon.shortPayment, 500);
  console.log(`  OK — OPD ₹${opdBill.netTotal}, IPD Final ₹${finalBill.netTotal}, HK bed freed=true, TPA short payment=₹${recon.shortPayment}`);

  // 3. Marketing campaign CPL & revenue per source
  console.log('\n[3/4] Marketing Campaign CPL & Revenue per Source:');
  const campMetrics = computeCampaignMetrics({ budget: 60000, leadsCount: 150, convertedCount: 30, revenueGenerated: 450000 });
  assert.deepEqual(campMetrics, { costPerLead: 400, conversionRatePct: 20, roiPct: 650 });
  const revBySource = aggregateRevenueBySource([
    { source: 'Google Ads', stage: 'converted', estimatedRevenue: 250000 },
    { source: 'Health Camp', stage: 'converted', estimatedRevenue: 200000 },
    { source: 'Google Ads', stage: 'lost', estimatedRevenue: 90000 }
  ]);
  assert.deepEqual(revBySource, { 'Google Ads': 250000, 'Health Camp': 200000 });
  console.log(`  OK — CPL=₹${campMetrics.costPerLead}, Conv=${campMetrics.conversionRatePct}%, RevBySource=${JSON.stringify(revBySource)}`);

  // 4. Payroll exact check for 5 sample employees
  console.log('\n[4/4] Payroll Verification (5 Sample Employees):');
  const payrollSamples = [
    computeMonthlyPayroll({ basic: 10000, hra: 4000, allowances: 2000 }).netSalary,
    computeMonthlyPayroll({ basic: 12000, hra: 5000, allowances: 3000 }).netSalary,
    computeMonthlyPayroll({ basic: 20000, hra: 8000, allowances: 4000 }).netSalary,
    computeMonthlyPayroll({ basic: 15000, hra: 6000, allowances: 3000, lopDays: 3, overtimePay: 1000 }).netSalary,
    computeMonthlyPayroll({ basic: 80000, hra: 30000, allowances: 40000, tdsPct: 10 }).netSalary
  ];
  assert.deepEqual(payrollSamples, [14680, 18244, 29992, 20814, 132992]);
  console.log(`  OK — Net salaries match manual calc: ${payrollSamples.join(', ')}`);
  console.log('\n=== ALL ACCEPTANCE CHECKS PASSED (Simulation Mode) ===');
}

main().catch((err) => {
  console.error('Acceptance Verification FAILED:', err);
  process.exit(1);
});
