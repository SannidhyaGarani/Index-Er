import { useState, useEffect } from 'react';
import { collection, onSnapshot, orderBy, query, where, limit } from '../firebase/firestore';
import { db } from '../firebase/config';
import { ActivityDoc } from '../types/hms';

export const formatRelativeTime = (createdAt: any): string => {
  if (!createdAt) return 'Just now';
  const date = createdAt?.toDate ? createdAt.toDate() : new Date(createdAt);
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

export const useActivityFeed = (departmentId?: string | null, maxItems = 15) => {
  const effectiveDept = !departmentId || departmentId === 'ALL' ? 'dept-er' : departmentId;
  const [activityFeed, setActivityFeed] = useState<(ActivityDoc & { author: string; action: string; timestamp: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!effectiveDept) {
      setActivityFeed([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const q = query(
      collection(db, 'activity'),
      where('departmentId', '==', effectiveDept),
      orderBy('createdAt', 'desc'),
      limit(maxItems)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ...data,
            author: data.authorName || 'Clinical Staff',
            action: data.text || '',
            timestamp: formatRelativeTime(data.createdAt)
          };
        }) as any[];
        setActivityFeed(items);
        setError(null);
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );

    return () => unsub();
  }, [effectiveDept, maxItems]);

  return { activityFeed, loading, error };
};
