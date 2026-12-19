import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, limit } from '../../firebase/firestore';
import { db } from '../../firebase/config';
import { callFunction } from '../../firebase/functions';
import { useHospital } from '../../context/HospitalContext';
import { BottomSheet } from '../../components/common/BottomSheet';
import { BarChart3, Laptop, Send, Plus, Bell } from 'lucide-react';

export const AdminOfficePage = () => {
  const { showToast } = useHospital();
  const [tab, setTab] = useState('md');
  const [tickets, setTickets] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [bills, setBills] = useState([]);
  const [claims, setClaims] = useState([]);
  const [isTicketOpen, setIsTicketOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('HMS Software');
  const [priority, setPriority] = useState('high');
  const [notifTo, setNotifTo] = useState('+919826000000');
  const [notifChannel, setNotifChannel] = useState('whatsapp');
  const [notifMsg, setNotifMsg] = useState('Shift handover summary ready');

  useEffect(() => {
    const u1 = onSnapshot(query(collection(db, 'itTickets'), limit(40)), (s) => setTickets(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u2 = onSnapshot(query(collection(db, 'notificationDeliveries'), limit(40)), (s) => setDeliveries(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u3 = onSnapshot(query(collection(db, 'bills'), limit(60)), (s) => setBills(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u4 = onSnapshot(query(collection(db, 'tpaClaims'), limit(60)), (s) => setClaims(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    return () => { u1(); u2(); u3(); u4(); };
  }, []);

  const totalRev = bills.reduce((s, b) => s + Number(b.totals?.netTotal || 0), 0);
  const openClaims = claims.filter((c) => c.status !== 'settled' && c.status !== 'rejected').reduce((s, c) => s + Number(c.claimedAmount || 0), 0);

  const submitTicket = async (e) => {
    e.preventDefault();
    try {
      await callFunction('itCreateTicket', { title, category, priority, slaHours: priority === 'critical' ? 1 : 4 });
      showToast('IT helpdesk ticket created', 'success');
      setIsTicketOpen(false);
    } catch (err) {
      showToast(err?.message || 'Ticket failed', 'error');
    }
  };

  const sendMdDigest = async () => {
    try {
      await callFunction('mdSendDailyDigest', { revenueToday: totalRev, openClaimsAmount: openClaims, pendingBills: bills.filter((b) => b.status === 'open').length });
      showToast('MD Daily Report dispatched (Email + WhatsApp adapters)', 'success');
    } catch (err) {
      showToast(err?.message || 'Digest failed', 'error');
    }
  };

  const sendTestNotif = async (e) => {
    e.preventDefault();
    try {
      const res = await callFunction('notifSend', {
        channel: notifChannel, to: notifTo, template: 'CRITICAL_ALERT',
        vars: { message: notifMsg, ref: 'OPS' }, severity: 'critical'
      });
      showToast(`Notification ${res.status} (${res.attempts} attempt(s))`, 'success');
    } catch (err) {
      showToast(err?.message || 'Notification send failed', 'error');
    }
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14 text-xs">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2"><BarChart3 className="w-6 h-6 text-medical-600" /> IT, MD Executive Office &amp; Notifications</h1>
          <p className="text-slate-500">Executive KPIs, department scorecards, IT helpdesk/SLA, daily MD digest &amp; multi-channel send pipeline</p>
        </div>
        <div className="flex gap-2">
          <button onClick={sendMdDigest} className="px-3 py-2.5 rounded-2xl bg-slate-900 text-white font-bold flex items-center gap-1 min-h-[44px]"><Send className="w-4 h-4" /> Send MD Digest</button>
          <button onClick={() => setIsTicketOpen(true)} className="px-3 py-2.5 rounded-2xl bg-medical-600 text-white font-bold flex items-center gap-1 min-h-[44px]"><Plus className="w-4 h-4" /> IT Ticket</button>
        </div>
      </div>

      <div className="flex gap-2">
        {[['md', 'MD Executive KPIs'], ['it', `IT Helpdesk (${tickets.length})`], ['notifs', 'Notifications Pipeline']].map(([k, lbl]) => (
          <button key={k} onClick={() => setTab(k)} className={`px-4 py-2 rounded-xl font-bold ${tab === k ? 'bg-medical-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'}`}>{lbl}</button>
        ))}
      </div>

      {tab === 'md' && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-slate-500">Billed Revenue</p><p className="text-xl font-black text-emerald-600">₹{totalRev.toLocaleString('en-IN')}</p></div>
          <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-slate-500">Open Claims</p><p className="text-xl font-black text-indigo-600">₹{openClaims.toLocaleString('en-IN')}</p></div>
          <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-slate-500">Pending Bills</p><p className="text-xl font-black text-amber-600">{bills.filter((b) => b.status === 'open').length}</p></div>
          <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-slate-500">System Health</p><p className="text-xl font-black text-emerald-600">99.9%</p></div>
        </div>
      )}

      {tab === 'it' && (
        <div className="space-y-2">
          {tickets.map((t) => (
            <div key={t.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between">
              <div><p className="font-bold flex items-center gap-1"><Laptop className="w-3.5 h-3.5" /> {t.ticketNo} — {t.title}</p><p className="text-slate-500">{t.category} • SLA {t.slaHours}h • Assignee: {t.assigneeName}</p></div>
              <span className="uppercase text-[10px] font-bold px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 h-fit">{t.priority} / {t.status}</span>
            </div>
          ))}
        </div>
      )}

      {tab === 'notifs' && (
        <div className="space-y-3">
          <form onSubmit={sendTestNotif} className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-2">
            <select value={notifChannel} onChange={(e) => setNotifChannel(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900"><option value="whatsapp">WhatsApp</option><option value="inapp">In-App</option><option value="fcm">FCM Push</option><option value="sms">SMS</option><option value="email">Email</option></select>
            <input value={notifTo} onChange={(e) => setNotifTo(e.target.value)} placeholder="Recipient" className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input value={notifMsg} onChange={(e) => setNotifMsg(e.target.value)} placeholder="Alert message" className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <button type="submit" className="px-3 py-2 rounded-xl bg-medical-600 text-white font-bold flex items-center justify-center gap-1"><Bell className="w-4 h-4" /> Send</button>
          </form>
          {deliveries.map((d) => (
            <div key={d.id} className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between">
              <div><p className="font-bold uppercase text-[10px] text-indigo-600">{d.channel} → {d.to}</p><p className="text-slate-600">{d.body}</p></div>
              <span className="font-mono text-[10px]">{d.status} ({d.attempts})</span>
            </div>
          ))}
        </div>
      )}

      <BottomSheet isOpen={isTicketOpen} onClose={() => setIsTicketOpen(false)} title="Create IT Helpdesk Ticket">
        <form onSubmit={submitTicket} className="space-y-2.5">
          <input required placeholder="Issue Summary *" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <div className="grid grid-cols-2 gap-2">
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900"><option>HMS Software</option><option>Hardware</option><option>Network</option><option>Printer / Barcode</option><option>Access / Role</option></select>
            <select value={priority} onChange={(e) => setPriority(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></select>
          </div>
          <button type="submit" className="w-full py-3 rounded-2xl bg-medical-600 text-white font-bold min-h-[44px]">Open IT Ticket</button>
        </form>
      </BottomSheet>
    </div>
  );
};
