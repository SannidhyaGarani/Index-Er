import { z } from 'zod';
import { ensureAdmin, FieldValue, getIstDateParts } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { writeAuditLog } from '../audit';
import { RpcError } from '../errors';
import { parseInput } from '../schemas';
import { checkOrderSafety } from '../clinicalCore/cds';
import { buildAuthorSignature } from '../clinicalCore/signature';

export function formatOpdToken(doctorCode: string, seq: number): string {
  const prefix = (doctorCode || 'OPD').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  return `${prefix}-${String(seq).padStart(3, '0')}`;
}

export function isDoctorOnLeave(
  leaves: Array<{ from: string; to: string }> = [],
  dateIso: string
): boolean {
  return leaves.some((l) => dateIso >= l.from && dateIso <= l.to);
}

const doctorScheduleSchema = z.object({
  doctorUid: z.string().trim().min(1),
  doctorName: z.string().trim().min(2),
  departmentId: z.string().trim().min(1),
  code: z.string().trim().min(2).max(6).default('DOC'),
  roomNo: z.string().trim().max(20).default('OPD-1'),
  slotMinutes: z.number().int().min(5).max(60).default(15),
  weeklySlots: z.array(z.object({ day: z.number().int().min(0).max(6), start: z.string(), end: z.string() })).default([]),
  leaves: z.array(z.object({ from: z.string(), to: z.string(), reason: z.string().optional() })).default([]),
  holidays: z.array(z.string()).default([])
});

const bookApptSchema = z.object({
  uhid: z.string().trim().min(1),
  patientName: z.string().trim().min(1),
  doctorUid: z.string().trim().min(1),
  doctorName: z.string().trim().min(1),
  departmentId: z.string().trim().min(1),
  date: z.string().trim().min(8),
  slotTime: z.string().trim().min(3),
  source: z.enum(['reception', 'phone', 'patient_link']).default('reception'),
  chiefComplaint: z.string().trim().max(300).optional().default('')
});

const apptStatusSchema = z.object({
  appointmentId: z.string().trim().min(1),
  status: z.enum(['booked', 'rescheduled', 'cancelled', 'no_show', 'checked_in', 'in_consult', 'completed']),
  newDate: z.string().trim().optional(),
  newSlotTime: z.string().trim().optional(),
  doctorCode: z.string().trim().optional(),
  reason: z.string().trim().max(200).optional()
});

const preVitalsSchema = z.object({
  appointmentId: z.string().trim().min(1),
  bp: z.string().trim().default('120/80'),
  pulse: z.number().min(20).max(260),
  spo2: z.number().min(30).max(100),
  temp: z.number().min(85).max(115),
  rr: z.number().min(4).max(80).optional(),
  weightKg: z.number().min(0.3).max(400).optional()
});

const consultSchema = z.object({
  appointmentId: z.string().trim().min(1),
  uhid: z.string().trim().min(1),
  encounterId: z.string().trim().optional(),
  departmentId: z.string().trim().min(1),
  allergies: z.array(z.string()).default([]),
  complaints: z.string().trim().min(1),
  history: z.string().trim().optional().default(''),
  examination: z.string().trim().optional().default(''),
  diagnoses: z.array(z.object({ code: z.string(), title: z.string() })).min(1),
  labOrders: z.array(z.object({ code: z.string(), name: z.string() })).default([]),
  radiologyOrders: z.array(z.object({ modality: z.string(), name: z.string() })).default([]),
  rxItems: z
    .array(
      z.object({
        drugId: z.string().optional(),
        name: z.string().min(1),
        dose: z.string().min(1),
        doseMg: z.number().optional(),
        route: z.string().default('PO'),
        frequency: z.string().min(1),
        frequencyPerDay: z.number().optional(),
        duration: z.string().min(1),
        instructions: z.string().optional().default('')
      })
    )
    .default([]),
  advice: z.string().trim().optional().default(''),
  followUpDate: z.string().trim().optional().default(''),
  referralDepartmentId: z.string().trim().optional().default(''),
  referralReason: z.string().trim().optional().default(''),
  overrideSafetyReason: z.string().trim().optional()
});

const templateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  rxItems: z.array(z.any()).min(1),
  advice: z.string().trim().optional().default('')
});

async function refreshPublicTvQueue(departmentId: string, dateKey: string) {
  const { adminDb } = ensureAdmin();
  const snap = await adminDb
    .collection('opdAppointments')
    .where('departmentId', '==', departmentId)
    .where('date', '==', dateKey)
    .limit(150)
    .get();

  // Privacy-safe: ONLY token numbers, status, doctor label, room (ZERO patient names/UHID/PHI!)
  const tokens: Array<{ token: string; status: string; room: string; doctorLabel: string }> = [];
  snap.forEach((d) => {
    const a = d.data();
    if (!a.token || !['checked_in', 'in_consult'].includes(a.status)) return;
    tokens.push({
      token: a.token,
      status: a.status,
      room: a.roomNo || 'OPD',
      doctorLabel: a.doctorCode || 'DOC'
    });
  });

  await adminDb
    .collection('publicOpdQueue')
    .doc(departmentId)
    .set({
      departmentId,
      date: dateKey,
      nowServing: tokens.filter((t) => t.status === 'in_consult').slice(0, 12),
      waiting: tokens.filter((t) => t.status === 'checked_in').slice(0, 24),
      updatedAt: FieldValue.serverTimestamp()
    });
}

export async function handleOpdUpsertDoctorSchedule(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant'] });
  const data = parseInput(doctorScheduleSchema, raw);
  const { adminDb } = ensureAdmin();

  if (caller.role !== 'superAdmin' && caller.departmentId !== data.departmentId) {
    throw new RpcError('permission-denied', 'Cannot modify OPD schedule outside your department.');
  }

  await adminDb.collection('opdSchedules').doc(data.doctorUid).set({
    ...data,
    updatedBy: caller.uid,
    updatedAt: FieldValue.serverTimestamp()
  }, { merge: true });

  await writeAuditLog(adminDb, {
    departmentId: data.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'OPD_SCHEDULE_UPDATED',
    entity: 'opdSchedules',
    entityId: data.doctorUid,
    requestId: ctx.requestId,
    details: `Updated OPD schedule for ${data.doctorName} (${data.slotMinutes}m slots)`
  });

  return { doctorUid: data.doctorUid, saved: true };
}

export async function handleOpdBookAppointment(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant', 'pg', 'staff'] });
  const data = parseInput(bookApptSchema, raw);
  const { adminDb } = ensureAdmin();

  const schedSnap = await adminDb.collection('opdSchedules').doc(data.doctorUid).get();
  const sched = schedSnap.exists ? schedSnap.data()! : {};
  if (isDoctorOnLeave(sched.leaves || [], data.date) || (sched.holidays || []).includes(data.date)) {
    throw new RpcError('failed-precondition', `Doctor is on leave or holiday on ${data.date}.`);
  }

  const ref = adminDb.collection('opdAppointments').doc();
  const docData = {
    id: ref.id,
    uhid: data.uhid,
    patientName: data.patientName,
    doctorUid: data.doctorUid,
    doctorName: data.doctorName,
    doctorCode: sched.code || 'DOC',
    roomNo: sched.roomNo || 'OPD-1',
    departmentId: data.departmentId,
    date: data.date,
    slotTime: data.slotTime,
    source: data.source,
    chiefComplaint: data.chiefComplaint,
    status: 'booked',
    token: null,
    preVitals: null,
    consultId: null,
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  };
  await ref.set(docData);

  await writeAuditLog(adminDb, {
    departmentId: data.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'OPD_APPOINTMENT_BOOKED',
    entity: 'opdAppointments',
    entityId: ref.id,
    requestId: ctx.requestId,
    uhid: data.uhid,
    details: `Booked OPD slot ${data.date} ${data.slotTime} (${data.source})`
  });

  return { appointmentId: ref.id, status: 'booked' };
}

export async function handleOpdUpdateAppointmentStatus(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(apptStatusSchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('opdAppointments').doc(data.appointmentId);
  const snap = await ref.get();
  if (!snap.exists) throw new RpcError('not-found', 'Appointment not found.');
  const appt = snap.data()!;

  const updates: Record<string, any> = { status: data.status, updatedAt: FieldValue.serverTimestamp() };
  if (data.status === 'rescheduled' && data.newDate) {
    updates.date = data.newDate;
    if (data.newSlotTime) updates.slotTime = data.newSlotTime;
  }
  if (data.reason) updates.statusReason = data.reason;

  let token = appt.token;
  if (data.status === 'checked_in' && !token) {
    const counterRef = adminDb.collection('counters').doc(`opd_tok_${appt.doctorUid}_${appt.date}`);
    const seq = await adminDb.runTransaction(async (tx) => {
      const cSnap = await tx.get(counterRef);
      const next = cSnap.exists ? Number(cSnap.data()?.seq || 0) + 1 : 1;
      tx.set(counterRef, { seq: next, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      return next;
    });
    token = formatOpdToken(data.doctorCode || appt.doctorCode, seq);
    updates.token = token;
    updates.checkedInAt = new Date().toISOString();
  }

  await ref.update(updates);
  await refreshPublicTvQueue(appt.departmentId, updates.date || appt.date);
  return { appointmentId: data.appointmentId, status: data.status, token };
}

export async function handleOpdRecordPreVitals(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(preVitalsSchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('opdAppointments').doc(data.appointmentId);
  const snap = await ref.get();
  if (!snap.exists) throw new RpcError('not-found', 'Appointment not found.');

  await ref.update({
    preVitals: {
      bp: data.bp,
      pulse: data.pulse,
      spo2: data.spo2,
      temp: data.temp,
      rr: data.rr ?? null,
      weightKg: data.weightKg ?? null,
      recordedBy: caller.uid,
      recordedByName: caller.name,
      recordedAt: new Date().toISOString()
    },
    updatedAt: FieldValue.serverTimestamp()
  });

  return { appointmentId: data.appointmentId, saved: true };
}

export async function handleOpdSaveConsult(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant', 'pg'] });
  const data = parseInput(consultSchema, raw);
  const { adminDb } = ensureAdmin();

  // Safety CDS check at order time
  const safetyAlerts = checkOrderSafety({
    allergies: data.allergies,
    activeDrugNames: [],
    activeOrderNames: [],
    newDrugs: data.rxItems.map((r) => ({
      name: r.name,
      drugId: r.drugId,
      doseMg: r.doseMg,
      frequencyPerDay: r.frequencyPerDay
    })),
    newOrders: [...data.labOrders.map((l) => l.name), ...data.radiologyOrders.map((r) => r.name)]
  });

  const highAlerts = safetyAlerts.filter((a) => a.severity === 'HIGH');
  if (highAlerts.length > 0 && !data.overrideSafetyReason) {
    return { blockedBySafety: true, alerts: safetyAlerts };
  }

  const signature = await buildAuthorSignature(caller);
  const consultRef = adminDb.collection('opdConsults').doc();
  const batch = adminDb.batch();

  batch.set(consultRef, {
    id: consultRef.id,
    appointmentId: data.appointmentId,
    uhid: data.uhid,
    encounterId: data.encounterId || null,
    departmentId: data.departmentId,
    complaints: data.complaints,
    history: data.history,
    examination: data.examination,
    diagnoses: data.diagnoses,
    labOrders: data.labOrders,
    radiologyOrders: data.radiologyOrders,
    rxItems: data.rxItems,
    advice: data.advice,
    followUpDate: data.followUpDate,
    referralDepartmentId: data.referralDepartmentId || null,
    referralReason: data.referralReason || null,
    safetyAlerts,
    overrideSafetyReason: data.overrideSafetyReason || null,
    signature,
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp()
  });

  // Push ordered lab tests into LIS queue
  for (const l of data.labOrders) {
    const lRef = adminDb.collection('labOrders').doc();
    batch.set(lRef, {
      id: lRef.id,
      source: 'OPD',
      sourceRefId: consultRef.id,
      uhid: data.uhid,
      encounterId: data.encounterId || null,
      departmentId: data.departmentId,
      orderingDoctorUid: caller.uid,
      orderingDoctorName: caller.name,
      testCode: l.code,
      testName: l.name,
      status: 'ordered',
      createdAt: FieldValue.serverTimestamp()
    });
  }

  // Push radiology orders into RIS queue
  for (const r of data.radiologyOrders) {
    const rRef = adminDb.collection('risOrders').doc();
    batch.set(rRef, {
      id: rRef.id,
      source: 'OPD',
      sourceRefId: consultRef.id,
      uhid: data.uhid,
      encounterId: data.encounterId || null,
      departmentId: data.departmentId,
      orderingDoctorUid: caller.uid,
      orderingDoctorName: caller.name,
      modality: r.modality,
      studyName: r.name,
      status: 'ordered',
      createdAt: FieldValue.serverTimestamp()
    });
  }

  // Mark appointment completed
  const apptRef = adminDb.collection('opdAppointments').doc(data.appointmentId);
  batch.update(apptRef, {
    status: 'completed',
    consultId: consultRef.id,
    completedAt: new Date().toISOString(),
    updatedAt: FieldValue.serverTimestamp()
  });

  // Update OPD daily stats
  const { dateKey } = getIstDateParts();
  batch.set(
    adminDb.collection('dailyStats').doc(`${data.departmentId}_${dateKey}`),
    {
      departmentId: data.departmentId,
      dateKey,
      opdCompleted: FieldValue.increment(1),
      [`doctorConsults_${caller.uid}`]: FieldValue.increment(1),
      updatedAt: FieldValue.serverTimestamp()
    },
    { merge: true }
  );

  await batch.commit();
  await refreshPublicTvQueue(data.departmentId, dateKey);

  await writeAuditLog(adminDb, {
    departmentId: data.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'OPD_CONSULT_SIGNED',
    entity: 'opdConsults',
    entityId: consultRef.id,
    requestId: ctx.requestId,
    uhid: data.uhid,
    encounterId: data.encounterId || null,
    details: `Signed OPD consult (${data.diagnoses.map((d) => d.code).join(', ')}, ${data.rxItems.length} Rx)`
  });

  return { blockedBySafety: false, consultId: consultRef.id, signature, safetyAlerts };
}

export async function handleOpdSaveRxTemplate(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant', 'pg'] });
  const data = parseInput(templateSchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('users').doc(caller.uid).collection('rxTemplates').doc();
  await ref.set({
    id: ref.id,
    name: data.name,
    rxItems: data.rxItems,
    advice: data.advice,
    createdAt: FieldValue.serverTimestamp()
  });
  return { templateId: ref.id, name: data.name };
}
