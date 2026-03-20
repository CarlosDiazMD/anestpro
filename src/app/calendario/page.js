'use client';

import AppLayout from '@/components/AppLayout';
import { useSession } from 'next-auth/react';
import { useState, useEffect, useMemo } from 'react';
import { format, addWeeks, subWeeks, startOfWeek, addDays, isToday } from 'date-fns';
import { es } from 'date-fns/locale';

const DAY_NAMES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export default function CalendarioPage() {
  const { data: session } = useSession();
  const [weekStart, setWeekStart] = useState(() =>
    startOfWeek(new Date(), { weekStartsOn: 1 })
  );
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [doctors, setDoctors] = useState([]);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`/api/assignments?weekStart=${weekStart.toISOString()}`);
        const data = await res.json();
        setAssignments(data?.assignments || []);

        // Extract unique doctors
        const docs = {};
        (data?.assignments || []).forEach((a) => {
          if (a.user && !docs[a.userId]) {
            docs[a.userId] = a.user;
          }
        });
        setDoctors(Object.values(docs).sort((a, b) => a.name.localeCompare(b.name)));
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [weekStart]);

  const days = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  }, [weekStart]);

  const weekLabel = useMemo(() => {
    const end = addDays(weekStart, 6);
    return `${format(weekStart, "d 'de' MMMM", { locale: es })} - ${format(end, "d 'de' MMMM yyyy", { locale: es })}`;
  }, [weekStart]);

  // Build lookup: { `${userId}-${dateStr}`: [shifts] }
  const assignmentMap = useMemo(() => {
    const map = {};
    assignments.forEach((a) => {
      const key = `${a.userId}-${a.date?.split('T')[0]}`;
      if (!map[key]) map[key] = [];
      map[key].push(a);
    });
    return map;
  }, [assignments]);

  return (
    <AppLayout>
      <div className="page-header">
        <div>
          <h2>📅 Calendario Semanal</h2>
          <p className="page-header-subtitle">Vista de asignaciones de la semana</p>
        </div>
      </div>

      <div className="page-body">
        <div className="week-nav">
          <button onClick={() => setWeekStart((w) => subWeeks(w, 1))}>◀ Anterior</button>
          <div className="week-label">{weekLabel}</div>
          <button onClick={() => setWeekStart((w) => addWeeks(w, 1))}>Siguiente ▶</button>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setWeekStart(startOfWeek(new Date(), { weekStartsOn: 1 }))}
          >
            Hoy
          </button>
        </div>

        {loading ? (
          <div className="loader"><div className="spinner"></div></div>
        ) : doctors.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📅</div>
            <h4>No hay asignaciones para esta semana</h4>
            <p>El coordinador debe generar las asignaciones desde el Dashboard.</p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <div className="calendar-grid">
              {/* Header row */}
              <div className="calendar-header-cell" style={{ background: 'var(--bg-secondary)' }}>
                <span className="day-name">Doctor</span>
              </div>
              {days.map((day, i) => (
                <div
                  key={i}
                  className={`calendar-header-cell ${isToday(day) ? 'today' : ''}`}
                >
                  <div className="day-name">{DAY_NAMES[i]}</div>
                  <div className="day-date">{format(day, 'd MMM', { locale: es })}</div>
                </div>
              ))}

              {/* Doctor rows */}
              {doctors.map((doc) => (
                <>
                  <div key={`name-${doc.id}`} className="calendar-name-cell">
                    {doc.name}
                  </div>
                  {days.map((day, i) => {
                    const dateStr = format(day, 'yyyy-MM-dd');
                    const key = `${doc.id}-${dateStr}`;
                    const dayAssignments = assignmentMap[key] || [];

                    return (
                      <div
                        key={`cell-${doc.id}-${i}`}
                        className={`calendar-cell ${isToday(day) ? 'today' : ''}`}
                      >
                        {dayAssignments.map((a) => (
                          <span
                            key={a.id}
                            className={`shift-badge ${a.shift.toLowerCase()} ${a.status === 'CANCELLED' ? 'cancelled' : ''}`}
                          >
                            {a.shift}
                          </span>
                        ))}
                      </div>
                    );
                  })}
                </>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
