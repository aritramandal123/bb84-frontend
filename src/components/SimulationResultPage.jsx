import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Trash2,
  Sliders,
  Activity,
  Hash,
  ShieldAlert,
  Lock,
} from 'lucide-react';
import NetworkInfographic from './NetworkInfographic.jsx';
import SimulationDetailsModal from './SimulationDetailsModal.jsx';

/**
 * Dedicated Simulation Results Page identified by `simulation_id` (`#/simulations/<id>`).
 * Shows the essential infographics, Observed QBER, Est. Eve Fraction, and Secret Key Output first,
 * and opens all technical details and statistical analysis inside a separate modal.
 */
export default function SimulationResultPage({
  client,
  simulationId,
  simulations,
  activeSimulation,
  onSelectSimulation,
  onDeleteSimulation,
  onBackToOverview,
  onNavigateToCrypto,
  onNavigateToSecurity,
}) {
  const [loadingId, setLoadingId] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);

  useEffect(() => {
    if (!simulationId || activeSimulation?.simulation_id === simulationId) return;
    let cancelled = false;
    async function loadSim() {
      setLoadingId(simulationId);
      setLoadError(null);
      try {
        const sim = await client.getSimulation(simulationId);
        if (!cancelled) {
          onSelectSimulation(sim.simulation_id, sim);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err.apiError || { code: 'not_found', message: err.message });
        }
      } finally {
        if (!cancelled) setLoadingId(null);
      }
    }
    loadSim();
    return () => {
      cancelled = true;
    };
  }, [simulationId, client]); // eslint-disable-line react-hooks/exhaustive-deps

  const loading = loadingId === simulationId;
  const sim =
    activeSimulation?.simulation_id === simulationId ? activeSimulation : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Header keyed by simulation_id */}
      <div className="panel" style={{ padding: '14px 18px' }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm" onClick={onBackToOverview}>
              <ArrowLeft size={14} /> Back to Overview
            </button>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className="badge badge-info" style={{ fontSize: '0.75rem' }}>
                  <Hash size={12} /> Simulation ID
                </span>
                <code
                  className="mono"
                  style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--cyan)' }}
                >
                  {simulationId || 'None Selected'}
                </code>
              </div>
              {sim && (
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 3 }}>
                  Created {sim.created_at} · Seed:{' '}
                  <code className="mono">{sim.config?.seed ?? 'random'}</code>
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {simulations.length > 0 && (
              <select
                className="select mono"
                style={{ width: 240, fontSize: '0.78rem' }}
                value={simulationId || ''}
                onChange={(e) => {
                  if (e.target.value) onSelectSimulation(e.target.value);
                }}
              >
                <option value="">-- Switch Simulation ID --</option>
                {simulations.map((s) => (
                  <option key={s.simulation_id} value={s.simulation_id}>
                    {s.simulation_id} ({(s.security_status || s.status || '').toUpperCase()})
                  </option>
                ))}
              </select>
            )}

            {sim && (
              <>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setDetailsModalOpen(true)}
                >
                  <Activity size={13} /> Technical Details & Analysis
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onNavigateToSecurity(sim.simulation_id)}
                >
                  <Sliders size={13} /> Re-Analyze
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => onDeleteSimulation(sim.simulation_id)}
                >
                  <Trash2 size={13} /> Delete
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {loadError && (
        <div className="alert-error">
          <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong className="mono">{loadError.code}:</strong> {loadError.message}
          </div>
        </div>
      )}

      {loading && (
        <div className="panel" style={{ textAlign: 'center', padding: 28, color: 'var(--text-secondary)' }}>
          Loading simulation <code className="mono">{simulationId}</code>...
        </div>
      )}

      {!loading && !sim && !loadError && (
        <div className="panel" style={{ textAlign: 'center', padding: 32, color: 'var(--text-secondary)' }}>
          <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: 8 }}>
            No Simulation Selected
          </div>
          <p style={{ fontSize: '0.84rem', marginBottom: 14 }}>
            Run a new simulation on the Overview page or pick an existing Simulation ID above.
          </p>
          <button type="button" className="btn btn-primary" onClick={onBackToOverview}>
            Go to Simulation Builder
          </button>
        </div>
      )}

      {sim && (
        <>
          {/* Essential Infographics, Observed QBER, Est. Eve Fraction, Channel Security & Quantum Yield */}
          <NetworkInfographic simulation={sim} config={sim.config} previewMode={false} />

          {/* Bottom Secret Key Output Section + Large Encrypt Message CTA */}
          <div
            className="panel"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 18,
              borderLeft: sim.key?.key_id ? '4px solid var(--ok)' : '4px solid var(--err)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <div
                className={`net-icon-ring ${sim.key?.key_id ? 'net-ring-emerald' : 'net-ring-rose'}`}
                style={{ marginBottom: 0 }}
              >
                {sim.key?.key_id ? <Lock size={22} /> : <ShieldAlert size={22} />}
              </div>
              <div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  Secret Key Output
                </div>
                <div
                  style={{
                    fontSize: '1.25rem',
                    fontWeight: 700,
                    color: sim.key?.key_id ? 'var(--ok)' : 'var(--err)',
                  }}
                >
                  {sim.key?.key_id
                    ? `${sim.key.final_key_length.toLocaleString()} bits ready`
                    : 'No Key Distilled'}
                </div>
                <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                  {sim.key?.key_id
                    ? `Key ID: ${sim.key.key_id} · HKDF-SHA256 → AES-256-GCM`
                    : 'Protocol aborted because QBER exceeded the abort threshold.'}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn"
                onClick={() => setDetailsModalOpen(true)}
                style={{ padding: '10px 16px', fontSize: '0.86rem' }}
              >
                <Activity size={15} /> Technical Details & Analysis
              </button>

              {sim.key?.key_id && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onNavigateToCrypto(sim.key.key_id)}
                  style={{
                    padding: '13px 26px',
                    fontSize: '0.98rem',
                    fontWeight: 600,
                    gap: 8,
                  }}
                >
                  <Lock size={17} /> Encrypt Message
                </button>
              )}
            </div>
          </div>

          {/* Separate Modal for Technical Details & Statistical Analysis */}
          <SimulationDetailsModal
            open={detailsModalOpen}
            simulation={sim}
            onClose={() => setDetailsModalOpen(false)}
          />
        </>
      )}
    </div>
  );
}
