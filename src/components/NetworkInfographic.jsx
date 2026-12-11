import React from 'react';
import {
  Radio,
  Cpu,
  Eye,
  Waves,
  SatelliteDish,
  KeyRound,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react';

/**
 * Restrained icon-based network diagram and essential result summary.
 */
export default function NetworkInfographic({
  simulation,
  config,
  previewMode = false,
}) {
  const numQubits =
    simulation?.counts?.num_qubits ?? simulation?.config?.num_qubits ?? config?.num_qubits ?? 60000;
  const fiberKm =
    simulation?.config?.channel?.fiber_length_km ?? config?.channel?.fiber_length_km ?? 5;
  const attacks = simulation?.attacks ?? simulation?.config?.attacks ?? config?.attacks ?? [];
  const noiseQber =
    simulation?.expected?.noise_qber ??
    (simulation?.config?.channel?.noise ?? config?.channel?.noise ?? []).reduce(
      (acc, n) => acc + Number(n?.qber ?? n?.p ?? n?.error_rate ?? 0),
      0
    );

  const counts = simulation?.counts;
  const security = simulation?.security;
  const keyOut = simulation?.key;
  const status = (security?.status || '').toLowerCase();
  const hasEve = attacks.length > 0;

  const statusColor =
    status === 'secure'
      ? 'var(--ok)'
      : status === 'insecure'
        ? 'var(--err)'
        : status === 'inconclusive'
          ? 'var(--warn)'
          : 'var(--text-primary)';

  const qberPct = security ? security.qber * 100 : null;
  const thresholdPct = (security?.abort_threshold ?? 0.11) * 100;
  const qberGaugeWidth = qberPct !== null ? Math.min(100, (qberPct / 35) * 100) : 0;
  const thresholdMarkerPos = Math.min(100, (thresholdPct / 35) * 100);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Network Topology */}
      <div className="panel">
        <div className="section-header" style={{ marginBottom: 14 }}>
          <div>
            <h2 className="section-title">
              {previewMode ? 'Network Topology' : 'Quantum Link Summary'}
            </h2>
            <p className="section-subtitle">
              Alice → {hasEve ? `Eve (×${attacks.length}) → ` : ''}Optical Fiber ({fiberKm} km) → Bob → Key Vault
            </p>
          </div>
          {!previewMode && status && (
            <span className={`badge badge-${status}`}>
              {status === 'secure' && <ShieldCheck size={12} />}
              {status === 'inconclusive' && <AlertTriangle size={12} />}
              {status === 'insecure' && <ShieldAlert size={12} />}
              {status}
            </span>
          )}
        </div>

        <div className="network-flow">
          {/* Alice */}
          <div className="net-node net-node-quantum">
            <div className="net-icon-ring net-ring-teal">
              <Radio size={20} />
            </div>
            <div className="net-node-title">Alice</div>
            <div className="net-node-sub">Transmitter</div>
            <div className="net-metric mono">{numQubits.toLocaleString()} qubits</div>
          </div>

          <div className="net-link">
            <div className="net-link-line" />
            <ArrowRight size={14} className="net-link-arrow" />
          </div>

          {/* Fiber + Eve */}
          <div className={`net-node ${hasEve ? 'net-node-eve' : 'net-node-quantum'}`}>
            <div className={`net-icon-ring ${hasEve ? 'net-ring-amber' : 'net-ring-teal'}`}>
              {hasEve ? <Eye size={20} /> : <Waves size={20} />}
            </div>
            <div className="net-node-title">
              {hasEve ? `Fiber + Eve (×${attacks.length})` : 'Optical Fiber'}
            </div>
            <div className="net-node-sub">
              {fiberKm} km · {(noiseQber * 100).toFixed(1)}% noise
            </div>
            <div
              className="net-metric mono"
              style={{ color: hasEve ? 'var(--warn)' : 'var(--teal)' }}
            >
              {hasEve
                ? `Intercept ${attacks.map((a) => `${Math.round((a.parameters?.interception_probability ?? 1) * 100)}%`).join(' + ')}`
                : 'Clean Channel'}
            </div>
          </div>

          <div className="net-link">
            <div className={`net-link-line ${hasEve ? 'net-line-amber' : ''}`} />
            <ArrowRight size={14} className="net-link-arrow" style={hasEve ? { color: 'var(--warn)' } : undefined} />
          </div>

          {/* Bob */}
          <div className="net-node net-node-quantum">
            <div className="net-icon-ring net-ring-teal">
              <SatelliteDish size={20} />
            </div>
            <div className="net-node-title">Bob</div>
            <div className="net-node-sub">Detector & Sifter</div>
            <div className="net-metric mono">
              {!previewMode && counts ? `${counts.sifted.toLocaleString()} sifted` : 'Z / X Basis'}
            </div>
          </div>

          <div className="net-link">
            <div
              className="net-link-line"
              style={{
                background: !previewMode && status === 'insecure' ? 'var(--err)' : 'var(--accent)',
              }}
            />
            <ArrowRight
              size={14}
              className="net-link-arrow"
              style={{ color: !previewMode && status === 'insecure' ? 'var(--err)' : 'var(--accent)' }}
            />
          </div>

          {/* AES-256 Key */}
          <div className="net-node">
            <div
              className={`net-icon-ring ${
                !previewMode && status === 'insecure'
                  ? 'net-ring-rose'
                  : !previewMode && status === 'secure'
                    ? 'net-ring-emerald'
                    : ''
              }`}
            >
              {!previewMode && status === 'insecure' ? (
                <ShieldAlert size={20} />
              ) : (
                <KeyRound size={20} />
              )}
            </div>
            <div className="net-node-title">AES-256 Key</div>
            <div className="net-node-sub">HKDF + GCM</div>
            <div
              className="net-metric mono"
              style={{ color: previewMode ? 'var(--accent)' : statusColor }}
            >
              {previewMode
                ? 'Ready'
                : status === 'insecure' || keyOut?.success === false
                  ? 'Aborted'
                  : keyOut?.key_id
                    ? `${keyOut.final_key_length.toLocaleString()} bits`
                    : '—'}
            </div>
          </div>
        </div>

        <div className="classical-strip">
          <Cpu size={13} />
          <span>
            Classical Post-Processing: Basis Sifting → Sample Disclosure → Cascade Error Correction → Privacy Amplification
          </span>
        </div>
      </div>

      {/* Essential Numbers & Summary Cards (Shown on Simulation Result Page) */}
      {!previewMode && simulation && security && (
        <>
          <div className="kpi-grid">
            <div className="kpi-tile kpi-tile-blue">
              <div className="kpi-label">Observed QBER</div>
              <div className="kpi-val" style={{ color: statusColor }}>
                {qberPct.toFixed(2)}%
              </div>
              <div className="kpi-sub">
                {security.num_errors ?? 0} / {security.sample_size ?? 0} sample errors
              </div>
            </div>

            <div className={`kpi-tile ${security.eavesdropping_suspected || status === 'insecure' ? 'kpi-tile-warn' : 'kpi-tile-teal'}`}>
              <div className="kpi-label">Est. Eve Fraction</div>
              <div
                className="kpi-val"
                style={{
                  color:
                    security.eavesdropping_suspected || status === 'insecure'
                      ? 'var(--warn)'
                      : 'var(--teal)',
                }}
              >
                {((security.estimated_interception_fraction ?? 0) * 100).toFixed(1)}%
              </div>
              <div className="kpi-sub">
                {security.eavesdropping_suspected ? 'Eavesdropping suspected' : 'Within noise baseline'}
              </div>
            </div>

            <div className="kpi-tile kpi-tile-teal">
              <div className="kpi-label">Upper QBER Bound</div>
              <div className="kpi-val">
                {((security.upper_bound ?? qberPct / 100) * 100).toFixed(2)}%
              </div>
              <div className="kpi-sub">Abort threshold {thresholdPct.toFixed(1)}%</div>
            </div>

            <div className={`kpi-tile ${keyOut?.key_id ? 'kpi-tile-ok' : 'kpi-tile-err'}`}>
              <div className="kpi-label">Final Key Bits</div>
              <div className="kpi-val" style={{ color: keyOut?.key_id ? 'var(--ok)' : 'var(--err)' }}>
                {keyOut?.key_id ? keyOut.final_key_length.toLocaleString() : '0 (Aborted)'}
              </div>
              <div className="kpi-sub">
                {counts ? `From ${counts.sifted.toLocaleString()} sifted` : '—'}
              </div>
            </div>
          </div>

          <div className="two-col">
            {/* Channel Security Card */}
            <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Channel Security</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 700, textTransform: 'uppercase', color: statusColor }}>
                    {status}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>Observed QBER</div>
                  <div className="mono" style={{ fontSize: '1.1rem', fontWeight: 700, color: statusColor }}>
                    {qberPct.toFixed(2)}%
                  </div>
                </div>
              </div>

              <div>
                <div
                  style={{
                    position: 'relative',
                    height: 8,
                    borderRadius: 4,
                    background: '#e4e4e7',
                    overflow: 'visible',
                  }}
                >
                  <div
                    style={{
                      width: `${qberGaugeWidth}%`,
                      height: '100%',
                      borderRadius: 4,
                      background: status === 'secure' ? 'var(--teal)' : statusColor,
                    }}
                  />
                  <div
                    title={`Abort threshold: ${thresholdPct}%`}
                    style={{
                      position: 'absolute',
                      left: `${thresholdMarkerPos}%`,
                      top: -3,
                      bottom: -3,
                      width: 2,
                      background: 'var(--err)',
                    }}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.71rem', color: 'var(--text-muted)', marginTop: 6 }}>
                  <span>0%</span>
                  <span style={{ color: 'var(--err)' }}>Abort Limit {thresholdPct.toFixed(0)}%</span>
                  <span>35%+</span>
                </div>
              </div>

              {security.eavesdropping_suspected && (
                <div className="badge badge-inconclusive" style={{ alignSelf: 'flex-start' }}>
                  Eavesdropping Suspected
                </div>
              )}
            </div>

            {/* Quantum Link Yield Card */}
            <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Quantum Link Yield</div>
                <div style={{ fontSize: '1rem', fontWeight: 600 }}>
                  {counts ? `${((counts.detected / counts.num_qubits) * 100).toFixed(1)}% Photons Detected` : '—'}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, textAlign: 'center' }}>
                <div className="yield-pill">
                  <div className="yield-num mono">{counts?.detected?.toLocaleString() ?? '—'}</div>
                  <div className="yield-lbl">Detected</div>
                </div>
                <div className="yield-pill">
                  <div className="yield-num mono">{counts?.sifted?.toLocaleString() ?? '—'}</div>
                  <div className="yield-lbl">Sifted</div>
                </div>
                <div className="yield-pill">
                  <div className="yield-num mono" style={{ color: keyOut?.key_id ? 'var(--ok)' : 'var(--err)' }}>
                    {keyOut?.final_key_length?.toLocaleString() ?? 0}
                  </div>
                  <div className="yield-lbl">Final Key</div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
