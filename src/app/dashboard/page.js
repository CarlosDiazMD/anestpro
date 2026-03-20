'use client';

import AppLayout from '@/components/AppLayout';
import { useSession } from 'next-auth/react';
import { useState, useEffect } from 'react';

export default function DashboardPage() {
  const { data: session } = useSession();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pendingRequests, setPendingRequests] = useState([]);

  const isCoordinator = session?.user?.role === 'COORDINATOR';

  useEffect(() => {
    async function loadData() {
      try {
        // Load assignments for current week
        const assignRes = await fetch('/api/assignments');
        const assignData = await assignRes.json();

        // Load pending change requests
        const changeRes = await fetch('/api/change-requests?status=PENDING');
        const changeData = await changeRes.json();

        const assignments = assignData?.assignments || [];
        const today = new Date().toISOString().split('T')[0];

        const todayAssignments = assignments.filter(
          (a) => a.date?.split('T')[0] === today
        );

        const uniqueDoctorsToday = new Set(todayAssignments.map((a) => a.userId));

        setStats({
          totalDoctors: new Set(assignments.map((a) => a.userId)).size,
          todayAM: todayAssignments.filter((a) => a.shift === 'AM').length,
          todayPM: todayAssignments.filter((a) => a.shift === 'PM').length,
          pendingChanges: Array.isArray(changeData) ? changeData.length : 0,
          doctorsToday: uniqueDoctorsToday.size,
          weekAssignments: assignments.length,
        });

        if (Array.isArray(changeData)) {
          setPendingRequests(changeData.slice(0, 5));
        }
      } catch (error) {
        console.error('Error loading dashboard:', error);
      } finally {
        setLoading(false);
      }
    }

    if (session) loadData();
  }, [session]);

  const today = new Date();
  const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

  return (
    <AppLayout>
      <div className="page-header">
        <div>
          <h2>Dashboard</h2>
          <p className="page-header-subtitle">
            {dayNames[today.getDay()]}, {today.getDate()} de {monthNames[today.getMonth()]} {today.getFullYear()}
          </p>
        </div>
        {isCoordinator && (
          <button
            className="btn btn-primary"
            onClick={async () => {
              const monday = new Date();
              monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
              try {
                await fetch('/api/assignments', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ weekStart: monday.toISOString() }),
                });
                window.location.reload();
              } catch (e) {
                console.error(e);
              }
            }}
          >
            🔄 Generar Semana Actual
          </button>
        )}
      </div>

      <div className="page-body">
        {loading ? (
          <div className="loader"><div className="spinner"></div></div>
        ) : (
          <>
            <div className="stats-grid">
              <div className="stat-card">
                <div className="stat-icon primary">🩺</div>
                <div>
                  <div className="stat-value">{stats?.doctorsToday || 0}</div>
                  <div className="stat-label">Doctores hoy</div>
                </div>
              </div>

              <div className="stat-card">
                <div className="stat-icon success">🌅</div>
                <div>
                  <div className="stat-value">{stats?.todayAM || 0}</div>
                  <div className="stat-label">Turnos AM hoy</div>
                </div>
              </div>

              <div className="stat-card">
                <div className="stat-icon warning">🌆</div>
                <div>
                  <div className="stat-value">{stats?.todayPM || 0}</div>
                  <div className="stat-label">Turnos PM hoy</div>
                </div>
              </div>

              <div className="stat-card">
                <div className="stat-icon danger">📋</div>
                <div>
                  <div className="stat-value">{stats?.pendingChanges || 0}</div>
                  <div className="stat-label">Solicitudes pendientes</div>
                </div>
              </div>
            </div>

            {isCoordinator && pendingRequests.length > 0 && (
              <div className="card" style={{ marginBottom: '24px' }}>
                <div className="card-header">
                  <h3>📋 Solicitudes de Cambio Pendientes</h3>
                  <a href="/cambios" className="btn btn-ghost btn-sm">Ver todas</a>
                </div>
                <div className="card-body" style={{ padding: 0 }}>
                  <div className="table-container">
                    <table>
                      <thead>
                        <tr>
                          <th>Doctor</th>
                          <th>Tipo</th>
                          <th>Fecha</th>
                          <th>Estado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pendingRequests.map((req) => (
                          <tr key={req.id}>
                            <td>{req.requester?.name}</td>
                            <td>
                              {req.type === 'DAY_OFF' ? '🏖️ Día libre' :
                               req.type === 'SWAP' ? '🔄 Intercambio' : '✏️ Cambio'}
                            </td>
                            <td>{new Date(req.assignment?.date).toLocaleDateString('es-CO')}</td>
                            <td><span className="status-badge pending">Pendiente</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            <div className="card">
              <div className="card-header">
                <h3>📊 Resumen de la Semana</h3>
              </div>
              <div className="card-body">
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                  Total de asignaciones esta semana: <strong>{stats?.weekAssignments || 0}</strong>
                </p>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '8px' }}>
                  Doctores programados: <strong>{stats?.totalDoctors || 0}</strong>
                </p>
              </div>
            </div>
          </>
        )}
      </div>
    </AppLayout>
  );
}
