'use client';

import AppLayout from '@/components/AppLayout';
import { useSession } from 'next-auth/react';
import { useState, useEffect, useMemo } from 'react';
import { format, addWeeks, subWeeks, startOfWeek, addDays, isToday } from 'date-fns';
import { es } from 'date-fns/locale';

const DAY_NAMES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const CATEGORY_LABELS = {
  ALL: '📋 Todos',
  PROGRAMMING: '🏥 Programación',
  EMERGENCY: '🚨 Urgencias',
  SATURDAY: '📅 Sábados',
  SUNDAY_HOLIDAY: '🎌 Dom/Festivos',
};

const SHIFT_LABELS = {
  AM: 'AM (7-13h)',
  PM: 'PM (13-19h)',
  NOCHE: 'Noche (19-7h)',
  CENIZO: 'Cenizo (16-23h)',
};

// Colombian holidays (for visual indicators)
const HOLIDAYS_2026_2027 = [
  '2026-01-01','2026-01-12','2026-03-23','2026-04-02','2026-04-03',
  '2026-05-01','2026-05-18','2026-06-08','2026-06-15','2026-06-29',
  '2026-07-20','2026-08-07','2026-08-17','2026-10-12','2026-11-02',
  '2026-11-16','2026-12-08','2026-12-25',
  '2027-01-01','2027-01-11','2027-03-22','2027-03-25','2027-03-26',
  '2027-05-01','2027-05-10','2027-05-31','2027-06-07','2027-07-05',
  '2027-07-20','2027-08-07','2027-08-16','2027-10-18','2027-11-01',
  '2027-11-15','2027-12-08','2027-12-25',
];
const holidaySet = new Set(HOLIDAYS_2026_2027);

export default function CalendarioPage() {
  const { data: session } = useSession();
  const [weekStart, setWeekStart] = useState(() =>
    startOfWeek(new Date(), { weekStartsOn: 1 })
  );
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState('ALL');

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`/api/assignments?weekStart=${weekStart.toISOString()}`);
        const data = await res.json();
        setAssignments(data?.assignments || []);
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

  // Filter by category
  const filteredAssignments = useMemo(() => {
    if (activeCategory === 'ALL') return assignments;
    return assignments.filter((a) => a.category === activeCategory);
  }, [assignments, activeCategory]);

  // Group assignments by category for section views
  const categorizedAssignments = useMemo(() => {
    const groups = {};
    assignments.forEach((a) => {
      if (!groups[a.category]) groups[a.category] = [];
      groups[a.category].push(a);
    });
    return groups;
  }, [assignments]);

  // Get unique doctors from filtered assignments
  const doctors = useMemo(() => {
    const docs = {};
    filteredAssignments.forEach((a) => {
      if (a.user && !docs[a.userId]) {
        docs[a.userId] = a.user;
      }
    });
    return Object.values(docs).sort((a, b) => a.name.localeCompare(b.name));
  }, [filteredAssignments]);

  // Build lookup: { `${userId}-${dateStr}`: [assignments] }
  const assignmentMap = useMemo(() => {
    const map = {};
    filteredAssignments.forEach((a) => {
      const key = `${a.userId}-${a.date?.split('T')[0]}`;
      if (!map[key]) map[key] = [];
      map[key].push(a);
    });
    return map;
  }, [filteredAssignments]);

  // Saturday assignments for room view
  const saturdayAssignments = useMemo(() => {
    return (categorizedAssignments['SATURDAY'] || []).sort(
      (a, b) => (a.roomNumber || 0) - (b.roomNumber || 0)
    );
  }, [categorizedAssignments]);

  // Sunday/Holiday assignments
  const sundayHolidayAssignments = useMemo(() => {
    return (categorizedAssignments['SUNDAY_HOLIDAY'] || []);
  }, [categorizedAssignments]);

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

        {/* Category tabs */}
        <div className="category-tabs">
          {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
            <button
              key={key}
              className={`category-tab ${activeCategory === key ? 'active' : ''}`}
              onClick={() => setActiveCategory(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="loader"><div className="spinner"></div></div>
        ) : (
          <>
            {/* Saturday Room View */}
            {(activeCategory === 'ALL' || activeCategory === 'SATURDAY') && saturdayAssignments.length > 0 && (
              <div className="card" style={{ marginBottom: '24px' }}>
                <div className="card-header">
                  <h3>📅 Sábado — Asignación por Sala</h3>
                </div>
                <div className="card-body" style={{ padding: 0 }}>
                  <div className="table-container">
                    <table className="saturday-table">
                      <thead>
                        <tr>
                          <th>Sala</th>
                          <th>Doctor Asignado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {saturdayAssignments.map((a) => (
                          <tr key={a.id}>
                            <td className="room-number">Sala {a.roomNumber}</td>
                            <td>{a.user?.name}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* Sunday/Holiday View */}
            {(activeCategory === 'ALL' || activeCategory === 'SUNDAY_HOLIDAY') && sundayHolidayAssignments.length > 0 && (
              <div className="card" style={{ marginBottom: '24px' }}>
                <div className="card-header">
                  <h3>🎌 Domingos y Festivos</h3>
                </div>
                <div className="card-body" style={{ padding: 0 }}>
                  <div className="table-container">
                    <table>
                      <thead>
                        <tr>
                          <th>Fecha</th>
                          <th>Doctor</th>
                          <th>Turno</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sundayHolidayAssignments.map((a) => (
                          <tr key={a.id}>
                            <td>
                              {new Date(a.date).toLocaleDateString('es-CO', {
                                weekday: 'short', day: 'numeric', month: 'short',
                              })}
                              {holidaySet.has(a.date?.split('T')[0]) && (
                                <span className="holiday-indicator" style={{ marginLeft: '8px' }}>
                                  🎌 Festivo
                                </span>
                              )}
                            </td>
                            <td>{a.user?.name}</td>
                            <td>
                              <span className={`shift-badge ${a.shift.toLowerCase()}`}>
                                {a.shift}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* Main Calendar Grid (Programming + Emergency) */}
            {doctors.length === 0 && activeCategory !== 'SATURDAY' && activeCategory !== 'SUNDAY_HOLIDAY' ? (
              <div className="empty-state">
                <div className="empty-icon">📅</div>
                <h4>No hay asignaciones para esta semana</h4>
                <p>El coordinador debe generar las asignaciones desde el Dashboard.</p>
              </div>
            ) : (activeCategory !== 'SATURDAY' && activeCategory !== 'SUNDAY_HOLIDAY') && doctors.length > 0 && (
              <div style={{ overflowX: 'auto' }}>
                <div className="calendar-grid">
                  {/* Header row */}
                  <div className="calendar-header-cell" style={{ background: 'var(--bg-secondary)' }}>
                    <span className="day-name">Doctor</span>
                  </div>
                  {days.map((day, i) => {
                    const dateStr = format(day, 'yyyy-MM-dd');
                    const isHoliday = holidaySet.has(dateStr);
                    return (
                      <div
                        key={i}
                        className={`calendar-header-cell ${isToday(day) ? 'today' : ''} ${isHoliday ? 'day-holiday' : ''}`}
                      >
                        <div className="day-name">{DAY_NAMES[i]}</div>
                        <div className="day-date">{format(day, 'd MMM', { locale: es })}</div>
                        {isHoliday && <div className="holiday-indicator">🎌</div>}
                      </div>
                    );
                  })}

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
                                title={`${SHIFT_LABELS[a.shift] || a.shift} — ${a.category}`}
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
          </>
        )}
      </div>
    </AppLayout>
  );
}
