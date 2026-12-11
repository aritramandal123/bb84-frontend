import React from 'react';
import { Activity, AlertTriangle, CheckCircle2, ShieldAlert, KeyRound } from 'lucide-react';

/**
 * Graphical QBER Confidence Interval Gauge & Cascade/Toeplitz Key Distillation Waterfall
 */
export default function QberGaugeChart({ security, counts, keyOut }) {
  if (!security) return null;

  const qber = Number(security.qber ?? 0);
  const lower = Number(security.ci_low ?? qber);
  const upper = Number(security.upper_bound ?? security.ci_high ?? qber);
  const threshold = Number(security.abort_threshold ?? 0.11);
  const expectedNoise = Number(security.expected_noise_qber ?? 0);
  const status = (security.status || 'inconclusive').toLowerCase();

  const maxScale = Math.max(0.3, Math.ceil(Math.max(upper, threshold, qber) * 10 + 0.5) / 10);
  const pct = (val) => Math.min(100, Math.max(0, (val / maxScale) * 100));

  const statusColor =
    status === 'secure'
      ? '#15803d'
      : status === 'insecure'
        ? '#b91c1c'
        : '#a16207';

  const sent = counts?.num_qubits ?? 0;
  const detected = counts?.detected ?? 0;
  const sifted = counts?.sifted ?? 0;
  const remaining = counts?.key ?? keyOut?.raw_key_length ?? Math.max(0, sifted - (security.sample_size ?? 0));
  const leaked = keyOut?.leaked_bits ?? 0;
  const finalBits = keyOut?.final_key_length ?? 0;

  const waterfallRows = [
    { label: 'Sent Qubits', value: sent, color: '#0f766e' },
    { label: 'Detected Photons', value: detected, color: '#0f766e' },
    { label: 'Sifted Bits (Basis Match)', value: sifted, color: '#1d4ed8' },
    { label: 'Post-Sample Bits (n)', value: remaining, color: '#1d4ed8' },
    { label: 'Cascade + Verification Tag Leaked', value: leaked, color: '#b45309' },
    { label: 'Final Distilled Key', value: finalBits, color: status === 'insecure' ? '#b91c1c' : '#15803d' },
  ];

  const maxBar = Math.max(1, sent, sifted, remaining);

  return (
    <div className="two-col">
      {/* QBER Confidence Gauge */}
      <div className="card">
        <div className="section-header">
          <div>
            <h3 className="section-title">
              <Activity size={16} color={statusColor} />
              QBER & Statistical Confidence Bounds
            </h3>
            <p className="section-subtitle">
              Confidence {((security.confidence ?? 0.99) * 100).toFixed(1)}% · Abort threshold {(threshold * 100).toFixed(1)}%
            </p>
          </div>
          <span className={`badge badge-${status}`}>{status}</span>
        </div>

        <svg viewBox="0 0 540 132" style={{ width: '100%', height: 'auto', display: 'block', marginTop: 4 }}>
          <rect
            x="24"
            y="36"
            width={(pct(threshold) / 100) * 492}
            height="34"
            rx="3"
            fill="#f0fdfa"
          />
          <rect
            x={24 + (pct(threshold) / 100) * 492}
            y="36"
            width={492 - (pct(threshold) / 100) * 492}
            height="34"
            rx="3"
            fill="#fef2f2"
          />

          <line x1="24" y1="53" x2="516" y2="53" stroke="#d4d4d8" strokeWidth="2" />

          {[0, 0.05, 0.11, 0.2, 0.25, 0.3, 0.4]
            .filter((t) => t <= maxScale + 1e-6)
            .map((t) => {
              const x = 24 + (pct(t) / 100) * 492;
              const isThresh = Math.abs(t - threshold) < 0.001;
              return (
                <g key={t}>
                  <line
                    x1={x}
                    y1={isThresh ? 22 : 47}
                    x2={x}
                    y2={isThresh ? 84 : 59}
                    stroke={isThresh ? '#b91c1c' : '#64748b'}
                    strokeWidth={isThresh ? 2 : 1}
                    strokeDasharray={isThresh ? '4 3' : undefined}
                  />
                  <text
                    x={x}
                    y={isThresh ? 17 : 100}
                    textAnchor="middle"
                    fill={isThresh ? '#b91c1c' : '#475569'}
                    fontSize="10"
                    fontFamily="monospace"
                    fontWeight={isThresh ? '700' : '400'}
                  >
                    {(t * 100).toFixed(0)}%{isThresh ? ' Abort' : ''}
                  </text>
                </g>
              );
            })}

          {expectedNoise > 0 && (
            <g>
              <line
                x1={24 + (pct(expectedNoise) / 100) * 492}
                y1="30"
                x2={24 + (pct(expectedNoise) / 100) * 492}
                y2="76"
                stroke="#2563eb"
                strokeWidth="2"
                strokeDasharray="2 2"
              />
              <text
                x={24 + (pct(expectedNoise) / 100) * 492}
                y="118"
                textAnchor="middle"
                fill="#2563eb"
                fontSize="9.5"
                fontFamily="monospace"
              >
                Expected {(expectedNoise * 100).toFixed(1)}%
              </text>
            </g>
          )}

          <line
            x1={24 + (pct(lower) / 100) * 492}
            y1="53"
            x2={24 + (pct(upper) / 100) * 492}
            y2="53"
            stroke={statusColor}
            strokeWidth="7"
            strokeLinecap="round"
            opacity="0.45"
          />
          <circle
            cx={24 + (pct(qber) / 100) * 492}
            cy="53"
            r="6.5"
            fill={statusColor}
            stroke="#ffffff"
            strokeWidth="2"
          />
        </svg>

        <div className="kpi-grid" style={{ marginTop: 10, gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
          <div className="kpi-tile">
            <div className="kpi-label">Observed QBER</div>
            <div className="kpi-val" style={{ fontSize: '1.05rem', color: statusColor }}>
              {(qber * 100).toFixed(3)}%
            </div>
            <div className="kpi-sub">
              {security.num_errors ?? '—'} / {security.sample_size ?? '—'} sample errors
            </div>
          </div>
          <div className="kpi-tile">
            <div className="kpi-label">CI & Upper Bound</div>
            <div className="kpi-val" style={{ fontSize: '0.94rem' }}>
              [{(lower * 100).toFixed(2)}%, {(upper * 100).toFixed(2)}%]
            </div>
            <div className="kpi-sub">Upper vs {(threshold * 100).toFixed(1)}% limit</div>
          </div>
          <div className="kpi-tile">
            <div className="kpi-label">Est. Eve Fraction</div>
            <div
              className="kpi-val"
              style={{
                fontSize: '1.05rem',
                color: security.eavesdropping_suspected ? 'var(--amber)' : 'var(--emerald)',
              }}
            >
              {((security.estimated_interception_fraction ?? 0) * 100).toFixed(1)}%
            </div>
            <div className="kpi-sub">
              {security.eavesdropping_suspected ? 'Excess QBER detected' : 'Within expected noise'}
            </div>
          </div>
        </div>

        {security.eavesdropping_suspected && status !== 'insecure' && (
          <div className="alert-warning" style={{ marginTop: 12 }}>
            <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Eavesdropping Suspected (Partial Attack):</strong> Lower confidence bound (
              {(lower * 100).toFixed(2)}%) exceeds expected channel noise (
              {(expectedNoise * 100).toFixed(2)}%).
            </div>
          </div>
        )}

        {status === 'insecure' && (
          <div className="alert-error" style={{ marginTop: 12, marginBottom: 0 }}>
            <ShieldAlert size={17} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Protocol Aborted:</strong> Observed QBER ({(qber * 100).toFixed(2)}%) exceeds the{' '}
              {(threshold * 100).toFixed(1)}% threshold.
            </div>
          </div>
        )}

        {status === 'secure' && !security.eavesdropping_suspected && (
          <div
            style={{
              marginTop: 12,
              padding: '10px 12px',
              borderRadius: 6,
              background: 'var(--emerald-soft)',
              border: '1px solid #86efac',
              color: '#14532d',
              fontSize: '0.8rem',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <CheckCircle2 size={16} />
            <span>
              One-sided upper bound ({(upper * 100).toFixed(2)}%) ≤ {(threshold * 100).toFixed(1)}% threshold.
            </span>
          </div>
        )}

        {Array.isArray(security.reasons) && security.reasons.length > 0 && (
          <ul style={{ margin: '10px 0 0 18px', padding: 0, fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
            {security.reasons.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        )}
      </div>

      {/* Key Distillation & Bit Budget Waterfall */}
      <div className="card">
        <div className="section-header">
          <div>
            <h3 className="section-title">
              <KeyRound size={16} color="var(--emerald)" />
              Cascade & Privacy Amplification Bit Budget
            </h3>
            <p className="section-subtitle">
              <code className="mono">floor(n(1 - h(e_upper)) - leaked - 2·log₂(1/ε))</code>
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 11, marginTop: 6 }}>
          {waterfallRows.map((row) => {
            const widthPct = row.value > 0 ? Math.max(2, (row.value / maxBar) * 100) : 0;
            return (
              <div key={row.label}>
                <div className="field-row" style={{ marginBottom: 4 }}>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{row.label}</span>
                  <span className="mono" style={{ fontSize: '0.78rem', fontWeight: 700, color: row.color }}>
                    {Number(row.value).toLocaleString()} bits
                  </span>
                </div>
                <div
                  style={{
                    height: 9,
                    background: 'var(--bg-input)',
                    borderRadius: 999,
                    overflow: 'hidden',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div
                    style={{
                      width: `${widthPct}%`,
                      height: '100%',
                      background: row.color,
                      borderRadius: 999,
                      transition: 'width 0.35s ease',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div
          className="code-block"
          style={{ marginTop: 14, fontSize: '0.74rem', display: 'flex', flexDirection: 'column', gap: 4 }}
        >
          <div>
            <strong>Secret key fraction (conservative):</strong>{' '}
            {((security.conservative_secret_key_fraction ?? 0) * 100).toFixed(2)}%
          </div>
          {keyOut?.reconciliation && (
            <>
              <div>
                <strong>Cascade reconciliation:</strong> {keyOut.reconciliation.passes} passes ·{' '}
                {keyOut.reconciliation.initial_errors} initial errors →{' '}
                {keyOut.reconciliation.residual_errors} residual · efficiency{' '}
                {keyOut.reconciliation.efficiency?.toFixed?.(3) ?? keyOut.reconciliation.efficiency}
              </div>
              <div>
                <strong>Total leaked bits:</strong> {keyOut.leaked_bits} (Cascade{' '}
                {keyOut.reconciliation.leaked_bits} + 64-bit tag)
              </div>
            </>
          )}
          <div>
            <strong>Secret key rate (per qubit):</strong>{' '}
            {keyOut ? ((keyOut.secret_key_rate ?? 0) * 100).toFixed(3) : '0.000'}%
          </div>
        </div>
      </div>
    </div>
  );
}
