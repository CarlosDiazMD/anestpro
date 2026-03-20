'use client';

import AppLayout from '@/components/AppLayout';
import { useSession } from 'next-auth/react';
import { useState, useEffect } from 'react';

export default function CambiosPage() {
  const { data: session } = useSession();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('ALL');
  const [resolveModal, setResolveModal] = useState(null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isCoordinator = session?.user?.role === 'COORDINATOR';

  useEffect(() => {
    loadRequests();
  }, []);

  async function loadRequests() {
    setLoading(true);
    try {
      const statusParam = filter !== 'ALL' ? `?status=${filter}` : '';
      const res = await fetch(`/api/change-requests${statusParam}`);
      const data = await res.json();
      if (Array.isArray(data)) setRequests(data);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRequests();
  }, [filter]);

  async function handleResolve(id, status) {
    setSubmitting(true);
    try {
      const res = await fetch('/api/change-requests', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status, coordinatorNotes: notes }),
      });
      if (res.ok) {
        setResolveModal(null);
        setNotes('');
        loadRequests();
      }
    } catch (error) {
      console.error(error);
    } finally {
      setSubmitting(false);
    }
  }

  const typeLabels = {
    DAY_OFF: '🏖️ Día libre',
    SWAP: '🔄 Intercambio',
    MANUAL_CHANGE: '✏️ Cambio manual',
  };

  return (
    <AppLayout>
      <div className="page-header">
        <div>
          <h2>🔄 Gestión de Cambios</h2>
          <p className="page-header-subtitle">
            {isCoordinator ? 'Revisa y gestiona las solicitudes' : 'Tus solicitudes de cambio'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          {['ALL', 'PENDING', 'APPROVED', 'REJECTED'].map((f) => (
            <button
              key={f}
              className={`btn btn-sm ${filter === f ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setFilter(f)}
            >
              {f === 'ALL' ? 'Todos' : f === 'PENDING' ? 'Pendientes' : f === 'APPROVED' ? 'Aprobados' : 'Rechazados'}
            </button>
          ))}
        </div>
      </div>

      <div className="page-body">
        {loading ? (
          <div className="loader"><div className="spinner"></div></div>
        ) : requests.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📋</div>
            <h4>No hay solicitudes</h4>
            <p>No se encontraron solicitudes de cambio con el filtro actual.</p>
          </div>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Doctor</th>
                  <th>Tipo</th>
                  <th>Fecha del turno</th>
                  <th>Turno</th>
                  <th>Razón</th>
                  <th>Estado</th>
                  <th>Notas</th>
                  {isCoordinator && <th>Acciones</th>}
                </tr>
              </thead>
              <tbody>
                {requests.map((req) => (
                  <tr key={req.id}>
                    <td style={{ fontWeight: 500 }}>{req.requester?.name}</td>
                    <td>{typeLabels[req.type] || req.type}</td>
                    <td>
                      {req.assignment?.date
                        ? new Date(req.assignment.date).toLocaleDateString('es-CO', {
                            weekday: 'short',
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                          })
                        : '-'}
                    </td>
                    <td>
                      <span className={`shift-badge ${req.assignment?.shift?.toLowerCase()}`}>
                        {req.assignment?.shift}
                      </span>
                    </td>
                    <td style={{ maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {req.reason || '-'}
                    </td>
                    <td>
                      <span className={`status-badge ${req.status.toLowerCase()}`}>
                        {req.status === 'PENDING' ? 'Pendiente' :
                         req.status === 'APPROVED' ? 'Aprobado' : 'Rechazado'}
                      </span>
                    </td>
                    <td>{req.coordinatorNotes || '-'}</td>
                    {isCoordinator && (
                      <td>
                        {req.status === 'PENDING' && (
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              className="btn btn-success btn-sm"
                              onClick={() => setResolveModal({ ...req, action: 'APPROVED' })}
                            >
                              ✓
                            </button>
                            <button
                              className="btn btn-danger btn-sm"
                              onClick={() => setResolveModal({ ...req, action: 'REJECTED' })}
                            >
                              ✕
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Resolve Modal */}
      {resolveModal && (
        <div className="modal-overlay" onClick={() => setResolveModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>
                {resolveModal.action === 'APPROVED' ? '✅ Aprobar' : '❌ Rechazar'} Solicitud
              </h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setResolveModal(null)}>
                ✕
              </button>
            </div>
            <div className="modal-body">
              <p style={{ color: 'var(--text-secondary)', marginBottom: '16px' }}>
                <strong>{resolveModal.requester?.name}</strong> solicita{' '}
                <strong>{typeLabels[resolveModal.type]}</strong> para el{' '}
                {new Date(resolveModal.assignment?.date).toLocaleDateString('es-CO')}
              </p>
              {resolveModal.reason && (
                <p style={{ color: 'var(--text-secondary)', marginBottom: '16px' }}>
                  Razón: <em>{resolveModal.reason}</em>
                </p>
              )}
              <div className="form-group">
                <label className="form-label">Notas del coordinador (opcional)</label>
                <textarea
                  className="form-textarea"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Agregar observaciones..."
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setResolveModal(null)}>
                Cancelar
              </button>
              <button
                className={`btn ${resolveModal.action === 'APPROVED' ? 'btn-success' : 'btn-danger'}`}
                onClick={() => handleResolve(resolveModal.id, resolveModal.action)}
                disabled={submitting}
              >
                {submitting
                  ? 'Procesando...'
                  : resolveModal.action === 'APPROVED'
                  ? 'Aprobar'
                  : 'Rechazar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
