'use client';

import AppLayout from '@/components/AppLayout';
import { useSession } from 'next-auth/react';
import { useState, useEffect, useMemo } from 'react';

const SHIFT_ORDER = ['AM', 'PM', 'CENIZO', 'NOCHE'];

const SHIFT_CONFIG = {
  AM:     { icon: '🌅', label: 'Turno AM', time: '7:00 – 13:00' },
  PM:     { icon: '🌆', label: 'Turno PM', time: '13:00 – 19:00' },
  CENIZO: { icon: '🔥', label: 'Cenizo',   time: '16:00 – 23:00' },
  NOCHE:  { icon: '🌙', label: 'Noche',    time: '19:00 – 7:00' },
};

const CATEGORY_LABELS = {
  PROGRAMMING: 'Prog.',
  EMERGENCY: 'Urg.',
  SATURDAY: 'Sáb.',
  SUNDAY_HOLIDAY: 'Fest.',
};

/**
 * Convert a date string (YYYY-MM-DD) to a Date at midnight UTC.
 */
function toUTCDate(dateStr) {
  return new Date(dateStr + 'T00:00:00Z');
}

/**
 * Format a UTC Date to YYYY-MM-DD (safe for @db.Date columns).
 */
function toDateStr(date) {
  const d = new Date(date);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Get the 3 date strings: [day-1, day, day+1] from a center date string.
 */
function getThreeDays(centerDateStr) {
  const center = toUTCDate(centerDateStr);
  const prev = new Date(center);
  prev.setUTCDate(prev.getUTCDate() - 1);
  const next = new Date(center);
  next.setUTCDate(next.getUTCDate() + 1);
  return [toDateStr(prev), centerDateStr, toDateStr(next)];
}

/**
 * Get today's date string in UTC.
 */
function getTodayStr() {
  const now = new Date();
  // Use Colombia time (UTC-5) for "today" so it matches the user's wall clock
  const co = new Date(now.getTime() - 5 * 60 * 60 * 1000);
  return toDateStr(co);
}

export default function VistaDiariaPage() {
  const { data: session } = useSession();
  const [selectedDate, setSelectedDate] = useState(getTodayStr);
  const [assignments, setAssignments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);

  const threeDays = useMemo(() => getThreeDays(selectedDate), [selectedDate]);

  // Fetch assignments for the 3-day range + all doctors
  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const startDate = toUTCDate(threeDays[0]).toISOString();
        const endDate = toUTCDate(threeDays[2]).toISOString();

        const [assignRes, docRes] = await Promise.all([
          fetch(`/api/assignments?weekStart=${startDate}&endDate=${endDate}`),
          fetch('/api/doctors'),
        ]);

        const assignData = await assignRes.json();
        const docData = await docRes.json();

        setAssignments(assignData?.assignments || []);
        setDoctors(
          (Array.isArray(docData) ? docData : [])
            .filter((d) => d.role === 'DOCTOR' && d.active)
            .sort((a, b) => a.name.localeCompare(b.name))
        );
      } catch (error) {
        console.error('Error loading daily view:', error);
      } finally {
        setLoading(false);
      }
    }
    if (session) load();
  }, [session, threeDays]);

  // Group assignments by date → shift
  const assignmentsByDay = useMemo(() => {
    const map = {};
    for (const ds of threeDays) {
      map[ds] = { AM: [], PM: [], CENIZO: [], NOCHE: [] };
    }
    assignments.forEach((a) => {
      const ds = a.date?.split('T')[0];
      if (map[ds] && map[ds][a.shift]) {
        map[ds][a.shift].push(a);
      }
    });
    return map;
  }, [assignments, threeDays]);

  // Calculate available doctors per day (not assigned to any shift)
  const availableByDay = useMemo(() => {
    const map = {};
    for (const ds of threeDays) {
      const assignedIds = new Set();
      const dayAssignments = assignmentsByDay[ds] || {};
      Object.values(dayAssignments).forEach((arr) => {
        arr.forEach((a) => assignedIds.add(a.userId));
      });
      map[ds] = doctors.filter((d) => !assignedIds.has(d.id));
    }
    return map;
  }, [assignmentsByDay, doctors, threeDays]);

  // Navigate days
  const goPrev = () => {
    const d = toUTCDate(selectedDate);
    d.setUTCDate(d.getUTCDate() - 1);
    setSelectedDate(toDateStr(d));
  };
  const goNext = () => {
    const d = toUTCDate(selectedDate);
    d.setUTCDate(d.getUTCDate() + 1);
    setSelectedDate(toDateStr(d));
  };
  const goToday = () => setSelectedDate(getTodayStr());

  return (
    <AppLayout>
      <div className="page-header">
        <div>
          <h2>👁️ Vista Diaria</h2>
          <p className="page-header-subtitle">Programación completa de 3 días — disponibilidad al instante</p>
        </div>
      </div>

      <div className="page-body">
        {/* Date navigation */}
        <div className="week-nav">
          <button onClick={goPrev}>◀ Día anterior</button>
          <input
            type="date"
            className="form-input"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            style={{ maxWidth: '200px', textAlign: 'center' }}
          />
          <button onClick={goNext}>Día siguiente ▶</button>
          <button className="btn btn-ghost btn-sm" onClick={goToday}>
            Hoy
          </button>
        </div>

        {loading ? (
          <div className="loader"><div className="spinner"></div></div>
        ) : (
          <div className="daily-view-grid">
            {threeDays.map((dateStr, colIdx) => {
              const isSelected = dateStr === selectedDate;
              const dateObj = toUTCDate(dateStr);
              const dayLabel = dateObj.toLocaleDateString('es-CO', {
                timeZone: 'UTC',
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              });
              const dayShifts = assignmentsByDay[dateStr] || {};
              const available = availableByDay[dateStr] || [];
              const totalAssigned = Object.values(dayShifts).reduce((sum, arr) => {
                const uniqueIds = new Set(arr.map(a => a.userId));
                return sum + uniqueIds.size;
              }, 0);

              return (
                <div
                  key={dateStr}
                  className={`day-column ${isSelected ? 'selected' : ''}`}
                >
                  {/* Day header */}
                  <div className="day-column-header">
                    <div className="day-column-title" style={{ textTransform: 'capitalize' }}>
                      {dayLabel}
                    </div>
                    <div className="day-column-stats">
                      <span className="day-stat occupied">{totalAssigned} ocupados</span>
                      <span className="day-stat available">{available.length} disponibles</span>
                    </div>
                  </div>

                  {/* Shift sections */}
                  {SHIFT_ORDER.map((shift) => {
                    const shiftAssignments = dayShifts[shift] || [];
                    if (shiftAssignments.length === 0) return null;

                    const config = SHIFT_CONFIG[shift];
                    return (
                      <div key={shift} className="shift-section">
                        <div className="shift-section-header">
                          <span className="shift-section-icon">{config.icon}</span>
                          <span className="shift-section-label">{config.label}</span>
                          <span className="shift-section-time">{config.time}</span>
                          <span className="shift-section-count">{shiftAssignments.length}</span>
                        </div>
                        <div className="shift-section-body">
                          {shiftAssignments
                            .sort((a, b) => (a.user?.name || '').localeCompare(b.user?.name || ''))
                            .map((a) => (
                            <div key={a.id} className="shift-doctor-row">
                              <span className="shift-doctor-name">{a.user?.name}</span>
                              <div className="shift-doctor-tags">
                                <span className={`category-badge ${a.category.toLowerCase()}`}>
                                  {CATEGORY_LABELS[a.category] || a.category}
                                </span>
                                {a.roomNumber && (
                                  <span className="room-tag">Sala {a.roomNumber}</span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}

                  {/* Available doctors */}
                  <div className="shift-section available-section">
                    <div className="shift-section-header available-header">
                      <span className="shift-section-icon">✅</span>
                      <span className="shift-section-label">Disponibles</span>
                      <span className="shift-section-count available-count">{available.length}</span>
                    </div>
                    <div className="shift-section-body">
                      {available.length === 0 ? (
                        <div className="shift-doctor-row" style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>
                          Todos los doctores tienen asignación
                        </div>
                      ) : (
                        available.map((doc) => (
                          <div key={doc.id} className="shift-doctor-row available-doctor">
                            <span className="shift-doctor-name">{doc.name}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
