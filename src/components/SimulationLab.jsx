import React, { useState } from 'react';
import {
  Play,
  Plus,
  Trash2,
  RefreshCw,
  ShieldAlert,
  Sliders,
  ArrowUpRight,
  History,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Code2,
} from 'lucide-react';
import NetworkInfographic from './NetworkInfographic.jsx';

const PRESETS = [
  {
    id: 'honest',
    label: 'Honest 5 km (2% noise)',
    badge: 'SECURE',
    config: {
      num_qubits: 60000,
      seed: 1,
      fiber_length_km: 5,
      noise: [{ type: 'depolarizing', qber: 0.02 }],
      attacks: [],
    },
  },
  {
    id: 'full_eve',
    label: 'Full Eve Attack (p = 1.0)',
    badge: 'ABORT 25%',
    config: {
      num_qubits: 60000,
      seed: 1,
      fiber_length_km: 5,
      noise: [{ type: 'depolarizing', qber: 0.02 }],
      attacks: [{ name: 'intercept_resend', parameters: { interception_probability: 1.0 } }],
    },
  },
  {
    id: 'partial_eve',
    label: 'Partial Eve (p = 0.2)',
    badge: 'SUSPECTED',
    config: {
      num_qubits: 100000,
      seed: 1,
      fiber_length_km: 0,
      noise: [],
      attacks: [{ name: 'intercept_resend', parameters: { interception_probability: 0.2 } }],
    },
  },
  {
    id: 'two_eves',
    label: 'Two Sequential Eves',
    badge: '~37.5% QBER',
    config: {
      num_qubits: 60000,
      seed: 7,
      fiber_length_km: 2,
      noise: [{ type: 'depolarizing', qber: 0.01 }],
      attacks: [
        { name: 'intercept_resend', parameters: { interception_probability: 1.0 } },
        { name: 'intercept_resend', parameters: { interception_probability: 1.0 } },
      ],
    },
  },
  {
    id: 'inconclusive',
    label: 'Tiny Sample (Inconclusive)',
    badge: 'LOW N',
    config: {
      num_qubits: 350,
      seed: 42,
      fiber_length_km: 12,
      noise: [{ type: 'depolarizing', qber: 0.06 }],
      attacks: [],
    },
  },
];

function serializeNoiseModel(n) {
  if (n.type === 'depolarizing') {
    return { type: 'depolarizing', qber: Number(n.qber ?? 0.02) };
  }
  if (n.type === 'bit_flip' || n.type === 'phase_flip') {
    return { type: n.type, p: Number(n.p ?? n.qber ?? 0.02) };
  }
  if (n.type === 'misalignment') {
    return { type: 'misalignment', error_rate: Number(n.error_rate ?? n.qber ?? 0.02) };
  }
  if (n.type === 'pauli') {
    return {
      type: 'pauli',
      px: Number(n.px ?? 0.01),
      py: Number(n.py ?? 0.01),
      pz: Number(n.pz ?? 0.01),
    };
  }
  return { type: 'none' };
}

export default function SimulationLab({
  client,
  simulations,
  onSimulationCreated,
  onOpenSimulationResult,
  onDeleteSimulation,
}) {
  // Primary (Important) Parameters
  const [numQubits, setNumQubits] = useState(60000);
  const [fiberLengthKm, setFiberLengthKm] = useState(5);
  const [noiseModels, setNoiseModels] = useState([{ type: 'depolarizing', qber: 0.02 }]);
  const [attacks, setAttacks] = useState([]);
  const [seed, setSeed] = useState('1');

  // Advanced Options
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [sampleFraction, setSampleFraction] = useState(0.1);
  const [attenuation, setAttenuation] = useState(0.2);
  const [detectorEff, setDetectorEff] = useState(1.0);
  const [darkCountProb, setDarkCountProb] = useState(0);
  const [abortThreshold, setAbortThreshold] = useState(0.11);
  const [confidence, setConfidence] = useState(0.99);
  const [expectedNoiseOverride, setExpectedNoiseOverride] = useState('');
  const [generateKey, setGenerateKey] = useState(true);
  const [showCurl, setShowCurl] = useState(false);

  const [running, setRunning] = useState(false);
  const [validating, setValidating] = useState(false);
  const [validationResults, setValidationResults] = useState(null);
  const [error, setError] = useState(null);

  const buildPayload = () => {
    const channel = {
      fiber_length_km: Number(fiberLengthKm),
      attenuation_db_per_km: Number(attenuation),
      detector_efficiency: Number(detectorEff),
      dark_count_prob: Number(darkCountProb),
      noise: noiseModels.map(serializeNoiseModel),
    };

    const analyzer = {
      abort_threshold: Number(abortThreshold),
      confidence: Number(confidence),
      ...(expectedNoiseOverride.trim() !== ''
        ? { expected_noise_qber: Number(expectedNoiseOverride) }
        : {}),
    };

    const payload = {
      num_qubits: Number(numQubits),
      sample_fraction: Number(sampleFraction),
      generate_key: generateKey,
      channel,
      analyzer,
    };
    if (seed.trim() !== '') {
      payload.seed = Number(seed);
    }
    if (attacks.length > 0) {
      payload.attacks = attacks.map((a) => ({
        name: a.name,
        enabled: true,
        parameters: {
          interception_probability: Number(a.parameters?.interception_probability ?? 1),
          ...(a.parameters?.basis_bias !== undefined && a.parameters?.basis_bias !== 0.5
            ? { basis_bias: Number(a.parameters.basis_bias) }
            : {}),
        },
      }));
    }
    return payload;
  };

  const applyPreset = (preset) => {
    const c = preset.config;
    setNumQubits(c.num_qubits);
    setSeed(String(c.seed ?? '1'));
    setFiberLengthKm(c.fiber_length_km);
    setNoiseModels(c.noise.map((n) => ({ ...n })));
    setAttacks(
      c.attacks.map((a) => ({
        name: a.name,
        parameters: { ...a.parameters },
      }))
    );
    setValidationResults(null);
    setError(null);
  };

  const handleRun = async (e) => {
    e?.preventDefault();
    setRunning(true);
    setError(null);
    setValidationResults(null);
    try {
      const result = await client.runSimulation(buildPayload());
      onSimulationCreated(result);
    } catch (err) {
      setError(err.apiError || { code: 'error', message: err.message });
    } finally {
      setRunning(false);
    }
  };

  const handleValidateAttacks = async () => {
    setValidating(true);
    setError(null);
    setValidationResults(null);
    try {
      const results = await Promise.all(
        attacks.map((a) =>
          client.validateAttack({
            name: a.name,
            enabled: true,
            parameters: {
              interception_probability: Number(a.parameters?.interception_probability ?? 1),
            },
          })
        )
      );
      setValidationResults(results);
    } catch (err) {
      setError(err.apiError || { code: 'validation_error', message: err.message });
    } finally {
      setValidating(false);
    }
  };

  const addNoiseModel = () => {
    setNoiseModels((prev) => [...prev, { type: 'depolarizing', qber: 0.01 }]);
  };

  const updateNoise = (idx, field, val) => {
    setNoiseModels((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: val } : item))
    );
  };

  const removeNoise = (idx) => {
    setNoiseModels((prev) => prev.filter((_, i) => i !== idx));
  };

  const addEve = () => {
    setAttacks((prev) => [
      ...prev,
      { name: 'intercept_resend', parameters: { interception_probability: 1.0, basis_bias: 0.5 } },
    ]);
  };

  const updateAttack = (idx, paramField, val) => {
    setAttacks((prev) =>
      prev.map((atk, i) =>
        i === idx
          ? {
              ...atk,
              parameters: { ...atk.parameters, [paramField]: val },
            }
          : atk
      )
    );
  };

  const removeAttack = (idx) => {
    setAttacks((prev) => prev.filter((_, i) => i !== idx));
  };

  const payloadPreview = buildPayload();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Quick Presets */}
      <div className="presets-bar" style={{ marginBottom: 4 }}>
        <span
          style={{
            fontSize: '0.78rem',
            color: 'var(--text-muted)',
            fontWeight: 600,
            marginRight: 4,
          }}
        >
          Presets:
        </span>
        {PRESETS.map((p) => (
          <button key={p.id} type="button" className="preset-chip" onClick={() => applyPreset(p)}>
            <span>{p.label}</span>
          </button>
        ))}
      </div>

      {error && (
        <div className="alert-error">
          <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong className="mono">{error.code}:</strong> {error.message}
          </div>
        </div>
      )}

      <div className="lab-grid">
        {/* Left: Essential Parameters First + Advanced Options Accordion */}
        <form className="panel" onSubmit={handleRun}>
          <div className="section-header" style={{ marginBottom: 14 }}>
            <div>
              <h2 className="section-title">
                <Sliders size={16} color="var(--cyan)" />
                Simulation Parameters
              </h2>
              <p className="section-subtitle">
                <code className="mono">POST /api/simulation/run</code>
              </p>
            </div>
          </div>

          {/* 1. Number of Qubits */}
          <div className="field">
            <div className="field-row">
              <label htmlFor="numQubits">Number of Qubits (1 – 1,000,000)</label>
              <span className="field-value">{Number(numQubits).toLocaleString()}</span>
            </div>
            <input
              id="numQubits"
              type="range"
              min="200"
              max="200000"
              step="200"
              value={Math.min(200000, numQubits)}
              onChange={(e) => setNumQubits(Number(e.target.value))}
            />
            <input
              type="number"
              className="input mono"
              min="1"
              max="1000000"
              value={numQubits}
              onChange={(e) => setNumQubits(Number(e.target.value))}
              style={{ marginTop: 6 }}
            />
          </div>

          {/* 2. Fiber Distance */}
          <div className="field">
            <div className="field-row">
              <label htmlFor="fiberLen">Fiber Length (km)</label>
              <span className="field-value">{fiberLengthKm} km</span>
            </div>
            <input
              id="fiberLen"
              type="range"
              min="0"
              max="80"
              step="0.5"
              value={fiberLengthKm}
              onChange={(e) => setFiberLengthKm(Number(e.target.value))}
            />
          </div>

          {/* 3. Channel Noise Models */}
          <div className="field">
            <div className="field-row">
              <label>Channel Noise Models</label>
              <button type="button" className="btn btn-sm" onClick={addNoiseModel}>
                <Plus size={12} /> Add Noise
              </button>
            </div>
            {noiseModels.length === 0 && (
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', padding: '4px 0' }}>
                No channel noise (clean channel).
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {noiseModels.map((nm, idx) => {
                const sliderKey =
                  nm.type === 'depolarizing'
                    ? 'qber'
                    : nm.type === 'misalignment'
                      ? 'error_rate'
                      : 'p';
                const currentVal = Number(nm[sliderKey] ?? nm.qber ?? nm.p ?? 0.02);
                return (
                  <div
                    key={idx}
                    className="card"
                    style={{ padding: 10, background: 'var(--bg-input)' }}
                  >
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
                      <select
                        className="select"
                        value={nm.type}
                        onChange={(e) => updateNoise(idx, 'type', e.target.value)}
                      >
                        <option value="depolarizing">depolarizing</option>
                        <option value="bit_flip">bit_flip</option>
                        <option value="phase_flip">phase_flip</option>
                        <option value="misalignment">misalignment</option>
                        <option value="pauli">pauli</option>
                        <option value="none">none</option>
                      </select>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => removeNoise(idx)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    {nm.type !== 'none' && nm.type !== 'pauli' && (
                      <>
                        <div className="field-row" style={{ marginBottom: 2 }}>
                          <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                            {sliderKey}
                          </span>
                          <span className="field-value">{(currentVal * 100).toFixed(1)}%</span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max="0.25"
                          step="0.005"
                          value={currentVal}
                          onChange={(e) => updateNoise(idx, sliderKey, Number(e.target.value))}
                        />
                      </>
                    )}
                    {nm.type === 'pauli' && (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                        {['px', 'py', 'pz'].map((pk) => (
                          <div key={pk}>
                            <label style={{ fontSize: '0.7rem' }}>{pk}</label>
                            <input
                              type="number"
                              step="0.005"
                              min="0"
                              max="0.5"
                              className="input mono"
                              value={nm[pk] ?? 0.01}
                              onChange={(e) => updateNoise(idx, pk, Number(e.target.value))}
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. Eavesdroppers (Eve) */}
          <div className="field">
            <div className="field-row">
              <label>Eavesdroppers (Intercept-Resend)</label>
              <button type="button" className="btn btn-sm" onClick={addEve}>
                <Plus size={12} /> Add Eve
              </button>
            </div>

            {attacks.length === 0 ? (
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', padding: '2px 0' }}>
                0 Eves active (honest channel).
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {attacks.map((atk, idx) => {
                  const p = atk.parameters?.interception_probability ?? 1;
                  const bias = atk.parameters?.basis_bias ?? 0.5;
                  return (
                    <div
                      key={idx}
                      className="card"
                      style={{
                        padding: 10,
                        background: 'var(--warn-soft)',
                        borderColor: 'var(--warn-border)',
                      }}
                    >
                      <div className="field-row" style={{ marginBottom: 4 }}>
                        <span className="mono" style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--warn)' }}>
                          Eve #{idx + 1} · {atk.name}
                        </span>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => removeAttack(idx)}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                      <div className="field-row" style={{ marginBottom: 2 }}>
                        <span style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>
                          Interception Prob (p) · adds ~{((p / 4) * 100).toFixed(1)}% QBER
                        </span>
                        <span className="field-value" style={{ color: 'var(--warn)' }}>
                          {(p * 100).toFixed(0)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        value={p}
                        onChange={(e) => updateAttack(idx, 'interception_probability', Number(e.target.value))}
                      />
                      {showAdvanced && (
                        <>
                          <div className="field-row" style={{ marginTop: 6, marginBottom: 2 }}>
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                              Basis Bias (Z vs X)
                            </span>
                            <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                              {bias.toFixed(2)}
                            </span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.05"
                            value={bias}
                            onChange={(e) => updateAttack(idx, 'basis_bias', Number(e.target.value))}
                          />
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 5. Reproducibility Seed */}
          <div className="field">
            <div className="field-row">
              <label htmlFor="simSeed">Reproducibility Seed (optional)</label>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setSeed(String(Math.floor(Math.random() * 100000)))}
              >
                <RefreshCw size={11} /> Randomize
              </button>
            </div>
            <input
              id="simSeed"
              type="number"
              className="input mono"
              placeholder="Leave blank for random"
              value={seed}
              onChange={(e) => setSeed(e.target.value)}
            />
          </div>

          {/* 6. Collapsible Advanced Options */}
          <div className="field">
            <button
              type="button"
              className="btn btn-sm"
              style={{ width: '100%', justifyContent: 'space-between' }}
              onClick={() => setShowAdvanced((v) => !v)}
            >
              <span>Advanced Options</span>
              {showAdvanced ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>

            {showAdvanced && (
              <div
                className="card"
                style={{
                  marginTop: 8,
                  padding: 12,
                  background: 'var(--bg-input)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div>
                  <div className="field-row">
                    <label htmlFor="sampleFraction">QBER Sample Fraction</label>
                    <span className="field-value">{(sampleFraction * 100).toFixed(0)}%</span>
                  </div>
                  <input
                    id="sampleFraction"
                    type="range"
                    min="0.02"
                    max="0.5"
                    step="0.01"
                    value={sampleFraction}
                    onChange={(e) => setSampleFraction(Number(e.target.value))}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                  <div>
                    <label style={{ fontSize: '0.73rem' }}>Attenuation (dB/km)</label>
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      max="10"
                      className="input mono"
                      value={attenuation}
                      onChange={(e) => setAttenuation(Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.73rem' }}>Dark Count Prob</label>
                    <input
                      type="number"
                      step="0.0001"
                      min="0"
                      max="0.1"
                      className="input mono"
                      value={darkCountProb}
                      onChange={(e) => setDarkCountProb(Number(e.target.value))}
                    />
                  </div>
                </div>

                <div>
                  <div className="field-row">
                    <label>Detector Efficiency</label>
                    <span className="field-value">{(detectorEff * 100).toFixed(0)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.05"
                    max="1"
                    step="0.01"
                    value={detectorEff}
                    onChange={(e) => setDetectorEff(Number(e.target.value))}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                  <div>
                    <label style={{ fontSize: '0.73rem' }}>Abort Threshold</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      max="0.49"
                      className="input mono"
                      value={abortThreshold}
                      onChange={(e) => setAbortThreshold(Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.73rem' }}>Confidence Level</label>
                    <select
                      className="select mono"
                      value={confidence}
                      onChange={(e) => setConfidence(Number(e.target.value))}
                    >
                      <option value={0.9}>0.90</option>
                      <option value={0.95}>0.95</option>
                      <option value={0.99}>0.99</option>
                      <option value={0.999}>0.999</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: '0.73rem' }}>Expected Noise QBER Override (optional)</label>
                  <input
                    type="number"
                    step="0.005"
                    min="0"
                    max="0.49"
                    placeholder="Auto from channel"
                    className="input mono"
                    value={expectedNoiseOverride}
                    onChange={(e) => setExpectedNoiseOverride(e.target.value)}
                  />
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.78rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={generateKey}
                    onChange={(e) => setGenerateKey(e.target.checked)}
                  />
                  Distill Key (Cascade + Toeplitz)
                </label>

                {attacks.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={handleValidateAttacks}
                    disabled={validating}
                  >
                    <CheckCircle2 size={13} />
                    {validating ? 'Validating...' : 'Validate Attacks (POST /api/attacks/validate)'}
                  </button>
                )}

                {validationResults && (
                  <div
                    style={{
                      fontSize: '0.74rem',
                      color: 'var(--emerald)',
                      background: 'var(--emerald-soft)',
                      border: '1px solid #86efac',
                      padding: '6px 9px',
                      borderRadius: 6,
                    }}
                  >
                    {validationResults.map((v, i) => (
                      <div key={i} className="mono">
                        Eve #{i + 1}: valid={String(v.valid)} · expected_qber={(Number(v.expected_qber ?? 0) * 100).toFixed(2)}%
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setShowCurl((v) => !v)}
                >
                  <Code2 size={13} /> {showCurl ? 'Hide' : 'Inspect'} Request JSON / curl
                </button>

                {showCurl && (
                  <pre className="code-block" style={{ fontSize: '0.71rem' }}>
                    {`curl -s ${client.baseUrl}/api/simulation/run \\\n  -H 'content-type: application/json' \\\n  -d '${JSON.stringify(payloadPreview, null, 2)}'`}
                  </pre>
                )}
              </div>
            )}
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={running}>
            <Play size={15} />
            {running ? 'Running & Opening Results...' : 'Run Simulation'}
          </button>
        </form>

        {/* Right: Configured Network Topology Preview + Minimal Simulation History */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <NetworkInfographic simulation={null} config={payloadPreview} previewMode />

          <div className="panel">
            <div className="section-header" style={{ marginBottom: 12 }}>
              <div>
                <h3 className="section-title">
                  <History size={16} color="var(--indigo)" />
                  Simulation History ({simulations.length})
                </h3>
                <p className="section-subtitle">
                  Click any older simulation to open its results
                </p>
              </div>
            </div>

            {simulations.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', padding: '6px 0' }}>
                No simulations yet. Click <strong>Run Simulation</strong> on the left to start.
              </div>
            ) : (
              <div className="history-list">
                {simulations.map((s) => {
                  const st = (s.security_status || s.status || 'inconclusive').toLowerCase();
                  return (
                    <div
                      key={s.simulation_id}
                      className="history-item"
                      role="button"
                      tabIndex={0}
                      onClick={() => onOpenSimulationResult(s.simulation_id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onOpenSimulationResult(s.simulation_id);
                        }
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <span className="mono" style={{ color: 'var(--accent)', fontWeight: 600, fontSize: '0.84rem' }}>
                          {s.simulation_id}
                        </span>
                        <span className={`badge badge-${st}`}>{st}</span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <ArrowUpRight size={15} color="var(--text-secondary)" />
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteSimulation(s.simulation_id);
                          }}
                          title="Delete simulation"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
