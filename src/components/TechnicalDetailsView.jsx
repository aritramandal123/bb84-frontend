import React, { useState } from 'react';
import {
  FileCode2,
  Eye,
  Trash2,
  KeyRound,
  Sliders,
  Activity,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import QberGaugeChart from './QberGaugeChart.jsx';

/**
 * Dedicated Technical Details Page:
 * Houses QBER statistical bounds, Cascade & Privacy Amplification waterfall,
 * attack telemetry, qubit-by-qubit polarization matrix, raw JSON, and stored session history.
 */
export default function TechnicalDetailsView({
  simulations,
  activeSimulation,
  onSelectSimulation,
  onDeleteSimulation,
  onNavigateToSecurity,
}) {
  const [showRawJson, setShowRawJson] = useState(false);

  const trace = activeSimulation?.qubit_trace || [];
  const attacks = activeSimulation?.attacks || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {activeSimulation ? (
        <>
          {/* Technical Telemetry KPI Strip */}
          <div className="panel">
            <div className="section-header">
              <div>
                <h2 className="section-title">
                  <Activity size={16} color="var(--cyan)" />
                  Technical Telemetry — <code className="mono">{activeSimulation.simulation_id}</code>
                </h2>
                <p className="section-subtitle">
                  Created {activeSimulation.created_at} · Seed:{' '}
                  <code className="mono">{activeSimulation.config?.seed ?? 'random'}</code> · Sample fraction:{' '}
                  <code className="mono">{((activeSimulation.config?.sample_fraction ?? 0.1) * 100).toFixed(0)}%</code>
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onNavigateToSecurity(activeSimulation.simulation_id)}
                >
                  <Sliders size={13} /> Override Thresholds
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setShowRawJson((v) => !v)}
                >
                  <FileCode2 size={13} />
                  {showRawJson ? 'Hide Raw JSON' : 'Raw JSON'}
                  {showRawJson ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </button>
              </div>
            </div>

            <div className="kpi-grid">
              <div className="kpi-tile">
                <div className="kpi-label">Detection Rate</div>
                <div className="kpi-val">
                  {((activeSimulation.detection_rate ?? 0) * 100).toFixed(2)}%
                </div>
                <div className="kpi-sub">
                  Expected: {((activeSimulation.expected?.detection_rate ?? 0) * 100).toFixed(2)}%
                </div>
              </div>
              <div className="kpi-tile">
                <div className="kpi-label">Sifting Ratio</div>
                <div className="kpi-val">
                  {((activeSimulation.sifting_ratio ?? 0) * 100).toFixed(2)}%
                </div>
                <div className="kpi-sub">
                  {activeSimulation.counts?.sifted?.toLocaleString() ?? 0} sifted bits
                </div>
              </div>
              <div className="kpi-tile">
                <div className="kpi-label">Ground Truth QBER</div>
                <div className="kpi-val" style={{ color: 'var(--indigo)' }}>
                  {activeSimulation.ground_truth_qber !== null &&
                  activeSimulation.ground_truth_qber !== undefined
                    ? `${(activeSimulation.ground_truth_qber * 100).toFixed(3)}%`
                    : '—'}
                </div>
                <div className="kpi-sub">Full sifted key error rate</div>
              </div>
              <div className="kpi-tile">
                <div className="kpi-label">Expected Noise / Attack</div>
                <div className="kpi-val" style={{ fontSize: '1rem' }}>
                  {((activeSimulation.expected?.noise_qber ?? 0) * 100).toFixed(2)}% /{' '}
                  {activeSimulation.expected?.attack_qber !== null &&
                  activeSimulation.expected?.attack_qber !== undefined
                    ? `${(activeSimulation.expected.attack_qber * 100).toFixed(2)}%`
                    : '0.00%'}
                </div>
                <div className="kpi-sub">Channel noise vs Eve model</div>
              </div>
            </div>

            {showRawJson && (
              <pre className="code-block" style={{ marginTop: 14, maxHeight: 340, overflowY: 'auto' }}>
                {JSON.stringify(activeSimulation, null, 2)}
              </pre>
            )}
          </div>

          {/* QBER Confidence Gauge + Cascade & Privacy Amplification Waterfall */}
          <QberGaugeChart
            security={activeSimulation.security}
            counts={activeSimulation.counts}
            keyOut={activeSimulation.key}
          />

          {/* Eavesdropper Telemetry Table */}
          {attacks.length > 0 && (
            <div className="panel">
              <div className="section-header" style={{ marginBottom: 10 }}>
                <h3 className="section-title">Eavesdropper Attack Telemetry</h3>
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
                        <td className="mono" style={{ color: '#fbbf24', fontWeight: 700 }}>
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

          {/* Qubit-by-Qubit Trace (Local Simulator Mode) */}
          {trace.length > 0 && (
            <div className="panel">
              <div className="section-header">
                <div>
                  <h3 className="section-title">
                    <Eye size={16} color="var(--indigo)" />
                    Qubit Transmission & Basis Sifting Matrix (First {trace.length} Qubits)
                  </h3>
                  <p className="section-subtitle">
                    Green = sifted match · Amber = Eve intercepted · Red = bit error · Dim = lost photon or basis mismatch
                  </p>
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
                        ? 'rgba(244, 63, 94, 0.11)'
                        : q.sifted
                          ? 'rgba(16, 185, 129, 0.08)'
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
        </>
      ) : (
        <div className="panel" style={{ textAlign: 'center', padding: 28, color: 'var(--text-secondary)' }}>
          No simulation selected yet. Run a simulation from the Overview page or pick one from the table below.
        </div>
      )}

      {/* Stored Simulations History */}
      <div className="panel">
        <div className="section-header">
          <div>
            <h3 className="section-title">
              <KeyRound size={16} color="var(--indigo)" />
              Stored Simulation Sessions ({simulations.length})
            </h3>
            <p className="section-subtitle">
              Backed by <code className="mono">GET /api/simulation</code>,{' '}
              <code className="mono">GET /api/simulation/{'{id}'}</code>, and{' '}
              <code className="mono">DELETE /api/simulation/{'{id}'}</code>
            </p>
          </div>
        </div>

        {simulations.length === 0 ? (
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', padding: '10px 0' }}>
            No simulations stored yet.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Simulation ID</th>
                  <th>Qubits</th>
                  <th>Attacked</th>
                  <th>QBER</th>
                  <th>Decision</th>
                  <th>Key ID</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {simulations.map((s) => {
                  const isActive = activeSimulation?.simulation_id === s.simulation_id;
                  const st = (s.security_status || s.status || 'inconclusive').toLowerCase();
                  return (
                    <tr
                      key={s.simulation_id}
                      style={{
                        background: isActive ? 'rgba(34, 211, 238, 0.08)' : undefined,
                      }}
                    >
                      <td className="mono" style={{ color: 'var(--cyan)', fontWeight: 600 }}>
                        {s.simulation_id}
                      </td>
                      <td className="mono">{Number(s.num_qubits).toLocaleString()}</td>
                      <td className="mono">{s.attacked ? 'Yes' : 'No'}</td>
                      <td className="mono">
                        {s.qber !== null && s.qber !== undefined
                          ? `${(s.qber * 100).toFixed(2)}%`
                          : '—'}
                      </td>
                      <td>
                        <span className={`badge badge-${st}`}>{st}</span>
                      </td>
                      <td className="mono">
                        {s.key_id ? (
                          <span style={{ color: 'var(--emerald)' }}>{s.key_id}</span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => onSelectSimulation(s.simulation_id)}
                          >
                            <Eye size={12} /> Inspect
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => onDeleteSimulation(s.simulation_id)}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
