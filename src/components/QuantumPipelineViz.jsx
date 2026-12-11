import React from 'react';
import { ShieldCheck, ShieldAlert, AlertTriangle, Radio, Eye, Cpu } from 'lucide-react';

/**
 * Interactive SVG Quantum Pipeline & Qubit-by-Qubit Sifting Matrix
 */
export default function QuantumPipelineViz({ simulation, config }) {
  const numQubits = simulation?.counts?.num_qubits ?? simulation?.config?.num_qubits ?? config?.num_qubits ?? 60000;
  const fiberKm = simulation?.config?.channel?.fiber_length_km ?? config?.channel?.fiber_length_km ?? 5;
  const attacks = simulation?.attacks ?? simulation?.config?.attacks ?? config?.attacks ?? [];
  const noiseQber =
    simulation?.expected?.noise_qber ??
    (simulation?.config?.channel?.noise ?? config?.channel?.noise ?? []).reduce(
      (acc, n) => acc + Number(n?.qber ?? n?.p ?? n?.error_rate ?? 0),
      0
    );

  const counts = simulation?.counts;
  const security = simulation?.security;
  const key = simulation?.key;
  const trace = simulation?.qubit_trace || [];

  const hasEve = attacks.length > 0;
  const status = security?.status;
  const detectionRate = simulation?.detection_rate;

  const statusColor =
    status === 'secure'
      ? '#10b981'
      : status === 'insecure'
        ? '#f43f5e'
        : status === 'inconclusive'
          ? '#f59e0b'
          : '#22d3ee';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Animated Pipeline Diagram */}
      <div className="card" style={{ padding: '16px 18px' }}>
        <div className="section-header" style={{ marginBottom: 10 }}>
          <div>
            <h3 className="section-title">
              <Radio size={16} color="var(--cyan)" />
              Quantum Channel & Key Distillation Flow
            </h3>
            <p className="section-subtitle">
              Alice → {hasEve ? `${attacks.length} Eve(s) → ` : ''}Optical Fiber ({fiberKm} km) → Bob → Sifting → Cascade → Toeplitz → HKDF / AES-256-GCM
            </p>
          </div>
          {status && (
            <span className={`badge badge-${status}`}>
              {status === 'secure' && <ShieldCheck size={13} />}
              {status === 'inconclusive' && <AlertTriangle size={13} />}
              {status === 'insecure' && <ShieldAlert size={13} />}
              {status}
            </span>
          )}
        </div>

        <div style={{ overflowX: 'auto' }}>
          <svg viewBox="0 0 920 175" style={{ width: '100%', minWidth: 700, height: 'auto', display: 'block' }}>
            <line x1="120" y1="72" x2="265" y2="72" stroke="rgba(34,211,238,0.22)" strokeWidth="4" />
            <line x1="120" y1="72" x2="265" y2="72" stroke="#22d3ee" strokeWidth="2.5" className="photon-stream" />

            <line x1="385" y1="72" x2="530" y2="72" stroke="rgba(129,140,248,0.22)" strokeWidth="4" />
            <line
              x1="385"
              y1="72"
              x2="530"
              y2="72"
              stroke={hasEve ? '#f59e0b' : '#818cf8'}
              strokeWidth="2.5"
              className="photon-stream"
            />

            <line x1="650" y1="72" x2="775" y2="72" stroke="rgba(16,185,129,0.22)" strokeWidth="4" />
            <line x1="650" y1="72" x2="775" y2="72" stroke={statusColor} strokeWidth="2.5" className="photon-stream" />

            <path
              d="M 70 116 L 70 152 L 590 152 L 590 116"
              fill="none"
              stroke="rgba(148,163,184,0.3)"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
            <rect x="215" y="140" width="230" height="22" rx="6" fill="#0d1424" stroke="rgba(148,163,184,0.25)" />
            <text x="330" y="155" textAnchor="middle" fill="#94a3b8" fontSize="10.5" fontFamily="monospace">
              Classical Auth: Sift · QBER · Cascade
            </text>

            {/* Alice */}
            <g transform="translate(14, 24)">
              <rect width="112" height="92" rx="12" fill="#0f1b33" stroke="#22d3ee" strokeWidth="1.5" />
              <text x="56" y="24" textAnchor="middle" fill="#22d3ee" fontSize="12" fontWeight="700">
                ALICE
              </text>
              <text x="56" y="42" textAnchor="middle" fill="#cbd5e1" fontSize="10.5">
                Prepares Qubits
              </text>
              <text x="56" y="61" textAnchor="middle" fill="#f1f5f9" fontSize="12" fontWeight="700" fontFamily="monospace">
                {numQubits.toLocaleString()}
              </text>
              <text x="56" y="79" textAnchor="middle" fill="#64748b" fontSize="9.5" fontFamily="monospace">
                |0⟩ |1⟩ |+⟩ |-⟩
              </text>
            </g>

            {/* Eve + Channel */}
            <g transform="translate(265, 18)">
              <rect
                width="124"
                height="104"
                rx="12"
                fill={hasEve ? 'rgba(245, 158, 11, 0.08)' : '#0f1b33'}
                stroke={hasEve ? '#f59e0b' : '#818cf8'}
                strokeWidth="1.5"
              />
              <text
                x="62"
                y="22"
                textAnchor="middle"
                fill={hasEve ? '#fbbf24' : '#a5b4fc'}
                fontSize="11.5"
                fontWeight="700"
              >
                {hasEve ? `EVE ×${attacks.length}` : 'FIBER CHANNEL'}
              </text>
              <text x="62" y="41" textAnchor="middle" fill="#cbd5e1" fontSize="10.5" fontFamily="monospace">
                {fiberKm} km · {(noiseQber * 100).toFixed(1)}% noise
              </text>
              <text x="62" y="60" textAnchor="middle" fill={hasEve ? '#fcd34d' : '#94a3b8'} fontSize="10" fontFamily="monospace">
                {hasEve
                  ? `p = ${attacks.map((a) => a.parameters?.interception_probability ?? 1).join(', ')}`
                  : 'No Eavesdropper'}
              </text>
              <text x="62" y="80" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="monospace">
                {detectionRate !== undefined
                  ? `Loss: ${((1 - detectionRate) * 100).toFixed(1)}%`
                  : '0.2 dB/km loss'}
              </text>
              <text x="62" y="95" textAnchor="middle" fill="#64748b" fontSize="9" fontFamily="monospace">
                {counts ? `Detected: ${counts.detected.toLocaleString()}` : 'Ready'}
              </text>
            </g>

            {/* Bob */}
            <g transform="translate(530, 24)">
              <rect width="122" height="92" rx="12" fill="#0f1b33" stroke="#818cf8" strokeWidth="1.5" />
              <text x="61" y="24" textAnchor="middle" fill="#a5b4fc" fontSize="12" fontWeight="700">
                BOB
              </text>
              <text x="61" y="42" textAnchor="middle" fill="#cbd5e1" fontSize="10.5">
                Measures & Sifts
              </text>
              <text x="61" y="61" textAnchor="middle" fill="#f1f5f9" fontSize="12" fontWeight="700" fontFamily="monospace">
                {counts ? `${counts.sifted.toLocaleString()} bits` : '—'}
              </text>
              <text x="61" y="79" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="monospace">
                {security ? `QBER ${(security.qber * 100).toFixed(2)}%` : 'Z / X Basis'}
              </text>
            </g>

            {/* Distillation */}
            <g transform="translate(775, 18)">
              <rect
                width="132"
                height="104"
                rx="12"
                fill={status === 'insecure' ? 'rgba(244,63,94,0.1)' : 'rgba(16,185,129,0.09)'}
                stroke={statusColor}
                strokeWidth="1.5"
              />
              <text x="66" y="22" textAnchor="middle" fill={statusColor} fontSize="11.5" fontWeight="700">
                DISTILLATION
              </text>
              <text x="66" y="41" textAnchor="middle" fill="#cbd5e1" fontSize="10">
                Cascade + Toeplitz
              </text>
              <text x="66" y="62" textAnchor="middle" fill="#f1f5f9" fontSize="12.5" fontWeight="700" fontFamily="monospace">
                {status === 'insecure' || key?.success === false
                  ? 'ABORTED'
                  : key?.key_id
                    ? `${key.final_key_length.toLocaleString()} bits`
                    : '—'}
              </text>
              <text x="66" y="81" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="monospace">
                {key?.key_id ? key.key_id : 'HKDF → AES-256-GCM'}
              </text>
              <text x="66" y="96" textAnchor="middle" fill="#64748b" fontSize="9" fontFamily="monospace">
                {key?.key_id ? 'Stored in Key Vault' : 'No key issued'}
              </text>
            </g>
          </svg>
        </div>
      </div>

      {/* Attack Telemetry from Live Backend */}
      {simulation?.attacks?.length > 0 && (
        <div className="card">
          <div className="section-header" style={{ marginBottom: 10 }}>
            <h3 className="section-title" style={{ fontSize: '0.88rem' }}>
              Eavesdropper Telemetry (Measured on Server)
            </h3>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Attack</th>
                  <th>Intercepted</th>
                  <th>Interception Rate</th>
                  <th>Eve Reliable Knowledge</th>
                </tr>
              </thead>
              <tbody>
                {simulation.attacks.map((a, idx) => (
                  <tr key={idx}>
                    <td className="mono" style={{ color: '#fbbf24', fontWeight: 700 }}>{a.name}</td>
                    <td className="mono">{Number(a.num_intercepted ?? 0).toLocaleString()}</td>
                    <td className="mono">{((a.interception_rate ?? 0) * 100).toFixed(2)}%</td>
                    <td className="mono">{((a.eve_reliable_knowledge_fraction ?? 0) * 100).toFixed(2)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Qubit-by-Qubit Matrix (Available in Local Simulator Mode) */}
      {trace.length > 0 && (
        <div className="card">
          <div className="section-header">
            <div>
              <h3 className="section-title">
                <Eye size={16} color="var(--indigo)" />
                Qubit Transmission & Basis Sifting Inspector (First {trace.length} Qubits)
              </h3>
              <p className="section-subtitle">
                Green = sifted match · Amber = Eve intercepted · Red = bit error in sifted key · Dim = lost photon or basis mismatch
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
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
                      <td className="mono" style={{ color: q.aliceBasis === 'Z' ? 'var(--cyan)' : 'var(--indigo)' }}>
                        {q.aliceBasis} ({q.aliceBasis === 'Z' ? '+' : '×'})
                      </td>
                      <td className="mono">{q.stateLabel}</td>
                      <td className="mono">
                        {q.intercepted ? (
                          <span style={{ color: 'var(--amber)', fontWeight: 600 }}>{q.eveBasis}</span>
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
                      <td className="mono" style={{ color: q.bobBasis === 'Z' ? 'var(--cyan)' : 'var(--indigo)' }}>
                        {q.bobBasis} ({q.bobBasis === 'Z' ? '+' : '×'})
                      </td>
                      <td className="mono" style={{ fontWeight: 700 }}>
                        {q.bobBit === null ? '—' : q.bobBit}
                      </td>
                      <td>
                        {!q.detected ? (
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>Photon lost</span>
                        ) : !q.basesMatch ? (
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>Discarded (basis ≠)</span>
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

      {!simulation && (
        <div className="card" style={{ textAlign: 'center', padding: '26px 20px', color: 'var(--text-secondary)' }}>
          <Cpu size={28} style={{ color: 'var(--cyan)', marginBottom: 8 }} />
          <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>
            Configure parameters on the left or choose a quick preset, then click Run Simulation
          </div>
          <div style={{ fontSize: '0.8rem' }}>
            Calls <code className="mono">POST /api/simulation/run</code> and visualizes QBER bounds, Eve estimation, Cascade reconciliation, and key distillation.
          </div>
        </div>
      )}
    </div>
  );
}
