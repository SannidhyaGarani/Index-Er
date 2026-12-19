/**
 * Emulator-only seed script containing realistic Indian ER clinical data for
 * Index Superspeciality Hospital, Indore.
 *
 * Refuses to run unless Firebase Emulator hosts are set.
 * Usage:
 *   npx tsx scripts/seed.ts
 */
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';

process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  throw new Error('Seed script is restricted to the Firebase Emulator Suite.');
}

const projectId = process.env.FIREBASE_PROJECT_ID || 'demo-index-er-hms';

if (getApps().length === 0) {
  initializeApp({ projectId });
}

const auth = getAuth();
const db = getFirestore();

const DEPARTMENTS = [
  { id: 'dept-er', name: 'Emergency & Trauma Medicine', code: 'ER', hodUid: 'staff-1', hodName: 'Dr. Deepak Sharma, MD', hodEmail: 'deepak.sharma@indexhospital.org', hodMobile: '+91 98260 12345', totalBeds: 28, floor: 'Ground Floor - East Wing' },
  { id: 'dept-ortho', name: 'Orthopaedics & Traumatology', code: 'ORTHO', hodUid: null, hodName: 'Dr. Suresh Chandran, MS (Ortho)', hodEmail: 'suresh.c@indexhospital.org', hodMobile: '+91 98202 34567', totalBeds: 50, floor: '2nd Floor - Block B' },
  { id: 'dept-med', name: 'General Medicine & Critical Care', code: 'MED', hodUid: null, hodName: 'Dr. Arvind Swaminathan, MD, DM', hodEmail: 'arvind.s@indexhospital.org', hodMobile: '+91 98303 45678', totalBeds: 60, floor: '3rd Floor - Main Tower' },
  { id: 'dept-surg', name: 'General & Laparoscopic Surgery', code: 'SURG', hodUid: null, hodName: 'Dr. Meenakshi Sundaram, MS, MCh', hodEmail: 'meenakshi.s@indexhospital.org', hodMobile: '+91 98404 56789', totalBeds: 45, floor: '4th Floor - OT Complex' },
  { id: 'dept-paeds', name: 'Paediatrics & Neonatology', code: 'PAEDS', hodUid: null, hodName: 'Dr. Kavita Narang, MD (Paeds)', hodEmail: 'kavita.n@indexhospital.org', hodMobile: '+91 98505 67890', totalBeds: 35, floor: '1st Floor - Mother & Child Wing' },
  { id: 'dept-cardio', name: 'Cardiology & Cath Lab', code: 'CARDIO', hodUid: null, hodName: 'Dr. Bhaskar Mukherjee, MD, DM', hodEmail: 'bhaskar.m@indexhospital.org', hodMobile: '+91 98606 78901', totalBeds: 40, floor: '5th Floor - Heart Centre' },
  { id: 'dept-obgyn', name: 'Obstetrics & Gynaecology', code: 'OBGYN', hodUid: null, hodName: 'Dr. Ritu Agarwal, MD, DGO', hodEmail: 'ritu.a@indexhospital.org', hodMobile: '+91 98707 89012', totalBeds: 38, floor: '1st Floor - West Wing' },
  { id: 'dept-opht', name: 'Ophthalmology', code: 'OPHTH', hodUid: null, hodName: 'Dr. Deepak Talwar, MS (Opht)', hodEmail: 'deepak.t@indexhospital.org', hodMobile: '+91 98808 90123', totalBeds: 20, floor: 'Ground Floor - OPD Wing' }
];

const USERS = [
  { uid: 'user-super', name: 'Dr. Suresh Kumar', email: 'superadmin@indexhospital.org', mobile: '+91 98260 00001', role: 'superAdmin', designation: 'Super Admin', qualification: 'Medical Superintendent', departmentId: 'ALL', shift: 'All', active: true },
  { uid: 'staff-1', name: 'Dr. Deepak Sharma', email: 'deepak.sharma@indexhospital.org', mobile: '+91 98260 12345', role: 'hod', designation: 'HOD', qualification: 'MD (Emergency Medicine), FACEM - HOD', departmentId: 'dept-er', shift: 'Morning', active: true },
  { uid: 'staff-2', name: 'Dr. Ananya Sen', email: 'ananya.sen@indexhospital.org', mobile: '+91 98111 45678', role: 'staff', designation: 'PG', qualification: 'MBBS, Senior PG-3 (ER)', departmentId: 'dept-er', shift: 'Night', active: true },
  { uid: 'staff-3', name: 'Dr. Rohan Gupta', email: 'rohan.gupta@indexhospital.org', mobile: '+91 98122 34567', role: 'staff', designation: 'PG', qualification: 'MBBS, PG-2 (Emergency)', departmentId: 'dept-er', shift: 'Night', active: true },
  { uid: 'staff-4', name: 'Dr. Priya Nair', email: 'priya.nair@indexhospital.org', mobile: '+91 98133 98765', role: 'staff', designation: 'PG', qualification: 'MBBS, PG-2 (Emergency)', departmentId: 'dept-er', shift: 'Morning', active: true },
  { uid: 'staff-5', name: 'Dr. Amit Deshmukh', email: 'amit.deshmukh@indexhospital.org', mobile: '+91 98144 56789', role: 'staff', designation: 'PG', qualification: 'MBBS, PG-1 (ER Trainee)', departmentId: 'dept-er', shift: 'Evening', active: true },
  { uid: 'staff-6', name: 'Dr. Sneha Kulkarni', email: 'sneha.kulkarni@indexhospital.org', mobile: '+91 98155 67890', role: 'staff', designation: 'PG', qualification: 'MBBS, PG-1 (ER Trainee)', departmentId: 'dept-er', shift: 'Evening', active: true },
  { uid: 'staff-7', name: 'Sister Mary Thomas', email: 'mary.thomas@indexhospital.org', mobile: '+91 98166 12345', role: 'staff', designation: 'Staff Nurse', qualification: 'B.Sc Nursing, Head Triage Nurse', departmentId: 'dept-er', shift: 'Night', active: true },
  { uid: 'staff-8', name: 'Nurse Vikram Singh', email: 'vikram.singh@indexhospital.org', mobile: '+91 98177 23456', role: 'staff', designation: 'Staff Nurse', qualification: 'GNM, Emergency Care Nurse', departmentId: 'dept-er', shift: 'Night', active: true },
  { uid: 'staff-9', name: 'Dr. Rajesh Iyer', email: 'rajesh.iyer@indexhospital.org', mobile: '+91 98188 34567', role: 'staff', designation: 'Consultant', qualification: 'MS (General Surgery), Trauma Consultant', departmentId: 'dept-er', shift: 'Morning', active: false },
  { uid: 'staff-10', name: 'Sister Sunita Patel', email: 'sunita.patel@indexhospital.org', mobile: '+91 98199 45678', role: 'staff', designation: 'Staff Nurse', qualification: 'B.Sc Nursing, Observation Ward', departmentId: 'dept-er', shift: 'Morning', active: true }
];

const BEDS = [
  { id: 'resus-1', label: 'Resus-1', area: 'Resus', patientId: 'p-01', patientName: 'Kamla Bai', triage: 'Red' },
  { id: 'resus-2', label: 'Resus-2', area: 'Resus', patientId: 'p-02', patientName: 'Gurpreet Singh', triage: 'Red' },
  { id: 'resus-3', label: 'Resus-3', area: 'Resus', patientId: 'p-03', patientName: 'Ravi Kumar', triage: 'Red' },
  { id: 'resus-4', label: 'Resus-4', area: 'Resus', patientId: null, patientName: null, triage: null },
  { id: 'red-1', label: 'Red-1', area: 'Red Zone', patientId: 'p-04', patientName: 'Mohd. Azhar', triage: 'Red' },
  { id: 'red-2', label: 'Red-2', area: 'Red Zone', patientId: 'p-05', patientName: 'Sunita Devi', triage: 'Orange' },
  { id: 'red-3', label: 'Red-3', area: 'Red Zone', patientId: 'p-06', patientName: 'Vikas Mehra', triage: 'Orange' },
  { id: 'red-4', label: 'Red-4', area: 'Red Zone', patientId: 'p-07', patientName: 'Subhash Yadav', triage: 'Orange' },
  { id: 'red-5', label: 'Red-5', area: 'Red Zone', patientId: null, patientName: null, triage: null },
  { id: 'red-6', label: 'Red-6', area: 'Red Zone', patientId: null, patientName: null, triage: null, status: 'Cleaning' },
  { id: 'yellow-1', label: 'Yellow-1', area: 'Yellow Zone', patientId: 'p-08', patientName: 'Pooja Verma', triage: 'Orange' },
  { id: 'yellow-2', label: 'Yellow-2', area: 'Yellow Zone', patientId: 'p-09', patientName: 'Deepak Choudhary', triage: 'Yellow' },
  { id: 'yellow-3', label: 'Yellow-3', area: 'Yellow Zone', patientId: 'p-10', patientName: 'Nitin Saxena', triage: 'Yellow' },
  { id: 'yellow-4', label: 'Yellow-4', area: 'Yellow Zone', patientId: 'p-11', patientName: 'Baby Aarav', triage: 'Orange' },
  { id: 'yellow-5', label: 'Yellow-5', area: 'Yellow Zone', patientId: 'p-12', patientName: 'Meena Kumari', triage: 'Orange' },
  { id: 'yellow-6', label: 'Yellow-6', area: 'Yellow Zone', patientId: 'p-13', patientName: 'Sanjay Singhal', triage: 'Yellow' },
  { id: 'yellow-7', label: 'Yellow-7', area: 'Yellow Zone', patientId: 'p-14', patientName: 'Tarun Gill', triage: 'Yellow' },
  { id: 'yellow-8', label: 'Yellow-8', area: 'Yellow Zone', patientId: null, patientName: null, triage: null },
  { id: 'yellow-9', label: 'Yellow-9', area: 'Yellow Zone', patientId: null, patientName: null, triage: null },
  { id: 'yellow-10', label: 'Yellow-10', area: 'Yellow Zone', patientId: null, patientName: null, triage: null },
  { id: 'obs-1', label: 'Obs-1', area: 'Observation', patientId: 'p-15', patientName: 'Anjali Sharma', triage: 'Yellow' },
  { id: 'obs-2', label: 'Obs-2', area: 'Observation', patientId: 'p-16', patientName: 'Manoj Tiwari', triage: 'Yellow' },
  { id: 'obs-3', label: 'Obs-3', area: 'Observation', patientId: 'p-17', patientName: 'Fatima Bi', triage: 'Green' },
  { id: 'obs-4', label: 'Obs-4', area: 'Observation', patientId: 'p-18', patientName: 'Rajendra Prasad', triage: 'Green' },
  { id: 'obs-5', label: 'Obs-5', area: 'Observation', patientId: null, patientName: null, triage: null },
  { id: 'obs-6', label: 'Obs-6', area: 'Observation', patientId: null, patientName: null, triage: null },
  { id: 'obs-7', label: 'Obs-7', area: 'Observation', patientId: null, patientName: null, triage: null },
  { id: 'obs-8', label: 'Obs-8', area: 'Observation', patientId: null, patientName: null, triage: null }
];

const PATIENTS_SEED = [
  {
    id: 'p-01', erNumber: 'ER-2026-000887', name: 'Kamla Bai', age: 76, sex: 'Female', mobile: '+91 98234 11001',
    address: 'Vijay Nagar, Indore', attendant: { name: 'Ramesh Bai', relation: 'Son', mobile: '+91 98234 11002' },
    mode: '108 Ambulance', referredFrom: 'MY Hospital (Ventilator shortage)', minutesAgo: 110,
    triage: 'Red', status: 'Critical', bed: 'Resus-1', bedId: 'resus-1', assignedPgUid: 'staff-2', assignedPgName: 'Dr. Ananya Sen',
    complaint: 'Severe breathlessness, altered sensorium, high fever for 3 days', diagnosis: 'Severe Sepsis secondary to CAP, Acute Hypoxemic Respiratory Failure',
    vitals: { bp: '82/50', bpSys: 82, bpDia: 50, pulse: 128, spo2: 88, temp: 102.4, rr: 34, gcs: '7/15', rbs: 268 }, isMlc: false
  },
  {
    id: 'p-02', erNumber: 'ER-2026-000882', name: 'Gurpreet Singh', age: 28, sex: 'Male', mobile: '+91 98765 22001',
    address: 'AB Road, Rau, Indore', attendant: { name: 'Baldev Singh', relation: 'Brother', mobile: '+91 98765 22002' },
    mode: 'Police PCR Van', referredFrom: 'Accident Spot Bypass', minutesAgo: 90,
    triage: 'Red', status: 'Critical', bed: 'Resus-2', bedId: 'resus-2', assignedPgUid: 'staff-4', assignedPgName: 'Dr. Priya Nair',
    complaint: 'RTA polytrauma with right femur compound fracture and hemorrhagic shock', diagnosis: 'Polytrauma Grade IIIC Femur Fracture, Shock Class III',
    vitals: { bp: '88/54', bpSys: 88, bpDia: 54, pulse: 132, spo2: 93, temp: 97.8, rr: 30, gcs: '12/15', rbs: 142 },
    isMlc: true, policeStation: 'Tejaji Nagar Police Station', firNo: 'GD 44A', broughtBy: 'PCR Eagle-12'
  },
  {
    id: 'p-03', erNumber: 'ER-2026-000891', name: 'Ravi Kumar', age: 54, sex: 'Male', mobile: '+91 98112 33445',
    address: 'Palasia, Indore', attendant: { name: 'Sunita Kumar', relation: 'Wife', mobile: '+91 98112 33446' },
    mode: 'Walk-in', referredFrom: 'Local Clinic', minutesAgo: 45,
    triage: 'Red', status: 'Critical', bed: 'Resus-3', bedId: 'resus-3', assignedPgUid: 'staff-2', assignedPgName: 'Dr. Ananya Sen',
    complaint: 'Crushing retrosternal chest pain radiating to left jaw with diaphoresis', diagnosis: 'Acute Extensive Anterior Wall STEMI, Cardiogenic Shock',
    vitals: { bp: '78/50', bpSys: 78, bpDia: 50, pulse: 114, spo2: 91, temp: 98.2, rr: 26, gcs: '15/15', rbs: 198 }, isMlc: false
  },
  {
    id: 'p-04', erNumber: 'ER-2026-000892', name: 'Mohd. Azhar', age: 62, sex: 'Male', mobile: '+91 98991 77889',
    address: 'Khajrana, Indore', attendant: { name: 'Fatima Azhar', relation: 'Daughter', mobile: '+91 98991 77890' },
    mode: 'Private Vehicle', referredFrom: 'Home', minutesAgo: 40,
    triage: 'Red', status: 'Critical', bed: 'Red-1', bedId: 'red-1', assignedPgUid: 'staff-3', assignedPgName: 'Dr. Rohan Gupta',
    complaint: 'Sudden onset right hemiplegia and global aphasia (65 min)', diagnosis: 'Hyperacute Left MCA Ischemic Stroke (Thrombolysis window)',
    vitals: { bp: '184/104', bpSys: 184, bpDia: 104, pulse: 98, spo2: 96, temp: 98.4, rr: 20, gcs: '8/15', rbs: 138 }, isMlc: false
  },
  {
    id: 'p-05', erNumber: 'ER-2026-000888', name: 'Sunita Devi', age: 32, sex: 'Female', mobile: '+91 97188 44556',
    address: 'Nemawar Road, Indore', attendant: { name: 'Manoj Kumar', relation: 'Husband', mobile: '+91 97188 44557' },
    mode: '108 Ambulance', referredFrom: 'CHC Khudel', minutesAgo: 80,
    triage: 'Orange', status: 'Under Observation', bed: 'Red-2', bedId: 'red-2', assignedPgUid: 'staff-3', assignedPgName: 'Dr. Rohan Gupta',
    complaint: 'Alleged organophosphate pesticide ingestion with miosis & salivation', diagnosis: 'Organophosphate Poisoning with Cholinergic Crisis',
    vitals: { bp: '106/70', bpSys: 106, bpDia: 70, pulse: 58, spo2: 92, temp: 98.0, rr: 28, gcs: '11/15', rbs: 110 },
    isMlc: true, policeStation: 'Khudel Police Station', firNo: 'DD No 28B', broughtBy: 'Husband & 108 EMT'
  },
  {
    id: 'p-06', erNumber: 'ER-2026-000885', name: 'Vikas Mehra', age: 41, sex: 'Male', mobile: '+91 98200 66778',
    address: 'Sudama Nagar, Indore', attendant: { name: 'Pooja Mehra', relation: 'Wife', mobile: '+91 98200 66779' },
    mode: 'Walk-in', referredFrom: 'Self', minutesAgo: 120,
    triage: 'Orange', status: 'Shifted to OT', bed: 'Red-3', bedId: 'red-3', assignedPgUid: 'staff-5', assignedPgName: 'Dr. Amit Deshmukh',
    complaint: 'Sudden agonizing abdominal pain and board-like rigidity', diagnosis: 'Perforated Peptic Ulcer, Generalized Peritonitis',
    vitals: { bp: '94/62', bpSys: 94, bpDia: 62, pulse: 122, spo2: 96, temp: 101.2, rr: 24, gcs: '15/15', rbs: 154 }, isMlc: false
  },
  {
    id: 'p-07', erNumber: 'ER-2026-000879', name: 'Subhash Yadav', age: 36, sex: 'Male', mobile: '+91 98333 44112',
    address: 'Sanwer Road, Indore', attendant: { name: 'Dinesh Yadav', relation: 'Cousin', mobile: '+91 98333 44113' },
    mode: 'Walk-in', referredFrom: 'PHC Sanwer', minutesAgo: 210,
    triage: 'Orange', status: 'Improving', bed: 'Red-4', bedId: 'red-4', assignedPgUid: 'staff-4', assignedPgName: 'Dr. Priya Nair',
    complaint: 'Snake bite right foot, ascending edema, unclotted 20WBCT', diagnosis: 'Haemotoxic Snakebite Envenomation (Russell Viper)',
    vitals: { bp: '118/74', bpSys: 118, bpDia: 74, pulse: 88, spo2: 98, temp: 98.6, rr: 18, gcs: '15/15', rbs: 104 },
    isMlc: true, policeStation: 'Sanwer Police Station', firNo: 'GD 18A', broughtBy: 'Cousin Dinesh'
  },
  {
    id: 'p-08', erNumber: 'ER-2026-000883', name: 'Pooja Verma', age: 24, sex: 'Female', mobile: '+91 98450 77123',
    address: 'Bhanwarkuan, Indore', attendant: { name: 'Sita Verma', relation: 'Mother', mobile: '+91 98450 77124' },
    mode: '108 Ambulance', referredFrom: 'District Hospital', minutesAgo: 100,
    triage: 'Orange', status: 'Under Observation', bed: 'Yellow-1', bedId: 'yellow-1', assignedPgUid: 'staff-6', assignedPgName: 'Dr. Sneha Kulkarni',
    complaint: '35% TBSA thermal flame burns across neck, chest and upper limbs', diagnosis: '35% Second/Third Degree Thermal Burns',
    vitals: { bp: '102/66', bpSys: 102, bpDia: 66, pulse: 116, spo2: 95, temp: 99.2, rr: 22, gcs: '15/15', rbs: 126 },
    isMlc: true, policeStation: 'Bhanwarkuan Police Station', firNo: 'DD 41A', broughtBy: 'Mother & 108 EMT'
  },
  {
    id: 'p-09', erNumber: 'ER-2026-000884', name: 'Deepak Choudhary', age: 31, sex: 'Male', mobile: '+91 98119 88771',
    address: 'Rajwada, Indore', attendant: { name: 'Anil Choudhary', relation: 'Friend', mobile: '+91 98119 88772' },
    mode: 'Walk-in', referredFrom: 'Self', minutesAgo: 105,
    triage: 'Yellow', status: 'Under Observation', bed: 'Yellow-2', bedId: 'yellow-2', assignedPgUid: 'staff-5', assignedPgName: 'Dr. Amit Deshmukh',
    complaint: 'Physical assault with iron rod over scalp, 6cm laceration', diagnosis: 'Minor Head Injury with Scalp Laceration (MLC)',
    vitals: { bp: '128/82', bpSys: 128, bpDia: 82, pulse: 84, spo2: 99, temp: 98.4, rr: 16, gcs: '15/15', rbs: 108 },
    isMlc: true, policeStation: 'Sarafa Police Station', firNo: 'GD 21A', broughtBy: 'Friend Anil'
  },
  {
    id: 'p-10', erNumber: 'ER-2026-000886', name: 'Nitin Saxena', age: 26, sex: 'Male', mobile: '+91 98711 22334',
    address: 'Scheme 54, Indore', attendant: { name: 'Anand Saxena', relation: 'Father', mobile: '+91 98711 22335' },
    mode: 'Walk-in', referredFrom: 'Self', minutesAgo: 115,
    triage: 'Yellow', status: 'Stable', bed: 'Yellow-3', bedId: 'yellow-3', assignedPgUid: 'staff-4', assignedPgName: 'Dr. Priya Nair',
    complaint: 'Polyuria, vomiting, Kussmaul breathing, RBS 440 mg/dL', diagnosis: 'Moderate Diabetic Ketoacidosis (T1DM)',
    vitals: { bp: '114/72', bpSys: 114, bpDia: 72, pulse: 98, spo2: 98, temp: 98.4, rr: 24, gcs: '15/15', rbs: 340 }, isMlc: false
  },
  {
    id: 'p-11', erNumber: 'ER-2026-000889', name: 'Baby Aarav', age: 1, sex: 'Male', mobile: '+91 99100 88221',
    address: 'Tilak Nagar, Indore', attendant: { name: 'Neha Sharma', relation: 'Mother', mobile: '+91 99100 88221' },
    mode: 'Walk-in', referredFrom: 'Paeds OPD', minutesAgo: 70,
    triage: 'Orange', status: 'Improving', bed: 'Yellow-4', bedId: 'yellow-4', assignedPgUid: 'staff-6', assignedPgName: 'Dr. Sneha Kulkarni',
    complaint: 'Severe wheezing, chest retractions, RR 58/min', diagnosis: 'Acute Viral Bronchiolitis',
    vitals: { bp: '86/52', bpSys: 86, bpDia: 52, pulse: 154, spo2: 96, temp: 100.8, rr: 44, gcs: '15/15', rbs: 94 }, isMlc: false
  },
  {
    id: 'p-12', erNumber: 'ER-2026-000880', name: 'Meena Kumari', age: 29, sex: 'Female', mobile: '+91 98188 99001',
    address: 'Banganga, Indore', attendant: { name: 'Rajesh Kumar', relation: 'Husband', mobile: '+91 98188 99002' },
    mode: '108 Ambulance', referredFrom: 'Maternity Home', minutesAgo: 180,
    triage: 'Orange', status: 'Awaiting Bed', bed: 'Yellow-5', bedId: 'yellow-5', assignedPgUid: 'staff-5', assignedPgName: 'Dr. Amit Deshmukh',
    complaint: '32 wks gestation with painless brisk vaginal bleeding', diagnosis: 'Antepartum Hemorrhage secondary to Major Placenta Previa',
    vitals: { bp: '100/64', bpSys: 100, bpDia: 64, pulse: 104, spo2: 98, temp: 98.4, rr: 20, gcs: '15/15', rbs: 112 }, isMlc: false
  },
  {
    id: 'p-13', erNumber: 'ER-2026-000877', name: 'Sanjay Singhal', age: 44, sex: 'Male', mobile: '+91 98115 67890',
    address: 'Geeta Bhawan, Indore', attendant: { name: 'Rekha Singhal', relation: 'Wife', mobile: '+91 98115 67891' },
    mode: 'Walk-in', referredFrom: 'Self', minutesAgo: 230,
    triage: 'Yellow', status: 'Stable', bed: 'Yellow-6', bedId: 'yellow-6', assignedPgUid: 'staff-3', assignedPgName: 'Dr. Rohan Gupta',
    complaint: 'Severe right loin-to-groin pain with microscopic hematuria', diagnosis: 'Right Ureteric Calculus (Acute Renal Colic)',
    vitals: { bp: '136/86', bpSys: 136, bpDia: 86, pulse: 82, spo2: 99, temp: 98.4, rr: 18, gcs: '15/15', rbs: 114 }, isMlc: false
  },
  {
    id: 'p-14', erNumber: 'ER-2026-000876', name: 'Tarun Gill', age: 19, sex: 'Male', mobile: '+91 98221 44556',
    address: 'Annapurna Road, Indore', attendant: { name: 'Harpreet Gill', relation: 'Father', mobile: '+91 98221 44557' },
    mode: 'Walk-in', referredFrom: 'Self', minutesAgo: 255,
    triage: 'Yellow', status: 'Stable', bed: 'Yellow-7', bedId: 'yellow-7', assignedPgUid: 'staff-3', assignedPgName: 'Dr. Rohan Gupta',
    complaint: 'Category III stray dog bite over right calf', diagnosis: 'Dog Bite Category III (RIG + ARV initiated)',
    vitals: { bp: '122/78', bpSys: 122, bpDia: 78, pulse: 78, spo2: 99, temp: 98.6, rr: 16, gcs: '15/15', rbs: 102 },
    isMlc: true, policeStation: 'Annapurna Police Station', firNo: 'GD 11A', broughtBy: 'Father Harpreet'
  },
  {
    id: 'p-15', erNumber: 'ER-2026-000890', name: 'Anjali Sharma', age: 27, sex: 'Female', mobile: '+91 98930 12345',
    address: 'Nipania, Indore', attendant: { name: 'Rohit Sharma', relation: 'Husband', mobile: '+91 98930 12346' },
    mode: 'Walk-in', referredFrom: 'Self', minutesAgo: 55,
    triage: 'Yellow', status: 'Under Observation', bed: 'Obs-1', bedId: 'obs-1', assignedPgUid: 'staff-2', assignedPgName: 'Dr. Ananya Sen',
    complaint: 'High grade fever with chills and thrombocytopenia', diagnosis: 'Acute Febrile Illness / Suspected Dengue Fever',
    vitals: { bp: '110/70', bpSys: 110, bpDia: 70, pulse: 82, spo2: 99, temp: 101.6, rr: 18, gcs: '15/15', rbs: 108 }, isMlc: false
  },
  {
    id: 'p-16', erNumber: 'ER-2026-000875', name: 'Manoj Tiwari', age: 38, sex: 'Male', mobile: '+91 98261 55443',
    address: 'MR-10, Indore', attendant: { name: 'Suresh Tiwari', relation: 'Brother', mobile: '+91 98261 55444' },
    mode: 'Walk-in', referredFrom: 'Self', minutesAgo: 150,
    triage: 'Yellow', status: 'Stable', bed: 'Obs-2', bedId: 'obs-2', assignedPgUid: 'staff-5', assignedPgName: 'Dr. Amit Deshmukh',
    complaint: 'Status epilepticus post alcohol withdrawal', diagnosis: 'Breakthrough Generalized Tonic-Clonic Seizure',
    vitals: { bp: '132/84', bpSys: 132, bpDia: 84, pulse: 92, spo2: 98, temp: 98.4, rr: 18, gcs: '15/15', rbs: 106 }, isMlc: false
  },
  {
    id: 'p-17', erNumber: 'ER-2026-000874', name: 'Fatima Bi', age: 65, sex: 'Female', mobile: '+91 98262 33221',
    address: 'Azad Nagar, Indore', attendant: { name: 'Imran Khan', relation: 'Son', mobile: '+91 98262 33222' },
    mode: 'Walk-in', referredFrom: 'Self', minutesAgo: 165,
    triage: 'Green', status: 'Improving', bed: 'Obs-3', bedId: 'obs-3', assignedPgUid: 'staff-6', assignedPgName: 'Dr. Sneha Kulkarni',
    complaint: 'Acute gastroenteritis with mild dehydration', diagnosis: 'Acute Viral Gastroenteritis',
    vitals: { bp: '112/72', bpSys: 112, bpDia: 72, pulse: 84, spo2: 99, temp: 99.0, rr: 18, gcs: '15/15', rbs: 118 }, isMlc: false
  },
  {
    id: 'p-18', erNumber: 'ER-2026-000873', name: 'Rajendra Prasad', age: 49, sex: 'Male', mobile: '+91 98263 44332',
    address: 'Pardeshipura, Indore', attendant: { name: 'Kavita Prasad', relation: 'Wife', mobile: '+91 98263 44333' },
    mode: 'Walk-in', referredFrom: 'Self', minutesAgo: 135,
    triage: 'Green', status: 'Stable', bed: 'Obs-4', bedId: 'obs-4', assignedPgUid: 'staff-4', assignedPgName: 'Dr. Priya Nair',
    complaint: 'Slip and fall sprain right ankle', diagnosis: 'Grade II Right Lateral Ankle Sprain (No fracture)',
    vitals: { bp: '124/80', bpSys: 124, bpDia: 80, pulse: 76, spo2: 99, temp: 98.4, rr: 16, gcs: '15/15', rbs: 110 }, isMlc: false
  },
  {
    id: 'p-19', erNumber: 'ER-2026-000878', name: 'Rameshwar Prasad', age: 58, sex: 'Male', mobile: '+91 98264 11229',
    address: 'Saket Nagar, Indore', attendant: { name: 'Mohit Prasad', relation: 'Son', mobile: '+91 98264 11230' },
    mode: 'Walk-in', referredFrom: 'Self', minutesAgo: 320,
    triage: 'Yellow', status: 'Discharged', bed: null, bedId: null, assignedPgUid: 'staff-3', assignedPgName: 'Dr. Rohan Gupta',
    complaint: 'Atypical chest discomfort, serial ECG & Trop-I negative', diagnosis: 'Musculoskeletal Chest Pain / GERD',
    vitals: { bp: '126/82', bpSys: 126, bpDia: 82, pulse: 78, spo2: 99, temp: 98.4, rr: 16, gcs: '15/15', rbs: 112 },
    isMlc: false, isClosed: true, outcome: { type: 'Discharge', summary: 'Serial Troponin-I negative, ECG normal. Discharged on PPI.', date: '2026-12-17 17:45' }
  },
  {
    id: 'p-20', erNumber: 'ER-2026-000881', name: 'Harishankar Tiwari', age: 72, sex: 'Male', mobile: '+91 98265 99881',
    address: 'Mhow Naka, Indore', attendant: { name: 'Vinod Tiwari', relation: 'Son', mobile: '+91 98265 99882' },
    mode: '108 Ambulance', referredFrom: 'Home', minutesAgo: 260,
    triage: 'Black', status: 'Deceased', bed: null, bedId: null, assignedPgUid: 'staff-1', assignedPgName: 'Dr. Deepak Sharma',
    complaint: 'Brought in unresponsive and pulseless (asystole on monitor)', diagnosis: 'Brought In Dead (BID) - Massive Myocardial Infarction',
    vitals: { bp: '0/0', bpSys: 0, bpDia: 0, pulse: 0, spo2: 0, temp: 96.2, rr: 0, gcs: '3/15', rbs: 98 },
    isMlc: true, policeStation: 'Chhatripura Police Station', firNo: 'GD 19A', broughtBy: 'Son & 108 EMT',
    isClosed: true, outcome: { type: 'Death', cause: 'Cardio-respiratory arrest secondary to Acute MI (BID)', declaredBy: 'Dr. Deepak Sharma (HOD)', postmortem: true, date: '2026-12-17 15:30' }
  }
];

async function seed() {
  console.log('Seeding Index Superspeciality Hospital ER Emulator Database...');

  // 1. Users + Auth
  for (const u of USERS) {
    try {
      await auth.getUser(u.uid);
      await auth.updateUser(u.uid, { email: u.email, displayName: u.name, disabled: !u.active });
    } catch {
      await auth.createUser({
        uid: u.uid,
        email: u.email,
        password: 'Password123!',
        displayName: u.name,
        disabled: !u.active
      });
    }
    await auth.setCustomUserClaims(u.uid, { role: u.role, departmentId: u.departmentId });

    await db.collection('users').doc(u.uid).set({
      uid: u.uid,
      name: u.name,
      email: u.email,
      mobile: u.mobile,
      role: u.role,
      designation: u.designation,
      roleTitle: u.qualification,
      qualification: u.qualification,
      departmentId: u.departmentId,
      shift: u.shift,
      active: u.active,
      mustChangePassword: false,
      fcmTokens: [],
      language: 'en',
      theme: 'light',
      createdBy: 'seed-script',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
  }

  // 2. Departments
  for (const d of DEPARTMENTS) {
    await db.collection('departments').doc(d.id).set({
      ...d,
      active: true,
      settings: { longStayThresholdHours: 6, erPrefix: d.code },
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
  }

  // 3. Beds
  for (const b of BEDS) {
    await db.collection('beds').doc(b.id).set({
      id: b.id,
      departmentId: 'dept-er',
      area: b.area,
      label: b.label,
      code: b.label,
      name: b.label,
      status: b.patientId ? 'Occupied' : (b as any).status || 'Available',
      patientId: b.patientId,
      patientName: b.patientName,
      triage: b.triage,
      updatedAt: FieldValue.serverTimestamp()
    });
  }

  // 4. Alert Settings for HOD
  await db.collection('alertSettings').doc('staff-1').set({
    whatsappNumber: '+91 98260 12345',
    groupChat: 'Index-ER-Consultants-Indore',
    events: {
      newPatient: true,
      critical: true,
      deterioration: true,
      discharge: false,
      death: true,
      referral: true,
      mlc: true
    },
    quietHours: { enabled: false, start: '23:00', end: '06:00', bypassCriticalAndDeath: true },
    updatedAt: FieldValue.serverTimestamp()
  });

  // 5. ER Counter
  const year = new Date().getFullYear();
  await db.collection('counters').doc(`dept-er_${year}`).set({
    seq: 892,
    departmentId: 'dept-er',
    year,
    updatedAt: FieldValue.serverTimestamp()
  });

  // 6. Patients + Subcollections + Activity
  for (const p of PATIENTS_SEED) {
    const arrivalTime = new Date(Date.now() - p.minutesAgo * 60000);
    await db.collection('patients').doc(p.id).set({
      departmentId: 'dept-er',
      erNumber: p.erNumber,
      demographics: {
        name: p.name,
        age: p.age,
        sex: p.sex,
        mobile: p.mobile,
        address: p.address,
        attendant: p.attendant,
        abha: null
      },
      arrival: {
        dateTime: arrivalTime.toISOString(),
        mode: p.mode,
        referredFrom: p.referredFrom
      },
      clinical: {
        chiefComplaint: p.complaint,
        hpi: p.complaint,
        allergies: ['No known drug allergies'],
        comorbidities: []
      },
      mlc: p.isMlc
        ? {
            isMlc: true,
            mlcNumber: `MLC-${year}-05${p.id.slice(-2)}`,
            policeStation: (p as any).policeStation || 'Indore Police Station',
            firNo: (p as any).firNo || 'GD Pending',
            broughtBy: (p as any).broughtBy || 'Police / Relative'
          }
        : { isMlc: false },
      triage: p.triage,
      triageReason: p.complaint,
      status: p.status,
      bed: p.bed,
      bedId: p.bedId,
      assignedPgUid: p.assignedPgUid,
      assignedPgName: p.assignedPgName,
      consultant: 'Dr. Deepak Sharma',
      initialVitals: p.vitals,
      provisionalDiagnosis: p.diagnosis,
      attachments: [],
      outcome: (p as any).outcome || null,
      isClosed: Boolean((p as any).isClosed),
      isDeleted: false,
      consentGiven: true,
      consentBy: p.attendant.name,
      consentAt: arrivalTime.toISOString(),
      createdBy: p.assignedPgUid,
      createdAt: Timestamp.fromDate(arrivalTime),
      updatedAt: FieldValue.serverTimestamp(),
      lastStatusAt: FieldValue.serverTimestamp()
    });

    await db.collection('patients').doc(p.id).collection('vitals').add({
      ...p.vitals,
      recordedBy: p.assignedPgUid,
      recordedByName: p.assignedPgName,
      createdAt: Timestamp.fromDate(arrivalTime)
    });

    await db.collection('patients').doc(p.id).collection('notes').add({
      text: `Initial ER assessment completed. Triaged as ${p.triage}. ${p.diagnosis}.`,
      author: `${p.assignedPgName} (ER Team)`,
      createdBy: p.assignedPgUid,
      createdAt: Timestamp.fromDate(arrivalTime)
    });

    if (!p.isClosed) {
      await db.collection('patients').doc(p.id).collection('medications').add({
        name: p.triage === 'Red' ? 'Inj. Noradrenaline / Emergency Stat Rx' : 'Inj. Pantoprazole 40mg',
        dose: p.triage === 'Red' ? 'Titrated IV Infusion' : '40mg IV stat',
        route: 'IV',
        status: p.triage === 'Red' ? 'Due' : 'Given',
        givenBy: p.triage === 'Red' ? '-' : 'Sister Mary Thomas',
        createdBy: 'staff-7',
        createdAt: Timestamp.fromDate(arrivalTime)
      });

      await db.collection('patients').doc(p.id).collection('orders').add({
        name: p.triage === 'Red' ? 'ABG + Stat Troponin-I + Chest X-Ray' : 'CBC + RFT + Electrolytes',
        type: 'Lab',
        status: p.triage === 'Red' ? 'Sample sent' : 'Reported',
        result: p.triage === 'Red' ? 'Sample in central stat lab' : 'Within acceptable range',
        createdBy: p.assignedPgUid,
        createdByName: p.assignedPgName,
        createdAt: Timestamp.fromDate(arrivalTime)
      });
    }

    await db.collection('activity').add({
      departmentId: 'dept-er',
      text: `triaged ${p.name} as ${p.triage} (${p.status})`,
      authorName: p.assignedPgName,
      patientId: p.id,
      patientName: p.name,
      patientER: p.erNumber,
      type: p.triage === 'Red' ? 'critical' : 'arrival',
      actorUid: p.assignedPgUid,
      createdAt: Timestamp.fromDate(arrivalTime)
    });
  }

  console.log('Seed complete! Emulator test accounts (Password: Password123!):');
  console.log('  Super Admin : superadmin@indexhospital.org');
  console.log('  HOD (ER)    : deepak.sharma@indexhospital.org');
  console.log('  PG Staff    : ananya.sen@indexhospital.org');
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
