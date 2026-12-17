import { useState, useEffect, useMemo } from 'react';
import { doc, onSnapshot, collection, query, where, getDocs, limit } from '../firebase/firestore';
import { db } from '../firebase/config';
import { DailyStatsDoc, PatientRecord } from '../types/hms';

export function getIstDateKey(date = new Date()): string {
  const istOffsetMs = 330 * 60 * 1000;
  const ist = new Date(date.getTime() + istOffsetMs);
  const year = ist.getUTCFullYear();
  const month = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const day = String(ist.getUTCDate()).padStart(2, '0');
  return `${year}${month}${day}`;
}

export const useDashboardStats = (departmentId?: string | null, activePatients: PatientRecord[] = []) => {
  const effectiveDept = !departmentId || departmentId === 'ALL' ? 'dept-er' : departmentId;
  const [dailyStats, setDailyStats] = useState<DailyStatsDoc | null>(null);
  const [pendingAlerts, setPendingAlerts] = useState<{
    dueMeds: Array<{ patientId: string; patientName: string; bed: string | null; drug: string; status: string }>;
    pendingOrders: Array<{ patientId: string; patientName: string; bed: string | null; orderName: string; status: string }>;
  }>({ dueMeds: [], pendingOrders: [] });
  const [loading, setLoading] = useState(true);

  const dateKey = getIstDateKey();

  useEffect(() => {
    if (!effectiveDept) {
      setLoading(false);
      return;
    }
    const statDocId = `${effectiveDept}_${dateKey}`;
    setLoading(true);
    const unsub = onSnapshot(
      doc(db, 'dailyStats', statDocId),
      (snap) => {
        if (snap.exists()) {
          setDailyStats({ id: snap.id, ...(snap.data() as any) });
        } else {
          setDailyStats({
            id: statDocId,
            departmentId: effectiveDept,
            dateKey,
            arrivalsCount: 0,
            dischargedCount: 0,
            admittedCount: 0,
            referredCount: 0,
            lamaCount: 0,
            abscondedCount: 0,
            deathsCount: 0,
            hourlyArrivals: {}
          });
        }
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsub();
  }, [effectiveDept, dateKey]);

  // Fetch due/overdue meds and pending investigations for active ER patients
  useEffect(() => {
    let cancelled = false;
    const loadAlerts = async () => {
      if (!activePatients || activePatients.length === 0) {
        if (!cancelled) setPendingAlerts({ dueMeds: [], pendingOrders: [] });
        return;
      }

      const samplePatients = activePatients.slice(0, 15);
      const dueMeds: Array<{ patientId: string; patientName: string; bed: string | null; drug: string; status: string }> = [];
      const pendingOrders: Array<{ patientId: string; patientName: string; bed: string | null; orderName: string; status: string }> = [];

      await Promise.all(
        samplePatients.map(async (p) => {
          try {
            const [medsSnap, ordersSnap] = await Promise.all([
              getDocs(query(collection(db, 'patients', p.id, 'medications'), where('status', 'in', ['Due', 'Overdue']), limit(3))),
              getDocs(query(collection(db, 'patients', p.id, 'orders'), where('status', 'in', ['Ordered', 'Sample sent']), limit(3)))
            ]);

            medsSnap.forEach((m) => {
              const md = m.data();
              dueMeds.push({
                patientId: p.id,
                patientName: p.demographics?.name || (p as any).name,
                bed: p.bed,
                drug: `${md.name} (${md.dose})`,
                status: md.status
              });
            });

            ordersSnap.forEach((o) => {
              const od = o.data();
              pendingOrders.push({
                patientId: p.id,
                patientName: p.demographics?.name || (p as any).name,
                bed: p.bed,
                orderName: od.name,
                status: od.status
              });
            });
          } catch {
            // ignore individual read failures
          }
        })
      );

      if (!cancelled) {
        setPendingAlerts({ dueMeds, pendingOrders });
      }
    };

    loadAlerts();
    return () => {
      cancelled = true;
    };
  }, [activePatients]);

  const computed = useMemo(() => {
    const redCount = activePatients.filter((p) => p.triage === 'Red').length;
    const orangeCount = activePatients.filter((p) => p.triage === 'Orange').length;
    const yellowCount = activePatients.filter((p) => p.triage === 'Yellow').length;
    const greenCount = activePatients.filter((p) => p.triage === 'Green').length;
    const mlcCount = activePatients.filter((p) => p.mlc?.isMlc).length;

    // Average stay time across active + closed today if tracked
    let avgStayMinutes = 0;
    if (dailyStats?.closedCasesCount && dailyStats.closedCasesCount > 0 && dailyStats.totalStayMinutesClosed) {
      avgStayMinutes = Math.round(dailyStats.totalStayMinutesClosed / dailyStats.closedCasesCount);
    } else if (activePatients.length > 0) {
      const sum = activePatients.reduce((acc, p) => acc + ((p as any).minutesInER || 0), 0);
      avgStayMinutes = Math.round(sum / activePatients.length);
    }

    const hrs = Math.floor(avgStayMinutes / 60);
    const mins = avgStayMinutes % 60;
    const avgStayFormatted = avgStayMinutes > 0 ? `${hrs}h ${mins}m` : '0m';

    const hours = ['00:00', '02:00', '04:00', '06:00', '08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '22:00'];
    const hourlyMap = dailyStats?.hourlyArrivals || {};
    const hourlyArrivals = hours.map((slot, idx) => {
      const h1 = String(idx * 2).padStart(2, '0') + ':00';
      const h2 = String(idx * 2 + 1).padStart(2, '0') + ':00';
      return {
        time: slot,
        count: Number(hourlyMap[h1] || 0) + Number(hourlyMap[h2] || 0)
      };
    });

    const pgCounts: Record<string, { uid: string; name: string; count: number }> = {};
    activePatients.forEach((p) => {
      const uid = p.assignedPgUid || 'unassigned';
      const name = p.assignedPgName || 'Unassigned';
      if (!pgCounts[uid]) pgCounts[uid] = { uid, name, count: 0 };
      pgCounts[uid].count += 1;
    });

    return {
      patientsInERNow: activePatients.length,
      criticalRed: redCount,
      orangeCount,
      yellowCount,
      greenCount,
      mlcCount,
      arrivalsToday: dailyStats?.arrivalsCount ?? activePatients.length,
      dischargedToday: dailyStats?.dischargedCount ?? 0,
      admittedToday: dailyStats?.admittedCount ?? 0,
      deathsToday: dailyStats?.deathsCount ?? 0,
      avgStayTime: avgStayFormatted,
      hourlyArrivals,
      pgLoad: Object.values(pgCounts).sort((a, b) => b.count - a.count)
    };
  }, [activePatients, dailyStats]);

  return {
    dailyStats,
    ...computed,
    pendingAlerts,
    loading
  };
};
