import { ensureAdmin, FieldValue } from './firebaseAdmin';
import { requireActiveUser, type RpcContext } from './auth';
import { writeAuditLog } from './audit';
import { RpcError } from './errors';
import { assignBedSchema, parseInput, releaseBedSchema, setBedStatusSchema, transferBedSchema } from './schemas';

function normalizeBedStatus(raw?: string): 'available' | 'occupied' | 'cleaning' | 'maintenance' | 'reserved' | 'blocked' {
  const s = String(raw || 'available').toLowerCase();
  if (s === 'occupied') return 'occupied';
  if (s === 'cleaning') return 'cleaning';
  if (s === 'maintenance') return 'maintenance';
  if (s === 'reserved') return 'reserved';
  if (s === 'blocked') return 'blocked';
  return 'available';
}

function statField(status: string): string {
  switch (normalizeBedStatus(status)) {
    case 'occupied':
      return 'occupied';
    case 'cleaning':
      return 'cleaning';
    case 'maintenance':
      return 'maintenance';
    case 'reserved':
      return 'reserved';
    case 'blocked':
      return 'blocked';
    default:
      return 'available';
  }
}

/**
 * Transactional ADT: Assign a bed to an encounter/patient and atomically update
 * wardStats/{wardId} and hospitalStats/census counters + append bedHistory.
 */
export async function handleAssignBed(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { requiredPermission: 'beds.assign' });
  const data = parseInput(assignBedSchema, raw);
  const { adminDb } = ensureAdmin();

  const bedRef = adminDb.collection('beds').doc(data.bedId);
  const historyRef = adminDb.collection('bedHistory').doc();

  const result = await adminDb.runTransaction(async (tx) => {
    const bedSnap = await tx.get(bedRef);
    if (!bedSnap.exists) throw new RpcError('not-found', 'Bed not found.');
    const bed = bedSnap.data()!;

    if (caller.role !== 'superAdmin' && caller.departmentId !== bed.departmentId) {
      throw new RpcError('permission-denied', 'Cannot assign beds outside your department.');
    }

    const oldStatus = normalizeBedStatus(bed.status);
    if (bed.patientId && bed.patientId !== (data.patientId || data.encounterId)) {
      throw new RpcError('failed-precondition', `Bed ${bed.label} is already occupied.`);
    }
    if (oldStatus === 'maintenance' || oldStatus === 'blocked') {
      throw new RpcError('failed-precondition', `Bed ${bed.label} is currently ${oldStatus}.`);
    }

    const targetEncRef = data.encounterId ? adminDb.collection('encounters').doc(data.encounterId) : null;
    const targetPatRef = data.patientId ? adminDb.collection('patients').doc(data.patientId) : null;

    const encSnap = targetEncRef ? await tx.get(targetEncRef) : null;
    const patSnap = targetPatRef ? await tx.get(targetPatRef) : null;

    const oldBedId = encSnap?.exists ? encSnap.data()?.bedId : patSnap?.exists ? patSnap.data()?.bedId : null;
    let oldBedSnap = null;
    let oldBedRef = null;
    if (oldBedId && oldBedId !== data.bedId) {
      oldBedRef = adminDb.collection('beds').doc(oldBedId);
      oldBedSnap = await tx.get(oldBedRef);
    }

    // Free previous bed if patient moved
    if (oldBedRef && oldBedSnap?.exists) {
      const ob = oldBedSnap.data()!;
      const obOldStatus = normalizeBedStatus(ob.status);
      tx.update(oldBedRef, {
        status: 'cleaning',
        patientId: null,
        encounterId: null,
        uhid: null,
        patientName: null,
        triage: null,
        updatedAt: FieldValue.serverTimestamp()
      });
      if (ob.wardId) {
        tx.set(
          adminDb.collection('wardStats').doc(ob.wardId),
          {
            [statField(obOldStatus)]: FieldValue.increment(-1),
            cleaning: FieldValue.increment(1),
            updatedAt: FieldValue.serverTimestamp()
          },
          { merge: true }
        );
      }
      tx.set(
        adminDb.collection('hospitalStats').doc('census'),
        {
          [statField(obOldStatus)]: FieldValue.increment(-1),
          cleaning: FieldValue.increment(1),
          updatedAt: FieldValue.serverTimestamp()
        },
        { merge: true }
      );
    }

    tx.update(bedRef, {
      status: 'occupied',
      patientId: data.patientId || null,
      encounterId: data.encounterId || null,
      uhid: data.uhid || null,
      patientName: data.patientName,
      triage: data.triage || null,
      occupiedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });

    if (oldStatus !== 'occupied') {
      if (bed.wardId) {
        tx.set(
          adminDb.collection('wardStats').doc(bed.wardId),
          {
            wardId: bed.wardId,
            departmentId: bed.departmentId,
            [statField(oldStatus)]: FieldValue.increment(-1),
            occupied: FieldValue.increment(1),
            updatedAt: FieldValue.serverTimestamp()
          },
          { merge: true }
        );
      }
      tx.set(
        adminDb.collection('hospitalStats').doc('census'),
        {
          [statField(oldStatus)]: FieldValue.increment(-1),
          occupied: FieldValue.increment(1),
          updatedAt: FieldValue.serverTimestamp()
        },
        { merge: true }
      );
    }

    if (targetEncRef && encSnap?.exists) {
      tx.update(targetEncRef, { bedId: data.bedId, bedLabel: bed.label, wardId: bed.wardId || null, updatedAt: FieldValue.serverTimestamp() });
    }
    if (targetPatRef && patSnap?.exists) {
      tx.update(targetPatRef, { bedId: data.bedId, bed: bed.label, updatedAt: FieldValue.serverTimestamp() });
    }

    tx.set(historyRef, {
      action: 'ASSIGN',
      bedId: data.bedId,
      bedLabel: bed.label,
      wardId: bed.wardId || null,
      departmentId: bed.departmentId,
      fromBedId: oldBedId || null,
      patientId: data.patientId || null,
      encounterId: data.encounterId || null,
      uhid: data.uhid || null,
      patientName: data.patientName,
      actorUid: caller.uid,
      actorName: caller.name,
      requestId: ctx.requestId,
      createdAt: FieldValue.serverTimestamp()
    });

    return { bedId: data.bedId, bedLabel: bed.label, departmentId: bed.departmentId, wardId: bed.wardId || null };
  });

  await writeAuditLog(adminDb, {
    departmentId: result.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'BED_ASSIGNED',
    entity: 'beds',
    entityId: data.bedId,
    requestId: ctx.requestId,
    uhid: data.uhid || null,
    encounterId: data.encounterId || null,
    patientId: data.patientId || null,
    patientName: data.patientName,
    details: `Assigned ${data.patientName} to ${result.bedLabel}`
  });

  return result;
}

export async function handleTransferBed(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { requiredPermission: 'beds.transfer' });
  const data = parseInput(transferBedSchema, raw);
  const { adminDb } = ensureAdmin();

  if (data.fromBedId === data.toBedId) {
    throw new RpcError('invalid-argument', 'Source and destination beds must differ.');
  }

  const fromRef = adminDb.collection('beds').doc(data.fromBedId);
  const toRef = adminDb.collection('beds').doc(data.toBedId);
  const historyRef = adminDb.collection('bedHistory').doc();

  const res = await adminDb.runTransaction(async (tx) => {
    const [fromSnap, toSnap] = await Promise.all([tx.get(fromRef), tx.get(toRef)]);
    if (!fromSnap.exists || !toSnap.exists) throw new RpcError('not-found', 'Source or destination bed not found.');

    const fromBed = fromSnap.data()!;
    const toBed = toSnap.data()!;

    if (caller.role !== 'superAdmin' && caller.departmentId !== fromBed.departmentId && caller.departmentId !== toBed.departmentId) {
      throw new RpcError('permission-denied', 'Cross-department transfer requires Super Admin or involved department.');
    }

    const toOldStatus = normalizeBedStatus(toBed.status);
    if (toOldStatus === 'occupied' || toOldStatus === 'blocked' || toOldStatus === 'maintenance') {
      throw new RpcError('failed-precondition', `Target bed ${toBed.label} is not available (${toOldStatus}).`);
    }

    const fromOldStatus = normalizeBedStatus(fromBed.status);

    tx.update(fromRef, {
      status: 'cleaning',
      patientId: null,
      encounterId: null,
      uhid: null,
      patientName: null,
      triage: null,
      updatedAt: FieldValue.serverTimestamp()
    });
    tx.update(toRef, {
      status: 'occupied',
      patientId: data.patientId || fromBed.patientId || null,
      encounterId: data.encounterId || fromBed.encounterId || null,
      uhid: data.uhid || fromBed.uhid || null,
      patientName: data.patientName || fromBed.patientName || 'Patient',
      triage: data.triage || fromBed.triage || null,
      occupiedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });

    if (fromBed.wardId && fromBed.wardId !== toBed.wardId) {
      tx.set(
        adminDb.collection('wardStats').doc(fromBed.wardId),
        { [statField(fromOldStatus)]: FieldValue.increment(-1), cleaning: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() },
        { merge: true }
      );
      if (toBed.wardId) {
        tx.set(
          adminDb.collection('wardStats').doc(toBed.wardId),
          { [statField(toOldStatus)]: FieldValue.increment(-1), occupied: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() },
          { merge: true }
        );
      }
    } else if (fromBed.wardId) {
      // Same ward: source goes fromOldStatus->cleaning, target goes toOldStatus->occupied
      const counts: Record<string, number> = {};
      const addDelta = (s: string, d: number) => {
        const k = statField(s);
        counts[k] = (counts[k] || 0) + d;
      };
      addDelta(fromOldStatus, -1);
      addDelta('cleaning', 1);
      addDelta(toOldStatus, -1);
      addDelta('occupied', 1);
      const delta: Record<string, any> = { updatedAt: FieldValue.serverTimestamp() };
      for (const [k, v] of Object.entries(counts)) {
        if (v !== 0) delta[k] = FieldValue.increment(v);
      }
      tx.set(adminDb.collection('wardStats').doc(fromBed.wardId), delta, { merge: true });
    }

    // Hospital census counter delta
    if (toOldStatus !== 'cleaning') {
      tx.set(
        adminDb.collection('hospitalStats').doc('census'),
        { [statField(toOldStatus)]: FieldValue.increment(-1), cleaning: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() },
        { merge: true }
      );
    }

    const encId = data.encounterId || fromBed.encounterId;
    if (encId) {
      tx.set(
        adminDb.collection('encounters').doc(encId),
        { bedId: data.toBedId, bedLabel: toBed.label, wardId: toBed.wardId || null, departmentId: toBed.departmentId, updatedAt: FieldValue.serverTimestamp() },
        { merge: true }
      );
    }
    const patId = data.patientId || fromBed.patientId;
    if (patId) {
      tx.set(
        adminDb.collection('patients').doc(patId),
        { bedId: data.toBedId, bed: toBed.label, updatedAt: FieldValue.serverTimestamp() },
        { merge: true }
      );
    }

    tx.set(historyRef, {
      action: 'TRANSFER',
      fromBedId: data.fromBedId,
      fromBedLabel: fromBed.label,
      toBedId: data.toBedId,
      toBedLabel: toBed.label,
      wardId: toBed.wardId || null,
      departmentId: toBed.departmentId,
      patientId: patId || null,
      encounterId: encId || null,
      uhid: data.uhid || fromBed.uhid || null,
      patientName: data.patientName,
      reason: data.reason,
      actorUid: caller.uid,
      actorName: caller.name,
      requestId: ctx.requestId,
      createdAt: FieldValue.serverTimestamp()
    });

    return { fromBedLabel: fromBed.label, toBedLabel: toBed.label, departmentId: toBed.departmentId };
  });

  await writeAuditLog(adminDb, {
    departmentId: res.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'BED_TRANSFERRED',
    entity: 'beds',
    entityId: data.toBedId,
    requestId: ctx.requestId,
    uhid: data.uhid || null,
    encounterId: data.encounterId || null,
    patientId: data.patientId || null,
    patientName: data.patientName,
    details: `Transferred ${data.patientName}: ${res.fromBedLabel} -> ${res.toBedLabel} (${data.reason})`
  });

  return res;
}

export async function handleReleaseBed(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { requiredPermission: 'beds.release' });
  const data = parseInput(releaseBedSchema, raw);
  const { adminDb } = ensureAdmin();

  const bedRef = adminDb.collection('beds').doc(data.bedId);
  const historyRef = adminDb.collection('bedHistory').doc();

  const res = await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(bedRef);
    if (!snap.exists) throw new RpcError('not-found', 'Bed not found.');
    const bed = snap.data()!;

    if (caller.role !== 'superAdmin' && caller.departmentId !== bed.departmentId) {
      throw new RpcError('permission-denied', 'Cannot release beds outside your department.');
    }

    const oldStatus = normalizeBedStatus(bed.status);
    const nextStatus = data.nextStatus;

    tx.update(bedRef, {
      status: nextStatus,
      patientId: null,
      encounterId: null,
      uhid: null,
      patientName: null,
      triage: null,
      updatedAt: FieldValue.serverTimestamp()
    });

    if (oldStatus !== nextStatus) {
      if (bed.wardId) {
        tx.set(
          adminDb.collection('wardStats').doc(bed.wardId),
          {
            [statField(oldStatus)]: FieldValue.increment(-1),
            [statField(nextStatus)]: FieldValue.increment(1),
            updatedAt: FieldValue.serverTimestamp()
          },
          { merge: true }
        );
      }
      tx.set(
        adminDb.collection('hospitalStats').doc('census'),
        {
          [statField(oldStatus)]: FieldValue.increment(-1),
          [statField(nextStatus)]: FieldValue.increment(1),
          updatedAt: FieldValue.serverTimestamp()
        },
        { merge: true }
      );
    }

    tx.set(historyRef, {
      action: 'RELEASE',
      bedId: data.bedId,
      bedLabel: bed.label,
      wardId: bed.wardId || null,
      departmentId: bed.departmentId,
      patientId: bed.patientId || null,
      encounterId: bed.encounterId || null,
      uhid: bed.uhid || null,
      patientName: bed.patientName || null,
      nextStatus,
      reason: data.reason,
      actorUid: caller.uid,
      actorName: caller.name,
      requestId: ctx.requestId,
      createdAt: FieldValue.serverTimestamp()
    });

    return { bedId: data.bedId, bedLabel: bed.label, status: nextStatus, departmentId: bed.departmentId };
  });

  await writeAuditLog(adminDb, {
    departmentId: res.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'BED_RELEASED',
    entity: 'beds',
    entityId: data.bedId,
    requestId: ctx.requestId,
    details: `Released ${res.bedLabel} -> ${res.status} (${data.reason})`
  });

  return res;
}

export async function handleSetBedStatus(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant', 'staff', 'pg'] });
  const data = parseInput(setBedStatusSchema, raw);
  const { adminDb } = ensureAdmin();

  const bedRef = adminDb.collection('beds').doc(data.bedId);
  const res = await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(bedRef);
    if (!snap.exists) throw new RpcError('not-found', 'Bed not found.');
    const bed = snap.data()!;

    if (caller.role !== 'superAdmin' && caller.departmentId !== bed.departmentId) {
      throw new RpcError('permission-denied', 'Cannot update bed status outside your department.');
    }

    const oldStatus = normalizeBedStatus(bed.status);
    if (oldStatus === 'occupied' && data.status !== 'occupied' && bed.patientId) {
      throw new RpcError('failed-precondition', 'Bed is occupied. Use releaseBed or transferBed first.');
    }

    const updates: Record<string, any> = {
      status: data.status,
      updatedAt: FieldValue.serverTimestamp()
    };
    if (data.isolationFlag !== undefined) updates.isolationFlag = data.isolationFlag;
    tx.update(bedRef, updates);

    if (oldStatus !== data.status) {
      if (bed.wardId) {
        tx.set(
          adminDb.collection('wardStats').doc(bed.wardId),
          {
            [statField(oldStatus)]: FieldValue.increment(-1),
            [statField(data.status)]: FieldValue.increment(1),
            updatedAt: FieldValue.serverTimestamp()
          },
          { merge: true }
        );
      }
      tx.set(
        adminDb.collection('hospitalStats').doc('census'),
        {
          [statField(oldStatus)]: FieldValue.increment(-1),
          [statField(data.status)]: FieldValue.increment(1),
          updatedAt: FieldValue.serverTimestamp()
        },
        { merge: true }
      );
    }

    tx.set(adminDb.collection('bedHistory').doc(), {
      action: 'STATUS_CHANGE',
      bedId: data.bedId,
      bedLabel: bed.label,
      wardId: bed.wardId || null,
      departmentId: bed.departmentId,
      fromStatus: oldStatus,
      toStatus: data.status,
      isolationFlag: data.isolationFlag ?? bed.isolationFlag ?? false,
      reason: data.reason,
      actorUid: caller.uid,
      actorName: caller.name,
      requestId: ctx.requestId,
      createdAt: FieldValue.serverTimestamp()
    });

    return { bedId: data.bedId, status: data.status, departmentId: bed.departmentId, label: bed.label };
  });

  await writeAuditLog(adminDb, {
    departmentId: res.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'BED_STATUS_CHANGED',
    entity: 'beds',
    entityId: data.bedId,
    requestId: ctx.requestId,
    details: `Set ${res.label} to ${data.status}${data.reason ? ` (${data.reason})` : ''}`
  });

  return res;
}
