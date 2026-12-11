import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Sliders,
  Binary,
  Swords,
  RefreshCw,
  AlertTriangle,
  ShieldAlert,
} from 'lucide-react';
import QberGaugeChart from './QberGaugeChart.jsx';

export default function SecurityAnalyzerView({
  client,
  simulations,
  selectedSimId,
  activeSimulation,
  onSelectSimId,
}) {
  const [thresholds, setThresholds] = useState(null);
  const [attackCatalog, setAttackCatalog] = useState([]);

  // POST /api/security/analyze
  const [overrideThreshold, setOverrideThreshold] = useState(0.11);
  const [overrideConfidence, setOverrideConfidence] = useState(0.99);
  const [overrideNoise, setOverrideNoise] = useState('');
  const [analyzeResult, setAnalyzeResult] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);

  // POST /api/security/qber
  const [qberSource, setQberSource] = useState('raw');
  const [aliceSample, setAliceSample] = useState('01101001101011001010110010110101');
  const [bobSample, setBobSample] = useState('01101001101111001010110010010101');
  const [qberConf, setQberConf] = useState(0.99);
  const [qberResult, setQberResult] = useState(null);
  const [computingQber, setComputingQber] = useState(false);

  const [error, setError] = useState(null);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      client.getThresholds().catch(() => null),
      client.getAttacks().catch(() => null),
    ]).then(([t, a]) => {
      if (!mounted) return;
      if (t) {
        setThresholds(t);
        if (t.abort_threshold !== undefined) setOverrideThreshold(t.abort_threshold);
        if (t.default_confidence !== undefined) setOverrideConfidence(t.default_confidence);
      }
      if (a?.attacks) setAttackCatalog(a.attacks);
    });
    return () => {
      mounted = false;
    };
  }, [client]);

  const handleAnalyze = async (e) => {
    e.preventDefault();
    if (!selectedSimId) {
      setError({ code: 'invalid_request', message: 'Run or select a simulation first.' });
      return;
    }
    setAnalyzing(true);
    setError(null);
    try {
      const settings = {
        abort_threshold: Number(overrideThreshold),
        confidence: Number(overrideConfidence),
      };
      if (overrideNoise.trim() !== '') {
        settings.expected_noise_qber = Number(overrideNoise);
      }
      const simPromise =
        activeSimulation?.simulation_id === selectedSimId
          ? Promise.resolve(activeSimulation)
          : client.getSimulation(selectedSimId).catch(() => null);

      const [res, simData] = await Promise.all([
        client.analyzeSimulation({
          simulation_id: selectedSimId,
          settings,
        }),
        simPromise,
      ]);
      setAnalyzeResult({
        security: res,
        counts: simData?.counts ?? null,
        keyOut: simData?.key ?? null,
      });
    } catch (err) {
      setError(err.apiError || { code: 'error', message: err.message });
    } finally {
      setAnalyzing(false);
    }
  };

  const handleComputeQber = async (e) => {
    e.preventDefault();
    setComputingQber(true);
    setError(null);
    try {
      const payload =
        qberSource === 'simulation'
          ? {
              simulation_id: selectedSimId,
              settings: { confidence: Number(qberConf) },
            }
          : {
              alice_sample: aliceSample.replace(/\s+/g, ''),
              bob_sample: bobSample.replace(/\s+/g, ''),
              settings: { confidence: Number(qberConf) },
            };
      const res = await client.estimateQber(payload);
      setQberResult(res);
    } catch (err) {
      setError(err.apiError || { code: 'error', message: err.message });
    } finally {
      setComputingQber(false);
    }
  };

  const generateSampleBits = (errRate) => {
    const len = 64;
    let a = '';
    let b = '';
    for (let i = 0; i < len; i += 1) {
      const bit = Math.random() < 0.5 ? '0' : '1';
      a += bit;
      const flipped = Math.random() < errRate ? (bit === '0' ? '1' : '0') : bit;
      b += flipped;
    }
    setAliceSample(a);
    setBobSample(b);
  };

  const cleanA = aliceSample.replace(/\s+/g, '');
  const cleanB = bobSample.replace(/\s+/g, '');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {error && (
        <div className="alert-error">
          <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong className="mono">{error.code}:</strong> {error.message}
          </div>
        </div>
      )}

      {/* Thresholds + Attack Catalog */}
      <div className="two-col">
        <div className="panel">
          <div className="section-header">
            <div>
              <h3 className="section-title">
                <ShieldCheck size={16} color="var(--emerald)" />
                Security Thresholds & Defaults
              </h3>
              <p className="section-subtitle">
                <code className="mono">GET /api/security/thresholds</code>
              </p>
            </div>
          </div>
          {thresholds ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
                <div className="kpi-tile">
                  <div className="kpi-label">Abort Threshold</div>
                  <div className="kpi-val" style={{ color: 'var(--rose)' }}>
                    {((thresholds.abort_threshold ?? 0.11) * 100).toFixed(1)}%
                  </div>
                  <div className="kpi-sub">Max tolerated QBER</div>
                </div>
                <div className="kpi-tile">
                  <div className="kpi-label">Default Confidence</div>
                  <div className="kpi-val" style={{ color: 'var(--cyan)' }}>
                    {((thresholds.default_confidence ?? 0.99) * 100).toFixed(1)}%
                  </div>
                  <div className="kpi-sub">One-sided upper bound</div>
                </div>
              </div>
              {thresholds.description && (
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  {thresholds.description}
                </div>
              )}
            </div>
          ) : (
            <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>Loading thresholds...</div>
          )}
        </div>

        <div className="panel">
          <div className="section-header">
            <div>
              <h3 className="section-title">
                <Swords size={16} color="var(--amber)" />
                Attack Catalog
              </h3>
              <p className="section-subtitle">
                <code className="mono">GET /api/attacks</code>
              </p>
            </div>
          </div>
          {attackCatalog.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>Loading attack catalog...</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {attackCatalog.map((atk) => (
                <div key={atk.name} className="card" style={{ background: 'var(--bg-input)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <strong className="mono" style={{ color: 'var(--amber)', fontSize: '0.84rem' }}>
                      {atk.name}
                    </strong>
                    {atk.default_expected_qber !== undefined && atk.default_expected_qber !== null && (
                      <span className="badge badge-inconclusive">
                        Default +{(atk.default_expected_qber * 100).toFixed(1)}% QBER
                      </span>
                    )}
                  </div>
                  <p style={{ margin: '0 0 8px', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    {atk.description}
                  </p>
                  {atk.parameters && (
                    <pre className="code-block" style={{ fontSize: '0.72rem' }}>
                      {JSON.stringify(atk.parameters, null, 2)}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Re-analyze stored simulation */}
      <div className="panel">
        <div className="section-header">
          <div>
            <h3 className="section-title">
              <Sliders size={16} color="var(--cyan)" />
              Re-Analyze Stored Simulation with Setting Overrides
            </h3>
            <p className="section-subtitle">
              <code className="mono">POST /api/security/analyze</code>
            </p>
          </div>
        </div>

        <form
          onSubmit={handleAnalyze}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: 12,
            alignItems: 'end',
          }}
        >
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Simulation ID</label>
            <select
              className="select mono"
              value={selectedSimId || ''}
              onChange={(e) => onSelectSimId(e.target.value)}
            >
              <option value="">-- Select simulation --</option>
              {simulations.map((s) => (
                <option key={s.simulation_id} value={s.simulation_id}>
                  {s.simulation_id} ({s.security_status || s.status}, QBER{' '}
                  {((s.qber ?? 0) * 100).toFixed(1)}%)
                </option>
              ))}
            </select>
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label>Abort Threshold ({(overrideThreshold * 100).toFixed(1)}%)</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              max="0.49"
              className="input mono"
              value={overrideThreshold}
              onChange={(e) => setOverrideThreshold(Number(e.target.value))}
            />
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label>Confidence</label>
            <select
              className="select mono"
              value={overrideConfidence}
              onChange={(e) => setOverrideConfidence(Number(e.target.value))}
            >
              <option value={0.9}>0.90 (90%)</option>
              <option value={0.95}>0.95 (95%)</option>
              <option value={0.99}>0.99 (99%)</option>
              <option value={0.999}>0.999 (99.9%)</option>
            </select>
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label>Expected Noise QBER (opt)</label>
            <input
              type="number"
              step="0.005"
              min="0"
              max="0.49"
              placeholder="Auto from channel"
              className="input mono"
              value={overrideNoise}
              onChange={(e) => setOverrideNoise(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={analyzing || !selectedSimId}>
            <RefreshCw size={14} />
            {analyzing ? 'Analyzing...' : 'Run Security Analysis'}
          </button>
        </form>

        {analyzeResult && (
          <div style={{ marginTop: 18 }}>
            <QberGaugeChart
              security={analyzeResult.security}
              counts={analyzeResult.counts}
              keyOut={analyzeResult.keyOut}
            />
          </div>
        )}
      </div>

      {/* QBER Estimator */}
      <div className="panel">
        <div className="section-header">
          <div>
            <h3 className="section-title">
              <Binary size={16} color="var(--indigo)" />
              Standalone QBER & Confidence Bound Estimator
            </h3>
            <p className="section-subtitle">
              <code className="mono">POST /api/security/qber</code> — Estimate QBER from a stored simulation or raw <code className="mono">alice_sample</code> & <code className="mono">bob_sample</code> bit strings.
            </p>
          </div>

          <div className="mode-switch">
            <button
              type="button"
              className={`mode-btn ${qberSource === 'raw' ? 'active' : ''}`}
              onClick={() => setQberSource('raw')}
            >
              Raw Bit Strings
            </button>
            <button
              type="button"
              className={`mode-btn ${qberSource === 'simulation' ? 'active' : ''}`}
              onClick={() => setQberSource('simulation')}
            >
              Stored Simulation
            </button>
          </div>
        </div>

        <form onSubmit={handleComputeQber}>
          {qberSource === 'raw' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-sm" onClick={() => generateSampleBits(0.02)}>
                  Generate 64b (~2% noise)
                </button>
                <button type="button" className="btn btn-sm" onClick={() => generateSampleBits(0.25)}>
                  Generate 64b (~25% Eve)
                </button>
              </div>
              <div className="two-col">
                <div className="field" style={{ marginBottom: 0 }}>
                  <div className="field-row">
                    <label>Alice Sample Bits</label>
                    <span className="field-value">{cleanA.length} bits</span>
                  </div>
                  <textarea
                    className="textarea"
                    value={aliceSample}
                    onChange={(e) => setAliceSample(e.target.value)}
                  />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <div className="field-row">
                    <label>Bob Sample Bits</label>
                    <span className="field-value">{cleanB.length} bits</span>
                  </div>
                  <textarea
                    className="textarea"
                    value={bobSample}
                    onChange={(e) => setBobSample(e.target.value)}
                  />
                </div>
              </div>

              {cleanA.length > 0 && cleanA.length === cleanB.length && cleanA.length <= 256 && (
                <div className="card" style={{ background: 'var(--bg-input)', padding: 12 }}>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginBottom: 6 }}>
                    Bit-by-bit XOR Diff (red = mismatch):
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
                    {cleanA.split('').map((bit, i) => {
                      const mismatch = bit !== cleanB[i];
                      return (
                        <span
                          key={i}
                          className="mono"
                          title={`Index ${i}: Alice=${bit}, Bob=${cleanB[i]}`}
                          style={{
                            width: 18,
                            height: 22,
                            display: 'inline-grid',
                            placeItems: 'center',
                            borderRadius: 4,
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            background: mismatch ? 'var(--rose-soft)' : 'var(--emerald-soft)',
                            color: mismatch ? 'var(--rose)' : 'var(--emerald)',
                            border: mismatch
                              ? '1px solid #fca5a5'
                              : '1px solid #86efac',
                          }}
                        >
                          {mismatch ? '×' : bit}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="field">
              <label>Stored Simulation</label>
              <select
                className="select mono"
                value={selectedSimId || ''}
                onChange={(e) => onSelectSimId(e.target.value)}
              >
                <option value="">-- Select simulation --</option>
                {simulations.map((s) => (
                  <option key={s.simulation_id} value={s.simulation_id}>
                    {s.simulation_id} ({s.security_status || s.status})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div style={{ display: 'flex', gap: 12, alignItems: 'end', marginTop: 12, flexWrap: 'wrap' }}>
            <div className="field" style={{ marginBottom: 0, width: 200 }}>
              <label>Confidence</label>
              <select
                className="select mono"
                value={qberConf}
                onChange={(e) => setQberConf(Number(e.target.value))}
              >
                <option value={0.9}>0.90</option>
                <option value={0.95}>0.95</option>
                <option value={0.99}>0.99</option>
                <option value={0.999}>0.999</option>
              </select>
            </div>
            <button type="submit" className="btn btn-primary" disabled={computingQber}>
              {computingQber ? 'Estimating...' : 'Estimate QBER'}
            </button>
          </div>
        </form>

        {qberResult && (
          <div className="kpi-grid" style={{ marginTop: 16 }}>
            <div className="kpi-tile">
              <div className="kpi-label">Observed QBER</div>
              <div className="kpi-val" style={{ color: qberResult.qber > 0.11 ? 'var(--rose)' : 'var(--emerald)' }}>
                {(qberResult.qber * 100).toFixed(3)}%
              </div>
              <div className="kpi-sub">
                {qberResult.num_errors} errors / {qberResult.sample_size} bits
              </div>
            </div>
            <div className="kpi-tile">
              <div className="kpi-label">CI Low / High</div>
              <div className="kpi-val" style={{ fontSize: '0.96rem' }}>
                [{(qberResult.ci_low * 100).toFixed(2)}%, {(qberResult.ci_high * 100).toFixed(2)}%]
              </div>
            </div>
            <div className="kpi-tile">
              <div className="kpi-label">One-Sided Upper Bound</div>
              <div className="kpi-val" style={{ color: qberResult.upper_bound > 0.11 ? 'var(--amber)' : 'var(--cyan)' }}>
                {(qberResult.upper_bound * 100).toFixed(3)}%
              </div>
            </div>
            <div className="kpi-tile">
              <div className="kpi-label">11% Threshold Check</div>
              <div className="kpi-val" style={{ fontSize: '0.95rem' }}>
                {qberResult.upper_bound <= 0.11 ? (
                  <span className="badge badge-secure">Within 11% Bound</span>
                ) : qberResult.qber <= 0.11 ? (
                  <span className="badge badge-inconclusive">
                    <AlertTriangle size={12} /> Inconclusive
                  </span>
                ) : (
                  <span className="badge badge-insecure">Exceeds 11%</span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
