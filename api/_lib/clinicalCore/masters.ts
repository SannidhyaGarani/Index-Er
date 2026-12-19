export interface Icd10Entry {
  code: string;
  title: string;
  category: string;
}

export interface DrugMasterEntry {
  id: string;
  generic: string;
  brand: string;
  strength: string;
  form: 'Tablet' | 'Capsule' | 'Injection' | 'Syrup' | 'Inhaler' | 'IV Fluid' | 'Drops' | 'Ointment';
  route: string;
  drugClass: string;
  maxSingleDoseMg?: number;
  maxDailyDoseMg?: number;
  scheduleH1?: boolean;
  narcotic?: boolean;
  unitPrice: number;
  gstPct: 0 | 5 | 12 | 18;
  reorderLevel: number;
}

export interface DrugInteractionRule {
  id: string;
  classOrDrugA: string;
  classOrDrugB: string;
  severity: 'HIGH' | 'MODERATE';
  message: string;
}

export interface LabTestMasterEntry {
  code: string; // LOINC-style code
  name: string;
  department: 'Pathology' | 'Biochemistry' | 'Microbiology' | 'Haematology';
  sampleType: string;
  container: string;
  price: number;
  tatMinutes: number;
  unit: string;
  refRanges: Array<{
    sex?: 'Male' | 'Female' | 'Any';
    minAge?: number;
    maxAge?: number;
    low: number;
    high: number;
    criticalLow?: number;
    criticalHigh?: number;
  }>;
}

export const ICD10_MASTER: Icd10Entry[] = [
  { code: 'I21.9', title: 'Acute myocardial infarction, unspecified', category: 'Cardiology' },
  { code: 'I10', title: 'Essential (primary) hypertension', category: 'Medicine' },
  { code: 'E11.9', title: 'Type 2 diabetes mellitus without complications', category: 'Medicine' },
  { code: 'J18.9', title: 'Pneumonia, unspecified organism', category: 'Pulmonology' },
  { code: 'J45.901', title: 'Unspecified asthma with (acute) exacerbation', category: 'Pulmonology' },
  { code: 'A90', title: 'Dengue fever [classical dengue]', category: 'Infectious' },
  { code: 'A09', title: 'Infectious gastroenteritis and colitis', category: 'Gastro' },
  { code: 'I63.9', title: 'Cerebral infarction, unspecified (Acute Stroke)', category: 'Neurology' },
  { code: 'R56.9', title: 'Unspecified convulsions / seizure', category: 'Neurology' },
  { code: 'N39.0', title: 'Urinary tract infection, site not specified', category: 'Urology' },
  { code: 'K35.80', title: 'Acute appendicitis', category: 'Surgery' },
  { code: 'K80.20', title: 'Calculus of gallbladder without cholecystitis', category: 'Surgery' },
  { code: 'S72.00', title: 'Fracture of neck of femur', category: 'Orthopaedics' },
  { code: 'T14.9', title: 'Polytrauma / injury, unspecified', category: 'Emergency' },
  { code: 'T63.0', title: 'Toxic effect of snake venom', category: 'Emergency' },
  { code: 'O80', title: 'Encounter for full-term uncomplicated delivery', category: 'Obstetrics' },
  { code: 'O44.1', title: 'Placenta praevia with haemorrhage', category: 'Obstetrics' },
  { code: 'P07.3', title: 'Preterm newborn', category: 'Paediatrics' },
  { code: 'R50.9', title: 'Fever, unspecified', category: 'General' },
  { code: 'R10.9', title: 'Unspecified abdominal pain', category: 'General' }
];

export const DRUG_MASTER: DrugMasterEntry[] = [
  { id: 'drug-para-500', generic: 'Paracetamol', brand: 'Crocin / Dolo', strength: '500 mg', form: 'Tablet', route: 'PO', drugClass: 'Analgesic', maxSingleDoseMg: 1000, maxDailyDoseMg: 4000, unitPrice: 2.5, gstPct: 12, reorderLevel: 500 },
  { id: 'drug-amox-625', generic: 'Amoxicillin + Clavulanate', brand: 'Augmentin', strength: '625 mg', form: 'Tablet', route: 'PO', drugClass: 'Penicillin', maxSingleDoseMg: 1000, maxDailyDoseMg: 3000, scheduleH1: true, unitPrice: 22, gstPct: 12, reorderLevel: 200 },
  { id: 'drug-ceftr-1g', generic: 'Ceftriaxone', brand: 'Monocef', strength: '1 g', form: 'Injection', route: 'IV', drugClass: 'Cephalosporin', maxSingleDoseMg: 2000, maxDailyDoseMg: 4000, scheduleH1: true, unitPrice: 68, gstPct: 12, reorderLevel: 150 },
  { id: 'drug-azith-500', generic: 'Azithromycin', brand: 'Azee', strength: '500 mg', form: 'Tablet', route: 'PO', drugClass: 'Macrolide', maxSingleDoseMg: 500, maxDailyDoseMg: 500, scheduleH1: true, unitPrice: 25, gstPct: 12, reorderLevel: 150 },
  { id: 'drug-panto-40', generic: 'Pantoprazole', brand: 'Pan 40', strength: '40 mg', form: 'Tablet', route: 'PO', drugClass: 'PPI', maxSingleDoseMg: 80, maxDailyDoseMg: 160, unitPrice: 12, gstPct: 12, reorderLevel: 300 },
  { id: 'drug-asp-150', generic: 'Aspirin', brand: 'Ecosprin', strength: '150 mg', form: 'Tablet', route: 'PO', drugClass: 'Antiplatelet', maxSingleDoseMg: 325, maxDailyDoseMg: 600, unitPrice: 1.5, gstPct: 12, reorderLevel: 400 },
  { id: 'drug-clopi-75', generic: 'Clopidogrel', brand: 'Plavix', strength: '75 mg', form: 'Tablet', route: 'PO', drugClass: 'Antiplatelet', maxSingleDoseMg: 300, maxDailyDoseMg: 300, unitPrice: 14, gstPct: 12, reorderLevel: 200 },
  { id: 'drug-warf-5', generic: 'Warfarin', brand: 'Warf', strength: '5 mg', form: 'Tablet', route: 'PO', drugClass: 'Anticoagulant', maxSingleDoseMg: 10, maxDailyDoseMg: 15, unitPrice: 6, gstPct: 12, reorderLevel: 100 },
  { id: 'drug-ibu-400', generic: 'Ibuprofen', brand: 'Brufen', strength: '400 mg', form: 'Tablet', route: 'PO', drugClass: 'NSAID', maxSingleDoseMg: 800, maxDailyDoseMg: 2400, unitPrice: 3, gstPct: 12, reorderLevel: 300 },
  { id: 'drug-diclo-75', generic: 'Diclofenac', brand: 'Voveran', strength: '75 mg', form: 'Injection', route: 'IM', drugClass: 'NSAID', maxSingleDoseMg: 75, maxDailyDoseMg: 150, unitPrice: 18, gstPct: 12, reorderLevel: 120 },
  { id: 'drug-morph-10', generic: 'Morphine Sulfate', brand: 'Vermor', strength: '10 mg', form: 'Injection', route: 'IV', drugClass: 'Opioid', maxSingleDoseMg: 15, maxDailyDoseMg: 60, narcotic: true, unitPrice: 95, gstPct: 12, reorderLevel: 30 },
  { id: 'drug-fent-50', generic: 'Fentanyl', brand: 'Fendrop', strength: '50 mcg/mL', form: 'Injection', route: 'IV', drugClass: 'Opioid', narcotic: true, unitPrice: 110, gstPct: 12, reorderLevel: 40 },
  { id: 'drug-metf-500', generic: 'Metformin', brand: 'Glycomet', strength: '500 mg', form: 'Tablet', route: 'PO', drugClass: 'Biguanide', maxSingleDoseMg: 1000, maxDailyDoseMg: 2550, unitPrice: 3.5, gstPct: 12, reorderLevel: 350 },
  { id: 'drug-amlo-5', generic: 'Amlodipine', brand: 'Amlong', strength: '5 mg', form: 'Tablet', route: 'PO', drugClass: 'CCB', maxSingleDoseMg: 10, maxDailyDoseMg: 10, unitPrice: 4, gstPct: 12, reorderLevel: 250 },
  { id: 'drug-ins-reg', generic: 'Insulin Regular', brand: 'Human Actrapid', strength: '40 IU/mL', form: 'Injection', route: 'SC', drugClass: 'Insulin', unitPrice: 165, gstPct: 5, reorderLevel: 40 },
  { id: 'drug-salb-inh', generic: 'Salbutamol', brand: 'Asthalin', strength: '100 mcg', form: 'Inhaler', route: 'Inhaled', drugClass: 'Beta2Agonist', unitPrice: 140, gstPct: 12, reorderLevel: 60 },
  { id: 'drug-ns-500', generic: 'Normal Saline 0.9%', brand: 'NS', strength: '500 mL', form: 'IV Fluid', route: 'IV', drugClass: 'Crystalloid', unitPrice: 38, gstPct: 5, reorderLevel: 200 },
  { id: 'drug-onda-4', generic: 'Ondansetron', brand: 'Emeset', strength: '4 mg', form: 'Injection', route: 'IV', drugClass: 'Antiemetic', maxSingleDoseMg: 8, maxDailyDoseMg: 24, unitPrice: 24, gstPct: 12, reorderLevel: 150 }
];

export const DRUG_INTERACTION_RULES: DrugInteractionRule[] = [
  {
    id: 'ddi-1',
    classOrDrugA: 'Anticoagulant',
    classOrDrugB: 'NSAID',
    severity: 'HIGH',
    message: 'Concurrent Anticoagulant + NSAID significantly increases major GI/systemic bleeding risk.'
  },
  {
    id: 'ddi-2',
    classOrDrugA: 'Anticoagulant',
    classOrDrugB: 'Antiplatelet',
    severity: 'HIGH',
    message: 'Warfarin/Anticoagulant + Antiplatelet increases bleeding risk; monitor INR closely.'
  },
  {
    id: 'ddi-3',
    classOrDrugA: 'Aspirin',
    classOrDrugB: 'Ibuprofen',
    severity: 'MODERATE',
    message: 'Ibuprofen may reduce antiplatelet cardioprotection of Aspirin and raise GI bleed risk.'
  },
  {
    id: 'ddi-4',
    classOrDrugA: 'Penicillin',
    classOrDrugB: 'Methotrexate',
    severity: 'HIGH',
    message: 'Penicillins may reduce Methotrexate clearance leading to toxicity.'
  },
  {
    id: 'ddi-5',
    classOrDrugA: 'Opioid',
    classOrDrugB: 'Benzodiazepine',
    severity: 'HIGH',
    message: 'Concurrent Opioid + Benzodiazepine risks severe respiratory depression.'
  },
  {
    id: 'ddi-6',
    classOrDrugA: 'NSAID',
    classOrDrugB: 'NSAID',
    severity: 'HIGH',
    message: 'Duplicate NSAID therapy increases renal and GI toxicity.'
  }
];

export const LAB_TEST_MASTER: LabTestMasterEntry[] = [
  {
    code: 'LOINC-718-7',
    name: 'Haemoglobin (Hb)',
    department: 'Haematology',
    sampleType: 'Whole Blood (EDTA)',
    container: 'Lavender Top',
    price: 150,
    tatMinutes: 45,
    unit: 'g/dL',
    refRanges: [
      { sex: 'Male', minAge: 18, maxAge: 130, low: 13.0, high: 17.5, criticalLow: 7.0, criticalHigh: 20.0 },
      { sex: 'Female', minAge: 18, maxAge: 130, low: 12.0, high: 15.5, criticalLow: 7.0, criticalHigh: 19.0 },
      { sex: 'Any', minAge: 0, maxAge: 17, low: 11.0, high: 14.5, criticalLow: 7.0, criticalHigh: 19.0 }
    ]
  },
  {
    code: 'LOINC-6690-2',
    name: 'Total Leucocyte Count (TLC)',
    department: 'Haematology',
    sampleType: 'Whole Blood (EDTA)',
    container: 'Lavender Top',
    price: 200,
    tatMinutes: 45,
    unit: 'x10^3/uL',
    refRanges: [{ sex: 'Any', low: 4.0, high: 11.0, criticalLow: 1.5, criticalHigh: 30.0 }]
  },
  {
    code: 'LOINC-777-3',
    name: 'Platelet Count',
    department: 'Haematology',
    sampleType: 'Whole Blood (EDTA)',
    container: 'Lavender Top',
    price: 200,
    tatMinutes: 45,
    unit: 'x10^3/uL',
    refRanges: [{ sex: 'Any', low: 150, high: 450, criticalLow: 20, criticalHigh: 1000 }]
  },
  {
    code: 'LOINC-2345-7',
    name: 'Random Blood Sugar (RBS)',
    department: 'Biochemistry',
    sampleType: 'Plasma (Fluoride)',
    container: 'Grey Top',
    price: 120,
    tatMinutes: 30,
    unit: 'mg/dL',
    refRanges: [{ sex: 'Any', low: 70, high: 140, criticalLow: 50, criticalHigh: 450 }]
  },
  {
    code: 'LOINC-2160-0',
    name: 'Serum Creatinine',
    department: 'Biochemistry',
    sampleType: 'Serum',
    container: 'Red/SST Top',
    price: 250,
    tatMinutes: 60,
    unit: 'mg/dL',
    refRanges: [
      { sex: 'Male', low: 0.7, high: 1.3, criticalHigh: 5.0 },
      { sex: 'Female', low: 0.6, high: 1.1, criticalHigh: 5.0 }
    ]
  },
  {
    code: 'LOINC-2823-3',
    name: 'Serum Potassium (K+)',
    department: 'Biochemistry',
    sampleType: 'Serum',
    container: 'Red/SST Top',
    price: 280,
    tatMinutes: 45,
    unit: 'mEq/L',
    refRanges: [{ sex: 'Any', low: 3.5, high: 5.1, criticalLow: 2.5, criticalHigh: 6.2 }]
  },
  {
    code: 'LOINC-2951-2',
    name: 'Serum Sodium (Na+)',
    department: 'Biochemistry',
    sampleType: 'Serum',
    container: 'Red/SST Top',
    price: 280,
    tatMinutes: 45,
    unit: 'mEq/L',
    refRanges: [{ sex: 'Any', low: 135, high: 145, criticalLow: 120, criticalHigh: 160 }]
  },
  {
    code: 'LOINC-6598-7',
    name: 'Troponin-I (High Sensitivity)',
    department: 'Biochemistry',
    sampleType: 'Serum / Plasma',
    container: 'SST / Heparin',
    price: 950,
    tatMinutes: 40,
    unit: 'ng/L',
    refRanges: [{ sex: 'Any', low: 0, high: 19, criticalHigh: 100 }]
  },
  {
    code: 'LOINC-630-4',
    name: 'Urine Culture & Sensitivity',
    department: 'Microbiology',
    sampleType: 'Midstream Urine',
    container: 'Sterile Container',
    price: 650,
    tatMinutes: 2880,
    unit: 'Qualitative',
    refRanges: [{ sex: 'Any', low: 0, high: 0 }]
  },
  {
    code: 'LOINC-600-7',
    name: 'Blood Culture & Sensitivity',
    department: 'Microbiology',
    sampleType: 'Whole Blood',
    container: 'BacT/ALERT Bottle',
    price: 1100,
    tatMinutes: 4320,
    unit: 'Qualitative',
    refRanges: [{ sex: 'Any', low: 0, high: 0 }]
  }
];
