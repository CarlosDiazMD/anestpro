'use client';

import AppLayout from '@/components/AppLayout';
import { useSession } from 'next-auth/react';
import { useState, useEffect, useMemo } from 'react';
import {
  format,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  startOfWeek,
  endOfWeek,
  isToday,
  isSameMonth,
  addMonths,
  subMonths,
} from 'date-fns';
import { es } from 'date-fns/locale';

const SHIFT_LABELS = {
  AM: 'AM',
  PM: 'PM',
  NOCHE: 'Noche',
  CENIZO: 'Cenizo',
};

const CATEGORY_LABELS = {
  PROGRAMMING: 'Prog.',
  EMERGENCY: 'Urg.',
  SATURDAY: 'Sáb.',
  SUNDAY_HOLIDAY: 'Fest.',
};

export default function MisTurnosPage() {
  const { data: session } = useSession();
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [selectedAssignment, setSelectedAssignment] = useState(null);
  const [requestType, setRequestType] = useState('DAY_OFF');
  const [requestReason, setRequestReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [changeRequests, setChangeRequests] = useState([]);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const start = startOfMonth(currentMonth);
        const end = endOfMonth(currentMonth);
        const res = await fetch(
          `/api/assignments?weekStart=${start.toISOString()}&endDate=${end.toISOString()}`
        );
        const data = await res.json();

        // Filter to current user's assignments
        const myAssignments = (data?.assignments || []).filter(
          (a) => a.userId === session?.user?.id
        );
        setAssignments(myAssignments);

        // Load my change requests
        const crRes = await fetch('/api/change-requests');
        const crData = await crRes.json();
        if (Array.isArray(crData)) setChangeRequests(crData);
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    }
    if (session) load();
  }, [session, currentMonth]);

  const assignmentsByDate = useMemo(() => {
    const map = {};
    assignments.forEach((a) => {
      const dateStr = a.date?.split('T')[0];
      if (!map[dateStr]) map[dateStr] = [];
      map[dateStr].push(a);
    });
    return map;
  }, [assignments]);

  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    const calStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    const calEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
    return eachDayOfInterval({ start: calStart, end: calEnd });
  }, [currentMonth]);

  const handleRequestChange = async () => {
    if (!selectedAssignment) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/change-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assignmentId: selectedAssignment.id,
          type: requestType,
          reason: requestReason,
        }),
      });
      if (res.ok) {
        setShowModal(false);
        setRequestReason('');
        // Reload change requests
        const crRes = await fetch('/api/change-requests');
        const crData = await crRes.json();
        if (Array.isArray(crData)) setChangeRequests(crData);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setSubmitting(false);
    }
  };

  const monthLabel = format(currentMonth, "MMMM yyyy", { locale: es });

  // Count shifts in the month
  const monthStats = useMemo(() => {
    const am = assignments.filter((a) => a.shift === 'AM').length;
    const pm = assignments.filter((a) => a.shift === 'PM').length;
    const noche = assignments.filter((a) => a.shift === 'NOCHE').length;
    const cenizo = assignments.filter((a) => a.shift === 'CENIZO').length;
    return { am, pm, noche, cenizo, total: am + pm + noche + cenizo };
  }, [assignments]);

  return (
    <AppLayout>
      <div className="page-header">
        <div>
          <h2>🩺 Mis Turnos</h2>
          <p className="page-header-subtitle">Tu programación personal</p>
        </div>
      </div>

      <div className="page-body">
        {/* Stats */}
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-icon success">🌅</div>
            <div>
              <div className="stat-value">{monthStats.am}</div>
              <div className="stat-label">Turnos AM</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon primary">🌆</div>
            <div>
              <div className="stat-value">{monthStats.pm}</div>
              <div className="stat-label">Turnos PM</div>
            </div>
          </div>
          {monthStats.noche > 0 && (
            <div className="stat-card">
              <div className="stat-icon primary">🌙</div>
              <div>
                <div className="stat-value">{monthStats.noche}</div>
                <div className="stat-label">Turnos Noche</div>
              </div>
            </div>
          )}
          {monthStats.cenizo > 0 && (
            <div className="stat-card">
              <div className="stat-icon warning">🔥</div>
              <div>
                <div className="stat-value">{monthStats.cenizo}</div>
                <div className="stat-label">Turnos Cenizo</div>
              </div>
            </div>
          )}
          <div className="stat-card">
            <div className="stat-icon warning">📊</div>
            <div>
              <div className="stat-value">{monthStats.total}</div>
              <div className="stat-label">Total de turnos</div>
            </div>
          </div>
        </div>

        {/* Month navigation */}
        <div className="week-nav">
          <button onClick={() => setCurrentMonth((m) => subMonths(m, 1))}>◀ Anterior</button>
          <div className="week-label" style={{ textTransform: 'capitalize' }}>
            {monthLabel}
          </div>
          <button onClick={() => setCurrentMonth((m) => addMonths(m, 1))}>Siguiente ▶</button>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => setCurrentMonth(new Date())}
          >
            Hoy
          </button>
        </div>

        {loading ? (
          <div className="loader"><div className="spinner"></div></div>
        ) : (
          <>
            {/* Calendar */}
            <div className="personal-calendar">
              {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => (
                <div
                  key={d}
                  style={{
                    textAlign: 'center',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    color: 'var(--text-muted)',
                    padding: '8px 0',
                  }}
                >
                  {d}
                </div>
              ))}
              {calendarDays.map((day) => {
                const dateStr = format(day, 'yyyy-MM-dd');
                const dayAssignments = assignmentsByDate[dateStr] || [];
                const isCurrentMonth = isSameMonth(day, currentMonth);

                return (
                  <div
                    key={dateStr}
                    className={`personal-day ${isToday(day) ? 'today' : ''} ${dayAssignments.length > 0 ? 'has-shift' : ''}`}
                    style={{ opacity: isCurrentMonth ? 1 : 0.3 }}
                  >
                    <div className="day-number">{format(day, 'd')}</div>
                    {dayAssignments.map((a) => (
                      <span
                        key={a.id}
                        className={`shift-badge ${a.shift.toLowerCase()}`}
                        style={{ cursor: 'pointer', width: '100%', marginBottom: '2px', fontSize: '0.6rem' }}
                        onClick={() => {
                          setSelectedAssignment(a);
                          setShowModal(true);
                        }}
                        title={`${SHIFT_LABELS[a.shift]} — ${CATEGORY_LABELS[a.category] || a.category}${a.roomNumber ? ` (Sala ${a.roomNumber})` : ''}`}
                      >
                        {a.shift}
                        {a.category !== 'PROGRAMMING' && (
                          <span style={{ marginLeft: '2px', opacity: 0.7 }}>
                            {a.category === 'EMERGENCY' ? '🚨' : a.category === 'SATURDAY' ? '📅' : '🎌'}
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                );
              })}
            </div>

            {/* My change requests */}
            {changeRequests.length > 0 && (
              <div className="card" style={{ marginTop: '24px' }}>
                <div className="card-header">
                  <h3>📋 Mis Solicitudes de Cambio</h3>
                </div>
                <div className="card-body" style={{ padding: 0 }}>
                  <div className="table-container">
                    <table>
                      <thead>
                        <tr>
                          <th>Tipo</th>
                          <th>Fecha</th>
                          <th>Razón</th>
                          <th>Estado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {changeRequests.map((cr) => (
                          <tr key={cr.id}>
                            <td>
                              {cr.type === 'DAY_OFF' ? '🏖️ Día libre' :
                               cr.type === 'SWAP' ? '🔄 Intercambio' : '✏️ Cambio'}
                            </td>
                            <td>{new Date(cr.assignment?.date).toLocaleDateString('es-CO', { timeZone: 'UTC' })}</td>
                            <td>{cr.reason || '-'}</td>
                            <td>
                              <span className={`status-badge ${cr.status.toLowerCase()}`}>
                                {cr.status === 'PENDING' ? 'Pendiente' :
                                 cr.status === 'APPROVED' ? 'Aprobado' : 'Rechazado'}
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
          </>
        )}
      </div>

      {/* Change Request Modal */}
      {showModal && selectedAssignment && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Solicitar Cambio</h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowModal(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body">
              <p style={{ color: 'var(--text-secondary)', marginBottom: '16px' }}>
                Turno: <strong>{SHIFT_LABELS[selectedAssignment.shift] || selectedAssignment.shift}</strong>
                {selectedAssignment.category && (
                  <span className={`category-badge ${selectedAssignment.category.toLowerCase()}`} style={{ marginLeft: '8px' }}>
                    {CATEGORY_LABELS[selectedAssignment.category]}
                  </span>
                )}
                <br />
                {new Date(selectedAssignment.date).toLocaleDateString('es-CO', {
                  timeZone: 'UTC',
                  weekday: 'long',
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
                {selectedAssignment.roomNumber && (
                  <span style={{ marginLeft: '8px', color: 'var(--accent-light)' }}>
                    (Sala {selectedAssignment.roomNumber})
                  </span>
                )}
              </p>

              <div className="form-group">
                <label className="form-label">Tipo de solicitud</label>
                <select
                  className="form-select"
                  value={requestType}
                  onChange={(e) => setRequestType(e.target.value)}
                >
                  <option value="DAY_OFF">Día libre</option>
                  <option value="SWAP">Intercambio con otro doctor</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Razón</label>
                <textarea
                  className="form-textarea"
                  value={requestReason}
                  onChange={(e) => setRequestReason(e.target.value)}
                  placeholder="Describe el motivo del cambio..."
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setShowModal(false)}>
                Cancelar
              </button>
              <button
                className="btn btn-primary"
                onClick={handleRequestChange}
                disabled={submitting}
              >
                {submitting ? 'Enviando...' : 'Enviar Solicitud'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
