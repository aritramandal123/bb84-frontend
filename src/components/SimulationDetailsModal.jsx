import React, { useState } from 'react';
import { X, FileCode2, Eye, Activity } from 'lucide-react';
import QberGaugeChart from './QberGaugeChart.jsx';

/**
 * Separate Modal displaying all deep technical details, statistical confidence analysis,
 * Cascade waterfall, attack telemetry, qubit sifting matrix, and raw JSON for a simulation.
 */
export default function SimulationDetailsModal({ open, simulation, onClose }) {
  const [showRawJson, setShowRawJson] = useState(false);

  if (!open || !simulation) return null;

  const trace = simulation.qubit_trace || [];
  const attacks = simulation.attacks || [];

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="section-header" style={{ marginBottom: 16 }}>
          <div>
            <h2 className="section-title" style={{ fontSize: '1.05rem' }}>
              <Activity size={17} color="var(--indigo)" />
              Technical Details & Analysis — <code className="mono">{simulation.simulation_id}</code>
            </h2>
            <p className="section-subtitle">
              Created {simulation.created_at} · Seed:{' '}
              <code className="mono">{simulation.config?.seed ?? 'random'}</code> · Sample fraction:{' '}
              <code className="mono">
                {((simulation.config?.sample_fraction ?? 0.1) * 100).toFixed(0)}%
              </code>
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setShowRawJson((v) => !v)}
            >
              <FileCode2 size={13} />
              {showRawJson ? 'Hide Raw JSON' : 'Raw JSON'}
            </button>
            <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close modal">
              <X size={15} /> Close
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {showRawJson && (
            <pre className="code-block" style={{ maxHeight: 320, overflowY: 'auto' }}>
              {JSON.stringify(simulation, null, 2)}
            </pre>
          )}

          {/* Technical KPIs */}
          <div className="kpi-grid">
            <div className="kpi-tile">
              <div className="kpi-label">Detection Rate</div>
              <div className="kpi-val">
                {((simulation.detection_rate ?? 0) * 100).toFixed(2)}%
              </div>
              <div className="kpi-sub">
                Expected: {((simulation.expected?.detection_rate ?? 0) * 100).toFixed(2)}%
              </div>
            </div>
            <div className="kpi-tile">
              <div className="kpi-label">Sifting Ratio</div>
              <div className="kpi-val">
                {((simulation.sifting_ratio ?? 0) * 100).toFixed(2)}%
              </div>
              <div className="kpi-sub">
                {simulation.counts?.sifted?.toLocaleString() ?? 0} sifted bits
              </div>
            </div>
            <div className="kpi-tile">
              <div className="kpi-label">Ground Truth QBER</div>
              <div className="kpi-val" style={{ color: 'var(--indigo)' }}>
                {simulation.ground_truth_qber !== null &&
                simulation.ground_truth_qber !== undefined
                  ? `${(simulation.ground_truth_qber * 100).toFixed(3)}%`
                  : '—'}
              </div>
              <div className="kpi-sub">Full sifted key error rate</div>
            </div>
            <div className="kpi-tile">
              <div className="kpi-label">Expected Noise / Attack</div>
              <div className="kpi-val" style={{ fontSize: '1rem' }}>
                {((simulation.expected?.noise_qber ?? 0) * 100).toFixed(2)}% /{' '}
                {simulation.expected?.attack_qber !== null &&
                simulation.expected?.attack_qber !== undefined
                  ? `${(simulation.expected.attack_qber * 100).toFixed(2)}%`
                  : '0.00%'}
              </div>
              <div className="kpi-sub">Channel noise vs Eve model</div>
            </div>
          </div>

          {/* Statistical Confidence Gauge & Cascade Bit Budget */}
          <QberGaugeChart
            security={simulation.security}
            counts={simulation.counts}
            keyOut={simulation.key}
          />

          {/* Eavesdropper Attack Telemetry */}
          {attacks.length > 0 && (
            <div className="card">
              <div className="section-header" style={{ marginBottom: 10 }}>
                <h4 className="section-title" style={{ fontSize: '0.88rem' }}>
                  Eavesdropper Attack Telemetry
                </h4>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Attack</th>
                      <th>Enabled</th>
                      <th>Parameters</th>
                      <th>Intercepted</th>
                      <th>Interception Rate</th>
                      <th>Eve Reliable Knowledge</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attacks.map((a, idx) => (
                      <tr key={idx}>
                        <td className="mono" style={{ color: 'var(--amber)', fontWeight: 700 }}>
                          {a.name}
                        </td>
                        <td className="mono">{String(a.enabled)}</td>
                        <td className="mono" style={{ fontSize: '0.75rem' }}>
                          {JSON.stringify(a.parameters)}
                        </td>
                        <td className="mono">{Number(a.num_intercepted ?? 0).toLocaleString()}</td>
                        <td className="mono">{((a.interception_rate ?? 0) * 100).toFixed(2)}%</td>
                        <td className="mono">
                          {((a.eve_reliable_knowledge_fraction ?? 0) * 100).toFixed(2)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Qubit Polarization & Sifting Matrix (Local Mode) */}
          {trace.length > 0 && (
            <div className="card">
              <div className="section-header">
                <div>
                  <h4 className="section-title" style={{ fontSize: '0.88rem' }}>
                    <Eye size={15} color="var(--indigo)" />
                    Qubit Polarization & Sifting Matrix (First {trace.length} Qubits)
                  </h4>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <span className="badge badge-info">Z = + Rectilinear</span>
                  <span className="badge badge-indigo">X = × Diagonal</span>
                </div>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Alice Bit</th>
                      <th>Alice Basis</th>
                      <th>Photon State</th>
                      <th>Eve</th>
                      <th>Channel</th>
                      <th>Bob Basis</th>
                      <th>Bob Bit</th>
                      <th>Outcome</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trace.map((q) => {
                      const rowBg = q.error
                        ? '#fee2e2'
                        : q.sifted
                          ? '#dcfce7'
                          : 'transparent';
                      return (
                        <tr key={q.index} style={{ background: rowBg }}>
                          <td className="mono" style={{ color: 'var(--text-muted)' }}>
                            {q.index}
                          </td>
                          <td className="mono" style={{ fontWeight: 700 }}>
                            {q.aliceBit}
                          </td>
                          <td
                            className="mono"
                            style={{ color: q.aliceBasis === 'Z' ? 'var(--cyan)' : 'var(--indigo)' }}
                          >
                            {q.aliceBasis} ({q.aliceBasis === 'Z' ? '+' : '×'})
                          </td>
                          <td className="mono">{q.stateLabel}</td>
                          <td className="mono">
                            {q.intercepted ? (
                              <span style={{ color: 'var(--amber)', fontWeight: 600 }}>
                                {q.eveBasis}
                              </span>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                            )}
                          </td>
                          <td className="mono">
                            {!q.detected ? (
                              <span style={{ color: 'var(--text-muted)' }}>Lost</span>
                            ) : q.channelNoise ? (
                              <span style={{ color: 'var(--rose)' }}>Flipped</span>
                            ) : (
                              <span style={{ color: '#64748b' }}>OK</span>
                            )}
                          </td>
                          <td
                            className="mono"
                            style={{ color: q.bobBasis === 'Z' ? 'var(--cyan)' : 'var(--indigo)' }}
                          >
                            {q.bobBasis} ({q.bobBasis === 'Z' ? '+' : '×'})
                          </td>
                          <td className="mono" style={{ fontWeight: 700 }}>
                            {q.bobBit === null ? '—' : q.bobBit}
                          </td>
                          <td>
                            {!q.detected ? (
                              <span style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>
                                Photon lost
                              </span>
                            ) : !q.basesMatch ? (
                              <span style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>
                                Discarded (basis ≠)
                              </span>
                            ) : q.error ? (
                              <span className="badge badge-insecure">Error</span>
                            ) : (
                              <span className="badge badge-secure">Kept</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
