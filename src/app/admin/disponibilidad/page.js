'use client';

import AppLayout from '@/components/AppLayout';
import { useSession } from 'next-auth/react';
import { useState, useEffect } from 'react';

const DAYS = [
  { value: 'MONDAY', label: 'Lunes' },
  { value: 'TUESDAY', label: 'Martes' },
  { value: 'WEDNESDAY', label: 'Miércoles' },
  { value: 'THURSDAY', label: 'Jueves' },
  { value: 'FRIDAY', label: 'Viernes' },
  { value: 'SATURDAY', label: 'Sábado' },
  { value: 'SUNDAY', label: 'Domingo' },
];

const SHIFTS = [
  { value: 'NONE', label: 'No disponible', color: 'var(--text-muted)' },
  { value: 'AM', label: 'Mañana (AM)', color: '#34d399' },
  { value: 'PM', label: 'Tarde (PM)', color: '#a5b4fc' },
  { value: 'BOTH', label: 'Todo el día', color: 'var(--warning)' },
];

export default function DisponibilidadPage() {
  const { data: session } = useSession();
  const [doctors, setDoctors] = useState([]);
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [availability, setAvailability] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const isCoordinator = session?.user?.role === 'COORDINATOR';

  useEffect(() => {
    async function loadDoctors() {
      try {
        const res = await fetch('/api/doctors');
        const data = await res.json();
        if (Array.isArray(data)) {
          setDoctors(data.filter((d) => d.active));
        }
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    }
    loadDoctors();
  }, []);

  useEffect(() => {
    if (selectedDoctor) {
      loadAvailability(selectedDoctor);
    }
  }, [selectedDoctor]);

  async function loadAvailability(userId) {
    try {
      const res = await fetch(`/api/availability?userId=${userId}`);
      const data = await res.json();
      const map = {};
      if (Array.isArray(data)) {
        data.forEach((a) => {
          map[a.dayOfWeek] = a.shift;
        });
      }
      // Fill missing days with NONE
      DAYS.forEach((d) => {
        if (!map[d.value]) map[d.value] = 'NONE';
      });
      setAvailability(map);
    } catch (error) {
      console.error(error);
    }
  }

  async function handleSave() {
    if (!selectedDoctor) return;
    setSaving(true);
    setSaved(false);
    try {
      const availData = Object.entries(availability).map(([dayOfWeek, shift]) => ({
        dayOfWeek,
        shift,
      }));
      await fetch('/api/availability', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: selectedDoctor, availability: availData }),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (error) {
      console.error(error);
    } finally {
      setSaving(false);
    }
  }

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
          <h2>📋 Disponibilidad</h2>
          <p className="page-header-subtitle">Gestiona la plantilla de disponibilidad de cada doctor</p>
        </div>
      </div>

      <div className="page-body">
        {loading ? (
          <div className="loader"><div className="spinner"></div></div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: '24px' }}>
            {/* Doctor List */}
            <div className="card" style={{ height: 'fit-content', maxHeight: '70vh', overflowY: 'auto' }}>
              <div className="card-header">
                <h3>Doctores</h3>
              </div>
              <div style={{ padding: '8px' }}>
                {doctors.map((doc) => (
                  <button
                    key={doc.id}
                    className={`nav-link ${selectedDoctor === doc.id ? 'active' : ''}`}
                    onClick={() => setSelectedDoctor(doc.id)}
                    style={{ fontSize: '0.85rem' }}
                  >
                    <span className="nav-icon">🩺</span>
                    {doc.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Availability Grid */}
            {selectedDoctor ? (
              <div className="card">
                <div className="card-header">
                  <h3>
                    Disponibilidad de {doctors.find((d) => d.id === selectedDoctor)?.name}
                  </h3>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    {saved && (
                      <span style={{ color: 'var(--success)', fontSize: '0.85rem' }}>
                        ✓ Guardado
                      </span>
                    )}
                    <button
                      className="btn btn-primary"
                      onClick={handleSave}
                      disabled={saving}
                    >
                      {saving ? 'Guardando...' : 'Guardar'}
                    </button>
                  </div>
                </div>
                <div className="card-body">
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(7, 1fr)',
                    gap: '12px',
                  }}>
                    {DAYS.map((day) => (
                      <div
                        key={day.value}
                        style={{
                          background: 'var(--bg-elevated)',
                          borderRadius: 'var(--radius-md)',
                          padding: '16px',
                          textAlign: 'center',
                          border: '1px solid var(--border)',
                        }}
                      >
                        <div style={{
                          fontWeight: 600,
                          fontSize: '0.85rem',
                          marginBottom: '12px',
                          color: day.value === 'SATURDAY' || day.value === 'SUNDAY'
                            ? 'var(--warning)' : 'var(--text-primary)',
                        }}>
                          {day.label}
                        </div>
                        <select
                          className="form-select"
                          value={availability[day.value] || 'NONE'}
                          onChange={(e) =>
                            setAvailability((prev) => ({
                              ...prev,
                              [day.value]: e.target.value,
                            }))
                          }
                          style={{
                            textAlign: 'center',
                            fontSize: '0.8rem',
                            color: SHIFTS.find((s) => s.value === (availability[day.value] || 'NONE'))?.color,
                          }}
                        >
                          {SHIFTS.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>

                  <div style={{
                    marginTop: '24px',
                    padding: '16px',
                    background: 'var(--primary-bg)',
                    borderRadius: 'var(--radius-md)',
                    fontSize: '0.85rem',
                    color: 'var(--text-secondary)',
                  }}>
                    💡 <strong>Nota:</strong> Esta plantilla se usa para generar automáticamente las
                    asignaciones semanales. Los cambios aquí afectarán las futuras semanas generadas.
                  </div>
                </div>
              </div>
            ) : (
              <div className="card">
                <div className="card-body">
                  <div className="empty-state">
                    <div className="empty-icon">👈</div>
                    <h4>Selecciona un doctor</h4>
                    <p>Elige un doctor de la lista para ver y editar su disponibilidad.</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
