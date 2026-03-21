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

  // Group assignments by date → category → shift
  // Saturday room assignments (shift=AM, category=SATURDAY) also count as PM
  const structuredByDay = useMemo(() => {
    const map = {};
    for (const ds of threeDays) {
      map[ds] = {
        emergency: { AM: [], PM: [], CENIZO: [], NOCHE: [] },
        programming: { AM: [], PM: [] },
        saturday: [],        // room-based, no shift split
        sundayHoliday: [],   // flat list
        allAssignedIds: new Set(),
      };
    }

    assignments.forEach((a) => {
      const ds = a.date?.split('T')[0];
      if (!map[ds]) return;

      map[ds].allAssignedIds.add(a.userId);

      if (a.category === 'EMERGENCY') {
        if (map[ds].emergency[a.shift]) map[ds].emergency[a.shift].push(a);
      } else if (a.category === 'SATURDAY') {
        map[ds].saturday.push(a);
        // Saturday room doctors also cover PM — mark them as assigned (already done by allAssignedIds)
      } else if (a.category === 'SUNDAY_HOLIDAY') {
        map[ds].sundayHoliday.push(a);
      } else {
        // PROGRAMMING
        if (map[ds].programming[a.shift]) map[ds].programming[a.shift].push(a);
      }
    });
    return map;
  }, [assignments, threeDays]);

  // Calculate available doctors per day
  const availableByDay = useMemo(() => {
    const map = {};
    for (const ds of threeDays) {
      const assignedIds = structuredByDay[ds]?.allAssignedIds || new Set();
      map[ds] = doctors.filter((d) => !assignedIds.has(d.id));
    }
    return map;
  }, [structuredByDay, doctors, threeDays]);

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
            {threeDays.map((dateStr) => {
              const isSelected = dateStr === selectedDate;
              const dateObj = toUTCDate(dateStr);
              const dayLabel = dateObj.toLocaleDateString('es-CO', {
                timeZone: 'UTC',
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              });
              const dayData = structuredByDay[dateStr] || {};
              const available = availableByDay[dateStr] || [];
              const totalAssigned = (dayData.allAssignedIds || new Set()).size;

              const emergency = dayData.emergency || {};
              const programming = dayData.programming || {};
              const saturday = dayData.saturday || [];
              const sundayHoliday = dayData.sundayHoliday || [];

              // Helper to render a doctor row
              const DoctorRow = ({ a, extraTag }) => (
                <div className="shift-doctor-row">
                  <span className="shift-doctor-name">{a.user?.name}</span>
                  <div className="shift-doctor-tags">
                    <span className={`category-badge ${a.category.toLowerCase()}`}>
                      {CATEGORY_LABELS[a.category] || a.category}
                    </span>
                    {a.roomNumber && <span className="room-tag">Sala {a.roomNumber}</span>}
                    {extraTag}
                  </div>
                </div>
              );

              // Helper to render a shift block within a category
              const ShiftBlock = ({ shift, items }) => {
                if (!items || items.length === 0) return null;
                const config = SHIFT_CONFIG[shift];
                return (
                  <div className="shift-sub-block">
                    <div className="shift-sub-header">
                      <span>{config.icon} {config.label}</span>
                      <span className="shift-section-count">{items.length}</span>
                    </div>
                    {items
                      .sort((a, b) => (a.user?.name || '').localeCompare(b.user?.name || ''))
                      .map((a) => <DoctorRow key={a.id} a={a} />)}
                  </div>
                );
              };

              // Check if categories have any data
              const hasEmergency = SHIFT_ORDER.some(s => (emergency[s] || []).length > 0);
              const hasProgramming = ['AM', 'PM'].some(s => (programming[s] || []).length > 0);
              const hasSaturday = saturday.length > 0;
              const hasSundayHoliday = sundayHoliday.length > 0;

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

                  {/* 🚨 URGENCIAS — on top */}
                  {hasEmergency && (
                    <div className="shift-section category-section-emergency">
                      <div className="shift-section-header emergency-section-head">
                        <span className="shift-section-icon">🚨</span>
                        <span className="shift-section-label">Urgencias</span>
                      </div>
                      <div className="shift-section-body">
                        {SHIFT_ORDER.map(s => (
                          <ShiftBlock key={s} shift={s} items={emergency[s]} />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 🏥 PROGRAMACIÓN */}
                  {hasProgramming && (
                    <div className="shift-section">
                      <div className="shift-section-header">
                        <span className="shift-section-icon">🏥</span>
                        <span className="shift-section-label">Programación</span>
                      </div>
                      <div className="shift-section-body">
                        {['AM', 'PM'].map(s => (
                          <ShiftBlock key={s} shift={s} items={programming[s]} />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 📅 SÁBADO — Salas (AM / PM) */}
                  {hasSaturday && (
                    <div className="shift-section">
                      <div className="shift-section-header">
                        <span className="shift-section-icon">📅</span>
                        <span className="shift-section-label">Sábado — Salas</span>
                        <span className="shift-section-count">{saturday.length}</span>
                      </div>
                      <div className="shift-section-body">
                        <ShiftBlock
                          shift="AM"
                          items={saturday
                            .sort((a, b) => (a.roomNumber || 0) - (b.roomNumber || 0))}
                        />
                        <ShiftBlock
                          shift="PM"
                          items={saturday
                            .sort((a, b) => (a.roomNumber || 0) - (b.roomNumber || 0))
                            .map(a => ({ ...a, id: a.id + '-pm', shift: 'PM' }))}
                        />
                      </div>
                    </div>
                  )}

                  {/* 🎌 DOM/FESTIVOS */}
                  {hasSundayHoliday && (
                    <div className="shift-section">
                      <div className="shift-section-header">
                        <span className="shift-section-icon">🎌</span>
                        <span className="shift-section-label">Dom / Festivo</span>
                        <span className="shift-section-count">{sundayHoliday.length}</span>
                      </div>
                      <div className="shift-section-body">
                        {['AM', 'PM'].map(shift => {
                          const items = sundayHoliday.filter(a => a.shift === shift);
                          return <ShiftBlock key={shift} shift={shift} items={items} />;
                        })}
                      </div>
                    </div>
                  )}

                  {/* ✅ DISPONIBLES */}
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
