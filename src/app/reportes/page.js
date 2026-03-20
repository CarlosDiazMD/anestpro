'use client';

import AppLayout from '@/components/AppLayout';
import { useSession } from 'next-auth/react';
import { useState, useEffect } from 'react';

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

export default function ReportesPage() {
  const { data: session } = useSession();
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [year, setYear] = useState(new Date().getFullYear());
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const isCoordinator = session?.user?.role === 'COORDINATOR';

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`/api/reports?month=${month}&year=${year}`);
        const data = await res.json();
        setReport(data);
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [month, year]);

  if (!isCoordinator) {
    return (
      <AppLayout>
        <div className="page-body">
          <div className="empty-state">
            <div className="empty-icon">🔒</div>
            <h4>Acceso restringido</h4>
            <p>Solo el coordinador puede acceder a los reportes.</p>
          </div>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="page-header">
        <div>
          <h2>📈 Reportes</h2>
          <p className="page-header-subtitle">Estadísticas mensuales de asignaciones y cambios</p>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <select
            className="form-select"
            value={month}
            onChange={(e) => setMonth(parseInt(e.target.value))}
            style={{ width: 'auto' }}
          >
            {MONTH_NAMES.map((name, i) => (
              <option key={i} value={i + 1}>{name}</option>
            ))}
          </select>
          <select
            className="form-select"
            value={year}
            onChange={(e) => setYear(parseInt(e.target.value))}
            style={{ width: 'auto' }}
          >
            {[2025, 2026, 2027].map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="page-body">
        {loading ? (
          <div className="loader"><div className="spinner"></div></div>
        ) : report ? (
          <>
            {/* Change summary */}
            <div className="stats-grid">
              <div className="stat-card">
                <div className="stat-icon primary">📋</div>
                <div>
                  <div className="stat-value">{report.changeSummary?.total || 0}</div>
                  <div className="stat-label">Solicitudes de cambio</div>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon success">✅</div>
                <div>
                  <div className="stat-value">{report.changeSummary?.approved || 0}</div>
                  <div className="stat-label">Aprobadas</div>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon danger">❌</div>
                <div>
                  <div className="stat-value">{report.changeSummary?.rejected || 0}</div>
                  <div className="stat-label">Rechazadas</div>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon warning">⏳</div>
                <div>
                  <div className="stat-value">{report.changeSummary?.pending || 0}</div>
                  <div className="stat-label">Pendientes</div>
                </div>
              </div>
            </div>

            {/* Doctor stats table */}
            <div className="card">
              <div className="card-header">
                <h3>📊 Turnos por Doctor - {MONTH_NAMES[month - 1]} {year}</h3>
              </div>
              <div className="card-body" style={{ padding: 0 }}>
                <div className="table-container">
                  <table>
                    <thead>
                      <tr>
                        <th>Doctor</th>
                        <th style={{ textAlign: 'center' }}>AM</th>
                        <th style={{ textAlign: 'center' }}>PM</th>
                        <th style={{ textAlign: 'center' }}>Total</th>
                        <th style={{ textAlign: 'center' }}>Entre semana</th>
                        <th style={{ textAlign: 'center' }}>Fines de semana</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(report.doctorStats || []).map((doc, i) => (
                        <tr key={i}>
                          <td style={{ fontWeight: 500 }}>{doc.name}</td>
                          <td style={{ textAlign: 'center' }}>
                            <span className="shift-badge am">{doc.amShifts}</span>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <span className="shift-badge pm">{doc.pmShifts}</span>
                          </td>
                          <td style={{ textAlign: 'center', fontWeight: 600 }}>
                            {doc.totalShifts}
                          </td>
                          <td style={{ textAlign: 'center' }}>{doc.weekdayShifts}</td>
                          <td style={{ textAlign: 'center' }}>{doc.weekendShifts}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="empty-state">
            <div className="empty-icon">📊</div>
            <h4>No hay datos</h4>
            <p>No se encontraron datos para el período seleccionado.</p>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
