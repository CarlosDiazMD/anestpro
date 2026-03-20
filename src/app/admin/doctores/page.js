'use client';

import AppLayout from '@/components/AppLayout';
import { useSession } from 'next-auth/react';
import { useState, useEffect } from 'react';

export default function DoctoresPage() {
  const { data: session } = useSession();
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editDoctor, setEditDoctor] = useState(null);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'DOCTOR' });
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState('');

  const isCoordinator = session?.user?.role === 'COORDINATOR';

  useEffect(() => {
    loadDoctors();
  }, []);

  async function loadDoctors() {
    setLoading(true);
    try {
      const res = await fetch('/api/doctors');
      const data = await res.json();
      if (Array.isArray(data)) setDoctors(data);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  }

  function openCreate() {
    setEditDoctor(null);
    setForm({ name: '', email: '', password: '', role: 'DOCTOR' });
    setShowModal(true);
  }

  function openEdit(doc) {
    setEditDoctor(doc);
    setForm({
      name: doc.name,
      email: doc.email || '',
      password: '',
      role: doc.role,
    });
    setShowModal(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editDoctor) {
        const updateData = { id: editDoctor.id, name: form.name, email: form.email, role: form.role };
        if (form.password) updateData.password = form.password;
        await fetch('/api/doctors', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updateData),
        });
      } else {
        await fetch('/api/doctors', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(form),
        });
      }
      setShowModal(false);
      loadDoctors();
    } catch (error) {
      console.error(error);
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleActive(doc) {
    try {
      await fetch('/api/doctors', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: doc.id, active: !doc.active }),
      });
      loadDoctors();
    } catch (error) {
      console.error(error);
    }
  }

  const filteredDoctors = doctors.filter((d) =>
    d.name.toLowerCase().includes(search.toLowerCase()) ||
    d.email?.toLowerCase().includes(search.toLowerCase())
  );

  if (!isCoordinator) {
    return (
      <AppLayout>
        <div className="page-body">
          <div className="empty-state">
            <div className="empty-icon">🔒</div>
            <h4>Acceso restringido</h4>
          </div>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="page-header">
        <div>
          <h2>👥 Gestión de Doctores</h2>
          <p className="page-header-subtitle">{doctors.length} anestesiólogos registrados</p>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>
          + Nuevo Doctor
        </button>
      </div>

      <div className="page-body">
        <div className="form-group" style={{ maxWidth: '400px', marginBottom: '24px' }}>
          <input
            type="text"
            className="form-input"
            placeholder="🔍 Buscar por nombre o email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {loading ? (
          <div className="loader"><div className="spinner"></div></div>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Email</th>
                  <th>Rol</th>
                  <th>Telegram</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredDoctors.map((doc) => (
                  <tr key={doc.id}>
                    <td style={{ fontWeight: 500 }}>{doc.name}</td>
                    <td style={{ color: 'var(--text-secondary)' }}>{doc.email || '-'}</td>
                    <td>
                      <span className={`status-badge ${doc.role === 'COORDINATOR' ? 'approved' : 'active'}`}>
                        {doc.role === 'COORDINATOR' ? '👑 Coordinador' : '🩺 Doctor'}
                      </span>
                    </td>
                    <td>
                      {doc.telegramChatId ? (
                        <span style={{ color: 'var(--success)' }}>✓ Conectado</span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>No conectado</span>
                      )}
                    </td>
                    <td>
                      <span className={`status-badge ${doc.active ? 'active' : 'inactive'}`}>
                        {doc.active ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button className="btn btn-ghost btn-sm" onClick={() => openEdit(doc)}>
                          ✏️
                        </button>
                        <button
                          className={`btn btn-sm ${doc.active ? 'btn-danger' : 'btn-success'}`}
                          onClick={() => toggleActive(doc)}
                        >
                          {doc.active ? '⏸' : '▶'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editDoctor ? 'Editar Doctor' : 'Nuevo Doctor'}</h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowModal(false)}>
                ✕
              </button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">Nombre completo</label>
                  <input
                    type="text"
                    className="form-input"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Email</label>
                  <input
                    type="email"
                    className="form-input"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">
                    Contraseña {editDoctor && '(dejar vacío para mantener)'}
                  </label>
                  <input
                    type="password"
                    className="form-input"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    {...(!editDoctor && { required: true })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Rol</label>
                  <select
                    className="form-select"
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                  >
                    <option value="DOCTOR">Anestesiólogo</option>
                    <option value="COORDINATOR">Coordinador</option>
                  </select>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setShowModal(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Guardando...' : editDoctor ? 'Guardar Cambios' : 'Crear Doctor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
