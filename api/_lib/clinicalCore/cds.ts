import { DRUG_INTERACTION_RULES, DRUG_MASTER, LAB_TEST_MASTER, type DrugInteractionRule } from './masters';

export interface SafetyAlert {
  type: 'ALLERGY' | 'DUPLICATE_ORDER' | 'DRUG_INTERACTION' | 'DOSE_RANGE' | 'CRITICAL_VALUE';
  severity: 'HIGH' | 'MODERATE';
  message: string;
  item?: string;
}

export interface OrderSafetyInput {
  allergies: string[];
  activeDrugNames: string[];
  activeOrderNames: string[];
  newDrugs: Array<{ name: string; doseMg?: number; frequencyPerDay?: number; drugId?: string }>;
  newOrders?: string[];
  customInteractions?: DrugInteractionRule[];
}

function findDrugMeta(name: string, drugId?: string) {
  const n = name.toLowerCase();
  return DRUG_MASTER.find(
    (d) => (drugId && d.id === drugId) || n.includes(d.generic.toLowerCase()) || n.includes(d.brand.toLowerCase())
  );
}

/**
 * Pure Order-Time Clinical Decision Support (CDS) checker.
 * Evaluates allergy conflicts, duplicate orders/drugs, drug-drug interactions,
 * and single/daily dose range limits.
 */
export function checkOrderSafety(input: OrderSafetyInput): SafetyAlert[] {
  const alerts: SafetyAlert[] = [];
  const normAllergies = (input.allergies || [])
    .map((a) => a.toLowerCase().trim())
    .filter((a) => a && !a.includes('no known') && a !== 'none');

  const rules = [...DRUG_INTERACTION_RULES, ...(input.customInteractions || [])];
  const existingDrugs = (input.activeDrugNames || []).map((n) => ({
    name: n,
    meta: findDrugMeta(n)
  }));
  const seenNewDrugs: Array<{ name: string; meta: ReturnType<typeof findDrugMeta> }> = [];

  for (const nd of input.newDrugs || []) {
    const meta = findDrugMeta(nd.name, nd.drugId);
    const nLower = nd.name.toLowerCase();

    // 1. Allergy check (name + drug class)
    for (const al of normAllergies) {
      if (
        nLower.includes(al) ||
        (meta && (meta.generic.toLowerCase().includes(al) || meta.drugClass.toLowerCase().includes(al)))
      ) {
        alerts.push({
          type: 'ALLERGY',
          severity: 'HIGH',
          item: nd.name,
          message: `Allergy Alert: Patient has documented allergy "${al}" matching "${nd.name}"${meta ? ` (${meta.drugClass})` : ''}.`
        });
      }
    }

    // 2. Duplicate drug check
    const dupExisting = existingDrugs.find(
      (ed) =>
        ed.name.toLowerCase() === nLower ||
        (meta && ed.meta && ed.meta.id === meta.id)
    );
    if (dupExisting) {
      alerts.push({
        type: 'DUPLICATE_ORDER',
        severity: 'MODERATE',
        item: nd.name,
        message: `Duplicate Drug Alert: "${nd.name}" is already active on the patient chart.`
      });
    }

    // 3. Dose-range warning
    if (meta && typeof nd.doseMg === 'number' && nd.doseMg > 0) {
      if (meta.maxSingleDoseMg && nd.doseMg > meta.maxSingleDoseMg) {
        alerts.push({
          type: 'DOSE_RANGE',
          severity: 'HIGH',
          item: nd.name,
          message: `Single Dose Warning: ${nd.name} ${nd.doseMg} mg exceeds max single dose (${meta.maxSingleDoseMg} mg).`
        });
      }
      if (meta.maxDailyDoseMg && nd.frequencyPerDay && nd.doseMg * nd.frequencyPerDay > meta.maxDailyDoseMg) {
        alerts.push({
          type: 'DOSE_RANGE',
          severity: 'HIGH',
          item: nd.name,
          message: `Daily Dose Warning: ${nd.name} total ${nd.doseMg * nd.frequencyPerDay} mg/day exceeds max (${meta.maxDailyDoseMg} mg/day).`
        });
      }
    }

    // 4. Drug-drug interaction check against existing & co-prescribed drugs
    const compareList = [...existingDrugs, ...seenNewDrugs];
    for (const other of compareList) {
      for (const rule of rules) {
        const aMatchesNew =
          nLower.includes(rule.classOrDrugA.toLowerCase()) ||
          meta?.drugClass.toLowerCase() === rule.classOrDrugA.toLowerCase() ||
          meta?.generic.toLowerCase().includes(rule.classOrDrugA.toLowerCase());
        const bMatchesOther =
          other.name.toLowerCase().includes(rule.classOrDrugB.toLowerCase()) ||
          other.meta?.drugClass.toLowerCase() === rule.classOrDrugB.toLowerCase() ||
          other.meta?.generic.toLowerCase().includes(rule.classOrDrugB.toLowerCase());
        const bMatchesNew =
          nLower.includes(rule.classOrDrugB.toLowerCase()) ||
          meta?.drugClass.toLowerCase() === rule.classOrDrugB.toLowerCase() ||
          meta?.generic.toLowerCase().includes(rule.classOrDrugB.toLowerCase());
        const aMatchesOther =
          other.name.toLowerCase().includes(rule.classOrDrugA.toLowerCase()) ||
          other.meta?.drugClass.toLowerCase() === rule.classOrDrugA.toLowerCase() ||
          other.meta?.generic.toLowerCase().includes(rule.classOrDrugA.toLowerCase());

        if ((aMatchesNew && bMatchesOther) || (bMatchesNew && aMatchesOther)) {
          alerts.push({
            type: 'DRUG_INTERACTION',
            severity: rule.severity,
            item: `${nd.name} + ${other.name}`,
            message: `Interaction (${rule.severity}): ${nd.name} + ${other.name} — ${rule.message}`
          });
        }
      }
    }

    seenNewDrugs.push({ name: nd.name, meta });
  }

  // 5. Duplicate lab/radiology order check
  const existingOrdersLower = new Set((input.activeOrderNames || []).map((o) => o.toLowerCase().trim()));
  for (const ord of input.newOrders || []) {
    if (existingOrdersLower.has(ord.toLowerCase().trim())) {
      alerts.push({
        type: 'DUPLICATE_ORDER',
        severity: 'MODERATE',
        item: ord,
        message: `Duplicate Order Alert: "${ord}" is already pending/active today.`
      });
    }
  }

  return alerts;
}

export interface LabEvaluation {
  flag: 'NORMAL' | 'LOW' | 'HIGH' | 'CRITICAL_LOW' | 'CRITICAL_HIGH';
  refLow?: number;
  refHigh?: number;
  unit?: string;
}

export function evaluateLabValue(params: {
  testCode: string;
  numericValue: number;
  sex?: 'Male' | 'Female' | 'Other';
  age?: number;
}): LabEvaluation {
  const test = LAB_TEST_MASTER.find((t) => t.code === params.testCode);
  if (!test || test.refRanges.length === 0) return { flag: 'NORMAL' };

  const match =
    test.refRanges.find(
      (r) =>
        (!r.sex || r.sex === 'Any' || r.sex === params.sex) &&
        (r.minAge === undefined || (params.age ?? 30) >= r.minAge) &&
        (r.maxAge === undefined || (params.age ?? 30) <= r.maxAge)
    ) || test.refRanges[0];

  const v = params.numericValue;
  if (match.criticalLow !== undefined && v <= match.criticalLow) {
    return { flag: 'CRITICAL_LOW', refLow: match.low, refHigh: match.high, unit: test.unit };
  }
  if (match.criticalHigh !== undefined && v >= match.criticalHigh) {
    return { flag: 'CRITICAL_HIGH', refLow: match.low, refHigh: match.high, unit: test.unit };
  }
  if (v < match.low) return { flag: 'LOW', refLow: match.low, refHigh: match.high, unit: test.unit };
  if (v > match.high) return { flag: 'HIGH', refLow: match.low, refHigh: match.high, unit: test.unit };
  return { flag: 'NORMAL', refLow: match.low, refHigh: match.high, unit: test.unit };
}
