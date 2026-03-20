'use client';

import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Sidebar from '@/components/Sidebar';

export default function AppLayout({ children }) {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/login');
    }
  }, [status, router]);

  useEffect(() => {
    if (session?.user?.role === 'COORDINATOR') {
      fetch('/api/change-requests?status=PENDING')
        .then((r) => r.json())
        .then((data) => {
          if (Array.isArray(data)) setPendingCount(data.length);
        })
        .catch(() => {});
    }
  }, [session]);

  if (status === 'loading') {
    return (
      <div className="loader" style={{ minHeight: '100vh' }}>
        <div className="spinner"></div>
      </div>
    );
  }

  if (!session) return null;

  return (
    <div className="app-container">
      <Sidebar pendingCount={pendingCount} />
      <main className="main-content">
        {children}
      </main>
    </div>
  );
}
